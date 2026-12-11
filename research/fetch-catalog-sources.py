"""Fetch and strictly verify external reference sources (Wikipedia EN/ZH) for catalog systems."""
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CATALOG = json.loads((ROOT / "dist/catalog.json").read_text())
OUT_PATH = ROOT / "research/catalog-sources.json"

API = "https://en.wikipedia.org/w/api.php"
HEADERS = {"User-Agent": "OS-Folio/1.0 (https://github.com/yanzanlc/os-atlas; educational OS history project)"}

VENDOR_SYNONYMS = {
    "dec": ["digital equipment", "dec", "pdp", "vax"],
    "hp": ["hewlett-packard", "hewlett packard", "hp", "hpe"],
    "sgi": ["silicon graphics", "sgi"],
    "rim": ["research in motion", "blackberry", "rim"],
    "blackberry": ["blackberry", "research in motion"],
    "sun": ["sun microsystems", "sunos", "solaris", "oracle"],
    "ibm": ["ibm", "international business machines", "system/360", "system/370", "as/400"],
    "microsoft": ["microsoft", "ms-dos", "windows", "xbox"],
    "apple": ["apple", "macintosh", "iphone", "ipad", "newton", "lisa"],
    "google": ["google", "android", "chrome", "fuchsia", "wear os"],
    "cisco": ["cisco"],
    "juniper": ["juniper"],
    "nokia": ["nokia"],
    "sony": ["sony", "playstation"],
    "nintendo": ["nintendo", "wii", "switch", "3ds", "dsi"],
    "acorn": ["acorn", "risc", "bbc micro", "archimedes"],
    "atari": ["atari"],
    "commodore": ["commodore", "amiga", "pet", "c64"],
    "amiga": ["amiga", "commodore"],
    "xerox": ["xerox", "parc"],
    "data general": ["data general", "nova", "eclipse"],
    "control data": ["control data", "cdc"],
    "cray": ["cray"],
    "burroughs": ["burroughs", "unisys"],
    "unisys": ["unisys", "univac", "sperry", "burroughs"],
    "digital research": ["digital research", "kildall", "cp/m", "dr-dos"],
    "novell": ["novell", "netware"],
    "fujitsu": ["fujitsu", "facom"],
    "hitachi": ["hitachi"],
    "nec": ["nec", "acos"],
    "siemens": ["siemens", "bs2000", "sinix"],
    "toshiba": ["toshiba"],
    "mitsubishi": ["mitsubishi", "melcom"],
    "intel": ["intel"],
    "texas instruments": ["texas instruments", "ti-99", "ti 990"],
    "motorola": ["motorola"],
    "robotron": ["robotron"],
    "huawei": ["huawei", "harmony", "euler"],
    "zepp health": ["zepp", "huami", "amazfit"],
    "amazon": ["amazon", "fire os", "kindle"],
    "mozilla": ["mozilla", "firefox"],
    "wind river systems": ["wind river", "vxworks"],
    "qnx software": ["qnx"],
    "microware": ["microware", "os-9"],
    "sco": ["santa cruz operation", "sco", "xenix"],
    "xinuos": ["xinuos", "sco"],
    "suse": ["suse", "novell"],
    "canonical": ["canonical", "ubuntu"],
    "kaios technologies": ["kaios"],
    "mits": ["mits", "altair"],
    "compaq": ["compaq"],
    "ncr": ["ncr"],
    "honeywell": ["honeywell", "bull", "ge"],
    "bull": ["bull", "honeywell"],
    "soviet union": ["soviet", "ussr", "es evm", "sm evm", "demos"],
    "symbolics": ["symbolics", "lisp machine", "genera"],
    "bell labs": ["bell labs", "bell laboratories", "at&t"],
    "at&t": ["at&t", "bell labs"],
    "mit": ["mit", "massachusetts institute of technology"],
    "hp/compaq": ["hewlett-packard", "compaq", "dec"],
    "haage & partner": ["haage", "amiga"],
    "microsoft/3com": ["microsoft", "3com", "lan manager"],
    "interactive/ibm": ["interactive", "ibm"],
}

OS_POSITIVE = re.compile(
    r"\b("
    r"operating systems?|linux distributions?|unix(?:-like)?|bsd|microkernels?|"
    r"real-time operating systems?|rtos|kernels?|hypervisors?|disk operating systems?|"
    r"system software|time-?sharing|mainframes?|minicomputers?|firmware|"
    r"mobile operating systems?|embedded operating systems?|network operating systems?|"
    r"batch processing|monitor program|executive program|supervisor program|"
    r"dos(?:\b|-)|cp/m|posix|multitasking|virtual machine monitor|"
    r"software platform|computer systems?|workstations?|microcomputers?|"
    r"distributed operating systems?|research operating systems?|"
    r"amigaos|macos|windows|android|ios|linux|solaris|vms|rsx-11|os/2|os/360|os/400|mvs|vm/cms|tops-10|tops-20|multics|plan 9|inferno|beos|haiku|symbian|palm os|qnx|vxworks|freertos|freedos|netware"
    r")\b",
    re.I,
)

OS_STRONG_DESC = re.compile(
    r"\b(operating system|linux distribution|unix|bsd|kernel|hypervisor|rtos|system software|firmware|time-?sharing|mainframe|dos|software|computer)\b",
    re.I,
)

BAD_DESC = re.compile(
    r"\b(disambiguation|album|song|band|singer|musician|film|movie|television|tv series|episode|novel|book|magazine|newspaper|municipality|village|town|city|river|mountain|lake|island|species|genus|plant|bird|fish|insect|butterfly|moth|footballer|cricketer|politician|actor|actress|painter|author|poet|airport|railway|station|airline|ship|battleship|aircraft|missile|tank|car|automobile|motorcycle|company in|brand of|fictional|character|video game|board game|comic|manga|anime|mythology|deity|god|goddess|asteroid|crater|constellation|star|galaxy|chemical|protein|gene|enzyme|mineral|drug|medication|disease|syndrome|hospital|university|school|church|cathedral|stadium|bridge|highway|road)\b",
    re.I,
)


def api_get(params):
    url = API + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def parse_name(raw_name):
    vendor_m = re.search(r"\[([^\]]+)\]", raw_name)
    vendor = vendor_m.group(1).strip() if vendor_m else ""
    base = re.sub(r"\s*\[[^\]]*\]", "", raw_name)
    base = re.sub(r"\s*\([^)]*\)", "", base).strip()
    base = re.sub(r"\s+", " ", base)
    return base, vendor


def candidate_titles(s):
    base, vendor = parse_name(s["name"])
    cands = []
    if not base or len(base) < 2:
        return cands
    # For short/ambiguous names (<= 4 chars), prefer explicit "(operating system)" or "Vendor Base" first!
    if len(base) <= 4:
        cands.append(f"{base} (operating system)")
        if vendor:
            vshort = vendor.split("/")[0].strip()
            cands.append(f"{vshort} {base}")
        cands.append(base)
    else:
        cands.append(f"{base} (operating system)")
        cands.append(base)
        if vendor:
            vshort = vendor.split("/")[0].strip()
            if vshort.lower() not in base.lower():
                cands.append(f"{vshort} {base}")
        if "/" in base:
            parts = [p.strip() for p in base.split("/") if len(p.strip()) >= 4]
            for p in parts[:2]:
                cands.append(f"{p} (operating system)")
                cands.append(p)
    # Deduplicate preserving order
    seen = set()
    out = []
    for c in cands:
        cl = c.lower()
        if cl not in seen:
            seen.add(cl)
            out.append(c)
    return out


def verify_page(s, page, matched_cand):
    if not page or "missing" in page:
        return False
    title = page.get("title", "")
    desc = page.get("description", "") or ""
    extract = page.get("extract", "") or ""
    cats = " ".join(c.get("title", "") for c in page.get("categories", []))
    combined = f"{title} {desc} {extract[:600]}"
    combined_l = combined.lower()

    # Reject disambiguation or clearly non-computing topics
    if "disambiguation" in cats.lower() or "may refer to:" in extract[:200].lower():
        return False
    if BAD_DESC.search(desc) and not OS_STRONG_DESC.search(desc):
        return False

    # Must clearly be about an OS / kernel / distribution / system software
    os_hits = len(OS_POSITIVE.findall(f"{desc} {extract[:500]}"))
    cat_os = bool(re.search(r"operating systems|linux distributions|unix|bsd|kernels|software|mainframe|minicomputers|microcomputers|embedded|real-time|firmware", cats, re.I))
    if os_hits == 0 and not cat_os:
        return False
    # For very weak match (only 1 generic word like 'computer' or 'workstation'), require stronger OS proof
    if not re.search(r"operating system|linux distribution|unix|bsd|kernel|hypervisor|rtos|system software|time-?sharing|disk operating|dos\b|cp/m|firmware|monitor program|executive|mainframe operating|microkernel", f"{desc} {extract[:500]} {cats}", re.I):
        return False

    base, vendor = parse_name(s["name"])
    base_norm = re.sub(r"[^a-z0-9]+", "", base.lower())
    title_norm = re.sub(r"[^a-z0-9]+", "", title.lower())

    # Check vendor match if vendor is given
    if vendor:
        vl = vendor.lower()
        syns = VENDOR_SYNONYMS.get(vl, [v.strip() for v in re.split(r"[/,]", vl) if len(v.strip()) >= 2])
        vendor_ok = any(syn in combined_l for syn in syns)
        if not vendor_ok:
            # Allow if exact base name (>= 6 chars) is literally the article title
            if not (len(base_norm) >= 6 and base_norm in title_norm):
                return False

    # For short names (<= 4 chars), require EITHER "(operating system)" / vendor in title OR year within ±12 years in extract
    if len(base_norm) <= 4:
        years = [int(y) for y in re.findall(r"\b(19\d\d|20\d\d)\b", extract[:600])]
        year_ok = any(abs(y - s["year"]) <= 12 for y in years)
        base_in_title = base_norm in title_norm
        if not base_in_title:
            return False
        if not year_ok and not vendor:
            return False

    # Reject if redirected to a generic giant umbrella article unrelated to specific OS name
    # (unless the specific base name appears in the intro extract!)
    if base_norm not in title_norm:
        extract_norm = re.sub(r"[^a-z0-9]+", "", extract.lower())
        if len(base_norm) >= 3 and base_norm not in extract_norm:
            return False

    # Year sanity check when extract states an explicit unrelated era (> 25 years off and no close year)
    years = [int(y) for y in re.findall(r"\b(19\d\d|20\d\d)\b", extract[:500])]
    if years and not any(abs(y - s["year"]) <= 22 for y in years):
        # Allow if title is an exact match with operating system disambiguator or strong vendor match
        if "(operating system)" not in title.lower() and len(base_norm) < 7:
            return False

    return True


def fetch_batch(titles):
    params = {
        "action": "query",
        "format": "json",
        "redirects": "1",
        "titles": "|".join(titles),
        "prop": "extracts|description|langlinks|categories|info",
        "exintro": "1",
        "explaintext": "1",
        "exchars": "650",
        "lllang": "zh",
        "inprop": "url",
        "cllimit": "20",
    }
    data = api_get(params)
    q = data.get("query", {})
    norm_map = {n["from"]: n["to"] for n in q.get("normalized", [])}
    redir_map = {r["from"]: r["to"] for r in q.get("redirects", [])}
    pages_by_title = {}
    for p in q.get("pages", {}).values():
        if "title" in p:
            pages_by_title[p["title"]] = p

    resolved = {}
    for t in titles:
        cur = t
        seen = set()
        while cur not in seen:
            seen.add(cur)
            if cur in norm_map:
                cur = norm_map[cur]
            elif cur in redir_map:
                cur = redir_map[cur]
            else:
                break
        if cur in pages_by_title:
            resolved[t] = pages_by_title[cur]
    return resolved


def main():
    systems = CATALOG["systems"]
    # Collect all unique candidate titles
    sys_cands = {}
    all_titles = []
    seen_t = set()
    for s in systems:
        cands = candidate_titles(s)
        sys_cands[s["id"]] = cands
        for c in cands:
            if c not in seen_t:
                seen_t.add(c)
                all_titles.append(c)

    print(f"Total systems: {len(systems)}, unique candidate titles: {len(all_titles)}")
    page_cache = {}
    batch_size = 40
    for i in range(0, len(all_titles), batch_size):
        batch = all_titles[i : i + batch_size]
        try:
            res = fetch_batch(batch)
            page_cache.update(res)
        except Exception as e:
            print(f"Batch {i} error: {e}")
            time.sleep(1.0)
        if (i // batch_size) % 15 == 0:
            print(f"  fetched {min(i + batch_size, len(all_titles))}/{len(all_titles)}...")
        time.sleep(0.06)

    matched = {}
    for s in systems:
        for cand in sys_cands[s["id"]]:
            page = page_cache.get(cand)
            if verify_page(s, page, cand):
                en_title = page["title"]
                en_url = page.get("fullurl") or f"https://en.wikipedia.org/wiki/{urllib.parse.quote(en_title.replace(' ', '_'))}"
                zh_links = page.get("langlinks", [])
                zh_title = zh_links[0]["*"] if zh_links else None
                en_entry = {"title": f"Wikipedia · {en_title}", "url": en_url}
                if zh_title:
                    zh_url = f"https://zh.wikipedia.org/wiki/{urllib.parse.quote(zh_title.replace(' ', '_'))}"
                    zh_entry = {"title": f"维基百科 · {zh_title}", "url": zh_url}
                else:
                    zh_entry = {"title": f"Wikipedia · {en_title}", "url": en_url}
                matched[s["id"]] = {
                    "name": s["name"],
                    "year": s["year"],
                    "matchedTitle": en_title,
                    "desc": page.get("description", ""),
                    "zh": [zh_entry],
                    "en": [en_entry],
                }
                break

    OUT_PATH.write_text(json.dumps(matched, ensure_ascii=False, indent=2) + "\n")
    print(f"Matched {len(matched)} / {len(systems)} catalog systems!")


if __name__ == "__main__":
    main()
