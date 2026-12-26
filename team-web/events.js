const dialog=el('modal'),root=el('site'),getImg=k=>siteEditions.direct(k)||getComputedStyle(document.documentElement).getPropertyValue('--img-'+k).trim().slice(5,-2)
const setMenu=(on,key='')=>document.querySelectorAll('.drop>[data-action=dropdown]').forEach(trigger=>{
 const id=trigger.getAttribute('aria-controls'),visible=on&&id===key
 el(id).hidden=!visible;trigger.setAttribute('aria-expanded',String(visible))
})
const allPages=['home',...Object.keys(labels),...Object.keys(research),...labKeys]
let z=1,drag,remember={},returnSearch=false
function destination(){
 const [,locale,...segments]=location.pathname.split('/')
 lang=Number(locale==='en')
 const slug=segments.join('/').replace(/\/$/,'')
 return Object.keys(pagePaths).find(k=>pagePaths[k]===slug)||'home'
}
const $=s=>document.querySelector(s)
function focusOn(selector){$(selector)?.focus({preventScroll:true})}
function draw(top=0){
 document.documentElement.lang=c('zh-CN','en')
 document.title=(page==='home'?'':nameOf(page)+' · ')+actualName()
 document.querySelector('link[rel=canonical]').href='https://sycszy.icu'+linkPath(page)
 for(const tag of document.querySelectorAll('link[hreflang]'))tag.href='https://sycszy.icu'+linkPath(page,tag.hreflang==='en'?'en':'zh')
 root.innerHTML=render()
 showTools()
 refreshTools()
 siteEditions.refresh()
 if(page==='home')$('[data-nav=home]').setAttribute('aria-current','page')
 if(returnSearch&&query) {
  const node=document.createElement('button');node.className='searchBack';node.dataset.open='find';node.innerHTML=icon('prev')+c('返回搜索结果','Back to search')
  $('.slim')?.append(node)
 }
 window.scrollTo({top,behavior:'instant'})
}
function closeLayer(){if(dialog.open)dialog.close();view=null;drag=null}
function route(k,restore=false){
 if(!allPages.includes(k))return
 closeLayer()
 if(page===k&&!restore){window.scrollTo({top:0,behavior:'smooth'});return}
 const old=page
 remember[page]=scrollY
 if(!restore){
  try{
   history.replaceState({k:page,y:scrollY},'')
   history.pushState({k},'',linkPath(k))
  }catch(e){location.assign(linkPath(k));return}
 }
 page=k
 if(k!==old){
 mode=0;showGuide=false;resetQ()
 if(k==='practice'&&labKeys.includes(old))pract=labKeys.indexOf(old)
 }
 const up=(sectionKey(old)===k||catalog[old]&&k==='collection')&&k!==old
 draw(restore&&history.state?.k===k?history.state.y||0:up?remember[k]||0:0)
 focusOn('main')
}
if('scrollRestoration' in history)history.scrollRestoration='manual'
window.addEventListener('pageshow',e=>{if(e.persisted){refreshTools();siteEditions.refresh(true)}})
window.addEventListener('popstate',()=>{
 const priorLang=lang,k=destination()
 // A record-only hash change should keep the current frame and its filters.
 if(page===k&&lang===priorLang&&linkedRecordId()){closeLayer();return}
 route(k,true)
})
window.addEventListener('hashchange',()=>{if(destination()!==page)route(destination(),true)})
function updateLocale(){
 const y=scrollY,anchor=page==='home'?['home','research','focus','resources','learning','collab'].reverse().map(el).find(e=>e.getBoundingClientRect().top<=132):null
 const top=anchor?.getBoundingClientRect().top, bottom=scrollY+innerHeight>=document.documentElement.scrollHeight-3
 const keepZoom=z
 lang=1-lang;try{history.replaceState({k:page,y},'',linkPath(page))}catch{}draw(y)
 if(bottom)window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'})
 else if(anchor)window.scrollBy({top:el(anchor.id).getBoundingClientRect().top-top,behavior:'instant'})
 if(view){show(view);if(keepZoom>1&&view.startsWith('image_'))setZoom(keepZoom)}
 else focusOn('header .lang')
}
function show(k){
 view=k;z=1;previous=null
 const p=panel(k),big=k.startsWith('image_')
 dialog.classList.toggle('gallery',big)
 const tools=big?`<div class="fullTools flex"><button class="round" data-zoom="-0.5" aria-label="${c('缩小','Zoom out')}" disabled>${icon('xminus')}</button><output id="zlevel">100%</output><button class="round" data-zoom="0.5" aria-label="${c('放大','Zoom in')}">${icon('xplus')}</button></div>`:''
 let body=p[1]
 if(big)body=body.replace('<img ','<div class="zoomBox"><img draggable="false" ').replace('><div class="split">','></div><div class="split">')
 dialog.innerHTML=`<div class="modalbar split"><span id="modalTitle">${p[0]}</span><div class="flex">${tools}<button data-action="lang" class="lang">${c('EN','中文')}</button><button class="round" aria-label="${c('关闭','Close')}" data-action="close">${icon('close')}</button></div></div><div class="modalbody">${body}</div>`
 if(big)siteEditions.photos()
 if(!dialog.open)dialog.showModal()
 dialog.scrollTop=0
 if(k==='find'){siteSearch.open();refreshTools();el('keywords').focus();el('keywords').setSelectionRange(query.length,query.length)}
 else focusOn('#modal [data-action=close]')
}
function setZoom(n){
 const box=$('.zoomBox'),img=$('.zoomBox img')
 const fx=(box.scrollLeft+box.clientWidth/2)/box.scrollWidth,fy=(box.scrollTop+box.clientHeight/2)/box.scrollHeight
 z=Math.max(1,Math.min(3,n));box.classList.toggle('big',z>1)
 img.style.width=img.style.height=el('zlevel').textContent=(100*z)+'%'
 box.scrollLeft=fx*box.scrollWidth-box.clientWidth/2;box.scrollTop=fy*box.scrollHeight-box.clientHeight/2
 $('[data-zoom="-0.5"]').disabled=z===1;$('[data-zoom="0.5"]').disabled=z===3
}
dialog.addEventListener('pointerdown',e=>{let b=e.target.closest('.zoomBox.big');if(b){drag=[b,e.clientX+b.scrollLeft,e.clientY+b.scrollTop];b.setPointerCapture(e.pointerId)}})
dialog.addEventListener('pointermove',e=>{if(drag){drag[0].scrollLeft=drag[1]-e.clientX;drag[0].scrollTop=drag[2]-e.clientY}})
for(let a of ['pointerup','pointercancel','lostpointercapture'])dialog.addEventListener(a,()=>drag=null)
dialog.addEventListener('close',()=>{if(!dialog.open){view=null;drag=null}})
const getOpen=()=>Array.from(document.querySelectorAll('.guideRow details')).map((v,i)=>v.open?i:-1).filter(i=>i!==-1)
document.addEventListener('toggle',e=>{if(e.target.closest('.guideRow'))opened=getOpen()},true)
document.addEventListener('click',async e=>{
 if(simAction(e))return
 if(e.target===dialog){const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closeLayer();return}
 const hit=e.target.closest('button,a')
 if(!hit||hit.dataset.action!=='dropdown')setMenu(false)
 if(!hit)return
 const d=hit.dataset,a=d.action,h=hit.getAttribute('href')
 if(a==='dropdown'){const id=hit.getAttribute('aria-controls');return setMenu(el(id).hidden,id)}
 if(learnAction(d))return
 if(d.odfull){selectSimulation(0,trans);return route('simulations')}
 if(benchSwitch(d)||resourceClick(d))return
 if(a==='lang')return updateLocale()
 if(a==='close')return closeLayer()
 if(d.zoom)return setZoom(z+Number(d.zoom))
 if(d.photo)return show('image_'+d.photo)
 if(d.result&&view==='find')return siteSearch.click(d)
 if(d.open==='find'){if(!hit.classList.contains('searchBack')){query='';siteSearch.reset()}return show('find')}
 if(d.open){
  if(h&&(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey))return
  e.preventDefault()
  returnSearch=view==='find'&&query.trim().length>0
  const result=returnSearch&&hit.closest('#matches')&&d.open!==page
  route(d.open)
  if(result&&page===d.open)siteEditions.search()
  return
 }
 if(h==='#home'||h==='#top'){e.preventDefault();window.scrollTo({top:0,behavior:'smooth'});focusOn(h==='#top'?'header .brand':'main');return}
 if(d.step){
  slide=(slide+Number(d.step)+plates.length)%plates.length;el('slides').dataset.slide=slide;el('slides').innerHTML=heroMarkup();siteEditions.photos()
  $('.hero-info').classList.add('appear');focusOn('[data-step="'+d.step+'"]');return}
 if(d.tab!=null){feature=+d.tab;el('focus-content').innerHTML=focusBody();siteEditions.photos();$('.focal').classList.add('appear');focusOn('[data-tab][aria-pressed=true]');return}
 if(d.labtype!=null){labType=+d.labtype;el('courses').innerHTML=courseList();focusOn('[data-labtype][aria-pressed=true]');return}
 if(d.mark!=null){
  opened=getOpen();const n=+d.mark
  doneSteps=doneSteps.includes(n)?doneSteps.filter(x=>x!==n):[...doneSteps,n]
  el('guideWrap').innerHTML=guide();focusOn('[data-mark="'+n+'"]');return
 }
 if(d.topic!=null){collabType=+d.topic;el('contactBody').innerHTML=contactBody();focusOn('[data-topic][aria-pressed=true]');return}
 if(a==='copy'){
  const field=el('outline'),state=el('copyState')
  try{await navigator.clipboard.writeText(field.value);state.textContent=c('提纲已复制。','Outline copied.')}
  catch{field.hidden=false;field.focus();field.select();state.textContent=c('提纲已选中，按 Ctrl+C 或 ⌘C 复制。','Press Ctrl+C or ⌘C to copy the selection.')}
 }
})
document.addEventListener('change',e=>{
 if(resourceChange(e.target))return
})
document.addEventListener('input',e=>{
 if(simAction(e))return
 if(e.target.dataset.dial)return LabRun.interact(e.target.dataset.dial,e.target)
 if(benchInput(e.target))return
 if(e.target.id==='strainQ'){strainFilter.q=e.target.value;el('strainList').innerHTML=strainList()}
 if(e.target.id==='keywords'){query=e.target.value;siteSearch.type()}
 if(e.target.id==='transmit'){trans=+e.target.value;el('odOutput').textContent=odText();el('percent').textContent=trans+'%';el('beamAfter').style.setProperty('--T',trans/100)}
})
document.addEventListener('keydown',e=>{
 if(simAction(e))return
 if(e.isComposing)return
 if(!dialog.open&&e.key==='Escape'){const trigger=$('.drop>button[aria-expanded=true]');setMenu(false);trigger?.focus()}
 if(e.target.id==='keywords'&&e.key==='Enter'){e.preventDefault();siteSearch.enter()}
 if(e.target.closest('input,select,textarea'))return
 if(!dialog.open&&e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();setMenu(false);query='';siteSearch.reset();show('find')}
 if(!dialog.open&&e.target.closest('.carousel')&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();$('[data-step="'+(e.key==='ArrowLeft'?-1:1)+'"]').click()}
})
document.addEventListener('focusin',e=>{if(!e.target.closest('.drop'))setMenu(false)})
document.addEventListener('fullscreenchange',simAction)
loadProgress()
page=destination()
if(page==='uncultured'||(page==='home'&&!lang)){
 if(page==='uncultured')document.title=nameOf(page)+' · '+actualName()
 else $('[data-nav=home]').setAttribute('aria-current','page')
 siteEditions.refresh()
}else draw()

// Catalogue frames load their own data asynchronously. Deliver a link when
// the current frame is ready, or immediately if the visitor changes the hash.
function linkedRecordId(){
 if(page!=='uncultured'&&!feedKeys.includes(page))return
 const id=new URLSearchParams(location.hash.slice(1)).get('record')
 if(id&&/^[\w:-]{1,64}$/.test(id))return id
}
function sendLinkedRecord(source){
 const id=linkedRecordId()
 if(!id)return
 const frame=$('iframe.candidateFrame')
 if(!frame?.contentWindow||frame.contentWindow!==source||location.origin==='null')return
 if(page==='uncultured'&&frame.hidden)resourceClick({action:'switchCatalogue'})
 source.postMessage({type:'atlas:open-record',id},location.origin)
}
window.addEventListener('message',e=>{
 if(e.origin===location.origin&&e.data==='atlas:catalogue-ready')sendLinkedRecord(e.source)
})
window.addEventListener('hashchange',()=>sendLinkedRecord($('iframe.candidateFrame')?.contentWindow))
// A pre-rendered frame may already be running when the site script loads.
sendLinkedRecord($('iframe.candidateFrame')?.contentWindow)

if(location.hash==='#search')show('find')
