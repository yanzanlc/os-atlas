"""Fetch official websites (P856) and source repos (P1324) from Wikidata for matched catalog OSes,
and verify HTTP reachability so only live, valid links are added."""
import concurrent.futures
import json
import re
import ssl
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC_PATH = ROOT / "research/catalog-sources.json"
CATALOG = json.loads((ROOT / "dist/catalog.json").read_text())
BY_ID = {s["id"]: s for s in CATALOG["systems"]}
DATA = json.loads(SRC_PATH.read_text())

WIKI_API = "https://en.wikipedia.org/w/api.php"
WD_API = "https://www.wikidata.org/w/api.php"
HEADERS = {"User-Agent": "OS-Folio/1.0 (https://github.com/yanzanlc/os-atlas; educational OS history project)"}

# Skip systems that matched a broader umbrella/hardware/company page where P856 wouldn't be the OS's own site
SKIP_UMBRELLA_TITLES = {
    "HomePod", "Apple silicon", "Darwin (operating system)", "CD-i", "Intel Paragon",
    "NonStop (server computers)", "LEO (computer)", "Pebble (watch)", "Pocket PC",
    "Mt Xinu", "General Software", "Taligent", "Meiko Scientific", "Lycoris (company)",
    "Conectiva", "Xerox Alto", "Xerox Star", "Arista Networks", "PlayStation 3 system software",
    "Xbox 360 system software", "Xbox One system software", "Xbox system software",
    "PlayStation Portable system software", "PlayStation Vita system software",
    "Nintendo Switch system software", "Nintendo 3DS system software", "Nintendo DSi system software",
}

def api_get(base, params):
    url = base + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))

# 1. Get Wikidata QIDs for all matched Wikipedia titles
titles = sorted({
    v["matchedTitle"]
    for sid, v in DATA.items()
    if v.get("matchedTitle") and v["matchedTitle"] not in SKIP_UMBRELLA_TITLES and not BY_ID.get(sid, {}).get("website")
})
print(f"Checking Wikidata QIDs for {len(titles)} matched Wikipedia titles...")

title_to_qid = {}
for i in range(0, len(titles), 45):
    res = api_get(WIKI_API, {
        "action": "query",
        "format": "json",
        "titles": "|".join(titles[i : i + 45]),
        "prop": "pageprops",
        "ppprop": "wikibase_item",
    })
    for p in res.get("query", {}).get("pages", {}).values():
        qid = p.get("pageprops", {}).get("wikibase_item")
        if qid and "title" in p:
            title_to_qid[p["title"]] = qid

qids = sorted(set(title_to_qid.values()))
print(f"Found {len(qids)} Wikidata items.")

# 2. Fetch P856 (official website) and P1324 (source code repo) from Wikidata
qid_to_site = {}
for i in range(0, len(qids), 45):
    res = api_get(WD_API, {
        "action": "wbgetentities",
        "format": "json",
        "ids": "|".join(qids[i : i + 45]),
        "props": "claims",
    })
    for qid, ent in res.get("entities", {}).items():
        claims = ent.get("claims", {})
        def pick_url(prop):
            arr = claims.get(prop, [])
            ranked = []
            for c in arr:
                rank = c.get("rank", "normal")
                if rank == "deprecated":
                    continue
                # Skip statements with an end time (P582) qualifier (defunct website)
                if "P582" in c.get("qualifiers", {}):
                    continue
                val = c.get("mainsnak", {}).get("datavalue", {}).get("value")
                if isinstance(val, str) and re.match(r"^https?://", val, re.I):
                    # Prefer https and preferred rank
                    score = (2 if rank == "preferred" else 1, 1 if val.lower().startswith("https://") else 0)
                    ranked.append((score, val.strip()))
            if not ranked:
                return None
            ranked.sort(key=lambda x: x[0], reverse=True)
            return ranked[0][1]

        site = pick_url("P856")
        if site:
            qid_to_site[qid] = ("website", site)
        else:
            repo = pick_url("P1324")
            if repo:
                qid_to_site[qid] = ("repo", repo)

# Collect candidate system -> (kind, url)
candidates = {}
for sid, v in DATA.items():
    if BY_ID.get(sid, {}).get("website"):
        continue
    mt = v.get("matchedTitle")
    qid = title_to_qid.get(mt)
    if qid and qid in qid_to_site:
        candidates[sid] = qid_to_site[qid]

# Also add explicit verified official websites for notable entries without Wikipedia P856
MANUAL_WEBSITES = {
    "cat-zepp-os-huawei-3c28ded": ("website", "https://docs.zepp.com/"),
    "cat-helios-8dd5a8b": ("repo", "https://github.com/oxidecomputer/helios"),
    "cat-wearos-google-30855cc": ("website", "https://wearos.google.com/"),
    "cat-openwrt-b43cd25": ("website", "https://openwrt.org/"),
    "cat-genode-922aa32": ("website", "https://genode.org/"),
    "cat-goboliux-19596b3": ("website", "https://gobolinux.org/"),
    "cat-calyxos-ce9c169": ("website", "https://calyxos.org/"),
    "cat-iodeos-7bdf347": ("website", "https://iode.tech/"),
    "cat-eelo-6e7703f": ("website", "https://e.foundation/"),
    "cat-kaios-kaios-technologies-51a745f": ("website", "https://www.kaiostech.com/"),
    "cat-toaruos-1556dbb": ("website", "https://toaruos.org/"),
}
for sid, pair in MANUAL_WEBSITES.items():
    if sid in BY_ID and not BY_ID[sid].get("website"):
        candidates[sid] = pair

print(f"Total candidate official URLs to verify reachability: {len(candidates)}")

# 3. Verify HTTP reachability concurrently (only keep live, non-404/non-parked sites)
BAD_HOSTS = ("web.archive.org", "wikipedia.org", "wikidata.org", "sedo.com", "hugedomains.com", "dan.com", "afternic.com", "godaddy.com", "bodis.com")
ctx = ssl.create_default_context()

def check_url(item):
    sid, (kind, url) = item
    # Prefer upgrading plain http to check, or keep exact reachable url
    def try_req(u):
        req = urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0 (compatible; OS-Folio/1.0)"}, method="GET")
        with urllib.request.urlopen(req, timeout=6, context=ctx) as resp:
            final_url = resp.geturl()
            code = getattr(resp, "status", 200)
            host = urllib.parse.urlparse(final_url).netloc.lower()
            if any(b in host for b in BAD_HOSTS):
                return None
            if code < 400:
                return final_url if final_url.startswith("https://") else u
        return None

    try:
        ok = try_req(url)
        if ok:
            return sid, kind, ok
    except Exception:
        if url.startswith("http://"):
            try:
                ok = try_req("https://" + url[7:])
                if ok:
                    return sid, kind, ok
            except Exception:
                pass
    return sid, kind, None

live = {}
dead = []
with concurrent.futures.ThreadPoolExecutor(max_workers=20) as ex:
    for sid, kind, ok_url in ex.map(check_url, candidates.items()):
        if ok_url:
            live[sid] = (kind, ok_url)
        else:
            dead.append((sid, candidates[sid][1]))

print(f"Live verified URLs: {len(live)}, unreachable/skipped: {len(dead)}")
for sid, (kind, url) in sorted(live.items(), key=lambda x: BY_ID[x[0]]["name"].lower()):
    rec = DATA.setdefault(sid, {"name": BY_ID[sid]["name"], "year": BY_ID[sid]["year"], "matchedTitle": "", "desc": "", "zh": [], "en": []})
    rec["website"] = url
    rec["websiteKind"] = kind
    print(f"  OK [{kind:7s}] {BY_ID[sid]['name']} -> {url}")

SRC_PATH.write_text(json.dumps(DATA, ensure_ascii=False, indent=2) + "\n")
print("Saved updated research/catalog-sources.json")
