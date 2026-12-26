let sampleMg=25,zeroTaken=false,beadCount=40,squareCount=4,quickKey='balance'
const benchNames={balance:['称量','Weighing'],chamber:['计数','Counting'],spec:['光密度','Optical density']}
const displayMass=()=>((zeroTaken?0:12)+sampleMg/1000).toFixed(4)
function massPanel(){
 return `<div class="benchDiagram weighed">
 <div class="scaleArt" aria-hidden="true">${instrumentArt('balance')}</div>
 <div class="massText"><span>${c('天平示值','Display reading')}</span><output id="scaleReading" for="weighLoad" aria-live="polite">${displayMass()} <small>g</small></output><span id="tareState">${zeroTaken?c('已扣除空皿质量','Empty dish subtracted'):c('包含空皿质量','Includes empty dish')}</span></div></div>`
}
function massDemo(){
 return `<div class="demo labMini" id="balanceDemo">
 <div class="split miniH"><b>${c('分析天平','Analytical balance')}</b><small>${c('空皿 12.0000 g','Dish 12.0000 g')}</small></div>
 <div id="massPanel">${massPanel()}</div>
 <div class="miniChoice split"><span>${c('显示方式','Display')}</span><span class="inlineSwitch">${[c('未去皮','Gross'),c('空皿去皮','Tared')].map((n,i)=>`<button data-tare="${i}" aria-pressed="${Number(zeroTaken)===i}">${n}</button>`).join('')}</span></div>
 <div class="miniSlider"><label class="split" for="weighLoad">${c('样品净质量','Net sample mass')}<b id="sampleMg">${sampleMg.toFixed(1)} mg</b></label><input type="range" min="0" max="100" step="0.1" id="weighLoad" value="${sampleMg}"></div>
 <div class="miniTips">${c('切换去皮状态，看看哪些数值发生了变化。','Switch the tare setting. Which mass changes on the display?')}</div>
 ${demoEnd('balance')}</div>`
}
function beadArt(){
 const per=Math.sqrt(squareCount)
 let a=`<svg viewBox="0 0 154 154" width="100%" height="100%" aria-hidden="true"><rect x="1" y="1" width="152" height="152" rx="9" fill="#052b2c" stroke="#478373"/>`
 const w=128/per
 for(let i=0;i<squareCount;i++){
  const cx=10+(i%per)*(w+6),cy=10+Math.floor(i/per)*(w+6),v=w+(per===1?6:0)
  a+=`<rect x="${cx}" y="${cy}" width="${v}" height="${v}" fill="#13493f" stroke="#9ed7bd" stroke-width="1.3"/>`
  for(let m=1;m<4;m++)a+=`<path d="M${cx} ${cy+m*v/4}h${v}M${cx+m*v/4} ${cy}v${v}" stroke="#6ea28e" stroke-width="0.65"/>`
  const n=Math.floor((beadCount+squareCount-1-i)/squareCount)
  const grid=per===1?10:5
  for(let j=0;j<n;j++){
   const ix=(j*(per===1?37:7)+13*i+3)%(grid*grid)
   let x=cx+(ix%grid+.5+.17*Math.sin((j+2)*(i+5)))*v/grid
   let y=cy+(Math.floor(ix/grid)+.5+.17*Math.cos((j+1)*(i+1)))*v/grid
   a+=`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${per===1?3.48:3.1}" fill="#d3f68e" stroke="#c3ffbb" stroke-width=".65"/>`
  }
 }
 return a+'</svg>'
}
const beadResult=()=>fmt(Math.round(beadCount*10000/squareCount))
const volumeText=()=>(squareCount/10).toFixed(1)+' μL'
function beadPanel(){
 return `<div class="benchDiagram counted"><div id="beadArt">${beadArt()}</div><div class="massText"><span>${c('微球数密度','Bead concentration')}</span><output id="beadResult" for="beadCount" aria-live="polite">${beadResult()}</output><span>${c('颗/mL','beads/mL')}　·　${c('体积','Volume')} <b id="beadVol">${volumeText()}</b></span></div></div>`
}
function beadDemo(){
 return `<div class="demo labMini" id="beadDemo">
 <div class="split miniH"><b>${c('血细胞计数板','Hemocytometer')}</b><small>${c('每大格 0.1 μL','0.1 μL per square')}</small></div>
 <div id="beadPanel">${beadPanel()}</div>
 <div class="miniChoice split"><span>${c('计数面积','Area counted')}</span><span class="inlineSwitch">${[1,4].map(n=>`<button data-squares="${n}" aria-pressed="${squareCount===n}">${c(n+' 个大格',n===1?'1 square':'4 squares')}</button>`).join('')}</span></div>
 <div class="miniSlider"><label class="split" for="beadCount">${c('微球总数','Total beads')}<b id="beadLabel">${beadCount}</b></label><input type="range" min="4" max="80" step="1" id="beadCount" value="${beadCount}"></div>
 <div class="miniTips">${c('保持微球总数不变，比较一个大格与四个大格的结果。','Hold the total constant and compare one large square with four.')}</div>
 ${demoEnd('chamber')}</div>`
}
const demoEnd=k=>page==='home'?btn(k,icon('note')+c('进入仪器模拟','Open simulator')+icon('arr'),'odLaunch flex'):''
function benchHome(){
 return `<div class="simPreview"><div class="quickTabs split"><span>${c('模拟读数','Try a reading')}</span><div class="flex" role="group" aria-label="${c('模拟读数','Reading models')}">${Object.entries(benchNames).map(([k,name])=>`<button data-quick="${k}" aria-pressed="${quickKey===k}">${t(name)}</button>`).join('')}</div></div>${quickKey==='balance'?massDemo():quickKey==='chamber'?beadDemo():demo()}</div>`
}
function benchSwitch(d){
 if(d.quick){
  quickKey=d.quick;el('miniBench').innerHTML=benchHome();focusOn('[data-quick="'+quickKey+'"]');return true
 }
 if(d.tare!=null){
  zeroTaken=d.tare==='1';el('massPanel').innerHTML=massPanel()
  document.querySelectorAll('[data-tare]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tare===d.tare)));return true
 }
 if(d.squares){
  squareCount=+d.squares;el('beadPanel').innerHTML=beadPanel()
  document.querySelectorAll('[data-squares]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.squares===d.squares)));return true
 }
 return false
}
function benchInput(input){
 if(input.id==='weighLoad'){
  sampleMg=+input.value;el('sampleMg').textContent=sampleMg.toFixed(1)+' mg';el('scaleReading').innerHTML=displayMass()+' <small>g</small>';return true
 }
 if(input.id==='beadCount'){
  beadCount=+input.value;el('beadLabel').textContent=beadCount;el('beadArt').innerHTML=beadArt();el('beadResult').textContent=beadResult();return true
 }
 return false
}
