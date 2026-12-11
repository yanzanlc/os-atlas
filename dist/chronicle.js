import {t,localizeUI} from './i18n.js';

const DEFAULT_START = 1951, END = 2026, LABEL = 170;
const hasRecordedEnd = item => Number.isFinite(item.endYear) && item.endYear >= item.year;

// Share one year scale across every lane; allocate rows by card bounds.
export function packTimeline(items, {scale = 76, width = 144, gap = 12, start = DEFAULT_START, lifetimes = false} = {}) {
  const ends = [];
  // IDs keep equal-year rows stable when translated names change.
  const cards = [...items].sort((a,b) => a.year-b.year || String(a.id || a.name || a.title).localeCompare(String(b.id || b.name || b.title))).map(item => {
    const x = (item.year-start)*scale+16;
    const lifetimeWidth = lifetimes && hasRecordedEnd(item) ? Math.max(1,(item.endYear-item.year)*scale) : 0;
    const occupiedWidth = Math.max(width,lifetimeWidth ? lifetimeWidth+4 : 0);
    let row = ends.findIndex(end => end+gap <= x);
    if(row < 0) row = ends.length;
    ends[row] = x+occupiedWidth;
    return {...item,x,row,width,lifetimeWidth,occupiedWidth};
  });
  return {cards,rows:ends.length};
}

export function createChronicle({root,systems,events,families,logoHTML,esc,matchesFamily,onHidePreview}) {
  const $ = s => root.querySelector(s);
  const viewport = $('#chronicle-viewport');
  const board = $('#timeline');
  const overview = $('#chron-overview');
  const rangeOutput = $('#chron-range');
  const eventsControl = $('#chron-events');
  const lifetimeControl = $('#chron-lifetimes');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let scale = 76, query = '', family = 'all', category = 'all', resultYears = [];
  let showEvents = eventsControl ? eventsControl.checked : true;
  let lifetimes = !!lifetimeControl?.checked;
  let START = DEFAULT_START, years = [], rangeWindow = null;
  let active = true, focused = typeof document.hasFocus!=='function'||document.hasFocus(), drag = null, inertia = null, motionFrame = 0, rangeFrame = 0;
  let searchTimer = 0, searchPending = false, suppressClick = false, clickTimer = 0;
  let overviewDrag = null, overviewFrame = 0, overviewSuppressClick = false, overviewClickTimer = 0;
  let metricsDirty = true, lastRange = '', lastRangeLeft = '', lastRangeX = '', lastRangeWidth = '';
  let lastRangeValue = '', lastRangeMax = '', wheelZoomDelta = 0, wheelZoomTimer = 0, safariPinchScale = 1;
  let savedPosition = null, deferredRefresh = null;
  let cardNodes = [], cardByKey = new Map(), activeTracedCards = [], yearCounts = new Map(), relationMap = new Map(), hoverTip = null;
  const animations = new Set();
  const metrics = {width:0,height:0,label:LABEL,maxX:0,maxY:0,overviewWidth:0};
  const motion = () => reducedMotion.matches ? 'auto' : 'smooth';
  const clamp = (value,min,max) => Math.max(min,Math.min(max,value));
  const canAnimate = () => active && focused && !document.hidden && !reducedMotion.matches;
  const eventCategory = event => event.categoryKey ?? event.category;
  function syncEventsUI(){
    root.classList.toggle('chron-events-hidden', !showEvents);
    const select = $('#chron-category');
    if (select) {
      select.disabled = !showEvents;
      select.closest('.chron-filter')?.classList.toggle('is-disabled', !showEvents);
    }
  }
  function buildRelations(){
    relationMap = new Map();
    const link = (a, b) => {
      if (a === b) return;
      if (!relationMap.has(a)) relationMap.set(a, new Set());
      if (!relationMap.has(b)) relationMap.set(b, new Set());
      relationMap.get(a).add(b);
      relationMap.get(b).add(a);
    };
    for (const s of systems) {
      for (const p of s.parents || []) link('system:' + s.id, 'system:' + p.id);
    }
    for (const e of events) {
      for (const sid of e.related || []) link('event:' + e.id, 'system:' + sid);
    }
  }
  function clearChronTrace(){
    board.classList.remove('has-chron-trace');
    for (const node of activeTracedCards) node.classList.remove('chron-traced');
    activeTracedCards = [];
  }
  function rebuildCatalogUI(){
    let earliest=Infinity;
    for(const system of systems)if(Number.isFinite(system.year))earliest=Math.min(earliest,system.year);
    START=Number.isFinite(earliest)?Math.min(END,Math.floor(earliest)):DEFAULT_START;
    years=Array.from({length:END-START+1},(_,i)=>START+i);
    const counts=new Map(years.map(year=>[year,{systems:0,events:0}]));
    for(const system of systems){const count=counts.get(system.year);if(count)count.systems++;}
    const categories=new Map();
    for(const event of events){
      const count=counts.get(event.year);if(count)count.events++;
      const key=eventCategory(event);if(!categories.has(key))categories.set(key,event.category);
    }
    yearCounts=counts;
    buildRelations();
    const maxCount=Math.max(1,...Array.from(counts.values(),count=>count.systems+count.events));
    if(!families[family])family='all';
    if(category!=='all'&&!categories.has(category))category='all';
    $('#chron-family').innerHTML=Object.entries(families).map(([id,f])=>`<option value="${esc(id)}">${esc(t(f.name))}</option>`).join('');
    $('#chron-family').value=family;
    $('#chron-category').innerHTML=`<option value="all">${esc(t('全部事件'))}</option>`+Array.from(categories,([key,label])=>`<option value="${esc(key)}">${esc(t(label))}</option>`).join('');
    $('#chron-category').value=category;
    overview.innerHTML=`<div class="chron-hover-tip" id="chron-hover-tip" aria-hidden="true"></div>`+years.map(year=>{
      const n=counts.get(year);
      const label=t(`跳到 ${year} 年：${n.systems} 个系统，${n.events} 个事件`);
      const title=t(`${year} · ${n.systems} 系统 / ${n.events} 事件`);
      return `<button class="chron-decade ${year%10===0?'major':''}" data-chron-year="${year}" aria-label="${esc(label)}" title="${esc(title)}"><span class="chron-density" style="height:${Math.max(2,(n.systems+n.events)/maxCount*24)}px"><i style="height:${n.events?Math.max(3,n.events/(n.events+n.systems)*100):0}%"></i></span>${year%10===0||year===START||year===END?`<small>${year}</small>`:''}</button>`;
    }).join('')+`<span class="chron-range-window" role="slider" tabindex="0" aria-orientation="horizontal" aria-label="${esc(t('可见年代范围'))}" aria-valuemin="${START}" aria-valuemax="${END}" aria-valuenow="${START}" title="${esc(t('拖动浏览；方向键移动一年，Shift + 方向键移动十年，Home / End 跳到首尾'))}"></span>`;
    rangeWindow=overview.querySelector('.chron-range-window');
    hoverTip=overview.querySelector('#chron-hover-tip');
    const heading=root.parentElement?.querySelector('.chron-heading p');
    if(heading)heading.textContent=t(`${START}—${END} · 按时间尺度并列浏览操作系统与关键历史事件。`);
    lastRange=lastRangeLeft=lastRangeX=lastRangeWidth=lastRangeValue=lastRangeMax='';
    metricsDirty=true;
  }

  // Geometry changes on render/resize, not on every scroll event.
  function measure(){
    metrics.width=viewport.clientWidth;
    metrics.height=viewport.clientHeight;
    metrics.label=parseFloat(getComputedStyle(board).getPropertyValue('--chron-label-width'))||LABEL;
    metrics.maxX=Math.max(0,viewport.scrollWidth-metrics.width);
    metrics.maxY=Math.max(0,viewport.scrollHeight-metrics.height);
    metrics.overviewWidth=overview.clientWidth||0;
    metricsDirty=false;
  }
  function updateRange(){
    rangeFrame=0;
    if(!active||document.hidden)return;
    if(metricsDirty)measure();
    const left=viewport.scrollLeft,available=Math.max(100,metrics.width-metrics.label);
    const first=clamp(START+left/scale,START,END);
    const last=clamp(START+(left+available)/scale,START,END);
    const text=`${Math.floor(first)}—${Math.ceil(last)}`;
    if(text!==lastRange){rangeOutput.textContent=text;rangeWindow.setAttribute('aria-valuetext',`${t('可见年代范围')} ${text}`);lastRange=text;}
    const rangeValue=first.toFixed(2),rangeMax=clamp(START+metrics.maxX/scale,START,END).toFixed(2);
    if(rangeValue!==lastRangeValue){rangeWindow.setAttribute('aria-valuenow',rangeValue);lastRangeValue=rangeValue;}
    if(rangeMax!==lastRangeMax){rangeWindow.setAttribute('aria-valuemax',rangeMax);lastRangeMax=rangeMax;}
    const rangeLeft=((first-START)/years.length*100).toFixed(3)+'%';
    const rangeX=((first-START)/years.length*metrics.overviewWidth).toFixed(2)+'px';
    const rangeWidth=((Math.min(END+1,last+1)-first)/years.length*100).toFixed(3)+'%';
    lastRangeLeft=rangeLeft;
    if(rangeX!==lastRangeX){rangeWindow.style.setProperty('--range-x',rangeX);lastRangeX=rangeX;}
    if(rangeWidth!==lastRangeWidth){rangeWindow.style.setProperty('--range-width',rangeWidth);lastRangeWidth=rangeWidth;}
  }
  function scheduleRange(){if(active&&!document.hidden&&!rangeFrame)rangeFrame=requestAnimationFrame(updateRange);}
  function clearClickSuppression(){clearTimeout(clickTimer);clickTimer=0;suppressClick=false;}
  function clearOverviewClickSuppression(){clearTimeout(overviewClickTimer);overviewClickTimer=0;overviewSuppressClick=false;}
  function stopOverviewDrag(){
    if(overviewFrame)cancelAnimationFrame(overviewFrame);
    overviewFrame=0;
    const finished=overviewDrag;overviewDrag=null;
    overview.classList.remove('dragging');
    if(finished)try{if(finished.captureTarget.hasPointerCapture(finished.pointerId))finished.captureTarget.releasePointerCapture(finished.pointerId);}catch{}
  }
  function cancelAnimations(){for(const animation of animations)animation.cancel();animations.clear();}
  function releasePointer(pointerId){try{if(viewport.hasPointerCapture(pointerId))viewport.releasePointerCapture(pointerId);}catch{}}
  function stopMotion(cancelNative=false){
    stopOverviewDrag();clearOverviewClickSuppression();
    if(motionFrame)cancelAnimationFrame(motionFrame);
    motionFrame=0;inertia=null;
    const pointerId=drag?.pointerId;
    drag=null;
    viewport.classList.remove('dragging');
    if(pointerId!=null)releasePointer(pointerId);
    clearClickSuppression();
    if(cancelNative)viewport.scrollTo({left:viewport.scrollLeft,top:viewport.scrollTop,behavior:'auto'});
  }
  function writeScroll(left,top){
    viewport.scrollLeft=clamp(left,0,metrics.maxX);
    viewport.scrollTop=clamp(top,0,metrics.maxY);
    scheduleRange();
  }
  function advanceMotion(time){
    motionFrame=0;
    if(!active||document.hidden){stopMotion();return;}
    if(drag){writeScroll(drag.left,drag.top);return;}
    if(!inertia)return;
    const dt=Math.min(40,Math.max(0,time-inertia.time)),decay=Math.exp(-dt/180);
    const left=clamp(inertia.left+inertia.vx*180*(1-decay),0,metrics.maxX);
    const top=clamp(inertia.top+inertia.vy*180*(1-decay),0,metrics.maxY);
    inertia.vx=left===0||left===metrics.maxX?0:inertia.vx*decay;
    inertia.vy=top===0||top===metrics.maxY?0:inertia.vy*decay;
    inertia.left=left;inertia.top=top;inertia.time=time;
    writeScroll(left,top);
    if(time-inertia.started>900||Math.hypot(inertia.vx,inertia.vy)<0.025){inertia=null;return;}
    motionFrame=requestAnimationFrame(advanceMotion);
  }
  function scheduleMotion(){if(!motionFrame)motionFrame=requestAnimationFrame(advanceMotion);}

  function cardKey(node){return node.dataset.system?'system:'+node.dataset.system:'event:'+node.dataset.event;}
  function visibleCards(clip){
    if(!clip){const rect=viewport.getBoundingClientRect();clip={left:rect.left+metrics.label,right:rect.right,top:rect.top+46,bottom:rect.bottom};}
    const cards=new Map();
    // Read all rectangles together; only cards intersecting the viewport animate.
    for(const node of cardNodes){
      const rect=node.getBoundingClientRect();
      if(rect.right>clip.left&&rect.left<clip.right&&rect.bottom>clip.top&&rect.top<clip.bottom)cards.set(cardKey(node),{node,left:rect.left,top:rect.top});
    }
    return {clip,cards};
  }
  function animateCards(before){
    if(!canAnimate()||!before)return;
    const after=visibleCards(before.clip);
    for(const [key,item] of after.cards){
      if(typeof item.node.animate!=='function')continue;
      const old=before.cards.get(key),dx=old?old.left-item.left:0,dy=old?old.top-item.top:8;
      if(old&&Math.abs(dx)<0.5&&Math.abs(dy)<0.5)continue;
      const animation=item.node.animate([
        {transform:`translate3d(${dx}px,${dy}px,0)`,opacity:old?1:0},
        {transform:'translate3d(0,0,0)',opacity:1}
      ],{duration:old?260:180,easing:'cubic-bezier(.2,.75,.25,1)'});
      animations.add(animation);
      animation.finished.then(()=>animations.delete(animation),()=>animations.delete(animation));
    }
  }
  function jump(year,behavior=motion()){
    stopMotion(true);
    viewport.scrollTo({left:Math.max(0,(year-START)*scale),behavior});
    scheduleRange();
  }
  function render({centerYear,anchorOffset,resetTop=false,restoreTop,jumpToResults=false,jumpYear,animate=true}={}){
    stopMotion(true);clearChronTrace();onHidePreview?.();
    if(metricsDirty)measure();
    const previousLeft=viewport.scrollLeft,previousTop=viewport.scrollTop;
    const before=animate&&canAnimate()&&cardNodes.length?visibleCards():null;
    const focusedKey=board.contains(document.activeElement)&&document.activeElement.matches('.chron-card')?cardKey(document.activeElement):null;
    cancelAnimations();
    const q=query.trim().toLowerCase();
    const list=systems.filter(s=>(family==='all'||matchesFamily(s,family))&&(!q||String(s._search||[s.name,s.summary,s.description,s.kind,s.origin,s.developer,s.license,...(s.features||[]),s.year].join(' ')).toLowerCase().includes(q)));
    const history=showEvents?events.filter(e=>(category==='all'||eventCategory(e)===category)&&(!q||String(e._search||[e.title,e.summary,e.description,e.category,eventCategory(e),e.year].join(' ')).toLowerCase().includes(q))):[];
    resultYears=[...list,...history].map(item=>item.year);
    const lanes=[];
    if(history.length)lanes.push({id:'events',name:t('历史事件'),color:'var(--accent)',items:history,event:true});
    if(family!=='all') {if(list.length)lanes.push({id:family,...families[family],items:list});}
    else {
      const grouped=new Map();
      for(const system of list){if(!grouped.has(system.family))grouped.set(system.family,[]);grouped.get(system.family).push(system);}
      for(const [id,f] of Object.entries(families)){if(id==='all')continue;const items=grouped.get(id);if(items?.length)lanes.push({id,...f,items});}
    }
    let plotWidth=(END-START)*scale+220;
    for(const lane of lanes){
      lane.width=lane.event?196:144;
      const laneLifetimes=!lane.event&&lifetimes&&lane.items.some(hasRecordedEnd);
      lane.step=lane.event?64:laneLifetimes?72:48;
      lane.packed=packTimeline(lane.items,{scale,width:lane.width,start:START,lifetimes:laneLifetimes});
      lane.height=Math.max(lane.event?108:92,lane.packed.rows*lane.step+(lane.event?16:24));
      for(const item of lane.packed.cards)plotWidth=Math.max(plotWidth,item.x+item.occupiedWidth+32);
    }
    board.style.setProperty('--chron-plot-width',plotWidth+'px');
    board.style.setProperty('--chron-year-step',scale+'px');
    const eraBands=[[START,1969,'早期计算与大型机'],[1970,1979,'UNIX 与分时时代'],[1980,1989,'个人计算机浪潮'],[1990,1999,'开源与桌面普及'],[2000,2009,'移动与虚拟化'],[2010,END,'云原生与万物互联']].filter(([a,b])=>b>=START&&a<=END);
    const eraBandsHTML=eraBands.map(([from,to,label])=>{
      const x1=(Math.max(START,from)-START)*scale+16;
      const x2=(Math.min(END,to)-START+1)*scale+16;
      return `<span class="chron-era-band" style="left:${x1}px;width:${Math.max(0,x2-x1)}px"><span class="chron-era-tag">${esc(t(label))}</span></span>`;
    }).join('');
    board.innerHTML=`<div class="chron-axis"><div class="chron-corner">${esc(t('年份 / 家族'))}</div><div class="chron-ruler" style="width:${plotWidth}px">${eraBandsHTML}${years.map(y=>`<span class="chron-tick ${y%10===0?'major':''}" style="left:${(y-START)*scale+16}px">${scale>=64||y%2===0||y===START?y:''}</span>`).join('')}</div></div>`+
    lanes.map(lane=>{
      const {width,step,packed,height}=lane;
      const cards=packed.cards.map(item=>{
        const top=item.row*step+12;
        if(lane.event)return `<button class="chron-card chron-event" data-event="${esc(item.id)}" style="left:${item.x}px;top:${top}px;width:${width}px" aria-label="${esc(t(`${item.year} 年，${item.title}，查看事件`))}"><span class="chron-event-meta"><b>${item.year}</b>${esc(t(item.category))}</span><strong>${esc(item.title)}</strong></button>`;
        const period=item.lifetimeWidth?`${item.year}–${item.endYear}`:String(item.year);
        const lifetimeText=item.lifetimeWidth?`${t('存续时间')}: ${period}`:'';
        const label=t(`${item.year} 年，${item.name}，查看系统详情`)+(lifetimeText?` · ${lifetimeText}`:'');
        const line=item.lifetimeWidth?`<span class="chron-lifetime" aria-hidden="true" style="left:${item.x}px;top:${item.row*step+60}px;--lifetime-width:${item.lifetimeWidth}px;width:${item.lifetimeWidth}px"></span>`:'';
        return `${line}<button class="chron-card chron-system" data-system="${esc(item.id)}" style="left:${item.x}px;top:${top}px;width:${width}px;--card-color:${lane.color}" aria-label="${esc(label)}">${logoHTML(item,'chron-logo')}<span class="chron-card-copy"><strong>${esc(item.name)}</strong><small>${period} · ${esc(item.kind)}</small></span></button>`;
      }).join('');
      const laneHeader=lane.event
        ?`<div class="chron-lane-label"><strong>${esc(t(lane.name))}</strong><span>${esc(t(`${lane.items.length} 个事件`))}</span></div>`
        :`<button type="button" class="chron-lane-label" data-lane-focus="${esc(lane.id)}" title="${esc(t(family===lane.id?'点击恢复全部家族':'点击聚焦此家族，再次点击显示全部'))}"><strong>${esc(t(lane.name))}</strong><span>${esc(t(`${lane.items.length} 个系统 / 版本`))}</span></button>`;
      return `<div class="chron-lane ${lane.event?'chron-event-lane':''}" style="height:${height}px;--lane-color:${lane.color}" data-chron-lane="${lane.id}">${laneHeader}<div class="chron-plot" style="width:${plotWidth}px">${cards}</div></div>`;
    }).join('')+(!lanes.length?`<div class="chron-empty">${esc(t('没有匹配的系统或事件。试试其他关键词或重置筛选。'))}</div>`:'');
    $('#chron-count').innerHTML=showEvents
      ?`<b>${list.length}</b> ${esc(t('个系统 / 版本'))} <i>·</i> <b>${history.length}</b> ${esc(t('个事件'))}`
      :`<b>${list.length}</b> ${esc(t('个系统 / 版本'))}`;
    $('#chron-scale').textContent=t(scale<76?'紧凑':scale===76?'标准':'详细');
    $('#chron-out').disabled=scale<=40;$('#chron-in').disabled=scale>=120;
    localizeUI(root);
    cardNodes=Array.from(board.querySelectorAll('.chron-card'));
    cardByKey=new Map(cardNodes.map(node=>[cardKey(node),node]));
    measure();
    if(jumpToResults&&resultYears.length)jumpYear=Math.max(START,Math.min(...resultYears)-1);
    const offset=anchorOffset??(metrics.width-metrics.label)/2;
    const left=jumpYear!=null?(jumpYear-START)*scale:centerYear==null?previousLeft:(centerYear-START)*scale-offset;
    writeScroll(left,resetTop?0:restoreTop??previousTop);
    if(focusedKey)(cardNodes.find(node=>cardKey(node)===focusedKey)||viewport).focus({preventScroll:true});
    animateCards(before);
  }
  function zoom(amount,anchorOffset){
    if(metricsDirty)measure();
    const offset=anchorOffset??(metrics.width-metrics.label)/2;
    const anchor=START+(viewport.scrollLeft+offset)/scale;
    const next=clamp(scale+amount,40,120);
    if(next===scale)return;
    scale=next;
    render({centerYear:anchor,anchorOffset:offset});
  }
  function cancelSearch(){clearTimeout(searchTimer);searchTimer=0;}
  function applySearch(){cancelSearch();searchPending=false;render({resetTop:true,jumpToResults:!!query.trim()});}
  $('#chron-query').addEventListener('input',e=>{
    stopMotion(true);query=e.target.value;searchPending=true;cancelSearch();
    searchTimer=setTimeout(()=>{searchTimer=0;if(active&&!document.hidden)applySearch();},100);
  });
  $('#chron-family').addEventListener('change',e=>{family=e.target.value;cancelSearch();searchPending=false;render({resetTop:true,jumpToResults:!!query.trim()});});
  $('#chron-category').addEventListener('change',e=>{category=e.target.value;cancelSearch();searchPending=false;render({resetTop:true,jumpToResults:!!query.trim()});});
  eventsControl?.addEventListener('change',e=>{showEvents=e.target.checked;syncEventsUI();render();});
  lifetimeControl?.addEventListener('change',e=>{lifetimes=e.target.checked;render();});
  $('#chron-out').onclick=()=>zoom(-18);$('#chron-in').onclick=()=>zoom(18);
  $('#chron-reset').onclick=()=>{cancelSearch();searchPending=false;scale=76;query='';family=category='all';showEvents=true;lifetimes=false;if(eventsControl)eventsControl.checked=true;if(lifetimeControl)lifetimeControl.checked=false;syncEventsUI();$('#chron-query').value='';$('#chron-family').value=$('#chron-category').value='all';render({resetTop:true,jumpYear:metrics.width<600?1983:1978});};
  function writeOverviewScroll(){
    overviewFrame=0;
    if(overviewDrag)writeScroll(overviewDrag.left,overviewDrag.top);
  }
  function scheduleOverviewScroll(){if(!overviewFrame)overviewFrame=requestAnimationFrame(writeOverviewScroll);}
  overview.addEventListener('pointerdown',e=>{
    if(!active||e.button!==0||e.isPrimary===false||overviewDrag)return;
    stopMotion(true);cancelAnimations();if(metricsDirty)measure();
    const rect=overview.getBoundingClientRect(),width=rect.width||rect.right-rect.left;
    if(width<=0||metrics.maxX<=0)return;
    const available=Math.max(100,metrics.width-metrics.label);
    const offset=clamp(e.clientX-rect.left,0,width);
    const windowStart=parseFloat(lastRangeLeft||'0')/100*width;
    const windowEnd=windowStart+parseFloat(lastRangeWidth||'0')/100*width;
    const inside=offset>=windowStart&&offset<=windowEnd;
    const button=e.target.closest('[data-chron-year]');
    // Capture the year button itself so a stationary press keeps its native click.
    const captureTarget=button||overview;
    const centered=clamp(offset/width*years.length*scale-available/2,0,metrics.maxX);
    overviewDrag={pointerId:e.pointerId,x:e.clientX,width,startLeft:viewport.scrollLeft,left:viewport.scrollLeft,top:viewport.scrollTop,centered,inside,button,captureTarget,moved:false};
    try{captureTarget.setPointerCapture(e.pointerId);}catch{}
    if(!button&&!inside){overviewDrag.startLeft=overviewDrag.left=centered;writeOverviewScroll();}
    if(!button){rangeWindow.focus({preventScroll:true});e.preventDefault();}
  });
  overview.addEventListener('pointermove',e=>{
    if(hoverTip&&!overviewDrag){
      const btn=e.target.closest('[data-chron-year]');
      if(btn){
        const y=+btn.dataset.chronYear,n=yearCounts.get(y)||{systems:0,events:0};
        const rect=overview.getBoundingClientRect();
        hoverTip.style.setProperty('--hover-x',`${(e.clientX-rect.left).toFixed(1)}px`);
        hoverTip.innerHTML=showEvents
          ?`<b>${y}</b>${n.systems} ${esc(t('系统'))} · ${n.events} ${esc(t('个事件'))}`
          :`<b>${y}</b>${n.systems} ${esc(t('系统'))}`;
        hoverTip.classList.add('visible');
      }
    }
    if(!overviewDrag||overviewDrag.pointerId!==e.pointerId)return;
    const dx=e.clientX-overviewDrag.x;
    if(!overviewDrag.moved&&Math.abs(dx)<=4)return;
    if(!overviewDrag.moved){
      overviewDrag.moved=true;
      if(!overviewDrag.inside)overviewDrag.startLeft=overviewDrag.centered;
      overview.classList.add('dragging');rangeWindow.focus({preventScroll:true});
    }
    e.preventDefault();
    overviewDrag.left=clamp(overviewDrag.startLeft+dx/overviewDrag.width*years.length*scale,0,metrics.maxX);
    scheduleOverviewScroll();
  });
  function finishOverviewDrag(e,cancelled){
    if(!overviewDrag||overviewDrag.pointerId!==e.pointerId)return;
    const finished=overviewDrag;
    if(!cancelled&&(finished.moved||!finished.button))writeScroll(finished.left,finished.top);
    stopOverviewDrag();
    if(finished.moved){
      // Suppress only the click generated by this drag, including a cancelled one.
      overviewSuppressClick=true;overviewClickTimer=setTimeout(clearOverviewClickSuppression,0);
    }
  }
  overview.addEventListener('pointerup',e=>finishOverviewDrag(e,false));
  overview.addEventListener('pointercancel',e=>finishOverviewDrag(e,true));
  overview.addEventListener('lostpointercapture',e=>finishOverviewDrag(e,true));
  overview.addEventListener('pointerleave',()=>{hoverTip?.classList.remove('visible');});
  overview.addEventListener('click',e=>{
    if(overviewSuppressClick&&e.detail!==0){e.preventDefault();e.stopPropagation();clearOverviewClickSuppression();return;}
    const button=e.target.closest('[data-chron-year]');if(button)jump(+button.dataset.chronYear);
  },true);
  overview.addEventListener('keydown',e=>{
    if(e.target!==rangeWindow)return;
    const direction=e.key==='ArrowLeft'||e.key==='ArrowDown'?-1:e.key==='ArrowRight'||e.key==='ArrowUp'?1:0;
    const page=e.key==='PageUp'?-1:e.key==='PageDown'?1:0;
    if(!direction&&!page&&e.key!=='Home'&&e.key!=='End')return;
    e.preventDefault();stopMotion(true);if(metricsDirty)measure();
    const step=direction*scale*(e.shiftKey?10:1)+page*Math.max(scale,metrics.width-metrics.label);
    const left=e.key==='Home'?0:e.key==='End'?metrics.maxX:clamp(viewport.scrollLeft+step,0,metrics.maxX);
    viewport.scrollTo({left,top:viewport.scrollTop,behavior:motion()});scheduleRange();
  });
  viewport.addEventListener('scroll',scheduleRange,{passive:true});
  viewport.addEventListener('wheel',e=>{
    stopMotion();
    if(e.ctrlKey||e.metaKey){
      e.preventDefault();
      wheelZoomDelta+=e.deltaY;
      clearTimeout(wheelZoomTimer);
      wheelZoomTimer=setTimeout(()=>{wheelZoomDelta=0;},220);
      if(Math.abs(wheelZoomDelta)>=20){
        const rect=viewport.getBoundingClientRect();
        const anchorOffset=clamp(e.clientX-rect.left-metrics.label,0,Math.max(100,metrics.width-metrics.label));
        const step=wheelZoomDelta<0?18:-18;
        wheelZoomDelta=0;
        zoom(step,anchorOffset);
      }
      return;
    }
    if(e.shiftKey&&!e.deltaX){e.preventDefault();viewport.scrollLeft+=e.deltaY;scheduleRange();}
  },{passive:false});
  viewport.addEventListener('gesturestart',e=>{e.preventDefault();stopMotion();safariPinchScale=e.scale||1;},{passive:false});
  viewport.addEventListener('gesturechange',e=>{
    e.preventDefault();
    const next=e.scale||1,ratio=next/safariPinchScale;
    if(Math.abs(ratio-1)>=0.12){
      safariPinchScale=next;
      const rect=viewport.getBoundingClientRect();
      const anchorOffset=clamp((e.clientX||rect.left+rect.width/2)-rect.left-metrics.label,0,Math.max(100,metrics.width-metrics.label));
      zoom(ratio>1?18:-18,anchorOffset);
    }
  },{passive:false});
  viewport.addEventListener('gestureend',e=>{e.preventDefault();safariPinchScale=1;},{passive:false});
  board.addEventListener('click',e=>{
    const laneBtn=e.target.closest('[data-lane-focus]');
    if(!laneBtn)return;
    const id=laneBtn.dataset.laneFocus;
    family=family===id?'all':id;
    $('#chron-family').value=family;
    cancelSearch();searchPending=false;
    render({resetTop:true});
  });
  board.addEventListener('pointerover',e=>{
    if(drag?.moved)return;
    const card=e.target.closest('.chron-card');
    if(!card||(e.relatedTarget&&card.contains(e.relatedTarget)))return;
    clearChronTrace();
    const key=cardKey(card),rel=relationMap.get(key);
    if(!rel||!rel.size)return;
    const matched=[card];
    for(const targetKey of rel){const node=cardByKey.get(targetKey);if(node)matched.push(node);}
    if(matched.length>1){
      board.classList.add('has-chron-trace');
      for(const node of matched){node.classList.add('chron-traced');activeTracedCards.push(node);}
    }
  });
  board.addEventListener('pointerout',e=>{
    const card=e.target.closest('.chron-card');
    if(!card||(e.relatedTarget&&card.contains(e.relatedTarget)))return;
    clearChronTrace();
  });
  board.addEventListener('pointerleave',clearChronTrace);
  viewport.addEventListener('keydown',e=>{
    stopMotion(true);
    if(e.target!==viewport)return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();viewport.scrollBy({left:(e.key==='ArrowLeft'?-1:1)*scale*2,behavior:motion()});}
    if(e.key==='Home'){e.preventDefault();jump(START);}
    if(e.key==='End'){e.preventDefault();jump(END);}
  });
  viewport.addEventListener('pointerdown',e=>{
    stopMotion(true);
    if(e.pointerType==='touch'||e.button!==0||e.isPrimary===false)return;
    cancelAnimations();if(metricsDirty)measure();
    const left=viewport.scrollLeft,top=viewport.scrollTop;
    drag={pointerId:e.pointerId,x:e.clientX,y:e.clientY,startLeft:left,startTop:top,left,top,vx:0,vy:0,time:performance.now(),moved:false,captured:false};
  });
  viewport.addEventListener('pointermove',e=>{
    if(!drag||drag.pointerId!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.moved&&Math.hypot(dx,dy)<=5)return;
    if(!drag.moved){
      drag.moved=true;
      onHidePreview?.();
      viewport.classList.add('dragging');
      try{viewport.setPointerCapture(e.pointerId);drag.captured=true;}catch{}
    }
    const time=performance.now(),dt=Math.max(8,time-drag.time);
    const left=clamp(drag.startLeft-dx,0,metrics.maxX),top=clamp(drag.startTop-dy,0,metrics.maxY);
    drag.vx=clamp(drag.vx*0.25+(left-drag.left)/dt*0.75,-2.4,2.4);
    drag.vy=clamp(drag.vy*0.25+(top-drag.top)/dt*0.75,-2.4,2.4);
    drag.left=left;drag.top=top;drag.time=time;
    scheduleMotion();
  });
  function finishDrag(e,cancelled){
    if(!drag||drag.pointerId!==e.pointerId)return;
    const finished=drag,time=performance.now();
    drag=null;
    if(motionFrame)cancelAnimationFrame(motionFrame);motionFrame=0;
    viewport.classList.remove('dragging');
    if(finished.captured)releasePointer(finished.pointerId);
    if(cancelled){clearClickSuppression();return;}
    if(!finished.moved)return;
    writeScroll(finished.left,finished.top);
    // A drag's synthetic click is immediate; never suppress a later interaction.
    suppressClick=true;clickTimer=setTimeout(clearClickSuppression,0);
    if(canAnimate()&&time-finished.time<80&&Math.hypot(finished.vx,finished.vy)>0.08){
      inertia={left:finished.left,top:finished.top,vx:finished.vx,vy:finished.vy,time,started:time};
      scheduleMotion();
    }
  }
  viewport.addEventListener('pointerup',e=>finishDrag(e,false));
  viewport.addEventListener('pointercancel',e=>finishDrag(e,true));
  viewport.addEventListener('lostpointercapture',e=>finishDrag(e,true));
  viewport.addEventListener('click',e=>{if(suppressClick&&e.detail!==0){e.preventDefault();e.stopPropagation();clearClickSuppression();}},true);
  root.addEventListener('focusin',e=>{if(!viewport.contains(e.target)&&!overview.contains(e.target))stopMotion(true);});
  function pause(){stopMotion(true);onHidePreview?.();cancelAnimations();if(rangeFrame)cancelAnimationFrame(rangeFrame);rangeFrame=0;}
  function refresh(){
    stopMotion(true);cancelSearch();searchPending=false;
    const visible=active&&viewport.clientWidth>0;
    const position=visible?{year:START+viewport.scrollLeft/scale,top:viewport.scrollTop}:savedPosition||deferredRefresh||{year:START,top:0};
    rebuildCatalogUI();
    if(visible){deferredRefresh=null;render({animate:false,jumpYear:position.year,restoreTop:position.top});}
    else {deferredRefresh=position;localizeUI(root);}
  }
  function show(){
    active=true;metricsDirty=true;
    if(deferredRefresh){const position=deferredRefresh;deferredRefresh=null;render({animate:false,jumpYear:position.year,restoreTop:position.top});}
    else if(searchPending)applySearch();
    else scheduleRange();
  }
  function hide(){if(viewport.clientWidth>0)savedPosition={year:START+viewport.scrollLeft/scale,top:viewport.scrollTop};active=false;cancelSearch();pause();}
  window.addEventListener('blur',()=>{focused=false;pause();});
  window.addEventListener('focus',()=>{focused=true;if(active)show();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();else if(active)show();});
  reducedMotion.addEventListener('change',()=>{if(reducedMotion.matches)pause();scheduleRange();});
  new ResizeObserver(()=>{stopOverviewDrag();metricsDirty=true;scheduleRange();}).observe(viewport);
  rebuildCatalogUI();syncEventsUI();measure();render({animate:false,jumpYear:metrics.width<600?1983:1978});
  return {show,hide,pause,refresh};
}
