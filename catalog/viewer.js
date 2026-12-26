// Only the active viewer may request an original. Decode off-screen and keep
// the preview visible when the file is unavailable or a connection is slow.
function makeOriginalViewer(){
 let active=null, shown=''
 function release(){
  if(active)active.abort()
  active=null
  if(shown)URL.revokeObjectURL(shown)
  shown=''
 }
 async function display(img,src,status,retry,english=false,reload=false){
  release()
  const message=(zh,en)=>english?en:zh
  if(document.activeElement===retry)retry.closest('dialog')?.querySelector('button')?.focus({preventScroll:true})
  retry.hidden=true
  retry.onclick=null
  if(!src){
   status.textContent=message('本机配图 · 仅供个人研究','Local image · For personal research')
   return
  }
  const request=active=new AbortController()
  let objectURL=''
  status.textContent=message('正在载入原图…','Loading original…')
  try{
   const res=await fetch(src,{signal:request.signal,cache:reload?'reload':'force-cache'})
   if(!res.ok)throw Error(String(res.status))
   const blob=await res.blob()
   if(request!==active)return
   if(!/^image\/(webp|jpeg|png)$/.test(blob.type))throw Error('Unexpected format')
   objectURL=URL.createObjectURL(blob)
   const full=new Image()
   full.src=objectURL
   await full.decode()
   if(request!==active||!img.isConnected)return
   img.src=shown=objectURL
   objectURL=''
   status.textContent=message('原图','Original')+' · '+full.naturalWidth+' × '+full.naturalHeight+' px'
  }catch{
   if(request!==active)return
   status.textContent=message('原图加载失败，当前显示缩略图。','Original unavailable. Showing the preview.')
   retry.hidden=false
   retry.onclick=()=>display(img,src,status,retry,english,true)
  }finally{
   if(objectURL)URL.revokeObjectURL(objectURL)
  }
 }
 return {display,release}
}
