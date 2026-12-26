async function mountTraffic(container, request) {
  'use strict';
  const scope = document.createElement('div');
  scope.className = 'atlasTraffic';
  container.replaceChildren(scope);
  // The template is constant. All API data is rendered using text nodes.
  scope.innerHTML = `
    <style>
      .atlasTraffic { --at-green:#096a52;--at-gray:#58736b;--at-rule:#dae7e1;color:#153e35;
        line-height:1.55;font-size:14px;font-variant-numeric:tabular-nums;display:grid;gap:16px;min-width:0 }
      .atlasTraffic * { box-sizing:border-box }
      .atlasTraffic :is(h2,p,small,label) { margin:0;text-align:left;letter-spacing:normal }
      .atlasTraffic h2 { font-size:17px;font-weight:500;color:#153e35 }
      .atlasTraffic :is(p,small,label) { font-size:13px;color:var(--at-gray) }
      .atlasTraffic :is(button,input,textarea) { font:inherit;color:inherit;box-shadow:none;background:white;
        padding:7px 11px;border:1px solid #cbddd5;border-radius:7px;margin:0;line-height:1.45;width:auto;min-width:0;height:auto }
      .atlasTraffic button { cursor:pointer }
      .atlasTraffic button:disabled { opacity:.6;cursor:wait }
      .atlasTraffic button:hover:not(:disabled) { background:#ecf7f2 }
      .atlasTraffic button[data-on=true] { background:var(--at-green);border-color:var(--at-green);color:white }
      .atlasTraffic button[data-on=true]:hover { background:#08533f }
      .atlasTraffic [hidden] { display:none!important }
      .atlasTraffic .at-panel { border:1px solid var(--at-rule);border-radius:12px;padding:18px 20px;background:white;min-width:0 }
      .atlasTraffic .at-row { display:flex;align-items:center;gap:9px;flex-wrap:wrap }
      .atlasTraffic .at-between { justify-content:space-between }
      .atlasTraffic .at-filters { display:grid;gap:10px }
      .atlasTraffic input[type=date] { width:146px;padding:6px 8px }
      .atlasTraffic .at-period { gap:5px }
      .atlasTraffic summary { cursor:pointer;color:var(--at-green);font-size:13px;user-select:none }
      .atlasTraffic .at-filtergrid { display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:12px 0 }
      .atlasTraffic textarea { display:block;width:100%;resize:vertical;font-size:14px;margin-top:4px }
      .atlasTraffic .at-notice { color:#965019 }
      .atlasTraffic .at-content { display:grid;gap:16px;min-width:0 }
      .atlasTraffic .at-summary { display:grid;gap:12px;grid-template-columns:repeat(4,minmax(0,1fr)) }
      .atlasTraffic .at-summary button { display:block;padding:14px 17px;text-align:left;border-radius:11px;border-color:var(--at-rule) }
      .atlasTraffic .at-summary strong { display:block;font-size:27px;line-height:1.3;font-weight:650;margin:4px 0 }
      .atlasTraffic .at-summary button[data-on=true] small {color:#daf2e9}
      .atlasTraffic .at-summary small { display:block;font-size:12px }
      .atlasTraffic .at-bars { display:flex;gap:clamp(2px,.25vw,6px);align-items:stretch;height:145px;
        background:repeating-linear-gradient(to top,#e7efeb 0 1px,transparent 1px 25%);margin:16px 0 6px }
      .atlasTraffic .at-bar { flex:1 1 0;min-width:0;border:none;border-radius:0;display:flex;align-items:end;
        justify-content:center;background:none;padding:0;height:100%;cursor:pointer }
      .atlasTraffic .at-bar i { position:relative;display:block;flex:1 1 auto;max-width:56px;background:#47a787;
        border-radius:4px 4px 0 0;min-height:2px }
      .atlasTraffic .at-bar[data-covered=false] i { height:9px!important;background:#dce6e1 }
      .atlasTraffic .at-bar b { position:absolute;top:-21px;left:50%;transform:translateX(-50%);font-size:12px;font-weight:500 }
      .atlasTraffic .at-bar:is(:hover,:focus-visible) i { background:#065943 }
      .atlasTraffic .at-axis { display:flex;justify-content:space-between;font-size:12px;color:var(--at-gray) }
      .atlasTraffic .at-grid { display:grid;grid-template-columns:minmax(0,1.9fr) minmax(240px,1fr);gap:16px;align-items:start }
      .atlasTraffic .at-stack { display:grid;gap:16px;min-width:0 }
      .atlasTraffic .at-scroll { overflow:auto;max-height:405px;margin-top:10px }
      .atlasTraffic table { margin:0;border-collapse:collapse;table-layout:auto;width:100%;font-size:13px;text-align:right;white-space:nowrap }
      .atlasTraffic :is(td,th) { font-size:13px;padding:9px 7px;border-bottom:1px solid #e7efeb;text-align:right;
        width:auto;max-width:none;color:#173e34;line-height:1.45;background:transparent }
      .atlasTraffic :is(td,th):first-child { text-align:left;white-space:normal;overflow-wrap:anywhere;max-width:310px }
      .atlasTraffic th { color:var(--at-gray);background:#f6faf8;position:sticky;top:0;font-weight:550 }
      .atlasTraffic td small { font-size:11px;display:block;color:#6c8079 }
      .atlasTraffic .at-source { margin:14px 0 }
      .atlasTraffic .at-source i { display:block;border-radius:3px;height:5px;margin-top:4px;background:#ebf3f0 }
      .atlasTraffic .at-source span { display:block;height:100%;background:#47a787;border-radius:3px }
      .atlasTraffic .at-side { font-size:13px }
      .atlasTraffic .at-side p,.atlasTraffic .at-panel>p { margin-top:8px }
      .atlasTraffic .at-method p { line-height:1.75 }
      .atlasTraffic .at-find { width:153px;font-size:13px }
      @media(max-width:1180px){.atlasTraffic .at-grid { grid-template-columns:1fr }
        .atlasTraffic .at-grid>.at-stack { grid-template-columns:1fr 1fr } }
    </style>
    <div class="at-panel at-filters">
      <div class="at-row at-between">
        <div class="at-row at-period">
          <button type="button" data-days="1">今天</button>
          <button type="button" data-days="7">近 7 天</button>
          <button type="button" data-days="30">近 30 天</button>
          <button type="button" data-days="90">近 90 天</button>
        </div>
        <div class="at-row">
          <input type="date" aria-label="起始日期" data-a="from" min="2000-01-01">
          <span>至</span>
          <input type="date" aria-label="截止日期" data-a="to" min="2000-01-01">
          <button type="button" data-a="apply" data-on="true">查询</button>
          <button type="button" data-a="csv" disabled>导出汇总 CSV</button>
        </div>
      </div>
      <details>
        <summary>排除团队维护访问及标记待核实时间</summary>
        <div class="at-filtergrid">
          <label>排除的 IPv4 或 IPv6 地址，每行一个
            <textarea autocomplete="off" rows="3" placeholder="填写维护电脑的公网 IP，不填则仅排除服务器回环地址" data-a="exclude"></textarea>
          </label>
          <label>待核实的北京时间，每行一个，精确到分钟
            <textarea autocomplete="off" rows="3" placeholder="YYYY-MM-DD HH:MM" data-a="flag"></textarea>
          </label>
        </div>
        <p>填写后点击“查询”。每项最多 20 条，仅本次筛选使用，不写入报表。共用出口的其他访客也可能被排除。标记时间内的候选访问会单列，不纳入正常访问。</p>
      </details>
      <div data-a="range" aria-live="polite"></div>
    </div>
    <div class="at-content" data-a="content"></div>
  `;
  const field = k => scope.querySelector('[data-a="'+k+'"]');
  const byDays = [...scope.querySelectorAll('[data-days]')];
  const fmt = n => n.toLocaleString('zh-CN');
  const labels = {views:'页面浏览',ips:'独立 IP',searches:'搜索结果点击',downloads:'文件下载请求'};
  const node = (tag, parent, cls='', value='') => {
    const el=document.createElement(tag);
    if(cls) el.className=cls;
    el.textContent=value;
    parent.append(el);
    return el;
  };
  const panel = (parent, title, cls='') => {
    const el=node('div', parent, 'at-panel '+cls);
    if(title) node('h2',el,'',title);
    return el;
  };
  const dayNumber = date => Date.parse(date+'T00:00:00Z')/86400000;
  const lines = k => field(k).value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  const range=field('range'), content=field('content');
  let data, metric='views';

  function exportCSV(){
    if(!data) return;
    const d=data;
    const rows=[
      ['访问统计（北京时间）',d.start,d.end],['有日志的日期',d.daily.filter(b=>b.covered).length,'天'],
      ...d.warnings.map(s=>['覆盖说明',s]),
      ['口径','仅统计日志中的候选浏览器访问，独立 IP 不等于人数。搜索点击不重复计为浏览。'],
      ['下载口径','仅计返回 200 的常见文档及压缩包请求，本地导出、分段和外站下载不计。'],
      ['排除请求','机器人或自动化','维护地址','待核实时间','来源不明'],
      ['数量',d.excluded.bots,d.excluded.maintenance,d.excluded.flagged,d.excluded.uncertain],
      [],['北京日期',...Object.values(labels),'中文版浏览','英文版浏览'],
      ['区间合计',d.views,d.ips,d.searches,d.downloads,d.zh,d.en],
      ...d.daily.map(b=>b.covered?[b.date,b.views,b.ips,b.searches,b.downloads,b.zh,b.en]:[b.date,'无日志']),
      [],['页面','路径（省略语言）','浏览','独立 IP','中文版','英文版'],
      ...d.pages.map(b=>[b.label,b.path,b.views,b.ips,b.zh,b.en]),
      [],['来源','浏览'],...d.sources.map(b=>[b.label,b.count]),
      [],['搜索点击目标','路径（省略语言）','点击'],...d.searchRows.map(b=>[b.label,b.path,b.count]),
      [],['下载文件类型','请求'],...d.downloadRows.map(b=>[b.label,b.count])
    ];
    const quote=v=>'"'+String(v).replace(/^[=\-+@\t\r]/,"'$&").replaceAll('"','""')+'"';
    const blob=new Blob(['\ufeff'+rows.map(r=>r.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
    const a=node('a',scope);
    a.href=URL.createObjectURL(blob);
    a.download='官网访问统计_'+d.start+'_'+d.end+'.csv';
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),5000);
  }
  field('csv').onclick=exportCSV;

  function draw(d){
    content.replaceChildren();
    const summary=node('div',content,'at-summary');
    const covered=d.daily.filter(b=>b.covered).length;
    const tips={views:'含站内切页 '+fmt(d.spa)+' 次',ips:'区间去重，非访客人数',
      searches:'只计站内搜索结果',downloads:'只计服务器文件响应'};
    const trend=panel(content);
    const cards={};
    for(const [key,title] of Object.entries(labels)){
      const card=node('button',summary,'',title);
      card.type='button';
      node('strong',card,'',covered?fmt(d[key]):'—');
      node('small',card,'',tips[key]);
      card.onclick=()=>{metric=key;chart()};
      cards[key]=card;
    }
    function chart(){
      for(const k of Object.keys(cards)){
        cards[k].dataset.on=String(k===metric);
        cards[k].setAttribute('aria-pressed',String(k===metric));
      }
      trend.replaceChildren();
      const bar=node('div',trend,'at-row at-between');
      node('h2',bar,'',labels[metric]+' · 每日趋势');
      const show=node('small',bar);
      const peak=Math.max(...d.daily.map(b=>b[metric]),1);
      const daily=node('div',trend,'at-bars');
      const caption='悬停查看数值 · 点击查看当天';
      show.textContent=caption;
      for(const b of d.daily){
        const name=b.date+'　'+(b.covered?labels[metric]+' '+fmt(b[metric]):'无日志');
        const el=node('button',daily,'at-bar');
        el.type='button';
        el.dataset.covered=String(b.covered);
        el.setAttribute('aria-label',name);
        el.onfocus=el.onmouseenter=()=>{show.textContent=name};
        el.onblur=el.onmouseleave=()=>{show.textContent=caption};
        el.onclick=()=>read(1,b.date);
        const fill=node('i',el);
        fill.style.height=(b[metric]/peak*80)+'%';
        if(d.days<=10 && b.covered)node('b',fill,'',fmt(b[metric]));
      }
      const axis=node('div',trend,'at-axis');
      node('span',axis,'',d.start);
      if(d.days>1)node('span',axis,'',d.end);
      if(covered!==d.days)node('p',trend,'','灰柱代表该日无日志，不能当作零访问。');
    }
    chart();
    const layout=node('div',content,'at-grid');
    const left=node('div',layout,'at-stack'), right=node('div',layout,'at-stack');
    const pages=panel(left);
    const heading=node('div',pages,'at-row at-between');
    node('h2',heading,'','页面排行');
    const filter=node('input',heading,'at-find');
    filter.type='search';
    filter.placeholder='搜索页面名称或路径';
    filter.setAttribute('aria-label',filter.placeholder);
    const table=(where,head,rows,empty)=>{
      if(!rows.length){node('p',where,'',empty);return}
      const table=node('table',node('div',where,'at-scroll'));
      const titles=node('tr',node('thead',table));
      head.forEach(h=>node('th',titles,'',h));
      const body=node('tbody',table);
      for(const [label,path,...nums] of rows){
        const row=node('tr',body), cell=node('td',row,'',label);
        if(path)node('small',cell,'',path);
        nums.forEach(n=>node('td',row,'',fmt(n)));
      }
    };
    const ranked=node('div',pages);
    const rank=()=>{
      const word=filter.value.trim().toLowerCase();
      ranked.replaceChildren();
      const rows=d.pages.filter(b=>(b.label+' '+b.path).toLowerCase().includes(word));
      table(ranked,['页面','浏览','独立 IP','中文','英文'],rows.map(b=>[b.label,b.path,b.views,b.ips,b.zh,b.en]),
        word?'没有匹配的页面。':'当前时段没有可统计的页面浏览。');
    };
    filter.oninput=rank;
    rank();
    node('p',pages,'','中英文版本合并排行，右侧两列为各语言浏览次数。每页独立 IP 分别去重，不可直接相加。');
    const sourcePanel=panel(right,'访问来源','at-side');
    if(!d.sources.length)node('p',sourcePanel,'','暂无来源记录。');
    for(const source of d.sources){
      const item=node('div',sourcePanel,'at-source');
      const row=node('div',item,'at-row at-between');
      node('div',row,'',source.label);
      const fraction=source.count/d.views;
      node('strong',row,'',fmt(source.count)+' · '+(100*fraction).toFixed(1)+'%');
      node('span',node('i',item)).style.width=(100*fraction)+'%';
    }
    node('p',sourcePanel,'','按浏览次数归类。来源缺失也可能由浏览器隐私设置造成。');
    const clicks=panel(left,'站内搜索点击');
    table(clicks,['点击目标','次数'],d.searchRows.map(b=>[b.label,b.path,b.count]),
      '没有可识别的搜索结果点击。功能启用前的搜索无法回溯。');
    node('p',clicks,'','只统计打开结果的动作，不记录搜索词。点击量不再额外计入浏览量。');
    const download=panel(left,'下载请求');
    table(download,['文件类型','请求次数'],d.downloadRows.map(b=>[b.label,'',b.count]),
      '未发现符合口径的文件请求。浏览器本地生成的 CSV 和备份无法由访问日志统计。');
    node('p',download,'','按文件格式统计返回 200 的文档、表格与压缩包请求。不含外站、缓存验证或分段请求，也无法确认是否保存。');
    const dropped=panel(right,'单列请求','at-side');
    table(dropped,['未计入原因','次数'],[
      ['维护地址','',d.excluded.maintenance],['自动化或爬虫','',d.excluded.bots],
      ['待核实的时间','',d.excluded.flagged],['无法辨认的客户端','',d.excluded.uncertain]
    ]);
    node('p',dropped,'','每条只计入一项。仅排除回环地址和本次指定的维护地址，不能自动识别所有自访。');
    const method=node('details',content,'at-panel at-method');
    node('summary',method,'','统计口径及日志覆盖范围');
    node('p',method,'','北京时间的自然日，含起止两日。当天数据随访问增加。可读日志 '+d.files+
         ' 份，未能读取 '+d.unreadable+' 份，未识别 '+fmt(d.invalid)+' 行。'+(d.first?'日志跨度 '+d.first+' 至 '+d.last+'，首尾日可能不完整。':''));
    node('p',method,'','只计主站页面和工具的成功 GET 请求（200 或 304），加上站内实际切页记录（204）。重定向、资源加载、嵌入库文件和失败响应不计。刷新会再次计数。切页功能上线前或记录请求被拦截时，站内切换可能遗漏。');
    node('p',method,'','按日志中客户端标识筛除常见机器人和自动请求，仍可能漏判或误判。独立 IP 按页面浏览请求的来源地址去重，共用网络、代理或更换网络均会影响结果。报表不返回地址、用户代理或查询参数。');
  }

  async function read(days,end){
    const params={days,exclude:lines('exclude'),flag:lines('flag')};
    if(end)params.end=end;
    range.replaceChildren();
    data=null;
    content.replaceChildren();
    field('csv').disabled=true;
    if(!Number.isInteger(days)||days<1||days>90){
      node('p',range,'at-notice','请按先后顺序选择 1 至 90 个自然日。');
      return;
    }
    const controls=[...scope.querySelectorAll('input,textarea,button:not([data-a="csv"])')];
    controls.forEach(x=>x.disabled=true);
    node('p',range,'','正在汇总访问日志…');
    try{
      const d=await request('traffic',params);
      if(!scope.isConnected)return;
      range.replaceChildren();
      field('from').value=d.start;
      field('to').value=d.end;
      field('from').max=field('to').max=d.today;
      byDays.forEach(b=>b.dataset.on=String(d.end===d.today && d.days===Number(b.dataset.days)));
      const covered=d.daily.filter(v=>v.covered).length;
      node('p',range,'',d.start+' 至 '+d.end+' · 北京时间　有日志 '+covered+' / '+d.days+' 天'+
        (d.end===d.today?'　今天尚未结束':'')+(params.flag.length||params.exclude.length?'　已应用手动筛选':''));
      d.warnings.forEach(w=>node('p',range,'at-notice',w));
      draw(d);
      data=d;
      field('csv').disabled=!covered;
    }catch(err){
      content.replaceChildren();
      range.replaceChildren();
      node('p',range,'at-notice',err.message||'访问日志暂时不可用。');
    }finally{controls.forEach(x=>x.disabled=false)}
  }
  byDays.forEach(b=>b.onclick=()=>read(Number(b.dataset.days)));
  field('apply').onclick=()=>read(dayNumber(field('to').value)-dayNumber(field('from').value)+1,field('to').value);
  await read(7);
}
