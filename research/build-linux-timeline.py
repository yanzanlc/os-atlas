#!/usr/bin/env python3
"""Build dist/linux-timeline.json from pinned FabioLolix/LinuxTimeline ldt.csv.

License of upstream data: GNU Free Documentation License 1.3 or later (GFDL-1.3+).
Produces a compact on-demand JSON dataset that grafts onto existing OS-Folio
canonical nodes (linux, debian, ubuntu, redhat, slackware, arch, gentoo, suse, etc.)
without duplicating existing curated records.
"""
import collections
import csv
import datetime
import hashlib
import json
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
COMMIT = 'd6c319ac9602fc0bbe8396ba97fdcce4403c8f0e'
CSV_BLOB = 'ff5b7d6df972e152ca677969cb89751dc72909d1'
REPO = 'https://github.com/FabioLolix/LinuxTimeline'
SOURCE_URL = f'{REPO}/blob/{COMMIT}/ldt.csv'
LICENSE_URL = 'https://www.gnu.org/licenses/fdl-1.3.html'

base = json.loads((ROOT / 'dist/data.json').read_text())['systems']
cat = json.loads((ROOT / 'dist/catalog.json').read_text())['systems']
existing_all = base + cat
existing_by_id = {s['id']: s for s in existing_all}


def norm(text):
    return re.sub(
        r'[^a-z0-9]',
        '',
        unicodedata.normalize('NFKD', re.sub(r'\[[^\]]*\]', '', text)).lower(),
    )


ELIGIBLE_FAMILIES = {'linux', 'mobile', 'china'}
auto_lookup = {}
for s in existing_all:
    if s['family'] not in ELIGIBLE_FAMILIES and s['id'] not in {
        'cat-qubes-os-f6a9299',
        'cat-mklinux-cceae3a',
    }:
        continue
    for n in [s['name']] + list(s.get('aliases', [])):
        k = norm(n)
        if k and k not in auto_lookup:
            auto_lookup[k] = s['id']

MANUAL_MATCH = {
    'Red Hat': 'redhat',
    'Fedora Core': 'fedora',
    'S.u.S.E': 'suse',
    'S.u.S.E Linux': 'suse',
    'SUSE Linux Enterprise Server': 'cat-suse-linux-enterprise-suse-10ec6e2',
    'Mandrake': 'mandrake',
    'Conectiva': 'cat-conectiva-linux-b87f39e',
    'ROSA': 'cat-rosa-linux-6e84ebf',
    'Enoch': 'gentoo',
    'RR4': 'sabayon',
    'Calculate': 'calculate',
    'Funtoo': 'funtoo',
    'Arch Linux': 'arch',
    'BlackArch': 'blackarch',
    'Artix': 'artix',
    'Kali': 'kali',
    'Parrot': 'parrot',
    'Backtrack': 'backtrack',
    'Hiweed Linux': 'deepin',
    'deepin': 'deepin',
    'Hiwix': None,
    'Auditor Security Collection': None,
    'Redmond': 'cat-lycoris-desktop-6fff4e4',
    'Puppy': 'puppy',
    'GuixSD': 'guix',
    'Alpine Linux': 'alpine',
    'VoidLinux': 'void',
    'Evolve OS': 'solus',
    'SolusOS': None,
    'Clear Linux': 'cat-clear-linux-intel-d0d85d3',
    'Oracle Enterprise': 'oraclelinux',
    'Pop OS': 'popos',
    'KDE Neon': 'kdeneon',
    'Raspbian': 'raspbian',
    'Chromium OS': 'chromiumos',
    'OS2005': 'maemo',
    'AOSP': 'aosp',
    'CyanogenMod': 'cyanogenmod',
    'LineageOS': 'lineageos',
    'GrapheneOS': 'grapheneos',
    'postmarketOS': 'postmarketos',
    'Qubes OS': 'cat-qubes-os-f6a9299',
    'mkLinux': 'cat-mklinux-cceae3a',
    'Voyager': None,
    'Nova': None,
    'Midori': None,
}


def match_existing(name, renames):
    if name in MANUAL_MATCH:
        return MANUAL_MATCH[name]
    k = norm(name)
    if k in auto_lookup:
        return auto_lookup[k]
    for r in renames:
        rn = r['name']
        if rn in MANUAL_MATCH:
            return MANUAL_MATCH[rn]
        rk = norm(rn)
        if rk in auto_lookup:
            return auto_lookup[rk]
    return None


def parse_date(value):
    val = (value or '').strip().strip("'")
    if not re.fullmatch(r'\d{4}(?:\.\d{1,2}){0,2}', val):
        return None
    bits = [int(x) for x in val.split('.')]
    y = bits[0]
    m = bits[1] if len(bits) > 1 else 1
    d = bits[2] if len(bits) > 2 else 1
    if not (1990 <= y <= 2026 and 1 <= m <= 12 and 1 <= d <= 31):
        return None
    while d > 1:
        try:
            datetime.date(y, m, d)
            break
        except ValueError:
            d -= 1
    if len(bits) == 1:
        return f'{y}'
    if len(bits) == 2:
        return f'{y}-{m:02d}'
    return f'{y}-{m:02d}-{d:02d}'


def date_year(d):
    return int(d[:4]) if d else None


def safe_url(url):
    u = (url or '').strip()
    return u if re.match(r'^https?://', u) else ''


raw_rows = []
with (ROOT / 'research/linuxtimeline-source.csv').open(encoding='utf-8') as fh:
    reader = csv.reader(fh)
    for r in reader:
        if not r or r[0] != 'N':
            continue
        raw_name = r[1]
        name = raw_name.strip()
        if not name:
            continue
        start = parse_date(r[4] if len(r) > 4 else '')
        if not start:
            continue
        stop_raw = r[5].strip() if len(r) > 5 else ''
        stop = parse_date(stop_raw)
        url = safe_url(r[7] if len(r) > 7 else '')
        renames = []
        for i in range(8, len(r) - 1, 3):
            rname = r[i].strip() if i < len(r) else ''
            rdate = parse_date(r[i + 1]) if i + 1 < len(r) else None
            rurl = safe_url(r[i + 2]) if i + 2 < len(r) else ''
            if rname:
                renames.append({'name': rname, 'at': rdate, 'url': rurl})
        raw_rows.append({
            'line': reader.line_num,
            'rawName': raw_name,
            'name': name,
            'parent': r[3].strip() if len(r) > 3 else '',
            'start': start,
            'year': date_year(start),
            'stop': stop,
            'active': not stop_raw,
            'url': url,
            'renames': renames,
        })

grouped = collections.OrderedDict()
for row in raw_rows:
    grouped.setdefault(row['name'], []).append(row)

entries = {}
name_to_id = {}
matched_existing_ids = set()

for name, stages in grouped.items():
    stages_sorted = sorted(stages, key=lambda x: x['start'])
    first, last = stages_sorted[0], stages_sorted[-1]
    all_renames = []
    seen_rn = set()
    for st in stages_sorted:
        for rn in st['renames']:
            key = (rn['name'], rn['at'])
            if key not in seen_rn:
                seen_rn.add(key)
                all_renames.append(rn)

    existing_id = match_existing(name, all_renames)
    if existing_id and existing_id in existing_by_id:
        matched_existing_ids.add(existing_id)
        name_to_id[name] = existing_id
        for st in stages_sorted:
            name_to_id[st['rawName']] = existing_id
        for rn in all_renames:
            name_to_id.setdefault(rn['name'], existing_id)
        continue

    display_name = all_renames[-1]['name'] if all_renames else name
    if norm(display_name) == norm(name):
        display_name = name

    slug = re.sub(
        r'[^a-z0-9]+',
        '-',
        unicodedata.normalize('NFKD', display_name).encode('ascii', 'ignore').decode().lower(),
    ).strip('-')[:48] or 'distro'
    h = hashlib.sha1(f'{name}|{first["start"]}|{first["parent"]}'.encode()).hexdigest()[:7]
    node_id = f'ldt-{slug}-{h}'

    name_to_id[name] = node_id
    for st in stages_sorted:
        name_to_id[st['rawName']] = node_id
    for rn in all_renames:
        name_to_id.setdefault(rn['name'], node_id)

    aliases = list(dict.fromkeys(
        [n for n in [name] + [rn['name'] for rn in all_renames] if n != display_name]
    ))
    best_url = next((rn['url'] for rn in reversed(all_renames) if rn.get('url')), '') or last['url'] or first['url']

    is_active = last['active']
    end_date = None if is_active else last['stop']
    end_year = date_year(end_date) if end_date else None
    if end_year and end_year < first['year']:
        end_year = None
        end_date = None

    entries[node_id] = {
        'id': node_id,
        'name': display_name,
        'year': first['year'],
        'startedAt': first['start'],
        'endYear': end_year,
        'endedAt': end_date,
        'active': is_active,
        'stages': stages_sorted,
        'aliases': aliases,
        'renames': [f'{r["at"]} · {r["name"]}' if r['at'] else r['name'] for r in all_renames],
        'url': best_url,
    }


def resolve_parent_id(parent_name, child_year):
    if not parent_name:
        return 'linux', 'kernel'
    if parent_name == 'S.u.S.E Linux':
        return ('opensuse' if child_year >= 2005 else 'suse'), 'lineage'
    if parent_name == 'S.u.S.E':
        return 'suse', 'lineage'
    if parent_name == 'Mandrake':
        return ('mandriva' if child_year >= 2005 else 'mandrake'), 'lineage'
    if parent_name == 'Red Hat':
        return 'redhat', 'lineage'
    pid = name_to_id.get(parent_name)
    if pid:
        return pid, 'lineage'
    pk = norm(parent_name)
    if pk in auto_lookup:
        return auto_lookup[pk], 'lineage'
    return 'linux', 'kernel'


all_node_years = {s['id']: s['year'] for s in existing_all}
for nid, e in entries.items():
    all_node_years[nid] = e['year']

# Compact record array; app.js expands shared template strings & source links in memory!
# Compact tuple/object keys:
# id, name, year, startedAt, endYear?, endedAt?, active (bool), family ('linux'|'mobile'),
# parents: [[pid, type, rebaseYear?], ...], url?, aliases?, renames?
compact_systems = []
issues = []
parents_map = {}

for nid, e in entries.items():
    plist = []
    seen_p = set()
    for idx, st in enumerate(e['stages']):
        pid, rel = resolve_parent_id(st['parent'], st['year'])
        if pid == nid:
            continue
        if pid not in all_node_years or all_node_years[pid] > e['year']:
            if pid in all_node_years:
                issues.append({'node': e['name'], 'parent': pid, 'issue': f'parent year {all_node_years[pid]} > child year {e["year"]}; fell back to linux'})
            pid, rel = 'linux', 'kernel'
        if pid in seen_p:
            continue
        seen_p.add(pid)
        plist.append([pid, rel, st['year']] if idx > 0 else [pid, rel])

    if not plist:
        plist = [['linux', 'kernel']]
    parents_map[nid] = plist

    family = 'mobile' if any(p[0] in {'aosp', 'android', 'cyanogenmod', 'lineageos'} for p in plist) else 'linux'
    rec = {
        'id': nid,
        'n': e['name'],
        'y': e['year'],
        's': e['startedAt'],
        'a': 1 if e['active'] else 0,
        'p': plist,
    }
    if family != 'linux':
        rec['f'] = family
    if e['endYear']:
        rec['ey'] = e['endYear']
        rec['ed'] = e['endedAt']
    if e['url']:
        rec['u'] = e['url']
    if e['aliases']:
        rec['al'] = e['aliases']
    if e['renames']:
        rec['rn'] = e['renames']
    compact_systems.append(rec)

# Acyclic validation across full combined graph
combined_parents = {s['id']: [p['id'] for p in s.get('parents', [])] for s in existing_all}
for rec in compact_systems:
    combined_parents[rec['id']] = [p[0] for p in rec['p']]


def reaches(start, target, seen=None):
    seen = set() if seen is None else seen
    if start == target:
        return True
    if start in seen:
        return False
    seen.add(start)
    return any(reaches(pid, target, seen) for pid in combined_parents.get(start, []))


for rec in compact_systems:
    kept = []
    for p in rec['p']:
        if reaches(p[0], rec['id']):
            issues.append({'node': rec['n'], 'parent': p[0], 'issue': 'cycle edge omitted'})
        else:
            kept.append(p)
    rec['p'] = kept or [['linux', 'kernel']]
    combined_parents[rec['id']] = [p[0] for p in rec['p']]

# Strict invariant assertions
assert len({r['id'] for r in compact_systems}) == len(compact_systems)
assert not (set(existing_by_id) & {r['id'] for r in compact_systems})
for r in compact_systems:
    for p in r['p']:
        assert p[0] in all_node_years, f'Missing parent {p[0]}'
        assert all_node_years[p[0]] <= r['y'], f'Chronology violation {p[0]} -> {r["id"]}'

payload = {
    'meta': {
        'source': 'FabioLolix/LinuxTimeline',
        'sourceUrl': REPO,
        'csvUrl': SOURCE_URL,
        'commit': COMMIT,
        'csvBlob': CSV_BLOB,
        'license': 'GFDL-1.3-or-later',
        'licenseUrl': LICENSE_URL,
        'totalUpstreamNodes': len(raw_rows),
        'matchedExistingIds': len(matched_existing_ids),
        'addedSystems': len(compact_systems),
        'activeCount': sum(r['a'] for r in compact_systems),
        'inactiveCount': sum(1 - r['a'] for r in compact_systems),
    },
    'systems': compact_systems,
}

out_path = ROOT / 'dist/linux-timeline.json'
out_path.write_text(json.dumps(payload, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
print(json.dumps({
    'addedSystems': len(compact_systems),
    'matchedExisting': len(matched_existing_ids),
    'fileSizeKB': round(out_path.stat().st_size / 1024, 1),
    'active': payload['meta']['activeCount'],
    'inactive': payload['meta']['inactiveCount'],
    'issues': issues,
}, ensure_ascii=False, indent=2))
