// The search term stays in this tab. Only fixed public URLs are fetched.
const siteSearch=(()=>{
 const groups={all:['全部','All'],site:['网页与工具','Pages & tools'],strains:['团队藻种','Team strains'],
  uncultured:['微藻候选','Algal candidates'],copepods:['桡足类','Copepods'],rotifers:['轮虫','Rotifers'],
  cladocerans:['枝角类','Cladocerans'],custom:['补充资料','Additional records']}
 const fold=s=>String(s).normalize('NFKC').toLowerCase().replace(/[\s‐–_-]+/gu,'')
 const size=16,byId=new Map(),edges=new Map(),via=new Map()
 let scope='all',linked=false,offset=0,trail=[],savedScroll=0
 let base,loading,pages,extra,warning=false,unavailable=false,timer,session=0
 const action=(name,text,value='',extra='')=>`<button data-result="${name}" data-value="${safe(value)}" ${extra}>${text}</button>`
 function reset(){
  scope='all';linked=false;typed()
 }
 function typed(){
  offset=0;trail=[];savedScroll=0
 }
 function refresh(){
  if(view!=='find'||!el('matches'))return
  const top=el('matches').scrollTop
  el('matches').innerHTML=render()
  el('matches').scrollTop=top
 }
 const fetchFile=async path=>{
  const res=await fetch(path,{cache:'no-cache',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(30000)})
  if(!res.ok)throw Error()
  return res
 }
 async function catalogues(){
  const bytes=new Uint8Array(await (await fetchFile('/team-web/research-index.json.gz')).arrayBuffer())
  const body=bytes[0]===31&&bytes[1]===139?new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')):bytes
  const data=await new Response(body).json()
  if(data.schema!==1||!Array.isArray(data.records)||!Array.isArray(data.links))throw Error()
  return data
 }
 function index(){
  byId.clear();edges.clear();via.clear()
  for(const data of [base,extra]){
   for(const r of data?.records||[]){
    const group=r.id.split(':',1)[0]
    if(!Object.hasOwn(groups,group)||byId.has(r.id))continue
    byId.set(r.id,{r,group,name:fold(r.title),latin:fold(r.latin),code:fold(r.id),
     terms:fold([groups[group].join(' '),...Object.values(r)].join(' '))})
   }
  }
  for(const data of [base,extra]){
   for(const row of data?.links||[]){
    if(!byId.has(row.from)||!byId.has(row.to))continue
    for(const id of [row.from,row.to]){
     if(!edges.has(id))edges.set(id,[])
     edges.get(id).push(row)
     const other=byId.get(row.from===id?row.to:row.from).r
     if(!via.has(id))via.set(id,[])
     via.get(id).push({title:other.title,text:fold([other.title,other.id,other.latin,row.relation,row.source].join(' '))})
    }
   }
  }
  if(trail.some(id=>!byId.has(id)))typed()
 }
 async function open(){
  const serial=++session
  if(!pages)fetchFile('/team-web/search-pages.json').then(r=>r.json()).then(data=>{pages=data;refresh()}).catch(()=>{})
  unavailable=false;warning=false
  if(!base&&!loading)loading=catalogues().then(data=>{base=data}).catch(()=>{unavailable=true}).finally(()=>{loading=null})
  const supplement=fetchFile('/toolbox/research').then(r=>r.json()).catch(()=>null)
  await loading
  if(serial!==session)return
  if(!byId.size||base&&!byId.has(base.records[0].id)){index();refresh()}
  const next=await supplement
  if(serial!==session)return
  warning=!next
  if(!next||!extra||extra.revision!==next.revision){extra=next;index()}
  refresh()
 }
 function website(terms){
  const rows=new Map(resultIndex().map(row=>[row[0],row]))
  const current=siteEditions.published()
  const matches=[]
  for(const k of Object.keys(pagePaths)){
   const row=rows.get(k),title=nameOf(k)
   const body=['zh','en'].map(locale=>{
    const key=locale+'/'+k,edition=current[key]
    let text=pages?.[key]||''
    for(const edit of edition?.edits||[])text=text.replaceAll(edit.before,()=>edit.after)
    return text+' '+Object.values(edition?.note||{}).join(' ')
   })
   const content=fold([title,...(row||[]),...body].flat().join(' '))
   if(terms.every(w=>content.includes(w)))matches.push(btn(k,`<b>${safe(title)}</b><small>${safe(row?.[3]||c('官网页面','Website'))}</small>`,'split'))
  }
  return matches
 }
 function item({r,group,through}){
  const n=edges.get(r.id)?.length
  const caption=r.latin!==r.title&&r.latin||r.group||r.id
  const reason=through?'<em>'+c('通过关联匹配 · ','Via related record · ')+safe(through.title)+'</em>':''
  return action('record',`<span><b>${safe(r.title)}</b><small>${safe(caption)}</small>${reason}</span><small>${t(groups[group])}${n?`<em>${n} ${c('条关联','linked')}</em>`:''}</small>`,r.id,'class="split rsRow"')
 }
 function evidence(x){
  const url=x.match(/https?:\/\/[^\s<>"'·]+/i)?.[0]
  if(!url)return safe(x)
  return safe(x).replace(safe(url),()=>`<a href="${safe(url)}" rel="noreferrer" target="_blank">${safe(url)} ↗</a>`)
 }
 function detail(id){
  const {r,group}=byId.get(id),links=edges.get(id)||[]
  const native=id.slice(group.length+1)
  const url=group==='custom'?'':group==='strains'?linkPath(native):linkPath(group)+'#record='+encodeURIComponent(native)
  const other=e=>e.to===id?e.from:e.to
  const fields=[[c('学名或分类线索','Name or taxonomic clue'),r.latin],[c('编号','Identifier'),r.id],
   [c('类群','Group'),r.group],[c('别名与索引词','Other names and keys'),r.aliases],[c('地区','Region'),r.region],
   [c('摘要','Summary'),r.summary],[c('资料来源','Source'),r.source]]
  return `<article class="rsDetail"><div class="split">${action('back','← '+c('返回','Back'))}${url?`<a class="rsOriginal" href="${safe(url)}" rel="noopener" target="_blank">${c('打开原始记录','Open original record')} ↗</a>`:''}</div>
   <small>${t(groups[group])}</small><h3>${safe(r.title)}</h3>
   <dl>${fields.filter(([,v])=>v).map(([k,v])=>`<dt>${k}</dt><dd>${v===r.source?evidence(v):safe(v)}</dd>`).join('')}</dl>
   <h4>${c('关联资料','Related records')} · ${links.length}</h4>
   ${links.map(x=>{
    const target=byId.get(other(x))
    return `<section>${item(target)}<div>${x.from===id?'→':'←'} ${safe(x.relation)}</div><small>${c('依据','Evidence')} · ${evidence(x.source)}</small></section>`
   }).join('')||`<small>${c('暂无已核对的关联。','No documented links yet.')}</small>`}</article>`
 }
 function render(){
  if(trail.length&&byId.has(trail.at(-1)))return detail(trail.at(-1))
  const word=fold(query),terms=query.trim().split(/\s+/).map(fold).filter(Boolean)
  const counts=Object.fromEntries(Object.keys(groups).map(k=>[k,0]))
  const site=linked?[]:[...website(terms),...toolResults(terms)]
  counts.site=site.length
  const buckets=[[],[],[],[]]
  for(const entry of byId.values()){
   const {r,name,latin,code,group,terms:content}=entry
   if(linked&&!edges.has(r.id))continue
   const direct=terms.every(w=>content.includes(w))
   const through=!direct&&via.get(r.id)?.find(v=>terms.every(w=>content.includes(w)||v.text.includes(w)))
   if(!direct&&!through)continue
   counts[group]++
   if(scope!=='all'&&scope!==group)continue
   const rank=!word?3:[name,latin,code,code.slice(group.length+1)].includes(word)?0:
    name.startsWith(word)||latin.startsWith(word)||fold(r.aliases)===word?1:
    name.includes(word)||latin.includes(word)||edges.has(r.id)?2:3
   if(through)buckets[2].push({...entry,through})
   else buckets[rank].push(entry)
  }
  counts.all=Object.values(counts).reduce((a,b)=>a+b,0)
  const shown=scope==='all'||scope==='site'?site:[]
  const rows=[...buckets[0],...buckets[1],...shown,...buckets[2],...buckets[3]]
  const total=rows.length
  if(offset>=total)offset=0
  const bar=Object.entries(groups).filter(([k])=>k!=='custom'||counts.custom||scope===k).map(([k,pair])=>
   action('scope',t(pair)+' <span>'+counts[k].toLocaleString()+'</span>',k,`aria-pressed="${scope===k}"`)).join('')
  const note=unavailable?c('科研索引暂不可用。','Research index unavailable.'):loading?c('正在加载科研索引…','Loading research index…'):
   warning?c('补充资料暂不可用。','Additional records unavailable.'):''
  return `<div class="rsBar">${bar}${action('linked',c('仅看有关联的记录','Linked only'),'',`aria-pressed="${linked}"`)}</div>
   ${note?`<div class="rsStatus">${note} ${!loading?action('reload',c('重试','Retry')):''}</div>`:''}
   ${rows.slice(offset,offset+size).map(r=>typeof r==='string'?r:item(r)).join('')||(!loading?`<p>${c('没有匹配的条目。可更换关键词或查看全部分类。','No matches. Change the keywords or filters.')}</p>`:'')}
   ${total>size?`<div class="rsPager split">${action('page',c('上一页','Previous'),-size,offset?'':'disabled')}<small>${offset/size+1} / ${Math.ceil(total/size)}</small>${action('page',c('下一页','Next'),size,offset+size<total?'':'disabled')}</div>`:''}`
 }
 function click({result,value}){
  if(result==='reload')return open()
  let top=0
  if(result==='record'&&byId.has(value)){
   if(!trail.length)savedScroll=el('matches').scrollTop
   trail.push(value);siteEditions.search()
  }else if(result==='back'){
   trail.pop()
   if(!trail.length)top=savedScroll
  }else if(result==='page')offset+=Number(value)
  else if(result==='scope'){scope=value;typed();if(scope==='site')linked=false}
  else if(result==='linked'){linked=!linked;typed();if(linked&&scope==='site')scope='all'}
  refresh();el('matches').scrollTop=top
  el('matches').focus({preventScroll:true})
 }
 function type(){
  typed();clearTimeout(timer)
  timer=setTimeout(()=>{refresh();if(el('matches'))el('matches').scrollTop=0},100)
 }
 function enter(){
  clearTimeout(timer);refresh()
  el('matches').querySelector('.rsRow,[data-open],a')?.click()
 }
 return {open,reset,render,click,type,enter,refresh}
})()
