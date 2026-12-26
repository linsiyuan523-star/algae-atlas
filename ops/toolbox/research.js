// Mounted by the desktop management console. The server checks the owner
// role and revision on every change, including changes from a second computer.
function researchPanel(main, arg, seq) {
 if (!owner) return
 const scopes={strains:'团队藻种',uncultured:'微藻候选序列',copepods:'桡足类',rotifers:'轮虫',cladocerans:'枝角类',custom:'补充资料'}
 const fields={id:'编号',title:'名称',latin:'学名',group:'类群',region:'地区',aliases:'别名',summary:'摘要',source:'来源'}
 const edge={from:'起点编号',to:'终点编号',relation:'关系',source:'来源'}
 const find=s=>main.querySelector(s)
 const api=(name,...args)=>request('research-'+name,...args)
 const reviewed=new Set()
 let state,result,busy=false
 let query={view:'records',q:'',scope:'',page:1}
 const active=()=>seq===serial && main.isConnected
 const draftSize=()=>Object.values(state.pending||{}).reduce((a,b)=>a+b,0)
 const pages=()=>Math.max(1,Math.ceil(result.total/result.limit))
 const pending=()=>query.view==='pending'
 const text=v=>v?esc(v):'<small>—</small>'
 const act=(action,label,value='',cls='flat')=>`<button type="button" class="${cls}" data-op="${action}" data-value="${esc(value)}">${esc(label)}</button>`
 main.className='rsLab'
 main.innerHTML='<p class="hint">正在读取科研数据库…</p>'
 $('context').innerHTML='<small></small><button type="button">刷新</button>'
 const refresh=$('context').querySelector('button')

 async function perform(fn) {
  if (busy || !active()) return
  busy=true
  refresh.disabled=main.inert=true
  main.setAttribute('aria-busy','true')
  alertBar()
  try {await fn()}
  catch (error) {
   if (!active()) return
   if (/资料已变化/.test(error.message)) {
    reviewed.clear()
    try {await reset()} catch {if(active()) alertBar('资料已变化，刷新失败。请重新连接后核对。');return}
    if(active()) alertBar('另一处已更新资料，已刷新列表。请重新核对后再操作。')
   } else alertBar(error.message==='Failed to fetch'?'连接已中断。请检查启动窗口，再刷新核对状态。':error.message)
  } finally {
   refresh.disabled=main.inert=busy=false
   main.removeAttribute('aria-busy')
  }
 }

 async function reset(next) {
  state=next||await api('status')
  if (!active()) return
  reviewed.clear()
  await show(state.pending?'pending':'records')
 }

 async function show(view,q='',scope='',page=1,scroll=false) {
  const params={view,q,scope,page,limit:view==='pending'?10:25}
  const data=await api('search',params)
  if (!active()) return
  if(data.revision!==state.revision) throw Error('资料已变化')
  result=data
  query=params
  draw()
  if (scroll) find('.rsResults').scrollIntoView({block:'start'})
 }

 function tools() {
  const p=state.pending
  return `<section class="panel rsTools">
   <div class="line"><div><h2>补充资料</h2><small>四个原库和团队藻种资料只读。导入后先生成私有草稿，审核通过后再公开。</small></div>
   <div class="actions">
   ${p?act('pending','审核草稿','','primary'):act('import','导入 CSV / JSON','','primary')}
   ${act('export','导出已发布 JSON','','')}
   ${state.canRollback?act('rollback','回退一版','','danger'):''}
   </div></div>
   <input hidden type="file" accept=".csv,.json" aria-label="选择科研资料文件">
   <div class="actions rsTemplates"><small>下载 CSV 模板</small>${act('template','记录','records')}${act('template','关联','links')}
   <details><summary>导入说明</summary>
    <p>在 Excel 中将模板另存为 CSV UTF-8，每个文件只放一种表。也可上传 JSON，顶层包含 records 和 links 数组，可任选一项或同时导入。每批最多 5,000 条，文件不超过 4 MiB。</p>
    <p>记录必填编号、名称和来源。编号以 <code>custom:</code> 开头，后接 1 至 64 个英文字母、数字、短横线或下划线，如 <code>custom:sample_01</code>。相同编号更新原记录，省略的列保留原值，空白单元格会清空原值。</p>
    <p>关联四列都要填。点击记录的「复制编号」获取两端编号，或引用同一 JSON 中的新记录。起点、终点和关系都相同时更新来源。请写明可核对的文献或数据出处，避免把分类线索当作定种结论。</p>
    <p>只接受单行纯文本。名称、学名、类群和地区各限 160 字，别名和来源各限 500 字，摘要限 1,000 字，关系限 100 字。发布后所有字段可公开下载。</p>
    <p>JSON 记录字段为 <code>${Object.keys(fields).join(', ')}</code>，关联字段为 <code>${Object.keys(edge).join(', ')}</code>。</p>
   </details></div>
   ${p?`<div class="line rsBanner"><div>${badge('未公开',true)}　记录新增 ${num(p.added)}、更新 ${num(p.updated)}　关联新增 ${num(p.linksAdded)}、更新 ${num(p.linksUpdated)}</div>
    <div class="actions">${act('export','导出草稿 JSON','pending')}${act('discard','放弃草稿','','danger')}</div></div>`:''}
  </section>`
 }

 function draw() {
  const s=state, links=query.view==='links'
  const card=(view,label,count,note,scope='')=>`<button class="metric" data-op="${view}" data-value="${scope}" ${view==='pending'&&!s.pending?'disabled':''}
   aria-pressed="${view===query.view&&query.scope===scope}"><span>${label}</span><b>${num(count)}</b><small>${note}</small></button>`
  $('context').querySelector('small').textContent='资料版本 '+s.revision
  main.innerHTML=`<section class="metrics">
   ${card('records','公开记录',s.total,'原库与补充资料')}
   ${card('links','跨库关联',s.links,'含手工关联 '+num(s.customLinks)+' 条')}
   ${card('records','补充记录',s.counts.custom,'已公开','custom')}
   ${card('pending','待审核',draftSize(),s.pending?'查看逐条差异':'暂无草稿')}
  </section>${tools()}<section class="panel rsResults">
   <div class="line"><h2>${pending()?'核对待发布内容':links?'关联检索':'记录检索'}</h2><small>共 ${num(result.total)} 条　·　第 ${query.page} / ${pages()} 页</small></div>
   ${pending()?'<p class="hint">绿色标注变更后的字段。请逐页核对内容、关联方向和来源，在每页末尾确认。</p>':`
    <form class="filter" role="search">
     <select aria-label="资料库"><option value="">全部资料库</option>
      ${Object.entries(scopes).map(([k,v])=>`<option value="${k}" ${query.scope===k?'selected':''}>${v}${links?'':' · '+num(s.counts[k])}</option>`).join('')}
     </select>
     <input type="search" maxlength="160" value="${esc(query.q)}" aria-label="搜索科研资料" placeholder="${links?'搜索两端编号、名称、关系或来源':'搜索编号、名称、学名、别名或地区'}">
     <button class="primary">搜索</button>${act(query.view,'重置')}
    </form>`}
   ${pending()?result.items.map(diff).join(''):list(links)}
   <div class="rsFooter">${pending()?`<label><input type="checkbox" ${reviewed.has(query.page)?'checked':''}> 我已核对本页全部变更及来源，确认可以公开</label>`:''}
    <div class="line"><small aria-live="polite">${pending()?'已核对 '+reviewed.size+' / '+pages()+' 页':'第 '+query.page+' / '+pages()+' 页'}</small>
    <div class="actions"><button data-op="prev" ${query.page===1?'disabled':''}>上一页</button>
    <button data-op="next" ${query.page===pages()?'disabled':''}>下一页</button>
    ${pending()?'<button class="primary" data-op="publish" '+(reviewed.size===pages()?'':'disabled')+'>确认发布</button>':''}
    </div></div>
   </div></section>`
 }

 function list(links) {
  if(!result.total) return '<p class="rsEmpty">没有匹配的资料。可切换资料库或减少搜索词。</p>'
  const headers=links?['起点编号','关系','终点编号','来源']:['记录','类群 / 地区','资料库','操作']
  return `<table class="${links?'rsEdges':'rsRows'}"><thead><tr>${headers.map(h=>'<th>'+h+'</th>').join('')}</tr></thead><tbody>`+
   result.items.map((r,i)=>links?
    `<tr><td>${act('endpoint',r.from,r.from)}</td><td>${esc(r.relation)}</td><td>${act('endpoint',r.to,r.to)}</td><td>${esc(r.source)}</td></tr>`:
    `<tr><td>${act('detail',r.title,i)}${r.title!==r.latin?'<i>'+esc(r.latin)+'</i>':''}<small>${esc(r.id)}</small></td>
     <td><span>${text(r.group)}</span><small>${esc(r.region)}</small></td>
     <td>${badge(scopes[r.id.split(':')[0]])}</td>
     <td>${act('copy','复制编号',r.id)}${act('related','查关联',r.id)}</td></tr>`
   ).join('')+'</tbody></table>'
 }

 function diff({kind,before,after},i) {
  const link=kind==='link'
  const title=link?after.from+' → '+after.to:after.title
  return `<article class="rsDiff"><h3>${(query.page-1)*result.limit+i+1}. ${badge((before?'更新':'新增')+(link?'关联':'记录'),!!before)}　${esc(title)}</h3>
   <table><thead><tr><th>字段</th><th>已公开</th><th>本次草稿</th></tr></thead><tbody>
    ${Object.entries(link?edge:fields).map(([k,v])=>`<tr><td>${v}</td><td>${text(before?.[k])}</td><td class="${(before?.[k]||'')!==after[k]?'rsChange':''}">${after[k]?esc(after[k]):before?.[k]?'<b class="error">清空</b>':text('')}</td></tr>`).join('')}
   </tbody></table></article>`
 }

 async function copy(id,button) {
  try {await navigator.clipboard.writeText(id);button.textContent='已复制'}
  catch {window.prompt('请复制以下编号',id)}
 }

 function detail(r) {
  const body=popup('记录详情')
  body.innerHTML=`<div class="line"><h2>${esc(r.title)}</h2><div class="actions">${act('copy','复制编号')}${act('related','查关联','','primary')}</div></div>
   <table class="rsDetail"><tbody>${Object.entries(fields).map(([k,v])=>`<tr><th>${k==='latin'&&r.id.startsWith('uncultured:')?'分类线索':v}</th><td>${text(r[k])}</td></tr>`).join('')}</tbody></table>`
  body.querySelector('[data-op="copy"]').onclick=e=>copy(r.id,e.currentTarget)
  body.querySelector('[data-op="related"]').onclick=()=>{$('popup').close();perform(()=>show('links',r.id))}
 }

 function download(name,data,type) {
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([data],{type}))
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }

 async function change(op,file) {
  const messages={
   discard:'放弃当前整批草稿？此操作无法撤销，已发布资料保持不变。',
   publish:'将公开本批全部记录和关联，访客可下载所有字段。确认发布吗？',
   rollback:'将全部补充记录及关联恢复到上次发布前的版本，当前版本的更改会被撤回。建议先导出已发布资料。确认回退吗？'
  }
  if(op==='publish'&&(!pending()||reviewed.size!==pages()||!result.total)) return
  if(messages[op]&&!confirm(messages[op])) return
  const revision=state.revision
  const next=file?await api('import',file,{revision}):await api(op,{revision,confirmed:op!=='discard'})
  await reset(next)
  if(active()) alertBar({import:'已生成私有草稿，请逐页核对。',publish:'补充资料已发布。',rollback:'已回退到上次发布前的版本。',discard:'已放弃草稿。'}[op],true)
 }

 refresh.onclick=()=>perform(()=>reset())
 main.onsubmit=e=>{
  e.preventDefault()
  perform(()=>show(query.view,find('[type="search"]').value.trim(),find('select').value))
 }
 main.onchange=e=>{
  const el=e.target
  if(el.type==='checkbox'){
   if(el.checked)reviewed.add(query.page)
   else reviewed.delete(query.page)
   find('.rsFooter small').textContent='已核对 '+reviewed.size+' / '+pages()+' 页'
   find('[data-op="publish"]').disabled=reviewed.size!==pages()
  } else if(el.tagName==='SELECT') find('form').requestSubmit()
  else if(el.type==='file'&&el.files.length){
   const file=el.files[0]
   el.value=''
   perform(()=>{
    if(!/\.(csv|json)$/i.test(file.name)||!file.size||file.size>4*1024*1024) throw Error('请选择非空的 CSV 或 JSON 文件，大小不超过 4 MiB。')
    return change('import',file)
   })
  }
 }
 main.onclick=e=>{
  const b=e.target.closest('[data-op]')
  if(!b||b.disabled||busy)return
  const {op,value}=b.dataset
  if(op==='import'){find('[type="file"]').click();return}
  perform(async()=>{
   switch(op){
    case 'pending': case 'links': case 'records': return show(op,'',value)
    case 'endpoint': return show('records',value)
    case 'related': return show('links',value)
    case 'copy': return copy(value,b)
    case 'detail': return detail(result.items[Number(value)])
    case 'prev': case 'next': return show(query.view,query.q,query.scope,query.page+(op==='next'?1:-1),true)
    case 'discard': case 'publish': case 'rollback': return change(op)
    case 'template': {
     const records=value==='records'
     return download(records?'科研记录模板.csv':'跨库关联模板.csv','\uFEFF'+Object.values(records?fields:edge).join(',')+'\r\n','text/csv;charset=utf-8')
    }
    case 'export': {
     const draft=value==='pending'
     const data=await api('export',{pending:draft})
     if(active())download((draft?'待审核草稿':'已发布补充资料')+'.json',JSON.stringify(data,null,2),'application/json')
    }
   }
  })
 }
 return perform(()=>reset())
}
