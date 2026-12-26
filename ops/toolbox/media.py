"""Immutable media files with distinct optimised, original and legacy versions."""
from functools import lru_cache
from hashlib import sha256
from pathlib import Path
import re
import struct
import subprocess
import threading
import time

import publish as p

SITE = Path(__file__).resolve().parents[2]
MAX_UPLOAD = 12 * p.MIB
MAX_SIZE = MAX_UPLOAD
MAX_ITEMS = 3000
TYPES = {".png": "png", ".jpg": "jpeg", ".jpeg": "jpeg", ".webp": "webp"}
SUFFIX = {"image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp"}
_CONVERTERS = threading.BoundedSemaphore(2)
# A fixed program and stdin keep image data and file names out of executable code.
_SHARP = r"""
const sharp = require('sharp');
sharp.concurrency(1);
sharp.cache(false);
(async () => {
  const raw = require('node:fs').readFileSync(0);
  const src = sharp(raw,{limitInputPixels:25000000,failOn:'warning'});
  const m = await src.metadata();
  if (m.format !== process.argv[1] || (m.pages||1) !== 1 || m.width>16384 || m.height>16384) throw Error();
  const resize = n => ({width:n,height:n,fit:'inside',withoutEnlargement:true});
  const mode = process.argv[2];
  let data = raw, info = m.autoOrient;
  if (mode !== 'original') {
    const legacy = mode === 'legacy';
    ({data,info} = await src.rotate().resize(resize(legacy ? 3200 : 1920))
      .webp({quality:legacy ? 91 : 82}).toBuffer({resolveWithObject:true}));
  }
  // Decoding for the thumbnail also validates the original beyond the header.
  const thumb = await sharp(data,{limitInputPixels:25000000,failOn:'warning'}).rotate()
    .resize(resize(480)).webp({quality:79}).toBuffer();
  const out = Buffer.alloc(12);
  out.writeUInt32BE(info.width,0);
  out.writeUInt32BE(info.height,4);
  out.writeUInt32BE(data.length,8);
  process.stdout.write(Buffer.concat([out,data,thumb]));
})().catch(() => {process.exitCode=1});
"""


def _static_png(raw):
    if not raw.startswith(b"\x89PNG\r\n\x1a\n"):
        return False
    # Check chunk boundaries, since a metadata field can itself contain "IDAT".
    offset = 8
    while offset + 12 <= len(raw):
        length, kind = struct.unpack_from(">I4s", raw, offset)
        offset += 12 + length
        if kind in (b"acTL", b"fcTL", b"fdAT"):
            return False
        if kind == b"IEND":
            return length == 0 and offset == len(raw)
    return False


def _validate(raw, kind, *, reencode=False):
    # Some cameras append data after JPEG EOI. The WebP encoder discards it.
    valid = ((kind == "jpeg" and raw.startswith(b"\xff\xd8\xff")
              and (reencode or raw.rstrip(b"\r\n\t \x00").endswith(b"\xff\xd9"))) or
             (kind == "png" and _static_png(raw)) or
             (kind == "webp" and len(raw) > 20 and raw[:4] == b"RIFF" and raw[8:12] == b"WEBP"
              and struct.unpack_from("<I", raw, 4)[0] + 8 == len(raw)
              and not (raw[12:16] == b"VP8X" and raw[20] & 2)))
    p.require(valid, "仅支持文件格式与扩展名一致的静态 JPG、PNG、WebP 图片")


def _convert(raw, kind, mode):
    with _CONVERTERS:
        try:
            result = subprocess.run(["node", "-e", _SHARP, kind, mode], cwd=SITE, input=raw,
                                    capture_output=True, timeout=25)
        except (FileNotFoundError, subprocess.TimeoutExpired) as exc:
            raise ValueError("图片处理服务未就绪或处理超时，请缩小图片后重试") from exc
    p.require(b"Cannot find module" not in result.stderr, "服务器缺少图片处理组件 sharp")
    p.require(result.returncode == 0 and len(result.stdout) > 12,
              "无法解码，请使用不超过 2500 万像素的静态 JPG、PNG 或 WebP")
    width, height, length = struct.unpack(">III", result.stdout[:12])
    p.require(0 < length <= MAX_UPLOAD and 12 + length < len(result.stdout), "网页副本过大，请先缩小图片")
    return width, height, result.stdout[12:12+length], result.stdout[12+length:]


def _directory(root):
    folder = p.plain(Path(root) / "media-library")
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    return folder


def _valid_id(value):
    p.require(isinstance(value, str) and re.fullmatch("[0-9a-f]{64}", value), "图片标识无效")


def _text(value, limit, required=False):
    p.require(isinstance(value, str) and len(value) <= limit and value.isprintable()
              and "<" not in value and ">" not in value and (not required or value.strip()),
              f"请填写有效的纯文本，最多 {limit} 字")
    return value.strip()


@lru_cache(maxsize=1)
def _credits():
    # Read only known literal fields from the site's attribution records. Never evaluate JS.
    info = {"oocystis-mark": ("团队标志", "广东海洋大学藻类团队 · 仅用于网站标识")}
    for name in ("site.js", "record.js"):
        source = SITE / "team-web" / name
        if source.is_file():
            text = source.read_text(encoding="utf-8")
            for key, title, author, license_ in re.findall(
                    r"^\s*(\w+):\[\['([^']*)','[^']*'\],'([^']*)','([^']*)'", text, re.M):
                info[key] = (title, author if license_ in ("team", "site") else author + " · " + license_)
    return info


# Legacy JPG and PNG files are independent of the current WebP assets.
# Do not transfer permissions based on a matching file name.
_LEGACY = {
    "bloom.jpg": ("海洋藻华影像", ""),
    "cultures.jpg": ("微藻培养物", "Tony Rees / CSIRO · CC BY 3.0"),
    "diatoms.jpg": ("显微镜下的硅藻", ""),
    "guandaofanyinqi.jpg": ("管道式反应器", ""),
    "photobioreactor.jpg": ("光生物反应器", ""),
    "tidai.jpg": ("校园猫替代图片", ""),
    "zhutu.png": ("藻类显微主题主图", ""),
}


@lru_cache(maxsize=512)
def _digest(path, size, mtime_ns, inode):
    return sha256(p.read(path, MAX_UPLOAD)).hexdigest()


def _existing():
    images = {}
    for group in ("team-assets", "images"):
        base = p.plain(SITE / "public" / group)
        if not base.is_dir():
            continue
        for path in sorted(base.rglob("*")):
            if path.suffix.lower() not in TYPES or path.is_symlink() or not path.is_file():
                continue
            try:
                stat = path.stat()
                if not 0 < stat.st_size <= MAX_UPLOAD or path.resolve() != path:
                    continue
                key = _digest(path, stat.st_size, stat.st_mtime_ns, stat.st_ino)
            except (ValueError, OSError):
                continue
            title, credit = (_credits().get(path.stem, (path.stem, "")) if group == "team-assets"
                             else _LEGACY.get(path.name, (path.stem, "")) if path.parent == base else (path.stem, ""))
            images.setdefault(key, ({"id": key, "title": title, "credit": credit, "approved": False,
                                      "archived": False, "revision": 0, "source": "site",
                                      "name": path.name, "size": stat.st_size, "created": 0}, path))
    return images


def _index(folder):
    path = p.plain(folder / "catalog.json")
    if not path.exists():
        return {}
    records = p.decode(p.read(path, 16 * p.MIB))
    p.require(isinstance(records, dict), "图库数据异常")
    return records


def _save(folder, records, item):
    records[item["id"]] = item
    p.require(len(records) <= MAX_ITEMS, "图片库已达到容量上限，请联系维护人员")
    p.atomic(folder / "catalog.json", p.encode(records))
    return item


def catalog(root):
    folder = _directory(root)
    items = {key: row for key, (row, _) in _existing().items()}
    for key, row in _index(folder).items():
        if row["source"] == "upload" or key in items:
            items[key] = row
    return sorted(items.values(), key=lambda r: (-r["created"], r["name"]))


def get(root, id):
    _valid_id(id)
    item = _index(_directory(root)).get(id)
    if item and item["source"] == "upload":
        return item
    original = _existing().get(id)
    p.require(original, "图片不存在或原图已经更换，请刷新")
    return item or original[0]


def _cache(folder, key, image, thumb, mime="image/webp"):
    p.atomic(folder / "web" / (key + SUFFIX[mime]), image)
    p.atomic(folder / "thumb" / (key + ".webp"), thumb)


def upload(root, raw, name, compress=True):
    p.require(isinstance(raw, bytes) and 0 < len(raw) <= MAX_UPLOAD, "单张图片不能超过 12 MiB")
    p.require(type(compress) is bool, "请选择是否自动压缩")
    name = _text(name, 180, True)
    p.require(not any(c in name for c in "/\\:") and not name.startswith(".")
              and Path(name).suffix.lower() in TYPES, "请使用有效的 JPG、PNG 或 WebP 文件名")
    kind = TYPES[Path(name).suffix.lower()]
    _validate(raw, kind, reencode=compress)
    mode = "web-1920-q82" if compress else "original"
    mime = "image/webp" if compress else "image/" + kind
    # Earlier upload and site IDs are the plain digest of the source file.
    key = sha256(mode.encode("ascii") + b"\0" + raw).hexdigest()
    folder = _directory(root)
    existing = _existing()
    if key in _index(folder):
        return {**get(root, key), "duplicate": True}
    width, height, image, thumb = _convert(raw, kind, mode)
    with p.locked(folder):
        records = _index(folder)
        if key in records:
            return {**records[key], "duplicate": True}
        p.require(len(records) < MAX_ITEMS, "图片库已达到容量上限，请联系维护人员")
        taken = {item["name"].casefold() for item in records.values()}
        taken.update(row["name"].casefold() for row, _ in existing.values())
        stem, suffix = Path(name).stem, Path(name).suffix
        count = 1
        while name.casefold() in taken:
            count += 1
            name = f"{stem} ({count}){suffix}"
        _cache(folder, key, image, thumb, mime)
        return _save(folder, records, {
            "id": key, "name": name, "title": Path(name).stem[:120], "credit": "", "source": "upload",
            "approved": False, "archived": False, "size": len(image), "width": width, "height": height,
            "originalSize": len(raw), "mime": mime, "compressed": compress,
            "created": time.time_ns() // 1000000, "revision": 1,
            "webHash": sha256(image).hexdigest(), "thumbHash": sha256(thumb).hexdigest(),
        })


def update(root, params):
    fields = {"id", "revision", "title", "credit", "approved", "archived"}
    p.require(isinstance(params, dict) and params.keys() <= fields and len(params) > 2, "更新字段有误")
    with p.locked(_directory(root)) as folder:
        item = get(root, params.get("id"))
        p.require(type(params.get("revision")) is int and params["revision"] == item["revision"],
                  "这张图片的资料已有变化，请刷新后重试")
        title = _text(params.get("title", item["title"]), 120, True)
        credit = _text(params.get("credit", item["credit"]), 360)
        changed = (title, credit) != (item["title"], item["credit"])
        approved = params.get("approved", False if changed else item["approved"])
        archived = params.get("archived", item["archived"])
        p.require(type(approved) is bool and type(archived) is bool, "授权或归档选项无效")
        p.require(not approved or credit, "请先填写图片出处和授权依据")
        return _save(folder, _index(folder), {**item, "title": title, "credit": credit,
                                              "approved": approved, "archived": archived,
                                              "revision": item["revision"] + 1})


def read(root, id, thumb=False):
    item = get(root, id)
    folder = _directory(root)
    mime = "image/webp" if thumb else item.get("mime", "image/webp")
    p.require(mime in SUFFIX, "图片格式无效")
    target = p.plain(folder / ("thumb" if thumb else "web") / (id + SUFFIX[mime]))
    if not target.exists() and item["source"] == "site":
        path = _existing()[id][1]
        raw = p.read(path, MAX_UPLOAD)
        p.require(sha256(raw).hexdigest() == id, "原图已更新，请刷新")
        _, _, image, preview = _convert(raw, TYPES[path.suffix.lower()], "legacy")
        _cache(folder, id, image, preview)
    data = p.read(target, MAX_UPLOAD)
    if item["source"] == "upload":
        p.require(sha256(data).hexdigest() == item["thumbHash" if thumb else "webHash"],
                  "文件与上传的图片不一致，请核实后再试")
    _validate(data, TYPES[SUFFIX[mime]])
    return data, mime


def source(root, key):
    """Read the best stored copy for editing, never the generated preview."""
    if get(root, key)["source"] == "upload":
        # Includes old uploads whose only retained copy is an encoded WebP.
        return read(root, key)
    _, path = _existing()[key]
    raw = p.read(path, MAX_UPLOAD)
    p.require(sha256(raw).hexdigest() == key, "原图已更新，请刷新")
    kind = TYPES[path.suffix.lower()]
    # Two legacy camera JPEGs include data after EOI. Only the authenticated
    # editor receives these exact bytes. Its export is freshly encoded.
    _validate(raw, kind, reencode=True)
    return raw, "image/" + kind
