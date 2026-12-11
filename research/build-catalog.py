import csv, json, re, hashlib, unicodedata, collections
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
COMMIT='091d3ad92215b0e8d50e4d5cddd131afdf006409'
REPO='https://github.com/eylenburg/eylenburg.github.io'
CSV_PATH='os-family-tree/Eylenburg_Operating_System_Timeline_Family_Tree.csv'
SOURCE=f'{REPO}/blob/{COMMIT}/{CSV_PATH}'
LICENSE='https://creativecommons.org/licenses/by-sa/4.0/'
base=json.loads((ROOT/'dist/data.json').read_text())['systems']
existing={s['id']:s for s in base}

def norm(name):
    return re.sub(r'[^a-z0-9]','',unicodedata.normalize('NFKD',re.sub(r'\[[^\]]*\]','',name)).lower())

lookup={norm(s['name']):s['id'] for s in base}
manual={
 'UNICS [AT&T/Bell Labs]':'unix','Ultrix 32M [DEC]':'ultrix','BSD Net/2':'bsdnet2','Net/2':'bsdnet2',
 'SunOS [Sun]':'sunos','Mach (kernel)':'mach','PC-BSD [iXsystems]':'trueos',
 'iPhoneOS [Apple]':'ios','Mac OS X [Apple]':'macos','xrOS [Apple]':'visionos',
 'QUNIX [QNX Software]':'qnx','Redox OS':'redox','Alpine':'alpine','Debian GNU/Linux':'debian',
 'Enoch Linux':'gentoo','Guix System':'guix','Slackware Linux':'slackware','Android Hardening':'grapheneos',
 'Fedora Core':'fedora','Hiweed':'deepin','OS2005 [Nokia]':'maemo','Palm webOS [Palm]':'webos',
 'System [Apple]':'classicmac','PD-DOS':'freedos','VAX-11/VMS [DEC]':'vms',
 'Windows NT 3.x [Microsoft]':'windowsnt','Workbench [Commodore]':'amigaos','Arthur [Acorn]':'riscos',
 'CP/CSS [IBM]':'vm','LiteOS [Huawei]':'liteos','NuttX':'nuttx',
 'Machine Operating System (MOS) [Acorn]':'acornmos','SIBO OS [Psion]':'epoc','T-Kernel':'tkernel',
 'QDOS/86-DOS [SCP]':'86dos','MiNT/MultiTOS':'freemint',
 'OpenBeOS':'haiku','Mageia Linux':'mageia','PostmarketOS':'postmarketos',
 'Harmony OS [Huawei] (Android-based)':'harmonyos',
 'mer':'mer','DEC OSF/1 AXP':'tru64',
 # These similar spellings refer to different systems or releases.
 'RISC/OS [MIPS]':None,'IOS [Cisco]':None,'System7':None,'IRIS GL2 [SGI]':None,
 'QNX Neutrino [QNX Software]':None,'Mac OS X Server 10 [Apple]':None,
 'Windows Server 2000 [Microsoft]':None,'V7M [DEC]':None,'DOS Plus [Digital Research]':None,
 'IBSYS [IBM]':None,'GMOS [General Motors]':None
}
alias_manual={'Mac OS':'classicmac','T-Kernel':'tkernel','μT-Kernel':'utkernel','Windows NT 4':'windowsnt4',
              'PC-DOS':'pcdos','Symbian [Nokia]':'symbian','Symbian OS':'symbian','RISC OS 2':'riscos'}

def match(name):
    if name in manual:return manual[name]
    if name in alias_manual:return alias_manual[name]
    return lookup.get(norm(name))

def date(value):
    value=value.strip().strip("'")
    if not re.fullmatch(r'\d{4}(?:\.\d{1,2}){0,2}',value):return None
    bits=list(map(int,value.split('.')))
    if len(bits)>1 and not 1<=bits[1]<=12:return None
    if len(bits)>2 and not 1<=bits[2]<=31:return None
    return '-'.join([str(bits[0])]+[f'{v:02}' for v in bits[1:]])

def year(value):
    d=date(value)
    return int(d[:4]) if d else None

rows=[]; connectors=[]; ignored=[]; section=''; subsection=''; reader=csv.reader((ROOT/'research/eylenburg-source.csv').open())
for r in reader:
    if not r:continue
    if r[0]=='#':
        if r[1] in ['UNIX AND UNIX-LIKE','Win, VMS, DOS, RSX','Other']:section=r[1]
        if r[1] in ['UNIX systems','Unixoid but not genetic Unix','CP/M-like','Other (non-CP/M) DOS for IBM PC','Other DOS systems','RSX-11 or VMS-like','Other MS systems','AmigaOS-like','RISC OS like','Mainframes','L4 microkernel family','OSEK-OS','Other systems']:subsection=r[1]
    if r[0]=='C':connectors.append({'line':reader.line_num,'from':r[2],'to':r[4],'at':date(r[1]),'raw':r[:7]})
    if r[0]=='#N':ignored.append({'line':reader.line_num,'name':r[1],'reason':'commented-out upstream record'})
    if r[0]!='N':continue
    changes=[{'name':r[i].strip(),'at':date(r[i+1]),'rawDate':r[i+1]} for i in range(8,len(r)-1,3) if r[i].strip()]
    original=r[1];name=original.strip();start=date(r[4]);unnamed=not name
    if name=='PlayStation Vita system software [Sony]' and r[4]=='2011.17':start='2011-12-17'
    if unnamed:
        if not changes:ignored.append({'line':reader.line_num,'name':name,'reason':'empty unnamed record'});continue
        name=changes[0]['name'];start=changes[0]['at'] or start
    if not start:ignored.append({'line':reader.line_num,'name':name,'reason':'invalid start date'});continue
    existing_id=match(name)
    slug=re.sub(r'[^a-z0-9]+','-',unicodedata.normalize('NFKD',name).encode('ascii','ignore').decode().lower()).strip('-')[:52] or 'system'
    stable=hashlib.sha1((original+'|'+r[4]+'|'+r[3]).encode()).hexdigest()[:7]
    rows.append({'id':existing_id or f'cat-{slug}-{stable}','matched':existing_id,'name':name,'rawName':original,'parent':r[3],
                 'year':int(start[:4]),'startedAt':start,'rawStart':r[4],'rawStop':r[5],'endedAt':date(r[5]),'renames':changes,
                 'color':r[2].lower(),'line':reader.line_num,'section':section,'subsection':subsection,'originalUnnamed':unnamed})

by_raw={r['rawName']:r for r in rows if r['rawName'].strip()}
by_name={r['name']:r for r in rows}
for r in rows:
    if r['originalUnnamed']:by_raw[r['name']]=r
issues=[]; enrichment={}

def resolve_parent(raw, child_year):
    p=by_raw.get(raw) or by_name.get(raw)
    if not p:return None
    choices=[(p['year'],p['id'])]
    for c in p['renames']:
        found=match(c['name']);at=year(c['rawDate'])
        if found and at is not None and at<=child_year and existing[found]['year']<=child_year:
            choices.append((at,found))
    return sorted(choices,key=lambda a:a[0])[-1][1]

groups={
 'unix':('UNIX 与类 UNIX 系统','UNIX and Unix-like systems'), 'bsd':('BSD 家族','the BSD family'),
 'linux':('GNU/Linux 生态','the GNU/Linux ecosystem'),'apple':('Apple 生态','the Apple ecosystem'),
 'windows':('DOS / Windows 生态','the DOS / Windows ecosystem'),'mobile':('移动系统','mobile systems'),
 'early':('大型机与早期计算','mainframe and early computing'),'embedded':('嵌入式与微内核系统','embedded and microkernel systems'),
 'independent':('独立与实验系统','independent and experimental systems'),'china':('中国操作系统','Chinese operating systems')}

def family(r,seen=None):
    if r['matched']:return existing[r['matched']]['family']
    seen=set() if seen is None else set(seen)
    if r['id'] in seen:return 'independent'
    seen.add(r['id'])
    if r['subsection']=='Mainframes' or r['color'] in ['#8b4513','#c09e86','#008000','#9dd19d']:return 'early'
    if r['subsection'] in ['L4 microkernel family','OSEK-OS'] or r['color'] in ['#ffd700','#ffe975','#ff00ff','#ffb6ff']:return 'embedded'
    if r['color'] in ['#008b8b','#85d3d3']:return 'windows'
    if r['color'] in ['#8b008b','#ae80ae']:return 'apple'
    if re.search(r'\bRTOS\b|RT-?\d|OSEK|AUTOSAR|\bITRON\b|\bRTK\b|\buC/OS\b',r['name'],re.I):return 'embedded'
    p=by_raw.get(r['parent'])
    if p:
        f=family(p,seen)
        if f in ['linux','bsd','mobile','apple','windows','embedded']:return f
    if r['color'] in ['#ff8585','#8b0000']:return 'unix'
    return 'independent'

catalog=[]; links_pending=[]; node_by_id={**existing}; renamed_matches=[]
for r in rows:
    rawmeta={'project':'Eylenburg OS Family Tree','commit':COMMIT,'line':r['line'],'name':r['rawName'],'parent':r['parent'],
             'start':r['rawStart'],'stop':r['rawStop'],'color':r['color'],'group':r['subsection'],'dateBasis':'upstream-reported; some dates are estimates'}
    aliases=list(dict.fromkeys([c['name'] for c in r['renames'] if c['name']!=r['name']]))
    renames=[{'name':c['name'],'at':c['at']} for c in r['renames']]
    active=not r['rawStop'].strip() or year(r['rawStop'])==2100
    if r['matched']:
        e=enrichment.setdefault(r['matched'],{'aliases':[],'upstreamNameHistory':[],'upstreamRecords':[]})
        e['upstreamRecords'].append(rawmeta)
        e['aliases']=list(dict.fromkeys(e['aliases']+[r['name']]+aliases))
        e['upstreamNameHistory']+=renames;e['upstreamActive']=active
        # Keep source-reported end dates separate until individually verified.
        if r['endedAt'] and not active:e['upstreamEndedAt']=r['endedAt'];e['upstreamEndYear']=int(r['endedAt'][:4])
        for change in r['renames']:
            m=match(change['name'])
            if m:renamed_matches.append({'name':change['name'],'at':change['at'],'id':m,'sourceRow':r['id']})
        continue
    f=family(r);kind='操作系统';kind_en='Operating system'
    if re.search(r'\bkernel\b',r['name'],re.I):kind='内核';kind_en='Kernel'
    if re.search(r'hypervisor',r['name'],re.I):kind='虚拟机监控器';kind_en='Hypervisor'
    s={'id':r['id'],'name':r['name'],'year':r['year'],'family':f,'kind':kind,'origin':'','developer':'','license':'',
       'summary':'','description':'','features':[],'website':'','websiteLabel':'',
       'sources':[{'title':f'Eylenburg 操作系统谱系 · 第 {r["line"]} 行','url':f'{SOURCE}#L{r["line"]}'}],
       'parents':[],'logoSlug':'','startedAt':r['startedAt'],'aliases':aliases,'upstreamNameHistory':renames,'upstreamActive':active,'provenance':rawmeta,
       'en':{'name':r['name'],'kind':kind_en,'origin':'','developer':'','license':'','summary':'','description':'','features':[],'websiteLabel':'',
             'sources':[{'title':f'Eylenburg Operating Systems Family Tree · line {r["line"]}','url':f'{SOURCE}#L{r["line"]}'}],'parents':[]}}
    if r['endedAt'] and not active and int(r['endedAt'][:4])>=r['year']:
        s['upstreamEndedAt']=r['endedAt'];s['upstreamEndYear']=int(r['endedAt'][:4])
    elif r['endedAt'] and not active:issues.append({'node':r['name'],'issue':'end precedes displayed start; end not imported'})
    if r['originalUnnamed']:s['provenance']['originalUnnamed']=True
    catalog.append(s);node_by_id[s['id']]=s;links_pending.append((s,r))

for s,r in links_pending:
    parent=resolve_parent(r['parent'],r['year']) if r['parent'].strip() else None
    if parent and parent in node_by_id and parent!=s['id']:
        p=node_by_id[parent]
        if p['year']<=s['year']:
            relation='kernel' if parent=='linux' and r['name']!='Linux-libre' else 'lineage'
            s['parents']=[{'id':parent,'type':relation,'note':'Eylenburg CSV 的主亲本记录；该项目将主亲本定义为代码派生关系'}]
            s['en']['parents']=[{'id':parent,'type':relation,'note':'Primary parent recorded by Eylenburg; the upstream project defines this field as a code-derived relationship'}]
        else:issues.append({'node':r['name'],'parent':parent,'issue':'parent starts after child in retained dates; edge omitted'})
    elif r['parent'].strip():issues.append({'node':r['name'],'parent':r['parent'],'issue':'unresolved or self parent; edge omitted'})
    label_zh,label_en=groups[s['family']]
    s['summary']=f'{r["year"]} 年 · {label_zh}'
    s['en']['summary']=f'{r["year"]} · {label_en[0].upper()+label_en[1:]}'
    zh=f'Eylenburg 时间轴将 {r["name"]} 的起点记在 {r["year"]} 年。'
    en=f'The Eylenburg timeline records {r["name"]} from {r["year"]}. '
    if s['parents']:
        pn=node_by_id[s['parents'][0]['id']]['name'];zh+=f'其主亲本记录为 {pn}。';en+=f'Its recorded primary parent is {pn}. '
    if s.get('upstreamEndYear'):
        zh+=f'资料中的时间线延伸至 {s["upstreamEndYear"]} 年。';en+=f'The recorded timeline ends in {s["upstreamEndYear"]}. '
    if s['aliases']:
        names='、'.join(s['aliases'][:3]);names_en=', '.join(s['aliases'][:3]);zh+=f'同一条时间线还标注了 {names}。';en+=f'Labels on the same source timeline also include {names_en}. '
    s['description']=zh;s['en']['description']=en.strip()

# Never allow an imported cycle to corrupt existing hand-curated roots.
all_nodes={**existing,**{s['id']:s for s in catalog}}
def reaches(start,target,seen=None):
    seen=set() if seen is None else seen
    if start==target:return True
    if start in seen:return False
    seen.add(start)
    return any(reaches(p['id'],target,seen) for p in all_nodes.get(start,{}).get('parents',[]))
for s in catalog:
    kept=[];kept_en=[]
    for p,pe in zip(s['parents'],s['en']['parents']):
        if reaches(p['id'],s['id']):issues.append({'node':s['name'],'parent':p['id'],'issue':'cycle edge omitted'})
        else:kept.append(p);kept_en.append(pe)
    s['parents']=kept;s['en']['parents']=kept_en

payload={'systems':catalog,'events':[],'enrichment':enrichment,
 'sources':[{'title':'Eylenburg · Operating Systems: Timeline and Family Tree','url':'https://eylenburg.github.io/os_familytree.htm','license':'CC-BY-SA-4.0','author':'Eylenburg and contributors'},
            {'title':'CSV · pinned source snapshot','url':SOURCE,'commit':COMMIT,'blob':'eaa44d6bdd6ac245777a0cb8046a7b42f90732b5'},
            {'title':'Upstream data format and date caveats','url':f'{REPO}/blob/{COMMIT}/os-family-tree/README.md'},
            {'title':'CC BY-SA 4.0 license','url':LICENSE}],
 'metadata':{'title':'扩展操作系统目录','titleEn':'Extended operating systems catalog','snapshotDate':'2026-12-11','sourceCommit':COMMIT,'sourceCsvBlob':'eaa44d6bdd6ac245777a0cb8046a7b42f90732b5',
  'license':'CC-BY-SA-4.0','licenseUrl':LICENSE,'attribution':'Adapted from Eylenburg and contributors, Operating Systems: Timeline and Family Tree. Modified for OS-Folio.',
  'sourceNodeRows':len(rows),'importedSystems':len(catalog),'matchedExistingRows':sum(bool(r['matched']) for r in rows),'matchedExistingIds':len(enrichment),
  'scope':'现有人工资料保留；扩展目录导入可用的上游 N 行，以名称和已核对的别名去重。','scopeEn':'The existing curated records are retained; usable upstream N rows are imported with reviewed name and alias matching.',
  'dateNote':'上游部分日期根据网站出现或关闭估计；2100 为绘图占位，不作为结束年。upstreamActive 仅表示来源快照未给出有效结束日期。',
  'dateNoteEn':'Some upstream dates are estimates based on website availability. 2100 is a drawing workaround, not an end year. upstreamActive only describes the source snapshot.',
  'relationshipNote':'主亲本依据上游对代码派生的定义；C 行混合了技术整合、影响与产品继任，因此仅存档，不自动连成代码继承边。',
  'relationshipNoteEn':'Primary parents follow the upstream code-derivation definition. C rows mix integrations, influence and product succession, so they are archived rather than automatically treated as code inheritance.',
  'unresolvedRelations':issues,'excludedRows':ignored,'archivedConnectors':connectors,'matchedRenameRecords':renamed_matches}}
(ROOT/'dist/catalog.json').write_text(json.dumps(payload,ensure_ascii=False,indent=2)+'\n')
(ROOT/'research/import-map.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'imported':len(catalog),'matchedRows':payload['metadata']['matchedExistingRows'],'matchedIds':len(enrichment),'families':dict(collections.Counter(s['family'] for s in catalog)),'yearRange':[min(s['year'] for s in catalog),max(s['year'] for s in catalog)],'issues':issues},ensure_ascii=False,indent=2))
