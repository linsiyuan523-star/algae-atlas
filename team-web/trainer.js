moreRefs.oxygen.unshift(['YSI · ProODO optical dissolved oxygen meter, p. 14','https://www.ysi.com/File%20Library/Documents/Manuals/626279-YSI-ProODO-User-Manual-RevC.pdf#page=14'])
Object.assign(icons,{
 restore:'<path d="M4 4v6h6M4 10a8.6 8.6 0 1 1 .8 6"/>',
 alert:'<path d="M12 3L2 20h20L12 3zm0 6v5m0 2.5v.5"/>',
 play:'<path d="M7 4l12 8-12 8z"/>'
})
const completed={},bank={},cursor={},missed={},storageKey='gdou.study.6.1'
let mode=0,canStore=false,reviewQ=null,qRedo=false,confirmErase='',report=false
for(const k of labKeys){
 bank[k]=[lab[k],...moreQ[k]]
 cursor[k]=0
}
const idQ=(k,i)=>k+'_'+i
const totalQ=labKeys.reduce((z,k)=>z+bank[k].length,0)
function loadProgress(){
 try{
 const keep=JSON.parse(localStorage.getItem(storageKey)||'{}')
 for(const k of labKeys){
  if(keep.completed?.[k]===true)completed[k]=true
  bank[k].forEach((v,i)=>{
   const p=idQ(k,i),a=keep.answers?.[p]
   if(Number.isInteger(a)&&[0,1,2].includes(a))answers[p]=a
   if(keep.missed?.[p]===true)missed[p]=true
  })
  cursor[k]=Math.max(0,bank[k].findIndex((v,i)=>answers[idQ(k,i)]==null))
 }
 }catch{}
 saveProgress()
}
function saveProgress(){
 try{localStorage.setItem(storageKey,JSON.stringify({completed,answers,missed}));canStore=true}catch{canStore=false}
}
const statQ=(k)=>{let n=0,good=0,bad=[],ever=0
 bank[k].forEach((item,i)=>{
  const a=answers[idQ(k,i)]
  if(missed[idQ(k,i)])ever++
  if(a==null)return
  n++;if(a===item.correct)good++;else bad.push(i)
 })
 return {n,good,bad,ever}
}
const answered=()=>Object.keys(answers).length,correctCount=()=>labKeys.reduce((n,k)=>n+statQ(k).good,0)
const progressMark=()=>`<small>${c('模拟完成 ','Tasks ')}${Object.keys(completed).length} / 12　 ${c('已答 ','Answered ')}${answered()} / ${totalQ}</small><span><i style="width:${answered()/totalQ*100}%"></i></span>`
const mbtn=(i,caption)=>`<button class="flex" data-mode="${i}" aria-pressed="${mode===i}">${icon(['play','note','list'][i])}${caption}</button>`
const tabBar=k=>`<div class="lessonModes flex" role="group" aria-label="${c('学习内容','Lesson sections')}">${mbtn(0,c('模拟操作','Simulator'))}${mbtn(1,c('原理与记录','Principles'))}${mbtn(2,c('易错题','Quiz')+' · 10')}</div>`
const theory=k=>{
 const a=lab[k]
 return `<div class="lessonGrid"><aside><div class="device"><div class="fig">FIG. ${two(labKeys.indexOf(k)+1)}</div>${instrumentArt(k)}</div>
 <div class="directory">${tagLine(c('课程目录','All lessons'))}${labKeys.map((x,j)=>btn(x,`<span>${two(j+1)}</span>${nameOf(x)}${completed[x]?icon('check'):''}`,'flex '+(x===k?'active':''))).join('')}</div></aside>
 <article>${tagLine(t(a.subject||lessonSubjects[k]))}<h2 class="lede">${t(lesson[k][3])}</h2>
 <div class="what"><div class="signal">${icon(k)}<b>${t(a.signal)}</b></div><p>${t(a.principle)}</p><p>${t(a.limit||limits[k])}</p></div>
 ${k==='spec'?demo():k==='balance'?massDemo():k==='chamber'?beadDemo():''}<div class="logItems"><b>${c('记录要点','What to record')}</b>${a.record.map(p=>`<span>${t(p)}</span>`).join('')}</div>
 <div class="actions"><button class="btn dark" data-mode="0">${c('进入模拟操作','Open simulator')}${icon('arr')}</button><button class="link" data-mode="2">${c('练习易错题','Test yourself')}${icon('arr')}</button></div>
 <div class="refs">${tagLine(c('参考资料','Reading'))}${[a.ref,a.ref2,...moreRefs[k]].map(refLink).join('')}</div></article></div>`
}
function qNav(k){
 const s=statQ(k),rev=reviewQ?.k===k
 return `<div class="qNumbers flex">${bank[k].map((v,i)=>{
 const ans=answers[idQ(k,i)],cls=ans==null?'':ans===v.correct?'hit':'miss'
 return `<button data-qnum="${i}" class="${cls}" aria-current="${!report&&cursor[k]===i?'step':'false'}" aria-label="${c('第 '+(i+1)+' 题','Question '+(i+1))} ${!cls?c('未答','open'):cls==='hit'?c('正确','correct'):c('答错','wrong')}">${two(i+1)}${cls?icon(cls==='hit'?'check':'close'):''}</button>`
 }).join('')}</div><div class="qProgress split"><span>${rev?c('错题重练','Retry mistakes')+'　'+(reviewQ.i+1)+' / '+reviewQ.ids.length:c('已答 ','Answered ')+s.n+' / 10　'+c('答对 ','Correct ')+s.good}</span><div class="flex">${rev?qAction('leave',c('退出重练','Exit review')):s.bad.length?qAction('wrong',c('重练错题','Retry mistakes')+' ('+s.bad.length+')'):''}${''}</div></div>`
}
const qAction=(a,name,cls='rText')=>`<button class="${cls}" data-qact="${a}">${name}</button>`
const qKey=()=>page==='practice'?labKeys[pract]:page
function qCard(k){
 const v=bank[k][cursor[k]],a=qRedo?null:answers[idQ(k,cursor[k])],ok=a===v.correct,s=statQ(k),rev=reviewQ?.k===k
 const nextText=rev?(reviewQ.i===reviewQ.ids.length-1?c('完成重练','Finish review'):c('下一道错题','Next mistake')):s.n===10&&!qRedo?c('查看成绩','View results'):c('下一题','Next question')
 return `<div class="quizBox" id="exercise">${qNav(k)}<h3>${safe(t(v.case))}</h3><div class="choices">${v.options.map((o,i)=>`<button class="flex ${a!=null?(i===v.correct?'yes':a===i?'no':''):''}" data-answer="${i}" aria-pressed="${a===i}" ${a!=null?'disabled':''}><span>${'ABC'[i]}</span>${safe(t(o))}${a!=null&&(a===i||i===v.correct)?icon(i===v.correct?'check':'close'):''}</button>`).join('')}</div>
 ${a!=null?`<div class="solution ${ok?'good':''}" role="status"><div class="split"><b>${ok?c('回答正确','Correct'):c('正确答案为 ','Correct answer ')+ 'ABC'[v.correct]}</b>${qAction('retry',c('重新作答','Try again'))}</div><p>${safe(t(v.why))}</p></div>`:''}
 <div class="split quizFoot">${rev?qAction('leave',c('返回全部题目','All questions')):qAction('prev',icon('prev')+c('上一题','Previous'),'flex rText')}${qRedo&&!rev?qAction('leave',c('取消重答','Cancel retry')):''}${rev&&a==null?`<small>${c('请选择一个答案','Select an answer')}</small>`:qAction('next',nextText+icon('arr'),'btn dark')}</div></div>`
}
const summaryQ=k=>{
 const s=statQ(k),next=(labKeys.indexOf(k)+1)%courseCount
 return `<div class="quizBox finishQ">${qNav(k)}<h2>${nameOf(k)}　${s.good} / 10</h2><p>${s.n===10?(s.bad.length?c('选择橙色题号查看解析，或集中重练错题。','Select an orange number for its explanation, or retry mistakes.'):c('全部答对。试试不看提示，重新完成一次模拟操作。','All correct. Try the simulator again without looking at hints.')):c('已完成本轮错题重练。还剩 '+(10-s.n)+' 道题未作答。','Review complete. '+(10-s.n)+' questions remain.')}</p><p class="qEver">${c('曾答错 ','Ever missed ')+s.ever+c(' 题，已订正 ',' · Corrected ')+(s.ever-s.bad.length)+c(' 题。成绩以最近一次作答为准。','. Scores reflect your latest answers.')}</p>
 <div class="actions">${s.n<10?qAction('resume',c('继续答题','Continue'),'btn dark'):s.bad.length?qAction('wrong',c('重练错题','Retry mistakes'),'btn dark'):`<button class="btn dark" data-test="${next}">${c('下一组','Next set')}${icon('arr')}</button>`}${qAction('again',c('重新练习本组','Restart set'))}</div>${confirmErase===k?`<div class="rConfirm">${c('清除这一组 10 道题的答题记录？','Clear the answers for this set of 10?')} ${qAction('erase',c('确认重置','Reset'))} ${qAction('cancel',c('取消','Cancel'))}</div>`:''}</div>`
}
const qBody=k=>report?summaryQ(k):qCard(k)
const recordNote=()=>`<div class="saveLine split"><span>${canStore?c('答题记录和已完成的模拟保存在当前浏览器。更换设备或移动文件后，进度可能无法保留。','Answers and completed tasks are stored in this browser. Changing devices or file paths may reset them.'):c('当前浏览器无法保存进度，关闭或刷新页面后记录会清空。','Storage unavailable. Progress will reset on reload.')}</span>${page==='practice'?qAction('purge',c('清除学习记录','Clear progress')):''}</div>${confirmErase==='all'?`<div class="rConfirm">${c('清除全部答题记录和模拟完成标记？','Clear all answers and task completions?')} ${qAction('eraseAll',c('确认清除','Clear all'))} ${qAction('cancel',c('取消','Cancel'))}</div>`:''}`
function lessonDetail(k){
 const i=labKeys.indexOf(k)
 return `<div class="wrap learnDetail work6">${slimhead('learning',roll(labKeys,k))}
 <div class="rHeading split"><h1>${nameOf(k)}</h1>${tabBar(k)}</div>
 <div id="rTab">${mode===0?`<div id="run">${LabRun.stage(k)}</div>`:mode===1?theory(k):`<div class="qPair"><aside><div class="device"><span class="fig">FIG. ${two(i+1)}</span>${instrumentArt(k)}</div><div class="qDesc"><b>${c('核心易错题','Common mistakes')}</b><p>${t(lesson[k][3])}</p>${jump('practice',c('全部 120 道题','All 120 questions'))}</div></aside><div id="qBody">${qBody(k)}</div></div>`}</div>
 ${mode===2?recordNote():caution()}</div>`
}
function practiceContent(){
 const k=qKey()
 return `<div class="practiceGrid"><aside><div class="split"><b>${c('按仪器练习','Question sets')}</b><small>${c('已答','Answered')}</small></div>${labKeys.map((x,j)=>`<button data-test="${j}" class="flex ${j===pract?'active':''}"><span>${two(j+1)}</span>${nameOf(x)}<em>${statQ(x).n}/10</em></button>`).join('')}</aside>
 <div><div class="split practiceTitle"><h3>${nameOf(k)}</h3>${jump(k,c('打开模拟操作','Simulator'))}</div><div id="qBody">${qBody(k)}</div></div></div>${recordNote()}`
}
const practicePage=()=>`<div class="wrap work6">${slimhead('learning')}<div class="rHeading split"><h1>${nameOf('practice')}</h1><small>${c('12 种仪器　·　每种 10 题','12 instruments · 10 questions each')}</small></div></div>`+studyMenu()+`<div class="wrap practice" id="session">${practiceContent()}</div>`
const resetQ=()=>{qRedo=false;reviewQ=null;confirmErase='';report=false}
function refreshQuestions(top=false){
 if(page==='practice'){
 el('session').innerHTML=practiceContent();$('.progress').innerHTML=progressMark()
 }else el('qBody').innerHTML=qBody(page)
 const box=el('qBody')
 if(top&&box.getBoundingClientRect().top<86)box.scrollIntoView({block:'start',behavior:'instant'})
}
function learnAction(d){
 if(d.how){
  showGuide=!showGuide
  const toggle=$('[data-how]')
  toggle.setAttribute('aria-expanded',showGuide)
  toggle.innerHTML=icon("list")+(showGuide?c("收起步骤","Hide steps"):c("查看步骤","Show steps"))
  el('walk6').hidden=!showGuide
  return true
 }
 if(d.do){LabRun.interact(d.do);return true}
 if(d.mode!=null){mode=+d.mode;resetQ();draw(0);focusOn('.lessonModes [aria-pressed=true]');return true}
 if(d.test!=null){
 pract=+d.test;resetQ()
 if(page==='practice')refreshQuestions(true)
 else{route('practice');pract=+d.test;refreshQuestions(true)}
 return true
 }
 if(d.qact==null&&d.qnum==null&&d.answer==null)return false
 const k=qKey(),s=statQ(k),i=cursor[k],id=idQ(k,i),a=d.qact
 const nextOpen=()=>{for(let z=1;z<=10;z++){const j=(i+z)%10;if(answers[idQ(k,j)]==null){cursor[k]=j;return}}report=true}
 if(d.qnum!=null){resetQ();cursor[k]=+d.qnum}
 if(d.answer!=null){
 answers[id]=+d.answer;if(+d.answer!==bank[k][i].correct)missed[id]=true
 qRedo=false;saveProgress()
 }
 if(a==='leave')resetQ()
 if(a==='retry')qRedo=true
 if(a==='prev'){resetQ();cursor[k]=(i+9)%10}
 if(a==='next'){
 if(reviewQ){
 if(++reviewQ.i===reviewQ.ids.length){reviewQ=null;report=true;qRedo=false}
 else{cursor[k]=reviewQ.ids[reviewQ.i];qRedo=true}
 }else{qRedo=false;nextOpen()}
 }
 if(a==='report'||a==='resume'){resetQ();if(a==='report')report=true;else nextOpen()}
 if(a==='wrong'&&s.bad.length){
 resetQ();reviewQ={k,ids:s.bad,i:0};cursor[k]=s.bad[0];qRedo=true
 }
 if(a==='again')confirmErase=k
 if(a==='cancel')confirmErase=''
 if(a==='purge')confirmErase='all'
 if(a==='erase'||a==='eraseAll'){
 for(const x of a==='erase'?[k]:labKeys){
  for(let j=0;j<10;j++){delete answers[idQ(x,j)];delete missed[idQ(x,j)]}
  cursor[x]=0
  if(a==='eraseAll'){delete completed[x];delete LabRun.state[x]}
 }
 resetQ();saveProgress()
 }
 refreshQuestions(!['again','purge','cancel'].includes(a)&&d.answer==null)
 if(d.answer!=null){
  focusOn('[data-qact=next]')
  const out=$('.solution')
  if(out&&out.getBoundingClientRect().bottom>innerHeight-60)out.scrollIntoView({block:'center'})
 }else if(a==='again'||a==='purge')$('.rConfirm')?.scrollIntoView({block:'nearest'})
 else if(!report)focusOn('[data-answer]:not(:disabled)')
 return true
}
