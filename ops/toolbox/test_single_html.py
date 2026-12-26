"""Single-file imports use the same staging and release checks as ZIP uploads."""
from pathlib import Path
import tempfile
import unittest

import publish as p
import single_html as h


META = dict(slug="demo", section="learning", version="1.0.0",
            title={"zh": "示例", "en": "Example"},
            description={"zh": "试算", "en": "Demo calculator"})


def page(body="", head=""):
    return f"<!doctype html><html><head>{head}</head><body>{body}</body></html>".encode()


class SingleHTML(unittest.TestCase):
    def setUp(self):
        td = tempfile.TemporaryDirectory()
        self.addCleanup(td.cleanup)
        self.root = Path(td.name).resolve()
        self.target = self.root / "upload.zip"

    def test_preserves_markup_and_script_order_without_running_code(self):
        head = ('<title> 计算 &amp; 比较 </title><meta name="DESCRIPTION" content="一行&#10;简介">'
                '<style>body{background:url("data:image/png;base64,AA==")}</style>'
                '<!-- <script>not a program</script> -->\r\n'
                '<script id="one">let x = 1 < 2 && "a &amp; b";</script>')
        body = ('<img src="data:image/png;base64,AA=="><a href="https://example.org">文献</a>\r\n'
                '<SCRIPT type="module">\r\nthrow Error("测试");\r\n</SCRIPT>')
        raw = page(body, head)
        bom = b"\xef\xbb\xbf" + raw
        self.assertEqual(h.describe(bom), dict(title="计算 & 比较", description="一行 简介", scripts=2))
        h.package(bom, META, self.target)
        meta, files, _ = p.archive_contents(self.target)
        self.assertEqual(p.metadata(meta), META)
        self.assertEqual(files["inline-1.js"], b'let x = 1 < 2 && "a &amp; b";')
        self.assertEqual(files["inline-2.js"], '\r\nthrow Error("测试");\r\n'.encode())
        reconstructed = files["index.html"]
        for name in ("inline-1.js", "inline-2.js"):
            reconstructed = reconstructed.replace(f' src="./{name}">'.encode(), b">" + files[name])
        self.assertEqual(reconstructed, raw)

    def test_static_page_and_new_version_follow_existing_release_lifecycle(self):
        original = page("<p>First</p>")
        self.assertEqual(h.describe(original), dict(title="", description="", scripts=0))
        h.package(original, META, self.target)
        root = self.root / "store"
        p.stage(root, self.target)
        self.assertFalse(p.status(root)["tools"])
        p.activate(root, "demo", "1.0.0")
        next_zip = self.root / "update.zip"
        h.package(page("<script>let a=42</script>"), dict(META, version="2.0.0"), next_zip)
        p.stage(root, next_zip)
        self.assertEqual(p.status(root)["tools"][0]["version"], "1.0.0")
        p.activate(root, "demo", "2.0.0")
        self.assertEqual(p.read_asset(root, "demo", "2.0.0", "inline-1.js"), b"let a=42")
        self.assertEqual(p.rollback(root, "demo")["tools"][0]["version"], "1.0.0")

    def test_reject_incompatible_files_before_staging(self):
        for raw in (
            b"", b"PK\x00", b"\xff", b"<p>fragment</p>", page("<script>unclosed"),
            page("<script/>"), page("<script src='inline-1.js'></script>"),
            page('<script type="module">import "./extra.js"</script>'),
            page('<script>const loader = import("./extra.js")</script>'),
            page('<script type="application/json">{}</script>'),
            page("<script defer>calculate()</script>"), page("<button onclick='run()'>"),
            page("<a href='java&#10;script:run()'>"), page("<iframe></iframe>"),
            page('<base href="/">'), page('<meta http-equiv="refresh" content="5">'),
            page('<link rel="stylesheet" href="style.css">'), page('<img src="pic.png">'),
            page('<img srcset="external.png 2x">'), page('<style>@import "fonts.css"</style>'),
            page('<div style="background:url(https://example.org/file.png)">'),
            page("<style>p{background:url('file.png')}</style>"),
            page("<script></script>" * p.MAX_FILES), page("x" * p.MIB), b"x" * (h.MAX_HTML + 1),
        ):
            with self.subTest(raw=raw[:120]):
                with self.assertRaises(ValueError):
                    h.describe(raw)
                with self.assertRaises(ValueError):
                    h.package(raw, META, self.target)
                self.assertFalse(self.target.exists())

    def test_suggestions_are_bounded_and_metadata_still_checked(self):
        raw = page(head="<title>A" + "😀" * 41 + "</title>")
        self.assertEqual(h.describe(raw)["title"], "A" + "😀" * 39)
        with self.assertRaises(ValueError):
            h.package(raw, dict(META, slug="../outside"), self.target)
        self.assertFalse(self.target.exists())


if __name__ == "__main__":
    unittest.main()
