// Only published plain text and approved images are applied. Never replace the
// surrounding UI, event listeners, tool cards or embedded catalogue documents.
const siteEditions=(()=>{
 const routeKey=()=>c('zh','en')+'/'+page
 const options={cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'}
 let pages={},loading=false,lastPage,watch
 const originals=new WeakMap()
 const fields='h1,h2,h3,h4,p,li'

 // The static DOM is the fallback. Keep its captions and attribution links so
 // withdrawing a replacement never requires redrawing a lesson or iframe.
 const mark='oocystis-mark',pending=new Map(),active=new Map(),saved=new WeakMap()
 let assets={}
 const assetURL=row=>'/toolbox/pages/'+row.image
 function label(node,row){
  if(node?.nodeType!==3)return
  if(row&&!saved.has(node))saved.set(node,node.data)
  if(saved.has(node))node.data=row?.title??saved.get(node)
 }
 function alt(node,row){
  if(!node.hasAttribute('aria-label'))return
  if(row&&!saved.has(node))saved.set(node,node.getAttribute('aria-label'))
  if(saved.has(node))node.setAttribute('aria-label',row?.title??saved.get(node))
 }

 function decorate(){
  const logo=active.get(mark)
  for(const node of document.querySelectorAll('img.logo,link[rel=icon]')){
   const attr=node.localName==='img'?'src':'href',url=logo?(objectURLs.get(mark)||assetURL(logo)):'/team-assets/oocystis-mark.webp'
   if(node.getAttribute(attr)!==url)node.setAttribute(attr,url)
  }
  for(const node of root.querySelectorAll('[data-photo],[data-image]')){
   const row=active.get(node.dataset.photo||node.dataset.image)
   alt(node,row)
   if(node.matches('button.photoLabel,button.link'))label(node.firstChild,row)
   if(node.matches('.focal'))label(node.querySelector('.photoLabel')?.firstChild,row)
   if(node.matches('.gatePhoto'))label(node.nextElementSibling?.firstChild,row)
   if(node.matches('.fullphoto'))label(node.closest('figure')?.querySelector('figcaption')?.firstChild,row)
  }
  if(view?.startsWith('image_')){
   const id=view.slice(6),img=dialog.querySelector('.zoomBox img'),row=active.get(id)
   if(img){
    img.alt=el('modalTitle').textContent=row?.title??t(media[id][0])
    if(img.getAttribute('src')!==getImg(id))img.src=getImg(id)
   }
  }
  for(const node of document.querySelectorAll('[data-credit]')){
   const row=active.get(node.dataset.credit)
   if(row){
    if(!saved.has(node))saved.set(node,Array.from(node.childNodes))
    node.textContent=row.title+' · '+row.credit
   }else if(saved.has(node)){
    node.replaceChildren(...saved.get(node))
    saved.delete(node)
   }
  }
  const body=root.querySelector('.creditBody')
  if(body){
   let intro=body.querySelector('.originalCredit')
   if(active.size&&!intro){
    intro=document.createElement('strong')
    intro.className='originalCredit'
    intro.textContent=c('以下说明适用于网站原图。替换后的图片请以下方逐图署名为准。','The following notes describe the original images. See the individual credits below for replacements.')
    body.prepend(intro)
   }else if(!active.size)intro?.remove()
   let line=body.querySelector('.markCredit')
   if(logo){
    if(!line){
     line=document.createElement('div')
     line.className='credit markCredit'
     body.querySelector('.credits').before(line)
    }
    line.textContent=logo.title+' · '+logo.credit
   }else line?.remove()
  }
 }

 // Share a decoded local copy between the probe and CSS. The public endpoint
 // is intentionally no-store and would otherwise transfer large files twice.
 const objectURLs=new Map()
 function release(id){
  if(objectURLs.has(id))URL.revokeObjectURL(objectURLs.get(id))
  objectURLs.delete(id)
 }
 async function loadPhoto(id,row){
  let local
  try{
   const response=await fetch(assetURL(row),options)
   if(!response.ok||!/^image\/(jpeg|png|webp)$/.test(response.headers.get('content-type')))return
   const blob=await response.blob()
   if(pending.get(id)!==row)return
   local=URL.createObjectURL(blob)
   const probe=new Image()
   probe.src=local
   try{await probe.decode()}catch{
    // A browser policy can restrict blob images. Keep the direct URL fallback.
    URL.revokeObjectURL(local)
    local=null
    if(pending.get(id)!==row)return
    probe.src=assetURL(row)
    await probe.decode()
   }
   if(pending.get(id)!==row)return
   if(local)objectURLs.set(id,local)
   active.set(id,row)
   document.documentElement.style.setProperty('--img-'+id,'url("'+(local||assetURL(row))+'")')
   local=null
   decorate()
  }catch{
   // Keep the original graphic and attribution when offline or unable to decode.
  }finally{
   if(local)URL.revokeObjectURL(local)
   if(pending.get(id)===row)pending.delete(id)
  }
 }

 function photos(next=assets){
  if(!Object.keys(next).length&&!Object.keys(assets).length)return
  assets=next
  // Decode only images used on this route. Do not swap credits or pixels on
  // failure, or if a previous request finishes after a restore.
  for(const id of [...Object.keys(media),mark]){
   const row=assets['team-assets/'+id+'.webp']
   if(pending.get(id)!==row)pending.delete(id)
   if(row&&active.get(id)?.image===row.image){active.set(id,row);continue}
   if(active.delete(id)){
    document.documentElement.style.removeProperty('--img-'+id)
    release(id)
   }
   if(!row||pending.has(id)||!/^[a-f0-9]{64}$/.test(row.image))continue
   if(id!==mark&&!root.querySelector('[data-image="'+id+'"],[data-photo="'+id+'"]'))continue
   pending.set(id,row)
   loadPhoto(id,row)
  }
  decorate()
 }

 function count(kind){
  if(!Object.hasOwn(pagePaths,page))return
  // The path contains a fixed locale and route key only, never the search input.
  fetch('/toolbox/pages/'+kind+'/'+routeKey(),{...options,keepalive:true}).catch(()=>{})
 }

 function noteElement(note){
  const article=document.createElement('article')
  article.className='wrap editionNote'
  const copy=document.createElement('div')
  article.append(copy)
  for(const [tag,value] of [['h2',note.title],['p',note.body]]){
   if(!value)continue
   const node=document.createElement(tag)
   node.textContent=value
   copy.append(node)
  }
  if(/^[a-f0-9]{64}$/.test(note.image)){
   const figure=document.createElement('figure'),img=document.createElement('img')
   img.alt=note.alt
   img.loading='lazy'
   img.addEventListener('error',()=>{figure.remove();article.classList.remove('editionPhoto')},{once:true})
   img.src='/toolbox/pages/'+note.image
   figure.append(img)
   if(note.credit){
    const caption=document.createElement('figcaption')
    caption.textContent=note.credit
    figure.append(caption)
   }
   article.classList.add('editionPhoto')
   article.append(figure)
  }
  return article
 }

 function apply(){
  const main=root.querySelector('main'),entry=pages[routeKey()]
  watch?.disconnect()
  watch=null
  if(!main)return
  const prior=main.querySelector(':scope > .editionNote')
  prior?.remove()
  if(!entry&&!originals.has(main))return

  // Always match against the source, so edits A→B and B→C cannot cascade.
  const changes=new Map((entry?.edits||[]).map(edit=>[edit.tag+' '+edit.before.trim(),edit.after]))
  function replace(node){
   if(node.childElementCount||node.closest('[data-tool-entry],.editionNote'))return
   const original=originals.get(node)??node.textContent
   const next=changes.get(node.localName+' '+original.trim())??original
   if(node.textContent!==next){
    originals.set(node,original)
    node.textContent=next
   }
  }
  if(changes.size||originals.has(main)){
   main.querySelectorAll(fields).forEach(replace)
   originals.set(main,true)
  }
  if(entry?.note)main.insertBefore(noteElement(entry.note),main.querySelector(':scope > .connections'))
  if(!changes.size)return
  // Local tabs, slide controls and filters can insert fresh text without draw().
  watch=new MutationObserver(records=>{
   for(const record of records)for(const node of record.addedNodes){
    if(node.nodeType!==1||!main.contains(node))continue
    if(node.matches(fields))replace(node)
    node.querySelectorAll(fields).forEach(replace)
   }
  })
  watch.observe(main,{childList:true,subtree:true})
 }

 async function refresh(force=false){
  const next=routeKey()
  if(lastPage&&lastPage!==next)count('visit')
  const changed=lastPage!==next
  lastPage=next
  apply()
  photos()
  if(loading||(!changed&&!force))return
  loading=true
  try{
   const response=await fetch('/toolbox/pages',{...options,signal:AbortSignal.timeout(6000)})
   if(!response.ok)return
   const data=await response.json()
   if(data?.schema!==1||!data.pages||typeof data.pages!=='object')return
   const key=routeKey()
   const update=JSON.stringify(pages[key])!==JSON.stringify(data.pages[key])
   pages=data.pages
   if(view==='find')siteSearch.refresh()
   if(update)apply()
   photos(data.assets||{})
  }catch{
   // The original pages remain usable if the optional snapshot is unavailable.
  }finally{loading=false}
 }
 return {refresh,photos,published:()=>pages,direct:id=>active.has(id)?assetURL(active.get(id)):null,search:()=>count('search')}
})()
