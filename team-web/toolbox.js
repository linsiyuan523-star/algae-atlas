// Tool releases have a separate lifecycle. The static site needs no registry at build time.
const toolSlots={feeds:'main > .chapter',resources:'main .hub > .highlightPanel',learning:'main > .lessons'}
let publishedTools=[],loadingTools=false
const toolURL=slug=>'/'+c('zh','en')+'/tools/'+slug
const toolText=value=>safe(c(value.zh,value.en))

function publicTools(data){
 if(data?.schema!==1||!Array.isArray(data.tools))return []
 const seen=new Set()
 const bilingual=value=>[value?.zh,value?.en].every(s=>typeof s==='string'&&s.trim())
 return data.tools.filter(item=>{
  const slug=item?.slug
  if(typeof slug!=='string'||!/^[a-z][a-z0-9-]{0,47}$/.test(slug)||seen.has(slug))return false
  if(typeof item.section!=='string'||!Object.hasOwn(toolSlots,item.section)||!bilingual(item.title)||!bilingual(item.description))return false
  seen.add(slug)
  return true
 })
}

function toolResults(){
 const term=normName(query.trim())
 return publishedTools.filter(({slug,title,description})=>
  normName([slug,title.zh,title.en,description.zh,description.en,'在线工具 Online tools'].join(' ')).includes(term)
 ).map(({slug,title})=>`<a class="split" href="${toolURL(slug)}"><b>${toolText(title)}</b><small>${c('在线工具','Online tools')}</small></a>`).join('')
}

function showTools(){
 if(!Object.hasOwn(toolSlots,page))return
 const slot=root.querySelector(toolSlots[page])
 if(!slot)return
 root.querySelectorAll('[data-tool-entry]').forEach(node=>node.remove())
 for(const {slug,section,title,description} of publishedTools){
  if(page!==section)continue
  const name=toolText(title)
  slot.insertAdjacentHTML('beforebegin',`<section data-tool-entry class="${page==='resources'?'':'wrap '}feedCatalogue"><div class="feedGate">
   <div><h2>${name}</h2><p>${toolText(description)}</p></div>
   <a href="${toolURL(slug)}" class="btn dark" aria-label="${c('打开','Open ')}${name}">${c('打开工具','Open tool')}${icon('arr')}</a>
  </div></section>`)
 }
}

// Only refresh the cards and open search results, never the surrounding page or forms.
async function refreshTools(){
 if(loadingTools||(!Object.hasOwn(toolSlots,page)&&view!=='find'))return
 loadingTools=true
 try{
  const res=await fetch('/toolbox/registry',{cache:'no-store',signal:AbortSignal.timeout(6000)})
  if(!res.ok)return
  const next=publicTools(await res.json())
  if(JSON.stringify(next)===JSON.stringify(publishedTools))return
  publishedTools=next
  showTools()
  if(view==='find'&&el('matches'))el('matches').innerHTML=results()
 }catch{
  // Keep existing content usable when the optional registry is unavailable.
 }finally{loadingTools=false}
}
