#!/usr/bin/env python3
"""Loopback-only desktop publisher. Do not attach to a public reverse proxy."""
import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import secrets
import tempfile
import threading
import webbrowser

from urllib.parse import unquote
import publish as p
import management as m
import media
import research
import replacements as images
import single_html
import traffic

HOST = "127.0.0.1"
MIME = {".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
        ".js": "text/javascript; charset=utf-8", ".json": "application/json",
        ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2"}
CSP = ("default-src 'none'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; "
       "form-action 'none'; worker-src 'none'; style-src 'unsafe-inline' 'self'; ")
PREVIEW = CSP + "script-src 'self'; font-src 'self'; img-src 'self' data:"


class Local(BaseHTTPRequestHandler):
    timeout = 60

    def log_message(self, *args):
        pass  # Never log bearer links.

    def reply(self, status, data=b"", content_type="application/json", csp=CSP):
        self.send_response(status)
        for key, value in {
            "Content-Type": content_type, "Content-Length": str(len(data)),
            "Cache-Control": "no-store", "Content-Security-Policy": csp,
            "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff",
            "Cross-Origin-Resource-Policy": "same-origin", "Cross-Origin-Opener-Policy": "same-origin"
        }.items():
            self.send_header(key, value)
        self.end_headers()
        self.wfile.write(data)

    def local_host(self):
        return self.headers.get_all("Host") == [f"{HOST}:{self.server.server_port}"]


class Preview(Local):
    def do_GET(self):
        parts = self.path.split("/")
        if not self.local_host() or len(parts) != 5 or parts[:2] != ["", self.server.token]:
            return self.reply(404)
        slug, version, name = parts[2:]
        name = name or "index.html"
        try:
            data = p.read_asset(self.server.root, slug, version, name)
        except (OSError, ValueError):
            return self.reply(404)
        if name == "index.html":
            data = data.replace(b'href="/zh/live-feeds"', b'href="https://sycszy.icu/zh/live-feeds"')
        self.reply(200, data, MIME[Path(name).suffix], PREVIEW)


class Desk(Local):
    def do_GET(self):
        if not self.local_host() or self.path != "/":
            return self.reply(404)
        nonce = secrets.token_urlsafe(24)
        folder = Path(__file__).resolve().parent
        page = (folder / "desk.html").read_text(encoding="utf-8")
        for name in ("desk.css","media.css","crop.css","editor.css","tiff.js","codec.js","crop.js",
                     "editor.js","media.js","traffic.js","html-import.js","research.css","research.js","desk.js"):
            page = page.replace("__"+name+"__", (folder / name).read_text(encoding="utf-8"))
        self.reply(200, page.replace("__NONCE__", nonce).encode(), MIME[".html"],
                   CSP + f"script-src 'nonce-{nonce}'; connect-src 'self'; img-src 'self' blob:")

    def denied(self):
        self.close_connection = True
        self.reply(403, p.encode({"error":"会话已结束或权限不足，请使用本次启动时的完整地址。"}))

    def do_POST(self):
        if (not self.local_host() or self.headers.get_all("Origin") != [f"http://{HOST}:{self.server.server_port}"]
                or len(self.headers.get_all("X-Tool-Key", [])) != 1 or not self.path.startswith("/api/")):
            return self.denied()
        name = self.path[5:]
        key = self.headers["X-Tool-Key"]
        root = self.server.root
        try:
            with m.LOCK:
                who = m.identify(self.server, key)
                if not who or (who["role"] != "owner" and name!="me" and name not in m.PERMISSIONS[who["role"]]):
                    return self.denied()
            content_type, limit = {"stage": ("application/zip",p.MAX_ARCHIVE),
                                   "html-inspect": ("text/html",single_html.MAX_HTML),
                                   "html-stage": ("text/html",single_html.MAX_HTML),
                                   "research-import": ("application/octet-stream",research.MAX_IMPORT),
                                   "media-upload": ("application/octet-stream",media.MAX_UPLOAD)}.get(name,("application/json",256*1024))
            p.require(self.headers.get_all("Content-Type") == [content_type] and
                      len(self.headers.get_all("Content-Length", [])) == 1 and not self.headers.get("Transfer-Encoding"),
                      "请求格式不符合要求")
            size = int(self.headers["Content-Length"])
            p.require(0 < size <= limit, "文件为空或超出大小限制")
            raw = self.rfile.read(size)
            p.require(len(raw) == size, "传输中断")
            params = p.decode(raw) if content_type=="application/json" else {}
            p.require(isinstance(params, dict), "参数错误")
            if name=="research-import":
                rev = self.headers.get_all("X-Research-Revision", [])
                p.require(len(rev)==1 and rev[0].isdigit() and len(rev[0])<=16, "请刷新后重新导入")
                params = {"revision":int(rev[0])}
            if name=="html-inspect":
                return self.reply(200,p.encode(single_html.describe(raw)))
            if name=="html-stage":
                values = self.headers.get_all("X-Tool-Meta", [])
                p.require(len(values)==1 and len(values[0])<=12000, "请填写工具信息")
                params = p.decode(unquote(values[0],errors="strict").encode())
                p.require(isinstance(params,dict) and set(params)=={"target","meta"}, "工具信息不完整")
                p.check_meta(params["meta"])
            if name=="traffic":
                # Only the SSH operator is allowed to read aggregate traffic reports.
                return self.reply(200, p.encode(traffic.report(self.server.logs,params)))
            if name=="media-file":
                reader = media.read if params.get("original") is True else images.read
                data, mime = reader(m.private(root),params.get("id"),params.get("thumb") is True)
                with m.LOCK:
                    if who != m.identify(self.server,key):
                        return self.denied()
                return self.reply(200,data,mime)
            with m.LOCK:
                if who != m.identify(self.server,key):
                    return self.denied()
                with p.locked(m.private(root)):
                    m.reconcile(root)
                    data = self.dispatch(root,who,name,params,raw)
            if name=="media-source":
                return self.reply(200,*data)
            self.reply(200, p.encode(data))
        except (ValueError,KeyError,TypeError,OverflowError,IndexError) as exc:
            self.reply(400,p.encode({"error":str(exc) if isinstance(exc,ValueError) else "请核对输入和记录版本"}))
        except (OSError,RuntimeError):
            self.reply(500,p.encode({"error":"无法读写服务器文件，请检查存储或权限"}))

    def dispatch(self, root, who, name, params, raw):
        if name=="me":
            return dict(person=who,team=getattr(self.server,"team",False))
        if name=="members":
            return dict(items=list(m.accounts(root).values()))
        if name=="member":
            return m.member(self.server,params)
        if name=="overview":
            return m.overview(root)
        if name=="activity":
            return dict(items=m.activity(root,300))
        if name=="pages":
            return dict(items=m.pages(root))
        if name=="page":
            item = m.detail(root,params.get("key"))
            if who["role"]=="viewer":
                item.update(draft=item["live"],comment="",author="",history=[])
            return item
        if name in ("save","restore","discard","submit","return","approve","publish"):
            return m.edit(root,who,name,params)
        if name.startswith("research-"):
            p.require(who["role"]=="owner", "仅限本人操作")
            result = research.handle(root,name,params,raw)
            actions = {"research-import":"暂存科研资料","research-discard":"放弃科研草稿",
                       "research-publish":"发布科研资料","research-rollback":"回退科研资料"}
            if name in actions:
                m.log(root,who,actions[name],"v"+str(result["revision"]))
            return result
        if name=="media":
            return dict(items=images.catalog(m.private(root)))
        if name=="media-source":
            p.require(set(params)=={"id"}, "请选择要编辑的图片")
            folder = m.private(root)
            key = params["id"]
            return media.source(folder, images.current(key, images.record(folder, key)))
        if name=="image-info":
            return m.image_info(root,params.get("id"))
        if name in ("image-replace","image-restore"):
            return m.change_image(root,who,name,params)
        if name in ("media-upload","media-update"):
            if name=="media-upload":
                mode = self.headers.get_all("X-Compress", ["1"])
                p.require(mode in (["0"], ["1"]), "压缩设置无效")
                name_on_disk = unquote(self.headers.get("X-File-Name",""),errors="strict")
                data = media.upload(m.private(root),raw,name_on_disk,compress=mode==["1"])
            else:
                images.check_update(m.private(root),params)
                key = params.get("id")
                if params.get("archived") or not params.get("approved",True) or "credit" in params or "title" in params:
                    for item in m.pages(root):
                        live = m.state(root,item["key"])["live"].get("note")
                        if live and live.get("image")==key:
                            raise ValueError("官网正在使用此图，请先从相应页面移除并发布。页面为 "+item["path"])
                data = media.update(m.private(root),params)
            m.log(root,who,"导入图片" if name=="media-upload" else "更新图片",data["name"])
            return data
        if name in ("stage","html-stage"):
            with tempfile.TemporaryDirectory() as directory:
                archive = Path(directory).resolve() / "upload.zip"
                if name=="html-stage":
                    meta, target = params["meta"], params["target"]
                    known = any(p.releases(root,meta["slug"]))
                    p.require(target==(meta["slug"] if known else ""),
                              "网址标识已被使用或工具已变化，请刷新后选择要更新的工具")
                    single_html.package(raw,meta,archive)
                else:
                    archive.write_bytes(raw)
                data = p.stage(root,archive)
                m.log(root,who,"暂存工具",data["manifest"]["slug"]+" "+data["manifest"]["version"])
                return data
        data = self.action(root,params)
        if name in ("activate","rollback","disable"):
            m.log(root,who,{"activate":"发布工具","rollback":"回退工具","disable":"撤下工具"}[name],params["slug"])
        return data

    def action(self, root, params):
        state = p.status(root)
        if self.path == "/api/status":
            return dict(state, root=str(root), preview=self.server.preview, htmlLimit=single_html.MAX_HTML)
        slug = params.get("slug")
        version = params.get("version")
        p.require(p.slug_ok(slug), "工具标识错误")
        active = next((m["version"] for m in state["tools"] if m["slug"] == slug), None)
        if self.path == "/api/detail":
            new = p.read_manifest(root, slug, version)["files"]
            old = p.read_manifest(root, slug, active)["files"] if active else {}
            return [{"name": name, "size": new[name]["size"] if name in new else 0,
                     "change": "新增" if name not in old else "移除" if name not in new
                     else "沿用" if old[name] == new[name] else "修改"} for name in sorted(old.keys() | new.keys())]
        p.require(params.get("active") == active, "版本已经变化，请刷新后重试")
        if self.path == "/api/activate":
            return p.switch(root, slug, "activate", version, expected_active=active)
        if self.path == "/api/rollback":
            prior = state["history"].get(slug, [])
            p.require(prior and prior[-1] == version, "回退目标已变化，请刷新后重试")
            return p.switch(root, slug, "rollback", expected_active=active, expected_prior=version)
        if self.path == "/api/disable":
            return p.switch(root, slug, "disable", expected_active=active)
        raise ValueError("未知操作")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", required=True)
    parser.add_argument("--port", type=int, default=9317)
    parser.add_argument("--preview-port", type=int, default=9318)
    parser.add_argument("--open", action="store_true")
    parser.add_argument("--team", action="store_true",help="显式启用对当前会话签发临时成员访问的功能")
    parser.add_argument("--log-dir",type=Path, default=Path("/var/log/nginx"))
    args = parser.parse_args()
    root = p.plain(args.root)
    p.status(root)
    with ThreadingHTTPServer((HOST, args.port), Desk) as desk, ThreadingHTTPServer((HOST, args.preview_port), Preview) as preview:
        desk.root = preview.root = root
        desk.team, desk.grants, desk.logs = args.team, {}, p.plain(args.log_dir)
        desk.token = secrets.token_urlsafe(32)
        preview.token = secrets.token_urlsafe(32)
        desk.preview = f"http://{HOST}:{preview.server_port}/{preview.token}"
        threading.Thread(target=preview.serve_forever, daemon=True).start()
        url = f"http://{HOST}:{desk.server_port}/#{desk.token}"
        print(f"仅供管理员使用，请勿分享此地址。关闭此进程即可结束会话。\n{url}", flush=True)
        if args.open:
            webbrowser.open(url)
        try:
            desk.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            preview.shutdown()


if __name__ == "__main__":
    main()
