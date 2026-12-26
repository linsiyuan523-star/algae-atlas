"""Prepare an owner-reviewed UTF-8 tool without running its scripts.

The dependency checks catch common incompatibilities. They cannot assess trust
or detect arbitrary runtime requests. The existing pack checks and CSP apply.
"""
from array import array
from html.parser import HTMLParser
from pathlib import Path
import re
import tempfile

import publish as p

MAX_HTML = 4 * p.MIB
DEPENDENCY = "单个 HTML 不能依赖其他文件或网络资源。请内嵌所需资源，或改用完整 ZIP 发布包。"


def _css(text):
    text = re.sub(r"/\*.*?(?:\*/|\Z)", "", text, flags=re.S)
    p.require(not re.search(r"@import\b", text, re.I), DEPENDENCY)
    for match in re.finditer(r"""\burl\s*\(\s*['"]?\s*([^'"\s)]*)""", text, re.I):
        p.require(match[1].lower().startswith(("#", "data:image/")), DEPENDENCY)


def _label(text, limit):
    clean = " ".join(text.split()).replace("<", "＜").replace(">", "＞")
    clean = "".join(c for c in clean if c.isprintable())
    return clean.encode("utf-16-le")[:2 * limit].decode("utf-16-le", "ignore").strip()


class _Page(HTMLParser):
    """Splice only script tags. Never serialize the rest of the uploaded HTML."""

    def __init__(self, text):
        super().__init__()
        self.text = text
        self.lines = array("I", [0])
        self.lines.extend(m.end() for m in re.finditer("\n", text))
        self.out = []
        self.cursor = 0
        self.script = None
        self.files = {}
        self.title = []
        self.description = ""
        self.in_title = self.in_style = False
        self.head = self.closed_head = False

    def _position(self):
        line, column = self.getpos()
        return self.lines[line - 1] + column

    def handle_startendtag(self, tag, attrs):
        p.require(tag not in ("script", "style", "title", "head"), "请使用成对的 HTML 标签。")
        super().handle_startendtag(tag, attrs)

    def handle_starttag(self, tag, attrs):
        fields = dict(attrs)
        p.require(len(fields) == len(attrs), "HTML 属性重复")
        p.require(not any(name.startswith("on") for name in fields),
                  "网页含内联事件（例如 onclick）。请先改为用 addEventListener 绑定事件。")
        if "style" in fields:
            _css(fields["style"] or "")
        for name, value in attrs:
            value = (value or "").strip().lower()
            if name in ("srcset", "imagesrcset"):
                raise ValueError(DEPENDENCY)
            if (name in ("src", "poster", "background") or
                    name in ("href", "xlink:href") and tag not in ("a", "area")):
                p.require((tag != "script" and value.startswith("data:image/")) or
                          (tag in ("use", "image") and value.startswith("#")), DEPENDENCY)
        if tag == "head":
            p.require(not self.head, "页面只能包含一个 head。")
            self.head = True
        elif tag == "title" and not self.closed_head:
            self.in_title = True
        elif tag == "meta":
            if not self.closed_head and (fields.get("name") or "").strip().lower() == "description":
                self.description = fields.get("content") or ""
            if "charset" in fields:
                p.require((fields["charset"] or "").strip().lower() in ("utf-8", "utf8"),
                          "请将网页另存为 UTF-8，并将 charset 设为 utf-8。")
        elif tag == "style":
            self.in_style = True
        elif tag == "script":
            kind = (fields.get("type") or "").strip().lower()
            p.require(kind in ("", "module", "text/javascript", "application/javascript",
                               "text/ecmascript", "application/ecmascript"),
                      "仅支持普通 JavaScript 和独立模块。请将数据脚本块改为 JavaScript 常量。")
            p.require(not {"href", "xlink:href", "src", "integrity", "charset"}.intersection(fields), DEPENDENCY)
            p.require(kind == "module" or not {"async", "defer"}.intersection(fields),
                      "请移除内嵌普通脚本的 async 和 defer 属性，避免改变执行顺序。")
            pos = self._position()
            self.out.append(self.text[self.cursor:pos])
            self.script = (pos, self.get_starttag_text(), kind)

    def handle_data(self, data):
        if self.in_style:
            _css(data)
        elif self.in_title:
            self.title.append(data)

    def handle_endtag(self, tag):
        if tag == "script":
            p.require(self.script is not None, "script 标签未配对。")
            pos, start, kind = self.script
            self.cursor = self._position()
            code = self.text[pos + len(start):self.cursor]
            p.require(not re.search(r"""\bimport\s*\(\s*['"]""", code), DEPENDENCY)
            if kind == "module":
                static_import = r"""(?:^|[;}])[ \t]*(?:import\b\s*['"{*\w]|export\b[^;\n]*\bfrom\s*['"])"""
                p.require(not re.search(static_import, code, re.M), DEPENDENCY)
            p.require(len(self.files) < p.MAX_FILES - 1, "页面脚本数量超过上限，请合并部分脚本。")
            name = f"inline-{len(self.files)+1}.js"
            self.files[name] = code.encode("utf-8") or b"\n"
            self.out.append(start[:-1] + f' src="./{name}">')
            self.script = None
        elif tag == "head":
            p.require(self.head and not self.closed_head, "head 标签未配对。")
            self.closed_head = True
        elif tag == "title":
            self.in_title = False
        elif tag == "style":
            self.in_style = False


def _convert(raw):
    p.require(0 < len(raw) <= MAX_HTML, "请选择非空且不超过 4 MiB 的单个 HTML。")
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise ValueError("请将网页另存为 UTF-8 编码的 HTML。") from exc
    p.require("\0" not in text, "文件含有无效字符，请选择 UTF-8 网页。")
    page = _Page(text)
    try:
        page.feed(text)
        page.close()
    except AssertionError as exc:
        raise ValueError("HTML 标签错误。") from exc
    p.require(page.closed_head and not (page.in_title or page.in_style or page.script),
              "请上传完整 HTML，检查 head、title、style 和 script 标签是否成对。")
    page.out.append(text[page.cursor:])
    entry = "".join(page.out).encode("utf-8")
    p.require(len(entry) <= p.limit("index.html"), "拆出脚本后 HTML 仍超过 1 MiB，请精简页面或使用 ZIP 发布包。")
    summary = dict(title=_label("".join(page.title), 80), description=_label(page.description, 240),
                   scripts=len(page.files))
    return summary, {"index.html": entry, **page.files}


def describe(raw: bytes):
    summary, files = _convert(raw)
    p.verify("index.html", files["index.html"], {"files": {k: p.record_of(v) for k, v in files.items()}})
    return summary


def package(raw: bytes, meta: dict, output: Path):
    p.check_meta(meta)
    _, files = _convert(raw)
    with tempfile.TemporaryDirectory() as directory:
        source = Path(directory).resolve()
        (source / "tool.json").write_bytes(p.encode(meta))
        for name, data in files.items():
            (source / name).write_bytes(data)
        return p.pack(source, output)
