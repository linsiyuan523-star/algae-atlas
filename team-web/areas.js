const jumpStory=k=>btn(k,`<span class="storyPhoto ${k}" ${photo(k)}></span><span><strong>${nameOf(k)}</strong><small>${t(research[k].question)}</small></span>${icon('arr')}`,'story')
const twoAreas=()=>`<div class="duo">${dir('micro')}${dir('macro')}</div>`
const overviewPage=()=>band('overview',c('以微藻与大型海藻为两条主线，研究藻类的生长、营养与生态作用。','Our work spans algal growth, nutrition and ecology, from microalgae to seaweeds.'),'weed','',[],'Research Areas')+`<div class="wrap chapter">${twoAreas()}<div class="duo twoStories">${jumpStory('feeds')}${jumpStory('bloom')}</div></div>`
const teamPage=()=>band('team',c('广东海洋大学藻类团队立足南海，研究藻类如何生长、传递营养，以及它们在近岸生态系统中的作用。','At Guangdong Ocean University, we study how algae grow, transfer nutrients and shape coastal ecosystems.'),'hero',jump('overview',nameOf('overview'),'btn'),[],'Our Team')+`<div class="wrap chapter">
<div class="storySplit"><div>${tagLine(c('研究与应用','Research and applications'))}<h2>${c('从一个藻细胞，到一片海域','From one cell to a coastal ecosystem')}</h2></div><div><p>${c('微藻的大小、形态和营养组成各不相同。我们关注这些差异怎样影响轮虫、桡足类等浮游动物的摄食和发育，以及营养如何随生物饵料传递给鱼虾幼体。','Microalgae vary in size, shape and nutrient composition. We ask how that variation affects feeding and development in rotifers and copepods and how nutrients reach larval fish and shrimp through live feeds.')}</p><p>${c('在近岸水域，我们研究大型海藻对生境的适应，也关注浮游植物群落如何随环境变化。把采样时的环境记录与镜下所见对应起来，有助于解释不同水域的差异。','Along the coast, we study seaweed adaptation and changes in phytoplankton communities. Pairing field observations with microscopy helps us understand why sites differ.')}</p></div></div>${twoAreas()}
<div class="storySplit"><div>${tagLine(c('学生科研训练','Student training'))}<h2>${c('把观察变成可检验的问题','Turning observations into testable questions')}</h2></div><div><p>${c('观察到两份样品颜色不同，首先要分清藻种、细胞数量和色素含量各自可能产生的影响。学生从记录样品来源和比较实验读数开始，学习判断现有数据可以支持哪些结论。','Differences in colour can reflect species, cell abundance or pigments. Students learn to document sample origins, compare readings and decide which conclusions the evidence supports.')}</p><div class="actions">${jump('training')}${jump('learning')}</div></div></div></div>`
const paths={micro:['collection','uncultured','feeds'],macro:['resources','fluo','bloom'],feeds:['chluse','plate','micro'],bloom:['uncultured','probe','macro']}
const relatedStudy={
 micro:['查阅藻株的采集和保存记录','Trace strain origins and records'],
 macro:['浏览团队整理的研究资料','Browse the team’s resources'],
 feeds:['查看小球藻的饵料研究记录','Read about Chlorella as feed'],
 bloom:['查找环境中重复检出的微藻线索','Explore repeated detections']
}
const whyStudy={
micro:[['生长快，色素产量就一定高吗？','Does fast growth guarantee higher pigment yield?'],['比较藻株时，既要看每单位生物量含多少色素，也要看相同时间内能获得多少生物量。这两个指标的排序可能不同。','Compare both pigment content per unit biomass and the biomass produced in the same time. These rankings may differ across strains.']],
macro:[['同一片海域，季节如何改变海藻的生长？','How do seaweeds respond to changing seasons?'],['比较不同来源的海藻时，记录藻体生长的同时，还要区分水温、光照与潮汐的季节性变化。','Growth comparisons between seaweeds of different origins need to account for seasonal changes in temperature, light and tides.']],
feeds:[research.feeds.question,['幼体和成体能够摄入的颗粒范围可能不同。即使摄食同一种微藻，发育和繁殖也可能对饵料的营养组成有不同要求。','Larvae and adults may ingest different particle sizes. Even on the same algal diet, development and reproduction may have distinct nutritional requirements.']],
bloom:[research.bloom.question,['水色可以提示调查位置。确定优势类群还需结合显微观察和丰度记录，单凭卫星影像无法判断某种藻是否产毒。','Water colour can guide field surveys. Identifying dominant taxa requires observations and abundance records. A satellite image alone cannot establish toxicity.']]
}
function areaDetail(k){
 const r=research[k],p=r.points,w=whyStudy[k],xs=paths[k]
 return band(k,t(r.intro),k,`<button class="photoLabel" data-photo="${k}">${t(media[k][0])}${icon('expand')}</button>`,[k==='feeds'?'resources':'overview'],r.name[1])+(k==='feeds'?resourceTabs():'')+`<div class="wrap chapter"><div class="areaGrid"><div><div class="studyNote">${tagLine(c('研究切入点','A closer look'))}<h2>${t(w[0])}</h2><p>${t(w[1])}</p></div>${credit(k)}</div><div class="questionRows">${[0,2,4].map((x,i)=>textbook(two(i+1),t(p[x]),t(p[x+1]))).join('')}</div></div></div>`+bottomLinks([[xs[0],t(relatedStudy[k])],[xs[1],k==='micro'?c('探索环境序列','Explore detection patterns'):t(navlearn)],[xs[2],c('相关研究','Related research')]])
}
const contactThemes=[
[['藻种交流','Algal strains'],['关注哪些藻类或藻株？想比较生长、营养组成还是资源利用价值？','Which algae or strains are of interest? Are you comparing growth, composition or potential uses?'],['已有的种名、来源记录及拟比较的性状','Names, origin records and traits to compare'],'micro'],
[['生物饵料','Live feeds'],['研究对象处在哪个发育阶段？希望了解摄食、发育还是种群增殖？','Which life stage is of interest? Is the question about feeding, development or population growth?'],['研究对象、发育阶段及已有的观测记录','Organisms, life stages and observations'],'feeds'],
[['近岸调查','Coastal surveys'],['不同站位或季节的水色与优势类群是否一致？现有记录覆盖哪些时间和海域？','Do water colour and dominant groups agree across sites or seasons? Which dates and regions are covered?'],['站位与时间范围、环境记录及影像资料','Sites, dates, environmental records and images'],'bloom'],
[['培养自动化','Automation'],['希望连续观察哪些指标？现有仪器数据能否和人工记录对应？','Which measurements need to be tracked? Can instrument outputs be matched with manual records?'],['现有设备、数据格式与希望解决的问题','Available instruments, data formats and the question to address'],'learning']
]
function contactBody(){
 const r=contactThemes[collabType]
 const text=c(`交流方向　${t(r[0])}\n研究问题　${t(r[1])}\n可提供的资料　${t(r[2])}\n希望合作的内容　\n联系人与回复方式　`,`Topic — ${t(r[0])}\nResearch question — ${t(r[1])}\nAvailable material — ${t(r[2])}\nProposed collaboration — \nContact details — `)
 return `<div class="contactTabs">${contactThemes.map((v,i)=>`<button class="split" data-topic="${i}" aria-pressed="${collabType===i}">${t(v[0])}${icon('next')}</button>`).join('')}</div><article><h2>${t(r[0])}</h2><p>${t(r[1])}</p><b>${c('建议准备','Useful material')}</b><p>${t(r[2])}</p><div class="actions"><button class="btn dark" data-action="copy">${icon('copy')}${c('复制交流提纲','Copy an outline')}</button>${jump(r[3])}</div><div id="copyState" role="status"></div><textarea id="outline" hidden readonly aria-label="${c('交流提纲','Outline')}">${safe(text)}</textarea></article>`
}
const collabPage=()=>band('collab',c('欢迎围绕藻类科学、水产育苗和近岸生态开展学术交流与合作。','We welcome academic exchanges in algal science, aquaculture and coastal ecology.'),'bloom','',[],'Collaboration')+`<div class="wrap chapter"><div class="contactGrid" id="contactBody">${contactBody()}</div><p class="contactLine">${c('团队公共邮箱尚未公布。请通过','A team email address has not yet been published. Check the ')}${outside('contact',c('官网联系页','official contact page'))}${c('查看最新联系方式。复制提纲仅在本机完成，不会发送信息。',' for updates. Copying this outline does not send a message.')}</p></div>`
function utilities(k){
 return `<div class="wrap util">${slimhead('')}<h1>${nameOf(k)}</h1>${k==='credits'?`<div class="creditBody">${panel('credits')[1]}</div>`:`<p>${c('本站的资源检索、习题作答、学习进度与语言切换均在当前浏览器中完成。浏览器允许时，答题记录和模拟完成标记仅保存在本机，可在易错题库下方清除。刷新后，筛选条件和未完成的模拟步骤会清空。学习模块无需注册。','Searches, quiz answers, progress and language settings are handled within this browser. If storage is available, answers and completed tasks are stored locally. You can clear them in Practice. Reloading resets filters and unfinished simulations. No account is needed for the lessons.')}</p><p>${c('来源与延伸阅读中包含站外链接。访问外部网站时，适用相应网站的隐私说明。','External references and further reading are subject to their respective privacy policies.')}</p>${outside('privacy',c('网站隐私政策','Website privacy policy'))}`}</div>`+(k==='credits'?'':bottomLinks([['overview',c('两大方向与研究专题','Areas and topics')],['resources',c('浏览藻种、生物饵料和候选微藻','Browse strains, live feeds and candidate microalgae')],['collab',c('准备交流材料','Prepare an enquiry')]]))
}
const routes={learning:learningPage,training:trainingPage,practice:practicePage,team:teamPage,overview:overviewPage,collab:collabPage}
const sectionKey=k=>resKeys.includes(k)||catalog[k]?'resources':k==='simulations'||lesson[k]||k==='training'||k==='practice'?'learning':k==='overview'||k==='micro'||k==='macro'||k==='bloom'?'research':k
function render(){
 const markup=homeHTML(page!=="home")
 if(page==='home')return markup
 const body=routes[page]?routes[page]():lesson[page]?lessonDetail(page):research[page]?areaDetail(page):utilities(page)
 return markup.slice(0,markup.indexOf('<main')).replace('class="current" ','').replace('data-nav="'+sectionKey(page)+'"','class="current" aria-current="page" data-nav="'+sectionKey(page)+'"')+'<main id="home" tabindex="-1" class="inner">'+body+'</main>'+markup.slice(markup.indexOf('<footer>'))
}
