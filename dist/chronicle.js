const START = 1956, END = 2026, LABEL = 170;

// Share one year scale across every lane; allocate rows by card bounds.
export function packTimeline(items, {scale = 76, width = 144, gap = 12, start = START} = {}) {
  const ends = [];
  const cards = [...items].sort((a,b) => a.year-b.year || (a.name || a.title).localeCompare(b.name || b.title)).map(item => {
    const x = (item.year-start)*scale+16;
    let row = ends.findIndex(end => end+gap <= x);
    if(row < 0) row = ends.length;
    ends[row] = x+width;
    return {...item,x,row,width};
  });
  return {cards,rows:ends.length};
}

export function createChronicle({root,systems,events,families,logoHTML,esc,matchesFamily}) {
  const $ = s => root.querySelector(s);
  const viewport = $('#chronicle-viewport');
  const board = $('#timeline');
  const overview = $('#chron-overview');
  const rangeOutput = $('#chron-range');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let scale = 76, query = '', family = 'all', category = 'all', resultYears = [];
  let active = true, focused = typeof document.hasFocus!=='function'||document.hasFocus(), drag = null, inertia = null, motionFrame = 0, rangeFrame = 0;
  let searchTimer = 0, searchPending = false, suppressClick = false, clickTimer = 0;
  let metricsDirty = true, lastRange = '', lastRangeLeft = '', lastRangeWidth = '';
  let cardNodes = [];
  const animations = new Set();
  const metrics = {width:0,height:0,label:LABEL,maxX:0,maxY:0};
  const years = Array.from({length:END-START+1},(_,i)=>START+i);
  const counts = Object.fromEntries(years.map(year=>[year,{systems:systems.filter(s=>s.year===year).length,events:events.filter(e=>e.year===year).length}]));
  const maxCount = Math.max(...Object.values(counts).map(n=>n.systems+n.events));
  const motion = () => reducedMotion.matches ? 'auto' : 'smooth';
  const clamp = (value,min,max) => Math.max(min,Math.min(max,value));
  const canAnimate = () => active && focused && !document.hidden && !reducedMotion.matches;
  $('#chron-family').innerHTML=Object.entries(families).map(([id,f])=>`<option value="${id}">${esc(f.name)}</option>`).join('');
  $('#chron-category').innerHTML=['all',...new Set(events.map(e=>e.category))].map(c=>`<option value="${esc(c)}">${c==='all'?'全部事件':esc(c)}</option>`).join('');
  overview.innerHTML=years.map(year=>{const n=counts[year];return `<button class="chron-decade ${year%10===0?'major':''}" data-chron-year="${year}" aria-label="跳到 ${year} 年：${n.systems} 个系统，${n.events} 个事件" title="${year} · ${n.systems} 系统 / ${n.events} 事件"><span class="chron-density" style="height:${Math.max(2,(n.systems+n.events)/maxCount*24)}px"><i style="height:${n.events?Math.max(3,n.events/(n.events+n.systems)*100):0}%"></i></span>${year%10===0||year===START||year===END?`<small>${year}</small>`:''}</button>`}).join('')+'<span class="chron-range-window" aria-hidden="true"></span>';
  const rangeWindow = overview.querySelector('.chron-range-window');

  // Geometry changes on render/resize, not on every scroll event.
  function measure(){
    metrics.width=viewport.clientWidth;
    metrics.height=viewport.clientHeight;
    metrics.label=parseFloat(getComputedStyle(board).getPropertyValue('--chron-label-width'))||LABEL;
    metrics.maxX=Math.max(0,viewport.scrollWidth-metrics.width);
    metrics.maxY=Math.max(0,viewport.scrollHeight-metrics.height);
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
    if(text!==lastRange){rangeOutput.textContent=text;lastRange=text;}
    const rangeLeft=((first-START)/years.length*100).toFixed(3)+'%';
    const rangeWidth=((Math.min(END+1,last+1)-first)/years.length*100).toFixed(3)+'%';
    if(rangeLeft!==lastRangeLeft){rangeWindow.style.setProperty('--range-left',rangeLeft);lastRangeLeft=rangeLeft;}
    if(rangeWidth!==lastRangeWidth){rangeWindow.style.setProperty('--range-width',rangeWidth);lastRangeWidth=rangeWidth;}
  }
  function scheduleRange(){if(active&&!document.hidden&&!rangeFrame)rangeFrame=requestAnimationFrame(updateRange);}
  function clearClickSuppression(){clearTimeout(clickTimer);clickTimer=0;suppressClick=false;}
  function cancelAnimations(){for(const animation of animations)animation.cancel();animations.clear();}
  function releasePointer(pointerId){try{if(viewport.hasPointerCapture(pointerId))viewport.releasePointerCapture(pointerId);}catch{}}
  function stopMotion(cancelNative=false){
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
  function render({centerYear,resetTop=false,jumpToResults=false,jumpYear,animate=true}={}){
    stopMotion(true);
    if(metricsDirty)measure();
    const previousLeft=viewport.scrollLeft,previousTop=viewport.scrollTop;
    const before=animate&&canAnimate()&&cardNodes.length?visibleCards():null;
    const focusedKey=board.contains(document.activeElement)&&document.activeElement.matches('.chron-card')?cardKey(document.activeElement):null;
    cancelAnimations();
    const q=query.trim().toLowerCase();
    const list=systems.filter(s=>(family==='all'||matchesFamily(s,family))&&(!q||[s.name,s.summary,s.kind,s.year].join(' ').toLowerCase().includes(q)));
    const history=events.filter(e=>(category==='all'||e.category===category)&&(!q||[e.title,e.summary,e.category,e.year].join(' ').toLowerCase().includes(q)));
    resultYears=[...list,...history].map(item=>item.year);
    const lanes=[];
    if(history.length)lanes.push({id:'events',name:'历史事件',color:'var(--accent)',items:history,event:true});
    if(family!=='all') {if(list.length)lanes.push({id:family,...families[family],items:list});}
    else for(const [id,f] of Object.entries(families)){if(id==='all')continue;const items=list.filter(s=>s.family===id);if(items.length)lanes.push({id,...f,items});}
    const plotWidth=(END-START)*scale+220;
    board.style.setProperty('--chron-plot-width',plotWidth+'px');
    board.style.setProperty('--chron-year-step',scale+'px');
    board.innerHTML=`<div class="chron-axis"><div class="chron-corner">年份 / 家族</div><div class="chron-ruler" style="width:${plotWidth}px">${years.map(y=>`<span class="chron-tick ${y%10===0?'major':''}" style="left:${(y-START)*scale+16}px">${scale>=64||y%2===0?y:''}</span>`).join('')}</div></div>`+
    lanes.map(lane=>{
      const width=lane.event?196:144,step=lane.event?64:48;
      const packed=packTimeline(lane.items,{scale,width});
      const height=Math.max(lane.event?108:92,packed.rows*step+(lane.event?16:24));
      return `<div class="chron-lane ${lane.event?'chron-event-lane':''}" style="height:${height}px;--lane-color:${lane.color}" data-chron-lane="${lane.id}"><div class="chron-lane-label"><strong>${esc(lane.name)}</strong><span>${lane.items.length} ${lane.event?'个事件':'个系统 / 版本'}</span></div><div class="chron-plot" style="width:${plotWidth}px">${packed.cards.map(item=>lane.event?
        `<button class="chron-card chron-event" data-event="${esc(item.id)}" style="left:${item.x}px;top:${item.row*step+12}px;width:${width}px" title="${esc(item.title)}" aria-label="${item.year} 年，${esc(item.title)}，查看事件"><span class="chron-event-meta"><b>${item.year}</b>${esc(item.category)}</span><strong>${esc(item.title)}</strong></button>`:
        `<button class="chron-card chron-system" data-system="${esc(item.id)}" style="left:${item.x}px;top:${item.row*step+12}px;width:${width}px;--card-color:${lane.color}" title="${esc(item.name)} · ${item.year} · ${esc(item.summary)}" aria-label="${item.year} 年，${esc(item.name)}，查看系统详情">${logoHTML(item,'chron-logo')}<span class="chron-card-copy"><strong>${esc(item.name)}</strong><small>${item.year} · ${esc(item.kind)}</small></span></button>`).join('')}</div></div>`;
    }).join('')+(!lanes.length?'<div class="chron-empty">没有匹配的系统或事件。试试其他关键词或重置筛选。</div>':'');
    $('#chron-count').innerHTML=`<b>${list.length}</b> 个系统 / 版本 <i>·</i> <b>${history.length}</b> 个事件`;
    $('#chron-scale').textContent=scale<76?'紧凑':scale===76?'标准':'展开';
    $('#chron-out').disabled=scale<=40;$('#chron-in').disabled=scale>=120;
    cardNodes=Array.from(board.querySelectorAll('.chron-card'));
    measure();
    if(jumpToResults&&resultYears.length)jumpYear=Math.max(START,Math.min(...resultYears)-1);
    const left=jumpYear!=null?(jumpYear-START)*scale:centerYear==null?previousLeft:(centerYear-START)*scale-(metrics.width-metrics.label)/2;
    writeScroll(left,resetTop?0:previousTop);
    if(focusedKey)(cardNodes.find(node=>cardKey(node)===focusedKey)||viewport).focus({preventScroll:true});
    animateCards(before);
  }
  function zoom(amount){
    if(metricsDirty)measure();
    const center=START+(viewport.scrollLeft+(metrics.width-metrics.label)/2)/scale;
    scale=clamp(scale+amount,40,120);
    render({centerYear:center});
  }
  function cancelSearch(){clearTimeout(searchTimer);searchTimer=0;}
  function applySearch(){cancelSearch();searchPending=false;render({resetTop:true,jumpToResults:!!query.trim()});}
  $('#chron-query').addEventListener('input',e=>{
    stopMotion(true);query=e.target.value;searchPending=true;cancelSearch();
    searchTimer=setTimeout(()=>{searchTimer=0;if(active&&!document.hidden)applySearch();},100);
  });
  $('#chron-family').addEventListener('change',e=>{family=e.target.value;cancelSearch();searchPending=false;render({resetTop:true,jumpToResults:!!query.trim()});});
  $('#chron-category').addEventListener('change',e=>{category=e.target.value;cancelSearch();searchPending=false;render({resetTop:true,jumpToResults:!!query.trim()});});
  $('#chron-out').onclick=()=>zoom(-18);$('#chron-in').onclick=()=>zoom(18);
  $('#chron-reset').onclick=()=>{cancelSearch();searchPending=false;scale=76;query='';family=category='all';$('#chron-query').value='';$('#chron-family').value=$('#chron-category').value='all';render({resetTop:true,jumpYear:metrics.width<600?1983:1978});};
  overview.addEventListener('click',e=>{const b=e.target.closest('[data-chron-year]');if(b)jump(+b.dataset.chronYear);});
  viewport.addEventListener('scroll',scheduleRange,{passive:true});
  viewport.addEventListener('wheel',e=>{stopMotion();if(e.shiftKey&&!e.deltaX){e.preventDefault();viewport.scrollLeft+=e.deltaY;scheduleRange();}},{passive:false});
  viewport.addEventListener('keydown',e=>{
    stopMotion(true);
    if(e.target!==viewport)return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();viewport.scrollBy({left:(e.key==='ArrowLeft'?-1:1)*scale*2,behavior:motion()});}
    if(e.key==='Home'){e.preventDefault();jump(START);}
    if(e.key==='End'){e.preventDefault();jump(END);}
  });
  viewport.addEventListener('pointerdown',e=>{
    stopMotion(true);
    if(e.pointerType==='touch'||e.button!==0||e.isPrimary===false||e.target.closest('button'))return;
    cancelAnimations();if(metricsDirty)measure();
    const left=viewport.scrollLeft,top=viewport.scrollTop;
    drag={pointerId:e.pointerId,x:e.clientX,y:e.clientY,startLeft:left,startTop:top,left,top,vx:0,vy:0,time:performance.now(),moved:false};
    viewport.setPointerCapture(e.pointerId);viewport.classList.add('dragging');
  });
  viewport.addEventListener('pointermove',e=>{
    if(!drag||drag.pointerId!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(Math.hypot(dx,dy)>5)drag.moved=true;
    if(!drag.moved)return;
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
    viewport.classList.remove('dragging');releasePointer(finished.pointerId);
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
  root.addEventListener('focusin',e=>{if(!viewport.contains(e.target))stopMotion(true);});
  function pause(){stopMotion(true);cancelAnimations();if(rangeFrame)cancelAnimationFrame(rangeFrame);rangeFrame=0;}
  function show(){active=true;metricsDirty=true;if(searchPending)applySearch();else scheduleRange();}
  function hide(){active=false;cancelSearch();pause();}
  window.addEventListener('blur',()=>{focused=false;pause();});
  window.addEventListener('focus',()=>{focused=true;if(active)show();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();else if(active)show();});
  reducedMotion.addEventListener('change',()=>{if(reducedMotion.matches)pause();scheduleRange();});
  new ResizeObserver(()=>{metricsDirty=true;scheduleRange();}).observe(viewport);
  measure();render({animate:false,jumpYear:metrics.width<600?1983:1978});
  return {show,hide,pause};
}
