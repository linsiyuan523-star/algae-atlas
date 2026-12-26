// Classroom models. All observations are synthetic, parameters are kept in memory.
const {simPage,selectSimulation,simAction}=(()=>{
  let current=0
  const initial=[[50],[160,0.5],[7,4],[58,3]],values=initial.map(v=>v.slice())
  const subjects=[['光学与成像','Optics & imaging'],['生长与生产','Growth & yield'],['生理与代谢','Physiology'],['数据分析','Data analysis']]
  const titles=[['透光率与光密度','Transmittance and optical density'],['个体数量与总生物量','Abundance and total biomass'],['光合与呼吸的平衡','Photosynthesis and respiration'],['重复读数与标准差','Repeat readings and standard deviation']]
  const presets=[
    [[100],[50],[25],[10],[1]],
    [[['基准','Reference'],[100,1]],[['更多、更轻','More, lighter'],[160,0.5]],[['更少、更重','Fewer, heavier'],[80,1.5]]],
    [[['净吸收','Uptake'],[7,4]],[['平衡','Balance'],[5,5]],[['净释放','Release'],[3,7]]],
    [[['集中但偏高','High & tight'],[58,1]],[['分散','Scattered'],[50,10]],[['集中且居中','Centred'],[50,1]]]
  ]
  const ranges=[
    [[['透光率','Transmittance'],1,100,1,'%']],
    [[['收获个体数','Harvested individuals'],20,200,1,''],[['平均个体质量','Mean individual mass'],0.1,2,0.1,' mg']],
    [[['总光合固碳速率','Gross C fixation'],0,10,0.5,''],[['呼吸释碳速率','Respiratory C release'],0,10,0.5,'']],
    [[['五次读数的均值','Mean of five readings'],40,60,1,''],[['相邻有序读数之差','Gap between sorted values'],0,10,1,'']]
  ]
  const selectSimulation=(index,T)=>{
    if(!Number.isInteger(+index)||!initial[+index])return
    current=+index
    if(current===0&&Number.isFinite(+T))values[0][0]=Math.min(100,Math.max(1,Math.round(+T)))
  }
  const green='#c1ee92',yellow='#ffcf86',blue='#7edcd1',gray='#c0d7d0',grid='#44706c'
  const round=(v,n=1)=>String(+v.toFixed(n)).replace('-','−')
  const signed=v=>(v>0?'+':'')+round(v)
  const textAt=(x,y,txt,anchor='middle',color=gray,size=15)=>`<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${size}" fill="${color}">${txt}</text>`
  const line=(x1,y1,x2,y2,color=grid,dash='',width=1)=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash||'none'}"/>`
  const point=(x,y,col)=>`<circle cx="${x}" cy="${y}" r="12" fill="${col}" opacity=".18"/><circle cx="${x}" cy="${y}" r="5.5" stroke="#103531" stroke-width="2" fill="${col}"/>`
  const bar=(x,y,w,col)=>`<rect x="${x}" y="${y}" width="${w}" height="24" rx="3.5" fill="${col}"/>`
  function optics([n]){
    const od=v=>-Math.log10(v/100),x=v=>58+4.74*v,y=v=>235-83*od(v),out=od(n).toFixed(3)
    let g=textAt(58,27,c('光密度 OD','Optical density (OD)'),'start')
    g+=textAt(535,27,c('透光率 '+n+'%',n+'% transmittance'),'end',green,17)
    for(let i=0;i<=4;i++){
      let v=235-i*41.5
      g+=line(58,v,532,v)+textAt(45,v+5,(i*.5).toFixed(1),'end')
    }
    for(const v of [0,20,40,60,80,100])g+=line(x(v),69,x(v),235,grid,'2 5')+textAt(x(v),258,v+'%')
    let d=''
    for(let i=4;i<=400;i++)d+=(i===4?'M':'L')+x(i/4).toFixed(2)+' '+y(i/4).toFixed(2)+' '
    g+=`<defs><linearGradient x1="0" x2="0" y1="0" y2="1" id="simFade"><stop stop-color="${green}" stop-opacity=".37"/><stop offset="1" stop-color="${green}" stop-opacity=".04"/></linearGradient></defs>
    <path d="${d} V235 H${x(1)} Z" fill="url(#simFade)"/><path d="${d}" stroke="${green}" stroke-width="3" fill="none" stroke-linecap="round"/>`
    g+=line(58,y(n),x(n),y(n),yellow,'5 4',1.3)+line(x(n),y(n),x(n),235,yellow,'5 4',1.3)+point(x(n),y(n),yellow)
    g+=textAt(x(n)+(n>=78?-12:12),y(n)-15,'OD '+out,n>=78?'end':'start',yellow,17)
    g+=textAt(295,289,c('透光率','Transmittance'))
    return [c('光密度','Optical density'),out,'OD = −log₁₀ ('+n+' / 100)',g,
      c(`样品透过的光强为参比的 ${n}%。透光率每减半，OD 都增加约 0.301。`,`Transmitted light is ${n}% of the reference. Each halving of transmittance adds about 0.301 to OD.`),
      c('依次选择 100%、50% 和 25%，比较两次 OD 的增量。','Choose 100%, 50% and 25% in turn. Compare the two increases in OD.'),
      c('细胞会吸收和散射光。仅凭 OD，不能直接推断细胞数。','Cells absorb and scatter light. OD alone does not give a cell count.')]
  }
  function biomass([n,m]){
    const total=+(n*m).toFixed(1),delta=total-100
    let g=textAt(22,28,c('单批收获总质量','Mass per harvest'),'start')
    for(const i of [0,100,200,300,400]){
      const x=33+i*1.24
      g+=line(x,62,x,236,grid,'3 5')+textAt(x,258,i)
    }
    g+=line(33,236,529,236)+textAt(281,287,c('总生物量 (mg)','Total biomass (mg)'))
    g+=line(157,61,157,236,blue,'6 5',1.7)
    g+=textAt(33,86,c('基准  ·  100 个 × 1 mg','Reference  ·  100 × 1 mg'),'start',gray,17)+textAt(530,86,'100 mg','end',blue,19)+bar(33,104,124,blue)
    g+=textAt(33,176,c(`当前  ·  ${n} 个 × ${round(m)} mg`,`Current  ·  ${n} × ${round(m)} mg`),'start',gray,17)+textAt(530,176,round(total)+' mg','end',green,19)+bar(33,194,1.24*total,green)
    const desc=(u,zh,en)=>c(zh+(u===0?'不变':(u>0?'增加 ':'减少 ')+round(Math.abs(u))+'%'),en+' '+(u===0?'is unchanged':(u>0?'rises ':'falls ')+round(Math.abs(u))+'%'))
    return [c('总生物量','Total biomass'),round(total)+' mg',`${n} × ${round(m)} mg = ${round(total)} mg`,g,
      c('与基准相比，','Compared with the reference, ')+desc(n-100,'个体数','the count')+c('，',', and ')+desc(delta,'总生物量','total biomass')+c('。','.'),
      c('把个体数增至 200，平均个体质量调到 0.5 mg。总生物量如何变化？','Try 200 individuals weighing 0.5 mg each. What happens to total biomass?'),
      c('这里比较一次收获的总质量。若要比较生产速率，还需知道生产周期。','The chart compares a single harvest. A production rate also requires the time taken.')]
  }
  function flux([p,r]){
    const net=p-r
    let g=textAt(24,28,c('碳收支  ·  相对单位','Carbon balance  ·  relative units'),'start')
    for(const tick of [-10,-5,0,5,10]){
      const x=278+tick*22
      g+=line(x,55,x,238,tick===0?gray:grid,tick===0?'':'3 4',tick===0?1.5:1)+textAt(x,258,signed(tick))
    }
    const labels=[c('总光合','Gross'),c('呼吸','Respiration'),c('净光合','Net')]
    ;[p,-r,net].forEach((v,i)=>{
      const y=71+i*65,col=i===0?green:i===1?yellow:blue
      g+=textAt(v>=0?258:298,y+18,labels[i]+'   '+signed(v),v>=0?'end':'start',col,17)
      g+=v===0?point(278,y+12,col):bar(278+Math.min(0,v*22),y,Math.abs(v*22),col)
    })
    g+=textAt(58,288,c('← 释碳','← Release'),'start',yellow)+textAt(498,288,c('固碳 →','Fixation →'),'end',green)
    return [c('净光合速率','Net photosynthetic rate'),signed(net),`${round(p)} − ${round(r)} = ${signed(net)}`,g,
      net===0?c('固碳与释碳速率相等，净值为零。','Carbon fixation and release balance. The net rate is zero.'):net>0?c('光合固定的碳多于呼吸释放的碳，净值为正。','Photosynthesis fixes more carbon than respiration releases. The net rate is positive.'):c('呼吸释放的碳多于光合固定的碳，净值为负。','Respiration releases more carbon than photosynthesis fixes. The net rate is negative.'),
      c('让两项速率相等，再一起提高。净值能描述各自的变化吗？','Set both rates equal and raise them together. Does the net rate reveal the change?'),
      c('同一时段内，以固碳为正，只计总光合和呼吸两项碳通量。','This two-flux model counts carbon fixation as positive and respiration as negative over the same interval.')]
  }
  function scatter([m,d]){
    const list=[-1,2,0,-2,1].map(i=>m+i*d),sd=Math.sqrt(list.reduce((sum,v)=>sum+(v-m)**2,0)/4)
    const y=v=>239-(v-10)*2.25,out=sd.toFixed(2)
    let g=textAt(55,28,c('五次重复读数','Five repeat readings'),'start')+textAt(535,28,c('参考值 50','Reference 50'),'end',yellow,16)
    for(const i of [20,40,60,80])g+=line(54,y(i),531,y(i),grid,'3 5')+textAt(39,y(i)+5,i,'end')
    g+=line(54,y(50),531,y(50),yellow,'6 4',1.5)+line(54,y(m),531,y(m),green,'',1.7)
    list.forEach((v,i)=>{
      const x=103+i*96
      g+=line(x,y(v),x,y(m),green,'2 3',2)+point(x,y(v),green)+textAt(x,y(v)-15,v,'middle','#f5ffef',17)+textAt(x,254,i+1)
    })
    g+=textAt(56,286,c('均值 '+m,'Mean '+m),'start',green,17)+textAt(530,286,c('读数序号','Reading number'),'end')
    return [c('样本标准差','Sample SD'),out,'s = √[Σ(xᵢ − x̄)² / (5 − 1)]',g,
      c(`均值为 ${m}，与参考值 50 的差为 ${signed(m-50)}。标准差反映五次读数的离散程度。`,`The mean is ${m}, a difference of ${signed(m-50)} from the reference of 50. SD describes the spread of these readings.`),
      c('将读数间距设为 0，再改变均值。五次读数都一样，是否就准确了？','Set the gap to zero and move the mean. Are identical readings necessarily accurate?'),
      c('这五次读数来自同一样品，不能当作五个独立样品。','All five readings represent one sample. They are not five independent samples.')]
  }


  const snapshot=()=>[optics,biomass,flux,scatter][current](values[current])
  const labelValue=i=>round(values[current][i])+ranges[current][i][4]
  const graph=([label,v,formula,svg])=>`<svg class="simPlot" viewBox="0 0 568 308" role="img" aria-label="${t(titles[current])} · ${label} ${v}"><title>${label} ${v}</title>${svg}</svg>`
  const reading=([label,v,formula])=>`<div class="simResult"><span>${label}</span><strong>${v}</strong></div><div class="simFormula">${formula}</div>`
  const controls=()=>ranges[current].map(([label,lo,hi,step,unit],i)=>`<div class="simSlider"><div class="split"><label for="simTune${i}">${t(label)}</label><output id="simOutput${i}" for="simTune${i}">${labelValue(i)}</output></div><input type="range" id="simTune${i}" data-simslider="${i}" min="${lo}" max="${hi}" step="${step}" value="${values[current][i]}" aria-valuetext="${labelValue(i)}"><div class="split simMinMax"><span>${lo}${unit}</span><span>${hi}${unit}</span></div></div>`).join('')
  const isPreset=i=>(current===0?presets[0][i]:presets[current][i][1]).every((v,j)=>values[current][j]===v)
  const presetBar=()=>presets[current].map((p,i)=>`<button data-simpreset="${i}" aria-pressed="${isPreset(i)}">${current===0?p[0]+'%':t(p[0])}</button>`).join('')
  const fullLabel=on=>icon(on?'close':'expand')+(on?c('退出全屏','Exit full screen'):c('全屏演示','Full screen'))
  function content(full){
    const model=snapshot()
    return `<div class="simNav split">
      <nav class="simSwitch flex" aria-label="${c('实验系列','Simulations')}">${subjects.map((s,i)=>`<button data-simtopic="${i}" aria-pressed="${i===current}">${t(s)}</button>`).join('')}</nav>
      <button data-simctrl="full" class="simFull flex" aria-pressed="${full}">${fullLabel(full)}</button>
    </div>
    <div class="simMain">
      <div class="simStage">
        <div class="simEyebrow flex"><i></i>${c('教学模拟','Classroom model')} <span>0${current+1} / 04</span></div>
        <h2 id="simName">${t(titles[current])}</h2>
        <div id="simCanvas">${graph(model)}</div>
      </div>
      <div class="simConsole">
        <div id="simRead">${reading(model)}</div>
        <div class="simSliders">${controls()}</div>
        <div class="simPresets flex" role="group" aria-label="${c('示例设置','Presets')}">${presetBar()}</div>
        <div class="simInfo" id="simInfo" aria-live="polite">${model[4]}</div>
        <button data-simctrl="reset" class="simReset flex"><svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/></svg>${c('重置参数','Reset values')}</button>
      </div>
    </div>
    <div class="simTask"><div><b>${c('试一试','Try it')}</b><p>${model[5]}</p></div><div><b>${c('解读提示','Interpretation')}</b><p>${model[6]}</p></div></div>`
  }
  const simPage=()=>`<div class="wrap">${slimhead('learning')}<h1>${c('交互式实验','Interactive experiments')}</h1></div>${studyMenu()}<section class="wrap simStudio" id="simStudio" aria-labelledby="simName"><div class="simWrap">${content(false)}</div></section>`
  function sync(){
    const model=snapshot()
    el('simCanvas').innerHTML=graph(model)
    el('simRead').innerHTML=reading(model)
    el('simInfo').textContent=model[4]
    values[current].forEach((v,i)=>{
      const slider=el('simTune'+i)
      if(+slider.value!==v)slider.value=v
      slider.setAttribute('aria-valuetext',labelValue(i))
      el('simOutput'+i).textContent=labelValue(i)
    })
    el('simStudio').querySelectorAll('[data-simpreset]').forEach((n,i)=>n.setAttribute('aria-pressed',String(isPreset(i))))
  }
  function theatre(root,on){
    if(root.classList.contains('simTheatre')===on)return
    root.classList.toggle('simTheatre',on)
    const btn=root.querySelector('[data-simctrl=full]')
    btn.innerHTML=fullLabel(on)
    btn.setAttribute('aria-pressed',String(on))
    btn.focus({preventScroll:true})
    if(on)root.scrollTop=0
  }
  function simAction(e){
    const root=el('simStudio')
    if(!root)return false
    const on=root.classList.contains('simTheatre')
    if(e.type==='fullscreenchange'){
      if(document.fullscreenElement===root||on)theatre(root,document.fullscreenElement===root)
      return false
    }
    if(e.type==='keydown'&&on){
      if(e.key==='Escape'){
        if(document.fullscreenElement===root)document.exitFullscreen().catch(()=>{})
        else theatre(root,false)
        return true
      }
      if(e.key==='Tab'){
        const all=root.querySelectorAll('button,input')
        if(!e.shiftKey&&e.target===all[all.length-1]){e.preventDefault();all[0].focus()}
        if(e.shiftKey&&e.target===all[0]){e.preventDefault();all[all.length-1].focus()}
      }
      if(e.key==='/'){e.preventDefault();return true}
      return false
    }
    if(!root.contains(e.target))return false
    if(e.type==='input'&&e.target.dataset.simslider!=null){
      const i=+e.target.dataset.simslider
      values[current][i]=+e.target.value
      sync()
      return true
    }
    if(e.type!=='click')return false
    const button=e.target.closest('button')
    if(!button)return false
    const d=button.dataset
    if(d.simtopic!=null){
      selectSimulation(+d.simtopic)
      root.querySelector('.simWrap').innerHTML=content(on)
      root.querySelector('[data-simtopic="'+current+'"]').focus({preventScroll:true})
    }else if(d.simpreset!=null){
      const preset=presets[current][+d.simpreset]
      values[current]=(current===0?preset:preset[1]).slice()
      sync()
    }else if(d.simctrl==='reset'){
      values[current]=initial[current].slice()
      sync()
    }else if(d.simctrl==='full'){
      if(on){
        if(document.fullscreenElement===root)document.exitFullscreen().catch(()=>{})
        else theatre(root,false)
      }else{
        theatre(root,true)
        try{if(root.requestFullscreen&&document.fullscreenEnabled!==false)root.requestFullscreen().catch(()=>{})}catch{}
      }
    }else return false
    return true
  }
  return {simPage,selectSimulation,simAction}
})()
