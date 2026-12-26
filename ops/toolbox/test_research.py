"""Disposable store tests for the unified catalogue. No live data required."""
import gzip
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import management as m
import publish as p
import research as r


def sample(identifier, title):
    return dict(id=identifier, title=title, source="示例论文", aliases="检索词")


FIRST = "cladocerans:COL:M98KT"
SECOND = "rotifers:20"
NEW = "custom:R-3"
ROW = sample(NEW, "补充记录")
LINK = {"from": NEW, "to": FIRST, "relation": "共同出处", "source": "文献 A"}
BASE_LINK = dict(LINK, **{"from": SECOND})


class ResearchStore(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.base = Path(folder.name).resolve()
        self.root = self.base / "store"
        self.live = self.root / "research" / "live.json"
        mock = patch.object(m, "BUILT", self.base)
        mock.start()
        self.addCleanup(mock.stop)
        self.seed()

    def seed(self, title="原条目"):
        self.base_data = dict(schema=1, records=[sample(FIRST, title),sample(SECOND,"第二条")],links=[BASE_LINK])
        (self.base/"research-index.json.gz").write_bytes(gzip.compress(p.encode(self.base_data)))

    def call(self, action, raw=b"", **params):
        if not isinstance(raw, bytes):
            raw = p.encode(raw)
        return r.handle(self.root,"research-"+action,params,raw)

    def test_import_is_private_publish_is_explicit_and_both_are_versioned(self):
        self.assertEqual(self.call("status")["total"], 2)
        data = dict(records=[ROW],links=[LINK])
        staged = self.call("import", data, revision=0)
        self.assertEqual(staged["revision"],1)
        self.assertEqual(staged["pending"],dict(added=1,updated=0,linksAdded=1,linksUpdated=0))
        self.assertFalse(self.live.exists())
        self.assertEqual(self.call("export"),dict(records=[],links=[]))
        self.assertEqual(self.call("search",q=NEW)["total"],0)
        row = self.call("search",view="pending",limit=1)["items"][0]
        self.assertIsNone(row["before"])
        self.assertEqual(row["after"]["id"], NEW)
        self.assertEqual(self.call("search",view="pending",limit=1,page=2)["items"][0]["after"],LINK)
        for op, revision, confirmed in (("discard",0,True),("publish",0,True),("publish",1,False),("publish",1,1)):
            with self.assertRaises(ValueError):
                self.call(op,revision=revision,confirmed=confirmed)
        with self.assertRaises(ValueError):
            self.call("import",[ROW],revision=1)
        self.assertFalse(self.live.exists())
        output = self.call("export",pending=True)
        status = self.call("publish",revision=1,confirmed=True)
        self.assertEqual(status["counts"]["custom"],1)
        self.assertEqual((status["total"],status["links"],status["customLinks"]),(3,2,1))
        self.assertIsNone(status["pending"])
        self.assertTrue(status["canRollback"])
        self.assertEqual(p.decode(self.live.read_bytes()),dict(output,schema=1,revision=2))
        self.assertEqual(self.call("export"),output)
        self.assertEqual(self.call("search",q=FIRST)["total"],1)
        self.assertEqual(self.call("search",q="检索词",scope="cladocerans")["total"],1)
        self.assertEqual(self.call("search",q=FIRST,view="links")["total"],2)
        self.assertEqual(self.call("search",q="补充记录",view="links")["items"],[LINK])
        self.assertEqual(self.call("search",scope="custom",view="links")["items"],[LINK])
        # Editing one optional field retains the others, shown before publication.
        change = dict(ROW,title="新版",source="新版文献")
        staged = self.call("import",[change],revision=2)
        self.assertEqual(staged["pending"]["updated"],1)
        diff = self.call("search",view="pending")["items"][0]
        self.assertEqual(diff["before"]["title"],ROW["title"])
        self.assertEqual(diff["after"]["aliases"],ROW["aliases"])
        self.assertEqual(self.call("export"),output)
        self.call("publish",revision=3,confirmed=True)
        self.assertEqual(self.call("export")["records"][0]["title"],"新版")
        with self.assertRaises(ValueError):
            self.call("rollback",revision=4)
        self.call("rollback",revision=4,confirmed=True)
        self.assertEqual(self.call("export"),output)
        self.assertEqual(self.call("status")["revision"],5)
        self.assertFalse(self.call("rollback",revision=5,confirmed=True)["canRollback"])
        self.assertEqual(self.call("export"),{"records":[],"links":[]})
        self.assertEqual(self.call("search")["total"],2)

    def test_csv_utf8_chinese_column_order_discard_and_link_update(self):
        csv = '\ufeff编号,来源,名称,别名\r\ncustom:1,文献,"标题,说明",Alias\r\n'.encode()
        self.call("import",csv,revision=0)
        pending = self.call("export",pending=True)
        self.assertEqual(pending["records"][0]["title"],"标题,说明")
        self.call("discard",revision=1)
        self.assertIsNone(self.call("status")["pending"])
        self.assertFalse(self.live.exists())
        self.call("import",pending,revision=2)
        self.call("publish",revision=3,confirmed=True)
        csv = f"起点编号,终点编号,关系,来源\ncustom:1,{FIRST},同一文献,参考 A".encode()
        self.call("import",csv,revision=4)
        self.call("publish",revision=5,confirmed=True)
        self.assertEqual(self.call("search",view="links",q="ALIAS")["total"],1)
        state = self.call("import",csv.replace(b"A",b"B"),revision=6)
        self.assertEqual(state["pending"]["linksUpdated"],1)
        self.assertEqual(self.call("export")["links"][0]["source"],"参考 A")

    def test_second_desk_cannot_publish_discard_or_undo_a_replacement_batch(self):
        first = self.call("status")["revision"]
        second = self.call("import", [ROW], revision=first)["revision"]
        with self.assertRaisesRegex(ValueError,"已变化"):
            self.call("import",[sample("custom:1","另一个窗口")],revision=first)
        third = self.call("discard",revision=second)["revision"]
        replacement = self.call("import",[dict(ROW,title="重新提交")],revision=third)
        for action in ("publish","discard"):
            with self.assertRaisesRegex(ValueError,"已变化"):
                self.call(action,revision=second,confirmed=True)
        self.assertFalse(self.live.exists())
        self.assertEqual(self.call("export",pending=True)["records"][0]["title"],"重新提交")
        self.call("publish",revision=replacement["revision"],confirmed=True)
        with self.assertRaisesRegex(ValueError,"已变化"):
            self.call("rollback",revision=replacement["revision"],confirmed=True)
        self.assertEqual(p.decode(self.live.read_bytes())["records"][0]["title"],"重新提交")

    def test_exact_ids_scope_endpoint_terms_and_pagination(self):
        rows = [sample("custom:1","补充名称"),sample("custom:10","其他名称")]
        rel = dict(LINK,**{"from":"custom:1"})
        self.call("import",dict(records=rows,links=[rel]),revision=0)
        def draft(**options):
            return self.call("search",view="pending",**options)
        self.assertEqual(draft(q="custom:1")["total"],2)
        self.assertEqual(draft(q="补充名称",limit=1,page=2)["items"][0]["after"],rel)
        self.assertEqual(draft(q="原条目",scope="cladocerans")["total"],1)
        self.assertEqual(draft(q="原条目",scope="rotifers")["total"],0)
        self.call("publish",revision=1,confirmed=True)
        self.assertEqual(self.call("search",q="custom:1")["total"],1)
        self.assertEqual(self.call("search",view="links",q="custom:10")["total"],0)
        self.assertEqual(self.call("search",view="links",q="补充名称")["items"],[rel])

    def test_reject_invalid_imports_in_full_without_staging(self):
        csv = b"id,title,source\ncustom:1,Demo"
        cases = [
            b"", b"\xff", csv, csv+b",Source,unexpected", b"id,id,title,source\nabc,123,a,b",
            b'{"records":[],"records":[]}',{"links":"broken"},[],[ROW,ROW],[ROW,dict(ROW,title=3)],
            [dict(ROW,source=" ")],[dict(ROW,title="<b>X</b>")],[dict(ROW,private=True)],
            [dict(ROW,title="🔍"*81)],[dict(ROW,id="../data")],[dict(ROW,id=FIRST)],
            {"links":[LINK]}, {"links":[BASE_LINK]}, {"links":[dict(BASE_LINK,to=SECOND)]},
            {"records":[ROW],"links":[LINK,LINK]}, {"records":[ROW],"unpublished":[]},
            [ROW]*5001, b'x'*(r.MAX_IMPORT+1)
        ]
        for index,data in enumerate(cases):
            with self.subTest(index=index),self.assertRaises(ValueError):
                self.call("import",data,revision=0)
        self.assertEqual(self.call("status")["revision"],0)
        self.assertFalse(self.live.exists())
        self.assertFalse(self.call("search",view="pending")["items"])

    def test_approved_snapshot_recovers_but_unconfirmed_draft_never_leaks(self):
        self.call("import",[ROW],revision=0)
        with patch.object(p,"atomic",side_effect=OSError("interrupted")):
            with self.assertRaisesRegex(ValueError,"审核已确认"):
                self.call("publish",revision=1,confirmed=True)
        self.assertFalse(self.live.exists())
        self.assertEqual(self.call("status")["revision"],2)
        prior = self.live.read_bytes()
        self.call("import",[dict(ROW,title="Private")],revision=2)
        self.seed("新基础库")
        self.assertEqual(self.call("search",q="新基础库")["total"],1)
        self.assertEqual(self.call("search",q=NEW)["items"][0]["title"],ROW["title"])
        with self.assertRaises(ValueError):
            self.call("publish",revision=3,confirmed=True)
        self.assertEqual(self.live.read_bytes(),prior)
        self.assertEqual(self.call("status")["revision"],4)


if __name__=="__main__":
    unittest.main()
