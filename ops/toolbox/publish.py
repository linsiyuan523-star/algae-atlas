#!/usr/bin/env python3
"""Publish reviewed static tools to a dedicated local directory, outside the site.

The web process only reads this directory. A ZIP never supplies commands or paths
to extract. Staging writes immutable objects. The only public switch is an atomic
replace of registry.json. Package checks do not substitute for reviewing the JS.
"""

import argparse
from contextlib import contextmanager
import hashlib
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import stat
import struct
import tempfile
from zipfile import BadZipFile, ZIP_DEFLATED, ZIP_STORED, ZipFile
import zlib

MIB = 1024 * 1024
MAX_ARCHIVE = 65 * MIB
MAX_TOTAL = 64 * MIB
MAX_FILES = 128
META = {"slug", "section", "title", "description", "version"}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def slug_ok(value):
    return isinstance(value, str) and re.fullmatch(r"[a-z][a-z0-9-]{0,47}", value)


def version_ok(value):
    return isinstance(value, str) and re.fullmatch(r"(?:0|[1-9]\d{0,5})(?:\.(?:0|[1-9]\d{0,5})){2}", value, re.ASCII)


def filename_ok(name):
    return (isinstance(name, str) and len(name) <= 96 and ".." not in name and
            name not in ("manifest.json", "tool.json") and
            (name == "index.html" or re.fullmatch(r"[a-z0-9][a-z0-9._-]*\.(js|css|json|png|jpg|webp|woff2)", name)))


def encode(data):
    return json.dumps(data, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")


def decode(data):
    def unique(pairs):
        result = dict(pairs)
        require(len(result) == len(pairs), "JSON 中存在重复字段")
        return result

    try:
        return json.loads(data.decode("utf-8"), object_pairs_hook=unique)
    except (RecursionError, UnicodeError, json.JSONDecodeError) as exc:
        raise ValueError("需要有效的 UTF-8 JSON 文件") from exc


def check_meta(data):
    require(isinstance(data, dict) and data.keys() == META, "工具信息字段错误")
    require(slug_ok(data["slug"]) and version_ok(data["version"]), "工具标识或版本格式错误")
    require(data["section"] in ("feeds", "resources", "learning"), "未知栏目")
    for name, limit in (("title", 80), ("description", 240)):
        field = data[name]
        require(isinstance(field, dict) and field.keys() == {"zh", "en"}, "缺少中英文信息")
        for text in field.values():
            require(isinstance(text, str) and text.isprintable() and 0 < len(text.encode("utf-16-le")) <= 2 * limit
                    and text.strip() == text
                    and "<" not in text and ">" not in text, "标题或简介不符合要求")


def metadata(manifest):
    return {k: manifest[k] for k in META}


def limit(name):
    return MIB if name == "index.html" else 16 * MIB


def check_manifest(data):
    require(isinstance(data, dict) and data.keys() == META | {"files"}, "清单字段错误")
    check_meta(metadata(data))
    files = data["files"]
    require(isinstance(files, dict) and len(files) <= MAX_FILES and "index.html" in files, "需要入口文件，且文件总数不能超过 128")
    total = 0
    for name, record in files.items():
        require(filename_ok(name), "只支持允许类型的单层小写文件名")
        require(isinstance(record, dict) and record.keys() == {"size", "sha256"}, "文件清单字段错误")
        require(isinstance(record["sha256"], str) and re.fullmatch("[0-9a-f]{64}", record["sha256"]), "文件摘要错误")
        require(type(record["size"]) is int and 0 < record["size"] <= limit(name), "单个文件大小异常")
        total += record["size"]
    require(total <= MAX_TOTAL, "解压后载荷过大")
    return data


class EntryCheck(HTMLParser):
    """Catch incompatible entry points early. Browsers must also enforce CSP."""

    def __init__(self, files):
        super().__init__()
        self.files = files
        self.script = False
        self.head = False

    def handle_starttag(self, tag, attrs):
        require(tag not in ("base", "iframe", "object", "embed", "frame", "frameset"), "禁止重设路径或嵌入外部页面")
        self.head |= tag == "head"
        fields = dict(attrs)
        require(len(attrs) == len(fields), "HTML 属性重复")
        for key, value in attrs:
            require(not key.startswith("on") and key != "srcdoc", "禁止内联事件")
            if value and key in ("href", "src", "xlink:href", "action", "formaction"):
                require(not re.match(r"(javascript|vbscript):", "".join(value.split()), re.I), "禁止脚本链接")
        if tag == "meta":
            require((fields.get("http-equiv") or "").strip().lower() != "refresh", "禁止重定向")
        if tag == "script":
            require(not set(fields).intersection(("href", "xlink:href")), "禁止外部脚本")
            self.local(fields.get("src"), ".js")
            self.script = True
        if tag == "link" and (fields.get("rel") or "").lower() == "stylesheet":
            self.local(fields.get("href"), ".css")

    def local(self, src, extension):
        path = (src or "").removeprefix("./")
        require(path in self.files and path.endswith(extension), "脚本及样式必须引用包内文件")

    def handle_endtag(self, tag):
        if tag == "script":
            self.script = False

    def handle_data(self, data):
        require(not self.script or not data.strip(), "禁止内嵌脚本")


def record_of(blob):
    return {"sha256": hashlib.sha256(blob).hexdigest(), "size": len(blob)}


def verify(name, blob, manifest):
    require(record_of(blob) == manifest["files"][name], f"{name} 大小或摘要不一致")
    if name == "index.html":
        parser = EntryCheck(manifest["files"])
        try:
            parser.feed(blob.decode("utf-8"))
            parser.close()
        except AssertionError as exc:
            raise ValueError("HTML 标签错误") from exc
        require(parser.head and not parser.script, "入口缺少 head 元素或 script 未闭合")
    return blob


def plain(path):
    path = Path(path).absolute()
    try:
        require(path == path.resolve(), "路径不得包含软链接或父目录跳转")
    except RuntimeError as exc:
        raise ValueError("路径中存在循环链接") from exc
    return path


def read(path, cap):
    path = plain(path)
    st = path.lstat()
    require(stat.S_ISREG(st.st_mode) and st.st_nlink == 1 and st.st_size <= cap, "文件类型或大小不符合要求")
    with path.open("rb") as src:
        data = src.read(cap + 1)
    require(len(data) == st.st_size, "读取中文件发生变化")
    return data


def archive_contents(archive):
    from io import BytesIO
    raw = read(archive, MAX_ARCHIVE)
    # This publisher emits a single, ordinary ZIP without a comment or ZIP64.
    # Bound the directory before ZipFile allocates one object per entry.
    require(len(raw) >= 22 and raw[-22:-18] == b"PK\x05\x06", "包格式不符合要求")
    disk, start, count, total, size, offset, comment = struct.unpack("<4H2IH", raw[-18:])
    require(disk == start == comment == 0 and count == total <= MAX_FILES + 1
            and size <= 65536 and offset + size == len(raw) - 22, "包内目录异常")
    try:
        with ZipFile(BytesIO(raw)) as z:
            entries = z.infolist()
            names = {item.filename for item in entries}
            require(len(names) == len(entries) <= MAX_FILES + 1 and "manifest.json" in names, "包内文件重复、过多或缺少清单")
            for item in entries:
                name = item.filename
                require(name == item.orig_filename and (name == "manifest.json" or filename_ok(name)), "包中存在非法文件名")
                require(not item.flag_bits & 1 and item.compress_type in (ZIP_STORED, ZIP_DEFLATED)
                        and stat.S_IFMT(item.external_attr >> 16) in (0, stat.S_IFREG), "不支持加密、链接或特殊文件")
            require(z.getinfo("manifest.json").file_size <= 65536, "清单过大")
            manifest = check_manifest(decode(z.read("manifest.json")))
            files = manifest["files"]
            names.remove("manifest.json")
            require(names <= files.keys(), "存在未登记的文件")
            blobs = {}
            for name in sorted(names):
                require(z.getinfo(name).file_size == files[name]["size"], "压缩文件大小与清单不符")
                blobs[name] = verify(name, z.read(name), manifest)
    except (BadZipFile, EOFError, RuntimeError, NotImplementedError, zlib.error) as exc:
        raise ValueError("无法读取 ZIP 发布包") from exc
    return manifest, blobs, len(raw)


def inspect(archive):
    manifest, blobs, size = archive_contents(archive)
    return {"manifest": manifest, "included": sorted(blobs), "omitted": sorted(manifest["files"].keys() - blobs.keys()), "bytes": size}


def pack(source, output, since=None):
    source = plain(source)
    output = plain(output)
    require(output.parent != source and not output.exists(), "请将新发布包放在源目录以外，不覆盖已有文件")
    info = decode(read(source / "tool.json", 16384))
    check_meta(info)
    files = {}
    total = 0
    for path in sorted(source.iterdir()):
        name = path.name
        if name == "tool.json":
            continue
        require(filename_ok(name) and len(files) < MAX_FILES, f"源目录中包含不支持的文件或文件过多: {name}")
        files[name] = read(path, limit(name))
        total += len(files[name])
        require(total <= MAX_TOTAL, "源文件总量过大")
    manifest = check_manifest({**info, "files": {k: record_of(v) for k, v in files.items()}})
    base = {}
    if since is not None:
        previous = inspect(since)["manifest"]
        require(previous["slug"] == info["slug"] and previous["version"] != info["version"], "增量包需要同一工具的其他版本")
        base = previous["files"]
    with tempfile.NamedTemporaryFile(dir=output.parent, delete=False) as tmp:
        temp = Path(tmp.name)
    try:
        with ZipFile(temp, "w", compression=ZIP_DEFLATED) as z:
            z.writestr("manifest.json", encode(manifest))
            for name, blob in files.items():
                verify(name, blob, manifest)
                if base.get(name) != manifest["files"][name]:
                    z.writestr(name, blob)
        result = inspect(temp)
        os.link(temp, output)
        return result
    finally:
        temp.unlink(missing_ok=True)


def atomic(path, data):
    plain(path.parent).mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        os.chmod(tmp, 0o644)
        os.replace(tmp, plain(path))
    finally:
        Path(tmp).unlink(missing_ok=True)


@contextmanager
def locked(directory):
    root = plain(directory)
    root.mkdir(parents=True, exist_ok=True)
    path = plain(root / ".lock")
    if path.exists():
        read(path, 1)
    with path.open("a+b") as lock:
        if os.name == "nt":
            import msvcrt
            lock.seek(0)
            msvcrt.locking(lock.fileno(), msvcrt.LK_LOCK, 1)
        else:
            import fcntl
            fcntl.flock(lock, fcntl.LOCK_EX)
        yield root


def manifest_path(root, slug, version):
    require(slug_ok(slug) and version_ok(version), "工具或版本格式错误")
    return plain(Path(root) / "releases" / slug / version / "manifest.json")


def read_manifest(root, slug, version):
    result = check_manifest(decode(read(manifest_path(root, slug, version), 65536)))
    require((slug, version) == (result["slug"], result["version"]), "清单与目录不一致")
    return result


def asset(root, manifest, name):
    require(name in manifest["files"], "该版本没有此文件")
    path = Path(root) / "objects" / manifest["files"][name]["sha256"]
    return verify(name, read(path, limit(name)), manifest)


def read_asset(root, slug, version, filename):
    return asset(root, read_manifest(root, slug, version), filename)


def releases(root, slug):
    require(slug_ok(slug), "工具标识错误")
    path = plain(root / "releases" / slug)
    if path.exists():
        for child in sorted(path.iterdir()):
            if manifest_path(root, slug, child.name).exists():
                yield read_manifest(root, slug, child.name)


def stage(root, archive):
    manifest, blobs, _ = archive_contents(archive)
    slug = manifest["slug"]
    with locked(root) as store:
        path = manifest_path(store, slug, manifest["version"])
        exists = path.exists()
        if exists:
            require(read_manifest(store, slug, manifest["version"]) == manifest, "该版本已有不同内容，请使用新版本号")
        files = manifest["files"]
        omitted = files.keys() - blobs.keys()
        if omitted:
            known = {r["sha256"] for old in releases(store, slug) for r in old["files"].values()}
            for name in omitted:
                require(files[name]["sha256"] in known, f"缺少 {name} 的同工具基线，请使用完整包")
                asset(store, manifest, name)
        added = reused = 0
        for name, record in files.items():
            obj = plain(store / "objects" / record["sha256"])
            if obj.exists():
                asset(store, manifest, name)
                reused += record["size"]
            else:
                require(name in blobs, "缺少增量包基线文件")
                atomic(obj, blobs[name])
                added += record["size"]
        if not exists:
            atomic(path, encode(manifest))
        return {"manifest": manifest, "addedBytes": added, "reusedBytes": reused}


def registry(root):
    path = plain(root / "registry.json")
    if not path.exists():
        return {"schema": 1, "tools": [], "published": {}, "history": {}}
    state = decode(read(path, 8 * MIB))
    require(isinstance(state, dict) and state.keys() == {"schema", "tools", "published", "history"}
            and state["schema"] == 1 and isinstance(state["tools"], list), "发布状态格式错误")
    for key in ("published", "history"):
        require(isinstance(state[key], dict), "版本信息格式错误")
        for slug, versions in state[key].items():
            require(slug_ok(slug) and isinstance(versions, list) and all(version_ok(v) for v in versions), "版本记录格式错误")
            require(set(versions).issubset(state["published"].get(slug, [])), "历史版本未曾发布")
    seen = set()
    for meta in state["tools"]:
        check_meta(meta)
        slug = meta["slug"]
        require(slug not in seen and meta["version"] in state["published"].get(slug, []), "生效版本重复或缺失")
        seen.add(slug)
    return state


def with_releases(root, state):
    folder = plain(root / "releases")
    tools = sorted(folder.iterdir()) if folder.exists() else []
    return {**state, "releases": [metadata(m) for tool in tools for m in releases(root, tool.name)]}


def status(root):
    directory = plain(root)
    return with_releases(directory, registry(directory))


_ANY = object()


def switch(root, slug, action, version=None, *, expected_active=_ANY, expected_prior=_ANY):
    require(action in ("activate", "rollback", "disable"), "未知操作")
    require(slug_ok(slug), "工具标识错误")
    with locked(root) as store:
        state = registry(store)
        current = {tool["slug"]: tool for tool in state["tools"]}
        history = state["history"].setdefault(slug, [])
        published = state["published"].setdefault(slug, [])
        if expected_active is not _ANY:
            require(current.get(slug, {}).get("version") == expected_active, "版本已经变化，请刷新后重试")
        if expected_prior is not _ANY:
            require(history and history[-1] == expected_prior, "回退目标已变化，请刷新后重试")
        if action == "rollback":
            require(history, "没有可回退的历史版本")
            version = history.pop()
        elif slug in current and current[slug]["version"] != version:
            history.append(current[slug]["version"])
        if action == "disable":
            require(slug in current, "工具当前未发布")
            del current[slug]
        else:
            manifest = read_manifest(store, slug, version)
            for name in manifest["files"]:
                asset(store, manifest, name)
            if version not in published:
                published.append(version)
            current[slug] = metadata(manifest)
            while history and history[-1] == version:
                history.pop()
        state["tools"] = list(current.values())
        result = with_releases(store, state)
        payload = encode(state)
        require(len(payload) <= 8 * MIB, "发布记录过大")
        atomic(store / "registry.json", payload)
        return result


def activate(root, slug, version):
    return switch(root, slug, "activate", version)


def rollback(root, slug):
    return switch(root, slug, "rollback")


def disable(root, slug):
    return switch(root, slug, "disable")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", help="Dedicated tool storage outside the website checkout")
    sub = parser.add_subparsers(dest="command", required=True)
    make = sub.add_parser("pack")
    make.add_argument("source")
    make.add_argument("output")
    make.add_argument("--since")
    for name in ("inspect", "stage"):
        sub.add_parser(name).add_argument("archive")
    for name in ("activate", "rollback", "disable", "withdraw"):
        cmd = sub.add_parser(name)
        cmd.add_argument("slug")
        if name == "activate":
            cmd.add_argument("version")
    sub.add_parser("status")
    args = vars(parser.parse_args())
    command = args.pop("command")
    root = args.pop("root")
    commands = {"inspect": inspect, "pack": pack, "stage": stage, "activate": activate, "disable": disable,
                "withdraw": disable, "rollback": rollback, "status": status}
    try:
        if command not in ("pack", "inspect"):
            require(root, "请指定 --root 独立存储目录")
            args["root"] = root
        print(json.dumps(commands[command](**args), ensure_ascii=False))
    except (OSError, ValueError) as exc:
        print(json.dumps({"error": str(exc)}, ensure_ascii=False))
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
