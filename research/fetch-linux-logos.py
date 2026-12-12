#!/usr/bin/env python3
"""Fetch verified logos for newly added LinuxTimeline distros (dist/linux-logos.json)
and missing existing catalog OSes (updating dist/logo-expansion.json).

Sources (strictly verified, no guesses):
- Simple Icons (CC0-1.0, official brand color from metadata)
- lukas-w/font-logos (vector distro emblems, colored cleanly for dark/light surfaces)
- Wikimedia Commons via Wikidata P154 & manually vetted exact Commons filenames
- Exact same-project edition reuse (Slackware ARM, Arch Linux ARM/32, SLED)

Idempotent: skips any ID already present in dist/linux-logos.json or dist/logo-expansion.json
whose image file already exists on disk. Resolves Commons File: titles in batches via
commons.wikimedia.org/w/api.php and downloads politely with 429 retry/backoff.
"""
import hashlib
import json
import os
import pathlib
import re
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
SCRATCH = pathlib.Path(os.environ.get('OS_FOLIO_LOGO_CACHE', ROOT / 'research/cache'))
LOGOS_DIR = ROOT / 'dist/logos'
UA = 'OSFolioLogoCollector/1.1 (https://github.com/yanzanlc/os-atlas; educational OS history reference)'


def norm(s):
    s = re.sub(r'\[[^\]]*\]|\([^)]*\)', '', s)
    return re.sub(r'[^a-z0-9]', '', unicodedata.normalize('NFKD', s).lower())


def fetch_bytes(url, max_retries=4):
    if url.startswith('http://commons.wikimedia.org/') or url.startswith('http://upload.wikimedia.org/'):
        url = 'https://' + url[len('http://'):]
    delay = 1.5
    for attempt in range(max_retries):
        req = urllib.request.Request(url, headers={'User-Agent': UA})
        try:
            with urllib.request.urlopen(req, timeout=25) as resp:
                data = resp.read()
                final_url = resp.geturl()
                ctype = resp.headers.get('Content-Type', '')
            return data, final_url, ctype
        except urllib.error.HTTPError as err:
            if err.code in (429, 503, 502) and attempt < max_retries - 1:
                ra = err.headers.get('Retry-After')
                wait = float(ra) if ra and ra.isdigit() else delay
                time.sleep(min(wait, 12.0))
                delay *= 2.0
                continue
            raise


def resolve_commons_urls(filenames):
    """Resolve File:<name> titles in batches of 40 via Wikimedia Commons API.
    Returns {filename: (direct_or_thumb_url, canonical_title)}."""
    resolved = {}
    unique = sorted({fn.replace('_', ' ').strip() for fn in filenames if fn})
    for i in range(0, len(unique), 40):
        batch = unique[i:i + 40]
        titles = '|'.join(f'File:{fn}' for fn in batch)
        api_url = (
            'https://commons.wikimedia.org/w/api.php?action=query&format=json&redirects=1'
            '&prop=imageinfo&iiprop=url|size&iiurlwidth=160&titles=' + urllib.parse.quote(titles)
        )
        raw, _, _ = fetch_bytes(api_url)
        data = json.loads(raw.decode('utf-8'))
        norm_map = {x['from']: x['to'] for x in data.get('query', {}).get('normalized', [])}
        redir_map = {x['from']: x['to'] for x in data.get('query', {}).get('redirects', [])}
        info_by_title = {}
        for p in data.get('query', {}).get('pages', {}).values():
            if 'missing' in p:
                continue
            ii = (p.get('imageinfo') or [None])[0]
            if not ii or not ii.get('url'):
                continue
            orig_url = ii['url']
            thumb_url = ii.get('thumburl')
            # For SVGs, download the original SVG! For large rasters (>200px), use thumburl if available.
            if orig_url.lower().endswith('.svg'):
                dl_url = orig_url
            elif thumb_url and (ii.get('width', 0) > 220 or ii.get('size', 0) > 40000):
                dl_url = thumb_url
            else:
                dl_url = orig_url
            info_by_title[p['title']] = (dl_url, orig_url, p['title'])
        for fn in batch:
            t = f'File:{fn}'
            t = norm_map.get(t, t)
            t = redir_map.get(t, t)
            if t in info_by_title:
                resolved[fn] = info_by_title[t]
        time.sleep(0.25)
    return resolved


def detect_ext(data, url, ctype):
    if b'<svg' in data[:12000] or 'svg' in ctype:
        return '.svg'
    if data[:8] == b'\x89PNG\r\n\x1a\n':
        return '.png'
    if data[:3] == b'\xff\xd8\xff':
        return '.jpg'
    if data[:6] in (b'GIF87a', b'GIF89a'):
        return '.gif'
    if data[:4] == b'RIFF' and data[8:12] == b'WEBP':
        return '.webp'
    if data[:4] == b'\x00\x00\x01\x00':
        return '.ico'
    ext = pathlib.Path(urllib.parse.urlsplit(url).path).suffix.lower()
    return ext if ext in {'.svg', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico'} else ''


def hex_lum(h):
    h = h.lstrip('#')
    if len(h) == 3:
        h = ''.join(c * 2 for c in h)
    rgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return sum(w * (v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for w, v in zip((0.2126, 0.7152, 0.0722), rgb))


def needs_plate_heuristic(data, ext, forced_color=None):
    if forced_color:
        return hex_lum(forced_color) < 0.16
    if ext == '.jpg':
        return True
    if ext == '.svg':
        txt = data.decode('utf-8', 'ignore')
        fills = re.findall(r'fill\s*[:=]\s*["\']?(#[0-9a-fA-F]{3,6}|black)', txt, re.I)
        if not fills:
            return True
        dark = sum(1 for f in fills if f.lower() == 'black' or hex_lum(f) < 0.15)
        return dark >= max(1, len(fills) * 0.6)
    return True


def save_logo(prefix, slug, url, source_page, credit, tint_color=None, plate_override=None):
    raw, final_url, ctype = fetch_bytes(url)
    ext = detect_ext(raw, final_url, ctype)
    if not ext or len(raw) < 60:
        raise ValueError(f'Invalid image payload for {slug} ({ctype}, {len(raw)} bytes)')
    if ext == '.svg':
        if b'<svg' not in raw[:12000]:
            raise ValueError(f'Not valid SVG: {slug}')
        if re.search(rb'<script\b|<foreignObject\b', raw, re.I):
            raise ValueError(f'Unsafe SVG skipped: {slug}')
        if tint_color:
            txt = raw.decode('utf-8', 'ignore')
            txt = re.sub(r'\bfill=["\'](?:#000(?:000)?|black|currentColor)["\']', f'fill="#{tint_color}"', txt, flags=re.I)
            if 'fill=' not in txt[:400]:
                txt = re.sub(r'<svg\b', f'<svg fill="#{tint_color}"', txt, count=1)
            raw = txt.encode('utf-8')
    digest = hashlib.sha256(raw).hexdigest()[:8]
    safe_slug = re.sub(r'[^a-z0-9-]+', '-', slug.lower()).strip('-')[:36] or 'os'
    filename = f'{prefix}-{safe_slug}-{digest}{ext}'
    (LOGOS_DIR / filename).write_bytes(raw)
    plate = plate_override if plate_override is not None else needs_plate_heuristic(raw, ext, tint_color)
    rec = {'file': f'logos/{filename}', 'source': source_page, 'credit': credit, 'fullColor': True}
    if plate:
        rec['needsLightPlate'] = True
    return rec


# ----------------------------------------------------------------------
# Build lookup tables from local scratch snapshots
# ----------------------------------------------------------------------
si_raw = json.loads((SCRATCH / 'simple-icons-latest.json').read_text())
si_list = si_raw['icons'] if isinstance(si_raw, dict) and 'icons' in si_raw else si_raw
si_by_norm = {}
for item in si_list:
    title = item['title']
    slug = item.get('slug') or re.sub(r'[^a-z0-9]', '', title.lower().replace('+', 'plus'))
    si_by_norm.setdefault(norm(title), (title, slug, item['hex'], item.get('source', 'https://simpleicons.org/')))
    si_by_norm.setdefault(norm(slug), (title, slug, item['hex'], item.get('source', 'https://simpleicons.org/')))

fl_raw = json.loads((SCRATCH / 'font-logos-index.json').read_text())
fl_map = {}


def walk_fl(node, prefix=''):
    for f in node.get('files', []):
        p = f'{prefix}/{f["name"]}' if prefix else f['name']
        if f['type'] == 'directory':
            walk_fl(f, p)
        elif f['name'].endswith('.svg'):
            fl_map[norm(f['name'][:-4])] = p


walk_fl(fl_raw)

wd_map = {}
for fname in ['wikidata-os-logos.json', 'wikidata-extra-logos.json', 'wikidata-named-logos.json']:
    rows = json.loads((SCRATCH / fname).read_text())['results']['bindings']
    for row in rows:
        label = (row.get('itemLabel') or row.get('label') or {}).get('value', '')
        alts = [x.strip() for x in (row.get('altLabel', {}).get('value', '')).split(',') if x.strip()]
        logo = row.get('logo', {}).get('value', '')
        if not logo:
            continue
        for n in [label] + alts:
            k = norm(n)
            if not k:
                continue
            prev = wd_map.get(k)
            if not prev or (logo.lower().endswith('.svg') and not prev[1].lower().endswith('.svg')):
                wd_map[k] = (label, logo)

# Manually vetted Wikimedia Commons filenames (verified via Wikidata P154 & Commons search)
EXTRA_COMMONS = {
    'Asianux': 'Asianux logo.png',
    'CAINE': 'Logo CAINE.png',
    'CrunchBang plus plus': 'Crunchbang linux logo.svg',
    'DebianEdu': 'Debian-OpenLogo.svg',
    'Dragora': 'Dragora logo.svg',
    'Edubuntu': 'Edubuntu-logo-new.svg',
    'Kanotix': 'Kanotix logo.png',
    'Linux From Scratch': 'Linux-From-Scratch logo.png',
    'LinuxConsole': 'Linuxconsole-logo.png',
    'LliureX': 'Lliurex logo.png',
    'Mythbuntu': 'Mythbuntu logo and wordmark.png',
    'Netrunner': 'Netrunner logo.png',
    'Netrunner Rolling': 'Netrunner logo.png',
    'OSGeo-Live': 'OSGeo logo.svg',
    'OSMC': 'OSMC_logo.svg',
    'Openwall': 'Openwall logo.png',
    'Paldo': 'Paldo-logo.png',
    'Peppermint OS': 'Peppermint 3.png',
    'Pisi Linux': 'Pisi Linux Logo.png',
    'Plamo': 'Plamo logo.png',
    'PrimTux': 'Logo primtux 150x150.png',
    'Proxmox': 'Proxmox_logo.svg',
    'SparkyLinux': 'SparkyLinux-logo-200px.png',
    'SystemRescue': 'System-rescue-cd-logo-new.svg',
    'Turbolinux': 'Turbolinux logo.png',
    'TurnKey': 'TurnKey Linux logo 2024-08-03.png',
    'Ultimate Edition': 'Ultimate Edition logo.png',
    'Wifislax': 'Wifislax logo.png',
    'Ångström': 'Angstrom logo.png',
}

FONT_LOGO_COLORS = {
    'arcolinux': '6790eb',
    'archlabs': 'd4d8e2',
    'parabola': '787dab',
    'hyperbola': 'a9b5d6',
    'coreos': '4fa3e3',
    'aosc': '5ea0e0',
    'lxle': '7fa2c9',
}

SI_WHITELIST = {
    'proxmox', 'openmediavault', 'yunohost', 'osmc', 'sparkylinux', 'bodhilinux',
    'openmandriva', 'libreelec', 'batocera', 'armbian', 'volumio', 'pureos',
    'linuxlite', 'q4os', 'whonix', 'vyos', 'pardus', 'altlinux', 'ipfire',
    'slitaz', 'tinycorelinux', 'flatcar', 'endlessos', 'peppermintos', 'bunsenlabs',
}

BLOCK_LDT_NAMES = {'Tiny', 'SolusOS', 'Aurora'}

MANUAL_KEY = {
    'Clonezilla Live': 'clonezilla',
    'CrunchBang plus plus': 'crunchbanglinux',
    'Bunsen Labs': 'bunsenlabs',
    'OpenMandriva Lx': 'openmandriva',
    'Container Linux': 'coreos',
    'Endian': 'endianfirewall',
    'SmoothWall Express': 'smoothwall',
    '4M': '4mlinux',
    'AOSC OS': 'aosc',
    'Batocera': 'batoceralinux',
    'Android-x86': 'androidx86',
    'Asteroid OS': 'asteroidos',
    'Tiny Core': 'tinycorelinux',
    'Tiny SliTaz': 'slitaz',
}

EDITION_REUSE = {
    'Slackware ARM': 'slackware',
    'Arch Linux ARM': 'arch',
    'Arch Linux 32': 'arch',
    'SUSE Linux Enterprise Desktop': 'suse',
}

base_data = json.loads((ROOT / 'dist/data.json').read_text())
catalog_data = json.loads((ROOT / 'dist/catalog.json').read_text())
logo_exp = json.loads((ROOT / 'dist/logo-expansion.json').read_text())
ldt_systems = json.loads((ROOT / 'dist/linux-timeline.json').read_text())['systems']

linux_logos_path = ROOT / 'dist/linux-logos.json'
linux_logos = json.loads(linux_logos_path.read_text()) if linux_logos_path.exists() else {}

# Drop stale entries whose local file doesn't exist
for nid in list(linux_logos):
    f = ROOT / 'dist' / linux_logos[nid].get('file', '')
    if not f.is_file() or f.stat().st_size < 60:
        del linux_logos[nid]

jobs = []


def commons_filename_from_url(url):
    part = url.split('Special:FilePath/', 1)[-1].split('?', 1)[0]
    return urllib.parse.unquote(part).replace('_', ' ').strip()


# 1. Schedule missing LinuxTimeline distro logo jobs
for r in ldt_systems:
    nid, name = r['id'], r['n']
    if nid in linux_logos:
        continue
    if name in EDITION_REUSE:
        base_key = EDITION_REUSE[name]
        if base_key in base_data['logos']:
            rec = dict(base_data['logos'][base_key])
            rec['credit'] = (rec.get('credit', '') + f' Official {name} architecture/edition brand.').strip()
            linux_logos[nid] = rec
            continue
    if name in BLOCK_LDT_NAMES:
        continue

    cands = ([MANUAL_KEY[name]] if name in MANUAL_KEY else []) + [name] + list(r.get('al', []))
    chosen = None

    # Priority 1: Simple Icons (whitelisted OSes)
    for c in cands:
        k = norm(c)
        for try_k in (k, k + 'linux'):
            if try_k in SI_WHITELIST and try_k in si_by_norm:
                title, slug, hx, src = si_by_norm[try_k]
                url = f'https://cdn.jsdelivr.net/npm/simple-icons@latest/icons/{slug}.svg'
                chosen = ('si', nid, slug, url, None, src, f'{title} brand mark via Simple Icons (CC0).', hx, None)
                break
        if chosen:
            break

    # Priority 2: font-logos SVG
    if not chosen:
        for c in cands:
            k = norm(c)
            if k in FONT_LOGO_COLORS and k in fl_map:
                url = f'https://cdn.jsdelivr.net/gh/lukas-w/font-logos@master/{fl_map[k]}'
                chosen = ('fl', nid, k, url, None, 'https://github.com/lukas-w/font-logos', f'{name} vector emblem via font-logos.', FONT_LOGO_COLORS[k], False)
                break

    # Priority 3: Vetted EXTRA_COMMONS overrides (when explicitly curated)
    if not chosen and name in EXTRA_COMMONS:
        fn = EXTRA_COMMONS[name].replace('_', ' ')
        page = 'https://commons.wikimedia.org/wiki/File:' + urllib.parse.quote(fn.replace(' ', '_'), safe=':_')
        chosen = ('wd', nid, norm(name), None, fn, page, f'{name} logo from Wikimedia Commons.', None, None)

    # Priority 4: Wikidata P154 Commons URL
    if not chosen:
        for c in cands:
            k = norm(c)
            for try_k in (k, k + 'linux', k + 'os'):
                if try_k in wd_map:
                    if try_k == k + 'os' and k in {'tiny', 'mini', 'boss', 'leaf', 'core', 'nova'}:
                        continue
                    lbl, url = wd_map[try_k]
                    if 'Eeebuntulogo' in url and name != 'Aurora OS':
                        continue
                    fn = commons_filename_from_url(url)
                    page = 'https://commons.wikimedia.org/wiki/File:' + urllib.parse.quote(fn.replace(' ', '_'), safe=':_')
                    chosen = ('wd', nid, norm(name), None, fn, page, f'{lbl} logo from Wikimedia Commons via Wikidata.', None, None)
                    break
            if chosen:
                break

    if chosen:
        jobs.append(('ldt', *chosen))

# 2. Schedule missing existing catalog OS logos (strictly vetted)
EXISTING_ALLOW = {
    'cat-calyxos-ce9c169',
    'cat-copperheados-eb33bf4',
    'cat-eelo-6e7703f',
    'cat-firefox-os-mozilla-e0c16b1',
    'cat-bada-samsung-b7df109',
    'cat-barrelfish-microsoft-8de19b7',
    'cat-chibios-rt-9d200c0',
    'cat-geos-berkeley-softworks-99ee6fb',
    'cat-kasperskyos-kaspersky-228ecdb',
    'cat-phantom-os-3397652',
    'cat-rockbox-074976e',
    'cat-skyos-94fa865',
    'cat-visopsys-51a8cd9',
}
have_existing = set(base_data['logos']) | set(logo_exp)
for s in base_data['systems'] + catalog_data['systems']:
    if s['id'] not in EXISTING_ALLOW or s['id'] in have_existing:
        continue
    for c in [s['name']] + list(s.get('aliases', [])):
        k = norm(c)
        if k in wd_map:
            lbl, url = wd_map[k]
            fn = commons_filename_from_url(url)
            page = 'https://commons.wikimedia.org/wiki/File:' + urllib.parse.quote(fn.replace(' ', '_'), safe=':_')
            jobs.append(('exp', 'wd', s['id'], norm(s['name']), None, fn, page, f'{lbl} logo from Wikimedia Commons via Wikidata.', None, None))
            break

# Resolve all Wikimedia Commons filenames in batched API calls first!
commons_fns = [job[5] for job in jobs if job[5]]
print(f'Already have {len(linux_logos)} ldt logos. Pending jobs: {len(jobs)} ({len(commons_fns)} Commons files).', flush=True)
resolved_commons = resolve_commons_urls(commons_fns) if commons_fns else {}
print(f'Resolved {len(resolved_commons)} / {len(set(commons_fns))} unique Commons files via API.', flush=True)

ok_ldt, ok_exp, failed = 0, 0, []
for idx, job in enumerate(jobs, 1):
    bucket, kind, nid, slug, direct_url, commons_fn, page, credit, tint, plate_ov = job
    dl_url = direct_url
    fallback_url = None
    if commons_fn:
        hit = resolved_commons.get(commons_fn)
        if not hit:
            failed.append((nid, f'{slug}: Commons file missing ({commons_fn})'))
            continue
        dl_url, fallback_url, _ = hit
    try:
        try:
            rec = save_logo(bucket, slug, dl_url, page, credit, tint_color=tint, plate_override=plate_ov)
        except Exception:
            if fallback_url and fallback_url != dl_url:
                time.sleep(0.6)
                rec = save_logo(bucket, slug, fallback_url, page, credit, tint_color=tint, plate_override=plate_ov)
            else:
                raise
        if bucket == 'ldt':
            linux_logos[nid] = rec
            ok_ldt += 1
        else:
            logo_exp[nid] = rec
            ok_exp += 1
    except Exception as exc:
        failed.append((nid, f'{slug}: {exc}'))
    if commons_fn:
        time.sleep(0.35)
    if idx % 20 == 0:
        print(f'  progress {idx}/{len(jobs)} (ok_ldt={ok_ldt}, ok_exp={ok_exp}, failed={len(failed)})', flush=True)

linux_logos_path.write_text(
    json.dumps(linux_logos, ensure_ascii=False, separators=(',', ':')) + '\n',
    encoding='utf-8',
)
(ROOT / 'dist/logo-expansion.json').write_text(
    json.dumps(logo_exp, ensure_ascii=False, indent=2) + '\n',
    encoding='utf-8',
)
print(json.dumps({
    'ldtLogosTotal': len(linux_logos),
    'ldtDownloadedThisRun': ok_ldt,
    'existingCatalogAddedThisRun': ok_exp,
    'failedCount': len(failed),
    'failed': failed,
}, ensure_ascii=False, indent=2))
