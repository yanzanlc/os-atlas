import concurrent.futures
import importlib.util
import json
import pathlib

HERE=pathlib.Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('fetcher',HERE/'fetch-logo-expansion.py')
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
c=json.loads((HERE/'logo-candidates.json').read_text())

selection={
 'openindiana':c['openindiana']['icons'][0],
 'amigaos':c['amigaos']['icons'][0],
 'helenos':c['helenos']['icons'][0],
 'fuchsia':c['fuchsia']['icons'][1],
 'puppy':c['puppy']['icons'][0],
 'ubuntustudio':c['ubuntustudio']['icons'][1],
 'antix':c['antix']['logos'][0],
 'sel4':c['sel4']['logos'][1],
 'blackarch':c['blackarch']['logos'][0],
 'ghostbsd':c['ghostbsd']['icons'][0],
 'toppers':c['toppers']['logos'][0],
 'scientificlinux':c['scientificlinux']['logos'][1],
 'templeos':c['templeos']['logos'][0],
 'vxworks':c['vxworks']['icons'][0],
 'rtems':'https://www.rtems.org/rtems.webp',
 'threadx':'https://threadx.io/images/threadx.png',
 'kolibrios':'https://kolibrios.org/static/img/logo.png',
 'morphos':'https://www.morphos-team.net/images/navigation_logo.png',
 'webos':'https://www.webosose.org/favicons/android-192x192.png',
 'ecos':'https://ecos.sourceware.org/ecos/ecos.gif',
}

def one(k):
    url=selection[k]
    source=c[k]['source']
    title={'vxworks':'Wind River (VxWorks developer)','amigaos':'AmigaOS','fuchsia':'Fuchsia','sel4':'seL4','puppy':'Puppy Linux','webos':'webOS Open Source Edition','ecos':'eCos'}.get(k,k)
    credit=title+' project/site brand artwork, downloaded unchanged from the official website. Copyright and trademark rights remain with the respective owners; used for factual identification.'
    if k=='vxworks':credit+=' This is the Wind River developer brand, not a VxWorks release-specific logo.'
    if k=='amigaos':credit+=' The current AmigaOS product-family icon is shared by AmigaOS and AmigaOS 4.'
    if k=='webos':credit+=' The current webOS Open Source Edition project icon identifies the webOS family, not the original Palm release.'
    if k=='puppy':credit+=' The official page states CC0 for its content.'
    if k=='sel4':credit+=' seL4 trademark owner: LF Projects, LLC; see https://sel4.systems/Legal/ .'
    if k=='threadx':credit+=' Current Eclipse ThreadX brand; Eclipse Foundation trademark rights apply.'
    try:return m.asset(k,url,source,credit,True)
    except Exception as e:print('FAIL',k,str(e),flush=True)

with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:list(pool.map(one,selection))
m.REGISTRY.write_text(json.dumps(m.records,ensure_ascii=False,indent=2)+'\n')
print('TOTAL ASSETS',len(m.records))
