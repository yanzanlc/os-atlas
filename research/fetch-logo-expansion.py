import concurrent.futures
import hashlib
import html
import json
import pathlib
import re
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'dist/logos'
RESEARCH = ROOT / 'research'
REGISTRY = RESEARCH / 'logo-assets.json'
records = json.loads(REGISTRY.read_text()) if REGISTRY.exists() else {}

def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'OSAtlasLocalPreview/1.0 (educational historical reference)'})
    return urllib.request.urlopen(req, timeout=25).read()

def asset(key, url, source, credit, plate=False, color=None, ext=None, license=None):
    if key in records:
        return records[key]
    raw = get(url)
    extension = ext or ('.svg' if b'<svg' in raw[:10000] else pathlib.Path(urllib.parse.urlsplit(url).path).suffix)
    assert extension.lower() in ['.svg', '.png', '.gif', '.jpg', '.jpeg', '.ico', '.webp'], (key,extension)
    if extension == '.svg':
        assert b'<svg' in raw[:10000]
        assert not re.search(rb'<script\b|<foreignObject\b',raw,re.I), key
        if color:
            raw = re.sub(rb'<svg\b', ('<svg fill="#'+color+'"').encode(), raw, count=1)
    else:
        assert not raw.lstrip().lower().startswith(b'<!doctype html'), key
    filename = 'exp-' + key + '-' + hashlib.sha256(raw).hexdigest()[:8] + extension
    (ASSETS/filename).write_bytes(raw)
    result = {'file':'logos/'+filename,'source':source,'assetSource':url,'credit':credit,'fullColor':True}
    if plate: result['needsLightPlate']=True
    if color: result['color']=color
    if license: result['license']=license
    records[key]=result
    print('OK',key, len(raw), flush=True)
    return result

def commons(key, filename, credit, plate=True):
    page = 'https://commons.wikimedia.org/wiki/File:' + urllib.parse.quote(filename.replace(' ','_'),safe=':_')
    filename=filename.replace(' ','_')
    checksum=hashlib.md5(filename.encode()).hexdigest()
    url='https://upload.wikimedia.org/wikipedia/commons/'+checksum[0]+'/'+checksum[:2]+'/'+urllib.parse.quote(filename,safe='()_')
    return asset(key,url,page,credit,plate)

def simple(key, title, slug):
    metadata = json.loads((RESEARCH/'simple-icons-metadata.json').read_text())
    m = next(x for x in metadata if x['title']==title)
    color = m['hex']
    rgb=[int(color[i:i+2],16)/255 for i in (0,2,4)]
    lum=sum(w*(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4) for w,v in zip((.2126,.7152,.0722),rgb))
    return asset(key, 'https://cdn.jsdelivr.net/npm/simple-icons@latest/icons/'+slug+'.svg',m['source'],
                 title+' brand mark; Simple Icons vector, CC0 package. Brand and trademark rights remain with their owners. Official brand color applied from Simple Icons metadata.',
                 lum<.15,color,license=m.get('license',{'type':'CC0-1.0','url':'https://github.com/simple-icons/simple-icons/blob/develop/LICENSE.md'}))

SIMPLE = [('endeavour','EndeavourOS','endeavouros'),('lineageos','LineageOS','lineageos'),('redox','Redox','redox'),('pfsense','pfSense','pfsense'),('opnsense','OPNSense','opnsense'),('freenas','FreeNAS','freenas'),('truenas','TrueNAS','truenas'),('zorin','Zorin','zorin'),('hp','HP','hp'),('kaios','KaiOS','kaios'),('openwrt','OpenWrt','openwrt'),('wearos','Wear OS','wearos'),('qubes','Qubes OS','qubesos')]
OFFICIAL = [
    ('rtthread','https://raw.githubusercontent.com/RT-Thread/rt-thread/master/documentation/figures/logo.png','https://github.com/RT-Thread/rt-thread','RT-Thread project logo from the official repository. Copyright and trademark remain with RT-Thread; used to identify RT-Thread and its Nano edition.',True),
    ('openkylin','https://www.openkylin.top/public/images/openkylin/openkylin_logo1_03.svg','https://www.openkylin.top/about/brand-cn.html','openKylin® official brand artwork. openKylin® is a registered trademark in which the OpenAtom Foundation holds rights. Unmodified artwork for factual project identification; see the official brand guidelines.',True),
    ('ubuntukylin','https://www.ubuntukylin.com/public/images/cckylin/kylin_logo1_1.svg','https://ubuntukylin.com/about/brand-en.html','Ubuntu Kylin official brand artwork. UKylin community trademark; official terms allow personal, educational and non-commercial identification.',True),
    ('nuttx','https://nuttx.apache.org/assets/themes/apache/img/logo.png','https://nuttx.apache.org/','Apache NuttX project logo from the official website. Apache NuttX and the project logo are trademarks of the Apache Software Foundation.',True),
    ('riot','https://www.riot-os.org/assets/img/riot-logo.svg','https://www.riot-os.org/branding.html','RIOT project logo from its official branding page. Used unmodified for project identification; RIOT trademark rules apply.',False),
    ('guix','https://guix.gnu.org/themes/initial/img/icon.svg','https://guix.gnu.org/en/graphics/','GNU Guix project icon from the official website. GNU Guix artwork; see the upstream artwork repository for licensing.',False),
    ('illumos','https://illumos.org/n/images/logo2.svg','https://illumos.org/','illumos project logo from the official website, used unmodified for project identification. Trademark rights remain with their owner.',True),
    ('dragonfly','https://www.dragonflybsd.org/images/small_logo.png','https://www.dragonflybsd.org/','DragonFly BSD official project logo; original artwork from the project website. Copyright and trademark rights remain with their owners.',True),
    ('plan9','https://9p.io/plan9/img/plan9bunnysmwhite.jpg','https://9p.io/plan9/glenda.html','Glenda, the Plan 9 bunny, drawn by Renée French. Original image from the Plan 9 project site, which permits reuse. The original white background is preserved.',True),
    ('multics','https://www.multicians.org/mulimg/multics-redblack50x50.gif','https://www.multicians.org/','Multics emblem from the Multicians historical project website; original 50-pixel website asset preserved. Used solely to identify Multics; rights remain with their owners.',True),
]
COMMONS = [
    ('next','NeXT logo.svg','NeXT company logo, designed by Paul Rand; SVG based on original NeXT EPS artwork. Wikimedia Commons marks it PD-textlogo; trademark rights remain. Shared only by NeXTSTEP and OPENSTEP.',True),
    ('beos','BeOS logo.svg','BeOS logo, Access Systems Americas; vector by VulcanSphere. Wikimedia Commons marks it PD-textlogo; trademark rights remain.',True),
    ('ibm','IBM logo.svg','IBM company brand, designed by Paul Rand. Wikimedia Commons marks it PD-textlogo; trademark rights remain. Used as the developer brand for IBM operating-system series, not as a claim about the logo used by each historical release.',True),
    ('digital','Digital Equipment Corporation 1987 logo.svg','Digital Equipment Corporation 1987 company brand. Wikimedia Commons marks it PD-textlogo; trademark rights remain. Used as the developer brand for DEC operating systems, not a version-specific system logo.',True),
    ('sun','Sun-Logo.svg','Sun Microsystems company logo, extracted from original Sun/Oracle documentation. Wikimedia Commons marks it PD-textlogo; trademark rights remain. Used as the developer brand for the SunOS/Solaris series.',True),
    ('msdos','MS-DOS logo 2.svg','MS-DOS historical product logo; Wikimedia Commons reproduction of the official mark. Trademark rights remain with Microsoft.',True),
    ('qnx','QNX 201x logo.svg','QNX product/company logo from the 2010s; Wikimedia Commons reproduction. Trademark rights remain with QNX. Shared by QNX and QNX Neutrino, not a claim about every historical version.',True),
    ('aix','AIX logo old.svg','IBM AIX product logo used in the 1990s, extracted from archival documentation; Wikimedia Commons PD-textlogo. Historical logo, not current IBM brand artwork.',True),
    ('sgi','Silicon Graphics (sgi) tricolour logo.svg','Silicon Graphics historical brand, from original SGI documentation, vectorized by VulcanSphere. Wikimedia Commons PD-textlogo; used as the IRIX developer brand.',True),
]

jobs=[(simple,x) for x in SIMPLE]+[(asset,x) for x in OFFICIAL]+[(commons,x) for x in COMMONS]
def run(job):
    f,args=job
    try:return f(*args)
    except Exception as e:print('FAIL',args[0],str(e),flush=True)
if __name__ == '__main__':
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:list(pool.map(run,jobs))
    REGISTRY.write_text(json.dumps(records,ensure_ascii=False,indent=2)+'\n')
    print('TOTAL ASSETS',len(records))
