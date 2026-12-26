function mountTools(container){
container.append(document.getElementById('toolUI').content.cloneNode(true));
const byId=id=>container.querySelector('#'+id);
const labels={feeds:'生物饵料',resources:'团队资源',learning:'实验学习'};
const fmt=size=>size<1024?size+' B':(size/1024).toFixed(1)+' KB';
let state, selected, serial=0;
function notice(message='',error=false){
  byId('notice').textContent=message;
  byId('notice').className=error?'error':'';
}
async function api(name,data={},metadata){
  const mime={stage:'application/zip','html-inspect':'text/html','html-stage':'text/html'}[name];
  const headers={'X-Tool-Key':key||'','Content-Type':mime||'application/json'};
  if(metadata)headers['X-Tool-Meta']=encodeURIComponent(JSON.stringify(metadata));
  const response=await fetch('/api/'+name,{method:'POST',redirect:'error',headers,body:mime?data:JSON.stringify(data)});
  const result=await response.json();
  if(!response.ok)throw Error(result.error||'请求失败，请刷新重试');
  return result;
}
async function busy(fn){
  container.querySelectorAll('button').forEach(item=>item.disabled=true);
  notice('处理中…');
  try{await fn()}catch(error){notice(error.message,true)}
  finally{container.querySelectorAll('button').forEach(item=>item.disabled=false)}
}
const active=slug=>state.tools.find(x=>x.slug===slug)?.version||null;
const prior=slug=>state.history[slug]?.at(-1);
const idOf=tool=>tool.slug+'@'+tool.version;
async function load(prefer=selected){
  state=await api('status');
  byId('root').textContent=state.root;
  const list=byId('versions');
  list.replaceChildren();
  const releases=state.releases.sort((a,b)=>a.slug.localeCompare(b.slug)||b.version.localeCompare(a.version,'en',{numeric:true}));
  for(const tool of releases){
    const btn=document.createElement('button');
    const status=active(tool.slug)===tool.version?'当前版本':state.published[tool.slug]?.includes(tool.version)?'历史版本':'暂存';
    btn.textContent=tool.title.zh;
    const sub=document.createElement('small');
    sub.textContent='v'+tool.version+'　·　'+status;
    btn.append(sub);
    btn.dataset.id=idOf(tool);
    btn.onclick=()=>busy(async()=>{await select(tool);notice()});
    list.append(btn);
  }
  if(!releases.length){
    list.textContent='还没有工具，请先上传 HTML 或导入 ZIP。';
    byId('empty').hidden=false;
    byId('details').hidden=true;
  }else await select(releases.find(t=>idOf(t)===prefer)||releases[0]);
}
async function select(tool){
  const {slug,version,title,description,section}=tool;
  selected=idOf(tool);
  const seq=++serial;
  for(const btn of byId('versions').children)btn.classList.toggle('selected',btn.dataset.id===selected);
  byId('details').hidden=true;
  byId('empty').hidden=true;
  const changes=await api('detail',{slug,version});
  if(seq!==serial)return;
  const live=active(slug), prev=prior(slug);
  byId('section').textContent=labels[section]+'　/　'+slug;
  byId('current').textContent=live?'当前生效　v'+live:'暂未发布';
  byId('name').textContent=title.zh+'　v'+version;
  byId('description').textContent=description.zh;
  byId('meta').textContent=title.en+' · '+description.en;
  byId('rows').replaceChildren();
  for(const file of changes){
    const row=byId('rows').insertRow();
    for(const value of [file.name,file.size?fmt(file.size):'—',file.change])row.insertCell().textContent=value;
  }
  byId('preview').href=state.preview+'/'+slug+'/'+version+'/';
  byId('activate').hidden=version===live;
  byId('rollback').hidden=!prev;
  byId('rollback').textContent=(live?'回退至 ':'恢复至 ')+'v'+prev;
  byId('disable').hidden=!live||live!==version;
  for(const [cmd,target,question] of [
    ['activate',version,'将发布到「'+labels[section]+'」。文件中的全部数据都可被下载，脚本将在官网运行。请确认已预览并核实来源与公开范围。确认发布 v'+version+' 吗？'],
    ['rollback',prev,'确认切换到 v'+prev+' 吗？'],
    ['disable',live,'确认撤下此工具的当前入口吗？历史版本和已发布的静态资源会保留。']
  ]){
    byId(cmd).onclick=()=>{
      if(confirm(title.zh+'（'+slug+'）\n'+question+'\n目标目录　'+state.root)){
        busy(async()=>{
          await api(cmd,{slug,version:target,active:live});
          await load(idOf({slug,version:target}));
          notice(cmd==='disable'?'已撤下工具入口。':'版本已切换，请检查对应网站。');
        });
      }
    };
  }
  byId('details').hidden=false;
}
byId('upload').onclick=()=>byId('file').click();
byId('uploadHtml').onclick=()=>byId('htmlFile').click();
byId('file').onchange=byId('htmlFile').onchange=({target})=>{
  const file=target.files[0];
  target.value='';
  if(!file)return;
  busy(async()=>{
    if(/\.html?$/i.test(file.name)){
      if(!state?.htmlLimit)throw Error('请关闭本机管理启动窗口并重新打开，再上传 HTML。');
      if(!file.size||file.size>state.htmlLimit)throw Error('请选择非空的 HTML 文件，最大 '+state.htmlLimit/1048576+' MiB。');
      const info=await api('html-inspect',file);
      if(!container.isConnected)return;
      notice();
      return importHtml({file,info,state,labels,api,active,fmt,done:result=>busy(async()=>{
        await load(idOf(result.manifest));
        notice('HTML 已暂存，官网未改变。请打开预览，核对功能与数据后再发布。');
      })});
    }
    if(!/\.zip$/i.test(file.name))throw Error('请选择 HTML 网页或 ZIP 发布包。');
    const result=await api('stage',file);
    await load(idOf(result.manifest));
    notice('导入完成，未切换版本。新增 '+fmt(result.addedBytes)+'，复用 '+fmt(result.reusedBytes)+'。');
  });
};
byId('refresh').onclick=()=>busy(async()=>{await load();notice()});
byId('refresh').click();
}

const $=id=>document.getElementById(id), key=location.hash.slice(1)||sessionStorage.getItem('deskKey')
if(location.hash){history.replaceState(null,'','/');sessionStorage.setItem('deskKey',key)}
const esc=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))
const roleName={owner:'管理员',editor:'编辑',reviewer:'审核',viewer:'只读'}, stages={live:'已上线',draft:'草稿',pending:'待审核',approved:'已通过'}
const num=v=>Number(v).toLocaleString('zh-CN')
const badge=(label,hot=false)=>`<span class="badge${hot?' review':''}">${esc(label)}</span>`
const web=(path,label='官网 ↗')=>`<a target="_blank" rel="noreferrer" href="https://sycszy.icu${esc(path)}">${label}</a>`
const menu=[
 ['home','网站概览','M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z'],
 ['pages','页面管理','M5 2h10l4 4v16H5z M14 2v6h5 M8 12h8 M8 16h6'],
 ['research','科研数据库','M4 6a8 3 0 0 0 16 0 8 3 0 0 0-16 0v12a8 3 0 0 0 16 0V6 M4 12a8 3 0 0 0 16 0'],
 ['media','图片管理','M3 4h18v16H3z M3 17l6-6 4 4 3-3 5 5 M16 8h.1'],
 ['tools','工具发布','M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6'],
 ['traffic','访问统计','M3 21h18M6 17V9m6 8V3m6 14v-5'],
 ['members','权限管理','M12 2l8 3v6q0 7-8 11-8-4-8-11V5z M8 11l3 3 5-6'],
 ['activity','操作记录','M3 12a9 9 0 1 0 2-6L3 8M3 3v5h5M12 7v5l4 2']]
let me,owner,editAccess,team,dirty=false,serial=0,section='home',lang='zh',search='',filter='all'
const box=$('workspace')
function alertBar(s='',ok=false){
 const n=$('alert');n.textContent=s;n.hidden=!s;n.className=ok?'ok':''
 clearTimeout(alertBar.timer)
 if(ok)alertBar.timer=setTimeout(()=>{n.hidden=true},4200)
 if(s&&!ok&&$('popup').open)window.alert(s)
}
async function request(name,data={},options={}){
 const photo=name==='media-upload',batch=name==='research-import'
 const headers={'Content-Type':photo||batch?'application/octet-stream':'application/json','X-Tool-Key':key||''}
 if(batch)headers['X-Research-Revision']=String(options.revision)
 if(photo){
  headers['X-File-Name']=encodeURIComponent(data.name)
  headers['X-Compress']=options.compress===false?'0':'1'
 }
 const r=await fetch('/api/'+name,{method:'POST',cache:'no-store',redirect:'error',headers,body:photo||batch?data:JSON.stringify(data)})
 if((name==='media-file'||name==='media-source')&&r.ok)return r.blob()
 const output=await r.json()
 if(!r.ok)throw new Error(output.error||'操作失败')
 return output
}
function run(fn){return async(e)=>{try{await fn(e)}catch(err){alertBar(err.message==='Failed to fetch'?'连接已中断，请查看启动窗口。':err.message)}}}
function popup(title){$('popupTitle').textContent=title;$('modalBody').replaceChildren();$('popup').showModal();return $('modalBody')}
$('closePopup').onclick=()=>$('popup').close()
$('popup').onclose=()=>$('modalBody').replaceChildren()
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=''}}
function visit(dest,arg){
 if(dirty&&!confirm('还有未保存的改动。确定离开编辑页吗？'))return
 dirty=false;alertBar();section=dest;serial++
 document.querySelectorAll('#menu button').forEach(b=>b.classList.toggle('selected',b.dataset.dest===dest))
 $('heading').textContent=menu.find(r=>r[0]===dest)[1];$('context').replaceChildren()
 const main=document.createElement('div');box.replaceChildren(main);window.scrollTo(0,0)
 const renderer={home:overview,pages:arg?editPage:pageIndex,traffic:n=>mountTraffic(n,request),media:n=>mountMedia(n,request,editAccess,null),
 tools:mountTools,research:researchPanel,members:memberScreen,activity:activityScreen}[dest]
 run(()=>renderer(main,arg,serial))()
}
function events(items){
 return items.length?items.map(x=>`<div class="line listRow"><div>${esc(x.action)} · ${esc(x.target)}<small>${esc(x.name)}</small></div><small>${esc(x.time)}</small></div>`).join(''):'<p class="hint">暂无后台操作记录。</p>'
}
function meter(name,v){
 const gb=x=>(x/1073741824).toFixed(1)
 return v[1]?`<div class="line"><span>${name}</span><small>${gb(v[0])} / ${gb(v[1])} GiB</small></div><progress max="${v[1]}" value="${v[0]}"></progress>`:''
}
async function overview(main,arg,seq){
 main.innerHTML='<p class="hint">正在核对网站内容和访问日志…</p>'
 const [o,r]=await Promise.all([request('overview'),request('traffic',{days:7}).catch(()=>null)])
 if(seq!==serial)return
 $('context').innerHTML=`<small>北京时间 ${esc(o.time)}</small><button id="reload">刷新</button>`
 $('reload').onclick=()=>visit('home')
 const today=r?.daily?.at(-1),pending=o.pages.filter(x=>x.status!=='live'),val=today?.covered?num(today.views):'—'
 const card=(where,title,value,note)=>`<button class="metric" data-to="${where}"><span>${title}</span><b>${value}</b><small>${note}</small></button>`
 const max=Math.max(1,...(r?.daily||[]).map(d=>d.views))
 main.innerHTML=`<section class="metrics">
 ${card('traffic','今日浏览量',val,today?.covered?num(today.ips)+' 个去重 IP · 已筛选':'今日暂无可用日志')}
 ${card('pages','官网页面',o.pages.length/2,`${pending.length} 个版本待处理 · 中英文`)}
 ${card('media','图片库',num(o.images),'含官网图片和上传记录')}
 ${card('tools','已上线工具',num(o.tools.length),esc(o.tools[0]?.title.zh||'尚未发布'))}</section>
 <div class="twocol"><section class="panel"><div class="line"><h2>近七天浏览量</h2><button class="flat" data-to="traffic">查看统计 →</button></div>
 ${r?.files?`<p class="hint">合计 ${num(r.views)} 次浏览 · ${num(r.ips)} 个去重 IP　横线表示缺少日志</p><div class="graph">${r.daily.map(d=>`<div>${d.covered?num(d.views):'—'}<i style="height:${Math.max(1,d.views/max*114)}px"></i><small>${d.date.slice(5).replace('-','/')}</small></div>`).join('')}</div>`:'<p class="hint">未读取到日志，请在访问统计查看详情。</p>'}</section>
 <section class="panel"><div class="line"><h2>数据库</h2>${owner?'<button class="flat" data-to="research">科研资料与关联 →</button>':badge('只读')}</div>${o.catalogues.map(d=>`<div class="line listRow" title="${esc(d.version)}">${web(d.path,esc(d.title)+' ↗')}<span>${num(d.count)} 条</span></div>`).join('')}</section></div>
 <div class="twocol"><section class="panel"><div class="line"><h2>近期操作</h2><button class="flat" data-to="activity">全部记录 →</button></div>${events(o.events)}</section>
 <section class="panel"><h2>服务器资源</h2><p class="hint">${o.cpus||'—'} 核 · 1 分钟平均负载 ${o.load??'—'}</p>${meter('内存',o.memory)}${meter('系统盘',o.disk)}<small>官网版本　${esc(o.release||'本地测试')}</small></section></div>`
 for(const b of main.querySelectorAll('[data-to]'))b.onclick=()=>visit(b.dataset.to)
}
async function activityScreen(n){
 const rows=(await request('activity')).items
 n.innerHTML=`<section class="panel"><h2>最近操作</h2><p class="hint">显示最近 300 条成功变更，时间均为北京时间。</p>${events(rows)}</section>`
}
async function pageIndex(main){
 const list=(await request('pages')).items
 main.innerHTML=`<div class="panel"><div class="filter"><input id="q" type="search" placeholder="输入页面标题、栏目或网址" aria-label="搜索页面"><select id="lang" aria-label="语言"><option value="zh">中文</option><option value="en">English</option></select>
 <select id="stateFilter" aria-label="状态"><option value="all">全部状态</option>${Object.entries(stages).map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}</select><span id="total"></span></div><table><thead><tr><th>页面与路径</th><th>可编辑文案</th><th>状态</th><th>发布版本</th><th>最近操作</th><th>管理</th></tr></thead><tbody id="pageRows"></tbody></table></div>`
 if(!main.isConnected)return
 function paint(){
  const hit=list.filter(x=>x.key.startsWith(lang+'/')&&(filter==='all'||x.status===filter)&&(x.title+x.path+x.key).toLowerCase().includes(search.trim().toLowerCase()))
  $('total').textContent=hit.length+' 个页面'
  $('pageRows').innerHTML=hit.map(x=>`<tr><td><b>${esc(x.title)}</b><small>${esc(x.path)}</small></td><td>${x.count} 处</td><td>${badge(stages[x.status],x.status!=='live')}</td><td>${x.version?'v'+x.version:'原版'}</td><td>${esc(x.by||'—')}<small>${esc(x.updated)}</small></td>
  <td><button data-key="${esc(x.key)}">${editAccess?'编辑':me.role==='reviewer'?'审核':'查看'}</button>　${web(x.path)}</td></tr>`).join('')||'<tr><td colspan="6">没有匹配的页面。</td></tr>'
  for(const b of main.querySelectorAll('[data-key]'))b.onclick=()=>visit('pages',b.dataset.key)
 }
 $('q').value=search;$('lang').value=lang;$('stateFilter').value=filter
 $('q').oninput=e=>{search=e.target.value;paint()}
 $('lang').onchange=e=>{lang=e.target.value;paint()}
 $('stateFilter').onchange=e=>{filter=e.target.value;paint()}
 paint()
}


async function editPage(main,id,seq){
 const d=await request('page',{key:id})
 if(seq!==serial)return
 $('heading').textContent=d.title
 $('context').innerHTML=`<button id="back">← 页面列表</button>${web(d.path,'查看官网原页 ↗')}`
 $('back').onclick=()=>visit('pages')
 const can=editAccess&&(owner||!['pending','approved'].includes(d.status))
 const locked=can?'':'disabled', n=d.draft.note
 const current=(data,f)=>data.edits.find(x=>x.tag===f.tag&&x.before===f.before)?.after??f.before
 const rowNames={p:'段落',h1:'主标题',h2:'二级标题',h3:'三级标题',h4:'小标题',li:'列表条目'}
 const button=(op,name,t='')=>`<button class="${t}" data-op="${op}">${name}</button>`
 const allowed=owner&&(d.status==='approved'||(d.status==='draft'&&d.author==='owner'))
 const checking=(owner||me.role==='reviewer')&&d.status==='pending'
 let image=n?.image||''
 main.innerHTML=`<div class="editGrid"><div><section class="panel"><div class="line"><h2>正文编辑</h2><small>${esc(d.path)}　${d.key.startsWith('zh/')?'中文':'English'}</small></div>
 <p class="hint">仅显示可直接修改的纯文本。含链接、公式和交互控件的部分保持原样。</p>
 ${d.fields.map((f,i)=>`<label class="field">${rowNames[f.tag]} ${i+1}　${f.count>1?badge('同步修改 '+f.count+' 处',true):''}<textarea data-index="${i}" ${locked} rows="${Math.min(9,Math.max(1,Math.ceil(current(d.draft,f).length/33)))}" maxlength="6000">${esc(current(d.draft,f))}</textarea></label>`).join('')||'<p class="hint">此页可在下方添加补充图文。</p>'}
 </section><section class="panel"><h2>补充图文</h2><p class="hint">在本页正文后追加一段内容。清空标题、正文并移除图片即可撤掉此段。</p>
 <label class="field">标题<input id="noteTitle" value="${esc(n?.title)}" maxlength="110" ${locked}></label>
 <label class="field">正文<textarea id="noteBody" rows="4" maxlength="6000" ${locked}>${esc(n?.body)}</textarea></label>
 <div class="actions padded">${can?'<button id="choose">从图片库选图</button><button id="remove">移除配图</button>':''}</div>
 <div id="photo"><img id="picture" alt="" class="blockphoto"><small id="credit"></small><label class="field">图片说明<input id="alt" value="${esc(n?.alt)}" maxlength="180" ${locked}></label></div></section></div>
 <aside class="panel sideEdit"><div class="line"><h2>发布管理</h2>${badge(stages[d.status],d.status!=='live')}</div>
 <p class="hint">当前官网版本　${d.version?'v'+d.version:'原版'}<br>${esc(d.updated)}　${esc(d.by)}</p>
 ${d.comment?`<p class="diff">${esc(d.comment)}</p>`:''}
 ${can?button('save','保存草稿','primary'):''}
 ${button('preview','预览改动')}
 ${allowed?button('publish','核对并发布','primary'):''}
 ${d.status==='draft'&&(team||!owner)&&can?button('submit','提交审核'):''}
 ${checking?button('approve','审核通过','primary')+button('return','退回修改'):''}
 ${d.status!=='live'&&owner?button('discard','放弃草稿','danger'):''}
 <p class="hint" id="hint">保存草稿不会改变官网。已发布的修改在读者重新打开页面时生效。</p>
 ${editAccess?`<details><summary>历史版本</summary><p class="hint">载入后先保存为草稿。核对后发布才能恢复到官网。</p>${[...d.history,{version:0,updated:'原始页面',summary:'移除页面的全部自定义改动'}].map(v=>`<div class="listRow"><b>${v.version?'v'+v.version:'原版'}　${esc(v.by)}</b><small>${esc(v.updated)}<br>${esc(v.summary)}</small><button data-history="${v.version}">载入为草稿</button></div>`).join('')}</details>`:''}
 </aside></div>`
 function flag(){dirty=true;$('hint').textContent='有改动未保存，请先保存草稿。'}
 main.oninput=flag
 function read(){
  const edits=[]
  for(const node of main.querySelectorAll('[data-index]')){
   const {tag,before}=d.fields[+node.dataset.index],after=node.value.trim()
   if(before!==after)edits.push({tag,before,after})
  }
  const title=$('noteTitle').value.trim(),body=$('noteBody').value.trim(),alt=$('alt').value.trim()
  return {edits,note:(title||body||image)?{title,body,image,alt,credit:$('credit').textContent}:null}
 }
 async function fillPhoto(item){
  $('photo').hidden=!image
  if($('remove'))$('remove').hidden=!image
  $('credit').textContent=item?.credit||''
  if(image&&me.role!=='viewer'){
   const img=$('picture'),id=image
   const blob=await request('media-file',{id,thumb:true})
   if(id!==image||!img.isConnected)return
   const url=URL.createObjectURL(blob);img.onload=()=>URL.revokeObjectURL(url);img.src=url
  }
 }
 if(can){
  $('choose').onclick=run(()=>mountMedia(popup('选择配图'),request,can,item=>{
   $('popup').close();image=item.id;$('alt').value=item.title;flag();run(()=>fillPhoto(item))()
  }))
  $('remove').onclick=()=>{image='';$('alt').value='';flag();fillPhoto(null)}
 }
 run(()=>fillPhoto(n))()
 function preview(publish){
  const fresh=read(),node=popup(publish?'核对并发布到官网':'改动预览')
  const diffs=d.fields.map((f,i)=>{
   const old=current(d.live,f),next=current(fresh,f)
   return old===next?'':`<b>${rowNames[f.tag]} ${i+1}</b><div class="diff old">原文　${esc(old)}</div><div class="diff">${esc(next)}</div>`
  }).join('')
  const note=fresh.note,prev=d.live.note
  const noteBlock=v=>`<h3>${esc(v.title)}</h3><p class="noteText">${esc(v.body)}</p>${v.image?`<small>${esc(v.alt)} · ${esc(v.credit)}</small>`:''}`
  node.innerHTML=`<p class="hint">${esc(d.title)}　${esc(d.path)}　与当前官网比较</p>${diffs}
  ${prev?`<div class="diff old">官网现有补充内容${noteBlock(prev)}</div>`:''}
  ${note?`<div class="diff">${noteBlock(note)}<div id="newPhoto"></div></div>`:prev?'<b>将撤下现有补充内容。</b>':''}
  ${!diffs&&!note&&!prev?'<p>没有正文改动。</p>':''}
  ${publish?'<div class="actions"><button class="primary" id="confirmPublish">确认发布到官网</button><small>会立即替换这个语言版本的内容，保留历史。</small></div>':''}`
  if(note?.image&&me.role!=='viewer'){
   const el=document.createElement('img');el.className='blockphoto';el.alt=note.alt;$('newPhoto').append(el)
   run(async()=>{const url=URL.createObjectURL(await request('media-file',{id:note.image}));el.onload=()=>URL.revokeObjectURL(url);el.src=url})()
  }
  if(publish)$('confirmPublish').onclick=run(async()=>{$('popup').close();await perform('publish',{confirmed:true})})
 }
 async function perform(op,extra={}){
  if(seq!==serial)return
  const controls=[...main.querySelectorAll('button:not(:disabled),input:not(:disabled),textarea:not(:disabled)')]
  controls.forEach(b=>b.disabled=true)
  let result
  try{result=await request(op,{key:id,revision:d.revision,...extra})}finally{controls.forEach(b=>b.disabled=false)}
  if(seq!==serial)return
  dirty=false;alertBar()
  const pos=window.scrollY
  await editPage(main,id,seq)
  if(seq!==serial)return
  window.scrollTo(0,pos)
  alertBar(({save:'草稿已保存，官网未改变。',publish:'已发布至官网，当前版本 v'+result.version+'。',restore:'已载入为草稿，尚未发布。',discard:'已放弃未发布内容。',submit:'已提交审核。',approve:'已通过审核。',return:'已退回修改。'})[op],true)
 }
 for(const b of main.querySelectorAll('[data-op]'))b.onclick=run(async()=>{
  const op=b.dataset.op
  if(op==='preview')return preview(false)
  if(op==='save'){
   if(!dirty&&d.status==='live')throw Error('请先修改正文或补充图文。')
   if(['pending','approved'].includes(d.status)&&!confirm('修改后将取消当前审核状态。确定继续？'))return
   return perform(op,{content:read()})
  }
  if(dirty&&op!=='discard')throw Error('请先保存改动后再操作。')
  if(op==='publish')return preview(true)
  if(op==='discard'&&!confirm('确定放弃当前草稿，恢复到官网版本？'))return
  if(op==='return'){const comment=prompt('请输入退回原因');if(comment!==null)await perform(op,{comment});return}
  return perform(op)
 })
 for(const b of main.querySelectorAll('[data-history]'))b.onclick=run(async()=>{
  if(confirm('载入历史内容将替换当前草稿，官网暂时不变。确定继续？'))await perform('restore',{version:+b.dataset.history})
 })
}
async function memberScreen(main){
 const items=(await request('members')).items
 if(!main.isConnected)return
 const select=selected=>`<select aria-label="成员角色">${['editor','reviewer','viewer'].map(r=>`<option value="${r}" ${r===selected?'selected':''}>${roleName[r]}</option>`).join('')}</select>`
 main.innerHTML=`<section class="panel"><div class="line"><h2>后台访问</h2>${badge(team?'团队模式':'仅本人')}</div>
 <p class="hint">${team?'成员仅可通过已获准的本机连接使用临时链接，有效期一小时。重新签发将使旧链接失效。':'当前仅启动器持有人可以管理官网。可以预设成员角色，个人模式下不能签发访问链接。'}</p>
 <table><thead><tr><th>成员</th><th>角色</th><th>当前状态</th><th>操作</th></tr></thead><tbody><tr><td>本人</td><td>管理员</td><td>${badge('已登录')}</td><td>通过 SSH 启动器登录</td></tr>
 ${items.map(x=>`<tr data-member="${esc(x.id)}"><td>${esc(x.name)}</td><td>${select(x.role)}</td><td>${badge(team&&x.active?'已启用':'未开通',!(team&&x.active))}</td><td><button data-cmd="change">保存角色</button> ${team?(x.active?'<button data-cmd="issue">签发临时链接</button> <button data-cmd="revoke">停用</button>':'<button data-cmd="enable">启用</button>'):''}</td></tr>`).join('')}
 </tbody></table>
 <form id="memberForm" class="padded"><input required maxlength="30" placeholder="成员名称" aria-label="成员名称">${select('editor')}<button>预设成员</button></form></section>
 <section class="panel"><h2>角色范围</h2>
 <table class="padded"><tbody>${[['管理员','发布及回退页面和工具，替换官网图片，导入及审核科研资料，管理图库、成员、统计与操作记录'],['编辑','编辑页面、上传和整理图片、提交审核，不能发布'],['审核','查看页面与图片，审核或退回草稿，不能发布'],['只读','查看已上线的页面内容，不可读取草稿和私有图库']].map(([name,info])=>`<tr><td><b>${name}</b></td><td>${info}</td></tr>`).join('')}</tbody></table>
 <small>请勿转发个人启动器的登录链接或 SSH 私钥。预设成员不会创建服务器账号。</small></section>`
 $('memberForm').onsubmit=run(async e=>{
  e.preventDefault()
  await request('member',{action:'create',name:e.target.querySelector('input').value,role:e.target.querySelector('select').value})
  await memberScreen(main)
 })
 for(const tr of main.querySelectorAll('tr[data-member]')){
  const x=items.find(t=>t.id===tr.dataset.member)
  for(const b of tr.querySelectorAll('button'))b.onclick=run(async()=>{
   const cmd=b.dataset.cmd
   if(!confirm('确认对 '+x.name+' 执行「'+b.textContent+'」？'))return
   const r=await request('member',{action:cmd==='enable'?'change':cmd,id:x.id,revision:x.revision,role:tr.querySelector('select').value,active:team&&(cmd==='enable'||x.active)})
   await memberScreen(main)
   if(r.link)popup('本次临时链接').textContent=r.link
  })
 }
}
run(async()=>{
 const info=await request('me')
 me=info.person;team=info.team;owner=me.role==='owner';editAccess=owner||me.role==='editor'
 $('who').innerHTML=`${badge(team?'团队模式':'仅本人')} ${esc(me.name)} · ${owner?'已连接':roleName[me.role]}`
 $('menu').innerHTML=menu.filter(([id])=>owner||id==='pages'||id==='media'&&me.role!=='viewer').map(([id,title,path])=>
 `${id==='members'?'<small>系统</small>':''}<button data-dest="${id}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>${title}</button>`).join('')
 for(const b of $('menu').querySelectorAll('button'))b.onclick=()=>visit(b.dataset.dest)
 visit(owner?'home':'pages')
})()
