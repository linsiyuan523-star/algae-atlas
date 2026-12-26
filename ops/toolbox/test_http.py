"""Run after npm run build:next. Uses a disposable local Next server and store."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
import time
from urllib.error import HTTPError
from urllib.request import ProxyHandler, Request, build_opener

import publish as p

SLUG = "feed-formulator"
SITE = Path(__file__).resolve().parents[2]
SOURCE = SITE / "tool-releases" / SLUG
PAGE = "/zh/tools/" + SLUG


def check_public_pages(store, get):
    endpoint = "/toolbox/pages"
    folder = store / "pages"
    live = folder / "live.json"
    empty = {"schema": 1, "pages": {}}

    def snapshot():
        return json.loads(get(endpoint))

    assert snapshot() == empty
    (folder / "images").mkdir(parents=True)
    # This checked-in site asset is independent of the private media library.
    original = SITE / "public/team-assets/oocystis-mark.webp"
    image = original.read_bytes()
    digest = hashlib.sha256(image).hexdigest()
    file = folder / "images" / digest
    url = endpoint + "/" + digest
    file.write_bytes(image)
    get(url, 404)

    edit = dict(tag="p", before="原文", after="已校订文本")
    note = dict(title="动态", body="第一行\n第二行", image=digest, alt="藻类团队标识", credit="团队")
    english = {"edits": [], "note": None}
    payload = {"schema": 1, "private": "hidden", "pages": {
        "zh/home": {"edits": [dict(edit, author="editor")], "note": dict(note, path="private"),
                    "history": ["previous draft"]},
        "en/team": english,
        "zh/feeds": {"edits": [dict(edit, tag="script")], "note": note},
        "en/home": {"edits": [], "note": dict(note, image="../private")},
        "zh/constructor": english,
        "xx/home": english,
    }}
    live.write_bytes(p.encode(payload))
    assert snapshot() == {"schema": 1, "pages": {
        "zh/home": {"edits": [edit], "note": note}, "en/team": english,
    }}
    assert get(url, mime="image/webp") == image
    get(endpoint + "/live.json", 404)
    get(endpoint, 405, method="POST")
    file.write_bytes(image[:-1] + bytes([image[-1] ^ 1]))
    get(url, 404)
    file.unlink()
    get(url, 404)
    if os.name == "posix":
        file.symlink_to(original)
        get(url, 404)
        file.unlink()
    file.write_bytes(image)
    assert get(url) == image
    # Withdrawal must take effect on the next request, even when the file remains.
    live.write_bytes(p.encode(empty))
    assert snapshot() == empty and file.exists()
    get(url, 404)
    # Raw uploads are still scoped to the current public snapshot. Restoring
    # the slot must not make the previous version accessible by its digest.
    slot = "team-assets/hero.webp"
    for path, mime in ((original, "image/webp"), (SITE / "public/images/tidai.jpg", "image/jpeg"),
                       (SITE / "public/images/zhutu.png", "image/png"), (None, None)):
        raw = path.read_bytes() if path else b"<svg>unapproved</svg>"
        key = hashlib.sha256(raw).hexdigest()
        public = endpoint + "/" + key
        (folder / "images" / key).write_bytes(raw)
        asset = {"title": "新图片", "credit": "团队", "image": key}
        bad = {"team-assets/unknown.webp": asset, "../hero.webp": asset, "images/tidai.jpg": asset,
               slot: dict(asset, credit=""), "team-assets/weed.webp": dict(asset, image="../private")}
        live.write_bytes(p.encode(dict(empty, assets=bad)))
        assert snapshot() == empty
        get(public, 404)
        live.write_bytes(p.encode(dict(empty, assets={slot: dict(asset, history="private")})))
        assert snapshot() == dict(empty, assets={slot: asset})
        if mime:
            assert get(public, mime=mime) == raw
            live.write_bytes(p.encode(dict(empty, pages={"zh/home": {
                "edits": [], "note": dict(note, image=key),
            }})))
            assert get(public, mime=mime) == raw
        else:
            get(public, 404)
        live.write_bytes(p.encode(empty))
        get(public, 404)
    for broken in (b"{", p.encode(dict(payload, schema=2)), b'{"schema":1,"pages":[]}'):
        live.write_bytes(broken)
        assert snapshot() == empty
        get(url, 404)
    live.unlink()
    assert snapshot() == empty
    assert b"/zh/resources/rotifers" in get("/zh/live-feeds")

    for event in ("visit/zh/home", "search/en/team", "visit/en/feeds", "search/zh/copepods"):
        assert get(endpoint + "/" + event, 204) == b""
    for invalid in ("click/zh/home", "visit/es/home", "visit/en/constructor", "search/zh/unknown",
                    "search/en/home?query=ignored"):
        get(endpoint + "/" + invalid, 404)
    print("Published text, image access, withdrawal, fallback and page events passed.")


def check_research(store, get):
    import gzip
    path = "/toolbox/research"
    def snapshot():
        return json.loads(get(path))
    index = json.loads(gzip.decompress(get("/team-web/research-index.json.gz")))
    assert len(index["records"]) > 26000 and index["links"]
    assert "zh/feeds" in json.loads(get("/team-web/search-pages.json"))
    assert not snapshot()["records"]
    live = store / "research/live.json"
    live.parent.mkdir()
    record = dict(id="custom:added",title="新增",latin="",group="",region="",aliases="",summary="",source="公开")
    link = dict(source="说明",relation="关联", **{"from":"custom:added", "to":"strains:chluse"})
    data = dict(schema=1,revision=1,records=[record],links=[link])
    live.write_bytes(p.encode(dict(data, private="ignored")))
    assert snapshot()==data
    live.write_bytes(p.encode(dict(data,records=[dict(record,private="ignored")])))
    assert not snapshot()["records"]
    live.write_bytes(b"invalid")
    assert not snapshot()["records"]
    draft = store / ".desk/research-private.json"
    draft.parent.mkdir(exist_ok=True)
    draft.write_bytes(p.encode(data))
    live.unlink()
    live.symlink_to(draft)
    assert not snapshot()["records"]
    get(path+"/live.json",404)
    get(path+"/research.sqlite3",404)
    get(path,405,method="POST")
    print("Research index, approved snapshot and draft isolation passed.")


def check(base, host):
    client = build_opener(ProxyHandler({}))

    def get(path, status=200, *, method="GET", mime=None):
        try:
            response = client.open(Request(host + path, method=method), timeout=8)
        except HTTPError as exc:
            response = exc
        with response:
            assert response.status == status, (path, response.status, status)
            if mime:
                assert response.headers.get_content_type() == mime
                assert "no-store" in response.headers["Cache-Control"]
                assert response.headers["X-Content-Type-Options"] == "nosniff"
                assert "sandbox" in response.headers["Content-Security-Policy"]
            return response.read()

    def tools():
        data = json.loads(get("/toolbox/registry"))
        assert set(data) == {"schema", "tools"}
        return [t["version"] for t in data["tools"]]

    store = base / "store"
    source = base / "src"
    shutil.copytree(SOURCE, source)
    v1 = base / "one.zip"
    v2 = base / "two.zip"
    first = p.pack(source, v1)["manifest"]
    prefix = "/toolbox/assets/" + SLUG + "/"
    old = prefix + first["version"] + "/"
    assert tools() == []
    get(PAGE, 404)
    p.stage(store, v1)
    get(old + "app.js", 404)
    get(PAGE, 404)
    p.activate(store, SLUG, first["version"])
    assert tools() == [first["version"]]
    assert old.encode() in get(PAGE)
    assert b'/en/live-feeds' in get(PAGE.replace("/zh/", "/en/"))
    assert PAGE.encode() in get("/toolbox/sitemap.xml")
    for name in first["files"]:
        if name != "index.html":
            assert get(old + name) == (source / name).read_bytes()
    for name in ("index.html", "registry.json", "manifest.json", "anything.js"):
        get(old + name, 404)
    meta = p.metadata(first)
    meta["version"] = "999999.0.1"
    (source / "tool.json").write_bytes(p.encode(meta))
    old_css = get(old + "style.css")
    (source / "style.css").write_bytes(old_css + b"\n/* test */")
    patch = p.pack(source, v2, since=v1)
    assert patch["included"] == ["style.css"]
    print("Archive bytes, full / CSS delta:", v1.stat().st_size, v2.stat().st_size)
    p.stage(store, v2)
    nxt = prefix + meta["version"] + "/"
    get(nxt + "style.css", 404)
    assert tools() == [first["version"]]
    p.activate(store, SLUG, meta["version"])
    assert nxt.encode() in get(PAGE) and get(old + "style.css") == old_css
    p.rollback(store, SLUG)
    assert tools() == [first["version"]] and old.encode() in get(PAGE)
    p.disable(store, SLUG)
    assert tools() == [] and PAGE.encode() not in get("/toolbox/sitemap.xml")
    get(old + "app.js", 404)
    get(PAGE, 404)
    p.rollback(store, SLUG)
    assert tools() == [first["version"]]
    (store / "registry.json").write_bytes(b"invalid")
    assert tools() == []
    get(PAGE, 404)
    assert b"/zh/resources/rotifers" in get("/zh/live-feeds")
    print("Next publication, isolation, upgrade, rollback, withdrawal and fallback passed.")
    check_public_pages(store, get)
    check_research(store, get)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as folder, socket.socket() as sock:
        base = Path(folder).resolve()
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
        sock.close()
        host = "http://127.0.0.1:" + str(port)
        proc = subprocess.Popen(["node", "node_modules/next/dist/bin/next", "start", "-H",
                                 "127.0.0.1", "-p", str(port)], cwd=SITE,
                                env=dict(os.environ, ALGAE_TOOLBOX_DIR=str(base / "store")))
        try:
            for _ in range(100):
                assert proc.poll() is None
                try:
                    with socket.create_connection(("127.0.0.1", port), 0.2):
                        break
                except OSError:
                    time.sleep(0.1)
            check(base, host)
        finally:
            proc.terminate()
            proc.wait(timeout=15)
