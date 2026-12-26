'use strict';
async function loadSpecies(){
 const res=await fetch('db.json')
 if(!res.ok)throw new Error('Catalogue HTTP '+res.status)
 const $=id=>document.getElementById(id),{stats:S,db:R,regions,hi,taxzh:T,notes,issues}=await res.json();
 const imgs=Object.create(null)
 for(const r of R)for(const p of r.pic.slice(0,r.inline))imgs[p[0]]='images/p'+p[0]+'.webp'
 if(new URLSearchParams(location.search).get('lang')==='en')$('lang').selectedIndex=2;
const esc=x=>String(x??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m])),fmt=n=>n.toLocaleString('en-US'),norm=x=>String(x||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replaceAll('溞','蚤').toLowerCase().trim(),uniq=a=>[...new Set(a.filter(Boolean))],sorted=a=>uniq(a).sort((a,b)=>a.localeCompare(b,'zh-CN')),link=(u,t)=>/^https?:\/\//.test(u||'')?'<a href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">'+esc(t)+' ↗</a>':esc(t),pill=(s,c='')=>'<span class="pill '+c+'">'+esc(s)+'</span>',field=(k,t)=>t?'<b>'+k+'</b><span>'+t+'</span>':'',sect=t=>'<h3 class="section">'+t+'</h3>',rot=S.k==='rot',group=rot?'轮虫':'枝角类',allgeo=[],byId=new Map(),kin=new Map(),primary=['连续维持','批量培养','种群增殖','实验饲养'],Efields={f:'饵料',tmp:'温度',salt:'盐度',vol:'培养规模',start:'初始密度或数量',density:'培养密度',yieldtext:'收获量',measure:'体尺口径'},traitF={mode:'生活水域',birth:'初生体长 / μm',mat:'初繁体长 / μm',mx:'最大体长 / μm',age:'最早初繁 / 天',clutch:'最大窝卵数'},lynch='https://static1.squarespace.com/static/60a5706661b7982c47299fad/t/64befaa73bfaed473279fab6/1690237608870/Lynch7.pdf#page=3';
const isTmp=r=>r.z[0]?.[1].includes('暂译'),cn=r=>!r.z.length||$('lang').selectedIndex===2||($('lang').selectedIndex===1&&isTmp(r))?'':r.z[0][0],tax=n=>$('lang').selectedIndex===2?n:hi[n]?.[0]||($('lang').selectedIndex===0&&T[n]?T[n]:n),keyText=x=>x+' '+(T[x]||''),caption=r=>cn(r)||r.n;
const geography=r=>{
 let d=r.d.map(([p,l,t,u,n])=>({realm:'亚洲',country:'中国',p,l,t,u,n,type:'中国资料'}));
 for(const [iso,num,key]of r.gb){const [realm,country,p]=regions[iso];d.push({realm,country,p,l:'',t:'GBIF · '+fmt(num)+' 条带坐标记录',num,u:'https://www.gbif.org/occurrence/search?taxon_key='+key+'&country='+iso+'&occurrence_status=present&has_coordinate=true&has_geospatial_issue=false',n:r.n,type:'GBIF 汇总'})}
 for(const [realm,country,l,t,u]of r.extra||[])d.push({realm,country,l,t,u,n:r.n,type:'种群来源'});
 for(const a of d){a.p=a.p||'';a.l=a.l||'';a.sea=/南海|徐闻县东部海域|深澳湾|大亚湾|湛江湾|珠江口|北部湾|香港海域/.test(a.l)?'南海':(['东海','黄海','渤海','台湾海峡','太平洋','大西洋','印度洋'].find(x=>a.l.includes(x))||'');a.text=norm([a.realm,a.country,a.p,a.l,a.sea,a.t].join(' '))}
 return d
}
for(const r of R){
 r.loc=geography(r);allgeo.push(...r.loc);byId.set(r.id,r);r.terms=norm([r.n,r.a,r.id,r.duplicate?.[0],r.c,r.o,r.f,r.g,...[r.o,r.f,r.g].map(k=>T[k]),...r.s,...r.z.flatMap(z=>[z[0],z[3]])].join(' '));r.e.forEach(e=>{e.search=norm(Object.values(e).join(' '))});r.tgs=uniq(r.e.flatMap(e=>e.tags||[]));r.refs=uniq(r.e.map(e=>e.u));r.ctr=uniq(r.loc.map(a=>a.country));r.ch=uniq(r.loc.map(a=>a.p));r.quality=r.dmatch?5:r.e.length?3:0;
 if(r.dmatch){if(!kin.has(r.g))kin.set(r.g,[]);kin.get(r.g).push(r)}
}
for(const r of R)r.others=(kin.get(r.g)||[]).filter(y=>y.id!==r.id);
const stages=uniq([...R.flatMap(r=>r.e.map(a=>a.stage)),'失败记录']),opts={},filters={},picks=[],geoKeys=['realm','country','p','place','geo','sea'],evKeys=['feed','special','src','cond','width','length','searchEv'],v=k=>$(k)?.value||'',has=(a,b)=>!b||a===b;
$('stats').innerHTML=[[S.num,'物种条目'],[S.withEv,'有研究记录'],[S.pictured,'有配图']].map(([n,s])=>'<p><b>'+fmt(n)+'</b>'+s+'</p>').join('');
$('scope').textContent=S.gen+' 属 · '+S.fam+' 科　｜　'+fmt(S.syn)+' 个关联名称';
$('footer').textContent=(rot?'Rotifer World Catalog · WoRMS':'WoRMS · FADA · Catalogue of Life')+'　｜　GBIF · 中国名录与调查文献 · 论文与图鉴 · iNaturalist · Wikimedia Commons';
function makeOptions(arr,all='不限',taxa=false){return '<option value="">'+esc(all)+'</option>'+arr.map(a=>'<option value="'+esc(a)+'">'+esc(taxa&&T[a]&&$('lang').selectedIndex!==2&&(hi[a]||$('lang').selectedIndex===0)?T[a]+' · '+a:a)+'</option>').join('')}
function sel(id,title,arr,any='不限',taxa=false){filters[id]=title;opts[id]=[arr,any,taxa];return '<label>'+title+'<select id="'+id+'">'+makeOptions(arr,any,taxa)+'</select></label>'}
function inp(id,title,ph,number=false){filters[id]=title;return '<label>'+title+'<input id="'+id+'" type="'+(number?'number" min="0" step="any':'search')+'" placeholder="'+ph+'" autocomplete="off"></label>'}
$('filter').innerHTML=sel('stage','培养记录',['有研究记录','有直接培养记录','尚未逐种核查',...stages],'全部记录')+sel('hab','生境类型',['淡水','半咸水','海水','陆生','未标注'],'全部生境')+['o','f','g'].map((k,i)=>sel(k,['目','科','属'][i],sorted(R.map(x=>x[k])),'全部',true)).join('')+inp('q','物种名、分类名、异名或编号',rot?'如 臂尾轮虫、Proales':'如 裸腹溞、Daphnia');
const conditions=['有饵料','有温度','有盐度','有培养规模','有接种信息','有培养密度','有体长','有体宽','有收获量'],condKeys=['f','tmp','salt','vol','start','density','length','width','yieldtext'];
const gselect=(k,t)=>sel(k,t,sorted(allgeo.map(x=>x[k]))),each=(head,inside,tail='')=>'<section class="subbox"><h3>'+head+'</h3><div class="group">'+inside+'</div><small>'+tail+'</small></section>';
$('morebox').innerHTML=each('分布区域',gselect('realm','大洲')+gselect('country','国家或地区')+gselect('p','中国省区')+sel('geo','分布资料',['中国资料','GBIF 汇总','种群来源','有分布资料','暂无资料'])+(allgeo.some(a=>a.sea)?gselect('sea','海域及相连河口'):sel('area','中国记录',['有中国记录','暂未收录中国记录']))+inp('place','地点检索','如 湛江、徐闻、洱海'),'同一条分布记录须满足全部地点条件。GBIF 汇总只提供国家或地区层级。海域仅按明确地点归类。')+
each('培养证据与试验条件',sel('special','繁殖、生产与应用',sorted(R.flatMap(r=>r.tgs)).filter(x=>x!=='失败记录'))+sel('src','证据来源',sorted(R.flatMap(r=>r.e.map(e=>e.src))))+sel('cond','已提取的条件',conditions.filter((q,i)=>R.some(r=>r.e.some(e=>e[condKeys[i]]))))+inp('feed','饵料检索','酵母、小球藻、米糠')+inp('searchEv','证据内检索','株系、温度、DOI')+sel('related','同属直接培养参考',['有同属参考','暂无同属参考']),'同组试验筛选条件须命中同一条证据。同属物种的培养结果只供参考。')+
each('图像、体尺与名称',sel('imageF','图像范围',['有配图','本次补图','实物照片','形态图版','历史图版','有图源','仅外链','暂无配图','暂无图源'])+sel('nameF','中文名称',['有资料中文名','暂译','暂缺中文名','有异名或旧名'])+(rot?sel('major','主要类群',sorted(R.map(r=>r.c)),'不限',true):sel('mode','生活水域（文献）',['浮游','沿岸带']))+inp('length','文献体长 ≤ μm','按原测量阶段',true)+(rot?inp('width','文献体宽 ≤ μm','如 100',true):inp('birth','初生体长 ≤ μm','如 400',true))+sel('size','体尺资料',['有体尺','有初生体尺','有初繁资料','有定量体宽'].filter(t=>rot||t!=='有定量体宽')),'体长、体宽采用研究报告的代表值或注明的范围下限。初生体、抱卵体、背甲及整虫的测量口径见详情。');
const quick=[['stage','有直接培养记录','直接培养'],['special','育苗试验','育苗试验'],['imageF','有配图','有图'],['country','中国','中国'],['p','广东省','广东'],['place','湛江','湛江'],['place','徐闻','徐闻'],['hab','半咸水','半咸水'],['hab','海水','海水'],['sea','南海','南海'],['imageF','本次补图','本次补图']];
$('quick').innerHTML='<span class="sub">快速筛选</span>'+quick.map(([k,val,t],i)=>'<button data-quick="'+i+'">'+t+'</button>').join('')+'<small class="hint">更多条件可按饵料、体尺及地区筛选</small>';
function linkTax(k){for(let x of ['f','g']){let el=$(x),old=el.value,arr=sorted(R.filter(r=>has(r.o,v('o'))&&(x==='f'||has(r.f,v('f')))).map(r=>r[x]));el.innerHTML=makeOptions(arr,'全部',true);el.value=arr.includes(old)?old:''}}
let cur=[],page=1,tab=false,step=12;
function geotest(a){
 return has(a.realm,v('realm'))&&has(a.country,v('country'))&&has(a.p,v('p'))&&has(a.sea,v('sea'))&&(!v('place')||a.text.includes(norm(v('place'))))&&(!v('geo')||v('geo')==='有分布资料'||v('geo')===a.type)
}
function evtest(e){
 const s=v('stage');return (!stages.includes(s)||s===e.stage||s==='失败记录'&&e.tags?.includes('失败记录'))&&(s!=='有直接培养记录'||(primary.includes(e.stage)&&e.exact))&&(!v('feed')||norm(e.f).includes(norm(v('feed'))))&&(!v('special')||e.tags?.includes(v('special')))&&has(e.src,v('src'))&&(!v('cond')||e[condKeys[conditions.indexOf(v('cond'))]])&&(!v('searchEv')||e.search.includes(norm(v('searchEv'))))&&(!v('width')||e.width<=Number(v('width')))&&(!v('length')||e.length<=Number(v('length')))
}
R.forEach(r=>r.e.forEach(e=>e.exact=e.orig===r.n));
function matches(r){
 const s=v('stage'),h=v('hab'),im=v('imageF'),nm=v('nameF'),z=v('size');
 if(!norm(v('q')).replace(/^#/,'').split(/\s+/).every(w=>r.terms.includes(w))||!has(r.o,v('o'))||!has(r.f,v('f'))||!has(r.g,v('g'))||!has(r.c,v('major')))return false;
 if(h&&(h==='未标注'?r.h.length:!r.h.includes(h)))return false;
 if(s==='尚未逐种核查'&&r.e.length||s==='有研究记录'&&!r.e.length||s==='有直接培养记录'&&!r.dmatch)return false;
 if(v('related')&&(v('related')==='有同属参考')!==!!r.others.length)return false;
 if(im&&!(im==='有配图'?r.inline:im==='本次补图'?r.newPic:im==='暂无配图'?!r.inline:im==='有图源'?r.pic.length:im==='仅外链'?r.pic.length&&!r.inline:im==='暂无图源'?!r.pic.length:r.pic.some(p=>isKind(p,im))))return false;
 r.img=r.pic.find(p=>imgs[p[0]]&&(!['实物照片','形态图版','历史图版'].includes(im)||isKind(p,im)))?.[0]||'';
 if(nm&&!(nm==='有资料中文名'?r.z.length&&!isTmp(r):nm==='暂译'?isTmp(r):nm==='有异名或旧名'?r.s.length:!r.z.length))return false;
 if(v('area')&&r.cn!==(v('area')==='有中国记录'))return false;
 if(!has(r.trait.mode,v('mode'))||v('birth')&&!(r.trait.birth&&+r.trait.birth<=+v('birth')||r.e.some(e=>e.length<=+v('birth')&&/初生|初孵/.test(e.measure))))return false;
 if(z&&!(z==='有体尺'?r.trait.orig||r.e.some(e=>e.measure):z==='有初生体尺'?r.trait.birth||r.e.some(e=>/初生|初孵/.test(e.measure)):z==='有定量体宽'?r.e.some(e=>e.width):r.trait.age||r.tgs.includes('首次繁殖')))return false;
 if(v('geo')==='暂无资料'){if(r.loc.length||geoKeys.some(k=>k!=='geo'&&v(k)))return false;r.hit=[]}else{r.hit=geoKeys.some(k=>v(k))?r.loc.filter(geotest):r.loc;if(!r.hit.length&&geoKeys.some(k=>v(k)))return false}
 r.ee=(evKeys.some(k=>v(k))||stages.includes(s)||s==='有直接培养记录')?r.e.filter(evtest):r.e;
 return r.ee.length||(!evKeys.some(k=>v(k))&&!stages.includes(s)&&s!=='有直接培养记录')
}
function refresh(){
 const method=$('sort').selectedIndex,Q=norm(v('q'));
 cur=R.filter(matches).sort((a,b)=>{let f=a.n.localeCompare(b.n),ev=b.quality-a.quality||b.e.length-a.e.length||b.inline-a.inline,rel=r=>Q&&[r.n,...r.z.map(x=>x[0]),r.id].some(x=>norm(x)===Q)?-1:0;
 return [rel(a)-rel(b)||a.pri-b.pri||ev,ev,b.inline-a.inline||ev,0,[a.o,a.f,a.g].join(' ').localeCompare([b.o,b.f,b.g].join(' ')),a.quality-b.quality||b.inline-a.inline][method]||f});
 page=1;let shown=Object.keys(filters).filter(k=>v(k)),adv=shown.filter(k=>$('morebox').contains($(k))).length;
 $('badges').innerHTML=shown.map(k=>'<button data-clear="'+k+'">'+filters[k]+' · '+esc(v(k))+' ×</button>').join('');
 $('more').textContent='更多条件'+(adv?' ('+adv+')':'')+($('morebox').hidden?' ＋':' −');document.querySelectorAll('[data-quick]').forEach((b,i)=>{let on=v(quick[i][0])===quick[i][1];b.classList.toggle('active',on);b.setAttribute('aria-pressed',on)});
 $('count').innerHTML='<strong>'+fmt(cur.length)+'</strong> 种 <span class="sub">　直接培养 '+cur.filter(x=>x.dmatch).length+' 种　·　有图 '+cur.filter(x=>x.inline).length+' 种</span>';
 paint()
}
function reset(){for(const k of Object.keys(filters))$(k).value='';$('sort').selectedIndex=0;linkTax();refresh()}
function set(k,value){$(k).value=value;if(['o','f'].includes(k))linkTax();refresh()}
function pageBar(){let n=Math.max(1,Math.ceil(cur.length/step));return '<button data-page="'+(page-1)+'" '+(page===1?'disabled':'')+' aria-label="上一页">‹</button><input aria-label="页码" inputmode="numeric" data-jump value="'+page+'"><span> / '+n+' 页</span><button data-page="'+(page+1)+'" '+(page>=n?'disabled':'')+' aria-label="下一页">›</button>'}
const srcName=r=>/^\d+$/.test(r.id)?'AphiaID '+r.id:r.id,mainEv=r=>r.ee?.[0]||r.e[0],tagFor=e=>e?pill(e.stage,(e.stage==='失败记录'||e.stage==='复合群记录'||e.stage==='转引培养'||!e.exact)?'gold':e.stage==='实验饲养'?'blue':'') :pill('尚未逐种核查','dim'),tagTax=r=>[r.o,r.f,r.g].map(n=>esc(tax(n))).join(' · '),hab=r=>(r.h.length?r.h:['生境待核']).map(t=>pill(t,'dim')).join(''),showGeo=r=>{let a=r.hit?.[0]||r.loc[0];return a?esc([a.country,a.p,a.l].filter(Boolean).join(' · '))+(r.ctr.length>1?' <span>等 '+r.ctr.length+' 个国家或地区</span>':''):'<span>尚未收录分布记录</span>'};
const isKind=(p,kind)=>!!imgs[p[0]]&&(kind==='实物照片'?!p[5]?.plate:kind==='历史图版'?!!p[5]?.hist:!!p[5]?.plate);
function thumb(r,p=r.img,tiny=false){if(!p||!imgs[p])return '';return '<button class="'+(tiny?'tiny':'thumb')+'" data-pic="'+p+'" data-sp="'+esc(r.id)+'" aria-label="查看 '+esc(r.n)+' 图片与署名"><img loading="lazy" alt="'+esc(r.n)+'" src="'+imgs[p]+'">'+(tiny?'':'<span>'+(r.pic.find(a=>a[0]===p)?.[5]?.hist?'历史图 ':r.pic.find(a=>a[0]===p)?.[5]?.plate?'图版 ':'⤢ ')+(r.inline>1?(1+r.pic.filter(x=>imgs[x[0]]).findIndex(x=>x[0]===p))+' / '+r.inline:'看图')+'</span>')+'</button>'}
function note(r){
 let e=mainEv(r),a=norm(v('q'))&&r.s.find(s=>norm(s).includes(norm(v('q'))));
 if(a)return '<b>命中旧名</b><i>'+esc(a)+'</i>　'+esc(e?.note||'可在详情中核对名称和原始编号。');
 if(e)return '<b>'+(!e.exact?'旧名记录':e.stage==='转引培养'?'文献线索':e.stage==='株系鉴定'?'株系资料':'研究记录')+'</b>'+esc(e.note);
 if(r.n==='Lecane zhanjiangensis')return '<b>湛江记录</b>2019 年原始描述记录于湛江 Shimenhe 河口的半咸水潮间带。';
 if(r.trait.birth)return '<b>生活史</b>历史文献汇总的初生体长为 '+r.trait.birth+' μm，初次繁殖体长为 '+r.trait.mat+' μm。';
 return '<b>命名信息</b>'+esc(r.a||'待补充')+'。'+(r.others.length?'同属另有 '+r.others.length+' 种收录直接培养记录，可查阅对照。':r.s.length?'关联名称包含 <i>'+esc(r.s[0])+'</i>。':'培养记录待核查。')
}
function nameBlock(r){let z=cn(r);return '<h3>'+(z?esc(z)+(isTmp(r)?' <small class="light">暂译</small>':''):'<i>'+esc(r.n)+'</i>')+'</h3>'+(z?'<i class="sci">'+esc(r.n)+'</i>':'<div class="author">'+esc(r.a)+'</div>')}
function card(r){let e=mainEv(r),extra=r.tgs.includes('育苗试验')?'育苗试验':r.tgs.includes('多代记录')?'多代记录':r.tgs.includes('株系')?'株系资料':'';
 return '<article><div class="line"><div class="tags">'+tagFor(e)+(extra?pill(extra,'blue'):'')+'</div><span class="pid">'+esc(srcName(r))+'</span></div><div class="identity"><div class="who">'+nameBlock(r)+'<div class="tax">'+tagTax(r)+'</div><div class="tags">'+hab(r)+'</div></div>'+thumb(r)+'</div><div class="geotext"><b>分布</b>'+showGeo(r)+'</div><div class="note"><p>'+note(r)+'</p></div><div class="foot"><small>关联名称 '+r.s.length+'　·　证据 '+r.e.length+(r.pic.length?'　·　图源 '+r.pic.length:'')+'</small><button class="text" data-open="'+esc(r.id)+'" aria-haspopup="dialog" aria-label="'+esc(caption(r))+' 详情与出处">详情与出处 →</button></div></article>'
}
function table(rows){return '<div class="tablebox"><table><thead><tr>'+['图像','物种','目 · 科 · 属','生境','证据','分布资料','详情'].map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr><td>'+thumb(r,r.img,true)+'</td><td>'+esc(cn(r))+(cn(r)&&isTmp(r)?'（暂译）':'')+'<br><i>'+esc(r.n)+'</i><br><small>'+esc(srcName(r))+'</small></td><td>'+tagTax(r)+'</td><td>'+hab(r)+'</td><td>'+tagFor(mainEv(r))+' '+r.e.length+'</td><td>'+showGeo(r)+'</td><td><button class="text" data-open="'+esc(r.id)+'">查看 →</button></td></tr>').join('')+'</tbody></table></div>'}
function paint(){
 step=tab?30:12;page=Math.min(Math.max(1,page),Math.max(1,Math.ceil(cur.length/step)));let part=cur.slice((page-1)*step,page*step);
 $('toggle').textContent=tab?'卡片视图':'表格视图';$('list').className=tab?'':'grid';$('list').innerHTML=!cur.length?'<div class="empty box"><h3>没有符合这些条件的已收录条目</h3><p>资料可能尚未覆盖，不能据此判定当地无分布或无法培养。</p><button data-all>清空条件</button> <button data-lex>查找其他名称</button></div>':tab?table(part):part.map(card).join('');
 $('p1').innerHTML=$('p2').innerHTML=cur.length?pageBar():''
}
const modal=(t,html)=>{let el=$('dialog');$('dtitle').textContent=t;$('inside').innerHTML=html;if(!el.open)el.showModal();el.scrollTop=0};
const licenseUrl=p=>p[5]?p[5].licurl:(!p[1]?'':p[1]==='cc0'?'https://creativecommons.org/publicdomain/zero/1.0/':'https://creativecommons.org/licenses/'+p[1].slice(3)+'/4.0/'),
photoURL=p=>p[5]?.source||'https://www.inaturalist.org/photos/'+p[0],
extraURL=p=>p[5]?p[3]:(p[3]||'https://www.inaturalist.org/taxa/'+p[4]),
licenseText=p=>p[5]?(p[1]==='PD'||p[1]==='Public domain'?'公版作品':p[1]):(p[1]?p[1].toUpperCase().replace('CC-','CC ')+(p[1]==='cc0'?' 1.0':' 4.0'):'许可待核');
function credit(p){
 const a=p[5],more=extraURL(p),src=a?.title||'iNaturalist',lab=a?.type||(imgs[p[0]]?'观察图':'外部链接');
 return '<div class="photometa"><p>'+pill(lab,a?.hist?'gold':a?.plate?'blue':'')+' '+esc(a?.caption||'')+'</p><p>'+esc(src)+'</p><p>'+esc(p[2])+'　'+link(licenseUrl(p),licenseText(p))+'</p><p>'+link(photoURL(p),'原始图源')+(more?'　'+link(more,!a?(p[3]?'观察记录':'物种页'):src==='iNaturalist'?'观察记录':'相关记录'):'')+'</p></div>';
}
function picture(r,id){
 let p=r.pic.find(y=>y[0]===id);
 $('ptitle').textContent=(cn(r)?cn(r)+' · ':'')+r.n;
 $('pic').innerHTML='<img alt="'+esc(r.n)+'" src="originals/p'+id+'.webp">'+credit(p)+'<small>图像按来源鉴定收录。株系和龄期可能与培养记录不同。网页展示图经缩放与转码，图版节选见图注。</small><div class="row" style="justify-content:center;margin-top:10px">'+r.pic.filter(x=>imgs[x[0]]).map((x,i)=>'<button class="'+(id===x[0]?'active':'')+'" data-pic="'+x[0]+'" data-sp="'+esc(r.id)+'">图 '+(i+1)+'</button>').join('')+'</div>';
 if(!$('photo').open)$('photo').showModal();$('photo').scrollTop=0;const im=$('pic').querySelector('img');im.title='点击放大或还原';im.onclick=()=>im.classList.toggle('expanded')
}
function evBox(e){return '<div class="ev"><div class="tags">'+tagFor(e)+pill(e.src,'dim')+(e.tags||[]).map(x=>pill(x,'blue')).join('')+'</div>'+(!e.exact?'<p class="alert">按旧名 <i>'+esc(e.orig)+'</i> 关联。物种归属待复核。</p>':'')+'<p>'+esc(e.note)+'</p><div class="kv">'+Object.entries(Efields).map(([k,t])=>field(t,esc(e[k]))).join('')+field('报告体长',e.length?esc(e.length)+' μm':'')+field('报告体宽',e.width?esc(e.width)+' μm':'')+'</div>'+link(e.u,e.t)+'</div>'}
const dg=(heads,rows)=>'<div class="scroller"><table><thead><tr>'+heads.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
function detail(r){
 const list=r.loc,ev=r.e,peers=r.others,ta=r.trait;
 const photo=r.pic.map(p=>'<div>'+(imgs[p[0]]?thumb(r,p[0]):pill('仅保留图源','dim'))+credit(p)+'</div>').join('');
 let line=(k)=>link(hi[k]?.[2],hi[k]?.[0]||(T[k]?T[k]+'（检索用）':''))+' <i>'+esc(k)+'</i>';
 let body='<p class="topref"><i>'+esc(r.n)+'</i> <small>'+esc(r.a)+'</small></p><div class="tags">'+hab(r)+tagFor(r.e[0])+'</div>';
 body+='<div class="navx">'+[['evv','培养与应用 '+ev.length],['phy','体尺资料'],['dis','分布 '+list.length],['px','图源 '+r.pic.length],['nms','名称与分类']].map(([id,t])=>'<button data-anchor="'+id+'">'+t+'</button>').join('')+'</div>';
 body+='<div class="kv">'+field('分类编号',link(r.u,srcName(r)))+field('分类路径',tagTax(r))+field('地理记录',showGeo(r))+'</div>';
 body+='<div id="evv">'+sect('培养与应用证据')+(ev.length?'<small>保留研究原单位。点击每条记录底部的文献可查原始出处。'+(r.ee?.length&&r.ee?.length!==ev.length?' 当前条件命中的证据优先展示。':'')+'</small>':'<p>尚未完成该种的培养文献核查，现有信息无法判断能否人工培养。</p>');
 body+=uniq([...(r.ee||[]),...ev]).map(evBox).join('');
 if(peers.length)body+='<details><summary>同属的直接培养记录 · '+peers.length+' 种</summary><div class="navx">'+peers.map(p=>'<button data-open="'+esc(p.id)+'">'+esc(caption(p))+'</button>').join('')+'</div><small>同属研究可提供试验线索，不计入当前物种的培养证据。</small></details>';
 body+='</div><div id="phy">'+sect('体尺与生活史');
 let mm=ev.filter(e=>e.measure);
 if(mm.length)body+=dg(['研究材料与口径','体长 / μm','体宽 / μm','来源'],mm.map(e=>[esc(e.measure),esc(e.length||'—'),esc(e.width||'—'),link(e.u,'原文')]));
 if(ta.orig)body+='<div class="kv">'+Object.entries(traitF).map(([k,t])=>field(t,esc(ta[k]))).join('')+'</div><p>'+link(lynch,'Lynch（1980）表 1，原名 '+ta.orig)+'</p><small>历史汇编。初生和初繁体长为低值汇总，最大体长为高值汇总，由 mm 换算为 μm。初繁日龄按 20 ℃ 记录。窝卵数与实际产仔量不同，不可直接互换。</small>';
 if(!ta.orig&&!mm.length)body+='<p>尚未提取可单独筛选的体尺。部分描述见上方研究记录。</p>';
 body+='</div><div id="dis">'+sect('分布与种群来源')+'<p class="sub">每行代表一条资料或一个国家与物种的汇总，不能作为独立采样次数。'+(list.length?'当前已收录 '+r.ctr.length+' 个国家或地区。':'暂无可核对的分布资料。')+'</p>';
 if(list.length)body+=dg(['地区','地点','资料依据'],uniq([...(r.hit||[]),...list]).map(a=>[esc([a.realm,a.country].join(' · ')),esc([a.p,a.l].filter(Boolean).join(' ')||'—'),link(a.u,a.t)+(a.n!==r.n?'<br><small>原名 '+esc(a.n)+'</small>':'')]));
 body+='</div><div id="px">'+sect('图像与署名')+(photo?'<div class="gal">'+photo+'</div><small>图片按图源鉴定收录，未逐一重新鉴定。请结合图中比例尺和原文图注使用。历史图版按原名或对应异名收录，分类界定可能已有变化。</small>':'本版暂无种级图片。')+'</div>';
 body+='<div id="nms">'+sect('名称与分类出处')+'<div class="kv">'+field('接受名',link(r.u,r.n+' '+r.a))+field('目',line(r.o))+field('科',line(r.f))+field('属',line(r.g))+field('中文名',r.z.map(z=>esc(z[0])+'　'+link(z[2],z[1])+(z[3]!==r.n?' · 原名 '+esc(z[3]):'')).join('<br>')||'尚未核定')+field('关联名称',r.s.map(s=>'<i>'+esc(s)+'</i>').join('、')||'暂无')+field('亚属写法',r.duplicate?link(r.duplicate[1],r.duplicate[2]+' · '+r.duplicate[0]):'')+'</div></div><p class="sub">生境按来源标记，可有多个类型。野外分布、生境以及试验温盐条件不能互相替代。</p>';
 modal(caption(r)+(isTmp(r)&&cn(r)?'（暂译）':'')+' · 物种详情',body)
}
function openLex(){
 modal('名称索引与分类对照','<div class="row"><select id="lk" aria-label="名称类型"><option>接受名与异名</option><option>目科属对照</option>'+(issues.length?'<option>疑难名称（346 条）</option>':'')+'</select><input id="lq" placeholder="搜索名称或编号" aria-label="名称索引检索"></div><div id="lexdata"></div>');
 function draw(){
 let q=norm(v('lq')),i=$('lk').selectedIndex,rows=[],h=[],desc='';
 if(i===2){desc='FADA 标为 species inquirenda 的名称记录，不计入主库。重名记录按命名人区分。';h=['原名','命名人','FADA 号'];rows=issues.filter(x=>norm([x.n,x.a,x.id].join(' ')).includes(q)).map(x=>['<i>'+esc(x.n)+'</i>',esc(x.a),esc(x.id)])}
 else if(i===1){desc='未标注正式出处的高阶中文名仅作检索辅助。';h=['阶元','拉丁名','中文名','依据'];for(let k of ['o','f','g'])for(let x of sorted(R.map(r=>r[k])))if(norm(keyText(x)).includes(q))rows.push([{o:'目',f:'科',g:'属'}[k],'<i>'+esc(x)+'</i>',esc(T[x]||'—'),hi[x]?link(hi[x][2],hi[x][1]):T[x]?'检索用名':'—'])}
 else{desc='点击接受名打开详情。历史名称和拼写变体用于文献检索。';h=['接受名','中文名','旧名或其他写法','编号'];rows=R.filter(x=>x.terms.includes(q)).map(x=>['<button class="text" data-open="'+esc(x.id)+'"><i>'+esc(x.n)+'</i></button>',esc(cn(x))+(cn(x)&&isTmp(x)?'（暂译）':''),esc(x.s.join('、')||'—'),esc(x.id)])}
 $('lexdata').innerHTML='<p>'+desc+'</p><p><b>'+fmt(rows.length)+'</b> 条记录'+(rows.length>200?'，展示前 200 条，可继续检索或导出。':'')+'</p>'+dg(h,rows.slice(0,200))
 }
 $('lk').onchange=draw;$('lq').oninput=draw;draw()
}
function guide(){
 const ref=(s,u)=>link(u,s);
 modal('收录范围与证据判据',sect('名录范围 · 2026 年 12 月 26 日')+'<p>'+(rot?'以 '+ref('Rotifer World Catalog','https://rotifera.aphia.org/')+' 的 2,050 个种级接受名为起点。同一双名、命名人和年份的带亚属与不带亚属写法共 3 对，按物种合并，保留全部原编号。不含棘头动物。':'按传统枝角类四目收录。'+ref('FADA 全球淡水名录','https://www.gbif.org/dataset/129c526a-554f-445d-8714-a8ce76e06c9e')+' 中 346 条疑难名称单列备查。再对照 WoRMS、Catalogue of Life、GBIF 与新种描述。')+' 共 '+fmt(S.num)+' 个条目。未标为灭绝的名录条目仍可能存在分类争议。</p>'+
 sect('如何理解数字')+'<p>研究记录覆盖 '+S.withEv+' 种、'+S.ev+' 条，含培养、失败、复合群、株系鉴定、育苗研究及综述线索。直接培养收录 '+S.culture+' 种，要求有以当前物种学名报道的实验饲养、种群增殖、批量培养或连续维持记录。按原文鉴定收录，非逐株分子复核。</p><p>列入直接培养不代表稳定量产。失败只描述相应试验组合。仅有旧名、复合群或综述记录时，保留其证据层级。体长和体宽以 μm 为单位，密度和收获量保留原单位。个体浓度、总产量与湿重不能混比。</p>'+
 sect('地理资料与中文名称')+'<p>中国资料综合'+ref('中国生物物种名录','http://www.sp2000.org.cn/browse/browse_taxa')+'、历史志书、标本目录和地方调查。中文名保留原名录用字，蚤与溞可互搜。暂译不计入已有资料的 '+S.zh+' 种。省级名录不向下推定市县，历史鉴定与异名需按详情核对。</p><p>全球记录按接受双名精确关联 '+ref('GBIF','https://www.gbif.org/occurrence/search')+'，检索日为 2026 年 12 月 26 日。筛选出现、带坐标、无地理质量警示的记录，按物种与区域汇总 '+fmt(S.world)+' 项。仍可能包含误鉴定、人工记录或重复观测。点击汇总链接可复查动态来源，记录数可能变化。南海筛选包括香港海域、相关海湾、珠江口湿地和徐闻东部海域，河口种不一定是海水种。</p>'+
 sect('参考图片')+'<p>共 '+fmt(S.pictured)+' 种配有 '+fmt(S.imgs)+' 张图，较 V1 新补齐 '+fmt(S.added)+' 个原缺图物种。其中有实物照片的物种共 '+S.real+' 种，有形态图版的物种共 '+S.art+' 种，两者可能重叠。可在「更多条件」按图像范围筛选。</p><p>来源包括原始论文、历史图鉴、馆藏标本、GBIF、iNaturalist、Wikimedia Commons 和 Zenodo。每图均提供署名与出处，点击缩略图可查看。展示图经过缩放或格式转换，节选原图的情况见图注。历史线描、局部结构、种复合群及旧名资料适合作形态参考，请结合原始文献核对。</p><p>站内配图范围包括公版、CC0、CC BY 及 CC BY-SA。图像沿用各自许可，图版中的文字与比例尺以原图为准。仅提供外部链接的图片请前往原出处查阅。转用请核对原始图源与署名要求。点击「导出数据」可导出图片出处表。</p>'+
 '<details><summary>查看分类底表、数据版本与原始统计</summary><p class="sub">下列数字为来源快照，物种库归并口径以上方说明为准。</p>'+notes.split('\n').map(x=>'<p>'+esc(x)+'</p>').join('')+'</details>')
}
function csv(name,heads,rows){
 const cell=t=>{let x=String(t??'');if(/^\s*[=+@-]/.test(x))x="'"+x;return '"'+x.replace(/"/g,'""')+'"'};
 const blob=new Blob(['\uFEFF'+[heads,...rows].map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8;'}),a=document.createElement('a');
 a.href=URL.createObjectURL(blob);a.download='全球'+group+'物种库_'+name+'_V2.1.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),20000);$('done').textContent='已生成「'+name+'」，共 '+fmt(rows.length)+' 行数据。若未下载，请在浏览器中打开 HTML 后再试。'
}
function outputs(){
 const columns=['物种编号','接受名','中文名','中文依据','中文出处'],base=r=>[r.id,r.n,...(r.z[0]||['','','']).slice(0,3)];
 const files=[
 ['物种名录',['命名人','目','科','属','生境','旧名或其他写法','直接培养','专题证据数','配图数','分类出处','其他编号'],r=>[[r.a,r.o,r.f,r.g,r.h.join(' | '),r.s.join(' | '),r.dmatch?'有':'本版暂未录入',r.e.length,r.inline,r.u,r.duplicate?.[0]]]],
 ['培养与应用证据',['原文对应名','记录类型','来源类型','标签','研究记录','出处','来源链接'],r=>r.ee.map(e=>[e.orig,e.stage,e.src,e.tags?.join(' | '),e.note,e.t,e.u])],
 ['培养条件',['原文对应名','记录类型','来源类型',...Object.values(Efields),'报告体长 μm','报告体宽 μm','研究记录','出处','来源链接'],r=>r.ee.filter(e=>Object.keys(Efields).some(k=>e[k])).map(e=>[e.orig,e.stage,e.src,...Object.keys(Efields).map(k=>e[k]),e.length,e.width,e.note,e.t,e.u])],
 ['地理分布',['资料原名','大洲','国家或地区','省区','地点','海域','资料类型','GBIF汇总条数','出处','来源链接'],r=>r.hit.map(a=>[a.n,a.realm,a.country,a.p,a.l,a.sea,a.type,a.num,a.t,a.u])],
 ['图片出处',['来源','图源地址','署名','许可标记','许可链接','站内配图','相关链接','图像类型','图注','本次补齐物种','网页处理'],r=>r.pic.map(p=>[p[5]?.title||'iNaturalist',photoURL(p),p[2],licenseText(p),licenseUrl(p),imgs[p[0]]?'是':'否',extraURL(p),p[5]?.type||(imgs[p[0]]?'观察图':'外部链接'),p[5]?.caption||'',r.newPic?'是':'否',imgs[p[0]]?'缩放或转码，分图见图注':''])],
 ['体尺与生活史',['资料原名','测量口径','报告体长 μm','报告体宽 μm',...Object.values(traitF),'说明','来源链接'],r=>[...r.ee.filter(e=>e.measure).map(e=>[e.orig,e.measure,e.length,e.width,...Object.keys(traitF).map(()=>''),e.note,e.u]),...(r.trait.orig?[[r.trait.orig,'Lynch（1980）表 1 历史汇编','','',...Object.keys(traitF).map(k=>r.trait[k]),'初生、初繁为低值汇总，最大体长为高值汇总。初繁日龄按 20 ℃ 文献。',lynch]]:[])]],
 ['名称对照',['对应中文名','类型或资料依据','原名或旧名','链接'],r=>[...r.z.map(z=>[z[0],z[1],z[3],z[2]]),...r.s.map(n=>['','关联名称',n,r.u])]]
 ];
 let results=files.map(([name,head,fn])=>[name,[...columns,...head],cur.flatMap(r=>fn(r).map(row=>[...base(r),...row]))]);
 if(issues.length)results.push(['全部疑难名称',['FADA 编号','原名','命名人','状态'],issues.map(r=>[r.id,r.n,r.a,'species inquirenda'])]);
 modal('导出数据','<p>当前筛选命中 <b>'+fmt(cur.length)+'</b> 种。导出覆盖全部结果页，分布与证据表只包含命中相应条件的记录。'+(issues.length?'疑难名称独立于主库筛选。':'')+'</p><div class="modes">'+results.map(([name,h,rows],i)=>'<button data-file="'+i+'" '+(!rows.length?'disabled':'')+'>'+name+'<small>CSV　·　'+fmt(rows.length)+' 行</small></button>').join('')+'</div><p id="done" role="status" class="sub">UTF-8 编码，可直接用电子表格软件打开。</p>');
 document.querySelectorAll('[data-file]').forEach(b=>b.onclick=()=>csv(...results[+b.dataset.file]))
}
function go(n){page=Number.isFinite(n)?Math.round(n):1;paint();if($('results').getBoundingClientRect().top<0)$('results').scrollIntoView()}
document.addEventListener('click',e=>{
 let b=e.target.closest('button');
 if(!b){
  const card=e.target.closest('#list > article');
  if(!card||e.defaultPrevented||e.target.closest('a,input,select,textarea,label,summary,[contenteditable],[role="button"],[role="link"]'))return;
  const selected=window.getSelection();
  if(selected&&!selected.isCollapsed&&selected.containsNode(card,true))return;
  b=card.querySelector('.foot button[data-open]');
  if(!b)return;
 }
 let a=b.dataset;
 if(a.close)$(a.close).close();else if(a.open)detail(byId.get(a.open));else if(a.pic)picture(byId.get(a.sp),a.pic);
 else if(a.anchor)$('dialog').scrollTop+=$(a.anchor).getBoundingClientRect().top-$('dialog').getBoundingClientRect().top-70;
 else if(a.page)go(+a.page);else if(a.quick!==undefined){let [k,t]=quick[+a.quick];set(k,v(k)===t?'':t)}
 else if(a.clear)set(a.clear,'');else if(a.all!==undefined)reset();else if(a.lex!==undefined)openLex()
});
document.addEventListener('change',e=>{if(e.target.hasAttribute('data-jump'))go(parseInt(e.target.value))});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.hasAttribute('data-jump'))go(parseInt(e.target.value))});
for(let k of Object.keys(filters)){let el=$(k);el.addEventListener(el.tagName==='SELECT'?'change':'input',()=>{if(k==='o'||k==='f')linkTax();refresh()})}
$('more').onclick=()=>{let m=$('morebox');m.hidden=!m.hidden;$('more').setAttribute('aria-expanded',String(!m.hidden));refresh()};
$('lang').onchange=()=>{for(const [k,[a,t,tax]] of Object.entries(opts))if(tax){let Old=v(k);$(k).innerHTML=makeOptions(a,t,true);$(k).value=Old}linkTax();refresh()};
$('reset').onclick=reset;$('help').onclick=$('sources').onclick=guide;$('lex').onclick=openLex;$('export').onclick=outputs;$('up').onclick=()=>scrollTo(0,0);$('sort').onchange=refresh;$('toggle').onclick=()=>{tab=!tab;page=1;paint()};
for(const d of [$('dialog'),$('photo')])d.addEventListener('click',e=>{if(e.target===d){const q=d.getBoundingClientRect();if(e.clientX<q.left||e.clientX>q.right||e.clientY<q.top||e.clientY>q.bottom)d.close()}});
refresh()
if(parent!==window&&location.origin!=='null'){
 window.addEventListener('message',e=>{
  if(e.source!==parent||e.origin!==location.origin||e.data?.type!=='atlas:open-record')return
  const record=byId.get(e.data.id)
  if(record)detail(record)
  else $('dialog').close()
 })
 parent.postMessage('atlas:catalogue-ready',location.origin)
}
}
loadSpecies().catch(err=>{
 console.error(err)
 const list=document.getElementById('list')
 list.innerHTML='<div class="box">暂时无法加载物种名录。<button type="button">重新加载</button></div>'
 list.querySelector('button').onclick=()=>location.reload()
})
