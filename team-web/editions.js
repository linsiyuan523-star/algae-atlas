// Only published plain text and approved images are applied. Never replace the
// surrounding UI, event listeners, tool cards or embedded catalogue documents.
const siteEditions=(()=>{
 const routeKey=()=>c('zh','en')+'/'+page
 const options={cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'}
 let pages={},loading=false,lastPage,watch
 const originals=new WeakMap()
 const fields='h1,h2,h3,h4,p,li'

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
   if(update)apply()
  }catch{
   // The original pages remain usable if the optional snapshot is unavailable.
  }finally{loading=false}
 }
 return {refresh,search:()=>count('search')}
})()
