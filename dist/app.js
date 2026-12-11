import { createAtlasFullscreen } from './fullscreen.js';
import { matchesActivity, projectActivityGraph } from './activity.js';
import { getLanguage, t, localizeUI, startLocalization } from './i18n.js';
import { familyIcon } from './family-icons.js';
import { createSystemPreview } from './system-preview.js';
import { applyDisclosure, disclosureInfo, createDisclosureReader } from './tree-disclosure.js?v=2';
import { createChronicle } from './chronicle.js';
import { buildIndex, edgeActive, selectBranch, layoutTree } from './lineage.js';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon = name => `<svg><use href="#i-${name}"/></svg>`;
const families = {all:{name:'全部谱系',color:'#b5ef83'},early:{name:'早期与大型机',color:'#a7afb4'},unix:{name:'UNIX 与研究系统',color:'#dab881'},bsd:{name:'BSD 家族',color:'#e59c80'},linux:{name:'GNU / Linux',color:'#b5ef83'},apple:{name:'Apple 生态',color:'#b8b0e6'},windows:{name:'DOS / Windows',color:'#83b9df'},mobile:{name:'移动与互联',color:'#78cbb6'},embedded:{name:'实时与嵌入式',color:'#d6b984'},independent:{name:'独立与实验系统',color:'#cf99bd'}};
const matchesFamily=(s,id)=>s.family===id;
const technicalFamilies={harmonyos:'mobile',openharmony:'mobile',uos:'linux',ubuntukylin:'linux','cat-harmonyos-next-huawei-64280a1':'mobile','cat-hongmeng-huawei-1996192':'mobile'};
const relationNames={lineage:'代码 / 项目继承',kernel:'使用内核',influence:'设计 / 兼容影响'};
let activityData={systems:{}},statusFilter='all',graphSystems=[],graphIndex=null,graphById={},rawSystems=[],rawEvents=[],systemTranslations={},eventTranslations={},firstYear=1951,directoryLimit=60,directorySignature='';
const familyNames=Object.fromEntries(Object.entries(families).map(([id,f])=>[id,f.name]));
const relationLabels={...relationNames};
let systems=[],events=[],logos={},byId={},activeFamily='all',view='tree',allExpanded=false,year=2026,showEvents=true,directoryFamily='all',selected=null,lastFocus=null,playTimer=null;
let branchRoot=null,branchDepth=0,includeInfluence=false,branchSelection=null,graphRanks=new Map(),systemIndex=null;
let expandedNodes=new Set(),collapsedNodes=new Set(),visibleGraphIds=new Set(),graphIsOverview=true,systemPreview=null,chroniclePreview=null,readDisclosure=null;
let cam={x:0,y:0,s:1},targetCam={...cam},positions={},graphW=1180,graphH=720,frame=null,drag=null,moved=false;
const overviewPositions={ctss:[95,68],multics:[285,68],unix:[285,165],bsd:[510,90],freebsd:[735,60],openbsd:[985,100],gnu:[285,325],minix:[285,245],linux:[510,260],debian:[735,220],ubuntu:[985,225],arch:[735,310],android:[985,325],nextstep:[510,420],darwin:[735,425],macos:[985,425],ios:[985,505],cpm:[95,535],msdos:[285,535],windows95:[510,535],windowsnt:[510,625],windows11:[985,625],os360:[95,190],vms:[95,270],openvms:[95,335],qnx:[95,395],freertos:[285,420],beos:[735,535],haiku:[735,610]};
const overviewIds=Object.keys(overviewPositions);
const safeUrl=url=>{try{let u=new URL(url);return /^https?:$/.test(u.protocol)?u.href:'#'}catch{return '#'}};
function graphLabel(system){
 const aliases={aosp:'AOSP',rhel:'RHEL',windowsserver:'Windows Server',svr4:'UNIX SVR4'};
 let label=aliases[system.id]||system.name;const weight=t=>[...t].reduce((n,c)=>n+(c.charCodeAt(0)>127?1:.58),0);
 if(weight(label)>8.2){let clipped='';for(const c of label){if(weight(clipped+c)>7.2)break;clipped+=c}label=clipped+'…';}
 const width=weight(label);return {label,size:width<=6?17:width<=7.5?14:12};
}
function logoHTML(s,cls='card-logo'){const l=logos[s.id];return `<span class="${cls}${l?(l.needsLightPlate?' logo-light-plate':''):' monogram-seal'}">${l?`<img src="${esc(l.file)}" alt="${esc(s.name)}" loading="lazy">`:esc(s.name.replace(/[^a-zA-Z0-9]/g,'').slice(0,2).toUpperCase()||'OS')}</span>`}
function toast(msg){$('#toast').textContent=msg;$('#toast').classList.add('visible');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').classList.remove('visible'),2600)}
const reduceMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const motionEase='cubic-bezier(.22,1,.36,1)';
let fullscreenController=null,navInitialized=false;
let viewAnimation=null,backdropAnimation=null,backdropTimer=null,graphPanFrame=null,graphMomentum=null;
let graphSize={width:0,height:0},lastZoomText='';
let edgesContainer=null,edgesByNode=new Map(),neighborsByNode=new Map(),nodesById=new Map(),activeTracedEdges=[],activeTracedNodes=[];
let activePointers=new Map(),pinch=null,suppressGraphClick=false,suppressGraphClickTimer=null;
let searchActiveIndex=0,directoryList=[],branchSearchOpen=false,branchSearchIndex=0;
const SIDEBAR_KEY='os-folio-sidebar-collapsed';
let sidebarCollapsed=false;
try{sidebarCollapsed=localStorage.getItem(SIDEBAR_KEY)==='1';}catch{}
function syncSidebarToggle(){
 const shell=$('.map-shell'),btn=$('#sidebar-toggle');
 if(shell)shell.classList.toggle('sidebar-collapsed',sidebarCollapsed);
 if(btn){
  btn.setAttribute('aria-expanded',String(!sidebarCollapsed));
  const label=t(sidebarCollapsed?'展开左侧菜单':'收起左侧菜单');
  btn.setAttribute('aria-label',label);btn.setAttribute('title',label);
 }
}
function toggleSidebar(){
 sidebarCollapsed=!sidebarCollapsed;
 try{localStorage.setItem(SIDEBAR_KEY,sidebarCollapsed?'1':'0');}catch{}
 syncSidebarToggle();systemPreview?.hide();
 requestAnimationFrame(()=>{const r=$('#graph-viewport')?.getBoundingClientRect();if(r?.width&&r?.height)graphSize={width:r.width,height:r.height};if(view==='tree')fitGraph();});
}
const eraMilestones=[{year:1969,label:'UNIX 诞生'},{year:1983,label:'GNU 项目宣布'},{year:1985,label:'Windows 1.0 发布'},{year:1991,label:'Linux 诞生'},{year:2001,label:'Mac OS X 发布'},{year:2007,label:'iOS 发布'},{year:2008,label:'Android 开源'}];
const playSpeeds=[{label:'1×',ms:340},{label:'2×',ms:175},{label:'4×',ms:90}];
let playSpeedIdx=0,eraBubbleTimer=null,trackpadPanUntil=0,safariGestureScale=1;
function initEraTimeline(){
 const spark=$('#era-sparkline'),miles=$('#era-milestones'),ticks=$('#era-ticks');
 if(!spark||!miles||!ticks)return;
 const span=Math.max(1,2026-firstYear);
 const counts=new Map();
 for(let y=firstYear;y<=2026;y++)counts.set(y,0);
 for(const s of systems){if(matchesActivity(s,statusFilter)&&counts.has(s.year))counts.set(s.year,counts.get(s.year)+1);}
 const maxCount=Math.max(1,...counts.values());
 spark.innerHTML=[...counts.entries()].map(([y,c])=>{
  const h=c?Math.max(14,Math.round(Math.sqrt(c/maxCount)*100)):6;
  return `<span class="era-spark-bar" data-era-year="${y}" style="height:${h}%"></span>`;
 }).join('');
 miles.innerHTML=eraMilestones.filter(m=>m.year>=firstYear&&m.year<=2026).map(m=>{
  const pct=((m.year-firstYear)/span*100).toFixed(3);
  return `<button type="button" class="era-milestone" data-jump-year="${m.year}" style="left:${pct}%" title="${m.year} · ${esc(t(m.label))}" aria-label="${m.year} · ${esc(t(m.label))}"></button>`;
 }).join('');
 const tickYears=[firstYear,1960,1970,1980,1990,2000,2010,2026].filter((y,i,a)=>y>=firstYear&&y<=2026&&a.indexOf(y)===i);
 ticks.innerHTML=tickYears.map(y=>{
  const pct=((y-firstYear)/span*100).toFixed(3);
  return `<button type="button" class="era-tick" data-jump-year="${y}" style="left:${pct}%">${y}</button>`;
 }).join('');
 updateEraScrubber(false);
}
function updateEraScrubber(showBubble=false){
 const wrap=$('#era-track-wrap'),bubble=$('#era-bubble');
 if(!wrap)return;
 const span=Math.max(1,2026-firstYear);
 const pct=Math.max(0,Math.min(100,(year-firstYear)/span*100));
 wrap.style.setProperty('--era-progress',pct.toFixed(3)+'%');
 for(const bar of $$('#era-sparkline .era-spark-bar')){
  const by=+bar.dataset.eraYear;
  bar.classList.toggle('past',by<=year);
  bar.classList.toggle('current',by===year&&year<2026);
 }
 for(const pin of $$('#era-milestones .era-milestone'))pin.classList.toggle('passed',+pin.dataset.jumpYear<=year);
 if(bubble){
  const m=eraMilestones.find(x=>x.year===year);
  const born=systems.filter(s=>s.year===year&&matchesActivity(s,statusFilter));
  const detail=year===2026?`${visibleGraphIds.size} ${t('系统')}`:m?t(m.label):born.length?`${born[0].name}${born.length>1?` +${born.length-1}`:''}`:`${visibleGraphIds.size} ${t('系统')}`;
  bubble.style.left='';
  bubble.innerHTML=`<b>${year===2026?t('全部年代'):year}</b><span>${esc(detail)}</span>`;
  clearTimeout(eraBubbleTimer);
  if(showBubble){
   bubble.classList.add('visible');
   if(!playTimer)eraBubbleTimer=setTimeout(()=>bubble.classList.remove('visible'),2200);
  }else if(!playTimer)bubble.classList.remove('visible');
 }
}
function previewEraMilestone(pin){
 const bubble=$('#era-bubble'),wrap=$('#era-track-wrap');
 if(!bubble||!wrap||!pin)return;
 const my=+pin.dataset.jumpYear,m=eraMilestones.find(x=>x.year===my);
 if(!m)return;
 const span=Math.max(1,2026-firstYear),pct=((my-firstYear)/span*100).toFixed(3)+'%';
 bubble.style.left=`clamp(56px, ${pct}, calc(100% - 56px))`;
 bubble.innerHTML=`<b>${my}</b><span>${esc(t(m.label))}</span>`;
 clearTimeout(eraBubbleTimer);
 bubble.classList.add('visible');
}
function enterSurface(el,duration=380,offsetY=10){if(reduceMotion()||!el?.animate)return;el.getAnimations().forEach(a=>a.cancel());return el.animate(offsetY?[{opacity:0,transform:`translateY(${offsetY}px)`},{opacity:1,transform:'translateY(0)'}]:[{opacity:0},{opacity:1}],{duration,easing:motionEase});}
function updateNav(){const b=$('.main-nav button.active'),pill=$('.nav-indicator'),nav=$('.main-nav');if(!b||!pill)return;pill.style.width=b.offsetWidth+'px';pill.style.transform=`translateX(${b.offsetLeft}px)`;if(!navInitialized&&nav&&b.offsetWidth>0){navInitialized=true;requestAnimationFrame(()=>nav.classList.add('nav-ready'));}}
function stopGraphMotion(){if(frame)cancelAnimationFrame(frame);if(graphPanFrame)cancelAnimationFrame(graphPanFrame);if(graphMomentum)cancelAnimationFrame(graphMomentum);frame=graphPanFrame=graphMomentum=null;targetCam={...cam};}
function setView(next){systemPreview?.hide();chroniclePreview?.hide();closeBranchSearch(true);if(next===view){updateNav();return;}if(view==='timeline')chronicleController?.hide?.();if(view==='tree'){stopPlay();stopGraphMotion();}view=next;fullscreenController?.syncView();viewAnimation?.cancel();$$('.view').forEach(el=>el.classList.toggle('active',el.id===next+'-view'));$$('[data-view]').forEach(el=>el.classList.toggle('active',el.dataset.view===next));if(next==='timeline')renderTimeline();if(next==='directory')renderDirectory();if(next==='tree')requestAnimationFrame(()=>{const r=$('#graph-viewport').getBoundingClientRect();graphSize={width:r.width,height:r.height};transform();});updateNav();viewAnimation=document.documentElement.dataset.atlasFullscreen?null:enterSurface($('#'+next+'-view'),next==='directory'?240:420,next==='directory'?0:10);}

function refreshGraphDataset(){graphSystems=projectActivityGraph(systems,statusFilter,year);graphIndex=buildIndex(graphSystems);graphById=Object.fromEntries(graphSystems.map(s=>[s.id,s]));}
function syncActivityControls(){for(const button of $$('[data-activity]')){button.setAttribute('aria-pressed',String(button.dataset.activity===statusFilter));button.classList.toggle('active',button.dataset.activity===statusFilter);}}
function setActivity(status){statusFilter=['active','inactive'].includes(status)?status:'all';resetDisclosure();stopPlay();branchRoot=null;branchSelection=null;allExpanded=false;refreshGraphDataset();syncActivityControls();initFamilies();initBranchControls();initEraTimeline();renderGraph();if(view==='directory')renderDirectory();history.replaceState(null,'',location.pathname+location.search);}
function initFamilies(){ const filtered=systems.filter(s=>matchesActivity(s,statusFilter));$('#families').innerHTML=Object.entries(families).map(([id,f])=>`<button class="family-button ${id===activeFamily?'active':''}" data-family="${id}" style="--family-color:${f.color}">${familyIcon(id)}<span class="family-name">${f.name}</span><small>${id==='all'?filtered.length:filtered.filter(s=>matchesFamily(s,id)).length}</small></button>`).join('');$('#directory-filters').innerHTML=Object.entries(families).map(([id,f])=>`<button data-dir-family="${id}" class="${id===directoryFamily?'active':''}">${f.name}</button>`).join('')}
function directCount(id,asOf=year){return (systemIndex?.children.get(id)||[]).filter(({system,edge})=>edgeActive(edge,system,asOf)&&edge.type!=='influence').length}
function branchCounts(id){const lineage=new Set(),influenced=new Set();for(const {system,edge}of graphIndex?.children.get(id)||[]){if(!edgeActive(edge,system,year))continue;(edge.type==='influence'?influenced:lineage).add(system.id);}return {lineage:lineage.size,influence:influenced.size};}
function branchOptionLabel(id){const n=branchCounts(id);return n.lineage?`${n.lineage} 个谱系分支`:`${n.influence} 个影响关系`;}
function hasBranches(id){const n=branchCounts(id);return n.lineage+n.influence>0;}
function syncBranchSearchInput(){
 const input=$('#branch-search'),clearBtn=$('#branch-search-clear');
 if(!input)return;
 if(!branchSearchOpen)input.value=branchRoot&&byId[branchRoot]?byId[branchRoot].name:'';
 if(clearBtn)clearBtn.hidden=!input.value.trim()&&!branchRoot;
}
function closeBranchSearch(restore=true){
 branchSearchOpen=false;
 const box=$('#branch-results'),input=$('#branch-search');
 if(box)box.hidden=true;
 if(input)input.setAttribute('aria-expanded','false');
 if(restore)syncBranchSearchInput();
}
function updateBranchSearchSelection(index,scroll=true){
 const items=$$('#branch-results .branch-result');
 if(!items.length){branchSearchIndex=-1;return;}
 branchSearchIndex=((index%items.length)+items.length)%items.length;
 items.forEach((el,i)=>{const active=i===branchSearchIndex;el.classList.toggle('active',active);el.setAttribute('aria-selected',String(active));});
 if(scroll)items[branchSearchIndex]?.scrollIntoView({block:'nearest'});
}
function renderBranchResults(){
 const box=$('#branch-results'),input=$('#branch-search'),clearBtn=$('#branch-search-clear');
 if(!box||!input)return;
 const raw=input.value.trim(),q=raw.toLowerCase();
 if(clearBtn)clearBtn.hidden=!raw&&!branchRoot;
 const isDefault=!q;
 const featuredIds=['unix','linux','bsd','debian','ubuntu','windowsnt','macos','android','freebsd','arch','redhat','gentoo','nextstep','solaris','os360','cpm'];
 const sysList=isDefault
  ?featuredIds.map(id=>byId[id]).filter(s=>s&&hasBranches(s.id))
  :systems.filter(s=>searchable(s,q)).sort((a,b)=>searchRank(a,q)-searchRank(b,q)||(hasBranches(b.id)?1:0)-(hasBranches(a.id)?1:0)||a.year-b.year).slice(0,20);
 const evList=isDefault?[]:events.filter(e=>[e._search,e.title,e.summary,e.description,e.year].join(' ').toLowerCase().includes(q)).slice(0,4);
 let html='';
 if(isDefault&&sysList.length)html+=`<div class="branch-results-heading">${esc(t('常用分支起点'))}</div>`;
 html+=sysList.map(s=>{
  const canBranch=hasBranches(s.id);
  const c=families[s.family]?.color||'#b5ef83';
  return `<div class="branch-result" role="option" data-branch-pick="${esc(s.id)}" data-has-branch="${canBranch?'1':'0'}" style="--card-color:${c}">${logoHTML(s,'branch-res-logo')}<span class="branch-res-copy"><strong><span>${esc(s.name)}</span><small>${s.year}</small></strong><small>${esc(s.summary)}</small></span>${canBranch?`<span class="branch-res-badge">${esc(t(branchOptionLabel(s.id)))}</span>`:''}<button type="button" class="branch-res-detail" data-branch-detail="${esc(s.id)}">${esc(t('详情'))}</button></div>`;
 }).join('');
 html+=evList.map(e=>`<div class="branch-result" role="option" data-branch-event="${esc(e.id)}"><span class="branch-res-logo branch-res-event-icon" aria-hidden="true">${icon('clock')}</span><span class="branch-res-copy"><strong><span>${esc(e.title)}</span><small>${e.year}</small></strong><small>${esc(t('历史事件'))} · ${esc(t(e.category))}</small></span></div>`).join('');
 box.innerHTML=html||`<div class="branch-results-empty">${esc(t('尚未收录该关键词。换个名称再试试。'))}</div>`;
 box.hidden=false;
 branchSearchOpen=true;
 input.setAttribute('aria-expanded','true');
 updateBranchSearchSelection(0,false);
}
function activateBranchResult(item){
 if(!item)return;
 const ev=item.dataset.branchEvent,id=item.dataset.branchPick;
 closeBranchSearch(false);
 $('#branch-search')?.blur();
 if(ev){openEvent(ev);syncBranchSearchInput();return;}
 if(!id)return;
 if(item.dataset.hasBranch==='1')openBranch(id);
 else{openSystem(id);syncBranchSearchInput();}
}
function initBranchControls(){
 $('#branch-shortcuts').innerHTML=['unix','bsd','debian','ubuntu','arch','windowsnt','android'].filter(id=>byId[id]).map(id=>`<button data-branch="${id}" class="${branchRoot===id?'active':''}">${esc(byId[id].name)}</button>`).join('');
 syncBranchSearchInput();
}
function resetDisclosure(){expandedNodes.clear();collapsedNodes.clear();}
function getGraphNodes(){
 let list;
 if(branchRoot){branchSelection=selectBranch(graphSystems,branchRoot,{depth:branchDepth,influence:includeInfluence,year});list=branchSelection.nodes;}
 else {
  branchSelection=null;list=graphSystems.filter(s=>year>=s.year);
  if(activeFamily!=='all'){
   const ids=new Set(list.filter(s=>matchesFamily(s,activeFamily)).map(s=>s.id));
   list.filter(s=>ids.has(s.id)).forEach(s=>(s.parents||[]).forEach(p=>{if(byId[p.id]&&byId[p.id].year<=year&&edgeActive(p,s,year))ids.add(p.id)}));list=list.filter(s=>ids.has(s.id));
  }else if(!allExpanded&&statusFilter==='all')list=list.filter(s=>overviewIds.includes(s.id));
 }
 const result=applyDisclosure(graphSystems,list,{expanded:expandedNodes,collapsed:collapsedNodes,year,influence:!!branchRoot&&includeInfluence});
 visibleGraphIds=result.visibleIds;return result.nodes;
}
function layout(list){
 positions={};graphIsOverview=statusFilter==='all'&&!branchRoot&&activeFamily==='all'&&!allExpanded&&list.every(s=>overviewPositions[s.id]);
 if(graphIsOverview){graphW=1120;graphH=710;graphRanks=new Map();for(const s of list){const [x,y]=overviewPositions[s.id];positions[s.id]={x,y}}return;}
 const selectedIds=new Set(list.map(s=>s.id));
 const nodes=list.map(s=>({...s,parents:visibleParents(s,selectedIds).filter(p=>!branchRoot||includeInfluence||p.type!=='influence')}));
 const result=layoutTree(nodes,branchRoot,branchSelection?.generation);positions=result.positions;graphW=result.width;graphH=result.height;graphRanks=result.ranks;
}
function discloseNode(id,action){
 if(!byId[id])return;stopPlay();systemPreview?.hide();
 if(action==='collapse')collapsedNodes.add(id);else{expandedNodes.add(id);collapsedNodes.delete(id);}
 renderGraph(false,{anchor:id,action});
 const control=$(`.node-expand[data-disclosure="${id}"][data-disclosure-action="${action==='collapse'?'expand':'collapse'}"]`)||$(`.node[data-system="${id}"]`);
 control?.focus({preventScroll:true});
 const name=byId[id].name;$('#graph-status').textContent=`${name} 的后续分支已${action==='collapse'?'收拢':'展开'}，当前显示 ${visibleGraphIds.size} 个系统。`;
}
function nodeControls(system){
 const info=readDisclosure?readDisclosure(system.id):disclosureInfo(system.id,graphIndex,visibleGraphIds,{collapsed:collapsedNodes,year,influence:!!branchRoot&&includeInfluence});
 const controls=[];
 if(info.canCollapse)controls.push({action:'collapse',label:`收拢 ${system.name} 的 ${info.visibleDescendantCount} 个后继`,mark:'−'});
 if(info.canExpand)controls.push({action:'expand',label:`展开 ${system.name} 的 ${info.hiddenDirectCount} 个直接后继`,mark:'+'});
 return controls.map((c,i)=>`<g class="node-expand node-${c.action}" data-disclosure="${esc(system.id)}" data-disclosure-action="${c.action}" role="button" tabindex="0" aria-label="${esc(c.label)}" aria-expanded="${c.action==='collapse'}" transform="translate(${164+i*25},24)"><rect class="disclosure-hit" x="-12" y="-17" width="25" height="34" rx="12" fill="transparent"/><circle r="10"/><text y="4" text-anchor="middle">${c.mark}</text><title>${esc(c.label)}</title></g>`).join('');
}
function animateDisclosure(oldPositions,oldCam,anchor,oldEdges,exitingNodes,action){
 const graphContent=$('#world'),old=oldPositions[anchor],current=positions[anchor];
 if(!old||!current)return;
 cam.x=oldCam.x+(old.x-current.x)*cam.s;cam.y=oldCam.y+(old.y-current.y)*cam.s;targetCam={...cam};transform();
 const newIds=Object.keys(positions).filter(id=>!oldPositions[id]);
 if(!reduceMotion()){
  const shift={x:(oldCam.x-cam.x)/cam.s,y:(oldCam.y-cam.y)/cam.s};
  for(const cluster of graphContent.querySelectorAll('.node-cluster')){
   const id=cluster.dataset.nodeId,p=positions[id],before=oldPositions[id]||old;
   cluster.animate([{transform:`translate(${before.x+shift.x-74}px,${before.y+shift.y-24}px)`,opacity:oldPositions[id]?1:0},{transform:`translate(${p.x-74}px,${p.y-24}px)`,opacity:1}],{duration:400,easing:motionEase});
  }
  const edges=graphContent.querySelector('.edges');edges?.animate([{opacity:0},{opacity:1}],{duration:280,delay:90,easing:'ease-out',fill:'backwards'});
  if(oldEdges){oldEdges.classList.add('edge-ghost');oldEdges.setAttribute('aria-hidden','true');oldEdges.setAttribute('transform',`translate(${shift.x},${shift.y})`);oldEdges.querySelectorAll('[tabindex]').forEach(el=>el.removeAttribute('tabindex'));graphContent.prepend(oldEdges);const fade=oldEdges.animate([{opacity:.55},{opacity:0}],{duration:180,easing:'ease-out'});fade.onfinish=()=>oldEdges.remove();}
  if(exitingNodes?.length){
   const ghostLayer=document.createElementNS('http://www.w3.org/2000/svg','g');
   ghostLayer.setAttribute('class','edge-ghost');ghostLayer.setAttribute('aria-hidden','true');
   for(const {node,pos} of exitingNodes){
    node.querySelectorAll('[tabindex]').forEach(el=>el.removeAttribute('tabindex'));
    ghostLayer.appendChild(node);
    const sx=pos.x+shift.x-74,sy=pos.y+shift.y-24;
    const tx=sx+(current.x-74-sx)*.35,ty=sy+(current.y-24-sy)*.35;
    node.animate([{transform:`translate(${sx}px,${sy}px)`,opacity:.85},{transform:`translate(${tx}px,${ty}px)`,opacity:0}],{duration:210,easing:'ease-in',fill:'forwards'});
   }
   graphContent.appendChild(ghostLayer);
   setTimeout(()=>ghostLayer.remove(),230);
  }
 }
 if(action==='expand'&&newIds.length&&graphSize.width&&graphSize.height){
  const padX=48,padY=48,ax=current.x*cam.s+cam.x,ay=current.y*cam.s+cam.y;
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  for(const id of newIds){const p=positions[id];minX=Math.min(minX,(p.x-74)*cam.s+cam.x);maxX=Math.max(maxX,(p.x+94)*cam.s+cam.x);minY=Math.min(minY,(p.y-24)*cam.s+cam.y);maxY=Math.max(maxY,(p.y+24)*cam.s+cam.y);}
  let panX=0,panY=0;
  if(maxX>graphSize.width-padX)panX=Math.max((graphSize.width-padX)-maxX,96-ax);
  else if(minX<padX)panX=Math.min(padX-minX,(graphSize.width-96)-ax);
  if(maxY>graphSize.height-padY)panY=Math.max((graphSize.height-padY)-maxY,64-ay);
  else if(minY<padY)panY=Math.min(padY-minY,(graphSize.height-64)-ay);
  if((ax<96&&panX<0)||(ax>graphSize.width-96&&panX>0))panX=0;
  if((ay<64&&panY<0)||(ay>graphSize.height-64&&panY>0))panY=0;
  if(Math.hypot(panX,panY)>12){targetCam={...cam,x:cam.x+panX,y:cam.y+panY};animateCam();}
 }
}
function openBranch(id,push=true){if(!byId[id])return;if(!matchesActivity(byId[id],statusFilter)){statusFilter='all';refreshGraphDataset();syncActivityControls();}resetDisclosure();stopPlay();closeDetail(false);branchRoot=id;if(year<byId[id].year){year=2026;$('#year-range').value=year;$('#year-value').textContent=t('全部年代');refreshGraphDataset();updateEraScrubber(false);}if(!branchCounts(id).lineage&&branchCounts(id).influence){includeInfluence=true;$('#branch-influence').checked=true;}activeFamily='all';allExpanded=false;setView('tree');initFamilies();initBranchControls();renderGraph();if(push)history.pushState(null,'',`#branch/${id}/${branchDepth}`);}
function activateBranch(b){if(b.dataset.expandAll){branchDepth=0;includeInfluence=b.dataset.influence==='true';$('#branch-depth').value='0';$('#branch-influence').checked=includeInfluence;}openBranch(b.dataset.branch);}
function clearBranch(){resetDisclosure();branchRoot=null;branchSelection=null;allExpanded=false;activeFamily='all';history.replaceState(null,'',location.pathname+location.search);initFamilies();initBranchControls();renderGraph();}
function renderMinimap(){const visible=!graphIsOverview;$('#minimap').hidden=!visible;if(!visible)return;const svg=$('#minimap-svg');svg.setAttribute('viewBox',`0 0 ${graphW} ${graphH}`);svg.innerHTML=Object.entries(positions).map(([id,p])=>`<rect x="${p.x-50}" y="${p.y-10}" width="100" height="20" rx="5" fill="${families[byId[id].family]?.color||'#aaa'}" opacity="${id===branchRoot?'1':'.5'}"/>`).join('')+'<rect id="minimap-view" fill="#b5ef8318" stroke="#b5ef83" vector-effect="non-scaling-stroke" stroke-width="1.3"/>';updateMinimap();}
function updateMinimap(){const box=$('#minimap-view');if(!box)return;box.setAttribute('x',-cam.x/cam.s);box.setAttribute('y',-cam.y/cam.s);box.setAttribute('width',graphSize.width/cam.s);box.setAttribute('height',graphSize.height/cam.s);}
function edgePath(a,b){const d=b.x-a.x;const start={x:a.x+74,y:a.y};const end={x:b.x-74,y:b.y};if(d>145)return `M${start.x},${start.y} C${start.x+d*.36},${start.y} ${end.x-d*.36},${end.y} ${end.x},${end.y}`;return `M${a.x},${a.y+23} C${a.x},${a.y+55} ${b.x},${b.y-55} ${b.x},${b.y-23}`}
function visibleParents(s,visibleIds=new Set(Object.keys(positions))){
 const out=[];function walk(p,via=[],seen=new Set([s.id]),kind=p.type){if(seen.has(p.id)||!byId[p.id]||!edgeActive(p,s,year)||(branchRoot&&!includeInfluence&&p.type==='influence'))return;const type=kind==='influence'||p.type==='influence'?'influence':kind==='kernel'||p.type==='kernel'?'kernel':'lineage';if(visibleIds.has(p.id)){out.push({...p,type,via:[...(p.via||[]),...via]});return}if(!branchRoot&&activeFamily==='all'&&!allExpanded){const next=new Set([...seen,p.id]);for(const pp of (graphById[p.id]||byId[p.id]).parents||[])walk(pp,[p.id,...via],next,type)}}for(const p of s.parents||[])walk(p);return out.filter((p,i)=>out.findIndex(x=>x.id===p.id&&x.type===p.type)===i)
}
function clearGraphTrace(){
 if(edgesContainer)edgesContainer.classList.remove('has-trace');
 $('#world')?.classList.remove('has-node-trace');
 for(const edge of activeTracedEdges)edge.classList.remove('traced');
 for(const cluster of activeTracedNodes)cluster.classList.remove('traced-node');
 activeTracedEdges=[];activeTracedNodes=[];
}
function renderGraph(refit=true,options={}){systemPreview?.hide();stopGraphMotion();const oldPositions=positions,oldCam={...cam};const oldEdges=options.anchor?$('#world > .edges:not(.edge-ghost)')?.cloneNode(true):null;const prevClusters=options.anchor&&options.action==='collapse'&&!reduceMotion()?new Map([...$('#world').querySelectorAll(':scope > .node-cluster')].map(el=>[el.dataset.nodeId,el])):null;const list=getGraphNodes();const exitingNodes=prevClusters?[...prevClusters.entries()].filter(([id])=>!visibleGraphIds.has(id)&&oldPositions[id]).map(([id,el])=>({node:el.cloneNode(true),pos:oldPositions[id]})):null;layout(list);readDisclosure=createDisclosureReader(graphIndex,visibleGraphIds,{collapsed:collapsedNodes,year,influence:!!branchRoot&&includeInfluence});let html='';if(graphIsOverview){html+=`<text class="era-text" x="40" y="680">EARLY COMPUTING</text><text class="era-text" x="450" y="680">IDEAS BRANCH OUT</text><text class="era-text" x="860" y="680">OUR DIGITAL WORLD</text>`}
 let edges='';for(const s of list){for(const p of visibleParents(s)){const a=positions[p.id],b=positions[s.id];if(a){const via=p.via.length?(getLanguage()==='en'?' · via ':' · 经由 ')+p.via.map(id=>byId[id].name).join(getLanguage()==='en'?', ':'、'):'';const ec=families[s.family]?.color||'#aaa';edges+=`<path class="edge ${esc(p.type)}" data-from="${esc(p.id)}" data-to="${esc(s.id)}" d="${edgePath(a,b)}" stroke="${ec}" style="--edge-color:${ec}"><title>${esc(byId[p.id].name)} → ${esc(s.name)} · ${esc(relationNames[p.type])}${esc(via)} · ${esc(p.note||'')}</title></path>`;if(p.via.length)edges+=`<text class="bridge-label" data-branch="${esc(p.id)}" data-expand-all="true" data-influence="${p.type==='influence'}" role="button" tabindex="0" aria-label="展开 ${esc(byId[p.id].name)} 的中间分支" x="${(a.x+b.x)/2}" y="${(a.y+b.y)/2-8}" text-anchor="middle">经 ${p.via.length} 个中间节点</text>`}}}
 html+=`<g class="edges">${edges}</g>`;
 if(showEvents&&graphIsOverview){const annotations=[{x:400,y:365,year:1983},{x:715,y:365,year:1991},{x:890,y:568,year:1998}];for(const p of annotations){const e=events.find(e=>e.year===p.year);if(e&&e.year<=year)html+=`<g class="graph-event" data-event="${esc(e.id)}" role="button" tabindex="0" aria-label="${esc(e.title)}"><path d="M${p.x},${p.y-5} l5,5 -5,5 -5,-5 Z"/><text x="${p.x+12}" y="${p.y+4}">${p.year} · ${esc(p.year===1983?'GNU 项目宣布':p.year===1991?'Linux 诞生':'开源成为一种运动')}</text></g>`}}
 if(branchRoot&&list.length){const ranks=[...new Set(graphRanks.values())].sort((a,b)=>a-b);for(const rank of ranks)html+=`<text class="generation-label" x="${115+rank*240}" y="32" text-anchor="middle">${rank===0?'起点 / 来源':'分支层级 '+rank}</text>`;}
 html+=list.map(s=>{const p=positions[s.id],l=logos[s.id],label=graphLabel(s),c=families[s.family]?.color||'#aaa';const mono=s.name.replace(/[^a-zA-Z0-9]/g,'').slice(0,2).toUpperCase()||'OS';return `<g class="node-cluster" data-node-id="${esc(s.id)}" transform="translate(${p.x-74},${p.y-24})"><g class="node ${selected===s.id||branchRoot===s.id?'selected':''} ${branchSelection?.ancestors.has(s.id)?'ancestor-node':''}" role="button" tabindex="0" data-system="${esc(s.id)}" aria-label="${esc(s.name)}，${s.year}年，查看详情" style="--node-color:${c}"><rect class="node-bg" width="148" height="48" rx="9"/><rect class="node-accent-bar" x="1" y="9" width="2.5" height="30" rx="1.25" fill="${c}"/>${s.activity==='active'||s.activity==='inactive'?`<circle class="node-activity ${s.activity}" cx="139" cy="8" r="3"><title>${s.activity==='active'?'活跃':'不活跃'}</title></circle>`:''}<g class="node-logo-hit" data-preview-system="${esc(s.id)}"><rect x="6" y="7" width="32" height="34" rx="8" fill="transparent"/>${l?`${l.needsLightPlate?'<rect class="node-logo-plate" x="9" y="11" width="26" height="26" rx="6"/>':''}<image class="node-logo" href="${esc(l.file)}" x="12" y="14" width="20" height="20" />`:`<rect class="node-monogram-ring" x="9" y="11" width="26" height="26" rx="7"/><text x="22" y="28" text-anchor="middle" class="node-initial">${esc(mono)}</text>`}</g><text class="node-label" x="41" y="23" style="font-size:${label.size}px">${esc(label.label)}</text><text class="node-year" x="41" y="38">${s.year} · ${esc(getLanguage()==='en'?(s.kind.length>13?s.kind.slice(0,12)+'…':s.kind):(s.kind.length>5?s.kind.slice(0,4)+'…':s.kind))}</text></g>${nodeControls(s)}</g>`}).join('');
 const graphContent=$('#world');graphContent.getAnimations().forEach(a=>a.cancel());graphContent.classList.remove('has-node-trace');graphContent.innerHTML=html;
 edgesContainer=graphContent.querySelector('.edges');edgesByNode=new Map();neighborsByNode=new Map();nodesById=new Map();activeTracedEdges=[];activeTracedNodes=[];
 for(const cluster of graphContent.querySelectorAll('.node-cluster'))nodesById.set(cluster.dataset.nodeId,cluster);
 if(edgesContainer){for(const edge of edgesContainer.querySelectorAll('.edge')){const from=edge.dataset.from,to=edge.dataset.to;if(!edgesByNode.has(from))edgesByNode.set(from,[]);if(!edgesByNode.has(to))edgesByNode.set(to,[]);edgesByNode.get(from).push(edge);edgesByNode.get(to).push(edge);if(!neighborsByNode.has(from))neighborsByNode.set(from,new Set());if(!neighborsByNode.has(to))neighborsByNode.set(to,new Set());neighborsByNode.get(from).add(to);neighborsByNode.get(to).add(from);}}
 if(options.anchor)animateDisclosure(oldPositions,oldCam,options.anchor,oldEdges,exitingNodes,options.action);
 else if(options.highlightNew){if(!reduceMotion()&&view==='tree'){for(const [id,cluster]of nodesById){if(!oldPositions[id]){const inner=cluster.querySelector('.node');if(inner){inner.style.transformOrigin='74px 24px';inner.animate([{opacity:0,transform:'scale(.9)'},{opacity:1,transform:'scale(1)'}],{duration:300,easing:motionEase});}else cluster.animate([{opacity:0},{opacity:1}],{duration:240,easing:'ease-out'});}}}}
 else if(!options.silent&&!reduceMotion()&&view==='tree')graphContent.animate([{opacity:.15},{opacity:1}],{duration:240,easing:'ease-out'});
 $('#visible-count').textContent=`${list.length} NODES`;$('#map-title').textContent=branchRoot?`${byId[branchRoot].name} 的分支`:activeFamily==='all'?'操作系统的生命之树':families[activeFamily].name;const captionWrap=$('.map-caption');if(captionWrap)captionWrap.hidden=list.length>0;if(!list.length)$('#map-caption').textContent=t('没有符合当前筛选的系统');$('#expand-map').textContent=allExpanded?'返回主干视图':'展开全部系统';$('#expand-map').hidden=activeFamily!=='all'||!!branchRoot||statusFilter!=='all';$('#show-events').closest('.switch-label').hidden=!graphIsOverview;$('#branch-context').hidden=!branchRoot;if(branchRoot){$('#branch-heading').textContent=byId[branchRoot].name;$('#branch-summary').textContent=`${branchSelection.total} 个可追踪后继 · 当前显示 ${Math.max(0,list.length-branchSelection.ancestors.size-(list.length?1:0))} 个 · 来源节点以淡色标示`;}renderMinimap();if(refit)requestAnimationFrame(()=>fitGraph())}
function transform(){systemPreview?.hide();$('#world').setAttribute('transform',`translate(${cam.x},${cam.y}) scale(${cam.s})`);const text=Math.round(cam.s*100)+'%';if(text!==lastZoomText){$('#zoom-value').textContent=text;lastZoomText=text;}updateMinimap();}
function animateCam(){if(frame)return;if(reduceMotion()){cam={...targetCam};transform();return;}let previous=performance.now();const tick=now=>{const dt=Math.min(40,Math.max(1,now-previous));previous=now;const blend=1-Math.exp(-dt/78);let delta=0;for(const k of ['x','y','s']){const d=targetCam[k]-cam[k];cam[k]+=d*blend;delta+=Math.abs(d)*(k==='s'?100:1);}transform();if(delta>.09&&view==='tree')frame=requestAnimationFrame(tick);else{cam={...targetCam};transform();frame=null;}};frame=requestAnimationFrame(tick);}

function fitGraph(showWhole=false){if(view!=='tree')return;if(graphMomentum)cancelAnimationFrame(graphMomentum);graphMomentum=null;const r=$('#graph-viewport').getBoundingClientRect();if(!r.width)return;graphSize={width:r.width,height:r.height};const detailed=!graphIsOverview;let s=Math.min((r.width-45)/graphW,(r.height-75)/graphH,1.1);if(detailed&&!showWhole){s=Math.max(.78,Math.min(s,1));const defaults={linux:'linux',bsd:'bsd',unix:'unix',windows:'windowsnt',apple:'nextstep',mobile:'android',early:'os360',embedded:'freertos',independent:'cpm'};const anchor=positions[branchRoot||defaults[activeFamily]]||Object.values(positions)[0]||{x:115,y:90};targetCam={s,x:branchRoot&&r.width>700?35:Math.min(r.width*.28,200)-anchor.x*s,y:(r.width<600?170:r.height/2)-anchor.y*s};}else{if(!showWhole&&r.width<900)s=Math.max(s,.88);targetCam={s,x:!showWhole&&r.width<900?20:(r.width-graphW*s)/2,y:!showWhole&&r.width<900?35:(r.height-graphH*s)/2+5};}animateCam()}
function zoom(factor,px,py){if(graphMomentum)cancelAnimationFrame(graphMomentum);graphMomentum=null;const r=$('#graph-viewport').getBoundingClientRect();px??=r.width/2;py??=r.height/2;const s=Math.max(.18,Math.min(2.8,targetCam.s*factor)),ratio=s/targetCam.s;targetCam={s,x:px-(px-targetCam.x)*ratio,y:py-(py-targetCam.y)*ratio};animateCam()}
function setFamily(id){resetDisclosure();branchRoot=null;activeFamily=id;history.replaceState(null,'',location.pathname+location.search);initFamilies();initBranchControls();renderGraph();}
function setYear(v,{skipBranchControls=false,highlightNew=true,showBubble=false}={}){year=Math.max(firstYear,Math.min(2026,+v));refreshGraphDataset();if(!skipBranchControls)initBranchControls();$('#year-range').value=year;$('#year-value').textContent=year===2026?t('全部年代'):year;renderGraph(false,{silent:true,highlightNew});updateEraScrubber(showBubble);}
function startPlayLoop(){clearInterval(playTimer);playTimer=setInterval(()=>{setYear(Math.min(year+1,2026),{skipBranchControls:true,highlightNew:true,showBubble:true});if(year>=2026)stopPlay();},playSpeeds[playSpeedIdx].ms);}
function stopPlay(){if(!playTimer)return;clearInterval(playTimer);playTimer=null;$('#play-history').textContent='▶';$('#play-history').classList.remove('playing');$('#play-history').setAttribute('aria-label',t('播放系统诞生历史'));initBranchControls();updateEraScrubber(false);}
function sourceHTML(items){return `<ul class="source-list">${(items||[]).map(x=>`<li><a href="${esc(safeUrl(x.url))}" target="_blank" rel="noopener noreferrer">${esc(x.title)}</a></li>`).join('')}</ul>`}
function showDrawer(){systemPreview?.hide();chroniclePreview?.hide();closeBranchSearch(true);const detail=$('#detail'),backdrop=$('#drawer-backdrop');const opening=!detail.classList.contains('open');stopGraphMotion();chronicleController?.pause?.();clearTimeout(backdropTimer);backdropAnimation?.cancel();detail.inert=false;backdrop.style.pointerEvents='';backdrop.hidden=false;detail.classList.add('open');document.body.style.overflow='hidden';$('main').inert=true;$('.topbar').inert=true;detail.scrollTop=0;if(opening&&!reduceMotion())backdropAnimation=backdrop.animate([{opacity:0},{opacity:1}],{duration:260,easing:motionEase});enterSurface($('#detail-content'),opening?380:240);$('#detail-close').focus({preventScroll:true});}
function closeDetail(clearHash=true){const detail=$('#detail'),backdrop=$('#drawer-backdrop'),wasOpen=detail.classList.contains('open');detail.classList.remove('open');detail.inert=true;backdrop.style.pointerEvents='none';clearTimeout(backdropTimer);backdropAnimation?.cancel();if(wasOpen&&!reduceMotion()){backdropAnimation=backdrop.animate([{opacity:1},{opacity:0}],{duration:260,easing:'ease-out',fill:'forwards'});backdropTimer=setTimeout(()=>{if(!detail.classList.contains('open'))backdrop.hidden=true;},270);}else backdrop.hidden=true;document.body.style.overflow='';$('main').inert=false;$('.topbar').inert=false;selected=null;if(clearHash)history.replaceState(null,'',branchRoot?`#branch/${branchRoot}/${branchDepth}`:location.pathname+location.search);if(wasOpen&&lastFocus?.isConnected)lastFocus.focus({preventScroll:true});$$('.node.selected').forEach(n=>n.classList.remove('selected'));}

function openSystem(id,push=true){
 const s=byId[id];if(!s)return;stopPlay();if(!$('#detail').classList.contains('open'))lastFocus=document.activeElement;selected=id;
 const f=families[s.family]||families.all;$('#detail').setAttribute('aria-label',s.name+' 详情');$('#detail').style.setProperty('--detail-color',f.color);$('#detail').style.setProperty('--card-color',f.color);
 const parents=(s.parents||[]).filter(p=>byId[p.id]);const children=systems.filter(x=>(x.parents||[]).some(p=>p.id===id));const related=events.filter(e=>e.related?.includes(id));
 const facts=[['最初起点',s.year],['维护状态',s.activity==='active'?'活跃':s.activity==='inactive'?'不活跃':''],['存续时间',s.endYear?`${s.year}–${s.endYear}${s.endMeaning?' · '+s.endMeaning:''}`:''],['诞生地区',s.origin],['开发者 / 社区',s.developer],['许可证 / 模式',s.license]];
 const renames=(s.renames||[]).map(r=>typeof r==='string'?r:[r.at||r.year,r.name].filter(Boolean).join(' · '));
 const website=safeUrl(s.website),hasWebsite=website!=='#',hasBranch=children.length>0;
 const branchBtn=hasBranch?`<button class="${hasWebsite?'subtle-button':'primary-button'}" data-branch="${esc(s.id)}">展开此分支</button>`:'';
 const locateBtn=`<button class="${!hasWebsite&&!hasBranch?'primary-button':'subtle-button'}" data-locate="${esc(s.id)}">在谱系中定位</button>`;
 $('#detail-content').innerHTML=`${logoHTML(s,'detail-logo')}<div class="detail-kicker">${esc(f.name)} · ${esc(s.kind)}</div><h2>${esc(s.name)}</h2><p class="detail-subtitle">${esc(s.summary)}</p><dl class="detail-facts">${facts.filter(([,v])=>v).map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>${renames.length?`<div class="detail-renames"><span>历史名称</span><p>${renames.map(esc).join(' → ')}</p></div>`:''}<h3>它的故事</h3><p class="detail-body">${esc(s.description)}</p>${s.features?.length?`<ul class="feature-list">${s.features.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}<div class="detail-actions">${hasWebsite?`<a class="primary-button" href="${esc(website)}" target="_blank" rel="noopener noreferrer">${esc(s.websiteLabel||'访问官方网站')}</a>`:''}${branchBtn}${locateBtn}<button class="subtle-button" id="copy-link">复制链接</button></div>${parents.length?`<h3>从哪里来</h3>${parents.map(p=>`<button class="relation-button" data-system="${esc(p.id)}"><strong>${esc(byId[p.id].name)}</strong><small>${esc(relationNames[p.type]||p.type)}${p.note?' · '+esc(p.note):''}</small></button>`).join('')}`:''}${children.length?`<h3>延伸出的分支与关联</h3>${children.map(c=>{const p=c.parents.find(p=>p.id===id);return `<button class="relation-button" data-system="${esc(c.id)}"><strong>${esc(c.name)} <small>${c.year}</small></strong><small>${esc(relationNames[p.type])}${p.note?' · '+esc(p.note):''}</small></button>`}).join('')}`:''}${related.length?`<h3>历史现场</h3>${related.map(e=>`<button class="relation-button" data-event="${esc(e.id)}"><strong>${e.year} · ${esc(e.title)}</strong><small>${esc(e.summary)}</small></button>`).join('')}`:''}${s.sources?.length?`<h3>继续阅读 · 参考资料</h3>${sourceHTML(s.sources)}`:''}`;
 localizeUI($('#detail-content'));if(push)history.pushState(null,'',`#system/${id}`);showDrawer();$$('.node').forEach(n=>n.classList.toggle('selected',n.dataset.system===id));
}
function openEvent(id,push=true){const e=events.find(e=>e.id===id);if(!e)return;stopPlay();if(!$('#detail').classList.contains('open'))lastFocus=document.activeElement;selected=null;$('#detail').setAttribute('aria-label',e.title+' 事件详情');$('#detail').style.setProperty('--detail-color','#b5ef83');$('#detail-content').innerHTML=`<div class="detail-logo">${icon('clock')}</div><div class="detail-kicker">${t('历史现场')} · ${esc(t(e.category))}</div><h2>${e.year}</h2><h2 style="font-size:27px;line-height:1.5">${esc(e.title)}</h2><p class="detail-subtitle">${esc(e.summary)}</p><div class="detail-body">${esc(e.description)}</div><h3>相关系统与项目</h3>${(e.related||[]).filter(id=>byId[id]).map(id=>`<button class="relation-button" data-system="${id}"><strong>${esc(byId[id].name)}</strong><small>${esc(byId[id].summary)}</small></button>`).join('')||'<p class="detail-body">这是一场影响整个计算生态的变革。</p>'}<h3>回到历史原文</h3>${sourceHTML(e.sources)}`;localizeUI($('#detail-content'));if(push)history.pushState(null,'',`#event/${id}`);showDrawer()}
function locate(id){resetDisclosure();const s=byId[id];if(!s)return;if(!matchesActivity(s,statusFilter)){statusFilter='all';syncActivityControls();}branchRoot=null;closeDetail();year=2026;$('#year-range').value=2026;$('#year-value').textContent=t('全部年代');refreshGraphDataset();updateEraScrubber(false);activeFamily=s.family;setView('tree');initFamilies();initBranchControls();renderGraph(false);requestAnimationFrame(()=>{const p=positions[id],r=$('#graph-viewport').getBoundingClientRect();if(r.width&&r.height)graphSize={width:r.width,height:r.height};if(p){targetCam={s:1.25,x:r.width/2-p.x*1.25,y:r.height/2-p.y*1.25};animateCam();$(`[data-system="${id}"].node`)?.classList.add('selected');toast(t(`已定位 ${s.name}`));}});}
let chronicleController;
function renderTimeline(){if(!systems.length)return;if(!chronicleController)chronicleController=createChronicle({root:$('#chronicle'),systems,events,families,logoHTML,esc,matchesFamily,onHidePreview:()=>chroniclePreview?.hide()});else chronicleController.show();}
function searchable(s,q){return [s._search,s.name,s.summary,s.description,s.developer,s.origin,s.kind,s.family].join(' ').toLowerCase().includes(q)}
function animateDirectory(cards){if(reduceMotion()||view!=='directory')return;const pool=(cards||$$('#directory .system-card')).slice(0,16),height=window.innerHeight;const visible=pool.filter(card=>{const r=card.getBoundingClientRect();return r.bottom>0&&r.top<height;});visible.forEach((card,i)=>card.animate([{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'translateY(0)'}],{duration:320,delay:Math.min(i*18,110),easing:motionEase,fill:'backwards'}));}
function directoryCardHTML(s){return `<button class="system-card" data-system="${esc(s.id)}" style="--card-color:${families[s.family]?.color||'#b5ef83'}"><div class="card-head">${logoHTML(s)}<span>${s.year}${s.endYear?`–${s.endYear}`:''}${s.activity==='active'||s.activity==='inactive'?` <i class="status-dot ${s.activity}" title="${s.activity==='active'?'活跃':'不活跃'}"></i>`:''}</span></div><h3>${esc(s.name)}</h3><span class="card-kind">${esc(s.kind)} · ${esc(families[s.family]?.name)}</span><p>${esc(s.summary)}</p>${s.origin||s.developer?`<div class="card-foot">${[s.origin,s.developer].filter(Boolean).map(esc).join(' · ')}</div>`:''}</button>`;}
function renderDirectory(append=false){
 const q=$('#directory-query').value.trim().toLowerCase(),sort=$('#directory-sort').value;const signature=[q,sort,directoryFamily].join('|');const prevLimit=directoryLimit;
 if(signature!==directorySignature){directoryLimit=60;directorySignature=signature;append=false;}
 if(!append||!directoryList.length){
  directoryList=systems.filter(s=>(directoryFamily==='all'||matchesFamily(s,directoryFamily))&&searchable(s,q));
  directoryList.sort(sort==='name'?(a,b)=>a.name.localeCompare(b.name):(a,b)=>a.year-b.year||a.name.localeCompare(b.name));
 }
 const list=directoryList;
 $('#directory-count').textContent=`找到 ${list.length} 个系统与项目`;$$('[data-dir-family]').forEach(b=>b.classList.toggle('active',b.dataset.dirFamily===directoryFamily));
 const container=$('#directory');
 if(append&&prevLimit<list.length){
  const start=container.children.length;
  const chunk=list.slice(start,directoryLimit).map(directoryCardHTML).join('');
  if(chunk){container.insertAdjacentHTML('beforeend',chunk);const added=[...container.children].slice(start);if(getLanguage()==='en')added.forEach(node=>localizeUI(node));animateDirectory(added);}
 }else{
  container.innerHTML=list.slice(0,directoryLimit).map(directoryCardHTML).join('')||'<div class="empty-state">没有找到匹配的系统，试试其他名称或关键词。</div>';
  localizeUI($('#directory-view'));animateDirectory();
 }
 $('#directory-progress').textContent=list.length?`已显示 ${Math.min(directoryLimit,list.length)} / ${list.length}`:'';$('#directory-more').hidden=directoryLimit>=list.length;
 if(append)localizeUI($('.directory-pagination'));
}
$('#directory-more').onclick=()=>{directoryLimit+=60;renderDirectory(true);};
function searchRank(s,q){const name=s.name.toLowerCase();if(name===q)return 0;if((s.aliases||[]).some(a=>String(a).toLowerCase()===q))return 1;if(name.startsWith(q))return 2;if(name.includes(q))return 3;return 4;}
function updateSearchSelection(index,scroll=true){const items=$$('#search-results .search-result');if(!items.length){searchActiveIndex=-1;return;}searchActiveIndex=((index%items.length)+items.length)%items.length;items.forEach((item,i)=>{const active=i===searchActiveIndex;item.classList.toggle('active',active);item.setAttribute('aria-selected',String(active));});if(scroll)items[searchActiveIndex]?.scrollIntoView({block:'nearest'});}
function renderSearch(){const q=$('#global-search').value.trim().toLowerCase();const list=systems.filter(s=>q?searchable(s,q):['unix','linux','windowsnt','macos','freebsd','android'].includes(s.id)).sort((a,b)=>q?searchRank(a,q)-searchRank(b,q):0).slice(0,30);const es=q?events.filter(e=>[e._search,e.title,e.summary,e.description,e.year].join(' ').toLowerCase().includes(q)).slice(0,8):[];$('#search-results').innerHTML=list.map(s=>`<button class="search-result" data-search-system="${s.id}"><div><strong>${esc(s.name)}</strong><p>${esc(s.summary)}</p></div><span>${s.year}</span></button>`).join('')+es.map(e=>`<button class="search-result" data-search-event="${e.id}"><div><strong>${esc(e.title)}</strong><p>历史事件 · ${esc(e.category)}</p></div><span>${e.year}</span></button>`).join('')||'<div class="empty-state">尚未收录该关键词。换个名称再试试。</div>';updateSearchSelection(0,false);}
function openSearch(){systemPreview?.hide();chroniclePreview?.hide();$('#search-dialog').showModal();$('#global-search').value='';renderSearch();$('#global-search').focus()}
function route(){const [type,id,depth]=location.hash.slice(1).split('/');if(type==='branch'&&byId[id]){branchDepth=['0','1','2','3'].includes(depth)?+depth:0;$('#branch-depth').value=branchDepth;openBranch(id,false);}else if(type==='system'&&byId[id])openSystem(id,false);else if(type==='event'&&events.some(e=>e.id===id))openEvent(id,false);else{closeDetail(false);if(branchRoot)clearBranch();}}
document.addEventListener('click',e=>{const b=e.target.closest('button,[data-system],[data-event],[data-branch],[data-disclosure]');if(!b)return;if(b.dataset.jumpYear){stopPlay();setYear(+b.dataset.jumpYear,{highlightNew:true,showBubble:true});return;}if(b.dataset.activity){setActivity(b.dataset.activity);return;}if(b.dataset.disclosure){discloseNode(b.dataset.disclosure,b.dataset.disclosureAction);return;}if(b.dataset.branch)activateBranch(b);if(b.dataset.view)setView(b.dataset.view);if(b.dataset.family)setFamily(b.dataset.family);if(b.dataset.system)openSystem(b.dataset.system);if(b.dataset.event)openEvent(b.dataset.event);if(b.dataset.locate)locate(b.dataset.locate);if(b.dataset.dirFamily){directoryFamily=b.dataset.dirFamily;renderDirectory()}if(b.dataset.searchSystem){$('#search-dialog').close();openSystem(b.dataset.searchSystem)}if(b.dataset.searchEvent){$('#search-dialog').close();openEvent(b.dataset.searchEvent)}});
$('#graph').addEventListener('keydown',e=>{if(e.key==='F2')stopGraphMotion();if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-system],[data-event],[data-branch],[data-disclosure]')){e.preventDefault();if(e.target.dataset.disclosure)discloseNode(e.target.dataset.disclosure,e.target.dataset.disclosureAction);else if(e.target.dataset.branch)activateBranch(e.target);else if(e.target.dataset.system)openSystem(e.target.dataset.system);else openEvent(e.target.dataset.event)}});
let pendingSearchItem=null;
function selectSearchResult(item){if(!item)return;const sys=item.dataset.searchSystem,ev=item.dataset.searchEvent;$('#search-dialog').close();if(sys)openSystem(sys);else if(ev)openEvent(ev);}
$('#search-open')?.addEventListener('click',openSearch);$$('[data-fullscreen-search]').forEach(button=>button.addEventListener('click',openSearch));$('#search-close').onclick=()=>$('#search-dialog').close();$('#global-search').oninput=()=>{pendingSearchItem=null;renderSearch();};
$('#search-dialog').addEventListener('close',()=>{pendingSearchItem=null;});
$('#search-dialog').addEventListener('keydown',e=>{if(e.isComposing)return;const items=$$('#search-results .search-result');if(!items.length)return;if(e.key==='ArrowDown'){e.preventDefault();updateSearchSelection(searchActiveIndex+1);}else if(e.key==='ArrowUp'){e.preventDefault();updateSearchSelection(searchActiveIndex-1);}else if(e.key==='Enter'&&document.activeElement===$('#global-search')){const active=items[searchActiveIndex]||items[0];if(active){e.preventDefault();e.stopPropagation();pendingSearchItem=active;}}});
$('#search-dialog').addEventListener('keyup',e=>{if(e.key==='Enter'&&pendingSearchItem){const active=pendingSearchItem;pendingSearchItem=null;e.preventDefault();e.stopPropagation();selectSearchResult(active);}});
$('#search-results').addEventListener('pointerover',e=>{const item=e.target.closest('.search-result');if(!item)return;const idx=$$('#search-results .search-result').indexOf(item);if(idx>=0&&idx!==searchActiveIndex)updateSearchSelection(idx,false);});
let directoryInputTimer;$('#directory-query').oninput=()=>{clearTimeout(directoryInputTimer);directoryInputTimer=setTimeout(()=>renderDirectory(false),100);};$('#directory-sort').onchange=()=>renderDirectory(false);
$('#detail-close').onclick=()=>closeDetail();$('#drawer-backdrop').onclick=()=>closeDetail();$('#about-open').onclick=()=>$('#about-dialog').showModal();$('.modal-close').onclick=()=>$('#about-dialog').close();$('#browse-all').onclick=()=>{$('#about-dialog').close();setView('directory')};$('.brand').onclick=e=>{e.preventDefault();closeDetail();setView('tree');setFamily('all')};
$('#expand-map').onclick=()=>{resetDisclosure();allExpanded=!allExpanded;renderGraph()};$('#show-events').onchange=e=>{showEvents=e.target.checked;renderGraph(false)};
$('#year-range').addEventListener('pointerdown',()=>$('#era-track-wrap')?.classList.add('scrubbing'));
window.addEventListener('pointerup',()=>$('#era-track-wrap')?.classList.remove('scrubbing'));
$('#year-range').oninput=e=>{stopPlay();setYear(e.target.value,{skipBranchControls:true,highlightNew:true,showBubble:true})};
$('#year-range').onchange=()=>{initBranchControls();$('#era-track-wrap')?.classList.remove('scrubbing');};
$('#era-milestones')?.addEventListener('pointerover',e=>{const pin=e.target.closest('.era-milestone');if(pin)previewEraMilestone(pin);});
$('#era-milestones')?.addEventListener('pointerout',e=>{if(e.target.closest('.era-milestone')&&!playTimer){clearTimeout(eraBubbleTimer);eraBubbleTimer=setTimeout(()=>$('#era-bubble')?.classList.remove('visible'),400);}});
$('#reset-era').onclick=()=>{stopPlay();setYear(2026,{highlightNew:true,showBubble:false})};
$('#play-speed').onclick=()=>{playSpeedIdx=(playSpeedIdx+1)%playSpeeds.length;$('#play-speed').textContent=playSpeeds[playSpeedIdx].label;if(playTimer)startPlayLoop();};
$('#play-history').onclick=()=>{if(playTimer){stopPlay();return}if(year>=2026)setYear(firstYear,{skipBranchControls:true,highlightNew:true,showBubble:true});$('#play-history').textContent='Ⅱ';$('#play-history').classList.add('playing');$('#play-history').setAttribute('aria-label',t('暂停历史播放'));startPlayLoop();};
$('#zoom-in').onclick=()=>zoom(1.25);$('#zoom-out').onclick=()=>zoom(.8);$('#fit').onclick=()=>fitGraph(true);
const vp=$('#graph-viewport');
fullscreenController=createAtlasFullscreen({getView:()=>view,onChange:()=>{viewAnimation?.cancel();systemPreview?.hide();chroniclePreview?.hide();stopGraphMotion();chronicleController?.pause?.();requestAnimationFrame(()=>{if(view==='tree')fitGraph();else if(view==='timeline')chronicleController?.show?.();});}});
function queueGraphTransform(){if(graphPanFrame)return;graphPanFrame=requestAnimationFrame(()=>{graphPanFrame=null;transform();});}
function clearGraphClickSuppression(){clearTimeout(suppressGraphClickTimer);suppressGraphClickTimer=null;suppressGraphClick=false;}
function startPinch(){
 const pts=[...activePointers.values()];if(pts.length<2)return;
 const r=vp.getBoundingClientRect();
 const dx=pts[1].x-pts[0].x,dy=pts[1].y-pts[0].y;
 const midX=(pts[0].x+pts[1].x)/2-r.left,midY=(pts[0].y+pts[1].y)/2-r.top;
 stopGraphMotion();systemPreview?.hide();
 drag=null;vp.classList.remove('dragging');
 pinch={dist:Math.max(10,Math.hypot(dx,dy)),midX,midY,startCam:{...cam}};
}
vp.addEventListener('pointerdown',e=>{
 if(e.button!==0||e.target.closest('.node-expand,.bridge-label,.graph-event,button,.zoom-controls,.minimap'))return;
 activePointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(activePointers.size===2){startPinch();return;}
 if(activePointers.size>2||drag||pinch)return;
 stopGraphMotion();targetCam={...cam};
 drag={x:e.clientX,y:e.clientY,cx:cam.x,cy:cam.y,lastX:e.clientX,lastY:e.clientY,lastTime:performance.now(),vx:0,vy:0,pointer:e.pointerId,captured:false};
 moved=false;
});
vp.addEventListener('pointermove',e=>{
 if(activePointers.has(e.pointerId))activePointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pinch&&activePointers.size>=2){
  const pts=[...activePointers.values()];
  const r=vp.getBoundingClientRect();
  const dist=Math.max(10,Math.hypot(pts[1].x-pts[0].x,pts[1].y-pts[0].y));
  const midX=(pts[0].x+pts[1].x)/2-r.left,midY=(pts[0].y+pts[1].y)/2-r.top;
  const s=Math.max(.18,Math.min(2.8,pinch.startCam.s*(dist/pinch.dist)));
  const ratio=s/pinch.startCam.s;
  cam.s=s;cam.x=midX-(pinch.midX-pinch.startCam.x)*ratio;cam.y=midY-(pinch.midY-pinch.startCam.y)*ratio;
  targetCam={...cam};moved=true;queueGraphTransform();return;
 }
 if(!drag||drag.pointer!==e.pointerId)return;
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 if(!moved&&Math.hypot(dx,dy)<=5)return;
 if(!moved){moved=true;systemPreview?.hide();vp.classList.add('dragging');try{vp.setPointerCapture(e.pointerId);drag.captured=true;}catch{}}
 const now=performance.now(),dt=Math.max(8,now-drag.lastTime);
 drag.vx=drag.vx*.35+(e.clientX-drag.lastX)/dt*.65;drag.vy=drag.vy*.35+(e.clientY-drag.lastY)/dt*.65;
 drag.lastX=e.clientX;drag.lastY=e.clientY;drag.lastTime=now;
 cam.x=drag.cx+dx;cam.y=drag.cy+dy;targetCam={...cam};queueGraphTransform();
});
function endGraphDrag(e){
 activePointers.delete(e.pointerId);
 if(pinch){
  if(activePointers.size<2){pinch=null;suppressGraphClick=true;suppressGraphClickTimer=setTimeout(clearGraphClickSuppression,0);}
  return;
 }
 if(!drag||drag.pointer!==e.pointerId)return;
 const sample=drag;drag=null;vp.classList.remove('dragging');
 if(sample.captured)try{if(vp.hasPointerCapture(sample.pointer))vp.releasePointerCapture(sample.pointer);}catch{}
 if(moved){suppressGraphClick=true;suppressGraphClickTimer=setTimeout(clearGraphClickSuppression,0);}
 if(e.type!=='pointerup'||!moved||reduceMotion()||performance.now()-sample.lastTime>80)return;
 let vx=Math.max(-2.2,Math.min(2.2,sample.vx)),vy=Math.max(-2.2,Math.min(2.2,sample.vy)),previous=performance.now(),started=previous;
 const glide=now=>{const dt=Math.min(32,now-previous);previous=now;vx*=Math.exp(-dt/150);vy*=Math.exp(-dt/150);cam.x+=vx*dt;cam.y+=vy*dt;targetCam={...cam};transform();if(Math.hypot(vx,vy)>.018&&now-started<950&&view==='tree')graphMomentum=requestAnimationFrame(glide);else graphMomentum=null;};
 graphMomentum=requestAnimationFrame(glide);
}
for(const event of ['pointerup','pointercancel','lostpointercapture'])vp.addEventListener(event,endGraphDrag);
vp.addEventListener('click',e=>{if(suppressGraphClick&&e.detail!==0){e.preventDefault();e.stopPropagation();clearGraphClickSuppression();}},true);
window.addEventListener('blur',()=>{activePointers.clear();pinch=null;drag=null;vp.classList.remove('dragging');clearGraphClickSuppression();stopGraphMotion();});
vp.addEventListener('wheel',e=>{
 const isFullscreen=!!document.documentElement.dataset.atlasFullscreen;
 const r=vp.getBoundingClientRect(),px=e.clientX-r.left,py=e.clientY-r.top;
 if(e.ctrlKey||e.metaKey){
  e.preventDefault();
  const isTrackpadPinch=e.ctrlKey&&e.deltaMode===0&&Math.abs(e.deltaY)<40;
  if(isTrackpadPinch){
   stopGraphMotion();systemPreview?.hide();
   const factor=Math.max(.75,Math.min(1.35,Math.exp(-e.deltaY*.013)));
   const s=Math.max(.18,Math.min(2.8,cam.s*factor)),ratio=s/cam.s;
   cam.s=s;cam.x=px-(px-cam.x)*ratio;cam.y=py-(py-cam.y)*ratio;targetCam={...cam};queueGraphTransform();
  }else zoom(Math.exp(-e.deltaY*.0045),px,py);
  return;
 }
 const now=performance.now();
 const pageCantScroll=document.documentElement.scrollHeight<=window.innerHeight+36;
 const looksLikeTrackpad=Math.abs(e.deltaX)>0||(e.deltaMode===0&&(Math.abs(e.deltaY)<48||!Number.isInteger(e.deltaY)));
 if(isFullscreen||looksLikeTrackpad||now<trackpadPanUntil||pageCantScroll){
  e.preventDefault();
  if(looksLikeTrackpad)trackpadPanUntil=now+260;
  stopGraphMotion();systemPreview?.hide();
  const mult=e.deltaMode===1?28:e.deltaMode===2?r.height:1;
  cam.x-=e.deltaX*mult;cam.y-=e.deltaY*mult;targetCam={...cam};queueGraphTransform();
 }
},{passive:false});
vp.addEventListener('gesturestart',e=>{e.preventDefault();stopGraphMotion();systemPreview?.hide();safariGestureScale=e.scale||1;},{passive:false});
vp.addEventListener('gesturechange',e=>{e.preventDefault();const r=vp.getBoundingClientRect(),px=(e.clientX||r.left+r.width/2)-r.left,py=(e.clientY||r.top+r.height/2)-r.top;const next=e.scale||1,factor=Math.max(.75,Math.min(1.35,next/safariGestureScale));safariGestureScale=next;const s=Math.max(.18,Math.min(2.8,cam.s*factor)),ratio=s/cam.s;cam.s=s;cam.x=px-(px-cam.x)*ratio;cam.y=py-(py-cam.y)*ratio;targetCam={...cam};queueGraphTransform();},{passive:false});
vp.addEventListener('gestureend',e=>{e.preventDefault();safariGestureScale=1;},{passive:false});
vp.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key))stopGraphMotion();if(e.key==='+'||e.key==='='){e.preventDefault();zoom(1.2)}else if(e.key==='-'){e.preventDefault();zoom(.8)}else if(e.key==='Home'){e.preventDefault();fitGraph(true)}else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();targetCam.x+=e.key==='ArrowLeft'?60:e.key==='ArrowRight'?-60:0;targetCam.y+=e.key==='ArrowUp'?60:e.key==='ArrowDown'?-60:0;animateCam()}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#detail').classList.contains('open'))closeDetail();if(e.key==='/'&&!['INPUT','TEXTAREA'].includes(document.activeElement.tagName)&&!document.querySelector('dialog[open]')&&!$('#detail').classList.contains('open')){e.preventDefault();openSearch()}if(e.key==='Tab'&&$('#detail').classList.contains('open')){const focusables=[...$('#detail').querySelectorAll('button,a[href],input')].filter(x=>!x.hidden);const first=focusables[0],last=focusables.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}});
document.addEventListener('click',async e=>{if(e.target.id==='copy-link'){try{await navigator.clipboard.writeText(location.href);toast('链接已复制')}catch{toast('复制不可用，可从浏览器地址栏复制当前链接')}}});
for(const dialog of $$('dialog'))dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}});
window.addEventListener('popstate',route);window.addEventListener('resize',()=>{updateNav();clearTimeout(window.resizeTimer);window.resizeTimer=setTimeout(fitGraph,160)});new ResizeObserver(entries=>{const r=entries[0].contentRect;if(r.width&&r.height)graphSize={width:r.width,height:r.height};}).observe(vp);new ResizeObserver(updateNav).observe($('.main-nav'));requestAnimationFrame(updateNav);
$('#sidebar-toggle')?.addEventListener('click',toggleSidebar);
const branchSearchInput=$('#branch-search'),branchResultsEl=$('#branch-results');
branchSearchInput?.addEventListener('focus',()=>{systemPreview?.hide();if(branchRoot&&branchSearchInput.value===byId[branchRoot]?.name)branchSearchInput.select();renderBranchResults();});
branchSearchInput?.addEventListener('input',()=>renderBranchResults());
branchSearchInput?.addEventListener('keydown',e=>{
 if(e.isComposing)return;
 const items=$$('#branch-results .branch-result');
 if(e.key==='ArrowDown'){e.preventDefault();if(!branchSearchOpen)renderBranchResults();else updateBranchSearchSelection(branchSearchIndex+1);}
 else if(e.key==='ArrowUp'){e.preventDefault();if(!branchSearchOpen)renderBranchResults();else updateBranchSearchSelection(branchSearchIndex-1);}
 else if(e.key==='Enter'){e.preventDefault();const active=items[branchSearchIndex]||items[0];if(active)activateBranchResult(active);}
 else if(e.key==='Escape'){e.preventDefault();closeBranchSearch(true);branchSearchInput.blur();}
});
branchResultsEl?.addEventListener('pointerover',e=>{const item=e.target.closest('.branch-result');if(!item)return;const idx=$$('#branch-results .branch-result').indexOf(item);if(idx>=0&&idx!==branchSearchIndex)updateBranchSearchSelection(idx,false);});
branchResultsEl?.addEventListener('click',e=>{
 const detailBtn=e.target.closest('[data-branch-detail]');
 if(detailBtn){e.stopPropagation();const id=detailBtn.dataset.branchDetail;closeBranchSearch(true);if(id)openSystem(id);return;}
 const item=e.target.closest('.branch-result');
 if(item)activateBranchResult(item);
});
$('#branch-search-clear')?.addEventListener('click',()=>{
 if(branchSearchInput)branchSearchInput.value='';
 if(branchRoot)clearBranch();
 else syncBranchSearchInput();
 branchSearchInput?.focus();
 renderBranchResults();
});
document.addEventListener('pointerdown',e=>{if(branchSearchOpen&&!$('#branch-search-box')?.contains(e.target))closeBranchSearch(true);});
$('#branch-depth').onchange=e=>{resetDisclosure();branchDepth=+e.target.value;renderGraph();if(branchRoot)history.replaceState(null,'',`#branch/${branchRoot}/${branchDepth}`)};
$('#branch-influence').onchange=e=>{resetDisclosure();includeInfluence=e.target.checked;renderGraph()};
$('#branch-reset').onclick=clearBranch;
$('#minimap').onclick=e=>{stopGraphMotion();if(!e.detail){fitGraph(true);return}const r=$('#minimap-svg').getBoundingClientRect(),scale=Math.min(r.width/graphW,r.height/graphH);const dx=(r.width-graphW*scale)/2,dy=(r.height-graphH*scale)/2;const x=Math.max(0,Math.min(graphW,(e.clientX-r.left-dx)/scale)),y=Math.max(0,Math.min(graphH,(e.clientY-r.top-dy)/scale));const vr=vp.getBoundingClientRect();targetCam={s:cam.s,x:vr.width/2-x*cam.s,y:vr.height/2-y*cam.s};animateCam()};
$('#graph').addEventListener('pointerover',e=>{const node=e.target.closest('.node');if(!node||(e.relatedTarget&&node.contains(e.relatedTarget)))return;clearGraphTrace();const id=node.dataset.system,edges=edgesByNode.get(id)||[];if(edgesContainer&&edges.length){edgesContainer.classList.add('has-trace');for(const edge of edges){edge.classList.add('traced');activeTracedEdges.push(edge);}}const world=$('#world');if(world&&nodesById.size>1){world.classList.add('has-node-trace');const selfCluster=nodesById.get(id);if(selfCluster){selfCluster.classList.add('traced-node');activeTracedNodes.push(selfCluster);}for(const nid of neighborsByNode.get(id)||[]){const nc=nodesById.get(nid);if(nc){nc.classList.add('traced-node');activeTracedNodes.push(nc);}}}});
$('#graph').addEventListener('pointerout',e=>{const node=e.target.closest('.node');if(!node||(e.relatedTarget&&node.contains(e.relatedTarget)))return;clearGraphTrace();});
$('#graph').addEventListener('pointerleave',clearGraphTrace);
function applyLanguage(){
 const english=getLanguage()==='en';
 systems.splice(0,systems.length,...rawSystems.map(raw=>{
   const en={...(systemTranslations[raw.id]||{}),...(raw.en||{})};
   const translated=english?{...raw,...en}:raw;
   const activity=activityData.systems[raw.id]||{};const maintenanceSources=(activity.sources||(activity.source?[activity.source]:[])).filter(source=>source.url).map(source=>({url:source.url,title:english?(source.titleEn||(/^[\x00-\x7F]*$/.test(source.title||'')?source.title:'Maintenance status source')):(source.title||'维护状态资料')}));
   const sources=[...(translated.sources||[]),...maintenanceSources].filter((source,i,list)=>list.findIndex(x=>x.url===source.url)===i);
   return {...translated,sources,family:raw.family==='china'?(technicalFamilies[raw.id]||'independent'):raw.family,activity:activityData.systems[raw.id]?.status||'unknown',_search:JSON.stringify([raw.name,raw.aliases,raw.summary,raw.description,raw.developer,raw.origin,raw.kind,raw.renames,en.name,en.summary,en.description,en.developer,en.origin,en.kind]).toLowerCase()};
 }));
 events.splice(0,events.length,...rawEvents.map(raw=>{const en={...(eventTranslations[raw.id]||{}),...(raw.en||{})};return {...raw,...(english?en:{}),categoryKey:raw.category,_search:JSON.stringify([raw.title,raw.summary,raw.description,raw.category,raw.year,en.title,en.summary,en.description,en.category]).toLowerCase()};}));
 byId=Object.fromEntries(systems.map(s=>[s.id,s]));systemIndex=buildIndex(systems);refreshGraphDataset();syncActivityControls();
 for(const [id,f]of Object.entries(families))f.name=t(familyNames[id]);for(const id of Object.keys(relationNames))relationNames[id]=t(relationLabels[id]);
 $('#scope-copy').textContent=`收录 ${systems.length} 个系统与项目、${events.length} 个历史事件，跨越 ${firstYear}—2026 年。`;
 $('.chron-heading p').textContent=`${firstYear}—2026 · 按时间尺度并列浏览操作系统与关键历史事件。`;
 initFamilies();initBranchControls();initEraTimeline();syncSidebarToggle();renderGraph(false);renderDirectory();chronicleController?.refresh();if($('#search-dialog').open)renderSearch();if(branchSearchOpen)renderBranchResults();
 if($('#detail').classList.contains('open')){const hash=location.hash;if(selected)openSystem(selected,false);else if(hash.startsWith('#event/'))openEvent(hash.slice(7),false);}
 localizeUI();requestAnimationFrame(updateNav);
}
async function init(){try{
 const files=['data.json','catalog.json','translations-systems-a.json','translations-systems-b.json','translations-events.json','activity.json','logo-expansion.json'];
 const [data,catalog,a,b,e,activity,expandedLogos]=await Promise.all(files.map(async file=>{const response=await fetch(file,{cache:'no-cache'});if(!response.ok)throw Error(`Unable to load ${file}`);return response.json();}));
 systemTranslations={...a,...b};eventTranslations=e;activityData=activity;logos={...(data.logos||{}),...expandedLogos};
 const mergeSources=(a=[],b=[])=>[...a,...b].filter((v,i,all)=>all.findIndex(x=>x.url===v.url)===i);
 rawSystems=[...data.systems.map(s=>{const extra=catalog.enrichment?.[s.id]||{};return {...s,...extra,sources:mergeSources(s.sources,extra.sources),en:{...extra.en,sources:mergeSources(systemTranslations[s.id]?.sources,extra.en?.sources)}};}),...(catalog.systems||[])];rawEvents=[...data.events,...(catalog.events||[])];
 firstYear=Math.min(...rawSystems.map(s=>s.year),...rawEvents.map(e=>e.year));$('#year-range').min=firstYear;
 startLocalization();applyLanguage();document.addEventListener('atlas:languagechange',applyLanguage);
 systemPreview=createSystemPreview({root:$('#graph'),getSystem:id=>byId[id],getFamily:id=>families[id]||families.all,logoHTML,esc,safeUrl,openSystem});
 chroniclePreview=createSystemPreview({root:$('#timeline'),selector:'.chron-card[data-system], .chron-card[data-event]',getSystem:id=>byId[id],getEvent:id=>events.find(e=>e.id===id),getFamily:id=>families[id]||families.all,logoHTML,esc,safeUrl,openSystem,openEvent,isBusy:()=>$('#chronicle-viewport')?.classList.contains('dragging')});
 $('#system-count').textContent=systems.length;$('#edge-count').textContent=systems.reduce((n,s)=>n+(s.parents?.length||0),0);
 renderGraph();if(view==='timeline')renderTimeline();if(view==='directory')renderDirectory();route();
 }catch(error){$('#world').innerHTML=`<text x="30" y="100" fill="#b5ef83">${t('资料暂时无法载入，请刷新页面重试。')}</text>`;console.error(error)}
}
init();
