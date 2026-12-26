"""Owner-only catalogue, under the desk's store lock.

Keep the independently built sources immutable. A single SQLite transaction
contains each reviewed change and its exact outgoing snapshot. Only that
snapshot is copied to the public path, never the database or a draft.
"""
from contextlib import closing
import csv
import gzip
import io
import json
import re
import sqlite3
import unicodedata

import management as m
import publish as p

MAX_IMPORT = 4 * p.MIB
MAX_LIVE = 8 * p.MIB
SCOPES = ("uncultured", "copepods", "rotifers", "cladocerans", "strains", "custom")
FIELDS = {"id": 71, "title": 160, "latin": 160, "group": 160, "region": 160,
          "aliases": 500, "summary": 1000, "source": 500}
LINK = {"from": 128, "to": 128, "relation": 100, "source": 500}
COLUMNS = dict(zip(("编号", "名称", "学名", "类群", "地区", "别名", "摘要", "来源"), FIELDS))
COLUMNS.update({"起点编号": "from", "终点编号": "to", "关系": "relation"})
CUSTOM = re.compile(r"custom:[a-zA-Z0-9_-]{1,64}")
SCHEMA = """
CREATE TABLE IF NOT EXISTS records(
  id TEXT PRIMARY KEY, scope TEXT NOT NULL, doc BLOB NOT NULL, terms TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS edges(
  src TEXT REFERENCES records(id) DEFERRABLE INITIALLY DEFERRED,
  dst TEXT REFERENCES records(id) DEFERRABLE INITIALLY DEFERRED,
  label TEXT NOT NULL, manual INTEGER NOT NULL, doc BLOB NOT NULL, terms TEXT NOT NULL,
  PRIMARY KEY (src, dst, label));
CREATE TABLE IF NOT EXISTS state(k TEXT PRIMARY KEY, v BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS history(revision INTEGER PRIMARY KEY, data BLOB NOT NULL);
"""


def _get(db, key, default=None):
    row = db.execute("SELECT v FROM state WHERE k=?", (key,)).fetchone()
    return json.loads(row[0]) if row else default


def _set(db, key, value):
    db.execute("INSERT OR REPLACE INTO state VALUES (?,?)", (key, p.encode(value)))


def _fold(value):
    return unicodedata.normalize("NFKC", value).casefold()


def _terms(row):
    return _fold(" ".join(row.values()))


def _write(db, rows, manual):
    db.executemany("INSERT INTO records VALUES (?,?,?,?)",
                   ((r["id"], r["id"].split(":", 1)[0], p.encode(r), _terms(r)) for r in rows["records"]))
    db.executemany("INSERT INTO edges VALUES (?,?,?,?,?,?)",
                   ((e["from"], e["to"], e["relation"], manual, p.encode(e), _terms(e)) for e in rows["links"]))


def _initialize(db, root):
    db.execute("PRAGMA foreign_keys=ON")
    db.executescript(SCHEMA)
    data = p.read(m.BUILT / "research-index.json.gz", 64*p.MIB)
    digest = m.digest(data)
    prior = _get(db, "base")
    if prior == digest:
        return
    p.require(prior or not (root / "research/live.json").exists(),
              "缺少私有数据库，请先从备份恢复，避免覆盖已发布记录。")
    source = p.decode(gzip.decompress(data))
    p.require(source["schema"] == 1 and source["records"] and
              all(r["id"].split(":", 1)[0] in SCOPES[:-1] for r in source["records"]),
              "科研基础索引格式不符合要求。")
    # Rebuilding an index must not reset owner data or reuse old confirmations.
    with db:
        db.execute("DELETE FROM edges WHERE manual=0")
        db.execute("DELETE FROM records WHERE scope!='custom'")
        _write(db, source, False)
        _set(db, "base", digest)
        if prior:
            _set(db, "revision", _get(db, "revision", 0)+1)


def _parse(raw):
    p.require(0 < len(raw) <= MAX_IMPORT, "请上传不超过 4 MiB 的 UTF-8 CSV 或 JSON。")
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeError as exc:
        raise ValueError("请将文件另存为 UTF-8 CSV 或 JSON。") from exc
    if text.lstrip().startswith(("{", "[")):
        data = p.decode(text.encode())
        if isinstance(data, list):
            data = {"records": data}
        p.require(isinstance(data, dict) and set(data) <= {"records", "links"} and
                  all(isinstance(rows, list) for rows in data.values()), "JSON 仅支持 records 和 links 数组。")
    else:
        reader = csv.reader(io.StringIO(text, newline=""), strict=True)
        try:
            header = [COLUMNS.get(k.strip(), k.strip()) for k in next(reader, [])]
            keys = set(header)
            p.require(header and len(header) == len(keys), "CSV 必须有表头，字段不能重复。")
            links = "from" in keys
            p.require(keys == LINK.keys() if links else {"id", "title", "source"} <= keys <= FIELDS.keys(),
                      "CSV 表头错误，请使用记录或关联模板，移除多余的列。")
            rows = []
            for row in reader:
                if not row:
                    continue
                p.require(len(row) == len(header), f"CSV 第 {reader.line_num} 行的列数与表头不同。")
                p.require(len(rows) < 5000, "每批最多 5,000 条记录和关联。")
                rows.append(dict(zip(header, row)))
            data = {"links" if links else "records": rows}
        except csv.Error as exc:
            raise ValueError(f"CSV 第 {reader.line_num} 行格式错误。") from exc
    p.require(0 < sum(map(len, data.values())) <= 5000, "每批需要 1 至 5,000 条记录和关联。")
    return data


def _text(value, maximum, where):
    p.require(isinstance(value, str), where+" 必须为文本。")
    value = value.strip()
    p.require(value.isprintable() and "<" not in value and ">" not in value and
              len(value.encode("utf-16-le")) <= 2*maximum,
              f"{where} 只接受单行纯文本，最多 {maximum} 字。")
    return value


def _edge_id(row):
    return row["from"], row["to"], row["relation"]


def _overlay(db):
    return {"records": [json.loads(row[0]) for row in db.execute(
                "SELECT doc FROM records WHERE scope='custom' ORDER BY id")],
            "links": [json.loads(row[0]) for row in db.execute(
                "SELECT doc FROM edges WHERE manual=1 ORDER BY src,dst,label")]}


def _changes(db, data):
    pending = []
    seen = set()
    for name, kind, fields, required in (("records","record",FIELDS,{"id","title","source"}),
                                         ("links","link",LINK,LINK.keys())):
        for n, entry in enumerate(data.get(name, []), 1):
            where = ("记录" if name=="records" else "关联")+f"第 {n} 条"
            p.require(isinstance(entry,dict) and required <= entry.keys() <= fields.keys(),
                      where+" 有缺失或未知字段，请核对模板。")
            row = {k: _text(v,fields[k],where+" "+k) for k,v in entry.items()}
            p.require(all(row[k] for k in required), where+" 的必填项不能为空，请核对来源和标识。")
            if kind=="record":
                key = row["id"]
                p.require(CUSTOM.fullmatch(key), where+" 编号应为 custom: 加 1 至 64 个英文字母、数字、下划线或短横线。")
                found = db.execute("SELECT doc FROM records WHERE id=?", (key,)).fetchone()
            else:
                key = _edge_id(row)
                p.require(key[0] != key[1], where+" 不能指向自身。")
                for identifier in key[:2]:
                    p.require(identifier in seen or db.execute("SELECT 1 FROM records WHERE id=?",
                              (identifier,)).fetchone(), f"{where} 找不到编号 {identifier}。")
                found = db.execute("SELECT doc,manual FROM edges WHERE src=? AND dst=? AND label=?", key).fetchone()
                p.require(not found or found[1], where+" 不能修改原库关联。")
            p.require(key not in seen, where+" 与本批其他条目重复。")
            seen.add(key)
            before = json.loads(found[0]) if found else None
            # Omitted optional fields keep their prior value. An explicit empty
            # field clears it and appears in the diff before confirmation.
            after = {**(before or dict.fromkeys(fields,"")), **row}
            if before != after:
                pending.append({"kind":kind, "before":before, "after":after})
    p.require(pending, "文件没有带来改动，未创建草稿。")
    return pending


def _combined(current, changes, revision):
    rows = {v["id"]:v for v in current["records"]}
    links = {_edge_id(v):v for v in current["links"]}
    for item in changes:
        row = item["after"]
        if item["kind"] == "record":
            rows[row["id"]] = row
        else:
            links[_edge_id(row)] = row
    p.require(len(rows)+len(links) <= 20000, "已超出 20,000 条补充记录和关联的总量。")
    data = dict(records=list(rows.values()),links=list(links.values()))
    p.require(len(p.encode(dict(data,schema=1,revision=revision))) <= MAX_LIVE,
              "已超出 8 MiB 的补充资料容量。")
    return data


def _flush(db, root):
    row = db.execute("SELECT v FROM state WHERE k='approved'").fetchone()
    if row:
        try:
            p.atomic(root/"research"/"live.json",row[0])
        except OSError as exc:
            raise ValueError("审核已确认，公开文件尚未同步。请检查磁盘空间和权限，再刷新重试。") from exc
        with db:
            db.execute("DELETE FROM state WHERE k='approved'")


def _status(db):
    counts = dict.fromkeys(SCOPES, 0)
    counts.update(db.execute("SELECT scope,COUNT(*) FROM records GROUP BY scope"))
    links, custom = db.execute("SELECT COUNT(*),COALESCE(SUM(manual),0) FROM edges").fetchone()
    changes = _get(db,"draft",[])
    summary = dict(added=0,updated=0,linksAdded=0,linksUpdated=0)
    for item in changes:
        added = item["before"] is None
        key = ("added" if added else "updated") if item["kind"]=="record" else ("linksAdded" if added else "linksUpdated")
        summary[key] += 1
    return dict(revision=_get(db,"revision",0),counts=counts,total=sum(counts.values()),links=links,
                customLinks=custom,canRollback=bool(db.execute("SELECT 1 FROM history LIMIT 1").fetchone()) and not changes,
                pending=summary if changes else None)


def _search(db, params, draft):
    q = _fold(_text(params.get("q",""),160,"搜索词"))
    original = params.get("q","").strip()
    exact = ":" in q and db.execute("SELECT 1 FROM records WHERE id=?",(original,)).fetchone()
    scope,view = params.get("scope",""),params.get("view","records")
    page,limit = params.get("page",1),params.get("limit",25)
    p.require(view in ("records","links","pending") and scope in ("",*SCOPES) and
              type(page) is int and 1<=page<=1000000 and type(limit) is int and 1<=limit<=100,
              "检索范围或分页参数有误。")
    offset = (page-1)*limit
    if view=="pending":
        words = q.split()
        # Match link endpoints by the same names and aliases as in the live view,
        # preferring changes that are themselves part of this batch.
        refs = {item["after"]["id"]:_terms(item["after"]) for item in draft if item["kind"]=="record"}
        exact = exact or original in refs
        def match(item):
            r = item["after"]
            ids = [r["id"]] if "id" in r else [r["from"],r["to"]]
            if scope and scope!="custom" and not any(k.startswith(scope+":") for k in ids):
                return False
            if exact:
                return original in ids
            if not words:
                return True
            terms = _terms(r)
            if item["kind"]=="link":
                for key in ids:
                    if key not in refs:
                        row = db.execute("SELECT terms FROM records WHERE id=?",(key,)).fetchone()
                        refs[key] = row[0] if row else ""
                    terms += " "+refs[key]
            return all(word in terms for word in words)
        rows = [item for item in draft if match(item)]
        items,total = rows[offset:offset+limit],len(rows)
    else:
        records = view=="records"
        source = "records r" if records else "edges r JOIN records a ON r.src=a.id JOIN records b ON r.dst=b.id"
        cond,args = ["1"],[]
        if scope:
            if records:
                cond.append("r.scope=?")
                args.append(scope)
            elif scope=="custom":
                cond.append("r.manual=1")
            else:
                cond.append("(a.scope=? OR b.scope=?)")
                args.extend([scope,scope])
        if exact:
            cond.append("r.id=?" if records else "(r.src=? OR r.dst=?)")
            args.extend([original] if records else [original,original])
        else:
            for word in q.split():
                cond.append("instr(r.terms,?)" if records else "(instr(r.terms,?) OR instr(a.terms,?) OR instr(b.terms,?))")
                args.extend([word] if records else [word]*3)
        base = " FROM "+source+" WHERE "+" AND ".join(cond)
        order = "r.id" if records else "r.src,r.dst,r.label"
        total = db.execute("SELECT COUNT(*)"+base,args).fetchone()[0]
        items = [json.loads(row[0]) for row in db.execute("SELECT r.doc"+base+" ORDER BY "+order+
                 " LIMIT ? OFFSET ?",args+[limit,offset])]
    return dict(revision=_get(db,"revision",0),items=items,page=page,limit=limit,total=total)


def _handle(db, root, name, params, raw):
    _initialize(db, root)
    _flush(db, root)
    if name=="research-status":
        return _status(db)
    draft = _get(db,"draft",[])
    if name=="research-search":
        return _search(db,params,draft)
    if name=="research-export":
        if params.get("pending") is True:
            return {"records":[i["after"] for i in draft if i["kind"]=="record"],
                    "links":[i["after"] for i in draft if i["kind"]=="link"]}
        return _overlay(db)
    p.require(name in ("research-import","research-discard","research-publish","research-rollback"),"未知科研库操作。")
    old = _get(db,"revision",0)
    p.require(type(params.get("revision")) is int and params["revision"]==old, "资料已变化，请刷新后重新核对。")
    revision = old+1
    with db:
        if name=="research-import":
            p.require(not draft,"请先审核发布或放弃现有草稿。")
            changes = _changes(db,_parse(raw))
            _combined(_overlay(db),changes,revision+1)
            _set(db,"draft",changes)
        elif name=="research-discard":
            p.require(draft,"没有待审核的草稿。")
            db.execute("DELETE FROM state WHERE k='draft'")
        else:
            p.require(params.get("confirmed") is True,"请先核对并确认公开数据变更。")
            if name=="research-publish":
                p.require(draft,"没有待发布的草稿。")
                current = _overlay(db)
                data = _combined(current,draft,revision)
                db.execute("INSERT INTO history VALUES (?,?)",(old,p.encode(current)))
                db.execute("DELETE FROM state WHERE k='draft'")
            else:
                p.require(not draft,"请先处理当前草稿。")
                back = db.execute("SELECT revision,data FROM history ORDER BY revision DESC LIMIT 1").fetchone()
                p.require(back,"没有可以回退的版本。")
                data = json.loads(back[1])
                db.execute("DELETE FROM history WHERE revision=?",(back[0],))
            db.execute("DELETE FROM edges WHERE manual=1")
            db.execute("DELETE FROM records WHERE scope='custom'")
            _write(db,data,True)
            _set(db,"approved",dict(data,schema=1,revision=revision))
        _set(db,"revision",revision)
    _flush(db,root)
    return _status(db)


def handle(root, name, params, raw):
    """The desk must check owner privileges and hold its private file lock."""
    dbfile = p.plain(m.private(root)/"research.sqlite3")
    if not dbfile.exists():
        dbfile.touch(mode=0o600,exist_ok=False)
    p.require(dbfile.is_file() and dbfile.stat().st_nlink==1,"科研库文件不可用。")
    try:
        with closing(sqlite3.connect(dbfile)) as db:
            return _handle(db,root,name,params,raw)
    except sqlite3.IntegrityError as exc:
        raise ValueError("存在重复或失效的关联，请检查两端编号及当前基础库。") from exc
    except sqlite3.Error as exc:
        raise RuntimeError("科研库暂不可用。") from exc
