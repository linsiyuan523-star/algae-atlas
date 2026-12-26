const cmpEn={
 types:['Other ochrophytes','Other groups','Prasinodermophyta','Haptophytes','Unresolved','Pelagophytes','Dinoflagellates','Eustigmatophytes','Diatoms','Dictyochophytes','Red algae','Green algae','Chlorarachniophytes','Brown algae','Chrysophytes','Raphidophytes','Streptophyte algae','Cryptophytes','Yellow-green algae'],
 places:['Yunnan','South China Sea (offshore)','Taiwan','Jilin','Anhui','Shandong','Guangdong','Guangxi','Jiangsu','Henan','Zhejiang','Hainan','Hubei','Hunan','Fujian','Guangdong–Guangxi waters','Liaoning'],
 zones:['Asia','North America','Antarctica','South America','Oceania','Europe','Africa']
}
const areaTitles=[['中国重复检出','Repeated in China'],['跨洲重复检出','Multiple continents'],['中国及跨洲重复检出','Both criteria']]
const areaDetails=[
 ['同一地区至少两个不同文库检出。','Detected in at least two libraries within the same city, water body or sampling area in China.'],
 ['至少两个大洲各有检出记录。','Recorded on at least two continents.'],
 ['同时满足前两项条件，已分别计入前两项。','A subset of both preceding groups, counted within each.']
]
const wetNames=[['淡水','Freshwater'],['咸水','Saline'],['盐度未知','Salinity unknown']]
const setCleanScope=(scope=0)=>({scope,typ:-1,zone:-1,prov:-1,wet:-1})
let sel=setCleanScope()
const optionsDb=src=>lang?cmpEn[src]:summaryDB[src]
const rangeSelect=()=>`<div class="scopes" role="group" aria-label="${c('检出范围','Detection scope')}">${areaTitles.map((a,i)=>`<button data-scope="${i}" aria-pressed="${i===sel.scope}"><span class="split"><strong>${t(a)}</strong><b>${fmt(summaryDB.summary[i+1])}</b></span><span>${t(areaDetails[i])}</span></button>`).join('')}</div>`
const searchScope=()=>`<div class="scopePicker flex">${pick('typ',c('全部类群','All groups'),optionsDb('types'),sel.typ,'scopepick')}${sel.scope===1?'':pick('prov',c('全部中国地区','All Chinese regions'),optionsDb('places'),sel.prov,'scopepick')+pick('wet',c('全部水体','All waters'),wetNames,sel.wet,'scopepick')}${sel.scope===0?'':pick('zone',c('全部大洲','All continents'),optionsDb('zones'),sel.zone,'scopepick')}${resetFilter('resetScope')}</div>`
function tallyDb({scope,typ,zone,prov,wet}){
 const groups=Array(summaryDB.types.length).fill(0),reg=Array(scope===1?summaryDB.zones.length:summaryDB.places.length).fill(0)
 let count=0
 for(const [g,mask,ps,n] of summaryDB.rows){
  if(typ>=0&&typ!==g)continue
  if(scope!==0&&(!(mask&(mask-1))||(zone>=0&&!(mask&(1<<zone)))))continue
  let valid
  if(scope!==1){
   valid=ps.filter(v=>(prov<0||Math.floor(v/3)===prov)&&(wet<0||v%3===wet))
   if(!valid.length)continue
  }
  count+=n;groups[g]+=n
  if(scope===1){for(let b=0;b<reg.length;b++)if(mask&(1<<b))reg[b]+=n}
  else for(const b of new Set(valid.map(v=>Math.floor(v/3))))reg[b]+=n
 }
 return {count,groups,reg}
}
const scopeOrder=arr=>arr.map((v,i)=>[i,v]).filter(a=>a[1]>0).sort((a,b)=>b[1]-a[1]||a[0]-b[0])
function chartDb(title,values,field,names){
 const order=scopeOrder(values)
 return `<div class="barPane"><div class="split"><h3>${title}</h3><small>${c('候选序列数','Candidates')}</small></div>${order.map(([i,n])=>`<button class="bRow" data-bfield="${field}" data-bnum="${i}" aria-pressed="${sel[field]===i}"><span>${names[i]}</span><span class="bPath"><i style="width:${(n/order[0][1]*100).toFixed(2)}%"></i></span><b>${fmt(n)}</b></button>`).join('')}</div>`
}
function scopeList(){
 const {count,groups,reg}=tallyDb(sel),world=sel.scope===1
 if(!count)return `<div class="nores" role="status"><h2>${c('当前组合没有匹配记录','No matching records')}</h2><p>${c('这仅表示在本次汇总中未找到记录。试试放宽地区或水体条件。','Try broadening the region or habitat. This summary cannot establish absence.')}</p>${resetFilter('resetScope')}</div>`
 return `<div class="scopeCount split"><div role="status"><span>${t(areaTitles[sel.scope])}</span> <b>${fmt(count)}</b> ${c('个候选序列型','candidates')}</div><small>${c('点击图中条目筛选，再次点击取消。地区之间有重叠。','Click a bar to filter or click again to clear it. Regional counts overlap.')}</small></div>
 <div class="chartsDb">${chartDb(c('类群分布','Taxonomic groups'),groups,'typ',optionsDb('types'))}${chartDb(world?c('涉及大洲','Continents represented'):c('中国检出地区','Regions in China'),reg,world?'zone':'prov',optionsDb(world?'zones':'places'))}</div>`
}
function scopeNotes(){
 return `<details class="criteria"><summary>${c('如何理解这些数字？查看判据和数据来源','How to read these counts · Criteria and sources')}</summary><div class="detailText">
 <p>${c('候选库主选集按 18S rRNA 基因 V4 区的可比片段筛选。在已核查的参考记录中，尚未找到相应的培养株序列。数据库覆盖有限，不能据此断言全球从未培养过这些微藻。一个序列型也未必对应一个独立物种。','The primary set uses comparable 18S rRNA gene V4 regions. The references screened did not yield a corresponding cultured-strain sequence. Reference coverage is incomplete and each sequence type need not be a distinct species.')}</p>
 <p>${c('中国检出地区按城市、具名海域、湖泊或采样区域归并。同一区域的不同文库可以来自同一天。不同区域的单次记录不能合并充作同一区域的重复检出。水体类型沿用样品环境分组，咸水含半咸水。跨洲筛选会显示入选序列涉及的全部大洲。地区统计可重复计入同一条序列，不能直接相加。','Chinese regions are defined by cities, named seas, lakes or survey areas. Libraries may come from the same day, but single detections from different areas are not pooled. Water types use habitat annotations. Saline includes brackish water. The continental chart shows every continent represented by the selected sequences, so the bars may overlap.')}</p>
 <p>${c('数据取自团队整理的《微藻候选库》V4 Compact 12 全球扩充版主选集，含南海水体转录本。点击“候选库”可逐条查阅与导出序列、采样证据及培养记录核查结果。相关公共数据可参阅','Figures are aggregated from the primary set of the team’s V4 Compact 12 global candidate catalogue, including South China Sea water transcripts. Open the catalogue to view individual sequences, sampling evidence and screening results. Related public data include ')} ${ext('https://zenodo.org/records/21106507','metaPR²')} ${c('与','and')} ${ext('https://zenodo.org/records/7804946','EukBank')}${c('。','.')}</p></div></details>`
}
function unPage(){
 const locale=c('zh','en')
 const label=c('候选库','Catalogue')
 const charts=c('统计图表','Charts')
 return `<section class="candidateSite"><h1 class="catalogHeading">${nameOf(page)}</h1>
 <div class="candidateNav wrap split">${resourceTabs()}
 <button type="button" class="candidateSwitch flex" data-action="switchCatalogue" aria-expanded="false" aria-controls="candidateCharts">${icon('grid')}<span>${charts}</span></button></div>
 <iframe class="candidateFrame" src="${cataloguePath}?lang=${locale}" title="${nameOf(page)} · ${label}" referrerpolicy="same-origin"></iframe>
 <div id="candidateCharts" class="wrap explore" hidden><div class="exploreTop split"><div><b>${c('检出范围','Detection scope')}</b><span>${c('主选集共 7,297 个候选序列型，三个范围有重叠。','7,297 primary candidates. The three scopes overlap.')}</span></div><small>V4 Compact 12</small></div><div id="scopeBar">${rangeSelect()}${searchScope()}</div><div id="scopeList">${scopeList()}</div>${scopeNotes()}</div></section>`
}
routes.uncultured=unPage
function reloadScope(){el('scopeBar').innerHTML=rangeSelect()+searchScope();el('scopeList').innerHTML=scopeList()}
function resourceClick(d){
 if(d.action==='switchCatalogue'){
  const charts=el('candidateCharts'),control=$('.candidateSwitch')
  charts.hidden=!charts.hidden
  $('.candidateFrame').hidden=!charts.hidden
  control.setAttribute('aria-expanded',String(!charts.hidden))
  control.querySelector('span').textContent=charts.hidden?c('统计图表','Charts'):c('候选库','Catalogue')
  window.scrollTo({top:0,behavior:'instant'})
  return true
 }
 if(d.action==='resetStrain'){strainFilter=cleanStr();el('strainBar').innerHTML=strainQuery();el('strainList').innerHTML=strainList();focusOn('#strainQ');return true}
 if(d.scope!=null||d.action==='resetScope'){sel=setCleanScope(d.scope!=null?+d.scope:sel.scope);reloadScope();focusOn('.scopes [aria-pressed=true]');return true}
 if(d.bfield){const k=d.bfield;sel[k]=sel[k]===+d.bnum?-1:+d.bnum;reloadScope();focusOn('[data-scopepick="'+k+'"]');$('#scopeBar').scrollIntoView({block:'nearest'});return true}
 return false
}
function resourceChange(input){
 const d=input.dataset
 if(d.strain){strainFilter[d.strain]=+input.value;el('strainList').innerHTML=strainList();return true}
 if(d.scopepick){sel[d.scopepick]=+input.value;el('scopeList').innerHTML=scopeList();return true}
 return false
}
