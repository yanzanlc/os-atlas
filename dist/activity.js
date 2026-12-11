// A maintenance filter is a view of the catalogue, never a rewrite of its history.
const priority={lineage:0,kernel:1,influence:2};
export const activityStatus=system=>['active','inactive'].includes(system.activity)?system.activity:'unknown';
export const matchesActivity=(system,status='all')=>status==='all'||activityStatus(system)===status;

export function projectActivityGraph(systems,status='all',year=2026){
 if(status==='all')return systems;
 const byId=new Map(systems.map(system=>[system.id,system]));
 const selected=systems.filter(system=>matchesActivity(system,status)&&system.year<=year);
 const selectedIds=new Set(selected.map(system=>system.id));
 return selected.map(system=>{
  const found=new Map();
  function walk(edge,child,via,seen,kind,since,initial){
   const parent=byId.get(edge.id);
   if(!parent||seen.has(parent.id)||parent.year>year||child.year>year||(edge.since??child.year)>year)return;
   const type=(priority[edge.type]??0)>(priority[kind]??0)?edge.type:kind;
   const effectiveSince=Math.max(since,edge.since??child.year);
   if(selectedIds.has(parent.id)){
    const candidate=via.length?{id:parent.id,type,via:[...via],since:effectiveSince,note:''}:{...initial,id:parent.id,type,via:[]};
    const key=parent.id+':'+type,previous=found.get(key);
    if(!previous||previous.via.length>via.length)found.set(key,candidate);
    return;
   }
   const visited=new Set([...seen,parent.id]);
   for(const upstream of parent.parents||[])walk(upstream,parent,[parent.id,...via],visited,type,effectiveSince,initial);
  }
  for(const edge of system.parents||[])walk(edge,system,[],new Set([system.id]),edge.type,system.year,edge);
  return {...system,parents:[...found.values()]};
 });
}
