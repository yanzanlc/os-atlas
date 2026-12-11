import collections, datetime, json, re
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
base=json.loads((ROOT/'dist/data.json').read_text());cat=json.loads((ROOT/'dist/catalog.json').read_text())
systems=base['systems']+cat['systems'];index={s['id']:s for s in systems};errors=[]
assert len(systems)==len(index),'duplicate IDs'
families={'early','unix','bsd','linux','apple','windows','mobile','embedded','independent','china'}
fields={'name','kind','origin','developer','license','summary','description','features','websiteLabel','sources','parents'}
for s in cat['systems']:
    if s['family'] not in families:errors.append(('family',s['id']))
    if not isinstance(s['year'],int) or not 1900<=s['year']<=2026:errors.append(('year',s['id']))
    if fields-set(s['en']):errors.append(('english-fields',s['id'],sorted(fields-set(s['en']))))
    if re.search('[\u3400-\u9fff]',json.dumps(s['en'],ensure_ascii=False)):errors.append(('english-cjk',s['id']))
    if not s['website'] and (s['websiteLabel'] or s['en']['websiteLabel']):errors.append(('empty-website',s['id']))
    for field in ['startedAt','endedAt','upstreamEndedAt']:
        if not s.get(field):continue
        bits=list(map(int,s[field].split('-')))
        try:datetime.date(*(bits+[1]*(3-len(bits))))
        except (ValueError,TypeError):errors.append(('calendar',s['id'],field,s[field]))
    if s.get('startedAt') and int(s['startedAt'][:4])!=s['year']:errors.append(('start-year',s['id']))
    if s.get('endYear',9999)<s['year']:errors.append(('end-year',s['id']))
    for p in s['parents']:
        if p['id'] not in index:errors.append(('parent',s['id'],p['id']))
        elif p['id']==s['id']:errors.append(('self-parent',s['id']))
        elif index[p['id']]['year']>s['year']:errors.append(('parent-chronology',s['id'],p['id']))
    if s.get('endYear') and not s.get('editorialReview'):errors.append(('unreviewed-end',s['id']))
state={}
def visit(id,stack):
    if state.get(id)==1:errors.append(('cycle',stack+[id]));return
    if state.get(id)==2:return
    state[id]=1
    for p in index[id].get('parents',[]):
        if p['id'] in index:visit(p['id'],stack+[id])
    state[id]=2
for id in index:visit(id,[])
events=base['events']+cat['events'];assert len({e['id'] for e in events})==len(events)
for e in cat['events']:
    if re.search('[\u3400-\u9fff]',json.dumps(e['en'],ensure_ascii=False)):errors.append(('event-english-cjk',e['id']))
    for id in e['related']:
        if id not in index:errors.append(('event-ref',e['id'],id))
for id,e in cat['enrichment'].items():
    if id not in {s['id'] for s in base['systems']}:errors.append(('enrichment-id',id))
    if 'year' in e or 'parents' in e:errors.append(('curated-overwrite',id))
assert not errors,json.dumps(errors,ensure_ascii=False,indent=2)
report={'newSystems':len(cat['systems']),'newEvents':len(cat['events']),'enrichment':len(cat['enrichment']),
        'combinedSystems':len(systems),'combinedEvents':len(events),'yearRange':[min(s['year'] for s in systems),max(s['year'] for s in systems)],
        'families':dict(collections.Counter(s['family'] for s in cat['systems'])),'verifiedNewEndpoints':sum('endYear' in s for s in cat['systems']),
        'verifiedEnrichmentEndpoints':sum('endYear' in s for s in cat['enrichment'].values()),'checks':'passed'}
(ROOT/'research/validation.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(report,ensure_ascii=False,indent=2))
