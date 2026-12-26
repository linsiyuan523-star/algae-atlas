"""Run with python3 -B ops/toolbox/test_traffic.py. Uses synthetic logs only."""
import gzip
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import traffic


UA = "Mozilla/5.0 (test-device) AppleWebKit/537.36 Chrome/128.0 Safari/537.36"
DAY = "24/Dec/2025:12:10:05 +0800"


def log(path="/zh", code=200, ip="192.0.2.10", at=DAY, ref="-", ua=UA, method="GET"):
    return f'{ip} - - [{at}] "{method} {path} HTTP/2.0" {code} 302 "{ref}" "{ua}"\n'


class Statistics(unittest.TestCase):
    def setUp(self):
        d = tempfile.TemporaryDirectory()
        self.addCleanup(d.cleanup)
        self.folder = Path(d.name)
        self.active = self.folder / "access.log"

    def query(self, *lines, **options):
        if lines:
            self.active.write_text("".join(lines), encoding="utf-8")
        params = {"days": 2, "end": "2025-12-25"}
        return traffic.report(self.folder, params | options)

    def test_page_views_and_search_are_separate(self):
        r = self.query(
            log("/zh/live-feeds", ref="https://cn.bing.com/search?q=hidden"),
            log("/en/live-feeds/", 304, ip="::ffff:192.0.2.10"),
            log("/toolbox/pages/visit/zh/feeds", 204, ip="2001:db8::1"),
            log("/toolbox/pages/search/zh/feeds", 204, ip="2001:db8::1"),
            log("/zh/tools/feed-formulator?a=hidden", ref="https://sycszy.icu/zh/live-feeds"),
            log("/toolbox/pages/visit/zh/invalid", 204), log("/toolbox/pages/visit/zh/feeds"),
            log("/zh/unknown"), log("/zh", 404), log("/zh/team", 307),
            log("/zh", method="HEAD"), log("/toolbox/registry"),
            log("/team-web/rotifers-abc/index.html"), log("/team-assets/hero.webp"))
        self.assertEqual([r[x] for x in ("views", "ips", "spa", "searches", "zh", "en")], [4, 2, 1, 1, 3, 1])
        self.assertEqual(r["pages"][0]["views"], 3)
        self.assertEqual(r["pages"][0]["ips"], 2)
        self.assertEqual(r["pages"][1]["label"], "通用饲料配方计算器")
        self.assertEqual(r["searchRows"][0]["path"], "/live-feeds")
        self.assertEqual({x["label"]: x["count"] for x in r["sources"]},
                         {"必应": 1, "站内跳转": 2, "直接或来源缺失": 1})
        self.assertEqual(r["daily"][0]["views"], 4)
        self.assertFalse(r["daily"][1]["covered"])

    def test_all_site_routes_supported(self):
        r = self.query(*[log("/zh/" + slug) for slug in traffic.ROUTES.values()])
        self.assertEqual(len(r["pages"]), len(traffic.ROUTES))
        for key in traffic.ROUTES:
            self.assertEqual(traffic._event(f"GET /toolbox/pages/visit/en/{key} HTTP/1.1", "204"),
                             ("spa", key, "en"))

    def test_no_raw_identifiers_paths_or_search_terms(self):
        r = self.query(log("/zh?query=private-token", ref="https://192.0.2.7/private-token"),
                       log("/zh", ref="https://google.com.private-token/"),
                       log("/zh", ref="https://[malformed:"),
                       log("/zh", ref="https://www.baidu.com:443/word=private-token"),
                       log("/untrusted/path/private-token.csv?nonce=foo"))
        encoded = json.dumps(r)
        for private in ("192.0.2.", "test-device", "private-token", "malformed", "nonce", "/untrusted"):
            self.assertNotIn(private, encoded)
        self.assertEqual({x["label"]: x["count"] for x in r["sources"]},
                         {"其他来源": 3, "百度": 1})

    def test_recognized_downloads_only(self):
        r = self.query(log("/documents/report.PDF"), log("/data.zip?v=3"),
                       log("/data.zip", 206), log("/logo.png"), log("/redirect", 301),
                       log("/files/data.zip", 304), log("/output.json"), log("/zh?d=doc.pdf"))
        self.assertEqual(r["downloads"], 2)
        self.assertEqual(r["views"], 1)
        self.assertEqual({x["label"] for x in r["downloadRows"]}, {"ZIP", "PDF"})

    def test_maintenance_and_crawlers(self):
        r = self.query(log(ip="127.0.0.1"), log(ip="::1"), log(ip="::ffff:192.0.2.35"),
                       log(ip="2001:db8::4"), log(ua=UA+" Bingbot/1.0"), log(ua="curl/1.0"),
                       log(ua="-"), log(ip="broken"), log(), log(at="24/Dec/2025:12:11:05 +0800"),
                       exclude=["192.0.2.35", "2001:0db8::4"], flag=["2025-12-24 12:10"])
        self.assertEqual(r["excluded"], {"bots": 2, "maintenance": 4, "uncertain": 2, "flagged": 1})
        self.assertEqual(r["views"], 1)
        self.assertNotIn("12:10", json.dumps(r))

    def test_beijing_date_boundaries_and_rotations(self):
        (self.folder/"access.log.1").write_text(log(at="24/Dec/2025:15:59:59 +0000"))
        for n in [1, 2]:
            with gzip.open(self.folder/f"access.log.{n}.gz", "wt") as f:
                f.write(log(at="23/Dec/2025:16:00:00 +0000"))
        r = self.query(log(at="24/Dec/2025:16:00:00 +0000"),
                       log(at="25/Dec/2025:16:00:00 +0000"), log(at="23/Dec/2025:15:59:59 +0000"))
        self.assertEqual([x["views"] for x in r["daily"]], [2, 1])
        self.assertEqual(r["ips"], 1)
        self.assertEqual(r["files"], 3)
        self.assertEqual(r["start"], "2025-12-24")

    def test_exclude_unrelated_files_and_broken_archives(self):
        (self.folder/"elsewhere").write_text(log())
        (self.folder/"access.log.2").symlink_to(self.folder/"elsewhere")
        (self.folder/"access.log.3.gz").write_bytes(b"broken")
        (self.folder/"error.log").write_text(log())
        (self.folder/"access.log.bak").write_text(log())
        r = self.query(log(), "unknown format\n", log(at="99/Nov/2025:16:00:00 +0000"))
        self.assertEqual((r["views"], r["invalid"], r["unreadable"]), (1, 2, 1))
        self.assertTrue(r["warnings"])

    def test_no_logs_and_resource_limit(self):
        self.assertTrue(self.query()["warnings"])
        with patch.object(traffic, "MAX_LINES", 2):
            r = self.query(log(), log(), log())
            self.assertEqual(r["views"], 2)
            self.assertTrue(r["warnings"])

    def test_bad_input_rejected(self):
        for q in [{"days": True}, {"days": 0}, {"days": 91}, {"end": "2999-01-01"},
                  {"end": "2025-12-32"}, {"exclude": "127.0.0.1"}, {"exclude": [None]},
                  {"flag": ["2025-12-24 25:60"]}, {"exclude": ["IP"]}, {"path": "/tmp/"}]:
            with self.subTest(q=q), self.assertRaises(ValueError):
                self.query(**q)


if __name__ == "__main__":
    unittest.main()
