
'use strict';
const $=id=>document.getElementById(id),fmt=n=>n.toLocaleString('en-US'),esc=t=>String(t??'').replace(/[<>&"']/g,s=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[s])),pill=(t,c='')=>'<span class="pill '+c+'">'+esc(t)+'</span>',uniq=a=>[...new Set(a)],val=id=>$(id).value,eq=(a,b)=>a.localeCompare(b,'zh-CN'),maxn=a=>Math.max(0,...a),href=(url,t)=>/^https?:\/\//.test(url)?'<a target="_blank" rel="noreferrer" href="'+esc(url)+'">'+esc(t)+'</a>':esc(t),rLink=r=>/^([ESD]RR|CRR)\d+$/.test(r)?href(r.startsWith('CRR')?'https://ngdc.cncb.ac.cn/gsa/browse/'+r:'https://www.ebi.ac.uk/ena/browser/view/'+r,r):esc(r);
let db,arr,geo,byid,filtered=[],page=1,table=false,per=24;

function sel(id,list,text){$(id).innerHTML='<option value="">'+text+'</option>'+uniq(list).sort(eq).map(v=>'<option>'+esc(v)+'</option>').join('')}
function badge(x){return (db.issues11[x.id]?pill('分类待核','flag'):'')+(x.first12?pill('首次跨洲','cn'):x.ad12?.length?pill('新增 '+x.ad12.join('、'),'cn'):'')+(x.cn?pill('中国重复','cn'):'')+(x.wd?pill(x.raw.length?'跨洲 · 读对补证':'跨洲重复','cw'):'')+(x.st!=='主选'?pill(x.st,'flag'):'')+(x.added.length?pill('地区补回','flag'):x.up11?.some(g=>x.r[g])&&!x.first11?pill('地区更新'):'')}

const entries=Object.entries,keys=Object.keys,values=Object.values;
const scopes={cn:'同一城市、海区或地理区域至少 2 个不同文库。同日、同点均保留。',world:'至少两个洲各有 1 个检出单元。需要每洲至少 2 个单元时，可在更多条件中选择。',both:'同时满足中国同一地区至少 2 库、全球至少两洲各有检出的条件。'};
const prov=g=>db.rules[g][0],sal=g=>db.rules[g][1],desc=g=>db.rules[g][2],water=r=>db.water[r][0];
const focus=['V4C000202047','V4C000315404','V4C000293991','V4C000000092','V4C000208865','V4C000243585'];
const cnTxt=x=>x.provinces.map(p=>{let a=x.a1.filter(([g])=>prov(g)===p);return p+(a.length>1?' '+a.length+' 区，最多 '+Math.max(...a.map(([g,rs])=>rs.length))+' 库':' '+a[0][1].length+' 库')}).join(' · ');
const wtxt=x=>x.a2.map(([g,r])=>g+' '+r[0]).join(' · '),sh=x=>x.tax[5]||x.tax[2],photo=x=>photoEntries(x);
function displayCN(x){
 return x.provinces.map(p=>{let a=x.a1.filter(([g])=>prov(g)===p),t=p+(a.length>1?' '+a.length+' 区，最多 '+Math.max(...a.map(([g,rs])=>rs.length))+' 库':' '+a[0][1].length+' 库');return val('region')===p?'<span class="act">'+esc(t)+'</span>':esc(t)}).join(' · ')
}
const highlight=(list,v)=>list.map(a=>v===a?'<span class="act">'+esc(a)+'</span>':esc(a)).join(' · ');
const showSite=g=>db.rules[g][3];
function material(rr){return uniq(rr.map(([r])=>geo[r][1])).join('、')}
function areaData([g,rr]){
 return {p:prov(g),site:showSite(g),place:g,mat:material(rr),s:sal(g),n:rr.length,ids:rr.map(([r])=>r).join(' ')}
}
const globe=(g,id)=>{const [s,why,place,m]=db.water[id];return {cont:g,site:place||g,place,mat:m,s,ids:id}};
const asText=v=>[v.site,v.mat,v.s].filter(Boolean).join(' · ');
const asWorld=(g,id)=>{const v=globe(g,id);return (v.site!==g?g+' / ':'')+asText(v)};
function putSamples(x){
 let f={scope:val('scope'),region:val('region'),mat:val('mat'),count:val('count'),ct:val('ct')};
 let records=x.areas.filter(z=>siteOk(z,f)&&siteText(x,z));
 if(!scopeCN(f)){
  if(f.ct&&f.ct!=='亚洲')records=[];
  records=records.concat(x.examples.filter(v=>siteText(x,v)&&(!f.ct||f.ct===v.cont)&&(!f.mat||f.mat===v.s)));
 }
 if(!scopeCN(f)){
  const gg=samples12(x,f);
  if(val('nation12'))records=gg;else if(x.gpick?.length||x.ad12?.length)records=[...gg,...records];else if(!records.length)records=gg
 }
 let seen=new Set();
 records=records.filter(v=>{const i=asText(v);if(seen.has(i))return false;seen.add(i);return true});
 if(queryTerms.length){
  const score=v=>queryTerms.filter(q=>[v.site,v.place,v.p,v.mat,v.s,v.ids,v.cont].join(' ').toLowerCase().includes(q)).length;
  records.sort((a,b)=>score(b)-score(a));
 }
 const lines=records.map(v=>'<span class="sample"><span>'+esc(v.site)+(v.mat?' · '+esc(v.mat):'')+'</span> <span class="salt '+(v.s==='盐度未知'?'su':v.s==='淡水'?'sf':'ss')+'">'+esc(v.s)+'</span></span>');
 return '<span class="sampleList">'+lines.slice(0,3).join('')+(lines.length>3?'<span class="rest">另有 '+(lines.length-3)+' 条来源，查看证据</span>':'')+'</span>';
}
function groupPill(x){
 const g=x.ranks[0];
 return pill(g,'g7 '+({硅藻:'diat',绿藻:'chl',金藻:'gold',甲藻:'dino',红藻:'red'}[g]||'anyg'))
}
const rankPath=x=>x.ranks.slice(1).filter(Boolean).join(' › ');
function taxLine(x){
 const p=rankPath(x),info=x.tax[3]||'';
 const weak=x.tax[1].includes('弱')||x.tax[1].includes('冲突');
 const extra=weak&&x.tax[5]?'复核'+(x.tax[5]==='未达'?'未定':'至'+x.tax[5]):info.includes('近邻')?info.replace('EukBank ',''):x.tax[5].includes('推定')&&!p.includes('推定')?'目级推定':'';
 return '<div class="tax">'+esc(p||x.tax[2]||'分类待核')+(extra?'<span class="taxAdd">'+esc(extra)+'</span>':'')+'</div>';
}
function taxInfo(x){
 const lines=x.ranks.slice(1).map((v,i)=>v?'<span><small>'+['门级','纲','目'][i]+'</small>'+esc(v)+'</span>':'').join('');
 return '<div class="taxInfo">'+groupPill(x)+lines+'</div><p class="muted">'+esc(x.tax[2])+'　·　'+esc(x.tax[3])+'</p>';
}

const facetIds=['scope','state','region','mat','group','ct','tax','count','strength','ref'];
let queryTerms=[];
const scopeCN=f=>f.scope!=='world'||!!(f.region||f.count);
const siteOk=(s,f)=>(!coastMode||s.place===db.zones11[0])&&(!f.region||s.p===f.region)&&(!f.mat||s.s===f.mat);
const siteText=(x,a)=>!x.placeTerms.length||x.placeTerms.every(t=>a.text.includes(t));
function facets(x){
 const a=x.cn,b=x.wd;
 return {
  scope:[...(a?['cn']:[]),...(b?['world']:[]),...(a&&b?['both']:[])],
  state:['',x.st],group:['',x.ranks[0]],tax:['',x.tax[0]],ref:['',x.ev],
  region:['',...x.provinces],ct:['',...keys(x.w)],mat:['',...uniq([...x.waters,...x.gwater,...x.examples.map(z=>z.s)])],
  count:a?['','two','exact','five','ten']:[''],

  strength:['',...(x.rep?['two']:[]),...(b?[x.raw.length?'raw':'asv']:[])]
 }
}
function match(x,f){
 if(f.state&&x.st!==f.state||f.group&&x.ranks[0]!==f.group||f.tax&&x.tax[0]!==f.tax||f.ref&&x.ev!==f.ref)return false;
 if(f.scope==='cn'&&!x.cn||f.scope==='world'&&!x.wd||f.scope==='both'&&!(x.cn&&x.wd))return false;
 if(f.ct&&!x.w[f.ct])return false;
 if(val('nation12')&&(scopeCN(f)?f.ct&&!pass12(x,{ct:f.ct}):!pass12(x,f)))return false;
 if(f.strength==='two'&&!x.rep||f.strength==='asv'&&(!x.wd||x.raw.length)||f.strength==='raw'&&!x.raw.length)return false;
 if(!scopeCN(f)){
  if(!f.mat&&!x.placeTerms.length)return true;
  if(pass12(x,f))return true;
  if(!f.ct||f.ct==='亚洲')for(const v of x.areas)if(siteOk(v,f)&&siteText(x,v))return true;
  for(const v of x.examples)if((!f.ct||v.cont===f.ct)&&(!f.mat||v.s===f.mat)&&siteText(x,v))return true;
  return false;
 }
 let max=0,two=false;
 for(const a of x.areas)if(siteOk(a,f)&&siteText(x,a)){
  if(a.n>max)max=a.n;
  if(a.n===2)two=true;
 }
 if(!max)return false;
 switch(f.count){case 'exact':return two;case 'two':return max===2;case 'five':return max>=5;case 'ten':return max>=10}
 return true;
}
function initOptions(){
 for(const id of facetIds)for(const o of $(id).options){o.value=o.value;o.dataset.name=o.textContent}
}
function filter(){
 const f=Object.fromEntries(facetIds.map(k=>[k,val(k)])),scope=f.scope,p=f.region,ct=f.ct,tx=f.tax,cnt=f.count,str=f.strength,ref=f.ref;
 const useCN=scopeCN(f);
 queryTerms=val('find').trim().toLowerCase().split(/\s+/).filter(Boolean);
 const totals=Object.fromEntries(facetIds.map(k=>[k,Object.create(null)]));
 filtered=[];const counts={all:0,has:0,added:0};
 for(const x of arr){
  if(gMode==='first'&&!x.first12||gMode==='more'&&!x.ad12?.length)continue;
  if(coastMode&&!x.z11[coastMode])continue;
  if($('only10').checked&&(!x.first11||!x.cn))continue;
  x.placeTerms=queryTerms.length?queryTerms.filter(t=>!x.txt.includes(t)&&!x.gf.includes(t)):[];
  if(!check12(x,x.placeTerms,val('nation12')))continue;
  if(x.placeTerms.length&&!x.gpick?.length&&!x.areas.some(a=>siteText(x,a))&&!x.examples.some(a=>siteText(x,a)))continue;
  const ok=match(x,f);
  if(ok){counts.all++;if(photo(x))counts.has++;if(suppIndex[x.id])counts.added++}
  if(!photoMatches(x))continue;
  if(ok){x.max=maxn(x.areas.filter(a=>siteOk(a,f)&&siteText(x,a)).map(a=>a.n));filtered.push(x)}
  for(const k of facetIds){
   if(k==='scope')continue;
   const now=f[k],counts=totals[k];
   for(const opt of x.pos[k]){
    f[k]=opt;
    if(now===opt?ok:match(x,f))counts[opt]=(counts[opt]||0)+1
   }
   f[k]=now
  }
 }
 for(const k of facetIds){
  for(const o of $(k).options){
   const n=k==='scope'?db.metrics[{cn:1,world:2,both:3}[o.value]]:totals[k][o.value]||0;
   const txt=(en&&english[o.dataset.name]||o.dataset.name)+' ('+fmt(n)+')';
   if(o.textContent!==txt)o.textContent=txt;
   o.classList.toggle('none',!n);
   o.title=txt
  }
  $(k).title=$(k).selectedOptions[0].textContent;
 }
 updateBar(counts);$('liveN').textContent=fmt(filtered.length)+ui(' 型',' types');

 const sort=val('sort'),rank=x=>focus.includes(x.id)?focus.indexOf(x.id):999,byKey=(a,b)=>a.id.localeCompare(b.id);
 filtered.sort((a,b)=>{
  if(sort==='id')return byKey(a,b);
  if(sort==='low')return (a.max||1e5)-(b.max||1e5)||byKey(a,b);
  if(sort==='high')return b.max-a.max||byKey(a,b);
  if(sort==='continents')return b.nc-a.nc||b.total-a.total||byKey(a,b);
  if(scope==='world')return b.nc-a.nc||b.total-a.total||byKey(a,b);
  return rank(a)-rank(b)||b.max-a.max||b.nc-a.nc||byKey(a,b)
 });

 page=1;
 const both=filtered.filter(x=>x.wd&&x.cn).length,cn=filtered.filter(x=>x.cn).length;
 $('result').textContent=fmt(filtered.length)+ui(' 型',' types');
 $('subtitle').textContent=scope==='both'?'同时满足两项':scope==='cn'?'其中 '+fmt(both)+' 型也跨洲检出':'其中 '+fmt(both)+' 型也在中国重复检出';
 const note=useCN?'先判定地区重复，再按省归纳。':'盐度按全球扩增子记录、往版示例和中国达标区筛选。';
 $('hint').innerHTML='<strong>'+esc($('scope').selectedOptions[0].dataset.name)+'</strong>　'+scopes[scope]+' '+note+(p?'　已限定 '+esc(p)+({'台湾省':'（台湾海峡）','海南省':'（南海北部冷泉区）'}[p]||'')+'。':'')+((ct||tx||cnt||str||ref||!$('inc10').checked||$('only10').checked||val('hash11')!=='ABC')&&$('extra').hidden?' <strong>更多条件已生效</strong>':'');
 if(en){
  $('subtitle').textContent=scope==='both'?'Both criteria met':fmt(both)+(scope==='cn'?' also occur on multiple continents':' also recur in China')
  const guide={cn:'At least two libraries within one area in China.',world:'At least one detection on each of two or more continents.',both:'At least two libraries in one area in China and detections on multiple continents.'}
  $('hint').textContent=guide[scope]+(p?' · '+p:'')+' Records, field notes and exports retain their original terminology.'
 }
 show11();active12();
 if(coastMode)$('hint').innerHTML+=' <strong>已限定湛江侧海域 · '+esc(document.querySelector('[data-z="'+coastMode+'"]').firstChild.textContent)+'</strong>。';
 if(p==='广东省'||/湛江|阳江|大亚湾|大鹏湾|东海岛|徐闻|雷州/.test(val('find')))$('hint').innerHTML+=' 另见“更多条件”中的“地方资料”，可查不同标记和作者表。';
 $('proof').disabled=$('export').disabled=!filtered.length;render()
}

function rows(head,data,cls=''){return '<div class="scroll"><table class="'+cls+'"><thead><tr>'+head.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+data.join('')+'</tbody></table></div>'}
const tr=(cells,id)=>'<tr'+(id?' data-id="'+esc(id)+'"':'')+'>'+cells.map(c=>'<td>'+c+'</td>').join('')+'</tr>';

// Serve the original compressed tables independently. Values and local
// survey panels are fetched only when a visitor opens the relevant detail.
const en=new URLSearchParams(location.search).get('lang')==='en'
const ui=(zh,eng)=>en?eng:zh
const offlinePhotos=new Map(), localUrls=new Map()
const photoId=k=>db.pics[k]?.photoKey||k
const privateRef=k=>db.pics[k].has&&!webPhotos.has(photoId(k))
const element9=k=>webPhotos.has(photoId(k))||offlinePhotos.has(photoId(k))
function src9(k){
 const id=photoId(k)
 if(webPhotos.has(id))return 'images/'+id+'.webp'
 if(!offlinePhotos.has(id))return ''
 if(!localUrls.has(id)){
  const [type,code]=offlinePhotos.get(id)
  localUrls.set(id,URL.createObjectURL(new Blob([bytes11(code)],{type})))
 }
 return localUrls.get(id)
}
function personal(k){
 if(!privateRef(k))return ''
 const v=db.pics[k]
 return '<p class="rights-note">'+ui('仅供个人研究','For personal research only')+' · '+href(v.source,ui('查看原图出处 ↗','View source ↗'))+'</p>'
}
async function personalImages(e){
 const file=e.target.files[0]
 if(!file)return
 const out=$('localStatus')
 try{
  out.textContent=ui('正在本机核对文件…','Checking the file on this device…')
  if(file.size!==103136921)throw Error()
  const data=await file.arrayBuffer()
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),v=>v.toString(16).padStart(2,'0')).join('')
  if(digest!=='96b8a328a8deb6ec4f04f028e13c8cde762c6384059210659c1ccf54f9563dd3')throw Error()
  // Only read encoded image bytes. Never execute HTML from the selected file.
  const source=new TextDecoder('windows-1252').decode(data)
  for(const [,id,type,code] of source.matchAll(/id="ph(\w+)">data:(image\/(?:jpeg|webp|png|gif));b85,([^<]+)<\/script>/g)){
   if(!webPhotos.has(id))offlinePhotos.set(id,[type,code])
  }
  filter()
  out.textContent=ui('已在本机载入 '+offlinePhotos.size+' 张参考图，仅供个人研究。','Loaded '+offlinePhotos.size+' images on this device for personal research only.')
  $('clearLocal').hidden=false
 }catch{
  out.textContent=ui('请选择原始 V4_Compact_12_全球扩充版.html 文件。','Please select the original V4 Compact 12 HTML file.')
 }finally{e.target.value=''}
}
function clearLocal(){
 for(const url of localUrls.values())URL.revokeObjectURL(url)
 localUrls.clear();offlinePhotos.clear();$('localStatus').textContent='';$('clearLocal').hidden=true;filter()
}
let loaded=0
async function tableBytes(key,initial=false){
 const r=await fetch(key+'.bin')
 if(!r.ok)throw new Error(key+' '+r.status)
 let stream=r.body
 if(initial)stream=stream.pipeThrough(new TransformStream({
  transform(bytes,controller){
   loaded+=bytes.byteLength
   $('progress').value=loaded
   $('percent').textContent=Math.min(100,Math.floor(loaded/6100563*100))+'%'
   controller.enqueue(bytes)
  }
 }))
 return new Response(stream.pipeThrough(new DecompressionStream('gzip')))
}
async function unpack11(key){return (await tableBytes(key)).text()}
let valuesReady
async function mountWorld(x){
 const pane=$('global12')
 if(x.n12&&!GV){
  pane.innerHTML='<p role="status">'+ui('正在读取逐样品明细…','Loading sample details…')+'</p>'
  try{
   valuesReady??=tableBytes('gl4').then(r=>r.arrayBuffer())
   const raw=await valuesReady
   GV=new Uint8Array(raw);GD=new DataView(raw)
  }catch{
   valuesReady=null
   if(pane.isConnected){
    pane.innerHTML='<button type="button">'+ui('读取明细失败，点击重试','Retry sample details')+'</button>'
    pane.querySelector('button').onclick=()=>mountWorld(x)
   }
   return
  }
  if(!pane.isConnected)return
 }
 renderSamples(x)
}

const alphabet11='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!#$%&()*+-;.=>?@^_\x60{|}~',map11=new Int16Array(128).fill(-1);
for(let i=0;i<85;i++)map11[alphabet11.charCodeAt(i)]=i;
function bytes11(s){
 const a=new Uint8Array(Math.floor(s.length*4/5));let p=0;
 for(let i=0;i<s.length;i+=5){
  let v=0;for(let t=i;t<i+5;t++)v=85*v+(t>=s.length?84:map11[s.charCodeAt(t)]);
  a[p++]=v>>>24;a[p++]=v>>>16;a[p++]=v>>>8;a[p++]=v;
 }
 return a
}
let coastMode='',last11='',active11='';
const names11={A:'公开 ASV 全长',B:'端点归一',C:'PR² 区间'};
function scope11(x){
 const part=val('hash11'), rr={};
 for(const [g,ll] of entries(x.reg10)){
  if(g==='南海水体'&&!$('inc10').checked)continue;
  if(!db.zones11.includes(g)){rr[g]=ll;continue}
  const list=ll.map(([r,l])=>[r,l.filter(([h])=>part.includes(db.claims11[h][0]))]).filter(([r,v])=>v.length);
  if(list.length>=2)rr[g]=list;
 }
 x.r=rr;
 const z=rr[db.zones11[0]]||[],water=z.filter(([r])=>geo[r][1].includes('海水')), stations=uniq(z.map(([r])=>geo[r][8].slice(0,3)));
 const ss=stations.filter(st=>uniq(water.filter(([r])=>geo[r][8].slice(0,3)===st).map(([r])=>geo[r][2])).length>=2);
 x.z11={ss,again:ss.length>0,all:!!z.length,multi:stations.length>=2,water:water.length>=2,season:uniq(water.map(([r])=>geo[r][2])).length>=2,sed:z.length&&!water.length,n:z.length,ns:stations.length,nw:water.length};
}
function show11(){
 for(const el of document.querySelectorAll('[data-z]')){
  el.setAttribute('aria-pressed',String(coastMode===el.dataset.z));
  el.querySelector('b').textContent=fmt(arr.filter(x=>x.st==='主选'&&x.z11[el.dataset.z]).length);
 }
 $('release11').hidden=!coastMode;
}
function pick11(m){
 coastMode=m;$('region').value=m?'广东省':'';filter()
}
function init11(){
 for(const el of document.querySelectorAll('[data-z]'))el.onclick=()=>{
  const m=el.dataset.z;if(coastMode===m){pick11('');return}
  const h=val('hash11'),inc=$('inc10').checked;
  if(coastMode){coastMode=m;filter();return}reset('cn',true);$('hash11').value=h;$('inc10').checked=inc;recalc10();pick11(m)
 };
 $('release11').onclick=()=>pick11('');
 $('region').onchange=()=>{coastMode='';filter()};
 $('hash11').onchange=()=>{recalc10();filter()};
 $('read11').onclick=()=>modal('广东沿海 · 站位与判定依据',method11());
 for(const el of document.querySelectorAll('[data-open]'))el.onclick=()=>open11(el.dataset.open);
 $('back11').onclick=hide11;
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('portal11').hidden)hide11()})
}
function method11(){
 return '<h3>湛江沿海 · 英罗湾东侧至安铺湾</h3><p>北部湾项目 PRJNA1203028 在 2023 年 8 月与 2024 年 1 月分别调查 12 站，两季共 14 个不同站。每站次采表层海水、底层海水和表层沉积物，72 份样品各有 3 项测定。只用常规 DNA 的 72 个文库判断重复，另 144 条 PMA-DNA 与 RNA 只登记。数值为作者标准化丰度，不能按原始读数解释。</p><p>'+href('https://doi.org/10.1038/s42003-025-08789-z','Yu 等（2025）与补充数据 4、5')+'　'+href(db.map11,'补充图 9 · 原图')+'</p>'+rows(['图上分区','站号','常规 DNA 文库'],[tr(['广东 · 湛江侧','S14、S15、S16、S18、S19、S20、S24、S25','45']),tr(['粤桂交界','S06、S08、S10、S12','15']),tr(['广西 · 北海侧','S02、S04','12'])],'summaryTab')+
 '<p>站位按原图估读，原档统一写作湛江。分组用于检索，未把估读坐标写进实测栏。以上三组在雷州半岛西侧，分别判定同区至少 2 库。两季海水同时检出指夏、冬各有至少一个海水阳性文库，允许来自不同站。另有同站筛选，要求两季海水在相同站号均有记录，不限定水层。仅沉积物指在该项目广东组内未见海水阳性。</p><h3>用公开序列核对作者的 ASV 编号</h3><p>作者给出了 32 位编号与丰度表。第 11 版用公开序列的 MD5 摘要核对编号，同时要求未经补端的公开序列已经连续完整覆盖既有候选窗口。未获得作者的代表序列文件，属于间接联接。保留原有培养筛查分级，未重新分析原始读段。</p>'+
 rows(['北部湾证据口径','中国主选','湛江侧主选'],[tr(['全长、端点归一和 PR² 区间','1,929','241']),tr(['不计端点归一','1,768','12']),tr(['仅原长公开 ASV','1,765','10']),tr(['第 10 版原口径','1,759','0'])],'summaryTab')+
 '<p>以上数字均计入原南海项目。A 类由公开 ASV 直接复现作者编号。B 类按 A 类观察到的端点，在公开序列外侧补齐 0–4 和 1–6 个碱基，再核对完整摘要。C 类用 PR² 核 18S 区间复现。三类共对应 3,103 个编号，其中 536 个命中 530 个既有候选窗口，按区重复的有 366 型，含主选 267 型，其中 170 型首次满足中国重复。</p><h3>湛江湾及两湾</h3><p>雷州半岛东侧的湛江湾另有 '+href('https://www.mdpi.com/2076-2607/10/5/913','ZJ1–ZJ6 六个 V4 文库')+'，档案与采样站可查，尚无可并入图鉴的逐型结果。'+href('https://doi.org/10.5281/zenodo.20534866','大亚湾和大鹏湾的 OTU 表')+' 分湾计数。地方调查、V9、28S 和缺少序列的作者表供查阅，均不增加候选数。</p>'
}
function claim11(x){
 const l=uniq(x.a1.filter(([g])=>db.zones11.includes(g)).flatMap(([g,rr])=>rr.flatMap(([r,aa])=>aa.map(z=>z[0]))));if(!l.length)return '';
 const z=x.z11;
 return '<div class="sea11">'+(z.n?'<b>湛江侧 · '+z.ns+' 个站</b>　海水 '+z.nw+' 库，沉积物 '+(z.n-z.nw)+' 库'+(z.season?'　·　夏冬海水均检出':'')+(z.again?'　·　同站复现 '+esc(z.ss.join('、')):''):'北部湾 · 其他分组')+
 '<details><summary>核对作者编号与公开序列 · '+uniq(l.map(h=>names11[db.claims11[h][0]])).join('、')+'</summary><p>完整窗口与公开序列一致。按 MD5 关联作者编号，非作者原始序列文件。'+href('https://doi.org/10.1038/s42003-025-08789-z','作者表与论文')+href(db.map11,'站位原图')+'</p>'+
 l.map(h=>{let [t,d,s,ends,tax]=db.claims11[h];return '<div class="refrow11">'+esc(h)+'　'+esc(d)+' · '+esc(s)+'<br>'+names11[t]+(t==='B'?'，左右外端 '+esc(ends):t==='C'?'，起点 '+esc(ends):'')+'<br>'+esc(tax)+'</div>'}).join('')+'</details></div>'
}

function hide11(){
 $('portal11').hidden=true;document.body.style.overflow='';if(last11)window.scrollTo(0,last11)
}
function jump11(k){
 if(byid.has(k)){hide11();detail(byid.get(k))}
}
async function open11(key){
 const local=['l','south','east','inner'].includes(key),dest=local?'loc11':'vw11',frame=$(dest);
 active11=dest;$('portalStatus').hidden=true;
 if($('portal11').hidden)last11=window.scrollY;
 document.body.style.overflow='hidden';$('portal11').hidden=false;
 $('loc11').hidden=!local;$('vw11').hidden=local;
 $('btnv11').classList.toggle('active',!local);$('btnl11').classList.toggle('active',local);
 frame.pick=local?({south:'徐闻',east:'东海岛',inner:'湛江湾'}[key]||''):key;
 if(!frame.dataset.init){
  const status=$('portalStatus')
  status.hidden=false;status.textContent=ui('正在读取地区资料…','Loading regional data…')
  try{
   frame.srcdoc=await unpack11(dest+'src')
   frame.dataset.init='1'
   status.hidden=true
  }catch{
   status.textContent=ui('资料加载失败，请返回后重试。','Please go back and retry.')
   return
  }
  frame.onload=()=>{if(local&&frame.contentWindow.focusLocal)frame.contentWindow.focusLocal(frame.pick)};

 }else if(local)frame.contentWindow.focusLocal?.(frame.pick);
 else frame.contentWindow.focus11?.(key)
}
function same11(label){
 const words=new Set(label.split(/[^A-Za-z-]+/));
 for(let [k,v] of entries(db.pics)){
  if(!v.has||!element9(k))continue;
  const a=v.taxon.match(/^([A-Z][a-z-]{3,})\s/);if(!a||!words.has(a[1])||/(aceae|ida|ales|phyta|phyceae)$/.test(a[1]))continue;
  return '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:8px 0"><img style="object-fit:contain;max-height:185px;max-width:min(280px,100%)" alt="'+esc(v.taxon)+'" src="'+src9(k)+'"><div style="flex:1;min-width:200px"><b>同属参考图 · '+rp(v)+'</b><p>'+esc(v.f8?.size||v.f8?.estimate||'')+'</p><p>'+esc(v.f8?.form||'')+'</p><small style="color:#42625d;letter-spacing:0">同属示例仅供形态参考。'+href(v.source,'图源')+' '+esc(v.credit||'')+' '+esc(v.license||'')+'</small></div></div>'
 }
 return ''
}

function has11(k){return byid.has(k)}

function short9(t){
 if(t==='原表对照'||t==='同属参考')return t;
 if(t.includes('同纲'))return '同纲对照';
 if(t.includes('同目'))return '同目对照';
 if(t.includes('同科'))return '同科对照';
 if(t==='旧图录分类对照'||t==='旧表近邻对照')return '旧表对照';
 if(t.includes('线索'))return '属名线索';
 if(t.includes('同属')||t==='参考属示例')return '同属示例';
 if(t.includes('同名'))return '同名种图';
 if(t.includes('编号'))return '同号材料';
 return '参考材料'
}
const broad9=t=>['原表对照','旧表对照','同科对照','同目对照','同纲对照'].includes(short9(t));
// Supplementary figures are an independent display layer. Keep original x.ps, reference fields and exports intact.
const displayMemo=new Map()
function addRef(x){
 const v=suppIndex[x.id]
 if(!v)return null
 if(displayMemo.has(x.id))return displayMemo.get(x.id)
 const [k,m,z]=v
 let t,why
 if(m==='属'){
  t='同属参考';why='按候选记录中的 '+z+' 属名匹配。图中材料的物种和株系不代表本序列型。'
 }else if(m==='线索'){
  t='属名线索';why='现有注释中出现 '+z+'，但归属仍待核实。仅展示这一属的形态。'
 }else if(m==='旧'){
  t='原表对照';why='原表参考材料为 '+db.pics[x.ps[0][0]].taxon+'。这里另选该参考属（'+z+'）的可展示图片，候选本身的属名仍待核实。'
 }else{
  const rank=m.slice(-1)
  t='同'+rank+'对照';why='按本库的分类路径，两者均列入 '+z+'。只作'+rank+'级形态对照，不能由此推定候选的属种、外观或大小。'
 }
 const result=[k,t,why]
 displayMemo.set(x.id,result)
 return result
}
function displayRefs(x){
 const a=addRef(x)
 if(!a)return x.ps
 return offlinePhotos.size&&x.ps.some(([k])=>element9(k))?[...x.ps,a]:[a,...x.ps]
}
function photoEntries(x){
 return displayRefs(x).find(([k])=>db.pics[k]?.has&&element9(k))
}

let visualMode='all'
function photoMatches(x){
 const r=suppIndex[x.id]
 if(visualMode==='all')return true
 if(visualMode==='has')return !!photo(x)
 if(visualMode==='added')return !!r
 return false
}
function updateBar(counts){
 const keys=['all','has','added']
 for(const k of keys){
  const b=$('visual-'+k)
  b.setAttribute('aria-pressed',String(k===visualMode))
  b.querySelector('b').textContent=fmt(counts[k])
 }
}
function startPhotos(){
 $('visualButtons').onclick=e=>{
  const b=e.target.closest('button[data-mode]')
  if(!b||b.getAttribute('aria-pressed')==='true')return
  visualMode=b.dataset.mode;filter()
 }
 if(en){
  $('atlasLaunch').querySelector('span').textContent='New images'
  $('hdRetry').textContent='Retry'
  $('zprev').textContent='← Previous'
  $('znext').textContent='Next →'
  $('atlasTitle').textContent='New reference images'
  $('atlasQuery').placeholder='Search by taxon'
  const modes={all:'All',lm:'Light microscopy',em:'Electron microscopy',ill:'Illustrations'}
  for(const e of document.querySelectorAll('[data-kind24]'))e.textContent=modes[e.dataset.kind24]
  document.querySelector('.atlasMessage').lastChild.textContent=' Full gallery, independent of candidate filters. Open a picture for credit and licence. Use the arrow keys to browse.'
  $('zguide').textContent='For morphological comparison only. Click to toggle between fitted and actual size.'
  $('visual-all').firstChild.textContent='All '
  $('visual-has').firstChild.textContent='With images '
  $('visual-added').firstChild.textContent='Newly illustrated '
  $('visualNote').textContent='Images show reference material only. Select a thumbnail to enlarge and compare.'
 }
}

function picLabel(im){
 const [k,t]=im
 if(privateRef(k))return ui('仅供个人研究','Personal use')
 if(t==='原表对照'||t==='同属参考')return t
 if(t==='参考种同名图')return '参考种同名'
 if(t==='同属形态示例')return '同属参考'
 return short9(t)
}
function picHtml(k,cls=''){
 const v=db.pics[k],img='<img loading="lazy" decoding="async" src="'+src9(k)+'" alt="'+esc(v.taxon)+'">'
 if(!v.panel)return '<span class="frameRef '+cls+'">'+img+'</span>'
 const [w,h,x,y,r,b]=v.panel
 const st='width:'+100*w/r+'%;height:'+100*h/b+'%;left:'+-100*x/r+'%;top:'+-100*y/b+'%;'
 return '<span class="frameRef '+cls+'"><span class="areaRef" style="aspect-ratio:'+r+'/'+b+';width:min(100cqw,'+(100*r/b)+'cqh)"><img loading="lazy" decoding="async" style="'+st+'" src="'+src9(k)+'" alt="'+esc(v.taxon)+'"></span></span>'
}
function thumb9(im){
 if(!im)return ''
 const [k,t]=im,v=db.pics[k]
 const count=(extraViews[k]?.length||0)+1
 const title=ui('放大参考图','Enlarge')+' · '+v.taxon+(count>1?' · '+count+' 张可对照':'')
 return '<button type="button" data-photo8="'+esc(k)+'" class="mini9 '+(broad9(t)||t==='属名线索'?'amber9':'')+'" title="'+esc(title)+'" aria-label="'+esc(title)+'">'+picHtml(k)+(count>1?'<span class="nRef" aria-hidden="true">+'+(count-1)+'</span>':'')+'<span class="legendRef">'+esc(picLabel(im))+'</span></button>'
}
function captionFor(im){
 if(!im)return ''
 const v=db.pics[im[0]]
 const suffix=v.panelNote||v.panel?.[6]||(/示意|历史|线描/.test(v.kind||'')?v.kind:'')
 return '<div class="belowRef"><span>'+ui('图示','Fig.')+'</span> <i>'+esc(v.taxon)+'</i>'+(suffix?' <small>· '+esc(suffix)+'</small>':'')+'</div>'
}
function authorLine(k){
 const v=db.pics[k]
 const origin=href(v.source,v.credit||'查看图源')
 const license=href(v.license_url,v.license||'许可见原页')
 return '<div class="attrRef">'+origin+' &nbsp; '+license+(v.kind?' · 缩略图按比例缩放':'')+'</div>'
}
function strip8(k){
 const more=extraViews[k]||[]
 if(!more.length)return ''
 return '<div class="strip8"><strong>与图示材料同属的其他参考图</strong><div>'+more.map(z=>{
  const v=db.pics[z]
  return '<button type="button" data-photo8="'+esc(z)+'" data-base8="'+esc(k)+'">'+picHtml(z)+'<i>'+esc(v.taxon)+'</i><small>'+esc(v.kind||'参考材料')+'</small></button>'
 }).join('')+'</div></div>'
}
function setupPicture(){
 const box=$('zoom8'),original=makeOriginalViewer()
 let series=[],idx=0,origin='',label='',gallery=false
 initAtlas((items,n)=>{gallery=true;series=items;origin=ui('新增参考图集','New reference images');label='';showAt(n)})
 function showAt(n){
  idx=(n+series.length)%series.length
  const k=series[idx],v=db.pics[k],r=v.f8
  $('zname8').textContent=[v.taxon,v.strain].filter(Boolean).join('  ')
  $('zp8').classList.remove('full9');$('zp8').src=src9(k);$('zp8').alt=v.taxon
  const cue=gallery?'':idx===0?label:ui('与首图同属的参考材料','Same genus as the first image')
  $('zmeta').textContent=[origin,cue,privateRef(k)?ui('仅供个人研究','Personal use'):'',v.kind,v.panel?.[6],v.panelNote].filter(Boolean).join('　·　')
  $('zcap8').textContent=[r.size?r.scope+'　'+r.size:'',r.estimate?'图中估读　'+r.estimate:'',!v.kind?r.form:'',r.extra,r.note].filter(Boolean).join(' ')
  $('zsrc8').innerHTML=authorLine(k)
  $('zs8').textContent=(idx+1)+' / '+series.length
  $('ztools').hidden=series.length<2
  if(!box.open)box.showModal()
  const id=photoId(k)
  const src=webPhotos.has(id)?'originals/'+id+'.'+originalExt[id]:''
  original.display($('zp8'),src,$('hdStatus'),$('hdRetry'),en)
  box.scrollTop=0;box.scrollLeft=0
 }
 function openPicture(e){
  const b=e.target.closest('[data-photo8],[data-scroll8]');if(!b)return
  if(b.dataset.scroll8){
   const to=$(b.dataset.scroll8)
   if(to.id==='inner'){$('modal').scrollTop=0;$('close').focus({preventScroll:true});return}
   to.scrollIntoView({block:'start'});to.focus({preventScroll:true});return
  }
  e.stopPropagation()
  const k=b.dataset.photo8,base=b.dataset.base8||k
  const id=b.closest('article')?.dataset.id||$('title').textContent.split(/\s+/)[0],x=byid.get(id)
  gallery=false;origin=id
  const raw=x&&displayRefs(x).find(z=>z[0]===base)
  label=raw?raw[1]:'形态参考'
  series=[base,...(extraViews[base]||[])]
  showAt(Math.max(0,series.indexOf(k)))
 }
 $('inner').addEventListener('click',openPicture)
 $('grid').addEventListener('click',openPicture)
 $('zprev').onclick=()=>showAt(idx-1);$('znext').onclick=()=>showAt(idx+1)
 box.addEventListener('keydown',e=>{
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();showAt(idx+(e.key==='ArrowRight'?1:-1))}
 })
 $('zp8').onclick=()=>{const full=$('zp8').classList.toggle('full9');box.scrollLeft=full?(box.scrollWidth-box.clientWidth)/2:0;box.scrollTop=0}
 $('zp8').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('zp8').click()}}
 $('zclose8').onclick=()=>box.close()
 box.addEventListener('click',e=>{if(e.target===box)box.close()})
 box.addEventListener('close',()=>{if(!box.open){original.release();$('zp8').removeAttribute('src')}})
}

let atlasKeys=[],atlasKind='all'
function populateAtlas(){
 const q=$('atlasQuery').value.trim().toLowerCase()
 const kindOf=v=>/电镜/.test(v.kind)?'em':/历史|示意/.test(v.kind)?'ill':'lm'
 const rows=entries(suppImages).filter(([k,v])=> (atlasKind==='all'||atlasKind===kindOf(v)) && [v.taxon,v.note||v.f8.note].join(' ').toLowerCase().includes(q))
 const initial=['Warnowia','Gymnodinium','Hemiaulus','Prasinoderma','Chlamydomonas','Phaeocystis','Triparma','Scotinosphaera','Paraphysomonas','Prorocentrum']
 const order=v=>{const i=initial.indexOf(v.taxon.split(' ')[0]);return i<0?100:i}
 rows.sort((a,b)=>order(a[1])-order(b[1])||a[1].taxon.localeCompare(b[1].taxon,'en'))
 atlasKeys=rows.map(pair=>pair[0])
 $('atlasCounter').textContent=rows.length+ui(' 张 · ',' images · ')+new Set(rows.map(([,v])=>v.taxon.split(' ')[0])).size+ui(' 属',' genera')
 $('atlasGrid').innerHTML=rows.map(([k,v])=>'<button type="button" data-atlas24="'+k+'">'+picHtml(k)+'<span><i>'+esc(v.taxon)+'</i><small>'+esc(v.kind)+(v.panel?' · '+esc(v.panel[6]):v.panelNote?' · '+esc(v.panelNote):'')+'</small></span></button>').join('')
 $('atlasNone').hidden=!!rows.length
 for(const e of document.querySelectorAll('[data-kind24]'))e.setAttribute('aria-pressed',String(e.dataset.kind24===atlasKind))
 $('atlas24').scrollTop=0
}
function initAtlas(open){
 const dialog=$('atlas24')
 const reset=()=>{atlasKind='all';$('atlasQuery').value='';populateAtlas()}
 $('atlasLaunch').onclick=()=>{reset();dialog.showModal();dialog.scrollTop=0}
 $('atlasClose').onclick=()=>dialog.close()
 $('atlasQuery').oninput=populateAtlas
 $('atlasReset').onclick=reset
 for(const e of document.querySelectorAll('[data-kind24]'))e.onclick=()=>{atlasKind=e.dataset.kind24;populateAtlas()}
 $('atlasGrid').onclick=e=>{
  const b=e.target.closest('[data-atlas24]')
  if(b)open(atlasKeys,atlasKeys.indexOf(b.dataset.atlas24))
 }
}

function render(){
 let pages=Math.max(1,Math.ceil(filtered.length/per));page=Math.max(1,Math.min(pages,page));
 const show=filtered.slice((page-1)*per,page*per),nav='<button data-p="prev" '+(page===1?'disabled':'')+'>上一页</button><input aria-label="当前页，输入后按回车" inputmode="numeric" value="'+page+'"><span class="muted"> / '+pages+'</span><button data-p="next" '+(page===pages?'disabled':'')+'>下一页</button>';
 for(const el of [$('top'),$('bottom')])el.innerHTML=filtered.length?nav:'';
 $('grid').hidden=table;$('rows').hidden=!table;$('zero').hidden=!!filtered.length;$('view').textContent=table?'卡片视图':'表格视图';
 $('rows').innerHTML=!table||!show.length?'':rows(['型编号 / 范围','分类线索','中国达标省份或海区','样品来源与盐度','各洲检出单元','培养核查','明细'],show.map(x=>tr(['<b class="tname">'+esc(x.id)+'</b><div class="pills">'+badge(x)+'</div>','<div class="head7">'+groupPill(x)+'<b>'+esc(x.tax[1])+'</b></div>'+taxLine(x),(displayCN(x)||'未达条件'),putSamples(x),esc(wtxt(x)||'—'),esc(x.why),'<button>查看</button>'+(displayRefs(x).length?'<br><button class="quick8" data-q8="1">参考特征</button>':'')],x.id)),'tabular');
 $('grid').innerHTML=table?'':show.map(x=>{
  const im=photo(x),img=thumb9(im);
  const label=!im&&x.ps.some(([k])=>privateRef(k))?'<span class="local-ref">'+ui('配图仅供个人研究 · 查看出处','Personal research · View source')+'</span>':'';
  return '<article role="button" tabindex="0" data-id="'+esc(x.id)+'"><div class="between"><span class="code">'+esc(x.id)+'</span><div class="pills">'+badge(x)+'</div></div><div class="intro">'+img+'<div>'+label+'<div class="head7">'+groupPill(x)+'<h3>'+esc(x.tax[1])+'</h3></div>'+taxLine(x)+captionFor(im)+'</div></div><div class="evid"><div class="evline"><b>中国</b><span>'+(displayCN(x)||'未达同区两库')+'</span></div><div class="evline"><b>'+x.nc+' 洲</b><span>'+highlight(x.a2.map(z=>z[0]),val('ct'))+'</span></div><div class="evline"><b>'+(val('scope')==='world'&&!val('region')&&!val('count')?'示例':'来源')+'</b><span>'+putSamples(x)+(x.z11.n&&(coastMode||val('region')==='广东省'||/湛江|英罗湾|安铺湾/.test(val('find')))?'<div style="color:#156457;font-size:13px;font-weight:600">湛江侧 '+x.z11.ns+' 站 · 海水 '+x.z11.nw+' 库 · 沉积物 '+(x.z11.n-x.z11.nw)+' 库'+(x.z11.again?'<br>夏冬海水同站 '+esc(x.z11.ss.join('、')):'')+'</div>':'')+'</span></div></div><div class="foot"><span>'+x.seq.length+' bp　·　'+esc(x.why)+'</span>'+(displayRefs(x).length?'<button type="button" class="quick8" data-q8="1">参考特征</button>':'')+'<button aria-label="查看 '+esc(x.id)+' 的证据">查看证据 ›</button></div></article>'
 }).join('')
 translateControls()
}
function go(n){page=n;render();document.querySelector('.tools').scrollIntoView({block:'start'})}
function modal(title,html){$('title').textContent=title;$('inner').innerHTML=html;$('modal').showModal();$('modal').scrollTop=0}
const sourceName=s=>s==='55296'||s==='84926'?'瑞典项目 '+s:s;
function rp(v){return '<i>'+esc(v.taxon)+'</i>'+(v.strain?' <span class="strain8">'+esc(v.strain)+'</span>':'')}
const labelValue=(label,txt)=>txt?'<div class="pair8"><dt>'+esc(label)+'</dt><dd>'+esc(txt)+'</dd></div>':'';
function refPanels(x){
 if(!displayRefs(x).length)return '<p class="unpaired9">暂无可核对的参考图。'+(x.tax[2]&&x.tax[2]!=='分类未定'?'本型的分类线索为 '+esc(x.tax[1])+'。':'')+'</p>';
 const sections=displayRefs(x).map(([k,t,why])=>{
  const v=db.pics[k],r=v.f8;
  const src=v.has?src9(k):'';
  const graphic=src?'<button class="pic8" type="button" data-photo8="'+esc(k)+'" aria-label="放大 '+esc(v.taxon)+' 参考图"><img alt="'+esc([v.taxon,v.strain].filter(Boolean).join(' '))+'" src="'+src+'"><span>放大查看</span></button>':'';
  const links=uniq([v.source,r.url,r.url2].filter(Boolean));
  const origins=links.map((u,i)=>href(u,(u===v.source?(src?'原图':'原文')+(u===r.url?(r.scope==='图中估读'?'及标尺':r.size?'及尺寸资料':'及图注'):''):u===r.url?'尺寸与形态资料':'补充资料'))).join('　');
  return '<section class="pan8 '+(broad9(t)?'broad9':'')+'"><h3>'+(addRef(x)?.[0]===k?'补充图示':broad9(t)?'分类参考':'原表参考')+' · '+esc(t)+'</h3><div class="ref8 '+(src?'':'plain8')+'">'+graphic+'<div><div class="name8">'+rp(v)+'</div>'+personal(k)+'<dl>'+
  (v.kind?'':labelValue(r.scope,r.size||'未列可靠尺寸'))+labelValue('图中估读',r.estimate)+labelValue(r.what,r.form)+labelValue('图中可见',r.extra)+labelValue('说明',r.note)+'</dl>'+
  '<div class="src8">'+origins+(src?authorLine(k):'')+'</div></div></div><p class="why8">'+esc(why)+'</p>'+(src?strip8(k):'')+
  '<details class="cred8"><summary>资料出处与图像说明</summary><p>'+esc(r.label||'')+' '+(r.url?href(r.url,'查看资料'):'')+' '+(r.url2?href(r.url2,'查看补充资料'):'')+'</p><p>'+href(v.source,v.credit||'来源')+'　'+href(v.license_url,v.license||'')+(v.raw&&v.raw!==v.source?'　'+href(v.raw,'图像来源'):'')+'</p>'+(r.full?'<p>'+esc(r.full)+'</p>':'')+'</details></section>'
 }).join('');
 return '<div id="refs8" tabindex="-1"><div class="refLead8"><span>图中形态与尺寸仅描述参考材料，不能据此鉴定候选序列。</span><button class="back8" data-scroll8="cn9">查看检出 ↓</button></div>'+sections+'</div>'
}
function refFields(x){
 const vv=x.ps.map(([k,t,w])=>[db.pics[k],t,w]);
 const col=fn=>vv.map(([v,t,w],i)=>(vv.length>1?'['+(i+1)+'] ':'')+fn(v,v.f8,t,w)).join(' | ');
 return [col((v,r,t)=>t),col(v=>[v.taxon,v.strain].filter(Boolean).join(' ')),col((v,r)=>r.scope+'　'+(r.size||'未列可靠尺寸')+(r.estimate?'　图中估读　'+r.estimate:'')),col((v,r)=>r.what+'　'+r.form+(r.extra?'　图中可见　'+r.extra:'')),col((v,r,t,w)=>[r.note,w].filter(Boolean).join(' ')),col((v,r)=>uniq([v.source,r.url,r.url2].filter(Boolean)).join(' '))]
}

function detail(x,jump=false){
 let body='<div class="pills">'+badge(x)+pill(x.seq.length+' bp')+pill(x.org||'全球候选')+'</div>'+taxInfo(x);
 body+=refPanels(x);if(db.issues11[x.id])body+='<p class="mnote flag11"><b>分类待核</b>　'+esc(db.issues11[x.id])+' 先沿用原筛查分级。</p>';
 if(x.tax[5])body+='<p>上轮人工复核　'+esc(x.tax[5])+'。</p>';
 body+='<p class="mnote"><b>'+esc(x.st)+'　'+esc(x.why)+'</b>'+(x.cl?'　'+esc(x.cl):'')+(x.whyold?'<br>'+esc(x.whyold):'')+'</p>';
 if(x.a||x.od)body+='<p class="muted">'+(x.a?'旧 ASV 号 '+esc(x.a)+'　':'')+(x.od?'历史记录为 '+esc(x.od)+' · '+esc(x.oc):'')+'</p>';

 const firstGl=val('scope')==='world'||!!val('nation12');if(firstGl)body+='<section id="global12"></section>';
 body+='<h3 id="cn9" tabindex="-1">中国重复检出 · 按省归纳</h3>';
 if(x.cn){
  body+=claim11(x);
  body+='<p><strong>'+esc(cnTxt(x))+'</strong></p><p class="muted">下表逐区计数，按 Run 去重。同一文库的不同来源并列展示，不能把各来源的读数相加。</p>';
  for(const p of [...x.provinces].sort((a,b)=>Number(b===val('region'))-Number(a===val('region')))){
   const a=x.a1.filter(([g,rr])=>prov(g)===p);
   body+='<h3 class="provTitle">'+esc(p)+'　'+pill(a.length+' 个达标区域','cn')+'</h3>';
   for(const [g,rr]of a){
    const t=geo[rr[0][0]],n=rr.filter(([r,l])=>l.length).length,nq=rr.filter(([r,l])=>x.q[r]).length;
    body+='<div class="tit6"><h4>'+esc(showSite(g))+' · '+esc(material(rr))+'</h4>'+pill(sal(g),sal(g)==='盐度未知'?'flag':'cw')+pill(rr.length+' 库','cn')+(x.up11?.includes(g)?pill('第 11 版补入','flag'):'')+(x.added.includes(g)?pill('读对补回地区','flag'):'')+'</div><p class="muted">'+esc(showSite(g)!==g?'原区域 '+g+'。':'')+esc(desc(g))+' '+esc(t[9])+'</p>';
    if(nq)body+='<p class="note6">ASV 阳性 '+n+' 库，固定窗口 Q20 读对阳性 '+nq+' 库，其中重合 '+(n+nq-rr.length)+' 库。</p>';
    body+=rows(['Run','BioSample','日期 / 月份','原样品材料','纬度, 经度','项目 / 文库','ASV 与表内值','Q20 读对'],rr.map(([r,l])=>{
     let v=geo[r];return tr([rLink(r),esc(v[3]),esc(v[2]||'—'),esc(v[1]),esc([v[5],v[6]].filter(Boolean).join(', ')||'—'),esc(v[4])+'<br>'+esc(v[8]),l.map(([a,n])=>'<span class="word">'+(a.length===32?'作者表 · 标准化':a.length===10?'metaPR²':'EukBank')+' · '+esc(a)+(a.length===32?'　':' × ')+n+'</span>').join('<br>')||'—',x.q[r]||'—'])
    }));
   }
  }
  if(keys(x.q).length)body+='<p class="tip">“—”表示未列出该项阳性证据。仅部分序列型有原始读对复核记录。</p>';
 }else body+='<p>中国记录未达到同一地区两个文库。该型按跨洲证据收录。</p>';
 if(!firstGl)body+='<section id="global12"></section>';
 body+='<h3>各洲检出证据</h3><p class="muted">每洲取既有汇总和本次可核实单元数的较大值，亚洲同时考虑中国达标地区的文库数。每洲只列一个示例，地名可能不全。可追溯的新增记录见全球逐样品表。</p>'+rows(['洲别','单元','已记录地名','示例文库','BioSample / 项目','示例来源与盐度','日期','资料'],x.a2.map(([g,r])=>tr([esc(g),r[0],esc(r[1].split('|').join(' · ')),r[2].split(',').map(rLink).join('<br>'),esc(r[3])+'<br>'+esc(r[4]),esc(asText(globe(g,r[2])))+'<br><small>'+esc(db.water[r[2]][1])+'</small>',esc(r[7]||'—'),esc(sourceName(r[8]))])),'wtab');

 if(x.raw.length)body+='<p class="mnote">境外检出由原始读对补证。'+x.raw.map(r=>rLink(r[0])+'（'+r[4]+' 对）').join('、')+'。已计入上表。</p>';

 body+='<h3>培养代表性</h3><p>既有参考核查　'+esc(x.ev)+'。'+(x.nr?'共有 '+x.nr+' 个参考编号，优先展示前 '+x.refs.length+' 个。':'')+'</p>';
 if(x.refs.length)body+=rows(['记录类型','登录号 / 索引','参考名称','株号或克隆标记','来源'],x.refs.map(([t,a,n,m,d])=>tr([esc(t),a.startsWith('EUK')?esc(a):href('https://www.ncbi.nlm.nih.gov/nuccore/'+encodeURIComponent(a),a),esc(n||'—'),esc(m||'—'),esc(d)])));
 if(x.d||x.rel)body+='<p>此前比对的培养参考差异　'+esc(x.d||'未记录')+'　'+esc(x.rel)+'　'+esc(x.ac)+'</p>';
 body+='<p class="muted">环境克隆或分类索引本身不证明已培养。相差 1–2 个碱基仍单独计型。</p><h3>V4 窗口 · '+x.seq.length+' bp</h3><code>'+esc(x.seq)+'</code><p><button id="fasta" class="alt">下载本型 FASTA</button></p><details><summary>查看原分类字段</summary><p>'+esc(x.tax[4])+'</p></details>';
 modal(x.id+'　'+x.tax[1],body);mountWorld(x);if(jump&&displayRefs(x).length){$('refs8').scrollIntoView({block:'start'});$('refs8').focus({preventScroll:true})}$('fasta').onclick=()=>download(x.id+'.fasta','>'+x.id+'\n'+x.seq+'\n','text/plain')
}
function download(fn,s,t='text/csv;charset=utf-8'){
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob([s],{type:t}));a.href=url;a.download=fn;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),20000)
}

function output(proof){
 const lines=[],add=row=>lines.push(row.map(v=>{let a=String(v??'');if(/^[=+@-]/.test(a)&&!/^[-+]?[0-9.]+$/.test(a))a="'"+a;return '"'+a.replaceAll('"','""')+'"'}).join(','));
 if(!proof){
  add(['序列型','筛查结果','中国重复检出','跨洲重复检出','两项兼有','两洲各至少2单元','藻类大类','门级类群','纲','目','分类线索','分类路径','人工复核层级','分类来源','中国达标省份或海区','省内达标地区及其文库数','最大同区库数','中国样品来源','中国样品盐度','逐洲示例来源与盐度','各洲单元数（按可核实下限）','跨洲依据','核查理由','参考类别','同窗登录号示例','原ASV','名单出处','参考关系','参考材料及编号','参考材料尺寸与依据','参考材料形态','参考限定','参考资料链接','北部湾证据选项','湛江侧站数','湛江侧海水库','湛江侧沉积物库','夏冬海水检出','夏冬海水同站号','分类提示','全球可追溯单元（含辅助）','第12版新增大洲','第12版首次跨洲','窗口bp','V4序列']);
  for(let x of filtered)add([x.id,x.st,+x.cn,+x.wd,+(x.cn&&x.wd),+x.rep,...x.ranks,x.tax[1],x.tax[2],x.tax[5],x.tax[3],x.provinces.join('|'),x.a1.map(([g,l])=>prov(g)+' / '+g+' '+l.length+' 库').join('|'),x.mx,x.areas.map(asText).join('|'),x.waters.join('|'),x.a2.map(([g,r])=>asWorld(g,r[2])).join('|'),wtxt(x),x.wd?(x.raw.length?'境外读对补证':'ASV'):'',x.why,x.ev,x.refs.map(r=>r[1]).join('|'),x.a,x.org,...refFields(x),$('hash11').selectedOptions[0].textContent,x.z11.ns||'',x.z11.n?x.z11.nw:'',x.z11.n?x.z11.n-x.z11.nw:'',x.z11.n?(x.z11.season?'是':'否'):'',x.z11.ss.join('|'),db.issues11[x.id]||'',x.n12,(x.ad12||[]).join('|'),+!!x.first12,x.seq.length,x.seq])
 }else{
  add(['序列型','状态','行类型','中国省级区域','具体区域或洲','样品来源','样品盐度','本组去重单元数','国家或地区','Run或示例','BioSample或示例','项目','日期','纬度','经度','原样品材料','库名','数据库','ASV','ASV表内值','Q20读对数','备注','藻类大类','门级类群','纲','目']);
  for(let x of filtered){
   for(const [g,rr]of x.a1)for(const [r,l]of rr){let v=geo[r];add([x.id,x.st,'中国同区逐库',prov(g),g,showSite(g)+' · '+v[1],sal(g),rr.length,'China',r,v[3],v[4],v[2],v[5],v[6],v[1],v[8],l.map(z=>z[0].length===32?'作者表 · 标准化 · '+names11[db.claims11[z[0]][0]]:z[0].length===10?'metaPR²':'EukBank').join('|')||'原始读对',l.map(z=>z[0]).join('|'),l.map(z=>z[1]).join('|'),x.q[r]||'',desc(g)+' '+v[9],...x.ranks])}
   for(const [g,r]of x.a2)add([x.id,x.st,'每洲摘要与示例','',g,[db.water[r[2]][2]||g,db.water[r[2]][3]].filter(Boolean).join(' · '),water(r[2]),r[0],r[1],r[2],r[3],r[4],r[7],r[5],r[6],db.water[r[2]][3],'',sourceName(r[8]),r[9],'','',db.water[r[2]][1]+'。不与中国逐库相加。',...x.ranks]);
   for(const r of x.raw)add([x.id,x.st,'境外读对补证','',x.a2.find(([g])=>g!=='亚洲')[0],db.water[r[0]].slice(2).filter(Boolean).join(' · '),water(r[0]),x.raw.length,'',r[0],r[1],r[2],r[3],'','',db.water[r[0]][3],'','原始读对','','',r[4],'已计入各洲摘要',...x.ranks])
  }
 }
 download('V4_12_'+$('scope').selectedOptions[0].dataset.name+'_'+(proof?'证据':'名单')+'_'+filtered.length+'型.csv','\ufeff'+lines.join('\r\n')+'\r\n')
}
function notes(){
 const states=['主选','低优先','另列','全部保留记录'];
 const numbers=states.map(v=>{const a=arr.filter(x=>x.st===v||v==='全部保留记录'),c=a.filter(x=>x.cn).length,w=a.filter(x=>x.wd).length;return tr([v,c,w,a.filter(x=>x.cn&&x.wd).length,a.length])});
 const cn=arr.filter(x=>x.cn&&x.st==='主选');
 const ps=uniq(cn.flatMap(x=>x.provinces)).map(p=>[p,cn.filter(x=>x.provinces.includes(p))]).sort((a,b)=>b[1].length-a[1].length);
 modal('筛选口径与复核结果','<h3>两项独立统计，第三项显示交集</h3><p>地区重复要求同一地市、具名海区、湖泊或地理样区有至少两个文库。跨洲要求至少两个洲各有一次可追溯检出。二者兼有的序列型可在三个范围中查到。所有统计只按完整同源窗口去重，序列型数不能当作物种数。</p>'+rows(['筛查结果','中国重复','跨洲重复','两者兼有','去重合计'],numbers,'summaryTab')+
 '<h3>各省及海区主选序列型</h3><p>点击省份可查看主选。省内不同地点分别判断是否达标，再合并同一序列型。同一序列型可在多省或多种盐度环境检出。</p>'+rows(['省级区域','主选型','兼有跨洲','咸水','淡水','盐度未知'],ps.map(([p,l])=>tr(['<button data-g="'+esc(p)+'">'+esc(p)+'</button>',l.length,l.filter(x=>x.wd).length,...['咸水','淡水','盐度未知'].map(w=>l.filter(x=>x.a1.some(([g])=>prov(g)===p&&sal(g)===w)).length)])),'scTab')+
 '<h3>样品来源与盐度</h3><p>咸水包括海水、半咸水和有明确海洋背景的潮滩或沉积物。淡水包括明确记录的淡水湖泊与河流。陆地土壤、稻田土壤和资料不足或相互矛盾的记录归入盐度未知。盐度按样品与生境资料归类，不代表实测数值或藻株耐盐范围。样品来源保留地点与材料信息。全球样品的地名和材料按对应文库或项目记录整理。地点资料不足时显示所在国家、海区或大洲。</p><p>中国重复检出和两项兼有时，盐度按中国达标区筛选。仅按跨洲重复检出筛选时，盐度按可追溯扩增子单元、往版示例和中国达标区筛选。限定省份后按该省达标区筛选。全球示例不能覆盖每一个阳性文库。</p><p>南通项目地名与坐标指向不同城市，均在江苏，保留为同一项目区。按本表的统计约定，台湾海峡项目区归入台湾省，南海北部冷泉区归入海南省。这两项分组仅用于汇总和筛选，原始海区名称和坐标均已保留。</p>'+
 '<h3>分类线索与选项计数</h3><p>中文大类用于快速识别。门级类群、纲和目来自既有分类路径与近邻记录，缺少对应层级时跳过。部分层级沿用拉丁名。硅藻按常用的硅藻门展示，部分原数据库把硅藻归入淡色藻门。链型绿藻与绿藻门分列。核查时请对照详情中的原始分类、近邻相似度和人工复核记录。分类线索可能比人工复核所能支持的层级更细，标有弱匹配或分类冲突时以人工复核记录为准。</p><p>中文名参照　'+href('https://www.hjkxyj.org.cn/cn/article/pdf/preview/10.13198/j.issn.1001-6929.2024.01.10.pdf#page=3','中型硅藻纲')+' · '+href('https://www.nantou.gov.tw/getfile.php?path=upload%2FnZLeHQBILhfL9irH.pdf#page=139','黄群藻目')+' · '+href('https://www.genomics.cn/news/info_itemid_5774.html','华藻门')+'</p><p>按中国地区筛选时，中文地点和材料只匹配达标地区。跨洲模式另查各洲示例。搜索栏支持部分文字匹配，精确选择类群请用“藻类大类”。</p><p>检出范围为第一级。切换范围会恢复主选，清空检索词、排序及其余条件，回到第 1 页。范围后为对应的主选总数。其余筛选项括号内的数字表示保持其他条件不变时，改选该项可看到的序列型数。一个序列型可以同时符合多个选项，不能直接将各项相加。页首为全库主选统计，此处省份表也按全库主选计算。</p><h3>怎样读参考图</h3><p>全库 8,228 个序列型中，7,313 个附有参考图。图与资料可供多个序列型共用。图示材料的大小和形态不能直接当作候选的实测性状。点击图片放大，再点一次可按原始像素查看。此单文件版将 92 张较大的图片按原像素尺寸转为 WebP，图像格式转换可能造成细节损失。需要原始资料时请核对图源。</p><p>优先核对现有参考名、株号和标本号。沿用旧表的编号或同名种时，保留对应说明。属名线索较弱时仅展示该属的示例。棕色标题表示旧表对照或同科、同目、同纲示例，亲缘距离未经确认。旧表近邻对照沿用能对应到同一 ASV 的历史参考，旧图录分类对照仅按标注的线索示例。第 12 版保留原有参考图。</p><p>图中估读按图示标尺作近似换算。不同株、不同生活史阶段和藻体各部分的大小可能不同。图版内有多个物种时，请对照图注所列的字母或位置。使用条件见各图下的“资料出处与图像说明”。</p><h3>复核时发现的地区遗漏</h3><p>此前部分阳性原始读对只出现在详情中。逐库核对后，补回 '+arr.reduce((n,x)=>n+x.added.length,0)+' 条序列型与达标地区的对应关系，其中主选 '+cn.reduce((n,x)=>n+x.added.length,0)+' 条。每个文库只计一次，ASV 与原始读对分别列出。没有额外的质量门槛限制已在 ASV 表中重复检出的类型。</p><p>早期中国底表为 464 个不同 Run。447 个文库落在 20 个具备重复检出条件的地区。5 个地市各 1 库，另 12 库无法确认地市。另用金海湾旧记录按完整序列回查，98 个符合本批微藻筛选范围的重复窗口均能追溯到第 05 版底表，其金海湾 ASV 文库数均一致。该项核验仅覆盖这一批窗口。</p>'+
 rules12()+method11()+'<h3>第 10 版扩充</h3><p>新增按已发布 ASV 完整包含候选窗口判定。第 09 版 1,226 个中国主选均保留。新达标 533 型均来自原跨洲名单。海马、Site F 冷泉按统计约定归入海南，西沙海槽与南海水体单列。按具名海区归并不表示在同一站检出。原项目说明 PRJNA983541 为转录本，保留并允许关闭。仅制作数据扩充，未重算原始测序或调整既有培养结论。</p><h3>既有数据覆盖</h3><p>沿用第 05 版查询范围。原全球 9,310 型加上补查 1,563 型，共 10,873 个检索窗口。全球汇总采用 metaPR²、EukBank 和两个瑞典项目，按 Run 去重，缺 Run 时使用可核对的 BioSample。5 型有境外原始读对补证。第 12 版按各洲原汇总与本次可核实单元数取较大值，亚洲同时考虑中国区域表，避免重复相加。导出证据时保留入选序列型的其他地区与各洲示例。</p>'+
 '<p>完整 V4 窗口相差 1–2 个碱基仍独立计型。参考资料包括 PR²、SILVA、EukRibo、EUKaryome、GenBank 及 RCC、NIES 和 SAG 相关记录。主选表示已核资料中未见同窗培养支持。培养参考未定种或保藏未核实的记录为低优先。分类来源、营养方式或同窗记录需复核的类型另列。</p>'+
 '<p>样品来源　'+href('https://zenodo.org/records/21106507','metaPR² 4.0')+' · '+href('https://zenodo.org/records/7804946','EukBank')+' · '+href('https://www.ebi.ac.uk/ena/browser/view/PRJEB55296','PRJEB55296')+' · '+href('https://www.ebi.ac.uk/ena/browser/view/PRJEB84926','PRJEB84926')+' · '+href('https://pmc.ncbi.nlm.nih.gov/articles/PMC6393985/','三地农田资料')+' · '+href('https://doi.org/10.6084/m9.figshare.12622829','稻田定位资料')+'</p>')
}
function setExtra12(open){$('extra').hidden=!open;$('more').textContent=open?'收起条件':'更多条件';$('more').setAttribute('aria-expanded',String(open))}
function reset(scope='cn',stayOpen=false){
 visualMode='all';
 gMode='';
 coastMode='';$('hash11').value='ABC';$('only10').checked=false;$('inc10').checked=true;recalc10();
 document.querySelectorAll('main select').forEach(s=>s.selectedIndex=0);$('scope').value=scope;$('find').value='';setExtra12(stayOpen);filter()
}
function recalc10(){
 const yes=$('inc10').checked;
 let n=0,both=0,more=0;
 for(const x of arr){
  scope11(x);
  x.a1=entries(x.r);x.cn=!!x.a1.length;x.mx=maxn(x.a1.map(([g,r])=>r.length));
  x.provinces=uniq(x.a1.map(([g])=>prov(g)));x.waters=uniq(x.a1.map(([g])=>sal(g)));
  if(!x.hist10)x.hist10=x.w;
  x.w={...x.hist10};
  if(x.cn){
   const cnrows=x.a1.flatMap(([g,r])=>r),prev=x.w['亚洲'];
   if(!prev||prev[0]<cnrows.length){
    const [r,l]=cnrows[0],v=geo[r],g=v[0];
    db.water[r]??=[sal(g),'中国同区文库 · 第11版',showSite(g),v[1]];
    x.w['亚洲']=[cnrows.length,uniq([...(prev?prev[1].split('|'):[]),'中国及相关海区']).join('|'),r,v[3],v[4],v[5],v[6],v[2],'中国逐区汇总下限',l.map(z=>z[0]).join('|')];
   }else if(!/China|中国/.test(prev[1])){x.w['亚洲']=[...prev];x.w['亚洲'][1]+='|中国及相关海区'}
  }
  x.a2=entries(x.w).sort((a,b)=>b[1][0]-a[1][0]);x.nc=x.a2.length;x.rep=x.a2.filter(y=>y[1][0]>=2).length>=2;
  x.total=x.a2.reduce((s,y)=>s+y[1][0],0);
  x.areas=x.a1.map(areaData);x.examples=x.a2.map(([g,r])=>globe(g,r[2]));x.pos=facets(x);
  for(const a of x.examples)a.text=[a.cont,asText(a)].join(' ').toLowerCase();
  if(x.up11)x.txt=[x.id,x.a,...x.tax,...x.ranks,x.seq,x.why,x.cl,x.rel,x.ac,x.refs.flat().join(' '),...x.a2.map(([g,r])=>g+' '+r.join(' ')),...x.a1.flatMap(([g,rr])=>rr.map(([r,l])=>[r,...geo[r].slice(2,9),...l.map(y=>y[0])].join(' ')))].join(' ').toLowerCase();
  for(const a of x.areas)a.text=[a.p,a.place,asText(a)].join(' ').toLowerCase();
  if(x.st==='主选'&&x.cn){n++;if(x.wd)both++;if(x.first11)more++}
 }
 db.metrics[1]=n;db.metrics[3]=both;
 $('hint10').textContent='第 11 版新增中国主选 '+fmt(more)+' 型 · '+(yes?'按默认南海口径':'已移除南海转录本');
 $('stats').innerHTML=(en?['China','Continents','Both']:['中国重复检出','跨洲重复检出','两项兼有']).map((l,i)=>'<div><b>'+fmt(db.metrics[i+1])+'</b>'+l+'</div>').join('');
}

let GS,GF,GP,GV,GD,gMode='',gSrc,gText,places12;
const kind12=['99% 聚类代表','扩增子','环境组装','宿主相关','待去重'];
const eligible12=s=>s[13]===1&&!!s[1];
const name12=s=>s[2]+(s[3]&&s[3]!==s[2]?' · '+s[3]:'');
const lab12=s=>eligible12(s)?s[1]:(s[13]===1?'未分洲':kind12[s[13]]);
function read12(f,fn,values=false){
 let [ci,id,p,v,n]=GF[f],j=0,d,k;
 while(n--){
  k=1;do{d=GP[p++];j+=(d&127)*k;k*=128}while(d>=128);
  if(!values){fn(j);continue}
  let y=0;k=1;do{d=GV[v++];y+=(d&127)*k;k*=128}while(d>=128);
  if(!y){y=GD.getFloat64(v,true);v+=8}
  fn(j,gSrc[ci],id,y)
 }
}
async function load12(globalData){
 [GS,GF,GP]=await Promise.all([globalData[0],globalData[1],globalData[2]])
 gSrc=keys(db.gl12.src);
 gText=GS.map(s=>s.join(' ').toLowerCase());
 let plain=new Set();
 for(const x of arr){
  const units=new Set(),add=j=>units.add(j),zones=new Set(),waters=new Set();
  for(const f of x.f12)read12(f,add);
  if(units.size!==x.n12)throw Error('全球单元数校验未通过 '+x.id);
  x.gu=Uint16Array.from(units);
  for(const j of units){
   const s=GS[j];if(s[13]!==1)continue;
   plain.add(s[2]);zones.add(s[2]);waters.add(s[5])
  }
  x.gs=zones;x.gwater=[...waters];x.gt=[];
  x.gf=x.f12.map(f=>GF[f][1]).join(' ').toLowerCase()
 }
 sel('nation12',[...plain],'全球地点 · 不限国家或海区');
}
function check12(x,terms,country){
 x.gt=terms;
 if(country&&!x.gs.has(country))return false;
 if(!terms.length&&!country){x.gpick=null;return true}
 let picks=[];
 for(const j of x.gu){
  const s=GS[j];if(s[13]!==1||country&&country!==s[2])continue;
  if(terms.every(t=>gText[j].includes(t)))picks.push(j)
 }
 x.gpick=picks;
 return !country||!!picks.length;
}
function pass12(x,f){
 if(!x.gpick&&!f.mat&&!f.ct)return x.gu.length>0;
 for(const j of x.gpick||x.gu){
  const s=GS[j];if(s[13]===1&&(!f.ct||s[1]===f.ct)&&(!f.mat||s[5]===f.mat))return true
 }
 return false
}
function samples12(x,f){
 const out=[];
 for(const j of x.gpick||x.gu){
  const s=GS[j];
  if(x.ad12?.length&&!x.gpick&&!f.ct&&!x.ad12.includes(s[1]))continue;
  if(s[13]!==1||f.ct&&s[1]!==f.ct||f.mat&&s[5]!==f.mat)continue;
  out.push({s:s[5],mat:s[4],site:name12(s),place:s[2],ids:s[0],cont:s[1]});
  if(out.length>=5)break
 }
 return out
}
function active12(){
 for(const el of document.querySelectorAll('[data-g12]'))el.setAttribute('aria-pressed',String(el.dataset.g12===gMode));
 $('clear12').hidden=!(gMode||val('nation12'));
 if(gMode||val('nation12'))$('hint').innerHTML+=' <strong>'+[gMode==='first'?'第 12 版首次跨洲':gMode==='more'?'第 12 版新增大洲':'',esc(val('nation12'))].filter(Boolean).join(' · ')+'</strong>。'
}
function init12(){
 for(const el of document.querySelectorAll('[data-g12]')){
  el.querySelector('b').textContent=fmt(db.gl12.cnt[el.dataset.g12==='first'?'first主选':'addedmain']);
  el.onclick=()=>{let mode=el.dataset.g12;if(mode===gMode){gMode='';filter();return}if(val('scope')!=='world'||coastMode)reset('world',true);gMode=mode;filter()}
 }
 $('clear12').onclick=()=>{gMode='';$('nation12').value='';filter()};
 $('nation12').onchange=()=>{filter()};
 $('about12').onclick=()=>modal('第 12 版 · 全球检出资料',rules12());
}
function rules12(){
 const a=db.gl12;
 return '<h3>第 12 版如何补充全球记录</h3><p>沿用第 11 版的 8,228 个候选窗口、培养筛查分级、中国区域判定与分类线索。'+fmt(a.cnt.with)+' 型可回查本批逐样品数据，其中主选 '+fmt(a.cnt.main)+' 型。全球检出覆盖 '+fmt(a.ns)+' 个可追溯单元，形成 '+fmt(a.cnt.all)+' 个序列型与单元的组合，包含复查及辅助证据。补入大洲的主选有 '+fmt(a.cnt.addedmain)+' 型，其中 '+a.cnt['first主选']+' 型首次达到跨洲条件。其余新增信息也已并入相应卡片。</p>'+
 '<p>使用公开的序列和作者处理表，不重新分析原始测序读段。只接受完整覆盖已有窗口且逐碱基一致的正向或反向互补匹配。一个环境序列型可以对应多个来源特征，无法凭这一段判定为同种。未筛查新的培养记录。另有 357 条待核线索可在数据库中追溯，未并入候选总数。</p>'+
 '<h3>如何阅读计数</h3><p>同一 Run 归并。作者合并的技术重复按一个样品列处理。无 Run 时优先用 BioSample，再用来源与样品编号。不同数据源保留各自数值，不能相加。海区和国别沿用原表或根据项目、站位与坐标核实。疑似重复的瑞士土壤列、宿主相关、环境组装和聚类代表只供参考。缺少可靠洲别的远洋、近岸估计与位置冲突记录不增加洲数。</p>'+
 '<p>原图鉴的部分汇总缺少全套文库号。每洲取原有汇总与本次可核实单元数中的较大值，亚洲同时考虑中国区域表。详情中可查的单元数含辅助证据，与各洲合计的口径不同。全球地点筛选只使用本次可追溯的扩增子单元，海区可单列。中国区域筛选仍按第 11 版的同区文库判断。中国两项证据开关只影响中国达标区。</p>'+
 '<h3>原始数据与计量单位</h3><p>同一项目可能由多张表收录。各表所覆盖的图鉴型数有重合。点击题名可查公开数据。</p>'+
 rows(['公开数据','匹配图鉴型数','数值含义','来源与处理'],entries(a.src).map(([k,v])=>tr([href(v.url,v.title)+(v.paper?'<br>'+href(v.paper,'论文或关联版本'):''),fmt(a.ids[k]),esc(v.unit),'<div class="note12">'+esc(v.note)+'</div>'])),'w12tab')
}

function renderSamples(x){
 const pane=$('global12'),area=val('nation12'),ct=val('ct'),ad=x.ad12||[],meta=db.gl12.src;
 if(!x.n12){pane.innerHTML='<h3>全球逐样品记录</h3><p>本轮公开表没有完整覆盖该窗口的记录，下方保留既有证据。</p>';return}
 const M=new Map(),srcs=new Set(),reg=new Set();
 function put(j,k,id,y){if(!M.has(j))M.set(j,[]);M.get(j).push([k,id,y]);srcs.add(k);reg.add(lab12(GS[j]))}
 for(const f of x.f12)read12(f,put,true);
 const all=[...M.keys()],n=all.filter(j=>eligible12(GS[j])).length;
 const score=s=>eligible12(s)?ad.includes(s[1])?0:1:s[13]===1?2:3;
 all.sort((i,j)=>{let a=GS[i],b=GS[j];return score(a)-score(b)||eq(lab12(a),lab12(b))||eq(a[2],b[2])||a[6].localeCompare(b[6])||i-j});
 const op=(v,t)=>'<option value="'+esc(v)+'">'+esc(t)+'</option>';
 pane.innerHTML='<div class="between"><h3>全球逐样品记录</h3><button class="alt" id="gCsv">导出当前明细</button></div>'+
 '<div class="gline">'+(ad.length?pill('新增 '+ad.join('、'),'cn'):'')+'<span>可追溯 '+fmt(all.length)+' 个单元，其中 '+fmt(n)+' 个用于本次分洲核对。</span></div>'+
 '<div id="gBar"><select id="gZone" aria-label="洲别或证据类型">'+op('','所有洲与辅助记录')+(ad.length?op('*','仅第 12 版新增大洲'):'')+op('!','可计洲的扩增子')+[...reg].sort(eq).map(z=>op(z,z)).join('')+'</select><select aria-label="数据来源" id="gSource">'+op('','所有数据源')+[...srcs].map(k=>op(k,meta[k].title)).join('')+'</select><input id="gSearch" type="search" aria-label="查找全球记录" placeholder="国家、站位、Run、ASV 或日期"><button id="gReset">清除</button></div>'+
 '<div class="between gpages"><span id="gCount"></span><span><button id="gPrev">上一页</button>　<span id="gNo"></span>　<button id="gNext">下一页</button></span></div><div id="gTable"></div>'+
 '<p class="muted">按 Run 或作者合并列归并。同一单元的不同来源并排展示，表内值不相加。点开编号可见来源与计量单位。未分洲和辅助记录不增加洲数。各洲汇总另含往版资料。</p>';
 let p=0,chosen=[],limit=8;
 const cell=(j,sub)=>{
  const s=GS[j],v=lab12(s),coord=s[7]&&s[8]?s[7]+', '+s[8]:'';
  const run=s[9]?s[9].split('|').map(rLink).join('<br>'):'';
  const links=uniq([s[14],s[10],s[11]].filter(k=>k&&k!==s[9]));
  return tr([(eligible12(s)&&ad.includes(v)?pill(v+' · 新增','cn'):'<b>'+esc(v)+'</b>')+'<br>'+esc(s[2])+(v!==s[1]&&s[1]?'<br>'+esc(s[1]):''),'<div class="gsite">'+esc(s[3])+'</div>'+esc(s[4])+' · '+esc(s[5])+'<br><small>'+esc(s[12])+'</small>',esc(s[6]||'—')+'<br><small>'+esc(coord)+'</small>',(run?run+'<br>':'')+links.map(esc).join('<br>'),sub.map(([k,id,y])=>'<details class="f12"><summary>'+esc(k)+' · '+esc(id)+' <b>'+esc(y)+'</b></summary>'+href(meta[k].url,meta[k].title)+'<br>'+esc(meta[k].unit)+' · '+esc(y)+'</details>').join('')])
 };
 function draw(){
  const count=chosen.length,np=Math.max(1,Math.ceil(count/limit));p=Math.min(Math.max(0,p),np-1);
  $('gCount').textContent=fmt(count)+' 个单元 · '+fmt(chosen.reduce((t,z)=>t+z[1].length,0))+' 条来源记录';
  $('gNo').textContent=(p+1)+' / '+np;$('gPrev').disabled=!p;$('gNext').disabled=p+1>=np;$('gCsv').disabled=!count;
  $('gTable').innerHTML=count?rows(['归属','站点与材料','日期与坐标','文库 / 样品 / 项目','来源 · 特征编号与表内值'],chosen.slice(p*limit,(p+1)*limit).map(([j,a])=>cell(j,a)),'w12tab'):'<p>没有符合当前条件的记录。可清除本卡条件。</p>'
 }
 function apply(){
  let q=val('gSearch').trim().toLowerCase().split(/\s+/).filter(Boolean),z=val('gZone'),k=val('gSource');chosen=[];
  for(const j of all){
   const s=GS[j];
   if(z&&(z==='!'?!eligible12(s):z==='*'?(!eligible12(s)||!ad.includes(s[1])):lab12(s)!==z))continue;
   const v=M.get(j).filter(([t,id])=>(!k||t===k)&&q.every(w=>gText[j].includes(w)||(t+' '+id+' '+meta[t].title).toLowerCase().includes(w)));
   if(v.length)chosen.push([j,v])
  }
  p=0;draw()
 }
 $('gSearch').oninput=$('gSource').onchange=$('gZone').onchange=apply;
 $('gReset').onclick=()=>{$('gSearch').value=$('gSource').value=$('gZone').value='';apply()};
 $('gPrev').onclick=()=>{--p;draw()};$('gNext').onclick=()=>{++p;draw()};
 $('gCsv').onclick=()=>{
  const lines=[],add=r=>lines.push(r.map(v=>{let a=String(v??'');if(/^[=+@-]/.test(a)&&!/^[-+]?[0-9.]+$/.test(a))a="'"+a;return '"'+a.replaceAll('"','""')+'"'}).join(','));
  add(['序列型','单元键','洲别','国家或海区','站点','材料','盐度','日期','纬度','经度','Run','BioSample','项目或实验','定位说明','证据','样品号示例','可用于分洲','新增洲证据','来源','特征编号','表内值','计量单位','出处']);
  for(const [j,sub]of chosen){const s=GS[j];for(const [k,id,y]of sub)add([x.id,...s.slice(0,13),kind12[s[13]],s[14],+eligible12(s),+(eligible12(s)&&ad.includes(s[1])),meta[k].title,id,y,meta[k].unit,meta[k].url])}
  download('V4_12_'+x.id+'_全球逐样品.csv','\ufeff'+lines.join('\r\n')+'\r\n')
 };
 if(area)$('gSearch').value=area;
 else if(x.gt?.length&&x.gpick?.length)$('gSearch').value=x.gt.join(' ');
 else if(queryTerms.length===1&&queryTerms[0]!==String(x.a).toLowerCase()&&queryTerms[0].length>=6&&x.gf.includes(queryTerms[0]))$('gSearch').value=queryTerms[0];
 if(ct&&reg.has(ct))$('gZone').value=ct;
 else if(gMode&&ad.length&&!$('gSearch').value)$('gZone').value='*';
 apply();if(!chosen.length)$('gReset').click()
}


async function load(){
 const [records,...globals]=await Promise.all(['payload','gl1','gl2','gl3'].map(async k=>{
  const r=await tableBytes(k,true)
  return k==='gl3'?new Uint8Array(await r.arrayBuffer()):r.json()
 }))
 db=records;Object.assign(db.pics,suppImages);arr=db.arr;geo=db.geo;byid=new Map(arr.map(x=>[x.id,x]));await load12(globals)
 $('loadText').textContent=ui('正在整理候选记录','Preparing records')
 await new Promise(resolve=>setTimeout(resolve,0))
 for(const x of arr){
  x.a1=entries(x.r);x.a2=entries(x.w).sort((a,b)=>b[1][0]-a[1][0]);x.cn=!!x.a1.length;x.nc=x.a2.length;x.wd=x.nc>=2;x.new=x.cn&&x.org!=='原图鉴';x.rep=x.a2.filter(y=>y[1][0]>=2).length>=2;
  x.mx=maxn(x.a1.map(([g,r])=>r.length));x.total=x.a2.reduce((s,y)=>s+y[1][0],0);
  x.provinces=uniq(x.a1.map(([g])=>prov(g)));x.waters=uniq(x.a1.map(([g])=>sal(g)));
  x.areas=x.a1.map(areaData);x.examples=x.a2.map(([g,r])=>globe(g,r[2]));x.pos=facets(x);
  x.txt=[x.id,x.a,...x.tax,...x.ranks,x.seq,x.why,x.cl,x.rel,x.ac,x.refs.flat().join(' '),...x.a2.map(([g,r])=>g+' '+r.join(' ')),...x.a1.flatMap(([g,rr])=>rr.map(([r,l])=>[r,...geo[r].slice(2,9),...l.map(y=>y[0])].join(' ')))].join(' ').toLowerCase();
  for(const a of x.areas)a.text=[a.p,a.place,asText(a)].join(' ').toLowerCase();
  for(const a of x.examples)a.text=[a.cont,asText(a)].join(' ').toLowerCase();
 }
 $('stats').innerHTML=(en?['China','Continents','Both']:['中国重复检出','跨洲重复检出','两项兼有']).map((l,i)=>'<div><b>'+fmt(db.metrics[i+1])+'</b>'+l+'</div>').join('');
 sel('group',arr.map(x=>x.ranks[0]),'全部大类');sel('region',arr.flatMap(x=>x.provinces),'不限省份或海区');sel('ct',arr.flatMap(x=>keys(x.w)),'不限大洲');sel('tax',arr.map(x=>x.tax[0]),'全部类群');sel('ref',arr.map(x=>x.ev),'全部参考');
 for(let x of arr)x.reg10=x.r;$('only10').onchange=filter;$('inc10').onchange=()=>{recalc10();filter()};recalc10();
 initOptions();document.querySelectorAll('main select').forEach(s=>s.onchange=filter);$('scope').onchange=()=>reset(val('scope'));setupPicture();startPhotos();$('find').oninput=filter;$('more').onclick=()=>{setExtra12($('extra').hidden);filter()};
 $('reset').onclick=$('again').onclick=()=>reset('world');$('view').onclick=()=>{table=!table;render()};$('notes').onclick=notes;$('export').onclick=()=>output(false);$('proof').onclick=()=>output(true);
 $('close').onclick=()=>$('modal').close();$('inner').onclick=e=>{if(e.target.dataset.g){$('modal').close();reset();$('region').value=e.target.dataset.g;filter()}};

 $('grid').onkeydown=e=>{if(e.target.matches('article')&&(e.key==='Enter'||e.key===' ')){e.preventDefault();e.target.click()}};
 for(const el of [$('grid'),$('rows')])el.onclick=e=>{let row=e.target.closest('[data-id]');if(row&&!e.target.closest('[data-photo8]'))detail(byid.get(row.dataset.id),!!e.target.closest('[data-q8]'))};
 for(const el of [$('top'),$('bottom')]){
  el.onclick=e=>{if(e.target.dataset.p)go(page+(e.target.dataset.p==='next'?1:-1))};
  el.onkeydown=e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT')go(parseInt(e.target.value)||1)}
 }
 init11();init12();reset('world');$('body').hidden=false;$('loading').hidden=true
 if(parent!==window&&location.origin!=='null'){
  window.addEventListener('message',e=>{
   if(e.source!==parent||e.origin!==location.origin||e.data?.type!=='atlas:open-record')return
   // Look up the full collection, including records outside the default selection.
   const record=byid.get(e.data.id)
   if(record)detail(record)
   else $('modal').close()
  })
  parent.postMessage('atlas:catalogue-ready',location.origin)
 }
}
// Keep scientific records and exports in their original language. The core
// navigation and filters are also available from the English website.
const english = {
 '筛选序列型':'Filter candidates','检出范围':'Detection scope','· 切换时重置其他条件':'· resets filters',
 '筛查结果':'Screening result','中国重复检出省份或海区':'Region in China','样品盐度':'Salinity',
 '藻类大类':'Algal group','编号、分类或地点':'ID, taxon or locality','更多条件':'More filters','收起条件':'Fewer filters',
 '重置':'Reset','复核说明':'Methods','仅供个人研究':'For personal research only',
 '中国重复检出':'Repeated in China','跨洲重复检出':'Multiple continents','中国及跨洲重复检出':'Both',
 '主选':'Primary','低优先':'Low priority','另列':'Other records','全部保留记录':'All records',
 '不限省份或海区':'All regions','不限':'All','咸水':'Saline','淡水':'Freshwater','盐度未知':'Unknown',
 '全部大类':'All groups','硅藻':'Diatoms','绿藻':'Green algae','其他':'Other',
 '检出大洲':'Continent','原始分类群':'Taxon','中国同区文库数':'Libraries per area','跨洲证据':'Evidence',
 '同窗参考记录':'V4 references','不限大洲':'All continents','全部类群':'All taxa','全部参考':'All references',
 '默认顺序':'Default order','同区库数最多':'Most libraries','同区库数最少':'Fewest libraries','洲数最多':'Most continents',
 '序列型编号':'Sequence ID','表格视图':'Table','卡片视图':'Cards','导出筛选结果':'Export results','导出证据':'Export evidence',
 '查看检出 ↓':'View detections ↓','下载本型 FASTA':'Download FASTA','导出当前明细':'Export sample table','上一页':'Previous','下一页':'Next',
 '清除筛选':'Clear filters','当前条件下没有记录。':'No matching results.','参考图片与使用说明':'Reference images',
 '载入本机配图':'Load local images','清除本机配图':'Clear local images','正在读取候选库':'Loading candidates',
 '检出范围显示主选总数，其他选项显示筛选后的数量。':'Counts by scope refer to the primary set.',
 '亚洲':'Asia','南美洲':'South America','欧洲':'Europe','北美洲':'North America','南极洲':'Antarctica','非洲':'Africa','大洋洲':'Oceania'
}
function translateControls(){
 if(!en)return
 const swap=(el)=>{
  for(const node of el.childNodes){
   if(node.nodeType!==3)continue
   const key=node.textContent.trim()
   if(Object.hasOwn(english,key))node.textContent=node.textContent.replace(key,english[key])
  }
 }
 for(const el of document.querySelectorAll('#first label,#first span,#extra label,.countTip,button,main h2,#zero,.local-help summary,.local-help label'))swap(el)
 for(const opt of document.querySelectorAll('#sort option')){
  if(english[opt.textContent])opt.textContent=english[opt.textContent]
 }
 $('find').placeholder='e.g. OSD25 or an ASV ID'
}
if(en){
 document.documentElement.lang='en'
 document.querySelector('header .edition12 small').textContent='18S V4 / COMPACT 12 · REFERENCE IMAGES'
 document.querySelector('header h1').textContent='Microalgal candidate catalogue'
 document.querySelector('header .edition12 p').textContent='7,297 primary candidates · Source records in Chinese'
 $('loadText').textContent='Loading candidates'
 $('scopeNote').textContent='No matching culture was found in the references checked. These are sequence types, not confirmed species.'
 $('localNote').textContent='Open your original Compact 12 HTML to see additional images on this device for personal research. The file stays in your browser.'
 $('foot').textContent='Images illustrate reference material. See each record for sources and terms of use.'
}
$('localFile').onchange=personalImages
$('clearLocal').onclick=clearLocal

load().catch(()=>{
 $('loading').textContent=ui('未能完整载入候选库。请检查网络并使用新版浏览器。','Unable to load the catalogue. Check your connection and try again.')
 const btn=document.createElement('button')
 btn.textContent=ui('重新加载','Retry')
 btn.onclick=()=>location.reload()
 $('loading').append(' ',btn)
})
