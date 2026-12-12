"""Apply small, source-checked additions after build-catalog.py. No curated data edits."""
import json, collections, re, unicodedata
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
path=ROOT/'dist/catalog.json'
c=json.loads(path.read_text()); by={s['id']:s for s in c['systems']}
corrections=[]

def src(title,url): return {'title':title,'url':url}
ITS='https://github.com/PDP-10/its'
GENERA='https://www.symbolics.biz/genera.html'
LISP='https://www.symbolics.biz/history.html'
LISPMAN='https://www.softwarepreservation.org/projects/LISP/MIT/Weinreb_Moon-Lisp_Machine_Manual_Jan_1979.pdf'
MCP='https://www.unisys.com/product-info-sheet/ecs/clearpath-master-control-program-mcp/'
EXEC='https://www.unisys.com/siteassets/collateral/software-release-announcement/ss-78505252022-cpos220019-softwareprodcatalog.pdf'
DEC='https://archive.computerhistory.org/resources/text/DEC/dec.digital_%28DEC%29_timeline_1957-1997.102630354/timelinetext.htm'
DECHIST='https://www.computerhistory.org/pdp-1/_media/pdf/dec.digital_at_work.1992.102630350.pdf'
DECMAN='https://www.bitsavers.org/pdf/dec/pdp11/handbooks/PDP-11_Software_Handbook_1978.pdf'
L4='https://os.inf.tu-dresden.de/L4/'
L4HIST='https://sel4.systems/About/history.html'
L4PAPER='https://www.cs.virginia.edu/~evans/cs4414/static/classes/class22/20years.pdf'
INFERNO='https://www.vitanuova.com/inferno/'
SING='https://www.microsoft.com/en-us/research/project/singularity/'
SINGANN='https://news.microsoft.com/speeches/rick-rashid-techfest-2008-keynote/'
VITA='https://sonyinteractive.com/en/press-releases/2011/playstationvita-available-in-japan-on-december-17-2011/'

def enrich(id, *, summary, description, en_summary, en_description, kind='操作系统', en_kind='Operating system',
           family=None, origin='',en_origin='',developer='',en_developer='',license='',en_license='',
           features=(),en_features=(),website='',websiteLabel='',en_websiteLabel='',sources=(),en_sources=()):
    s=by[id]
    s.update(summary=summary,description=description,kind=kind,origin=origin,developer=developer,license=license,
             features=list(features),website=website,websiteLabel=websiteLabel)
    if family:s['family']=family
    s['sources']=[*sources,*s['sources']]
    s['en'].update(summary=en_summary,description=en_description,kind=en_kind,origin=en_origin,
                   developer=en_developer or developer,license=en_license or license,features=list(en_features),
                   websiteLabel=en_websiteLabel,sources=[*en_sources,*s['en']['sources']])
    s['editorialReview']={'date':'2026-12-11','basis':'Primary project, vendor, or preserved historical documentation'}

def correct_date(id,value,reason,url):
    s=by[id];oldyear=s['year'];corrections.append({'id':id,'field':'startedAt','upstream':s['startedAt'],'value':value,'reason':reason,'source':url})
    s['year']=int(value[:4]);s['startedAt']=value;s['dateBasis']=reason
    s['summary']=s['summary'].replace(f'{oldyear} 年 ·',f'{s["year"]} 年 ·')
    s['en']['summary']=s['en']['summary'].replace(f'{oldyear} ·',f'{s["year"]} ·')
    s['description']=s['description'].replace(f'的起点记在 {oldyear} 年',f'的起点记在 {s["year"]} 年')
    s['en']['description']=s['en']['description'].replace(f' from {oldyear}.',f' from {s["year"]}.')

def new_node(id,name,year,family):
    s={'id':id,'name':name,'year':year,'family':family,'kind':'操作系统','origin':'','developer':'','license':'',
       'summary':'','description':'','features':[],'website':'','websiteLabel':'','sources':[],'parents':[],'logoSlug':'',
       'en':{'name':name,'kind':'Operating system','origin':'','developer':'','license':'','summary':'','description':'',
             'features':[],'websiteLabel':'','sources':[],'parents':[]}}
    c['systems'].append(s);by[id]=s;return s

def relation(id,parent,type,zh,en):
    by[id]['parents']=[{'id':parent,'type':type,'note':zh}]
    by[id]['en']['parents']=[{'id':parent,'type':type,'note':en}]

enrich('cat-its-c8ee15c',family='early',origin='美国',en_origin='United States',developer='MIT AI Lab',
 summary='MIT 黑客文化中的分时实验',en_summary='Timesharing at the heart of MIT hacker culture',
 description='ITS 是 MIT 人工智能实验室在 PDP 系列计算机上发展的分时系统。它为 Emacs、Maclisp、Scheme 和早期 Zork 等软件提供了实验环境，支持网络文件访问与用户态设备处理。MIT 的站点于 1990 年关闭后，保存社区继续修复源代码并在模拟器中运行这一环境。',
 en_description='ITS was MIT AI Lab’s timesharing environment for PDP computers. It hosted early Emacs, Maclisp, Scheme and Zork, with networked files and user-space device handling. MIT’s site closed in 1990; preservation volunteers continue rebuilding its sources and running it in emulators.',
 features=['交互式分时','Lisp 与编辑器文化','源代码保存'],en_features=['Interactive timesharing','Lisp and editor culture','Source preservation'],
 website=ITS,websiteLabel='ITS 保存项目',en_websiteLabel='ITS preservation project',sources=[src('ITS 保存项目说明',ITS)],en_sources=[src('ITS preservation project README',ITS)])
by['cat-its-c8ee15c']['endYear']=1990;by['cat-its-c8ee15c']['endedAt']='1990';by['cat-its-c8ee15c']['endMeaning']='MIT 站点关闭；不表示保存活动终止'
by['cat-its-c8ee15c']['en']['endMeaning']='MIT site shutdown, not the end of preservation activity'

new_node('cat-mit-lisp-machine','MIT Lisp Machine OS',1978,'independent')
enrich('cat-mit-lisp-machine',origin='美国',en_origin='United States',developer='MIT Lisp Machine Group',
 summary='把语言、编辑器与系统合成一个工作环境',en_summary='A single environment for the language, editor and system',
 description='MIT Lisp Machine 把 Lisp 运行时、窗口、编辑器和系统工具放在专用工作站中。1978 年的 CADR 平台与同期手册记录了这个可交互修改的环境。它后来成为 Symbolics、LMI 等商业 Lisp Machine 软件的基础，展示了不同于文件与进程中心设计的个人计算路线。',
 en_description='MIT’s Lisp Machine combined a Lisp runtime, windows, editor and system tools on a dedicated workstation. The 1978 CADR platform and contemporary manuals capture an interactively modifiable environment. Its software became the foundation for commercial Lisp-machine systems, including Symbolics and LMI.',
 features=['Lisp 运行环境','集成编辑与调试','专用工作站'],en_features=['Lisp environment','Integrated editing and debugging','Dedicated workstation'],
 website=LISPMAN,websiteLabel='MIT 历史手册',en_websiteLabel='MIT historical manual',
 sources=[src('MIT Lisp Machine 手册，1979 年版',LISPMAN),src('Symbolics 技术史',LISP)],
 en_sources=[src('MIT Lisp Machine Manual, January 1979',LISPMAN),src('Symbolics technical history',LISP)])
by['cat-mit-lisp-machine']['dateBasis']='CADR-era public documentation; project research began earlier'
enrich('cat-genera-symbolics-d8f57ca',origin='美国',en_origin='United States',developer='Symbolics',license='专有；向许可用户提供源代码',en_license='Proprietary; source supplied to licensees',
 summary='整个系统都能交互探索的 Lisp 世界',en_summary='An interactively explorable Lisp world',
 description='Genera 从 MIT Lisp Machine 软件发展而来，以 Lisp 实现系统与集成开发环境。程序员能在运行中的环境里检查对象、修改函数和加载补丁；Dynamic Windows 把可操作对象带入界面。Open Genera 与后来的 Portable Genera 又将这一环境带到宿主系统上的虚拟 Lisp Machine。',
 en_description='Genera develops the MIT Lisp Machine tradition into a Lisp operating environment. Developers inspect objects, redefine functions and load patches interactively. Dynamic Windows presents actionable objects in its interface. Open Genera and Portable Genera run the environment through virtual Lisp machines on host systems.',
 features=['交互式 Lisp 开发','Dynamic Windows','虚拟 Lisp Machine'],en_features=['Interactive Lisp development','Dynamic Windows','Virtual Lisp machine'],
 website=GENERA,websiteLabel='Symbolics 官方介绍',en_websiteLabel='Symbolics official overview',sources=[src('Symbolics：Genera',GENERA)],en_sources=[src('Symbolics: Genera',GENERA)])
relation('cat-genera-symbolics-d8f57ca','cat-mit-lisp-machine','lineage','Symbolics 从 MIT Lisp Machine 系统代码继续开发','Symbolics developed its system from MIT Lisp Machine software')

enrich('cat-mcp-burroughs-69e52ce',family='early',origin='美国',en_origin='United States',developer='Burroughs / Unisys',license='专有',en_license='Proprietary',
 summary='从 Burroughs 大型机延续到 ClearPath',en_summary='From Burroughs mainframes to ClearPath',
 description='MCP 即 Master Control Program，起源于 Burroughs 大型机体系，后来延续到 Unisys ClearPath。它把作业调度、内存与外设分配集中管理，支持批处理和联机事务并行运行。这个系统家族长期强调编译语言、软硬件协作和应用的二进制兼容演进。',
 en_description='The Master Control Program originated in Burroughs mainframes and continues in Unisys ClearPath. It coordinates jobs, memory and peripheral resources while supporting concurrent batch and online transaction workloads. Its design emphasizes compiled languages, close hardware integration and compatible application evolution.',
 features=['大型机作业管理','联机事务与批处理','兼容性延续'],en_features=['Mainframe job management','Transactions and batch','Compatibility across generations'],
 website=MCP,websiteLabel='Unisys MCP 产品介绍',en_websiteLabel='Unisys MCP product overview',sources=[src('Unisys：ClearPath MCP',MCP)],en_sources=[src('Unisys: ClearPath MCP',MCP)])
enrich('cat-exec-8-unisys-ef10105',family='early',origin='美国',en_origin='United States',developer='UNIVAC / Sperry / Unisys',license='专有',en_license='Proprietary',
 summary='UNIVAC 1108 的执行系统与 OS 2200 的核心传统',en_summary='The UNIVAC 1108 executive and the OS 2200 tradition',
 description='Exec 8 是 UNIVAC 1108 上的执行系统。Unisys 产品文档将其首次引入记在 1966 年，作为 Exec II 的继任者；后来它成为 OS 2200 环境的核心。它统一处理用户作业、文件、内存和输入输出，并将批处理、交互分时与实时工作负载放入同一多道程序环境。',
 en_description='Exec 8 was the executive for the UNIVAC 1108. Unisys dates its introduction to 1966 as the successor to Exec II; it later became central to OS 2200. It manages jobs, files, resources and I/O, supporting batch, interactive timesharing and real-time workloads in one multiprogramming environment.',
 features=['批处理与分时','多道与多处理','OS 2200 执行核心'],en_features=['Batch and timesharing','Multiprogramming and multiprocessing','OS 2200 executive'],
 website=EXEC,websiteLabel='Unisys OS 2200 产品文档',en_websiteLabel='Unisys OS 2200 product documentation',sources=[src('Unisys：Executive，产品目录第 9.3 节',EXEC)],en_sources=[src('Unisys: Executive, product catalog section 9.3',EXEC)])
correct_date('cat-exec-8-unisys-ef10105','1966','Unisys product catalog explicitly dates introduction to 1966',EXEC)

enrich('cat-rsts-11-dec-3548351',family='early',origin='美国',en_origin='United States',developer='Digital Equipment Corporation',license='专有',en_license='Proprietary',
 summary='让 PDP-11 成为多用户交互计算机',en_summary='Multiuser interactive computing on the PDP-11',
 description='RSTS 将 PDP-11 用作多用户分时系统，在教学和计算中心提供交互式程序开发。后续 RSTS/E 扩展了内存与语言环境，BASIC-PLUS 是其鲜明特色。它与同一硬件上的实时 RSX 和单用户 RT-11 并存，反映了小型机软件按工作负载分化的路线。',
 en_description='RSTS made the PDP-11 a multiuser timesharing machine for education and computing centers. RSTS/E expanded its memory and language environment, with BASIC-PLUS a characteristic interface. Alongside real-time RSX and single-user RT-11, it illustrates how minicomputer systems specialized for different workloads.',
 features=['多用户分时','BASIC-PLUS','PDP-11 生态'],en_features=['Multiuser timesharing','BASIC-PLUS','PDP-11 ecosystem'],
 website=DECMAN,websiteLabel='DEC 软件手册档案',en_websiteLabel='DEC software handbook archive',sources=[src('DEC PDP-11 软件手册，1978',DECMAN)],en_sources=[src('DEC PDP-11 Software Handbook, 1978',DECMAN)])
enrich('cat-rsx-11m-dec-ed84739',family='early',origin='美国',en_origin='United States',developer='Digital Equipment Corporation',license='专有',en_license='Proprietary',
 summary='面向采集与控制的 PDP-11 实时系统',en_summary='PDP-11 real-time computing for acquisition and control',
 description='RSX-11M 于 1974 年推出，服务于 PDP-11 的数据采集和在线控制。它把实时多道程序执行、磁盘文件和程序开发工具结合起来，并支持同步与异步通信。DEC 的历史回顾明确指出，RSX-11M 的一些概念后来进入 VMS，但这不等同于二者全部代码直接继承。',
 en_description='Introduced in 1974, RSX-11M supported PDP-11 data acquisition and online control. It combined real-time multiprogramming, disk files and development tools with synchronous and asynchronous communications. DEC’s history identifies concepts that anticipated VMS; this does not imply wholesale source-code inheritance.',
 features=['实时多任务','在线控制','PDP-11 工具链'],en_features=['Real-time multitasking','Online control','PDP-11 development tools'],
 website=DEC,websiteLabel='DEC 历史时间轴',en_websiteLabel='DEC historical timeline',sources=[src('DEC 历史时间轴：1974 年 5 月',DEC)],en_sources=[src('DEC timeline: May 1974',DEC)])
correct_date('cat-rsx-11m-dec-ed84739','1974-05','DEC historical timeline: public introduction in May 1974',DEC)
correct_date('cat-rsx-11m-dec-8f8ed6c','1979','DEC Digital at Work lists RSX-11M-PLUS in 1979',DECHIST)
by['cat-rsx-11m-dec-8f8ed6c']['sources'].insert(0,src('DEC：Digital at Work 软件时间轴',DECHIST));by['cat-rsx-11m-dec-8f8ed6c']['en']['sources'].insert(0,src('DEC: Digital at Work software timeline',DECHIST))

new_node('cat-l4-original','L4',1993,'embedded')
enrich('cat-l4-original',kind='微内核',en_kind='Microkernel',origin='德国',en_origin='Germany',developer='Jochen Liedtke / GMD',
 summary='重新证明微内核可以足够快',en_summary='Demonstrating that microkernels could be fast',
 description='Jochen Liedtke 的 L4 工作把内核压缩到必要机制，并重新设计进程间通信。1993 年的研究演示了相较同时代微内核大幅降低的 IPC 开销，后来形成多个移植版、重新实现和可验证内核。这里单列早期 L4，区别于来源长时间条中合并呈现的 EUMEL、L3 与后续实现。',
 en_description='Jochen Liedtke’s L4 reduced the kernel to essential mechanisms and redesigned interprocess communication. The 1993 work demonstrated much lower IPC overhead than contemporary microkernels, inspiring ports, reimplementations and verified kernels. This record separates early L4 from the source timeline’s combined EUMEL/L3/L4 bar.',
 features=['最小内核机制','低开销 IPC','微内核家族'],en_features=['Minimal kernel mechanisms','Low-overhead IPC','Microkernel family'],
 website=L4,websiteLabel='L4 家族项目网站',en_websiteLabel='L4 family project site',sources=[src('seL4 官方历史：L4 的 1993 年突破',L4HIST),src('L4 二十年研究回顾',L4PAPER)],en_sources=[src('seL4 history: the 1993 L4 breakthrough',L4HIST),src('Twenty years of L4 research',L4PAPER)])
by['cat-l4-original']['dateBasis']='1993 research demonstration; later L4 ABI names and releases have different dates'
relation('cat-l4-original','cat-l2-eumel-9401da1','influence','L4 从 Liedtke 的 EUMEL/L3 研究传统发展；不把整个长条视为同一代码版本','L4 emerged from Liedtke’s EUMEL/L3 research tradition; the combined timeline is not a single code version')
for id,arch in [('cat-l4-alpha-0ddb2d7','Alpha'),('cat-l4-mips-bdf6973','MIPS')]:
    relation(id,'cat-l4-original','influence',
             f'据 L4 研究回顾，开发者为 {arch} 架构从头实现了 L4 微内核接口',
             f'The L4 retrospective describes an independent implementation of the L4 microkernel interface written from scratch for {arch}')
    by[id]['sources'].insert(0,src('L4 二十年研究回顾',L4PAPER));by[id]['en']['sources'].insert(0,src('Twenty years of L4 research',L4PAPER))
eumel=by['cat-l2-eumel-9401da1'];eumel['aliases']=['EUMEL','L2']
eumel['name']='EUMEL / L3';eumel['en']['name']='EUMEL / L3'
eumel['kind']='研究系统系列';eumel['en']['kind']='Research system family'
eumel['description']='EUMEL 是 Jochen Liedtke 参与开发的系统研究环境。上游把它与 L3、L4 及 Hazelnut 合并为一条跨越多个阶段的时间线；本目录另外列出早期 L4，因此不把该长条的结束日期当作 EUMEL 的确定停止日期。'
eumel['en']['description']='EUMEL was a systems research environment developed with Jochen Liedtke. The upstream chart combines it with L3, L4 and Hazelnut across several stages. Early L4 has a separate entry here, and the combined bar’s end date is not treated as EUMEL’s verified discontinuation date.'
eumel['sources'].insert(0,src('L4 二十年研究回顾',L4PAPER));eumel['en']['sources'].insert(0,src('Twenty years of L4 research',L4PAPER))

# L4 denotes an interface/design family, not one inherited source tree.
for id,zh,en,url in [
 ('cat-fiasco-19d18bc','Fiasco 独立实现 L4 接口；此边表示设计与接口影响','Fiasco independently implements the L4 interface; this edge records design and interface influence',
  'https://os.inf.tu-dresden.de/l4env/doc/html/dev-overview/'),
 ('cat-l4ka-pistachio-x-2-a8e6e16','Pistachio 从头实现 L4 V4 接口，并非原始 L4 代码的直接分叉','Pistachio implements the L4 V4 interface from scratch rather than directly forking original L4 code',L4PAPER),
 ('cat-p4-d62ea77','P4 独立实现 L4 V2 接口','P4 is an independent implementation of the L4 V2 interface',L4PAPER)]:
    relation(id,'cat-l4-original','influence',zh,en)
    s=by[id];s['kind']='微内核';s['en']['kind']='Microkernel'
    s['sources'].insert(0,src('L4 实现与设计历史',url));s['en']['sources'].insert(0,src('L4 implementation and design history',url))
for id,parent,zh,en in [
 ('cat-fiasco-oc-l4re-f3e914b','cat-fiasco-19d18bc','Fiasco 持续演进到采用能力访问控制的 Fiasco.OC；条目同时包含配套 L4Re 环境','Fiasco evolved into capability-based Fiasco.OC; this source record also includes its L4Re environment'),
 ('cat-nicta-l4-embedded-46a1b70','cat-l4ka-pistachio-x-2-a8e6e16','NICTA 从 Pistachio 延伸出面向资源受限设备的 L4-embedded','NICTA developed L4-embedded from Pistachio for resource-constrained devices'),
 ('cat-okl4-a33d7af','cat-nicta-l4-embedded-46a1b70','早期 OKL4 延续 L4-embedded 代码；后来的 Microvisor 是另行重写，不能由此边推定同源','Early OKL4 continued L4-embedded code; the later Microvisor was rewritten and is not covered by this source-lineage claim')]:
    relation(id,parent,'lineage',zh,en)
    by[id]['sources'].insert(0,src('L4 二十年研究回顾',L4PAPER));by[id]['en']['sources'].insert(0,src('Twenty years of L4 research',L4PAPER))
for id in ['cat-e1-distributed-os-19633d1','cat-gnuppix-gnu-hurd-l4-d21f156']:
    s=by[id];s['parents']=[];s['en']['parents']=[]
    c['metadata']['unresolvedRelations'].append({'node':s['name'],'parent':'cat-l2-eumel-9401da1',
      'issue':'Composite EUMEL/L3/L4/Hazelnut source bar does not identify a concrete code parent; edge omitted'})
c['metadata']['l4RelationshipReview']={'date':'2026-12-11','source':L4PAPER,
 'note':'Independent L4 interface implementations use influence; only documented implementation continuations use lineage. Ambiguous composite-bar parents are omitted.'}

enrich('cat-inferno-e8e4c17',origin='美国 / 英国',en_origin='United States / United Kingdom',developer='Bell Labs / Vita Nuova',
 summary='让分布式资源看起来像本地文件',en_summary='Making distributed resources look local',
 description='Inferno 源于贝尔实验室的分布式系统研究，既可独立启动，也可运行在其他操作系统之上。Limbo 程序编译成 Dis 虚拟机代码，从而跨越硬件差异；统一命名空间与 9P/Styx 协议把远端服务暴露为文件接口，延续了 Plan 9 的资源组织思想。',
 en_description='Inferno grew from Bell Labs’ distributed-systems work and runs either natively or hosted by another OS. Limbo programs target the Dis virtual machine. Namespaces and the 9P/Styx protocol expose remote services through file interfaces, continuing Plan 9’s approach to organizing resources.',
 features=['Limbo 与 Dis','本机或宿主运行','统一分布式命名空间'],en_features=['Limbo and Dis','Native or hosted execution','Distributed namespaces'],
 website=INFERNO,websiteLabel='Vita Nuova 官方网站',en_websiteLabel='Vita Nuova official site',sources=[src('Vita Nuova：Inferno',INFERNO)],en_sources=[src('Vita Nuova: Inferno',INFERNO)])
relation('cat-inferno-e8e4c17','plan9','influence','继承并发展 Plan 9 的命名空间与文件式资源接口思想；不由此声称整体代码分叉','Continues Plan 9’s namespace and file-interface ideas; this is not a claim of a wholesale source-code fork')
enrich('cat-singularity-microsoft-1b9c3df',kind='研究操作系统',en_kind='Research operating system',origin='美国',en_origin='United States',developer='Microsoft Research',license='研究许可；限学术非商业使用',en_license='Research license; academic non-commercial use',
 summary='用语言安全和验证建立进程边界',en_summary='Process boundaries enforced through language safety',
 description='Singularity 是微软研究院探索可靠系统的原型。它使用类型安全语言与软件隔离进程，让组件通过受约束的通道交互，并在编译或安装时验证更多性质。2008 年公开的研究开发套件面向学术非商业用途；该项目的代码与设计后来进入 Midori 研究路线。',
 en_description='Singularity explored dependable systems through type-safe languages and software-isolated processes. Components communicate through constrained channels, enabling checks at compilation or installation. Its research kit became available for academic use in 2008; the code and design later evolved into the Midori research effort.',
 features=['软件隔离进程','类型安全','编译与安装时验证'],en_features=['Software-isolated processes','Type safety','Compile/install-time verification'],
 website=SING,websiteLabel='微软研究院项目档案',en_websiteLabel='Microsoft Research project archive',sources=[src('微软研究院：Singularity',SING),src('2008 年 TechFest 发布演讲',SINGANN)],en_sources=[src('Microsoft Research: Singularity',SING),src('TechFest 2008 announcement',SINGANN)])
correct_date('cat-singularity-microsoft-1b9c3df','2008-03-04','Public availability of the research development kit; research predates this release',SINGANN)

vita=by['cat-playstation-vita-system-software-sony-28b1bd8'];vita['family']='embedded';vita['sources'].insert(0,src('Sony：PS Vita 日本上市日期',VITA));vita['en']['sources'].insert(0,src('Sony: PS Vita Japanese launch date',VITA))
corrections.append({'id':vita['id'],'field':'startedAt','upstream':'2011.17','value':'2011-12-17','reason':'Invalid upstream month corrected using Sony launch announcement','source':VITA})
for name in ['Firefox OS [Mozilla]','KaiOS [KaiOS Technologies]']:
    next(s for s in c['systems'] if s['name']==name)['family']='mobile'
for s in c['systems']:
    if s['name'].startswith(('EXEC [','GECOS/GCOS','Atlas I Supervisor','Titan Supervisor','LEO I OS','BESYS','MCP [','RSTS','Micro/RSTS')):s['family']='early'

# Review findings: resolve notable upstream date/classification errors explicitly.
for s in c['systems']:
    if s['name']=='SmartOS':s['family']='unix'
    if s['name'].startswith('TinyOS'):s['family']='embedded'
    if s['name'].startswith('Newton OS'):s['family']='apple'
    if s['id'] in ('cat-lan-manager-microsoft-3com-6f0feed','cat-osfree-1e3d039','cat-voyager-221ee5d','cat-exectos-ff86561'):
        s['family']='independent'
    if s['name']=='Qubes OS':
        url='https://blog.invisiblethings.org/2012/09/03/introducing-qubes-10.html'
        correct_date(s['id'],'2012-09-03','First stable release, Qubes 1.0; project development began earlier',url)
        s['summary']='安全隔离导向的桌面系统';s['en']['summary']='A desktop system designed around security isolation'
        s['description']='Qubes OS 利用虚拟化隔离不同用途的桌面环境。2012 年 9 月 3 日发布的 Qubes 1.0 是其首个稳定版；这里采用稳定版日期，项目研究与公开测试早于此。上游时间轴中的 2021 年不作为这个系统的起点。'
        s['en']['description']='Qubes OS uses virtualization to isolate desktop environments for different purposes. Qubes 1.0, released on September 3, 2012, was its first stable release. Research and public testing began earlier; the upstream timeline’s 2021 date is not used as the system’s origin.'
        s['website']='https://www.qubes-os.org/';s['websiteLabel']='Qubes OS 官方网站';s['en']['websiteLabel']='Qubes OS official site'
        s['sources'].insert(0,src('Qubes 1.0 原作者发布公告',url));s['en']['sources'].insert(0,src('Qubes 1.0 announcement by its authors',url))

HUAWEI='https://www.huawei.com/cn/news/2023/8/hdc-developer-ecosystem-together'
HONGMENG='https://www.huawei.com/en/news/2023/8/cybersecurity-hongmengkernel-cceal6/'
enrich('cat-harmonyos-next-huawei-64280a1',family='china',origin='中国',en_origin='China',developer='Huawei',kind='操作系统代际',en_kind='Operating-system generation',
 summary='HarmonyOS 的新一代应用与系统路线',en_summary='A new generation of HarmonyOS applications and system software',
 description='HarmonyOS NEXT 在华为 2023 年开发者大会上向合作开发者开放预览；这里的 2023 年指开发者预览阶段。它作为 HarmonyOS 的新一代路线单列，避免把不同代际的内核与应用兼容方式混为同一种实现。',
 en_description='Huawei made HarmonyOS NEXT available as a preview to partner developers at its 2023 developer conference. The 2023 date here denotes that developer-preview stage. It is listed separately so different HarmonyOS generations are not treated as one kernel and application-compatibility implementation.',
 website=HUAWEI,websiteLabel='华为开发者大会公告',en_websiteLabel='Huawei developer-conference announcement',sources=[src('华为 HDC 2023 公告',HUAWEI)],en_sources=[src('Huawei HDC 2023 announcement',HUAWEI)])
by['cat-harmonyos-next-huawei-64280a1']['dateBasis']='Partner-developer preview in 2023, not mass-market general release'
hm=by['cat-hongmeng-huawei-1996192'];hm['name']='HongMeng Kernel';hm['en']['name']='HongMeng Kernel'
enrich(hm['id'],family='china',kind='内核',en_kind='Kernel',origin='中国',en_origin='China',developer='Huawei',
 summary='面向智能设备的鸿蒙内核',en_summary='HongMeng kernel for smart devices',
 description='HongMeng Kernel 是华为面向智能设备的操作系统内核。华为在 2023 年公告其获得 CC EAL6+ 认证；这里以该公开记录作为时间标记。它与完整的 HarmonyOS 产品分开记录，使内核和使用它的系统之间的关系保持清楚。',
 en_description='HongMeng Kernel is Huawei’s operating-system kernel for smart devices. Huawei announced its CC EAL6+ certification in 2023, the public milestone used here. The kernel is recorded separately from complete HarmonyOS products to distinguish a kernel from the systems that use it.',
 website=HONGMENG,websiteLabel='华为鸿蒙内核公告',en_websiteLabel='Huawei HongMeng Kernel announcement',sources=[src('华为：HongMeng Kernel 认证公告',HONGMENG)],en_sources=[src('Huawei: HongMeng Kernel certification announcement',HONGMENG)])
relation('cat-harmonyos-next-huawei-64280a1',hm['id'],'kernel','HarmonyOS NEXT 使用鸿蒙内核；区分内核与完整系统','HarmonyOS NEXT uses the HongMeng kernel; the kernel and complete system are separate records')
edr=by['cat-dr-dos-opendos-digital-research-98a33c3'];edr['name']='DR-DOS/OpenDOS Enhancement Project';edr['en']['name']=edr['name']
EDR='https://pushbx.org/ecm/download/edrdos/download.htm'
enrich(edr['id'],family='windows',developer='Udo Kuhnt',kind='系统分支',en_kind='Operating-system fork',
 summary='从 OpenDOS 源代码继续改进的 DOS 分支',en_summary='A DOS branch extending the OpenDOS source',
 description='DR-DOS/OpenDOS Enhancement Project 由 Udo Kuhnt 延续 OpenDOS 7.01 源代码。项目档案保存了 2002 年 7 月起的补丁，后来加入扩展分区、LBA 与 FAT32 等改进。因此它与较早的 DR DOS 产品分开记录，作为有明确补丁历史的后续分支。',
 en_description='Udo Kuhnt’s DR-DOS/OpenDOS Enhancement Project extends the OpenDOS 7.01 source. Its archive records patches from July 2002 and later improvements for extended partitions, LBA and FAT32. It is therefore listed as a later branch, separately from the original DR DOS product.',
 website=EDR,websiteLabel='原项目下载档案镜像',en_websiteLabel='Mirror of the original project archive',sources=[src('DR-DOS/OpenDOS Enhancement Project 补丁档案',EDR)],en_sources=[src('DR-DOS/OpenDOS Enhancement Project patch archive',EDR)])
correct_date(edr['id'],'2002-07-06','First patch dated July 6, 2002 in the original project archive',EDR)

def correct_name(id,new_name,reason,url=''):
    s=by[id];old_name=s['name']
    if old_name==new_name:return
    corrections.append({'id':id,'field':'name','upstream':old_name,'value':new_name,'reason':reason,**({'source':url} if url else {})})
    s['name']=new_name;s['en']['name']=new_name
    s['description']=s['description'].replace(old_name,new_name)
    s['en']['description']=s['en']['description'].replace(old_name,new_name)

ZEPP='https://www.zepp.com/'
correct_name('cat-zepp-os-huawei-3c28ded','Zepp OS [Zepp Health]','Zepp OS is developed by Zepp Health (formerly Huami), not Huawei',ZEPP)
by['cat-zepp-os-huawei-3c28ded'].update(developer='Zepp Health',origin='中国')
by['cat-zepp-os-huawei-3c28ded']['en'].update(developer='Zepp Health',origin='China')
correct_name('cat-amazfit-os-non-android-huawei-5db3eb8','Amazfit OS (non-Android) [Zepp Health]','Amazfit is a Zepp Health (formerly Huami) brand, not Huawei',ZEPP)
by['cat-amazfit-os-non-android-huawei-5db3eb8'].update(developer='Zepp Health（华米）',origin='中国')
by['cat-amazfit-os-non-android-huawei-5db3eb8']['en'].update(developer='Zepp Health (Huami)',origin='China')
correct_name('cat-xerox-alto-os-xerpx-1363734','Xerox Alto OS [Xerox]','Typo and missing closing bracket in upstream CSV')
correct_name('cat-goboliux-19596b3','GoboLinux','Typo in upstream CSV (missing n)')
correct_name('cat-cmb-dos-commodore-38e3978','CBM DOS [Commodore]','Typo in upstream CSV (Commodore Business Machines = CBM)')
correct_name('cat-ms-8-dec-52dd364','MS/8 [DEC]','Duplicate closing bracket in upstream CSV')
correct_name('cat-cpix-ibm-c03976e','CPIX [IBM]','Malformed bracket spacing in upstream CSV')

# Merge verified external reading sources (Wikipedia EN/ZH, DistroWatch, official docs)
# and verified live official websites instead of raw upstream CSV line links.
sources_file=ROOT/'research/catalog-sources.json'
if sources_file.is_file():
    ext_sources=json.loads(sources_file.read_text())
    for sid,entry in ext_sources.items():
        s=by.get(sid)
        if not s:continue
        if entry.get('website') and not s.get('website'):
            s['website']=entry['website']
            if entry.get('websiteKind')=='repo':
                s['websiteLabel']='项目源码仓库';s['en']['websiteLabel']='Project source repository'
            else:
                s['websiteLabel']='访问官方网站';s['en']['websiteLabel']='Visit official website'
        existing_zh={x['url'] for x in s['sources']}
        existing_en={x['url'] for x in s['en']['sources']}
        for item in entry.get('zh',[]):
            if item['url'] not in existing_zh:
                s['sources'].append(item);existing_zh.add(item['url'])
        for item in entry.get('en',[]):
            if item['url'] not in existing_en:
                s['en']['sources'].append(item);existing_en.add(item['url'])

base=json.loads((ROOT/'dist/data.json').read_text())['systems']
# Write relationship text after the editorial corrections to names and edges.
systems_by_id={s['id']:s for s in [*base,*c['systems']]}
for s in c['systems']:
    for edge,en_edge in zip(s['parents'],s['en']['parents']):
        if 'note' in edge:
            zh,en=edge['note'],en_edge['note']
        else:
            parent=systems_by_id[edge['id']]
            name=parent['name']
            en_name=parent.get('en',{}).get('name',name)
            if edge['type']=='kernel':
                zh=f'该系统使用 {name} 内核'
                en=f'It uses the {en_name} kernel'
                edge['note']=f'使用 {name} 内核（来源：Eylenburg 时间轴）'
                en_edge['note']=f'Uses the {en_name} kernel (source: Eylenburg timeline)'
            elif edge['type']=='lineage':
                zh=f'该时间轴将 {name} 列为其代码来源'
                en=f'The timeline traces its code to {en_name}'
                edge['note']=f'Eylenburg 时间轴将 {name} 列为该系统的代码来源'
                en_edge['note']=f'The Eylenburg timeline traces this system’s code to {en_name}'
            else:
                raise ValueError(f'Unexpected imported relationship: {edge}')
        if s['description'].startswith('Eylenburg 时间轴将 '):
            s['description']+=zh+'。'
            s['en']['description']+=' '+en+'.'

# A label belonging to a different canonical node is not an ordinary alias.
def normalize(name):return re.sub(r'[^a-z0-9]','',unicodedata.normalize('NFKD',re.sub(r'\[[^\]]*\]','',name)).lower())
identities=collections.defaultdict(set)
for s in [*base,*c['systems']]:identities[normalize(s['name'])].add(s['id'])
for r in json.loads((ROOT/'research/import-map.json').read_text()):identities[normalize(r['name'])].add(r['id'])
for r in c['metadata']['matchedRenameRecords']:identities[normalize(r['name'])].add(r['id'])
filtered=[]
safe_labels={'TrueOS','Nura','Haiku','macOS [Apple]','GrapheneOS','Fedora','Deepin','FreeDOS','QNX','iOS [Apple]','EUMEL','L2'}
raw_labels=collections.defaultdict(set)
for r in json.loads((ROOT/'research/import-map.json').read_text()):raw_labels[r['id']].add(r['name'])
for id,s in [(s['id'],s) for s in c['systems']]+list(c['enrichment'].items()):
    kept=[]
    for alias in s.get('aliases',[]):
        other=identities.get(normalize(alias),set())-{id}
        if other:filtered.append({'id':id,'label':alias,'canonicalIds':sorted(other)})
        elif alias not in raw_labels[id] and alias not in safe_labels:
            filtered.append({'id':id,'label':alias,'reason':'Unverified timeline label retained only in upstreamNameHistory'})
        else:kept.append(alias)
    s['aliases']=kept
c['metadata']['aliasesSeparatedFromCanonicalNodes']=filtered

groups={'unix':('UNIX 与类 UNIX 系统','UNIX and Unix-like systems'),'bsd':('BSD 家族','The BSD family'),
 'linux':('GNU/Linux 生态','The GNU/Linux ecosystem'),'apple':('Apple 生态','The Apple ecosystem'),
 'windows':('DOS / Windows 生态','The DOS / Windows ecosystem'),'mobile':('移动系统','Mobile systems'),
 'early':('大型机与早期计算','Mainframe and early computing'),'embedded':('嵌入式与微内核系统','Embedded and microkernel systems'),
 'independent':('独立与实验系统','Independent and experimental systems'),'china':('中国操作系统','Chinese operating systems')}
for s in c['systems']:
    if s['year']<1965 and s['family']=='independent':s['family']='early'
    if re.match(r'^\d{4} 年 ·',s['summary']):
        zh,en=groups[s['family']];s['summary']=f'{s["year"]} 年 · {zh}';s['en']['summary']=f'{s["year"]} · {en}'

# Evidence-checked termination metadata only: original curated years and parents stay intact.
for id,at,url,title,title_en,meaning,meaning_en in [
 ('ctss','1973-07-20','https://www.multicians.org/thvv/7094.html','CTSS 亲历者回顾','CTSS participant history','MIT CTSS 服务关闭','MIT CTSS service shutdown'),
 ('trueos','2020','https://www.truenas.com/trueos-discontinuation/','TrueOS 停止开发公告','TrueOS discontinuation announcement','项目停止开发','Project development discontinued')]:
    e=c['enrichment'].setdefault(id,{})
    e.update(endYear=int(at[:4]),endedAt=at,endMeaning=meaning,sources=[src(title,url)],en={'endMeaning':meaning_en,'sources':[src(title_en,url)]})

def event(id,year,title,category,summary,description,en_title,en_category,en_summary,en_description,related,url,source_title,source_title_en):
    if en_category=='Technical milestone':en_category='Technical breakthrough'
    c['events'].append({'id':id,'year':year,'title':title,'category':category,'summary':summary,'description':description,'related':related,
                        'sources':[src(source_title,url)],'en':{'title':en_title,'category':en_category,'summary':en_summary,'description':en_description,'sources':[src(source_title_en,url)]}})
event('catalog-exec8',1966,'Exec 8 将多种工作负载汇入大型机','系统诞生','批处理、分时与实时计算共存。',
      'Unisys 的历史产品文档将 Exec 8 的引入记在 1966 年：它在 UNIVAC 1108 上继承 Exec II 的位置，统一管理作业与资源，后来成为 OS 2200 的执行核心。',
      'Exec 8 brings workloads together','System birth','Batch, timesharing and real-time computing coexist.',
      'Unisys dates Exec 8’s introduction on the UNIVAC 1108 to 1966. It succeeded Exec II in managing jobs and resources and became the executive at the heart of OS 2200.',
      ['cat-exec-8-unisys-ef10105'],EXEC,'Unisys OS 2200 产品文档','Unisys OS 2200 product documentation')
event('catalog-rsx11m',1974,'RSX-11M 走向在线控制','技术突破','小型机实时系统形成自己的路线。',
      'DEC 于 1974 年 5 月推出 RSX-11M，为 PDP-11 提供实时多道程序与在线控制能力。它后来影响 VMS 的设计，展示了工业实时需求与通用交互计算之间的联系。',
      'RSX-11M reaches online control','Technical milestone','A distinct path for real-time minicomputing.',
      'DEC introduced RSX-11M in May 1974 for real-time multiprogramming and PDP-11 online control. Concepts later influenced VMS, connecting industrial real-time requirements with general interactive systems.',
      ['cat-rsx-11m-dec-ed84739','vms'],DEC,'DEC 历史时间轴','DEC historical timeline')
event('catalog-lispmachine',1978,'Lisp Machine 把开发环境变成整个世界','技术突破','语言、窗口与系统开始紧密融合。',
      'MIT 的 CADR 时代 Lisp Machine 把交互式语言环境带到专用工作站。开发者在运行系统中检查和修改对象；这套软件后来成为多个商业 Lisp Machine 系统的基础。',
      'The Lisp Machine becomes a complete environment','Technical milestone','Language, windows and system become tightly integrated.',
      'MIT’s CADR-era Lisp Machine brought an interactive language environment to a dedicated workstation. Developers inspected and modified a running system; its software underpinned several commercial Lisp-machine environments.',
      ['cat-mit-lisp-machine','cat-genera-symbolics-d8f57ca'],LISP,'Symbolics 技术史','Symbolics technical history')
event('catalog-genera-windows',1986,'Genera 7 引入 Dynamic Windows','界面演进','屏幕里的对象可以直接参与操作。',
      'Genera 7 引入基于 presentation 的 Dynamic Windows 界面。显示内容与可执行操作相联系，使界面成为交互开发环境的一部分，而不仅是绘制文字的窗口。',
      'Genera 7 introduces Dynamic Windows','Interface evolution','Displayed objects become actionable.',
      'Genera 7 introduced the presentation-based Dynamic Windows interface, connecting displayed content with available operations inside an interactive development environment.',
      ['cat-genera-symbolics-d8f57ca'],GENERA,'Symbolics Genera 版本史','Symbolics Genera release history')
event('catalog-l4-ipc',1993,'L4 重新打开微内核的性能空间','技术突破','最小内核与高速通信可以兼得。',
      'Jochen Liedtke 在 1993 年展示了低开销 IPC 的微内核设计。seL4 官方历史将这次工作视为 L4 家族的关键起点，之后发展出多种移植、实现和可验证系统。',
      'L4 changes the microkernel performance debate','Technical milestone','Minimal kernels can communicate efficiently.',
      'Jochen Liedtke demonstrated low-overhead microkernel IPC in 1993. The seL4 project identifies this work as a key beginning for the L4 family and its later ports, implementations and verified systems.',
      ['cat-l4-original','sel4'],L4HIST,'seL4 官方历史','Official seL4 history')
event('catalog-singularity-rdk',2008,'Singularity 研究套件向学术界开放','研究开放','语言安全进入操作系统架构实验。',
      '2008 年 3 月 4 日，微软在 TechFest 宣布向学术和研究社区提供 Singularity。这个研究原型探索类型安全、软件隔离进程与静态验证；其研究许可不等同于自由软件许可证。',
      'Singularity becomes available to researchers','Research access','Language safety enters OS architecture experiments.',
      'On March 4, 2008, Microsoft announced Singularity’s availability to academic and research communities. The prototype explored type safety, software-isolated processes and static verification. Its research license is not a free-software license.',
      ['cat-singularity-microsoft-1b9c3df'],SINGANN,'微软 TechFest 2008 演讲','Microsoft TechFest 2008 keynote')

c['metadata'].update(importedSystems=len(c['systems']),addedEditorialSystems=2,addedEvents=len(c['events']),editorialCorrections=corrections,
    attributionFile='catalog-attribution.txt',
    yearRange=[min(s['year'] for s in c['systems']),max(s['year'] for s in c['systems'])],
    renameNote='upstreamNameHistory 是原图时间条上的标签历史，可能混有版本或继任产品；不自动等同于品牌改名。',
    renameNoteEn='upstreamNameHistory preserves labels from source bars, which may include versions or successor products; it does not automatically assert a brand rename.',
    enrichmentNote='已有系统仅合并别名和来源元信息；所有条目的 CSV 终点都只记录为 upstreamEndYear，只有官方或亲历者史料确认的日期使用 endYear。',
    enrichmentNoteEn='Existing systems receive aliases and provenance only. CSV endpoints for all records remain upstreamEndYear; endYear is reserved for dates confirmed by official or participant histories.')
path.write_text(json.dumps(c,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'systems':len(c['systems']),'events':len(c['events']),'enrichment':len(c['enrichment']),'families':dict(collections.Counter(s['family'] for s in c['systems']))},ensure_ascii=False))
