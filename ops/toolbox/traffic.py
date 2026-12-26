"""Aggregate the site's existing combined access logs, without storing visitor records."""
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone
from functools import lru_cache
import gzip
from ipaddress import ip_address
import json
import os
from pathlib import Path
import re
import stat
from urllib.parse import urlsplit
import zlib


BJ = timezone(timedelta(hours=8))
ROUTES = json.loads((Path(__file__).resolve().parents[2] / "team-web/routes.json").read_text("utf-8"))
PATHS = {"/" + slug if slug else "": key for key, slug in ROUTES.items()}
TITLES = {
    "home": "首页", "team": "团队概况", "overview": "研究方向", "learning": "实验学习",
    "collab": "合作与联系", "feeds": "生物饵料与浮游动物", "copepods": "全球桡足类物种库",
    "rotifers": "全球轮虫物种库", "cladocerans": "全球枝角类物种库", "privacy": "隐私说明",
    "credits": "图片来源", "micro": "微藻研究", "macro": "大型海藻研究", "bloom": "近岸藻华与赤潮",
    "resources": "团队资源", "collection": "团队藻种资源库", "uncultured": "微藻候选库",
    "gdou406": "GDOU-406", "conticribra": "威氏海链藻", "borgei": "波吉卵囊藻", "chluse": "小球藻",
    "training": "新生入门", "practice": "易错题库", "simulations": "交互式实验", "balance": "分析天平",
    "pipette": "微量移液器", "centr": "离心机", "chamber": "血细胞计数板", "inverted": "倒置显微镜",
    "scope": "光学显微镜", "spec": "分光光度计", "plate": "酶标仪", "fluo": "叶绿素荧光仪",
    "oxygen": "溶解氧测定仪", "probe": "pH 与盐度测量仪", "quantum": "光合有效辐射计",
    "tools/feed-formulator": "通用饲料配方计算器",
}
MONTHS = {v: i for i, v in enumerate("Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(), 1)}
# Optional trailing fields are ignored, including any untrusted X-Forwarded-For values.
LOG = re.compile(
    r'^([^ ]+) [^ ]+ [^ ]+ \[([^\]]{20,30})\] "([^"]*)" (\d{3}) [\d-]+ "([^"]*)" "([^"]*)"(?: |$)')
STAMP = re.compile(r'(\d\d)/([A-Z][a-z]{2})/(\d{4}):(\d\d):(\d\d):(\d\d) ([+-])(\d\d)(\d\d)')
ROTATION = re.compile(r'access\.log(?:\.([1-9][0-9]{0,3})(?:\.gz)?)?$')
TOOL = re.compile(r'/tools/[a-z][a-z0-9-]{0,47}')
EVENT = re.compile(r'/toolbox/pages/(visit|search)/(zh|en)/([A-Za-z0-9_-]{1,60})')
PAGE = re.compile(r'/(zh|en)(/.*)?')
FILE = re.compile(r'/(?:[^/?#]+/)*[^/?#]+\.(pdf|zip|docx?|xlsx?|pptx?|csv|tsv|rar|7z)', re.I)
BOT = re.compile(
    r'bot|spider|crawl|slurp|curl|wget|headless|python|httpclient|go-http|scrapy|'
    r'phantomjs|selenium|playwright|puppeteer|lighthouse|pagespeed|uptime|monitor|'
    r'preview|facebookexternalhit|bytespider|archive\.org|bingpreview|yandex|'
    r'validator|httpx|axios|postman|powershell|java/|node-fetch|zgrab|scan|masscan', re.I)
BROWSER = re.compile(r'AppleWebKit/|Firefox/|Chrome/|Safari/|Trident/|MSIE |Opera/|Gecko/|Edg/', re.I)
MAX_LINES = 600_000
MAX_BYTES = 160 * 1024 * 1024
MAX_LINE = 65536


def _params(params):
    if not isinstance(params, dict) or params.keys() - {"days", "end", "exclude", "flag"}:
        raise ValueError("访问统计请求参数无效")
    days = params.get("days", 7)
    if type(days) is not int or not 1 <= days <= 90:
        raise ValueError("请选择 1 至 90 个自然日")
    today = datetime.now(BJ).date()
    try:
        end = date.fromisoformat(params.get("end", today.isoformat()))
        if end > today or end.year < 2000:
            raise ValueError
    except (ValueError, TypeError):
        raise ValueError("截止日期须为有效日期，且不晚于北京时间今天") from None
    exclude, flag = params.get("exclude", []), params.get("flag", [])
    if not isinstance(exclude, list) or len(exclude) > 20 or not isinstance(flag, list) or len(flag) > 20:
        raise ValueError("每项最多可填写 20 条")
    try:
        if not all(isinstance(x, str) and "%" not in x for x in exclude):
            raise ValueError
        addresses = {_address(x) for x in exclude}
    except ValueError:
        raise ValueError("请检查要排除的 IPv4 或 IPv6 地址") from None
    if not all(isinstance(x, str) and re.fullmatch(r'\d{4}-\d\d-\d\d \d\d:\d\d', x) for x in flag):
        raise ValueError("待核实的时间格式为 YYYY-MM-DD HH:MM")
    try:
        marks = {datetime.fromisoformat(x).replace(tzinfo=BJ) for x in flag}
    except ValueError:
        raise ValueError("请检查待核实的日期和时间") from None
    return days, end, addresses, marks


def _address(value):
    ip = ip_address(value)
    return getattr(ip, "ipv4_mapped", None) or ip


@lru_cache(maxsize=1024)
def _minute(stamp):
    parsed = STAMP.fullmatch(stamp)
    if not parsed:
        return None
    dd, mon, year, hh, mi, sec, sign, offset_h, offset_m = parsed.groups()
    try:
        if int(offset_m) > 59:
            return None
        delta = timedelta(hours=int(offset_h), minutes=int(offset_m))
        local = timezone(delta if sign == "+" else -delta)
        return datetime(int(year), MONTHS[mon], int(dd), int(hh), int(mi), int(sec),
                        tzinfo=local).astimezone(BJ).replace(second=0)
    except (KeyError, ValueError, OverflowError):
        return None


def _source(ref):
    # Only fixed category names leave this function. No host, path or search string.
    if ref in ("-", ""):
        return "直接或来源缺失"
    try:
        host = (urlsplit(ref).hostname or "").lower().rstrip(".")
    except ValueError:
        return "其他来源"
    for domain, title in (("sycszy.icu", "站内跳转"), ("bing.com", "必应"),
                          ("baidu.com", "百度"), ("google.com", "Google"),
                          ("google.com.hk", "Google"), ("sogou.com", "搜狗"),
                          ("so.com", "360 搜索"), ("weixin.qq.com", "微信")):
        if host == domain or host.endswith("." + domain):
            return title
    return "其他来源"


def _event(request, status):
    parts = request.split(" ")
    if len(parts) != 3 or parts[0] != "GET" or not parts[2].startswith("HTTP/"):
        return None
    path = parts[1].partition("?")[0].partition("#")[0]
    if status == "204":
        event = EVENT.fullmatch(path)
        if not event:
            return None
        action, lang, key = event.groups()
        if key not in ROUTES:
            return None
        return ("spa" if action == "visit" else "search", key, lang)
    if status not in ("200", "304"):
        return None
    page = PAGE.fullmatch(path.removesuffix("/"))
    if page:
        lang, suffix = page.groups()
        suffix = suffix or ""
        if suffix in PATHS:
            return "page", PATHS[suffix], lang
        if TOOL.fullmatch(suffix):
            return "page", suffix[1:], lang
    if status == "200" and (file := FILE.fullmatch(path)):
        return "file", file[1].upper(), ""
    return None


def _files(directory):
    # Keep only one representation of a rotation during compression.
    files = {}
    if directory.is_symlink() or not directory.is_dir():
        return files
    for path in directory.iterdir():
        match = ROTATION.fullmatch(path.name)
        if not match or path.is_symlink() or not path.is_file():
            continue
        rank = int(match[1] or 0)
        if rank not in files or path.suffix != ".gz":
            files[rank] = path
    return files


def _records(log_dir, meta):
    try:
        files = _files(log_dir)
    except OSError:
        files = {}
    if not files:
        meta["warnings"].append("未发现可读取的访问日志。请检查当前服务器上的日志路径与读取权限。")
        return
    remaining, lines = MAX_BYTES, MAX_LINES
    seen = set()
    for rank in sorted(files):
        path = files[rank]
        try:
            fd = os.open(path, os.O_RDONLY | os.O_NONBLOCK | getattr(os, "O_NOFOLLOW", 0))
            with os.fdopen(fd, "rb") as raw:
                st = os.fstat(fd)
                inode = st.st_dev, st.st_ino
                if inode in seen or not stat.S_ISREG(st.st_mode):
                    continue
                seen.add(inode)
                stream = gzip.GzipFile(fileobj=raw) if path.suffix == ".gz" else raw
                with stream:
                    while True:
                        line = stream.readline(MAX_LINE)
                        if not line:
                            break
                        remaining -= len(line)
                        lines -= 1
                        if remaining < 0 or lines < 0:
                            meta["warnings"].append("日志超过单次处理上限，仅包含已读取的部分，较早日期可能不完整。")
                            return
                        if len(line) == MAX_LINE and not line.endswith(b"\n"):
                            meta["warnings"].append("日志出现超长行，部分记录未读取。")
                            break
                        match = LOG.match(line.decode("utf-8", "replace").rstrip("\r\n"))
                        if match and (minute := _minute(match[2])):
                            yield minute, match
                        else:
                            meta["invalid"] += 1
                    meta["files"] += 1
        except (OSError, EOFError, zlib.error):
            meta["unreadable"] += 1
    if meta["unreadable"]:
        meta["warnings"].append("部分日志不可读或压缩包损坏，统计可能有遗漏。")
    if meta["invalid"]:
        meta["warnings"].append("存在未能解析的日志行。当前支持 Nginx combined 格式。")


class _Count:
    def __init__(self):
        self.counts = Counter()
        self.ips = set()

    def add(self, metric, addr, lang):
        self.counts[metric] += 1
        if metric == "views":
            self.counts[lang] += 1
            self.ips.add(addr)

    def row(self):
        return dict(views=self.counts["views"], ips=len(self.ips), zh=self.counts["zh"],
                    en=self.counts["en"], downloads=self.counts["downloads"], searches=self.counts["searches"])


def _page(key):
    slug = ROUTES.get(key, key)
    return dict(label=TITLES.get(key, slug), path="/" + slug if slug else "/")


def _series(buckets, dates):
    return [dict(date=k, covered=k in dates, **v.row()) for k, v in buckets.items()]


def report(log_dir: Path, params: dict) -> dict:
    """Read server-selected log directory. No paths, raw identifiers or free text in the response."""
    days, end, excluded, marked = _params(params)
    start = end - timedelta(days=days-1)
    meta = dict(start=start.isoformat(), end=end.isoformat(), days=days, files=0, unreadable=0,
                invalid=0, warnings=[], today=datetime.now(BJ).date().isoformat())
    daily = {(start + timedelta(days=n)).isoformat(): _Count() for n in range(days)}
    total = _Count()
    pages, searches, downloads = defaultdict(_Count), Counter(), Counter()
    sources = Counter()
    skipped = dict(bots=0, maintenance=0, flagged=0, uncertain=0)
    coverage, spa, first, last = set(), 0, None, None
    for minute, line in _records(Path(log_dir), meta):
        day = minute.date()
        first = min(day, first) if first else day
        last = max(day, last) if last else day
        if not start <= day <= end:
            continue
        stamp = day.isoformat()
        coverage.add(stamp)
        event = _event(line[3], line[4])
        if not event:
            continue
        action, key, lang = event
        try:
            address = _address(line[1])
        except ValueError:
            skipped["uncertain"] += 1
            continue
        if address.is_loopback or address in excluded:
            skipped["maintenance"] += 1
            continue
        if BOT.search(line[6]):
            skipped["bots"] += 1
            continue
        if not BROWSER.search(line[6]):
            skipped["uncertain"] += 1
            continue
        if minute in marked:
            skipped["flagged"] += 1
            continue
        if action == "file":
            downloads[key] += 1
            metric = "downloads"
        elif action == "search":
            searches[key] += 1
            metric = "searches"
        else:
            pages[key].add("views", address, lang)
            sources["站内跳转" if action == "spa" else _source(line[5])] += 1
            spa += int(action == "spa")
            metric = "views"
        daily[stamp].add(metric, address, lang)
        total.add(metric, address, lang)
    if first:
        meta.update(first=first.isoformat(), last=last.isoformat())
    if not coverage and meta["files"]:
        meta["warnings"].append("所选时段没有可识别日志，不能据此判断是否有访客。")
    return dict(**meta, **total.row(), excluded=skipped, spa=spa, daily=_series(daily, coverage),
                pages=[dict(**_page(k), **v.row()) for k, v in sorted(
                    pages.items(), key=lambda item: (-item[1].counts["views"], item[0]))],
                sources=[dict(label=k, count=v) for k, v in sources.most_common()],
                searchRows=[dict(**_page(k), count=v) for k, v in searches.most_common()],
                downloadRows=[dict(label=k, count=v) for k, v in downloads.most_common()])
