const navresources=['团队资源','Team resources']
const resKeys=['collection','uncultured','feeds']
const resourceName=k=>k==='resources'?c('资源总览','Overview'):k==='feeds'?c('生物饵料','Live feeds'):nameOf(k)
const dropNav=(k,title,items)=>`<div class="drop"><button aria-expanded="false" aria-controls="sub${k}" data-action="dropdown" data-nav="${k}">${title}${icon('down')}</button><div class="drops" id="sub${k}" hidden>${items.map(([key,name])=>btn(key,name||nameOf(key))).join('')}</div></div>`
Object.assign(labels,{
 resources:navresources,
 copepods:['全球桡足类物种库','Global copepod catalogue'],
 rotifers:['全球轮虫物种库','Global rotifer catalogue'],
 cladocerans:['全球枝角类物种库','Global cladoceran catalogue'],
 collection:['团队藻种资源库','Team strain collection'],uncultured:['全球仍未人工培养的微藻','Microalgae yet to be cultured'],simulations:['交互式实验','Interactive experiments'],
 gdou406:['GDOU-406','GDOU-406'],conticribra:['威氏海链藻','Conticribra weissflogii'],borgei:['波吉卵囊藻','Oocystis borgei'],chluse:['小球藻','Chlorella']
})
const fmt=v=>v.toLocaleString('en-US')
const feedKeys=Object.keys(feedPaths)
const resourceTabs=()=>`<nav class="resourcesNav wrap flex" aria-label="${t(navresources)}">${['resources',...resKeys].map(k=>`<button data-open="${k}" ${page===k||feedKeys.includes(page)&&k==='feeds'?'aria-current="page"':''}>${resourceName(k)}</button>`).join('')}</nav>`
const portalText={
 collection:['追溯藻株的采集来源、保存记录与相关论文。','Trace a strain’s origin and find its published records.'],
 uncultured:['检索 8,228 条候选记录，查看采样证据与近缘参考。','Explore 8,228 records, sample evidence and reference material.'],
 feeds:['检索全球桡足类、轮虫和枝角类的物种、分布与培养记录。','Explore species, distributions and culture records for copepods, rotifers and cladocerans.']
}
function portalImage(k){
 if(k==='uncultured')return oceanArt()
 const food=k==='feeds'
 return `<span class="gatePhoto" ${photo(food?'chl':'culture')}></span><span class="attrCSI">${food?c('小球藻 · NIES-2170','Chlorella · NIES-2170'):c('CSIRO 资料图','Image · CSIRO')}</span>`
}
const portals=()=>`<div class="gateGrid">${resKeys.map(k=>btn(k,`<span class="gateImg">${portalImage(k)}</span><span class="gateText"><span class="split"><strong>${resourceName(k)}</strong><span class="round">${icon('arr')}</span></span><span>${t(portalText[k])}</span></span>`,'gate '+k)).join('')}</div>`
function resourcesPage(){
 return band('resources',c('查阅团队的藻株记录，探索环境中反复检出的微藻，了解微藻在生物饵料中的应用。','Trace strain records, discover recurring microalgal sequences in environmental samples and explore live feeds.'),'hero','',[],'Team Resources')+
 `<div class="wrap hub">${portals()}<div class="highlightPanel"><div>${tagLine(c('藻株故事　/　广东徐闻','Strain spotlight · Xuwen, Guangdong'))}<h2><i>Euchlorocystis marina</i></h2><p>${c('从徐闻海水虾池中分离的 GDOU-406，有时单个细胞独立存在，有时多个细胞共用一个外轮廓。能在光镜和电镜下看到同样的结构吗？','Strain GDOU-406 from a shrimp pond occurs alone or in colonies. Compare what light and electron microscopy reveal about the shared outline of a colony.')}</p><div class="actions">${jump('gdou406',c('查阅藻株档案','View strain record'),'btn dark')}<button class="link" data-photo="tem">${c('查看透射电镜图','View TEM image')}${icon('expand')}</button></div></div>${thumbnail('marina')}</div></div>`
}
const recTypes=[['保存记载','Preservation'],['供样记载','Material supplied'],['研究使用','Research use']]
const recGroups=[['绿藻','Green algae'],['硅藻','Diatoms']]
const originTypes=[['海水虾池','Marine shrimp pond'],['虾池（盐度未注明）','Shrimp pond, salinity unreported'],['生境未注明','Habitat unreported']]
const catalog={
 gdou406:{latin:'Euchlorocystis marina',id:'GDOU-406',group:0,origin:0,kind:0,
 place:['广东省湛江市徐闻县','Xuwen, Zhanjiang, Guangdong'],source:['2016 年 8 月，广东徐闻海水虾池','Marine shrimp pond, Xuwen, Guangdong · August 2016'],
 desc:['原始描述指定 GDOU-406 为活体参考株，保存于广东海洋大学。文中另列的 HXH1 是固定保存的正模标本。','The original description designates GDOU-406 as the living reference strain at Guangdong Ocean University. HXH1 is the preserved holotype specimen.'],
 ref:['Li et al. (2022) · Diversity 14, 119 · Taxonomy',litMarina]},
 conticribra:{latin:'Conticribra weissflogii',group:1,origin:1,kind:0,
 place:['中国华南','Southern China'],source:['华南地区养虾池，未注明具体站点','Shrimp pond in southern China, site unspecified'],
 desc:['论文材料部分记载，该硅藻从华南虾池分离，保存于广东海洋大学实验室。公开描述未给出株号。','The paper describes a diatom isolated from a southern Chinese shrimp pond and maintained in a laboratory at Guangdong Ocean University. The description gives no strain identifier.'],
 ref:['Marine Drugs (2024) 22, 106 · § 4.1','https://www.mdpi.com/1660-3397/22/3/106']},
 borgei:{latin:'Oocystis borgei',group:0,origin:2,kind:1,
 place:['采集地未注明','Collection site unreported'],source:['广东海洋大学实验室提供，原始采集地未注明','Supplied by a laboratory at Guangdong Ocean University. Field origin unreported.'],
 desc:['论文记载实验藻样由广东海洋大学实验室提供。供样记录可以追溯材料来源，尚不足以确定具体株号或当前保存情况。','The paper documents the source of the supplied material. The strain identifier and current preservation status remain unconfirmed.'],
 ref:['Deng et al. (2023) · Frontiers in Genetics 14, 1255595','https://www.frontiersin.org/journals/genetics/articles/10.3389/fgene.2023.1255595/full']},
 chluse:{latin:'Chlorella',group:0,origin:2,kind:2,
 place:['采集地未注明','Collection site unreported'],source:['专利实施例中的饵料微藻','Microalgal feed in a patent example'],
 desc:['专利将小球藻列为研究用饵料，未标明种名或株号。资源入口所用的小球藻照片仅为示例，无法确认与专利所用材料为同一株。','The patent lists Chlorella as a feed without identifying a species or strain. The Chlorella image on the live feeds card illustrates a separately sourced strain.'],
 ref:['CN115843723B · 广东海洋大学','https://patents.google.com/patent/CN115843723B/zh']}
}
const recKeys=Object.keys(catalog)
const resourceIndex=()=>[
 ['copepods',labels.copepods,'生物饵料 桡足类 浮游动物 人工培养 饲养 分布 伪镖水蚤 Copepoda live feeds culture distribution',resourceName('feeds')],
 ['rotifers',labels.rotifers,'生物饵料 轮虫 浮游动物 人工培养 饲养 分布 褶皱臂尾轮虫 Rotifera Brachionus live feeds culture distribution',resourceName('feeds')],
 ['cladocerans',labels.cladocerans,'生物饵料 枝角类 水蚤 溞 浮游动物 人工培养 饲养 分布 裸腹溞 Cladocera Daphnia Moina water fleas live feeds culture distribution',resourceName('feeds')],
 ...[['resources','资源总览 团队资料 overview'],['collection','藻株 种质 保藏 strains'],['uncultured','环境序列 重复检出 中国 跨洲 候选库 V4 生态 未培养微藻 uncultured global '+summaryDB.types.join(' ')],['simulations','互动 模拟 光学 OD 透光率 生物量 光合作用 标准差 统计 实验 课堂 全屏 simulation biomass photosynthesis optics']].map(([key,kw])=>[key,labels[key],kw,key==='simulations'?t(navlearn):t(navresources)]),
 ...recKeys.map(k=>[k,labels[k],recSearch(k),nameOf('collection')])
]
const recSearch=k=>{const d=catalog[k];return [labels[k],d.latin,d.place,d.source,d.id||'',recGroups[d.group],originTypes[d.origin],recTypes[d.kind],d.ref[0]].flat().join(' ')}
const cleanStr=()=>({q:'',group:-1,origin:-1,kind:-1})
let strainFilter=cleanStr()
const pick=(field,label,items,val,what)=>`<select data-${what}="${field}" aria-label="${label}"><option value="-1">${label}</option>${items.map((v,i)=>`<option value="${i}" ${val===i?'selected':''}>${Array.isArray(v)?t(v):v}</option>`).join('')}</select>`
const resetFilter=(action)=>`<button class="clear" data-action="${action}">${c('重置筛选','Reset filters')}${icon('close')}</button>`
const strainQuery=()=>`<div class="strainFind"><div class="finder flex">${icon('search')}<input type="search" id="strainQ" aria-label="${c('检索藻株','Search records')}" placeholder="${c('株号、名称或采集地','Strain ID, name or origin')}" autocomplete="off" value="${safe(strainFilter.q)}"></div>
${pick('group',c('全部类群','All groups'),recGroups,strainFilter.group,'strain')}
${pick('origin',c('全部生境','All habitats'),originTypes,strainFilter.origin,'strain')}
${pick('kind',c('全部记录类型','All records'),recTypes,strainFilter.kind,'strain')}${resetFilter('resetStrain')}</div>`
const normName=s=>s.toLowerCase().replace(/[\s\-‐–_]+/g,'')
const matchStrains=()=>recKeys.filter(k=>['kind','origin','group'].every(f=>strainFilter[f]<0||catalog[k][f]===strainFilter[f])&&strainFilter.q.trim().split(/\s+/).every(w=>normName(recSearch(k)).includes(normName(w))))
const noId=()=>c('未列株号','ID unreported')
function strainList(){
 const entries=matchStrains()
 return `<div class="countInfo split"><span role="status">${c(`找到 <b>${entries.length}</b> 条记录`,`<b>${entries.length}</b> matching record(s)`)}</span><small>${c('当前库存与供种状态均待团队核实','Current holdings and availability await team confirmation.')}</small></div>`+(entries.length?
 `<div class="strainRows"><div class="strainRow strainHead">${[c('藻类名称','Name'),c('株号','Strain ID'),c('类群','Group'),c('采集地','Collection area'),c('记录类型','Record type'),''].map(s=>`<span>${s}</span>`).join('')}</div>${entries.map(k=>{let d=catalog[k];return btn(k,`<span>${lang||d.id?'':`<strong>${nameOf(k)}</strong>`}<i class="${lang||d.id?'sciName':'latin'}">${d.latin}</i></span><span class="${d.id?'codeStrain':'mutedStrain'}">${d.id||noId()}</span><span>${t(recGroups[d.group])}</span><span>${t(d.place)}</span><span><span class="statusTag st${d.kind}">${t(recTypes[d.kind])}</span></span>${icon('arr')}`,'strainRow')}).join('')}</div>`:`<div class="nores"><h2>${c('未找到匹配记录','No matching records')}</h2><p>${c('试试“徐闻”“GDOU-406”或减少筛选条件。','Try “Xuwen” or “GDOU-406”, or remove a filter.')}</p>${resetFilter('resetStrain')}</div>`)
}
const availability=()=>c('本页依据公开论文和专利整理。同一条记录可同时有保存记载和株号，记录数不等于现存藻株数。','The records come from publications and a patent. A record may have both preservation evidence and an identifier. Current holdings remain unverified.')
const figCredit=()=>`<button class="photoLabel" data-photo="culture">${c('CSIRO 藻种库资料图','Photo · CSIRO collection')}${icon('expand')}</button>`
const collectionPage=()=>band('collection',c('按株号、名称或采集地查找藻类记录，追溯每份材料的文献来源。','Search by identifier, name or origin and trace each record to its source.'),'culture',figCredit(),['resources'],'Strain Collection')+resourceTabs()+`<div class="wrap collect"><div class="tally">${[[recKeys.length,c('公开记录','Public records')],[recKeys.filter(k=>catalog[k].kind===0).length,c('有保存记载','Preservation records')],[recKeys.filter(k=>catalog[k].id).length,c('有明确株号','Identified strains')]].map(([n,label])=>`<div><b>${n}</b>${label}</div>`).join('')}<p>${availability()}</p></div><div id="strainBar">${strainQuery()}</div><div id="strainList">${strainList()}</div></div>`
function recordPage(k){
 const d=catalog[k],type=t(recTypes[d.kind])
 const body=`<article>${tagLine(c('公开记录','Public record')+'　/　'+type)}<h1>${nameOf(k)}</h1>${d.id||!lang?`<div class="latin">${d.latin}</div>`:''}<p>${t(d.desc)}</p>
 ${rows([[c('株号','Strain ID'),d.id||noId()],[c('所属类群','Group'),t(recGroups[d.group])],[c('材料来源','Source'),t(d.source)],[c('当前状态','Status'),c('保存与供种情况待核实','Current holdings and availability unverified')]])}
 ${refLink(d.ref)}<div class="actions">${k==='chluse'?jump('feeds',resourceName('feeds'),'btn dark'):''}${jump('collection',c('返回资源库','Back to collection'))}</div></article>`
 const photos=`<div class="figureShelf">${['marina','tem'].map((f,i)=>`<figure>${thumbnail(f)}<figcaption>${i?c('图 2　透射电镜下的细胞与母细胞壁','Fig. 2 · Cells and mother cell wall under TEM'):c('图 1　光镜下的单个细胞和群体','Fig. 1 · Solitary cells and colonies') }${credit(f)}</figcaption></figure>`).join('')}</div>`
 return `<div class="wrap dossier"><div class="slim split">${crumbs('resources','collection')}${roll(recKeys,k)}</div><div class="docGrid">${body}${d.id?photos:`<aside>${tagLine(c('记录说明','About this record'))}<h2>${c('这份资料能确认什么？','What does the source establish?')}</h2><p>${[c('曾有实验室保存记载，但无法据此确认当前仍有活体材料。','The laboratory recorded the material, but the paper cannot establish its current status.'),c('可确认文献中材料的提供单位。原始采集环境与供样单位需要分开记录。','The supplier is recorded. It should be kept separate from the original field location.'),c('可以确认研究使用过该类藻。要将其对应至某一株，还需原始株号或来源凭证。','Research use is documented. Identifying the strain requires an identifier or provenance record.')][d.kind]}</p>${jump('micro')}</aside>`}</div></div>`+bottomLinks([['collection',c('查找其他记录','Search other records')],['resources',c('浏览全部团队资源','All team resources')],['collab',c('准备学术交流材料','Prepare an enquiry')]])
}
Object.assign(routes,{resources:resourcesPage,collection:collectionPage,simulations:simPage})
recKeys.forEach(k=>routes[k]=()=>recordPage(k))

const feedIntros={
 copepods:['收录 15,187 个名录条目，其中 227 种有饲养记录。','Explore 15,187 entries, including 227 species with rearing records.'],
 rotifers:['收录 2,047 种，其中 32 种有直接培养记录。','Explore 2,047 species, including 32 with direct culture records.'],
 cladocerans:['收录 775 种，其中 37 种有直接培养记录。','Explore 775 species, including 37 with direct culture records.']
}
function feedEntries(){
 return feedKeys.map(k=>`<section class="wrap feedCatalogue"><div class="feedGate">
 <div><h2>${nameOf(k)}</h2>
 <p>${t(feedIntros[k])}${c('可按物种、分布地区和培养证据筛选。',' Filter by species, region and culture evidence.')}</p></div>
 <a href="${linkPath(k)}" data-open="${k}" class="btn dark" aria-label="${c('进入','Open ')}${nameOf(k)}">${c('进入物种库','Open catalogue')}${icon('arr')}</a>
 </div></section>`).join('')
}
for(const k of feedKeys){
 routes[k]=()=>`<section class="candidateSite"><h1 class="catalogHeading">${nameOf(k)}</h1>
 <div class="candidateNav wrap split">${resourceTabs()}
 <a href="${linkPath('feeds')}" data-open="feeds" class="candidateSwitch flex">${icon('prev')}${c('返回生物饵料','Back to live feeds')}</a></div>
 <iframe class="candidateFrame" src="${feedPaths[k]}?lang=${c('zh','en')}" title="${nameOf(k)}" referrerpolicy="same-origin"></iframe>
 </section>`
}
