"""Run with python3 -B ops/toolbox/test_publish.py on a clean checkout."""
from concurrent.futures import ThreadPoolExecutor
import json
import http.client
import threading
from pathlib import Path
import stat
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile, ZipInfo

import publish as p
import desk

SLUG = "example"
HTML = '<!doctype html><head><title>Example</title></head><body><script src="./app.js"></script></body>'


class Publisher(unittest.TestCase):
    def setUp(self):
        td = tempfile.TemporaryDirectory()
        self.addCleanup(td.cleanup)
        self.base = Path(td.name).resolve()
        self.root = self.base / "store"
        self.src = self.base / "src"
        self.src.mkdir()
        (self.src / "index.html").write_text(HTML, encoding="utf-8")
        self.meta = {"section": "feeds", "slug": SLUG, "version": "1.0.0",
                     "title": {"zh": "示例工具", "en": "Example"},
                     "description": {"zh": "示例说明", "en": "Description"}}
        self.one = self.package()

    def package(self, v="1.0.0", slug=SLUG, js="let x=1", since=None, name=""):
        self.meta.update(version=v, slug=slug)
        target = self.base / (name or f"{slug}-{v}.zip")
        (self.src / "tool.json").write_bytes(p.encode(self.meta))
        (self.src / "app.js").write_text(js, encoding="utf-8")
        p.pack(self.src, target, since)
        return target

    def alter(self, name, data, exclude=()):
        target = self.base / "bad.zip"
        with ZipFile(self.one) as src, ZipFile(target, "w") as dest:
            for member in src.namelist():
                if member != getattr(name, "filename", name) and member not in exclude:
                    dest.writestr(member, src.read(member))
            dest.writestr(name, data)
        return target

    def test_stage_is_private_and_retry_is_idempotent(self):
        stage = p.stage(self.root, self.one)
        self.assertEqual(p.status(self.root)["tools"], [])
        self.assertFalse((self.root / "registry.json").exists())
        self.assertEqual(p.read_asset(self.root, SLUG, "1.0.0", "index.html"), HTML.encode())
        retry = p.stage(self.root, self.one)
        self.assertEqual(retry["addedBytes"], 0)
        self.assertEqual(retry["reusedBytes"], stage["addedBytes"])
        clashing = self.package(js="let x=2", name="replacement.zip")
        with self.assertRaises(ValueError):
            p.stage(self.root, clashing)
        self.assertEqual(p.read_asset(self.root, SLUG, "1.0.0", "app.js"), b"let x=1")

    def test_incremental_requires_previously_staged_content_of_same_tool(self):
        two = self.package("1.1.0", js="let x=2", since=self.one)
        self.assertEqual(p.inspect(two)["included"], ["app.js"])
        p.stage(self.root, self.package(slug="other"))
        with self.assertRaises(ValueError):
            p.stage(self.root, two)
        p.stage(self.root, self.one)
        self.assertEqual(p.stage(self.root, two)["addedBytes"], 7)
        self.assertEqual(len(list((self.root / "objects").iterdir())), 3)
        self.assertEqual(p.read_asset(self.root, SLUG, "1.1.0", "index.html"), HTML.encode())

    def test_rollback_and_disable_preserve_old_releases(self):
        p.stage(self.root, self.one)
        p.activate(self.root, SLUG, "1.0.0")
        p.stage(self.root, self.package("1.1.0", js="let x=2"))
        p.activate(self.root, SLUG, "1.1.0")
        state = p.rollback(self.root, SLUG)
        self.assertEqual(state["tools"][0]["version"], "1.0.0")
        self.assertEqual(state["published"][SLUG], ["1.0.0", "1.1.0"])
        self.assertEqual(p.read_asset(self.root, SLUG, "1.1.0", "app.js"), b"let x=2")
        with self.assertRaises(ValueError):
            p.rollback(self.root, SLUG)
        self.assertEqual(p.disable(self.root, SLUG)["tools"], [])
        self.assertEqual(p.rollback(self.root, SLUG)["tools"][0]["version"], "1.0.0")

    def test_corrupt_file_and_failed_switch_leave_registry_untouched(self):
        p.stage(self.root, self.one)
        p.activate(self.root, SLUG, "1.0.0")
        reg = self.root / "registry.json"
        before = reg.read_bytes()
        manifest = p.stage(self.root, self.package("1.1.0", js="let x=2"))["manifest"]
        with patch.object(p.os, "replace", side_effect=OSError("read only")), self.assertRaises(OSError):
            p.activate(self.root, SLUG, "1.1.0")
        self.assertEqual(reg.read_bytes(), before)
        (self.root / "objects" / manifest["files"]["app.js"]["sha256"]).write_bytes(b"changed")
        with self.assertRaises(ValueError):
            p.activate(self.root, SLUG, "1.1.0")
        self.assertEqual(reg.read_bytes(), before)
        self.assertEqual(p.read_asset(self.root, SLUG, "1.0.0", "app.js"), b"let x=1")

    def test_zip_rejects_extras_traversal_links_tampering_and_duplicate_keys(self):
        link = ZipInfo("app.js")
        link.external_attr = (stat.S_IFLNK | 0o777) << 16
        for name, blob in [("hidden.js", "x"), ("../app.js", "x"), ("a/b.js", "x"),
                           ("app.js", "let x=9"), (link, "let x=1"),
                           ("manifest.json", '{"slug":"a","slug":"b"}')]:
            with self.subTest(name=name), self.assertRaises(ValueError):
                p.stage(self.root, self.alter(name, blob))
        self.assertFalse(self.root.exists())

    def test_manifest_and_html_validation(self):
        for field, value in [("slug", "../bad"), ("version", "1.0/2"), ("section", "admin"),
                             ("title", {"zh": "<div>", "en": "Example"}), ("password", "extra")]:
            with self.subTest(field=field), self.assertRaises(ValueError):
                p.check_meta({**self.meta, field: value})
        for element in ['<base href="/">', '<script>x()</script>', '<script src="app.js">x()</script>',
                        '<script src="//remote/app.js"></script>', '<script src="missing.js"></script>',
                        '<a href="javas&#99;ript:fn()">', '<img ONERROR="bad()">']:
            (self.src / "index.html").write_text(HTML + element, encoding="utf-8")
            with self.subTest(element=element), self.assertRaises(ValueError):
                self.package(name="bad.zip")
        self.assertFalse((self.base / "bad.zip").exists())

    def test_reject_symlinks_and_unlisted_source_types(self):
        (self.src / "notes.txt").write_text("not for publication", encoding="utf-8")
        with self.assertRaises(ValueError):
            self.package(name="extra.zip")
        (self.src / "notes.txt").unlink()
        target = self.base / "other"
        target.mkdir()
        try:
            self.root.symlink_to(target, target_is_directory=True)
        except OSError:
            self.skipTest("Requires local symlink permission")
        with self.assertRaises(ValueError):
            p.stage(self.root, self.one)
        self.assertFalse(list(target.iterdir()))

    def test_parallel_publications_do_not_overwrite_each_other(self):
        slugs = [f"example-{i}" for i in range(8)]
        for slug in slugs:
            p.stage(self.root, self.package(slug=slug))
        with ThreadPoolExecutor(max_workers=4) as pool:
            list(pool.map(lambda slug: p.activate(self.root, slug, "1.0.0"), slugs))
        self.assertEqual(sorted(p.status(self.root)["published"]), slugs)

    def test_stale_confirmation_is_rejected_during_switch(self):
        p.stage(self.root, self.one)
        p.activate(self.root, SLUG, "1.0.0")
        with self.assertRaises(ValueError):
            p.switch(self.root, SLUG, "disable", expected_active="2.0.0")
        self.assertEqual(p.status(self.root)["tools"][0]["version"], "1.0.0")

    def test_local_desk_checks_origin_host_and_session_key(self):
        with desk.ThreadingHTTPServer((desk.HOST, 0), desk.Desk) as server:
            server.token, server.root, server.preview = "test-key", self.root, "preview"
            threading.Thread(target=server.serve_forever, daemon=True).start()
            origin = f"http://{desk.HOST}:{server.server_port}"
            try:
                for extra in [{"Origin": "https://other.example"}, {"Host": "other.example"},
                              {"X-Tool-Key": "incorrect"}, {}]:
                    conn = http.client.HTTPConnection(desk.HOST, server.server_port, timeout=3)
                    headers = {"Content-Type": "application/zip", "Origin": origin,
                               "X-Tool-Key": server.token, **extra}
                    conn.request("POST", "/api/stage", self.one.read_bytes(), headers)
                    response = conn.getresponse()
                    self.assertEqual(response.status, 403 if extra else 200)
                    response.read()
                    conn.close()
                    if extra:
                        self.assertFalse(self.root.exists())
                self.assertEqual(len(p.status(self.root)["releases"]), 1)
                self.assertFalse(p.status(self.root)["tools"])
            finally:
                server.shutdown()

    def test_cli_json(self):
        cmd = [sys.executable, "-B", p.__file__, "--root", str(self.root)]
        run = subprocess.run(cmd + ["stage", str(self.one)], capture_output=True, check=True)
        self.assertEqual(json.loads(run.stdout)["manifest"]["slug"], SLUG)
        fail = subprocess.run(cmd + ["activate", SLUG, "2.1.0"], capture_output=True)
        self.assertNotEqual(fail.returncode, 0)
        self.assertIn("error", json.loads(fail.stdout))


if __name__ == "__main__":
    unittest.main()
