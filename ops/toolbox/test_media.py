"""Run from the repository root with python3 -B ops/toolbox/test_media.py."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
import struct
import subprocess
import tempfile
import unittest
from unittest.mock import patch
import zlib

import media


def png(r=15, width=36, height=20):
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    return (b"\x89PNG\r\n\x1a\n" +
            chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)) +
            chunk(b"tEXt", b"Comment\0Private-image-comment") +
            chunk(b"IDAT", zlib.compress((b"\0" + bytes([r, 90, 100]) * min(width, 2000)) * min(height, 2000))) +
            chunk(b"IEND", b""))


class LibraryTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()

    def test_existing_site_is_read_only(self):
        source = media.SITE / "public/team-assets/hero.webp"
        original = source.read_bytes()
        item = media.get(self.root, sha256(original).hexdigest())
        self.assertEqual(item["source"], "site")
        self.assertEqual(item["name"], "hero.webp")
        self.assertFalse(item["approved"])
        self.assertIn("藻", item["title"])
        self.assertTrue(any(x["name"] == "cultures.jpg" for x in media.catalog(self.root)))
        thumb, mime = media.read(self.root, item["id"], True)
        self.assertEqual(mime, "image/webp")
        self.assertLess(len(thumb), len(media.read(self.root, item["id"])[0]))
        copy = media.upload(self.root, original, "copy.webp", compress=False)
        self.assertNotEqual(copy["id"], item["id"])
        self.assertEqual(media.read(self.root, copy["id"]), (original, "image/webp"))
        media.update(self.root, {"id": item["id"], "revision": 0, "archived": True})
        self.assertEqual(source.read_bytes(), original)
        self.assertFalse(media.get(self.root / "other", item["id"])["archived"])

    def test_duplicate_content_and_duplicate_names(self):
        original = png()
        item = media.upload(self.root, original, "海藻.png")
        self.assertFalse(item["approved"])
        self.assertEqual((item["width"], item["height"]), (36, 20))
        self.assertNotEqual(item["id"], sha256(original).hexdigest())
        self.assertTrue(item["compressed"])
        self.assertEqual(item["originalSize"], len(original))
        self.assertTrue(media.upload(self.root, original, "改名.png")["duplicate"])
        other = media.upload(self.root, png(200), "海藻.png")
        self.assertEqual(other["name"], "海藻 (2).png")
        image, mime = media.read(self.root, item["id"])
        self.assertEqual(mime, "image/webp")
        self.assertEqual(b"WEBP", image[8:12])
        self.assertNotIn(b"Private-image-comment", image)
        self.assertNotEqual(image, media.read(self.root, other["id"])[0])
        self.assertEqual(sum(x["source"] == "upload" for x in media.catalog(self.root)), 2)

    def test_mode_specific_variants_and_metadata(self):
        raw = png(width=2000, height=1000)
        web = media.upload(self.root, raw, "A.png", compress=True)
        original = media.upload(self.root, raw, "A.png", compress=False)
        self.assertNotEqual(web["id"], original["id"])
        self.assertEqual((web["width"], web["height"]), (1920, 960))
        self.assertEqual((original["width"], original["height"]), (2000, 1000))
        self.assertEqual(media.read(self.root, original["id"]), (raw, "image/png"))
        self.assertNotIn(b"Private-image-comment", media.read(self.root, web["id"])[0])
        for item, mime, mode in ((web, "image/webp", True), (original, "image/png", False)):
            with self.subTest(mode=mode):
                self.assertEqual(item["mime"], mime)
                self.assertIs(item["compressed"], mode)
                self.assertEqual(item["originalSize"], len(raw))
                saved, saved_type = media.read(self.root, item["id"])
                self.assertEqual(item["size"], len(saved))
                self.assertEqual(saved_type, mime)
                thumb, thumb_type = media.read(self.root, item["id"], thumb=True)
                self.assertEqual(thumb_type, "image/webp")
                self.assertNotIn(b"Private-image-comment", thumb)
                self.assertEqual(media.upload(self.root, raw, "B.png", mode), {**item, "duplicate": True})
                with self.assertRaises(ValueError):
                    media.upload(self.root, raw, "B.jpg", mode)

    def test_jpeg_orientation_and_original_bytes(self):
        raw = subprocess.check_output(["node", "-e", """
          require("sharp")({create:{width:24,height:12,channels:3,background:'green'}})
            .withMetadata({orientation:6}).jpeg().toBuffer().then(b=>process.stdout.write(b))
        """], cwd=media.SITE)
        for mode, mime in ((True, "image/webp"), (False, "image/jpeg")):
            item = media.upload(self.root, raw, "a.JPEG", mode)
            self.assertEqual((item["width"], item["height"]), (12, 24))
            data, saved_type = media.read(self.root, item["id"])
            self.assertEqual(saved_type, mime)
            if mode:
                self.assertNotIn(b"Exif", data)
            else:
                self.assertEqual(data, raw)
                self.assertIn(b"Exif", data)

    def test_legacy_id_and_cache_survive_new_uploads(self):
        raw = png()
        key = sha256(raw).hexdigest()
        folder = media._directory(self.root)
        width, height, image, thumb = media._convert(raw, "png", "legacy")
        media._cache(folder, key, image, thumb)
        legacy = dict(id=key, name="a.png", created=0, width=width, height=height, source="upload",
                      webHash=sha256(image).hexdigest(), thumbHash=sha256(thumb).hexdigest())
        media._save(folder, {}, legacy)
        ids = {media.upload(self.root, raw, "a.png", mode)["id"] for mode in (True, False)}
        self.assertNotIn(key, ids)
        self.assertEqual(media.get(self.root, key), legacy)
        self.assertEqual(media.read(self.root, key), (image, "image/webp"))
        self.assertEqual(media.source(self.root, key), (image, "image/webp"))
        self.assertEqual(media.read(self.root, key, thumb=True), (thumb, "image/webp"))

    def test_original_still_validated(self):
        for value in (0, 1, None, "false"):
            with self.subTest(value=value), self.assertRaises(ValueError):
                media.upload(self.root, png(), "a.png", value)
        # Static signatures and matching file names alone do not establish decodability.
        for raw, name in ((png() + b"tail", "a.png"), (png().replace(b"tEXt", b"acTL"), "a.png"),
                          (png(width=9000, height=7000), "a.png"), (b"\xff\xd8\xffinvalid\xff\xd9", "a.jpg"),
                          (b"RIFF" + struct.pack("<I", 13) + b"WEBPVP8X" + b"\0"*4 + b"\2", "a.webp")):
            with self.subTest(name=name), self.assertRaises(ValueError):
                media.upload(self.root, raw, name, compress=False)
        self.assertFalse(any(item["source"] == "upload" for item in media.catalog(self.root)))

    def test_mismatched_copy(self):
        item = media.upload(self.root, png(), "a.png")
        target = self.root / "media-library" / "web" / (item["id"] + ".webp")
        target.write_bytes(target.read_bytes() + b"unexpected")
        with self.assertRaises(ValueError):
            media.read(self.root, item["id"])

    def test_explicit_authorization_and_optimistic_locking(self):
        item = media.upload(self.root, png(), "a.png")
        change = {"id": item["id"], "revision": item["revision"]}
        for bad in ({"approved": True}, {"approved": "false"}, {"approved": 1}, {"archived": 0},
                    {"credit": "a\nnew line"}, {"title": "<img>"}, {"title": " "},
                    {"name": "tamper.png"}, {"revision": True, "archived": True}):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                media.update(self.root, {**change, **bad})
        approved = media.update(self.root, {**change, "credit": "作者 · 授权", "approved": True})
        self.assertTrue(approved["approved"])
        with self.assertRaisesRegex(ValueError, "刷新"):
            media.update(self.root, {**change, "title": "过期的内容"})
        for state in (True, False):
            approved = media.update(self.root, {**change, "revision": approved["revision"], "archived": state})
            self.assertEqual(approved["archived"], state)
        edited = media.update(self.root, {**change, "revision": approved["revision"], "credit": "新出处"})
        self.assertFalse(edited["approved"])

    def test_invalid_files(self):
        with patch("media.subprocess.run", side_effect=AssertionError):
            for data, name in ((png(), "../i.png"), (png(), "dir\\i.png"), (png(), "C:i.png"), (png(), ".png"),
                               (b"<svg></svg>", "x.png"), (b"\0"*12, "x.svg"), (b"", "x.png"),
                               (png(), "i.jpg"), (b"a"*(media.MAX_UPLOAD+1), "a.png")):
                with self.subTest(name=name), self.assertRaises(ValueError):
                    media.upload(self.root, data, name)
        for data in (png()[:32], png(width=9000, height=7000)):
            with self.assertRaises(ValueError):
                media.upload(self.root, data, "a.png")
        for bad in (None, [], "a" * 65, "../../etc/passwd", "0" * 64):
            with self.assertRaises(ValueError):
                media.read(self.root, bad)
        self.assertFalse(any(item["source"] == "upload" for item in media.catalog(self.root)))

    def test_no_links(self):
        (self.root / "media-library").symlink_to(self.root)
        with self.assertRaises(ValueError):
            media.catalog(self.root)

    def test_concurrent_writers(self):
        with ThreadPoolExecutor(3) as executor:
            saved = list(executor.map(lambda i: media.upload(self.root, png(i), "photo.png"), (1, 1, 2)))
        self.assertEqual(len({r["id"] for r in saved}), 2)
        self.assertEqual(len({r["name"] for r in saved}), 2)
        self.assertEqual(len([r for r in media.catalog(self.root) if r["source"] == "upload"]), 2)


if __name__ == "__main__":
    unittest.main()
