"""Run after npm run build:next. Uses a disposable local Next server and store."""
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
import time
from urllib.error import HTTPError
from urllib.request import ProxyHandler, build_opener

import publish as p

SLUG = "feed-formulator"
SITE = Path(__file__).resolve().parents[2]
SOURCE = SITE / "tool-releases" / SLUG
PAGE = "/zh/tools/" + SLUG


def check(base, host):
    client = build_opener(ProxyHandler({}))

    def get(path, status=200):
        try:
            response = client.open(host + path, timeout=8)
        except HTTPError as exc:
            response = exc
        with response:
            assert response.status == status, (path, response.status, status)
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
