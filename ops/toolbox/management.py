"""Desktop editorial workspace. Private state is never read by the public site."""
import datetime as dt
import functools
import hashlib
from html.parser import HTMLParser
import os
from pathlib import Path
import re
import secrets
import shutil
import threading
import time

import publish as p
import media
import replacements as images

HERE = Path(__file__).resolve().parent
SITE = HERE.parents[1]
BUILT = SITE / "public" / "team-web"
ROUTES = p.decode((SITE / "team-web" / "routes.json").read_bytes())
EMPTY = {"edits": [], "note": None}
ADMIN = {"id": "owner", "name": "管理员", "role": "owner"}
ROLES = ("editor", "reviewer", "viewer")
PERMISSIONS = {
    "editor": {"page", "pages", "save", "submit", "media", "media-file", "media-source",
               "media-upload", "media-update", "restore"},
    "reviewer": {"page", "pages", "approve", "return", "media", "media-file"},
    "viewer": {"page", "pages"},
}
LOCK = threading.RLock()


def now():
    return dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).strftime("%Y-%m-%d %H:%M:%S")


def private(root):
    directory = p.plain(root / ".desk")
    directory.mkdir(mode=0o700, exist_ok=True, parents=True)
    return directory


def get(path, fallback):
    path = p.plain(path)
    return p.decode(p.read(path, 16 * p.MIB)) if path.exists() else fallback


def put(path, data):
    raw = p.encode(data)
    p.require(len(raw) <= 16 * p.MIB, "记录过大，请先整理")
    p.atomic(path, raw)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def log(root, who, action, target):
    # Append only. No headers, credentials, raw URLs, form contents or analytics.
    item = {"time": now(), "name": who["name"], "id": who["id"], "action": action, "target": target}
    with p.plain(private(root) / "activity.jsonl").open("ab") as out:
        out.write(p.encode(item) + b"\n")


def activity(root, count=150):
    path = p.plain(private(root) / "activity.jsonl")
    if not path.exists():
        return []
    with path.open("rb") as f:
        end = f.seek(0, 2)
        f.seek(max(0, end - 256 * 1024))
        if end > 256 * 1024:
            f.readline()
        return [p.decode(line) for line in f.readlines()[-count:]][::-1]


def text(value, limit, required=False):
    p.require(isinstance(value, str) and len(value) <= limit and
              not any(ord(k) < 32 and k != "\n" for k in value) and
              (not required or value.strip()), f"请填写有效文本，最多 {limit} 字")
    return value.strip()


def accounts(root):
    return get(private(root) / "members.json", {})


def member(server, params):
    root = server.root
    people = accounts(root)
    action = params.get("action")
    uid = params.get("id")
    result = {}
    if action == "create":
        p.require(len(people) < 100 and params.get("role") in ROLES, "成员数量或角色无效")
        name = text(params.get("name"), 30, True)
        p.require(name.isprintable() and name != ADMIN["name"] and all(x["name"] != name for x in people.values()), "成员名称不可用")
        uid = secrets.token_hex(8)
        people[uid] = dict(name=name, id=uid, role=params["role"], active=False, revision=1)
    else:
        p.require(isinstance(uid, str) and uid in people, "未找到成员")
        row = people[uid]
        p.require(type(params.get("revision")) is int and row["revision"] == params.get("revision"), "角色已经变更，请刷新")
        if action == "change":
            p.require(params.get("role") in ROLES and type(params.get("active")) is bool, "成员配置无效")
            p.require(not params["active"] or server.team, "当前为个人模式，不能开通成员访问")
            row.update(role=params["role"], active=params["active"])
        elif action == "issue":
            p.require(server.team and row["active"], "当前未启用该成员")
            # Temporary capabilities stay in memory and die with the SSH session.
            result["link"] = f"http://127.0.0.1:{server.server_port}/#" + secrets.token_urlsafe(32)
        elif action == "revoke":
            row["active"] = False
        else:
            raise ValueError("无效的成员操作")
        row["revision"] += 1
    put(private(root) / "members.json", people)
    server.grants.pop(uid, None)
    if result:
        server.grants[uid] = (digest(result["link"].split("#")[1].encode()), time.monotonic() + 3600, people[uid]["revision"])
    log(root, ADMIN, {"create":"预设成员","issue":"签发一小时访问","revoke":"停用成员","change":"调整权限"}[action],
        people[uid]["name"] + " / " + people[uid]["role"])
    return result


def identify(server, key):
    if not key or not key.isascii() or len(key) > 128:
        return
    if secrets.compare_digest(server.token, key):
        return ADMIN
    if getattr(server, "team", False):
        for uid, (expected, expires, revision) in list(server.grants.items()):
            if time.monotonic() < expires and secrets.compare_digest(expected, digest(key.encode())):
                row = accounts(server.root).get(uid)
                if row and row["active"] and row["revision"] == revision:
                    return row


class Fields(HTMLParser):
    def __init__(self):
        super().__init__()
        self.main = False
        self.pending = None
        self.fields = {}
        self.title = ""

    def handle_starttag(self, tag, attrs):
        if tag == "main":
            self.main = True
        self.pending = None
        if tag == "title" or self.main and tag in ("h1", "h2", "h3", "h4", "p", "li"):
            self.pending = tag
            self.buffer = ""

    def handle_data(self, data):
        if self.pending:
            self.buffer += data

    def handle_endtag(self, tag):
        if tag == "main":
            self.main = False
        if self.pending == tag:
            raw = self.buffer.strip()
            if tag == "title":
                self.title = raw.split(" · ")[0]
            elif raw and len(raw) <= 6000 and not raw.isnumeric():
                k = (tag, raw)
                self.fields[k] = self.fields.get(k, 0) + 1
        self.pending = None


def check_key(key):
    p.require(isinstance(key, str) and key.count("/") == 1, "页面标识无效")
    loc, name = key.split("/")
    p.require(loc in ("zh", "en") and name in ROUTES, "页面不存在")
    return loc, name


@functools.lru_cache(maxsize=72)
def source(key):
    loc, name = check_key(key)
    parser = Fields()
    parser.feed(p.read(BUILT / loc / (name + ".html"), 2*p.MIB).decode())
    return dict(title=({"zh":"首页","en":"Home"}[loc] if name == "home" else parser.title) or name,
                path=("/" + loc + "/" + ROUTES[name]).rstrip("/"),
                key=key, fields=[dict(tag=t, before=s, count=n) for (t,s),n in parser.fields.items()])


def clean(root, key, content, publishing=False):
    p.require(isinstance(content, dict) and set(content) == {"edits","note"}, "页面结构无效")
    valid = {(f["tag"], f["before"]) for f in source(key)["fields"]}
    edits = []
    p.require(isinstance(content["edits"], list), "正文格式错误")
    for edit in content["edits"]:
        p.require(isinstance(edit,dict), "段落有误")
        tag, before = edit.get("tag"), edit.get("before")
        p.require(isinstance(tag,str) and isinstance(before,str) and (tag,before) in valid,
                  "原文已发生变化，请按官网当前内容重新编辑")
        valid.remove((tag,before))
        after = text(edit.get("after"),6000,True)
        if before != after:
            edits.append(dict(tag=tag,before=before,after=after))
    note = content["note"]
    if note is not None:
        p.require(isinstance(note,dict), "图文内容错误")
        title, body = text(note.get("title"),110,True), text(note.get("body"),6000,True)
        image, alt, credit = text(note.get("image",""),64), "", ""
        if image:
            item = images.get(private(root), image)
            p.require(item["approved"] and not item["archived"] and item["credit"], "图片已归档或尚未确认公开授权")
            alt, credit = text(note.get("alt"),180,True),item["credit"]
            if publishing:
                raw, _ = images.read(private(root), image)
                image = digest(raw)
                p.atomic(root/"pages"/"images"/image, raw)
        note = dict(title=title,body=body,image=image,alt=alt,credit=credit)
    data = dict(edits=edits, note=note)
    p.require(len(p.encode(data)) <= 96 * 1024, "单页改动请控制在 96 KiB 内")
    return data


def box(root, key):
    loc, name = check_key(key)
    return private(root) / "pages" / loc / name


def state(root, key):
    return get(box(root,key) / "state.json", dict(revision=0, status="live", live=EMPTY,
             draft=EMPTY, version=0, updated="", by="", comment="", author=""))


def pages(root):
    rows = []
    for name in ROUTES:
        for loc in ("zh","en"):
            key = loc+"/"+name
            data = source(key)
            status = state(root,key)
            rows.append({"key":key, "title":data["title"], "path":data["path"],"count":len(data["fields"]),
                         **{k:status[k] for k in ("status","updated","version","by")}})
    return rows


def detail(root, key):
    row = state(root,key)
    versions = []
    for n in range(row["version"], max(0,row["version"]-30),-1):
        part = get(box(root,key)/f"{n}.json",None)
        if part:
            versions.append({k:part[k] for k in ("version","updated","by","summary")})
    return dict(**source(key), **row, history=versions)


def reconcile(root):
    # Finish an interrupted publication. Always persist the recovery record before
    # the single public registry swap; until then the previous website is intact.
    pending = private(root)/"pending.json"
    if not pending.exists():
        return
    task = get(pending,None)
    if "slot" in task:
        # Idempotent recovery, including loss of the process after the public swap.
        if task["projection"] is not None:
            put(root/"pages"/"live.json", task["projection"])
        put(images.path(private(root), task["id"]), task["slot"])
        for key, change in task["changes"].items():
            target = box(root, key)
            put(target / (str(change["state"]["version"])+".json"), change["record"])
            put(target/"state.json", change["state"])
        pending.unlink()
        return
    target = box(root,task["key"])
    version = task["state"]["version"]
    put(target / f"{version}.json", task["record"])
    put(root/"pages"/"live.json", task["projection"])
    put(target/"state.json",task["state"])
    pending.unlink()


def edit(root, who, action, params):
    key = params.get("key")
    check_key(key)
    row = state(root,key)
    p.require(type(params.get("revision")) is int and params["revision"] == row["revision"], "页面已被更新，请重新打开核对")
    status = row["status"]
    if action in ("save","restore"):
        p.require(status not in ("pending","approved") or who["role"]=="owner", "审核期间不可修改，请先退回")
        if action == "restore":
            n = params.get("version")
            p.require(type(n) is int and 0<=n<=row["version"], "版本号无效")
            data = get(box(root,key)/f"{n}.json",{})["content"] if n else EMPTY
        else:
            data = params.get("content")
        updated = clean(root,key,data)
        row.update(status="draft",draft=updated,comment="",author=who["id"])
    elif action == "discard":
        row.update(draft=row["live"], status="live",comment="",author="")
    elif action == "submit":
        p.require(status=="draft" and row["draft"]!=row["live"],"请先保存改动")
        row.update(status="pending",comment="")
    elif action in ("return","approve"):
        p.require(status in (("pending","approved") if action=="return" else ("pending",)), "当前没有待审版本")
        p.require(who["id"]!=row["author"] or who["role"]=="owner", "不能审核自己的草稿")
        row.update(status="draft" if action=="return" else "approved",
                   comment=text(params.get("comment",""),500,action=="return"))
    elif action == "publish":
        p.require(who["role"]=="owner" and status in ("draft","approved") and row["draft"] != row["live"],
                  "请先保存新内容，待审内容需要完成审核")
        p.require(status=="approved" or row["author"]=="owner","请先完成成员内容审核")
        p.require(params.get("confirmed") is True,"请确认发布")
        p.require(clean(root,key,row["draft"])==row["draft"],"图片信息已变更，请重新保存并审核")
        public = clean(root,key,row["draft"],True)
        view = get(root/"pages"/"live.json",{"schema":1,"pages":{}})
        if public==EMPTY:
            view["pages"].pop(key,None)
        else:
            view["pages"][key] = public
        p.require(len(p.encode(view))<=8*p.MIB, "页面数据总量超过上限")
        row.update(status="live",live=row["draft"],version=row["version"]+1,comment="",author="")
    else:
        raise ValueError("未识别的操作")
    row.update(revision=row["revision"]+1, by=who["name"],updated=now())
    if action=="publish":
        record = dict(version=row["version"],updated=row["updated"],by=row["by"],content=row["live"],
                      summary=f'{len(public["edits"])} 处正文调整' + ("，附图文" if public["note"] else ""))
        put(private(root)/"pending.json",dict(key=key,record=record,state=row,projection=view))
        reconcile(root)
    else:
        put(box(root,key)/"state.json",row)
    log(root,who,{"save":"保存草稿","restore":"载入历史版本","discard":"放弃草稿","submit":"提交审核",
                  "approve":"审核通过","return":"退回修改","publish":"发布页面"}[action],source(key)["path"])
    return detail(root,key)


@functools.lru_cache(maxsize=1)
def catalogues():
    import gzip
    output = []
    for name, key, title in (("v4","uncultured","微藻候选库"),("copepods","copepods","桡足类"),
                             ("rotifers","rotifers","轮虫"),("cladocerans","cladocerans","枝角类")):
        match = re.search(r"/team-web/("+name+r"-[0-9a-f]+)/index.html", (BUILT/"zh"/(key+".html")).read_text("utf-8"))
        if not match:
            continue
        folder = BUILT / match[1]
        if name=="v4":
            count = len(p.decode(gzip.decompress((folder/"payload.bin").read_bytes()))["arr"])
        elif name=="copepods":
            count = len(p.decode(gzip.decompress((folder/"db.bin").read_bytes()))[0])
        else:
            count = len(p.decode((folder/"db.json").read_bytes())["db"])
        output.append(dict(title=title,key=key,version=folder.name.split("-")[-1],count=count,
                           path=source("zh/"+key)["path"]))
    return output


def overview(root):
    disk = shutil.disk_usage(root)
    mem = {}
    if Path("/proc/meminfo").exists():
        for line in Path("/proc/meminfo").read_text().splitlines():
            if line.split(":")[0] in ("MemTotal","MemAvailable"):
                mem[line.split(":")[0]] = int(line.split()[1])*1024
    release = SITE/".release-sha"
    return dict(pages=pages(root), tools=p.status(root)["tools"], images=len(images.catalog(private(root))),
                events=activity(root,6), catalogues=catalogues(), disk=[disk.used,disk.total],
                memory=[mem.get("MemTotal",0)-mem.get("MemAvailable",0),mem.get("MemTotal",0)],
                cpus=os.cpu_count(),load=round(os.getloadavg()[0],2) if hasattr(os,"getloadavg") else None,
                release=release.read_text().strip()[:12] if release.is_file() else "", time=now())


def _image_usage(root, key):
    folder = private(root)
    base = media.get(folder, key)
    slot = images.record(folder, key)
    item = images.effective(base, slot, lambda k: media.get(folder, k))
    asset = images.asset(key)
    used, notes = [], {}
    blocked = "请先取消归档" if item["archived"] else ""
    for name in ROUTES:
        for loc in ("zh", "en"):
            page = loc + "/" + name
            row = state(root, page)
            live = (row["live"].get("note") or {}).get("image") == key
            draft = (row["draft"].get("note") or {}).get("image") == key
            if (live or draft) and row["status"] != "live":
                blocked = "这张图涉及尚未发布的图文，请先处理草稿或审核。" + source(page)["path"]
            if live:
                notes[page] = row
            if live or (asset and asset in images.uses(BUILT, page)):
                entry = source(page)
                used.append(entry["title"] + " · " + entry["path"])
    # No client-supplied paths. Bind confirmation to the original file, every
    # affected note revision and the current version, even after a rollback.
    stamp = digest(p.encode([key, base["revision"], slot["revision"], used,
                             {name: r["revision"] for name,r in notes.items()}]))
    return dict(item=item, pages=used, stamp=stamp, blocked=blocked), base, slot, asset, notes


def image_info(root, key):
    info, base, slot, _, _ = _image_usage(root, key)
    previous = []
    for i in range(len(slot["versions"])-1, max(-1,len(slot["versions"])-31), -1):
        version = slot["versions"][i]
        prior = slot["versions"][i-1] if i else None
        item = media.get(private(root),prior["file"]) if prior else base
        previous.append(dict(name=item["name"], title=prior["title"] if prior else item["title"],
                             updated=version["updated"]))
    return dict(**info, history=previous)


def change_image(root, who, action, params):
    p.require(who["role"]=="owner" and action in ("image-replace","image-restore"), "仅管理员可以更换官网图片")
    folder = private(root)
    key = params.get("id")
    info, base, slot, asset, notes = _image_usage(root, key)
    p.require(info["stamp"] == params.get("stamp"), "图片或引用页面已更新，请刷新并重新确认")
    p.require(not info["blocked"], info["blocked"])
    versions = slot["versions"]
    updated = now()
    if action == "image-replace":
        p.require(params.get("approved") is True, "请核对新图的公开授权")
        title, credit = media._text(params.get("title"),120,True), media._text(params.get("credit"),360,True)
        file = params.get("replacement")
        candidate = media.get(folder, file)
        p.require(candidate["source"] == "upload" and not candidate["archived"], "请先上传未归档的新图")
        p.require(file != key and file != images.current(key,slot), "已在使用相同图片，请选择新文件")
        alts = {name: row["live"]["note"]["alt"] for name,row in notes.items()}
        versions.append(dict(file=file, title=title, credit=credit, updated=updated, alts=alts))
        label = "替换图片"
    else:
        p.require(versions, "没有可恢复的旧图")
        alts = versions.pop()["alts"]
        label = "恢复图片"
    slot["revision"] += 1
    p.require(len(p.encode(slot)) <= 4*p.MIB, "图片版本记录过大，请先整理")
    result = images.effective(base, slot, lambda k: media.get(folder, k))
    p.require(not notes or result["approved"] and result["credit"] and not result["archived"],
              "旧图尚未获准用于补充图文。请先在引用页面移除补充配图，再恢复旧图。")
    view, changes = None, {}
    if asset or notes:
        view = get(root/"pages"/"live.json", {"schema":1,"pages":{}})
        p.require(view.get("schema")==1 and isinstance(view.get("pages"),dict), "页面记录异常")
    # Validate even library-only versions before committing. Public bytes
    # are reachable exclusively through the approved snapshot below.
    raw, _ = media.read(folder, images.current(key,slot))
    if notes or asset and versions:
        image = digest(raw)
        p.atomic(root/"pages"/"images"/image, raw)
    if asset:
        assets = view.setdefault("assets", {})
        if versions:
            assets[asset] = dict(image=image,title=result["title"],credit=result["credit"])
        else:
            assets.pop(asset,None)  # The original CSS, credit and link take over.
        if not assets:
            view.pop("assets")
    for name,row in notes.items():
        public = view["pages"].get(name)
        p.require(public and public.get("note"), "页面记录不完整，请先核对已发布的图文")
        note = row["live"]["note"]
        alt = alts.get(name,result["title"]) if action=="image-restore" else result["title"]
        note.update(alt=alt,credit=result["credit"])
        public["note"].update(image=image,alt=alt,credit=result["credit"])
        row.update(draft=row["live"], version=row["version"]+1, revision=row["revision"]+1,
                   updated=updated, by=who["name"])
        record = dict(version=row["version"],updated=updated,by=who["name"],content=row["live"],summary=label)
        changes[name] = dict(state=row, record=record)
    p.require(len(p.encode(view))<=8*p.MIB,"页面数据总量超过上限")
    put(folder/"pending.json", dict(id=key, slot=slot, changes=changes, projection=view))
    reconcile(root)
    log(root, who, label, info["item"]["name"] + " → " + result["name"] + f'（{len(info["pages"])} 页）')
    return dict(item=result, pages=info["pages"])
