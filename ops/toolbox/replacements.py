"""Revisioned library slots. A slot always points directly to immutable bytes."""
from functools import lru_cache

import media
import publish as p

ASSETS = frozenset("hero diatoms weed micro macro bloom feeds chl culture marina oocystis tem oocystis-mark".split())


def path(folder, key):
    media._valid_id(key)
    return folder / "replacements" / (key + ".json")


def record(folder, key):
    source = p.plain(path(folder, key))
    return p.decode(p.read(source, 4*p.MIB)) if source.exists() else {"revision": 0, "versions": []}


def current(key, slot):
    return slot["versions"][-1]["file"] if slot["versions"] else key


def effective(base, slot, lookup):
    if not slot["versions"]:
        return base
    version = slot["versions"][-1]
    return {**lookup(version["file"]), "id": base["id"], "source": base["source"],
            "revision": base["revision"], "created": base["created"], "originalName": base["name"],
            "title": version["title"], "credit": version["credit"], "approved": True,
            "archived": False, "replaced": True}


def get(folder, key):
    return effective(media.get(folder, key), record(folder, key), lambda k: media.get(folder, k))


def read(folder, key, thumb=False):
    return media.read(folder, current(key, record(folder, key)), thumb)


def catalog(folder):
    items = {row["id"]: row for row in media.catalog(folder)}
    versions = {}
    backing = set()
    for file in p.plain(folder/"replacements").glob("*.json"):
        if file.stem not in items:
            continue
        slot = record(folder, file.stem)
        if slot["versions"]:
            versions[file.stem] = effective(items[file.stem], slot, items.__getitem__)
            backing.add(current(file.stem, slot))
    # A file uploaded just for a swap shouldn't appear twice. Independently
    # approved uploads still have their own editable slot and references.
    return [versions.get(key, row) for key, row in items.items()
            if key in versions or key not in backing or row["approved"]]


def check_update(folder, params):
    key = params.get("id")
    p.require(not record(folder, key)["versions"], "此图已替换，请使用替换或恢复功能")
    if params.get("archived"):
        for file in p.plain(folder/"replacements").glob("*.json"):
            slot = record(folder, file.stem)
            p.require(not any(v["file"] == key for v in slot["versions"]), "此文件仍被图片版本使用，不能归档")


def asset(key):
    existing = media._existing().get(key)
    if existing:
        file = existing[1]
        if file.parent == media.SITE/"public"/"team-assets" and file.stem in ASSETS and file.suffix == ".webp":
            return "team-assets/" + file.name


@lru_cache(maxsize=72)
def uses(built, key):
    loc, name = key.split("/")
    html = p.read(built/loc/(name+".html"), 2*p.MIB).decode()
    refs = {k for k in ASSETS if f"--img-{k})" in html or f'data-photo="{k}"' in html}
    if '/team-assets/oocystis-mark.webp' in html:
        refs.add("oocystis-mark")
    if name == "home":
        refs.update(("diatoms", "weed", "bloom"))  # Later slides and topic tabs.
    return {"team-assets/" + k + ".webp" for k in refs}
