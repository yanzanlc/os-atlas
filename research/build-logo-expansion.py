import copy
import json
import pathlib
import re

ROOT=pathlib.Path(__file__).resolve().parents[1]
data=json.loads((ROOT/'dist/data.json').read_text())
catalog=json.loads((ROOT/'dist/catalog.json').read_text())
systems={s['id']:s for s in data['systems']+catalog['systems']}
assets=json.loads((ROOT/'research/logo-assets.json').read_text())
out={}

def use(asset, ids, extra=''):
    if asset not in assets:return
    for id in ids.split():
        assert id in systems,id
        if id in data['logos']:continue
        out[id]=copy.deepcopy(assets[asset])
        if extra:out[id]['credit']+=' '+extra

def reuse(asset, ids, note):
    for id in ids.split():
        assert id in systems,id
        if id in data['logos']:continue
        out[id]=copy.deepcopy(data['logos'][asset])
        out[id]['credit']+=' '+note

reuse('windows','windowsvista windows8 cat-windows-10-mobile-microsoft-b91f876 cat-windows-server-2000-microsoft-dba7dca','Windows series identifier: the current Windows brand is shared, not a historical version-specific logo.')
reuse('apple','rhapsody cat-audioos-apple-89e42b4 cat-bridgeos-apple-4dad9fc cat-mac-os-x-server-10-apple-60f68eb cat-apple-dos-apple-f2ebeda cat-apple-sos-apple-d2cb8f6 cat-gs-os-apple-6f2b732 cat-prodos-apple-5643139 cat-a-rose-apple-3dd8128 cat-apple-ii-pascal-apple-f16a1c4 cat-copland-apple-c33de77 cat-embeddedos-apple-7ba7a7d cat-lisa-os-apple-4330c62 cat-newton-os-apple-4aff4f8 cat-sepos-secure-enclave-processor-apple-a7b7a1a','Apple-developed system: the Apple company brand is used for identification, not a historical release-specific logo.')
reuse('suse','cat-suse-linux-enterprise-suse-10ec6e2','SUSE Linux Enterprise shares the SUSE product-family brand.')
reuse('gnu','cat-gnu-hurd-ppc-b27e2d0','GNU Hurd PPC uses the GNU project brand; this is not a distinct PPC edition logo.')
reuse('harmonyos','cat-harmonyos-next-huawei-64280a1','HarmonyOS NEXT shares the HarmonyOS commercial product-family brand.')

for key,ids in {
    'endeavour':'endeavour','lineageos':'lineageos','redox':'redox','pfsense':'pfsense','opnsense':'opnsense','freenas':'freenas','truenas':'truenascore','zorin':'zorin',
    'hp':'hpux','kaios':'cat-kaios-kaios-technologies-51a745f','openwrt':'cat-openwrt-b43cd25','wearos':'cat-wearos-google-30855cc','qubes':'cat-qubes-os-f6a9299',
    'rtthread':'rtthread rtthreadnano','openkylin':'openkylin','ubuntukylin':'ubuntukylin','nuttx':'nuttx','riot':'riot','guix':'guix','illumos':'illumos','dragonfly':'dragonfly',
    'plan9':'plan9','next':'nextstep openstep','beos':'beos','msdos':'msdos','qnx':'qnx cat-qnx-neutrino-qnx-software-a918b7a',
    'multics':'multics','aix':'aix','sgi':'irix','serenity':'serenity','tizen':'tizen','openindiana':'openindiana','amigaos':'amigaos amigaos4',
    'helenos':'helenos','fuchsia':'fuchsia','puppy':'puppy','ubuntustudio':'ubuntustudio','antix':'antix','sel4':'sel4','blackarch':'blackarch','ghostbsd':'ghostbsd','toppers':'toppers','scientificlinux':'scientificlinux',
    'templeos':'templeos','vxworks':'vxworks cat-vxworks-ae-wind-river-systems-40c9bc1','rtems':'rtems','threadx':'threadx','minix':'minix','kolibrios':'kolibrios','morphos':'morphos','webos':'webos','aros':'aros','riscos':'riscos','uos':'uos','liteos':'liteos','funtoo':'funtoo','ecos':'ecos','m0n0wall':'m0n0wall','knoppix':'knoppix','maemo':'maemo','cyanogenmod':'cyanogenmod','menuetos':'menuetos','arcaos':'arcaos',
}.items():use(key,ids)

use('ibm','os360 mvs zos vm pcdos os2 os2warp dos360 osvs2 mvsxa mvsesa os390')
use('digital','vms openvms tru64 ultrix','Historical DEC developer brand; current ownership/maintenance of OpenVMS has changed, as described in the system entry.')
use('sun','sunos solaris opensolaris cat-trusted-solaris-sun-2fb7467','Sun developer/product-family brand, not a current Oracle or release-specific logo.')
use('bsd-daemon','bsd 386bsd bsd2 bsd3 bsd4 bsd42 bsd43 bsdnet2 bsd44 bsd44lite')
use('digitalresearch','cpm cpm86 mpm concurrentcpm concurrentdos drdos')
use('atari','ataritos cat-atari-unix-atari-f0f871c cat-dip-dos-atari-a480a91 cat-atari-dos-atari-1dafe88')
use('genode','cat-genode-922aa32')
use('toaruos','cat-toaruos-1556dbb')
for s in catalog['systems']:
    name=s['name']
    if re.search(r'\[IBM\]|\[ IBM\]',name) and not re.search(r'^(SAGE|SABRE|SABER|System/88)',name):use('ibm',s['id'])
    if '[DEC]' in name or s['id'] in ['cat-dec-osf-1-axp-51c1367','cat-desktop-vms-2b212b5']:use('digital',s['id'])
    if '[Digital Research]' in name:use('digitalresearch',s['id'])

# Only records with actual assets are emitted. No automatic parent/fork inheritance.
for id,v in out.items():
    assert (ROOT/'dist'/v['file']).is_file(),(id,v['file'])
(ROOT/'dist/logo-expansion.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
original={s['id'] for s in data['systems']}
print('NEW MAPPINGS',len(out),'ORIGINAL',len(original&out.keys()),'CATALOG',len(out.keys()-original),'FILES',len({v['file'] for v in out.values()}))
