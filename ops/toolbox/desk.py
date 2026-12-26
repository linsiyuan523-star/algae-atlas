#!/usr/bin/env python3
"""Loopback-only desktop publisher. Do not attach to a public reverse proxy."""
import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import secrets
import tempfile
import threading
import webbrowser

import publish as p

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
        page = Path(__file__).with_name("desk.html").read_text(encoding="utf-8")
        self.reply(200, page.replace("__NONCE__", nonce).encode(), MIME[".html"],
                   CSP + f"script-src 'nonce-{nonce}'; connect-src 'self'")

    def do_POST(self):
        if (not self.local_host() or self.headers.get_all("Origin") != [f"http://{HOST}:{self.server.server_port}"]
                or self.headers.get_all("X-Tool-Key") != [self.server.token]):
            return self.reply(403, p.encode({"error": "请使用本次启动时生成的完整地址登录。"}))
        upload = self.path == "/api/stage"
        content_type = "application/zip" if upload else "application/json"
        try:
            p.require(self.headers.get_all("Content-Type") == [content_type] and
                      len(self.headers.get_all("Content-Length", [])) == 1 and not self.headers.get("Transfer-Encoding"),
                      "请求格式不符合要求")
            size = int(self.headers["Content-Length"])
            p.require(0 < size <= (p.MAX_ARCHIVE if upload else 2048), "文件为空或超出大小限制")
            raw = self.rfile.read(size)
            p.require(len(raw) == size, "传输中断")
            if upload:
                with tempfile.TemporaryDirectory() as directory:
                    archive = Path(directory).resolve() / "upload.zip"
                    archive.write_bytes(raw)
                    data = p.stage(self.server.root, archive)
            else:
                params = p.decode(raw)
                p.require(isinstance(params, dict), "参数错误")
                data = self.action(self.server.root, params)
            self.reply(200, p.encode(data))
        except (ValueError, OSError) as exc:
            self.reply(400, p.encode({"error": str(exc)}))

    def action(self, root, params):
        state = p.status(root)
        if self.path == "/api/status":
            return dict(state, root=str(root), preview=self.server.preview)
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
    args = parser.parse_args()
    root = p.plain(args.root)
    p.status(root)
    with ThreadingHTTPServer((HOST, args.port), Desk) as desk, ThreadingHTTPServer((HOST, args.preview_port), Preview) as preview:
        desk.root = preview.root = root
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
