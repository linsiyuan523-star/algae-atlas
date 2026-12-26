// Treat the uploaded page as data. Only the separate preview origin runs its scripts.
async function importHtml({file,info,state,labels,api,active,fmt,done}){
  const versionSuffix=/[ _.-]*[vV](\d{1,6}(?:\.\d{1,6}){0,2})$/;
  const stem=file.name.replace(/\.html?$/i,'').trim();
  const rawTitle=info.title||stem;
  const name=rawTitle.replace(versionSuffix,'').trim()||rawTitle;
  const found=stem.match(versionSuffix)||rawTitle.match(versionSuffix);
  const numbers=(found?.[1]||'1').split('.').map(Number);
  const suggested=[numbers[0],numbers[1]||0,numbers[2]||0].join('.');
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(name.normalize().toLowerCase()));
  const fallback='tool-'+Array.from(new Uint8Array(digest,0,5),n=>n.toString(16).padStart(2,'0')).join('');
  const slug=/^[a-z][a-z0-9-]{0,47}$/.test(name.toLowerCase())?name.toLowerCase():fallback;
  const latest=new Map();
  for(const item of state.releases)if(!latest.has(item.slug))latest.set(item.slug,item);
  const view=popup('上传单文件 HTML');
  view.innerHTML=`
  <form id="htmlImport" novalidate>
    <div class="htmlFileInfo"><b>HTML</b><div><strong id="sourceName"></strong>
    <small>${fmt(file.size)}　·　${info.scripts} 段内嵌脚本　·　自动生成发布包</small></div></div>
    <div class="htmlFields">
      <label>导入方式<select name="target"><option value="">新建工具</option></select></label>
      <label>发布栏目<select name="section" required><option value="">请选择栏目</option></select></label>
      <label>工具名称<input required name="zh" maxlength="80"></label>
      <label>版本号<input required name="version" placeholder="1.0.0" inputmode="decimal"></label>
    </div>
    <label>工具简介<textarea rows="2" name="summary" maxlength="240" placeholder="选填，将显示在栏目卡片上"></textarea></label>
    <details><summary>网址标识与英文介绍</summary>
      <label>网址标识<input name="slug" maxlength="48" spellcheck="false"></label>
      <small>以小写英文字母开头，可用小写字母、数字和短横线。更新时沿用原网址。</small>
      <label>英文名称<input name="en" maxlength="80" placeholder="留空沿用中文名称"></label>
      <label>英文简介<input name="enSummary" maxlength="240" placeholder="留空沿用工具简介"></label>
    </details>
    <small id="toolPath"></small>
    <p class="hint">暂存后可在独立窗口预览。发布前请核对来源及公开范围，尤其是文件内置的配方、价格和个人信息。</p>
    <p id="importError" role="alert" class="error"></p>
    <div class="line"><small id="importStage">本次操作不会改变官网</small>
      <button class="primary" type="submit">暂存并查看版本</button></div>
  </form>`;
  const form=$('htmlImport'),fields=form.elements, error=$('importError');
  $('sourceName').textContent=file.name;
  for(const [id,label] of Object.entries(labels))fields.section.add(new Option(label,id));
  for(const [id,item] of latest)fields.target.add(new Option('更新 · '+item.title.zh+'  ('+id+')',id));
  const compare=(a,b)=>a.localeCompare(b,'en',{numeric:true});
  function path(){
    $('toolPath').textContent='发布后网址　/zh/tools/'+fields.slug.value.trim();
  }
  function fill(){
    error.textContent='';
    const last=latest.get(fields.target.value);
    const current=last&&(state.tools.find(x=>x.slug===last.slug)||last);
    fields.zh.value=current?.title.zh||name;
    fields.summary.value=current?.description.zh||info.description||'';
    fields.section.value=current?.section||'';
    fields.slug.value=current?.slug||slug;
    fields.slug.readOnly=!!current;
    fields.en.value=current?.title.en||'';
    fields.enSummary.value=current?.description.en||'';
    let next=suggested;
    if(last&&compare(next,last.version)<=0){
      const parts=last.version.split('.').map(Number);
      parts[2]++;
      next=parts.join('.');
    }
    fields.version.value=next;
    const live=current&&active(current.slug);
    $('importStage').textContent=live?'官网当前版本 v'+live+'，暂存不会替换它':
      (!current&&latest.has(slug)?'发现相同网址，请选择更新已有工具或修改标识。':'本次操作不会改变官网');
    path();
  }
  fields.slug.oninput=path;
  fields.target.onchange=fill;
  fill();
  form.onsubmit=async event=>{
    event.preventDefault();
    const value=k=>fields[k].value.trim();
    const target=value('target'),slug=value('slug'),version=value('version');
    const zh=value('zh'), summary=value('summary')||zh+' · 在线工具';
    const details=form.querySelector('details');
    const button=form.querySelector('button');
    if(button.disabled)return;
    error.textContent='';
    if(!/^[a-z][a-z0-9-]{0,47}$/.test(slug)||slug==='constructor'){
      details.open=true;
      error.textContent='请检查网址标识，使用小写英文字母开头，长度不超过 48 个字符。';
      return;
    }
    if(!target&&latest.has(slug)){
      details.open=true;
      error.textContent='这个网址已有工具，请在导入方式中选择更新对应工具，或更改网址标识。';
      return;
    }
    if(!value('section')||!zh){
      error.textContent='请选择发布栏目并填写工具名称。';
      (!value('section')?fields.section:fields.zh).focus();
      return;
    }
    if(!/^(0|[1-9]\d{0,5})(\.(0|[1-9]\d{0,5})){2}$/.test(version)){
      error.textContent='版本号请填写三段数字，例如 4.0.0。';
      return;
    }
    if(state.releases.some(x=>x.slug===slug&&x.version===version)){
      error.textContent='这个版本已存在，请更换版本号。';
      return;
    }
    const meta={slug,version,section:value('section'),title:{zh,en:value('en')||zh},
      description:{zh:summary,en:value('enSummary')||summary}};
    const dialog=$('popup'),close=$('closePopup');
    button.disabled=close.disabled=true;
    dialog.oncancel=e=>e.preventDefault();
    button.textContent='正在暂存…';
    try{
      const result=await api('html-stage',file,{target,meta});
      dialog.close();
      await done(result);
    }catch(e){
      error.textContent=e.message;
    }finally{
      button.disabled=close.disabled=false;
      dialog.oncancel=null;
      button.textContent='暂存并查看版本';
    }
  };
}
