let lang=0, slide=0, feature=0, query='', view=null, previous=null
const choose=(a,b)=>lang?b:a, t=pair=>pair[lang], safe=s=>String(s).replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]))
const el=id=>document.getElementById(id)
const icons={
globe:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4.2" ry="9"/><path d="M3 12h18"/>',
search:'<circle cx="10.5" cy="10.5" r="7.1"/><path d="m16 16 5.2 5.2"/>',
close:'<path d="m6 6 12 12M6 18 18 6"/>',down:'<path d="m5.5 9 6.5 6 6.5-6"/>', prev:'<path d="m14 6-6 6 6 6"/>',next:'<path d="m10 6 6 6-6 6"/>',up:'<path d="m6 15 6-6 6 6"/>',
expand:'<path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/>',
plus:'<path d="M5 12h14M12 5v14"/>',grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
spec:'<path d="m2 12 4-7h12l4 7v7H2zM2 12h20M5 16h6M17 16h1M9 5l-2 7M8 9h5"/>',
plate:'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 14h20M6 14v-4h12v4M9 10v4m3-4v4m3-4v4M16 8h2M5 17h9"/>',
scope:'<path d="m11 4 4 2-4 8-4-2zM13 2l3 1.5M7 15h6M4 21h16M10 21v-2h4a6 6 0 0 0 1-12M7 15H4m4-2-1 2M15 20l2 1"/>',
fluo:'<rect x="5" y="4" width="11" height="16" rx="2"/><path d="M7.7 7h5.5v5H7.7zM9 15h3m-1.5 2h.1M16 15c6 1 5-2 5-4V8m-2 0h3V4h-3z"/>',
centr:'<path d="M3 12c0-2 3-4 9-4s9 2 9 4v6c0 2-3 3-9 3s-9-1-9-3zM3 12c1 4 17 4 18 0M5 9C3 6 4 3 8 3h8c4 0 5 3 3 6M9 18h6"/><ellipse cx="12" cy="11.5" rx="5" ry="1.6"/>',
probe:'<rect x="2" y="7" width="11" height="13" rx="1.5"/><path d="M5 10h5v4H5zm0 7h1m3 0h1M8 7C8 2 19 1 19 6v2m-2 0h4v7h-4zM19 15v5m-3 1h6"/>'
}
const icon=name=>`<svg class="ico" aria-hidden="true" viewBox="0 0 24 24">${icons[name]}</svg>`
const photo=(id)=>`style="--pic:var(--img-${id})"`
const logo=`<svg class="logo" viewBox="0 0 90 90" aria-hidden="true"><g fill="currentColor" transform="translate(45 45)"><circle r="42" fill="none" stroke="currentColor" stroke-width="2"/>${Array.from({length:32},(_,i)=>`<g transform="rotate(${i*11.25})"><path d="M-1.8 -36Q0 -41.5 1.8 -36L.8 -21Q0 -16.5 -.8 -21Z"/><circle r="1.34" cy="-14.7"/></g>`).join('')}<circle r="10.5"/><circle r="5.3" fill="#b9dc6f"/></g></svg>`
const brand=()=>`<a class="brand" href="${linkPath('home')}" data-open="home">${logo}<span><b>${choose('广东海洋大学藻类团队','Algae Research Team')}</b><small>Guangdong Ocean University</small></span></a>`
const media={
oocystis:[['卵囊藻（Oocystis sp.）光镜照片','Oocystis sp. under the light microscope'],'广东海洋大学藻类团队','team',''],
hero:[['藻类显微形态拼图','Algal forms under the microscope'],'广东海洋大学藻类团队网站 · sycszy.icu','site','https://sycszy.icu/zh/about#image-credits'],
diatoms:[['显微镜下的硅藻','Diatoms under the microscope'],'Prof. Gordon T. Taylor / NOAA Corps Collection','PD','Diatoms_through_the_microscope.jpg'],
weed:[['蒙特雷湾水族馆的海藻林','Kelp forest at Monterey Bay Aquarium'],'Daderot','CC0','Kelp_Forest_-_MBA_-_DSC06954.JPG'],
micro:[['微藻培养物','Microalgal culture'],'Tony Rees / CSIRO','CC BY 3.0','CSIRO_ScienceImage_7234_microalgal_cultures.jpg'],
macro:[['留尼汪岛的松藻属藻体','Codium sp. off Réunion'],'Philippe Bourjon','CC BY-SA 3.0','Codium_sp..jpg'],
feeds:[['显微镜下的桡足类','A copepod under the microscope'],'Lion Pods Live Copepods','CC BY 4.0','Live_Copepods_under_Microscope_%E2%80%93_Black_Background_%28Macro_Photography%29.jpg'],
bloom:[['挪威海的藻华 · 卫星影像','Satellite view of a bloom in the Norwegian Sea'],'MODIS Rapid Response Team / NASA GSFC','PD','Bloom_in_the_Norwegian_Sea.jpg'],
chl:[['小球藻 NIES-2170','Chlorella vulgaris NIES-2170'],'NEON_ja','CC BY-SA 3.0','Chlorella_vulgaris_NIES2170.jpg'],
}
const licenses={'CC BY-SA 3.0':'licenses/by-sa/3.0/','CC BY 3.0':'licenses/by/3.0/','CC BY 2.5':'licenses/by/2.5/','CC BY 4.0':'licenses/by/4.0/','CC0':'publicdomain/zero/1.0/','CC BY-SA 3.0 DE':'licenses/by-sa/3.0/de/'}
const ext=(url,label)=>`<a href="${safe(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`
function credit(id){
const [txt,author,lic,file]=media[id], src=lic==='site'||file.startsWith('https:')?file:'https://commons.wikimedia.org/wiki/File:'+file
if(lic==='team')return `<div class="credit">${t(txt)} · © ${choose(author,'Algae Research Team, Guangdong Ocean University')}</div>`
return `<div class="credit">${ext(src,t(txt))} · ${safe(author).replace('www.mikro-foto.de',ext('https://www.mikro-foto.de','www.mikro-foto.de'))} · ${lic==='site'?choose('团队网站主题图','Team website artwork'):lic==='PD'?choose('公有领域','Public domain'):ext('https://creativecommons.org/'+licenses[lic],lic)}</div>`}
const plates=[
{img:'hero',title:[['立足南海，','探索藻类科学'],['Exploring algal life','in the South China Sea']],desc:['从单细胞微藻到大型海藻，我们研究藻类的生长与营养代谢，探索藻类在水产养殖与近岸生态中的作用。','We study how algae grow, acquire nutrients and support aquaculture and coastal ecosystems, from microscopic cells to seaweeds.'],cap:['藻类显微世界','Algal diversity'],target:'team',btn:['认识团队','Meet the team']},
{img:'diatoms',title:[['显微镜下的','微藻世界'],['Microalgae','in focus']],desc:['光照与营养供给如何影响细胞生长？从观察藻株形态开始，了解微藻的培养、代谢与应用。','How do light and nutrients influence growth? Explore the connections between cellular form, metabolism and microalgal cultivation.'],cap:['显微镜下的硅藻','Diatoms under the microscope'],target:'micro',btn:['微藻研究','Microalgae']},
{img:'weed',title:[['从近岸生境到','海藻养殖'],['Seaweeds along','the coast']],desc:['大型海藻如何适应近岸环境的变化？我们关注海藻的生理生态、种质选育和资源利用。','How do seaweeds respond to changing coastal environments? Explore their ecology, cultivation and uses.'],cap:['蒙特雷湾水族馆 · 海藻林','Kelp forest · Monterey Bay Aquarium'],target:'macro',btn:['大型海藻研究','Seaweed research']}
]
const research={
micro:{name:['微藻研究','Microalgae'],label:['培养调控、营养代谢与活性物质开发','Cultivation, metabolism and bioactive compounds'],intro:['从不同藻株的生长与代谢差异出发，研究光照、碳源和氮源对微藻培养的影响，探索微藻作为水产饵料和活性物质来源的潜力。','We investigate how light and sources of carbon and nitrogen affect growth and metabolism across strains, with applications in aquaculture feeds and bioactive compounds.'],points:[['种质筛选','Strain selection'],['相同培养条件下，不同藻株的生长速度和营养组成有何差异？','How do growth rates and nutrient profiles differ between strains under the same conditions?'],['培养调控','Cultivation'],['生长最快的藻株，单位体积的色素产量也最高吗？','Does the fastest-growing strain also give the highest pigment yield per unit volume?'],['水产应用','Aquaculture'],['作为活饵时，微藻的大小和营养组成如何影响浮游动物的摄食与繁殖？','How do algal size and nutrient composition affect the feeding and reproduction of zooplankton?']]},
macro:{name:['大型海藻研究','Macroalgae'],label:['生理生态、种质选育与海藻资源利用','Ecophysiology, breeding and seaweed resources'],intro:['研究大型海藻对近岸环境的适应，关注不同种质的生长特性、养殖条件与功能成分之间的关系。','We study how seaweeds adapt to coastal habitats and how their growth and biochemical composition relate to genetic resources and farming conditions.'],points:[['生理生态','Ecophysiology'],['不同海区的海藻种质对温度变化有何不同反应？','Do seaweeds from different regions respond differently to temperature changes?'],['养殖与选育','Farming'],['哪些生长特性有助于海藻适应季节性环境变化？','Which traits help seaweeds adapt to seasonal changes?'],['资源利用','Applications'],['养殖条件如何影响可用于食品、饲料和生物材料的藻体成分？','How do cultivation conditions affect compounds of interest for food, feed and biomaterials?']]},
feeds:{name:['生物饵料与浮游动物','Live feeds & zooplankton'],question:['桡足类的幼体和成体适合吃同一种微藻吗？','Do larval and adult copepods thrive on the same algae?'],intro:['以轮虫、桡足类和枝角类为研究对象，关注微藻饵料的粒径和营养组成如何影响浮游动物的摄食、发育与种群增殖。','We study how microalgal size and nutrient composition affect feeding, development and population growth in rotifers, copepods and cladocerans.'],points:[['轮虫','Rotifers'],['单一藻种与混合藻饵，哪种更有利于轮虫种群持续增殖？','Which sustains rotifer populations better, a single species or a mix of algae?'],['桡足类','Copepods'],['从无节幼体到成体，桡足类可摄食的颗粒大小如何变化？','How does the range of food particle sizes change from nauplii to adults?'],['枝角类','Cladocerans'],['相同饵料浓度下，微藻的营养组成如何影响枝角类的繁殖？','At equal food concentrations, how does the nutritional composition of algae affect reproduction?']]},
bloom:{name:['近岸藻华与赤潮','Coastal blooms'],question:['海水变色时，哪些浮游植物的丰度升高了？','When the sea changes colour, which phytoplankton have become more abundant?'],intro:['将近岸水样的显微观察与采样时的环境记录相结合，比较不同站位的浮游植物组成，追踪优势类群随时间的变化。','We pair microscopic observations of coastal samples with field records to compare communities among sites and follow changes in dominant taxa over time.'],points:[['现场观察','In the field'],['相邻站位的水色变化是否同步？','Do nearby sampling sites change colour at the same time?'],['显微观察','Microscopy'],['水色相近的两个样品中，丰度最高的藻类是否相同？','Do samples of similar colour have the same dominant algae?'],['环境背景','Environment'],['优势类群的更替与温度、盐度或潮汐变化有何联系？','Do shifts in dominance coincide with changes in temperature, salinity or tides?']]}
}
const equipment=[
['spec',['分光光度计','Spectrophotometer'],['测量样品对特定波长光的吸收或衰减。','Measures the absorption or attenuation of light at chosen wavelengths.'],['同样的光密度，藻细胞数量就相同吗？','Does equal optical density imply equal cell counts?'],['细胞大小、色素含量和聚集状态都会改变读数。用光密度估算细胞密度前，需要将读数与实际计数对应起来。','Cell size, pigments and aggregation affect readings. Estimating cell density requires calibration against direct counts.']],
['plate',['酶标仪','Microplate reader'],['以多孔板为载体，读取各孔的光学信号。','Records optical signals from individual wells in a microplate.'],['为什么同一份样品在不同孔中的读数会有差异？','Why might the same sample give different readings across wells?'],['孔内液量、气泡和颗粒沉降都会影响光学读数。比较不同处理前，先检查重复孔是否一致。','Liquid volume, bubbles and settling can affect optical readings. Examine replicate variability before comparing groups.']],
['scope',['荧光显微镜','Fluorescence microscope'],['观察荧光信号在细胞中的分布。','Reveals where fluorescence occurs within cells.'],['荧光更亮，是否意味着细胞内的色素更多？','Does a brighter cell contain more pigment?'],['激发强度、曝光时间和信号饱和都会影响图像亮度。比较样品时，应同时核对成像条件。','Excitation intensity, exposure time and signal saturation affect image brightness. Compare acquisition settings across samples.']],
['fluo',['叶绿素荧光仪','Chlorophyll fluorometer'],['记录叶绿素荧光随光照条件变化的响应。','Records changes in chlorophyll fluorescence under different light conditions.'],['为什么比较荧光参数时要记录样品的光照经历？','Why record a sample’s prior light exposure?'],['测量前的光照及暗适应状态会影响荧光参数。解释读数时，需要把测量条件与样品的生理变化区分开。','Prior light exposure and dark adaptation affect fluorescence. Separate measurement conditions from physiological differences.']],
['centr',['离心机','Centrifuge'],['借助离心作用分离悬浮颗粒与液体。','Separates suspended particles from a liquid by centrifugation.'],['两台离心机转速相同，分离效果就相同吗？','Do two centrifuges at equal speed exert the same force?'],['相对离心力还取决于转子半径。比较不同仪器的分离条件时，应关注相对离心力。','Relative centrifugal force also depends on rotor radius. Compare relative centrifugal force when interpreting conditions across instruments.']],
['probe',['pH 与盐度测量仪','pH and salinity meters'],['分别表征水体的酸碱性和盐度。','Characterise the acidity and salinity of water.'],['同一水体的 pH 为什么会随采样时间变化？','Why might pH vary with sampling time?'],['光合作用和呼吸作用会影响水中的二氧化碳含量，进而改变 pH。记录采样时间有助于解释昼夜差异。','Photosynthesis and respiration influence dissolved carbon dioxide and therefore pH. Recording sampling time helps reveal daily patterns.']]
]


const navteam=['团队概况','Team'],navlearn=['实验学习','Lab learning'],navcol=['合作与联系','Collaboration'],navres=['研究方向','Research'],navfocus=['研究专题','Research in focus'],navsearch=['站内搜索','Search'],navorigin=['图片来源','Image credits']
const sectionTitle=(pair,tag,extra='')=>`<div class="split title"><div class="line"><h2>${t(pair)}</h2>${lang?'':`<span class="enTag">${tag}</span>`}</div>${extra}</div>`
const btn=(target,txt,cls='')=>`<button data-open="${target}" class="${cls}">${txt}</button>`
const langButton=()=>`<button class="lang" data-action="lang" aria-label="${choose("Switch to English","切换至中文")}">${icon('globe')}${choose('EN','中文')}</button>`
function sky(){
let seed=470, rand=()=>((seed=seed*16807%2147483647)/2147483647)
let specks=Array.from({length:300},()=>`<circle cx="${Math.round(rand()*1500)}" cy="${Math.round(rand()*650)}" r="${(.26+rand()**4*2.4).toFixed(2)}" opacity="${(.04+rand()*.44).toFixed(2)}"/>`).join('')
let wave=Array.from({length:23},(_,i)=>`<path d="M-80 ${333+i*7} C210 ${740-i*6} 406 ${369+i*9} 658 ${497+i*7} S1110 ${456-i*9} 1610 ${422+i*7}" opacity="${(.27+i*.009).toFixed(2)}"/>`).join('')
return `<svg class="particles" fill="#a5dab6" viewBox="0 0 1500 650" preserveAspectRatio="none">${specks}</svg><svg class="wave" fill="none" stroke="#75baa2" stroke-width=".7" viewBox="0 0 1500 650" preserveAspectRatio="none"><defs><linearGradient id="waveG" x1="0" x2="1" y1="0" y2="0"><stop stop-color="#65bb94"/><stop offset=".38" stop-color="#4eab93" stop-opacity=".17"/><stop offset=".62" stop-color="#69dba4"/><stop offset="1" stop-opacity="0"/></linearGradient></defs><g stroke="url(#waveG)">${wave}</g></svg>`
}
const scene=sky()
function heroMarkup(){
const s=plates[slide],h=t(s.title)
return `<div class="sea" aria-hidden="true"><div class="field"></div>${scene}<div class="plate" ${photo(s.img)}></div></div>
<div class="wrap"><div class="hero-info" aria-live="polite"><div class="eyebrow">${choose('Algae Research Team','Guangdong Ocean University')}</div>
<h1>${h[0]}<span class="accent">${h[1]}</span></h1>
<p class="desc">${t(s.desc)}</p><div class="actions">${btn(s.target,t(s.btn),'btn')}<a class="btn hollow" href="${linkPath('overview')}" data-open="overview">${t(navres)}</a></div></div>
<div class="hero-tools split"><div class="flex carousel"><button class="round" data-step="-1" aria-label="${choose('上一张','Previous slide')}">${icon('prev')}</button><button class="round" data-step="1" aria-label="${choose('下一张','Next slide')}">${icon('next')}</button><div class="counter" aria-hidden="true"><span>0${slide+1}</span><span class="track"><i style="width:${(slide+1)*100/plates.length}%"></i></span><span>03</span></div></div><button class="photoLabel" data-photo="${s.img}" title="${choose('放大图片','View image')}">${t(s.cap)}${icon('expand')}</button></div></div>`
}
function heading(){return `<header><div class="wrap split">${brand()}
<nav class="nav" aria-label="${choose('主导航','Primary navigation')}">
<a href="${linkPath('home')}" data-open="home" class="current" data-nav="home">${choose('首页','Home')}</a>
<button data-nav="team" data-open="team">${t(navteam)}</button><div class="drop"><button aria-expanded="false" aria-controls="subresearch" data-action="dropdown" data-nav="research">${t(navres)}${icon("down")}</button>
<div class="drops" id="subresearch" hidden>${btn('overview',choose('方向总览','Overview'))}${btn('micro',t(research.micro.name))}${btn('macro',t(research.macro.name))}${btn('bloom',t(research.bloom.name))}</div></div>
${dropNav('resources',t(navresources),['resources',...resKeys].map(k=>[k,resourceName(k)]))}
${dropNav('learning',t(navlearn),[['learning',choose('仪器模拟','Instrument simulators')],['simulations'],['training'],['practice']])}<a href="${linkPath('collab')}" data-open="collab" data-nav="collab">${t(navcol)}</a>
</nav>
<div class="tools">${langButton()}<i></i><button class="search" data-open="find" aria-label="${t(navsearch)}" title="${t(navsearch)} (/)">${icon('search')}</button></div></div></header>`}
function dir(id,asset=id){
const r=research[id]
return `<button class="direction" data-open="${id}"><span class="pic ${asset}" role="img" aria-label="${t(media[asset][0])}" ${photo(asset)}></span><span class="dirtext split"><span><span class="heading">${t(r.name)}</span><span class="minor">${t(r.label)}</span></span><span class="round">${icon('arr')}</span></span></button>`
}
function focusBody(){
const id=feature?'bloom':'feeds',r=research[id]
return `<div class="focusText">${sectionTitle(navfocus,'Research focus')}
<div class="tabs flex" role="group" aria-label="${t(navfocus)}">${['feeds','bloom'].map((k,i)=>`<button aria-pressed="${i===feature}" data-tab="${i}">${t(research[k].name)}</button>`).join('')}</div>
<div aria-live="polite"><h3>${t(r.question)}</h3><p>${t(r.intro)}</p>${btn(id,choose('查看研究问题','Explore research questions'),'link')}</div></div>
<button class="focal" data-photo="${id}" aria-label="${t(media[id][0])}">${feature?'':'<span class="scope"></span>'}<span class="fx ${feature?'map':'cope'}" ${photo(id)}></span><span class="photoLabel">${t(media[id][0])}${icon('expand')}</span></button>`}
const outside=(slug,label)=>ext('https://sycszy.icu/'+choose('zh','en')+'/'+slug,label)
const homeHTML=(shell=false)=>`<a class="skip" href="#home">${choose('跳到正文','Skip to content')}</a>
${heading()}
<main id="home" tabindex="-1">
${shell?"":`<section class="hero" data-slide="${slide}" id="slides" aria-label="${choose('团队与研究影像','Team and research imagery')}">${heroMarkup()}</section>
<section class="research section" id="research"><div class="wrap">${sectionTitle(navres,'Research areas',btn('overview',icon('grid')+choose('研究总览','Overview'),'link'))}<div class="duo">${dir('micro','oocystis')}${dir('macro')}</div></div></section>
<section class="focus" id="focus"><div class="wrap" id="focus-content">${focusBody()}</div></section>
<section id="resources" class="section"><div class="wrap">${sectionTitle(navresources,'Team Resources',jump('resources',resourceName('resources')))}${portals()}</div></section>
<section id="learning" class="section study"><div class="wrap"><div>${sectionTitle(navlearn,'Lab learning')}<div class="equipment">${equipment.map(([key,name])=>btn(key,icon(key)+t(name)+icon('arr'),'flex')).join('')}</div>
<div class="actions">${jump('learning',choose('全部仪器模拟','All instruments'))}${jump('training') }${jump('practice')}</div></div>
<div class="demobox" id="miniBench">${benchHome()}</div></div></section>
<section id="collab" class="split wrap cooperate"><div><h2>${t(navcol)}</h2><p>${choose('欢迎就藻类的开发利用、生物饵料、近岸藻华调查和培养自动化开展学术交流。','We welcome enquiries about algal resources, live feeds, coastal blooms and automated cultivation.')}</p></div>${btn('collab',choose('了解合作方向','Explore collaboration'),'btn dark')}</section>`}
</main>
<footer><div class="wrap">
<div class="split">${brand()}<div class="ftlinks flex">${btn('team',t(navteam))}<a href="/${choose('zh','en')}/outputs">${choose('科研成果','Research outputs')}</a><a href="/${choose('zh','en')}/news">${choose('团队动态','News')}</a>${btn('credits',t(navorigin))}${btn('privacy',choose('隐私说明','Privacy'))}</div></div>
<div class="footline split"><div class="flex"><span>© 2026 ${choose('广东海洋大学藻类团队','Algae Research Team, Guangdong Ocean University')}</span>${ext('https://beian.miit.gov.cn/','粤ICP备2026098454号')}</div><a class="top flex" href="#top">${choose('返回顶部','Back to top')}${icon('up')}</a></div>
</div></footer>`
const rows=items=>`<dl class="detailrows">${items.map(([name,v])=>`<div><dt>${name}</dt><dd>${v}</dd></div>`).join('')}</dl>`
const resultIndex=()=>[
...resourceIndex(),
...([['learning',navlearn,'仪器 课程 学习 模拟操作 instruments simulator'],['practice',['易错题库','Practice'],'练习 测试 自测 读数练习 易错题 错题 题库 quiz'],['team',navteam,'合作成员 训练 training'],['overview',navres,'藻华 海藻 研究 课题'],['training',['新生入门','Getting started'],'实验教学 培训 实验室安全'],['collab',navcol,'合作交流 邮箱 采样 自动化 contact'],['credits',navorigin,'图片 授权 版权 署名']].map(([k,name,kw])=>[k,name,kw,choose('网站信息','About')])),
...Object.keys(research).map(k=>[k,research[k].name,[...research[k].intro,...research[k].points.flat()].join(" "),k==="feeds"?t(navresources):t(navres)]),
...equipment.map(x=>[x[0],x[1],[...x.slice(2).flat(),...lab[x[0]].signal,lab[x[0]].aliases||'',...lab[x[0]].principle].join(' '),t(navlearn)])
]
function results(){
const matched=resultIndex().filter(x=>normName(x.flat().join(' ')).includes(normName(query.trim())))
return matched.length?matched.map(([k,name,kw,cat])=>btn(k,`<b>${t(name)}</b><small>${cat}</small>`,'split')).join(''):`<p>${choose('没有匹配的条目。可试试“硅藻”“桡足类”或“荧光”。','No matches. Try “diatom”, “copepods” or “fluorescence”.')}</p>`
}
function panel(k){
const back=choose('返回','Back'),info=choose('团队信息','About the team')
if(k.startsWith('image_')){
const id=k.slice(6)
return [t(media[id][0]),`<img alt="${t(media[id][0])}" src="${getImg(id)}"><div class="split">${credit(id)}${previous?`<button class="btn" data-action="back">${back}</button>`:''}</div>`]}
if(k==='find')return[t(navsearch),`<div class="searchbox"><input type="search" id="keywords" placeholder="${choose('搜索研究方向、藻类或仪器名称','Search topics, algae or instruments')}" value="${safe(query)}" aria-label="${t(navsearch)}" autocomplete="off">${icon('search')}</div><div class="searchresults" id="matches" aria-live="polite">${results()}</div>`]
if(k==='credits')return[t(navorigin),`<p>${choose('首页微藻研究配图为团队拍摄的卵囊藻光镜照片。GDOU-406 显微照片取自原始描述，培养瓶照片来自 CSIRO。其他外部影像只作示意。','The microalgae card on the homepage shows the team’s own light micrograph of Oocystis sp. GDOU-406 micrographs are from its original description. Culture flasks are from CSIRO. Other external images are illustrative.')}</p><p>${choose('图片经缩放与 WebP 转码，部分随版面裁切。松藻与海藻林图片取自此前的海藻拼图，曾经缩放与锐化。所有署名相同方式共享的照片沿用各自的原许可。','Images were resized, converted to WebP and cropped where needed. The Codium and kelp images were extracted from a resized and sharpened collage. ShareAlike images retain their respective licences.')}</p><div class="credits">${Object.keys(media).map(id=>`<div class="entry"><button class="thumb" data-photo="${id}" aria-label="${t(media[id][0])}" ${photo(id)}></button>${credit(id)}</div>`).join('')}</div><div class="credit">Noto Serif CJK SC · © 2017–2024 Adobe · ${ext('https://openfontlicense.org/open-font-license-official-text/','SIL OFL 1.1')}</div>`]
}
