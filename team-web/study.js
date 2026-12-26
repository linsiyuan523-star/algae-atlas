const courseCount=labKeys.length

const studyMenu=()=>`<nav class="studyMenu wrap flex" aria-label="${t(navlearn)}">${['learning','simulations','training','practice'].map(k=>btn(k,k==='learning'?c('仪器模拟','Simulators'):nameOf(k),page===k?'active':'')).join('')}<span class="progress flex">${progressMark()}</span></nav>`
const labSet=[['全部课程','All lessons'],...lessonGroups.map(g=>g.title)]
const lessonSubjects={
 spec:['光密度与细胞数','Optical density and cell counts'],plate:['光程与吸光度','Path length and absorbance'],scope:['荧光图像与像素饱和','Image saturation'],fluo:['光合效率与光照经历','Light history and photosynthesis'],centr:['转速与离心力','Speed and centrifugal force'],probe:['水体的昼夜变化','Daily cycles in water']
}
const courseList=()=>{
 const list=labType?lessonGroups[labType-1].keys:labKeys
 return `<div class="split labFilters"><div class="filter" role="group" aria-label="${c('筛选课程','Filter lessons')}">${labSet.map((arr,i)=>`<button data-labtype="${i}" aria-pressed="${i===labType}">${t(arr)}</button>`).join('')}</div><span class="subtle" role="status">${c('共 '+list.length+' 节',list.length+' lessons')}</span></div>
<div class="machines">${list.map(k=>btn(k,`<span class="instrument">${instrumentArt(k)}<span class="fig">FIG. ${two(labKeys.indexOf(k)+1)}</span>${completed[k]?`<span class="answered">${icon('check')}${c('模拟完成','Complete')}</span>`:''}</span><span class="lessonName"><strong>${nameOf(k)}</strong>${icon('arr')}</span><span class="lessonQ">${LabRun.evaluate(k).goal}</span><span class="go6 split"><span class="flex">${icon('play')}${c('模拟操作','Simulator')}</span><small>${c('易错题 ','Quiz ')}${statQ(k).n} / 10</small></span>`,'machine')).join('')}</div>`
}
const caution=()=>`<p class="caution flex">${icon('note')}${c('网页使用示例数据和简化面板，供上机前练习。实际操作须接受现场培训，遵循本机说明书和实验室规定。','These simplified simulations use sample data. Follow supervised training, local rules and the manual for your instrument.')}</p>`
const learningPage=()=>band('learning',c('选择一台仪器，跟着提示练习操作。每台仪器配有 10 道易错题，答完即可查看解析、重练错题。','Choose one of 12 simulators. Practise the controls, then try 10 questions per instrument with feedback and retries.'),'lab','',[],'Lab Learning')+studyMenu()+`<div class="wrap lessons"><div id="courses">${courseList()}</div>${caution()}</div>`
const limits={
 spec:['要用 OD 估算细胞密度，先要知道同种藻在相应测量条件下，光密度与实际计数之间的关系。','To estimate cell density from OD, you need the relationship between OD and direct counts for the same alga under comparable measurement conditions.'],
 plate:['因此，即使各孔中的溶液浓度相同，只要光程不同，吸光度也可能不同。','The same solution can give different readings across wells if the optical path lengths differ.'],
 scope:['两处同样亮的区域，可能只是都超过了仪器的记录上限。','Two equally bright regions may simply have exceeded the recording limit.'],
 fluo:['比较两组读数时，需要结合测量前的光照经历，才能判断差异是否与处理有关。','Consider previous light exposure before attributing a difference between groups to the treatment.'],
 centr:['报告转速而缺少转子信息，读者就很难判断不同仪器给样品施加的离心场是否相同。','Without rotor information, rpm alone cannot tell you whether different instruments produced the same centrifugal field.'],
 probe:['比较不同池塘时，要留意采样时刻。清晨和傍晚的差异可能被误认为池塘之间的差异。','When comparing ponds, note sampling times. Morning and evening changes could be mistaken for differences between sites.']
}
const demo=()=>`<div class="demo"><div class="split"><b>${c('透光率与光密度','Transmittance and optical density')}</b><small>${c('示意计算','Model')}</small></div>
<div class="beam flex"><div class="beamStart">100%</div><div class="tube"></div><div id="beamAfter" style="--T:${trans/100}"></div><output for="transmit" id="odOutput">${odText()}</output></div>
<label for="transmit">${c('调节透光率','Change transmittance')} <b id="percent">${trans}%</b></label><input type="range" id="transmit" min="1" max="100" value="${trans}"><div class="tiny split"><span>1%</span><span>OD = −log₁₀ (I / I₀)</span><span>100%</span></div><button class="odLaunch flex" data-odfull="1">${icon("expand")}${c("进入交互式实验","Open interactive experiments")}${icon("arr")}</button></div>`
const odText=()=>'OD '+(trans===100?'0.000':(-Math.log10(trans/100)).toFixed(3))
const guideData=[
[['实验室安全','Lab safety'],['开始前','Before you start'],['我知道发生意外时应向谁报告吗？','Whom should I notify if something goes wrong?'],['先核对本实验室的培训要求、现场联系人和应急设施位置。没有完成对应培训的仪器，先向指导老师了解使用要求。','Confirm the local training requirements, contacts and emergency facilities. Ask your supervisor about training before using unfamiliar equipment.']],
[['样品与编号','Sample identity'],['样品管理','Sample records'],['一周后，还能从一张照片找到对应样品吗？','Could I trace this photograph to its sample a week later?'],['让样品编号贯穿原始记录、照片和数据表。同一编号关联来源、时间、记录人和处理组，避免靠颜色或摆放顺序辨认。','Use the same sample ID in notes, photos and tables. Record origin, time, recorder and group so that identification never depends on colour or position.']],
[['仪器登记','Instrument log'],['仪器使用','Equipment'],['另一个人能看懂这次测量的条件吗？','Could someone reconstruct the measurement conditions?'],['在预约与使用记录中注明仪器、日期和使用人。记录读数时保留单位、参比、数据文件名及当天观察到的异常。','Record the instrument, date and operator in the log. Keep units, reference, data file name and any anomalies alongside the reading.']],
[['重复与比较','Replication'],['数据解读','Interpretation'],['从同一份样品读取三次，能算三个独立样品吗？','Do three readings of one sample count as three independent samples?'],['重复读取能反映测量的稳定性。要判断不同样品之间的变异，需要追溯独立采样或独立处理的单位，并在记录表中分开标记。','Repeat readings describe measurement consistency. To assess variation between samples, identify the independently sampled or treated units and label them separately in the record.']],
[['观察与推断','Observation and inference'],['数据解读','Interpretation'],['“荧光更强”和“色素更多”需要同样的证据吗？','Do brighter fluorescence and more pigment require the same evidence?'],['把直接观察写在一栏，把可能的解释写在另一栏。比较荧光图像时，还要核对曝光条件、背景和信号是否饱和。','Separate direct observations from proposed explanations. When comparing fluorescence images, check exposure, background and saturation.']],
[['文件与备份','Files and backup'],['数据管理','Data stewardship'],['能否从最后一张图找到最初的读数？','Could you trace a final figure to the original readings?'],['保留原始文件，分析时另存副本。文件名包含日期、样品编号和版本，单独记录筛选和换算依据，并按团队要求备份。','Keep originals and work on copies. Include the date, sample ID and version in file names. Document exclusions and conversions and follow team backup practices.']]
]
const guide=()=>`<div class="guideHead split"><h2>${c('第一次进实验室','Your first lab visit')}</h2><span>${c('已核对','Reviewed')} ${doneSteps.length} / ${guideData.length}</span></div><div class="guideList">${guideData.map(([title,type,q,answer],i)=>`<div class="guideRow"><button class="toggleCheck" data-mark="${i}" aria-pressed="${doneSteps.includes(i)}" aria-label="${c('标记已核对','Mark reviewed')} · ${t(title)}">${icon('check')}</button><details ${opened.includes(i)?'open':''}><summary><b>${t(title)}</b><span>${t(q)}</span>${icon('down')}</summary><p>${t(answer)}</p></details></div>`).join('')}</div>`
let opened=[0]
const trainingPage=()=>`<div class="wrap">${slimhead('learning')}<h1>${nameOf('training')}</h1></div>${studyMenu()}<div class="wrap training"><div id="guideWrap">${guide()}</div><div class="split guideFoot"><small>${c('勾选只记录本次浏览的自查进度，不代表完成实验室培训。','Checks track this visit only. They do not certify lab training.')}</small>${jump('learning',c('浏览仪器课程','Browse instruments'))}</div></div>`
