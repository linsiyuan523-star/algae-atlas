"""Exercise the real desktop POST API after build:next. No live paths or credentials."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from http.client import HTTPConnection
import json
from pathlib import Path
import struct
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from urllib.parse import quote, urlsplit
import zlib

import publish as p
import management as m

TOOLBOX = Path(__file__).resolve().parent
SITE = TOOLBOX.parents[1]
PAGE = "zh/feeds"
EMPTY = {"edits": [], "note": None}


def upload_png():
    def chunk(name, data):
        return struct.pack(">I", len(data)) + name + data + struct.pack(">I", zlib.crc32(name + data))

    return (b"\x89PNG\r\n\x1a\n" +
            chunk(b"IHDR", struct.pack(">IIBBBBB", 2, 1, 8, 2, 0, 0, 0)) +
            chunk(b"tEXt", b"Comment\0private-image-marker") +
            chunk(b"IDAT", zlib.compress(b"\0\x18\x78\x66\xe0\xf0\xfa")) + chunk(b"IEND", b""))


class ManagementAPI(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.base = Path(temp.name).resolve()
        self.root = self.base / "toolbox"
        self.root.mkdir()
        self.logs = self.base / "nginx"
        self.logs.mkdir()
        self.live = self.root / "pages/live.json"

    def start(self, team=False):
        args = [sys.executable, "-B", "-u", str(TOOLBOX / "desk.py"),
                "--root", str(self.root), "--port", "0", "--preview-port", "0",
                "--log-dir", str(self.logs)]
        if team:
            args.append("--team")
        proc = subprocess.Popen(args, cwd=self.base, stdout=subprocess.PIPE,
                                text=True, encoding="utf-8")
        self.addCleanup(self.stop, proc)
        proc.stdout.readline()
        addr = urlsplit(proc.stdout.readline().strip())
        self.assertEqual(addr.hostname, "127.0.0.1")
        self.port = addr.port
        self.origin = f"http://127.0.0.1:{self.port}"
        self.owner = addr.fragment
        self.assertTrue(self.port and self.owner)
        return proc

    @staticmethod
    def stop(proc):
        if proc.poll() is None:
            proc.terminate()
            proc.wait(timeout=8)
        proc.stdout.close()

    def post(self, action, data=None, token=None, status=200, headers=None, *, mime=None):
        head = {"Origin": self.origin, "Content-Type": "application/json"}
        if token != "":
            head["X-Tool-Key"] = self.owner if token is None else token
        head.update(headers or {})
        body = data if isinstance(data, bytes) else p.encode(data if data is not None else {})
        client = HTTPConnection("127.0.0.1", self.port, timeout=40)
        try:
            client.request("POST", "/api/" + action, body, head)
            response = client.getresponse()
            raw = response.read()
            self.assertEqual(response.getheader("Cache-Control"), "no-store")
            self.assertEqual(response.getheader("X-Content-Type-Options"), "nosniff")
            if status is None:
                return response.status
            self.assertEqual(response.status, status, action)
            if mime:
                self.assertEqual(response.getheader("Content-Type"), mime)
            if response.getheader("Content-Type").startswith("image/"):
                return raw
            result = json.loads(raw)
            if status != 200:
                self.assertIn("error", result)
            return result
        finally:
            client.close()

    def member(self, name):
        return next(row for row in self.post("members")["items"] if row["name"] == name)

    def change(self, name, action, status=200, **values):
        row = self.member(name)
        data = dict(id=row["id"], revision=row["revision"], action=action, **values)
        return self.post("member", data, status=status)

    def grant(self, role, name=None):
        name = name or role
        self.post("member", dict(action="create", role=role, name=name))
        self.change(name, "change", role=role, active=True)
        address = self.change(name, "issue")["link"]
        self.assertTrue(address.startswith(self.origin + "/#"))
        token = urlsplit(address).fragment
        self.assertEqual(self.post("me", token=token)["person"]["role"], role)
        return token

    def test_research_only_owner_staged_review_publication(self):
        self.start(team=True)
        for role in ("editor", "reviewer", "viewer"):
            member = self.grant(role)
            for action in ("status", "search", "import", "export", "publish", "rollback", "discard"):
                self.post("research-"+action, token=member, status=403)
        state = self.post("research-status")
        self.assertGreater(state["total"], 26000)
        self.assertGreater(state["links"], 0)
        headers = {"Content-Type":"application/octet-stream"}
        data = p.encode([dict(id="custom:review", title="待审内容", source="示例")])
        self.post("research-import", data, headers=headers, status=400)
        headers["X-Research-Revision"] = str(state["revision"])
        pending = self.post("research-import", data, headers=headers)
        self.assertEqual(pending["pending"]["added"], 1)
        live = self.root / "research/live.json"
        self.assertFalse(live.exists())
        rev = dict(revision=pending["revision"])
        self.post("research-publish", rev, status=400)
        self.assertFalse(live.exists())
        self.assertFalse(self.post("research-export")["records"])
        self.assertEqual(self.post("research-search", {"view":"pending"})["total"], 1)
        result = self.post("research-publish", dict(rev, confirmed=True))
        self.assertEqual(json.loads(live.read_bytes())["records"][0]["title"], "待审内容")
        self.post("research-rollback", dict(rev, confirmed=True), status=400)
        self.post("research-rollback", dict(revision=result["revision"], confirmed=True))
        self.assertEqual(json.loads(live.read_bytes())["records"], [])

    def test_owner_html_inspection_private_staging_update_and_rollback(self):
        self.start(team=True)
        raw = b'<html><head><title>Demo</title></head><body><script>let x=1</script></body></html>'
        meta = dict(slug="demo",version="1.0.0",section="learning",
                    title={"zh":"演示","en":"Demo"},description={"zh":"测试","en":"Test"})
        headers = {"Content-Type":"text/html"}

        def stage(target="", status=200, body=raw):
            info = quote(p.encode(dict(target=target,meta=meta)).decode())
            return self.post("html-stage",body,headers={**headers,"X-Tool-Meta":info},status=status)

        for role in m.ROLES:
            token = self.grant(role)
            for name in ("html-inspect","html-stage"):
                self.post(name,raw,token,403,headers)
        self.post("html-inspect",raw,status=403,headers={**headers,"Origin":"https://other.example"})
        self.post("html-stage",raw,status=400,headers=headers)
        self.post("html-inspect",raw,status=400,headers={"Content-Type":"application/zip"})
        self.post("html-inspect",b"invalid",status=400,headers=headers)
        self.assertEqual(self.post("html-inspect",raw,headers=headers)["title"],"Demo")
        stage("demo",400)
        stage(status=400,body=raw.replace(b"<script>",b'<script src="missing.js">'))
        self.assertEqual(self.post("status")["releases"],[])
        self.assertEqual(stage()["manifest"]["title"],meta["title"])
        self.assertEqual(self.post("status")["tools"],[])
        self.assertFalse((self.root/"registry.json").exists())
        self.assertEqual(p.read_asset(self.root,"demo","1.0.0","inline-1.js"),b"let x=1")
        self.post("activate",dict(slug="demo",version="1.0.0",active=None))
        stage("demo",400,raw.replace(b"x=1",b"x=2"))
        meta["version"]="2.0.0"
        stage(status=400)
        stage("demo",body=raw.replace(b"x=1",b"x=2"))
        self.assertEqual(self.post("status")["tools"][0]["version"],"1.0.0")
        self.post("activate",dict(slug="demo",version="2.0.0",active="1.0.0"))
        self.post("rollback",dict(slug="demo",version="1.0.0",active="2.0.0"))
        self.assertEqual(self.post("status")["tools"][0]["version"],"1.0.0")
        self.assertNotIn("let x",str(self.post("activity")))

    def step(self, row, action, token=None, status=200, **values):
        return self.post(action, dict(key=row["key"], revision=row["revision"], **values), token, status)

    @staticmethod
    def content(row, text):
        field = row["fields"][0]
        return {"edits": [dict(tag=field["tag"], before=field["before"], after=text)], "note": None}

    def test_personal_mode_and_request_boundary(self):
        self.start()
        self.assertFalse(self.post("me")["team"])
        self.post("me", token="", status=403)
        self.post("me", token="not-a-session", status=403)
        self.post("page", {"key": PAGE}, status=403, headers={"Origin": "https://example.invalid"})
        self.post("me", status=403, headers={"Host": "untrusted.invalid"})
        self.post("me", status=400, headers={"Content-Type": "text/plain"})
        self.post("me", b'{"id":1,"id":2}', status=400)
        self.post("page", {"key": "zh/../private"}, status=400)
        self.post("member", dict(action="create", role="owner", name="x"), status=400)
        self.post("member", dict(action="create", role="editor", name="a"))
        self.change("a", "change", role="editor", active=True, status=400)
        self.change("a", "issue", status=400)
        self.assertFalse(self.member("a")["active"])
        self.assertFalse(self.live.exists())

    def test_member_capabilities_reissue_revoke_and_restart(self):
        proc = self.start(team=True)
        self.assertTrue(self.post("me")["team"])
        for role in ("viewer", "editor", "reviewer"):
            token = self.grant(role)
            for endpoint in ("image-info", "image-replace", "image-restore",
                             "member", "members", "overview", "activity", "traffic", "status",
                             "stage", "activate", "disable", "rollback", "publish", "discard"):
                self.post(endpoint, {"role": "owner"}, token, 403)
        old = self.member("editor")
        key = self.change("editor", "issue")["link"].partition("#")[2]
        self.post("member", dict(action="revoke", id=old["id"], revision=old["revision"]), status=400)
        replacement = self.change("editor", "issue")["link"].partition("#")[2]
        self.post("me", token=key, status=403)
        self.post("me", token=replacement)
        self.change("editor", "change", role="viewer", active=True)
        self.post("me", token=replacement, status=403)
        self.change("reviewer", "revoke")
        self.post("me", token=token, status=403)
        self.change("reviewer", "issue", status=400)
        current = self.change("viewer", "issue")["link"].partition("#")[2]
        for path in (self.root / ".desk").rglob("*"):
            if path.is_file():
                self.assertFalse(any(secret.encode() in path.read_bytes()
                                     for secret in (self.owner, current, key, replacement)))
        old_owner = self.owner
        self.stop(proc)
        self.start(team=True)
        self.post("me", token=current, status=403)
        self.post("me", token=old_owner, status=403)
        self.assertTrue(self.member("viewer")["active"])

    def test_review_privacy_and_publication(self):
        self.start(team=True)
        editor = self.grant("editor")
        reviewer = self.grant("reviewer")
        viewer = self.grant("viewer")
        page = self.post("page", {"key": PAGE}, viewer)
        self.assertEqual(page["path"], "/zh/live-feeds")
        content = self.content(page, "私有草稿 · 审核后展示")
        self.step(page, "save", viewer, 403, content=content)
        self.step(page, "save", reviewer, 403, content=content)
        draft = self.step(page, "save", editor, content=content)
        self.step(draft, "publish", status=400, confirmed=True)
        pending = self.step(draft, "submit", editor)
        self.step(pending, "approve", editor, 403)
        self.step(pending, "save", editor, 400, content=content)
        self.step(pending, "publish", status=400, confirmed=True)
        self.step(pending, "return", reviewer, 400, comment="")
        returned = self.step(pending, "return", reviewer, comment="请复核图片来源")
        self.assertEqual(returned["status"], "draft")
        hidden = self.post("page", {"key": PAGE}, viewer)
        self.assertEqual(hidden["draft"], EMPTY)
        self.assertFalse(hidden["comment"] or hidden["author"] or hidden["history"])
        self.assertFalse(self.live.exists())
        self.assertEqual(self.post("page", {"key": PAGE}, reviewer)["draft"], content)
        pending = self.step(returned, "submit", editor)
        # Switching roles must not let an author act as their own reviewer.
        self.change("editor", "change", role="reviewer", active=True)
        promoted = self.change("editor", "issue")["link"].partition("#")[2]
        self.step(pending, "approve", promoted, 400)
        approved = self.step(pending, "approve", reviewer)
        self.assertEqual(approved["status"], "approved")
        self.step(approved, "publish", reviewer, 403, confirmed=True)
        self.step(approved, "publish", status=400)
        self.assertFalse(self.live.exists())
        public = self.step(approved, "publish", confirmed=True)
        self.assertEqual(public["version"], 1)
        self.assertEqual(json.loads(self.live.read_bytes()), {"schema": 1, "pages": {PAGE: content}})
        self.assertEqual(self.post("page", {"key": PAGE}, viewer)["draft"], content)
        self.assertEqual(self.post("page", {"key": "en/feeds"})["live"], EMPTY)
        self.assertNotIn("私有草稿", json.dumps(self.post("activity"), ensure_ascii=False))

    def test_concurrency_history_and_baseline(self):
        self.start()
        row = self.post("page", {"key": PAGE})
        self.step(row, "save", status=400, content={
            "edits": [dict(tag="p", before="unknown field", after="new")], "note": None})
        self.step(row, "save", status=400, content={"edits": [], "note": None, "html": "bad"})

        def write(text):
            return self.step(row, "save", status=None, content=self.content(row, text))

        with ThreadPoolExecutor(2) as executor:
            self.assertEqual(sorted(executor.map(write, ("版本甲", "版本乙"))), [200, 400])
        draft = self.post("page", {"key": PAGE})
        self.assertEqual(draft["revision"], row["revision"] + 1)
        first = self.step(draft, "publish", confirmed=True)
        original = self.live.read_bytes()
        reset = self.step(first, "restore", version=0)
        self.assertEqual(self.live.read_bytes(), original)
        self.assertEqual(reset["draft"], EMPTY)
        self.step(reset, "restore", version=99, status=400)
        second = self.step(reset, "publish", confirmed=True)
        self.assertEqual(json.loads(self.live.read_bytes())["pages"], {})
        restored = self.step(second, "restore", version=1)
        self.assertEqual(restored["draft"], first["live"])
        self.assertEqual(json.loads(self.live.read_bytes())["pages"], {})
        third = self.step(restored, "publish", confirmed=True)
        self.assertEqual(self.live.read_bytes(), original)
        self.assertEqual([v["version"] for v in third["history"]], [3, 2, 1])
        trial = self.step(third, "save", content=self.content(third, "不应发布"))
        discarded = self.step(trial, "discard")
        self.assertEqual(discarded["draft"], first["live"])
        self.assertEqual(self.live.read_bytes(), original)

    def test_private_media_public_copy_and_archive(self):
        self.start(team=True)
        viewer, editor = self.grant("viewer"), self.grant("editor")
        headers = {"X-File-Name": quote("样图.png"), "Content-Type": "application/octet-stream"}
        self.post("media", token=viewer, status=403)
        self.post("media-upload", upload_png(), viewer, 403, headers)
        item = self.post("media-upload", upload_png(), editor, headers=headers)
        self.assertFalse(item["approved"])
        self.assertEqual(item["name"], "样图.png")
        key = item["id"]
        self.post("media-file", dict(id=key), viewer, 403)
        self.assertEqual(self.post("media-file", dict(id=key, thumb=True), editor)[8:12], b"WEBP")
        page = self.post("page", {"key": PAGE})
        content = dict(edits=[], note=dict(title="图片", body="正文", image=key, alt="样图"))
        self.step(page, "save", editor, 400, content=content)
        item = self.post("media-update", dict(id=key, revision=item["revision"], approved=True, credit="团队供图"))
        draft = self.step(page, "save", content=content)
        item = self.post("media-update", dict(id=key, revision=item["revision"], approved=True, credit="署名已调整"))
        self.step(draft, "publish", status=400, confirmed=True)
        draft = self.step(draft, "save", content=content)
        self.assertFalse(self.live.exists())
        self.assertFalse((self.root / "pages/images").exists())
        current = self.step(draft, "publish", confirmed=True)
        note = json.loads(self.live.read_bytes())["pages"][PAGE]["note"]
        self.assertEqual(note["credit"], "署名已调整")
        data = (self.root / "pages/images" / note["image"]).read_bytes()
        self.assertEqual(sha256(data).hexdigest(), note["image"])
        self.assertEqual(data[8:12], b"WEBP")
        self.assertNotIn(b"private-image-marker", data)
        self.assertNotEqual(key, note["image"])
        params = dict(id=key, revision=item["revision"])
        for action in (dict(archived=True), dict(approved=False), dict(credit="另一来源")):
            self.post("media-update", {**params, **action}, status=400)
        reset = self.step(current, "restore", version=0)
        removed = self.step(reset, "publish", confirmed=True)
        archived = self.post("media-update", {**params, "archived": True})
        self.assertTrue(archived["archived"])
        self.step(removed, "restore", version=1, status=400)
        self.post("media-update", dict(id=key, revision=archived["revision"], archived=False))
        restored = self.step(removed, "restore", version=1)
        self.assertEqual(restored["draft"]["note"]["image"], key)
        self.assertEqual(json.loads(self.live.read_bytes())["pages"], {})

    def image_upload(self, mode="1", status=200):
        return self.post("media-upload", upload_png(), headers={
            "X-File-Name":"new.png","Content-Type":"application/octet-stream","X-Compress":mode
        }, status=status)

    def img(self, name):
        return next(i for i in self.post("media")["items"] if i["name"]==name)

    def swap(self, target, photo, **other):
        info = self.post("image-info", {"id":target})
        args = dict(id=target,stamp=info["stamp"],replacement=photo["id"],
                    title="新图说明",credit="新图出处",approved=True)
        return dict(args,**other)

    def test_edit_source_is_full_resolution_and_restricted(self):
        self.start(team=True)
        editor = self.grant("editor")
        key = self.img("bloom.jpg")["id"]
        for token in ("", self.grant("viewer"), self.grant("reviewer")):
            self.post("media-source",dict(id=key),token,403)
        for params in ({}, dict(id="../images/bloom.jpg"), dict(id="0"*64),
                       dict(id=key,path="bloom.jpg"), dict(id=key,original=True)):
            self.post("media-source",params,editor,400)
        self.post("media-source",dict(id=key),editor,403,headers={"Origin":"https://example.invalid"})
        preview = self.post("media-file",dict(id=key),editor,mime="image/webp")
        self.assertNotEqual(sha256(preview).hexdigest(),key)
        for path,mime in (("images/bloom.jpg","image/jpeg"), ("images/tidai.jpg","image/jpeg"),
                          ("images/zhutu.png","image/png"), ("team-assets/hero.webp","image/webp")):
            data = (SITE/"public"/path).read_bytes()
            query = dict(id=sha256(data).hexdigest())
            self.assertEqual(self.post("media-source",query,editor,mime=mime),data)
        self.assertFalse(self.live.exists())
        self.assertFalse((self.root/"pages"/"images").exists())

    def test_edit_source_follows_replacement_and_restore(self):
        self.start()
        key = self.img("hero.webp")["id"]
        original = (SITE/"public/team-assets/hero.webp").read_bytes()
        raw = self.image_upload("0")
        web = self.image_upload()
        encoded = self.post("media-source",dict(id=web["id"]),mime="image/webp")
        self.assertEqual(sha256(encoded).hexdigest(),web["webHash"])
        self.post("image-replace",self.swap(key,raw))
        snapshot = self.live.read_bytes()
        self.assertEqual(self.post("media-source",dict(id=key),mime="image/png"),upload_png())
        self.assertEqual(self.live.read_bytes(),snapshot)
        self.post("image-replace",self.swap(key,web))
        self.assertEqual(self.post("media-source",dict(id=key),mime="image/webp"),encoded)
        for mime,data in (("image/png",upload_png()), ("image/webp",original)):
            stamp = self.post("image-info",dict(id=key))["stamp"]
            self.post("image-restore",dict(id=key,stamp=stamp))
            self.assertEqual(self.post("media-source",dict(id=key),mime=mime),data)

    def test_replacement_publish_versions_and_recovery(self):
        proc = self.start()
        target = self.img("hero.webp")["id"]
        info = self.post("image-info",dict(id=target))
        self.assertEqual(len(info["pages"]),8)
        self.assertEqual(len(self.post("image-info",dict(id=self.img("oocystis-mark.webp")["id"]))["pages"]),72)
        self.assertFalse(info["history"])
        self.image_upload("true",400)
        first, second = self.image_upload("0"), self.image_upload()
        self.assertFalse(first["compressed"])
        self.assertEqual(self.post("media-file",dict(id=first["id"])),upload_png())
        args = self.swap(target,first)
        for invalid in [dict(approved=False),dict(credit=" "),dict(title="<x>"),dict(stamp=""),
                        dict(replacement=target),dict(replacement="../outside")]:
            self.post("image-replace",dict(args,**invalid),status=400)
        self.assertFalse(self.live.exists())
        with ThreadPoolExecutor(2) as executor:
            results = executor.map(lambda _: self.post("image-replace",args,status=None),[0,1])
            self.assertEqual(sorted(results), [200,400])
        view = json.loads(self.live.read_bytes())
        url = "team-assets/hero.webp"
        self.assertEqual(view["assets"], {url: dict(image=sha256(upload_png()).hexdigest(),
                                                    title="新图说明",credit="新图出处")})
        self.assertNotIn("new.png",self.live.read_text())
        self.assertEqual(self.post("media-file",dict(id=target)),upload_png())
        self.assertEqual(self.img("new.png")["id"],target)
        self.post("media-update",dict(id=target,revision=0,archived=True),status=400)
        self.post("media-update",dict(id=first["id"],revision=1,archived=True),status=400)
        self.post("image-replace",self.swap(target,second))
        self.assertEqual(json.loads(self.live.read_bytes())["assets"][url]["image"],second["webHash"])
        self.stop(proc)
        self.start()
        recent = self.post("image-info",dict(id=target))
        self.assertEqual([i["name"] for i in recent["history"]],["new.png","hero.webp"])
        self.post("image-restore",dict(id=target,stamp=recent["stamp"]))
        self.assertEqual(json.loads(self.live.read_bytes()),view)
        self.post("image-restore",dict(id=target,stamp=recent["stamp"]),status=400)
        reset = self.post("image-info",dict(id=target))
        self.post("image-restore",dict(id=target,stamp=reset["stamp"]))
        self.assertEqual(json.loads(self.live.read_bytes()),{"schema":1,"pages":{}})
        self.assertEqual(self.img("hero.webp")["id"],target)
        self.post("image-replace",args,status=400)

    def test_replacement_private_and_public_notes(self):
        self.start()
        orig = self.image_upload()
        key = orig["id"]
        raw = self.image_upload("0")
        unused = self.img("bloom.jpg")["id"]
        self.assertFalse(self.post("image-replace",self.swap(unused,raw))["pages"])
        self.assertFalse(self.live.exists())
        self.post("media-update",dict(id=key,revision=1,approved=True,credit="旧图出处"))
        old = self.swap(key,raw)
        for page in ("zh/team","en/feeds"):
            item = self.post("page", dict(key=page))
            note = dict(title="图文",body="保留正文",image=key,alt="原说明 "+page)
            draft = self.step(item,"save",content=dict(edits=[],note=note))
            self.assertTrue(self.post("image-info",dict(id=key))["blocked"])
            self.post("image-replace",self.swap(key,raw),status=400)
            self.step(draft,"publish",confirmed=True)
        self.post("image-replace",old,status=400)
        before = self.live.read_bytes()
        done = self.post("image-replace",self.swap(key,raw))
        self.assertEqual(len(done["pages"]),2)
        for page,row in json.loads(self.live.read_bytes())["pages"].items():
            note = row["note"]
            self.assertEqual((note["body"],note["credit"],note["alt"],note["image"]),
                             ("保留正文","新图出处","新图说明",raw["webHash"]))
            private = self.post("page",dict(key=page))
            self.assertEqual(private["live"],private["draft"])
            self.assertEqual(private["version"],2)
            self.assertEqual(private["live"]["note"]["image"],key)
        self.post("image-restore",dict(id=key,stamp=self.post("image-info",dict(id=key))["stamp"]))
        self.assertEqual(self.live.read_bytes(),before)

    def test_interrupted_replacement_finishes_on_restart(self):
        proc = self.start()
        target = self.img("feeds.webp")["id"]
        raw = self.image_upload("0")
        args = self.swap(target,raw)
        self.stop(proc)
        write = m.put

        def interrupted(path,data):
            if path.parent.name == "replacements":
                raise OSError("interrupted private write")
            write(path,data)

        with patch.object(m,"put",side_effect=interrupted), self.assertRaises(OSError):
            m.change_image(self.root,m.ADMIN,"image-replace",args)
        pending = self.root/".desk"/"pending.json"
        self.assertTrue(pending.exists())
        old = self.live.read_bytes()
        self.start()
        info = self.post("image-info",dict(id=target))
        self.assertTrue(info["item"]["replaced"])
        self.assertEqual(len(info["history"]),1)
        self.assertEqual(old,self.live.read_bytes())
        self.assertFalse(pending.exists())
        self.post("image-restore",dict(id=target,stamp=info["stamp"]))
        self.assertFalse(json.loads(self.live.read_bytes()).get("assets"))

    def test_aggregate_logs_and_overview(self):
        self.start()
        (self.logs / "access.log").write_text(
            '192.0.2.7 - - [01/Jan/2024:10:01:00 +0800] "GET /zh?x=private HTTP/1.1" 200 43 '
            '"https://bing.com/?q=example" "Mozilla/5.0 Firefox/120.0"\n', encoding="ascii")
        result = self.post("traffic", dict(days=1, end="2024-01-01"))
        self.assertEqual((result["views"], result["ips"]), (1, 1))
        for value in ("192.0.2.7", "private", "example", "Firefox/120.0"):
            self.assertNotIn(value, json.dumps(result))
        self.post("traffic", {"path": "/unknown"}, status=400)
        overview = self.post("overview")
        self.assertEqual(len(overview["pages"]), 2 * len(json.loads((SITE / "team-web/routes.json").read_bytes())))
        self.assertEqual({x["key"] for x in overview["catalogues"]},
                         {"uncultured", "copepods", "rotifers", "cladocerans"})
        self.assertTrue(all(x["count"] > 0 for x in overview["catalogues"]))


if __name__ == "__main__":
    unittest.main()
