// Standalone, illustrative teaching instruments. No connections to physical hardware.
const LabRun=(()=>{
const cache={},ops={}
const mint='#c4f599',ice='#83e2d5',warm='#ffcd89',soft='#b9d8cf',dim='#507d76'
const many=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
const lin=(x,y,u,v,col=dim,w=1,ex='')=>`<path d="M${x} ${y}L${u} ${v}" fill="none" stroke="${col}" stroke-width="${w}" ${ex}/>`
const dot=(x,y,r,f,sc='none',w=1)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${sc}" stroke-width="${w}"/>`
const rect=(x,y,w,h,f,rad=5,stroke='none')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rad}" fill="${f}" stroke="${stroke}"/>`
const txt=(x,y,msg,color=soft,font=15,anchor='middle')=>`<text fill="${color}" font-size="${font}" x="${x}" y="${y}" text-anchor="${anchor}">${msg}</text>`
const graph=(content)=>`<svg class="runSvg" viewBox="0 0 520 244" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="steel6"><stop stop-color="#71a9a1"/><stop offset=".38" stop-color="#f6fff2"/><stop offset="1" stop-color="#78a9a0"/></linearGradient><linearGradient id="pool6" x2="0" y2="1"><stop stop-color="#82efe1" stop-opacity=".55"/><stop offset="1" stop-color="#278f88" stop-opacity=".38"/></linearGradient><radialGradient id="dial6"><stop stop-color="#48817b"/><stop offset="1" stop-color="#174446"/></radialGradient></defs>${content}</svg>`
const steel='url(#steel6)',pool='url(#pool6)',dial='url(#dial6)'
const boxArt=(k,x=4,y=12,w=272,h=200)=>instrumentArt(k).replace('width="100%" height="100%"',`x="${x}" y="${y}" width="${w}" height="${h}"`)
const lcd=(x,y,caption,result,unit,col=mint,width=223)=>rect(x,y,width,113,'#062524',9,'#539387')+txt(x+16,y+27,caption,soft,15,'start')+txt(x+16,y+70,result,col,result.toString().length>8?31:37,'start')+txt(x+16,y+97,unit,ice,15,'start')
const act=(id,l,on=null,cls='')=>`<button class="rBtn ${cls}" data-do="${id}" ${on==null?'':'aria-pressed="'+!!on+'"'}>${l}</button>`
const group=(name,str,extra='')=>`<div class="rGroup"><div class="rLabel split"><span>${name}</span>${extra}</div><div class="rButtons">${str}</div></div>`
const options=(title,labels,val,prefix='v',extra='')=>group(title,labels.map((v,i)=>act(prefix+i,v,i===val)).join(''),extra)
const slide=(title,val,min,max,step,unit='',key='dial')=>`<label class="rGroup rRange"><span class="rLabel split"><span>${title}</span><b data-scale="${key}">${val}${unit}</b></span><input type="range" data-dial="${key}" min="${min}" max="${max}" step="${step}" value="${val}" aria-label="${title}"><span class="rEnds split"><small>${min}${unit}</small><small>${max}${unit}</small></span></label>`
const hitPoint=(id,x,y,label,pressed,extra='',size=11)=>`<button class="livePoint ${extra}" data-do="${id}" style="left:${x/5.2}%;top:${y/2.44}%;width:${size}%" aria-label="${label}" aria-pressed="${pressed}">${label}</button>`
const badge=(id,lab)=>`<button data-do="${id}" class="rText">${lab}</button>`
const wrap=(picture,ov='')=>`<div class="rGraph">${graph(picture)}${ov}</div>`
const waitlab=()=>c('等待稳定','Wait for stability'),record=()=>c('记录读数','Record reading'),verify=()=>c('检查结果','Check result')
const setNum=(a,p,n)=>a.startsWith(p)&&/^\d+$/.test(a.slice(p.length))?+a.slice(p.length):n
function frame(goal,steps,pic,display,controls,button,guide,recap,stage=''){
 return {goal,steps,pic,display,controls,button,guide,recap,stage}
}
function warn(s,cn,en){s.warn=[cn,en]}
const define=(key,start,run)=>ops[key]={start,run}
define('balance',{load:0,door:1,tare:0,steady:0},(s,a)=>{
 const load=setNum(a,'v',s.load)
 if(load!==s.load){
  if(!s.door)warn(s,'先打开防风门，再更换称量皿。','Open the draft shield before changing the load.')
  else {s.load=load;s.steady=0}
 }
 if(a==='door'){s.door=1-s.door;s.steady=0}
 if(a==='wait'){
  if(s.door)warn(s,'防风门还开着，气流会影响天平示值。','The shield is open. Air currents can affect the reading.')
  else s.steady=1
 }
 if(a==='tare'){
  if(s.load!==1)warn(s,'本次要扣除空皿质量。请只放空皿，带样去皮会把样品质量也扣掉。','Tare with the empty dish alone. Taring with the load would subtract the sample too.')
  else if(!s.steady)warn(s,'关好防风门并等待稳定标记出现，再按去皮键。','Close the shield and wait for a stable reading before taring.')
  else s.tare=1
 }
 const value=([0,120000,120250][s.load]-(s.tare?120000:0))/10000
 const guide=!s.tare&&s.load!==1?c('本机已调平、校准并归零。先放入空称量皿。','Levelled, calibrated and zeroed. Start with the empty dish.'):s.tare&&s.load!==2?c('取出空皿，在天平外加样，再放回同一个皿。','Remove the dish, add the sample off the balance, then replace the same dish.'):s.door?c('关上防风门，避免气流干扰。','Close the shield to limit drafts.'):!s.steady?c('等待读数稳定后再操作。','Wait for the stability indicator.'):!s.tare?c('核对空皿质量，再按 TARE 扣除。','Check the empty mass and press TARE.'):c('读出净质量，注意屏幕单位为 g。','Read the net mass in grams.')
 if(a==='commit'){
  if(!s.tare)warn(s,'还没有扣除空皿质量。用空皿去皮后再测带样皿。','The dish has not been tared. The gross mass includes the dish.')
  else if(s.load!==2||!s.steady)warn(s,'请将同一只带样皿放回秤盘，关门后等待稳定。','Return the loaded dish, close the shield and wait for a stable reading.')
  else s.done=true
 }
 let pic=boxArt('balance',-4,10,291,213)+lcd(283,42,c(s.tare?'净质量':'示值',s.tare?'Net mass':'Reading'),value.toFixed(4)+' g',s.steady?c('● 已稳定','● Stable'):c('≈ 未稳定','≈ Unstable'),s.steady?mint:warm)
 if(s.load)pic+=`<ellipse cx="138" cy="133" rx="30" ry="9" fill="#f5f8df" stroke="#418277"/>`+(s.load===2?`<path d="M117 133Q136 105 158 133Z" fill="#eba34d"/>`:'')
 if(s.door)pic+=lin(27,36,77,36,mint,2)+lin(27,36,36,30,mint,2)+lin(27,36,36,42,mint,2)
 return frame(c('用空皿去皮，测出样品净质量。','Tare the empty dish and weigh the sample.'),[[c('空皿去皮','Tare'),s.tare],[c('带样称量','Weigh'),s.tare&&s.load===2&&s.steady],[c('记录','Log'),s.done]],wrap(pic+txt(394,187,s.door?c('防风门已开','Shield open'):c('防风门已关','Shield closed'),s.door?warm:ice,17)),[c('秤盘','Pan'),[c('空载','Empty'),c('空皿','Dish'),c('带样皿','Loaded')][s.load],s.tare?'NET':'GROSS'],options(c('放置物品','Pan load'),[c('移走','Remove'),c('空皿','Dish'),c('带样皿','Loaded dish')],s.load)+group(c('防风门与读数','Draft shield and reading'),act('door',s.door?c('关门','Close'):c('开门','Open'))+act('wait',waitlab())+act('tare',c('去皮 TARE','TARE'),!!s.tare)),record(),guide,c('12.0250 − 12.0000 = 0.0250 g，即 25.0 mg。去皮扣除了空皿质量，不能消除天平误差。','12.0250 − 12.0000 = 0.0250 g, or 25.0 mg. Taring removes the dish mass, not measurement error.'))
})
define('pipette',{dial:80,step:0},(s,a,val)=>{
 const seq=['tip','press','dip','release','move','press','blow','remove','release','eject']
 const todo=[c('调到 100 μL，装好匹配的吸头。','Set 100 μL and fit a compatible tip.'),c('吸头仍在空气中，按到第一挡并保持。','Hold at the first stop while the tip is in air.'),c('保持第一挡，将吸头尖端垂直浅浸入水。','Hold the first stop and dip the tip just under water.'),c('缓慢松开按钮，待水进入吸头。','Release slowly to draw water into the tip.'),c('短暂停留，提起吸头，移至接收杯内壁。','Pause briefly, withdraw and touch the receiving wall.'),c('沿接收杯内壁按至第一挡，排出主体液体。','Press to the first stop against the receiving wall.'),c('继续压到第二挡，吹出残液。','Press through to the second stop to expel residual water.'),c('保持按下，移出吸头，防止回吸。','Keep the button depressed while withdrawing.'),c('在空气中缓慢松开按钮。','Release slowly in air.'),c('在指定收集盒上方退下吸头。','Eject the tip into the designated receptacle.'),c('检查量程与已完成的动作，然后记录。','Check the setting and record the transfer.')]
 if(a==='dial'){s.dial=val;if(s.step>0){s.step=0;warn(s,'设定体积已变，本次演示从装吸头重新开始。','Volume changed. Start again with a new tip.')}}
 if(seq.includes(a)){
 if(a===seq[s.step]&&s.dial===100)s.step++
 else if(s.dial!==100)warn(s,'任务要求 100 μL。先用量程内的刻度设好体积。','The target is 100 μL. Set that volume first.')
 else if(a==='blow'&&s.step<4)warn(s,'正向移液从第一挡开始。压至第二挡再吸水会多吸入一段液体。','Forward pipetting starts at the first stop. Starting at the second aspirates excess liquid.')
 else if(a==='release'&&s.step===7)warn(s,'吸头还在接收杯内，先保持按压并移出，避免回吸。','Keep the plunger down and withdraw before releasing to avoid drawing water back.')
 else s.warn='guide'
 }
 if(a==='commit'){if(s.step===10)s.done=true;else s.warn='guide'}
 const j=s.step,asp=j===4||j===5,full=j>=7,press=[2,3,6].includes(j)?1:[7,8].includes(j)?2:0
 let x=[2,3,4].includes(j)?96:j>=5&&j<=7?264:177,y=j===3||j===4?43:j>=5&&j<=7?32:2
 const cup=(x,height,label)=>rect(x-46,214-height,92,height,'#47bfbd88',2)+`<path d="M${x-47} 152v63h94v-63" fill="#79dac017" stroke="#c2e7db" stroke-width="2"/>`+txt(x,237,label)
 let pic=cup(96,j>=4?23:40,c('清水','Water'))+cup(304,full?17:j===6?14:0,c('接收杯','Receiver'))+
 `<g transform="translate(${x} ${y})">${rect(-5,3+press*7,10,30,steel)}${rect(-17,press*7,34,10,ice)}${rect(-22,29,44,66,steel,12)}${rect(-16,46,32,33,'#133836',3)}${txt(0,67,s.dial,mint,15)}${rect(-8,92,16,26,steel,2)}
 ${j&&j<10?`<path d="M-10 111L-2 151h4l8-40Z" fill="#c5fbff42" stroke="#d8fff2" stroke-width="2"/>${asp||j===6?`<path d="M-6 120L0 149L6 120" fill="${ice}" transform="translate(0 ${asp?0:111.75}) scale(1 ${asp?1:.25})"/>`:''}`:''}</g>`+
 lcd(342,27,c('设定体积','Setting'),s.dial+' μL','20 – 200 μL',mint,167)+txt(430,170,[c('已松开','Released'),c('第一挡','First stop'),c('第二挡','Second stop')][press],warm,17)
 return frame(c('用正向移液法将 100 μL 清水移入接收杯。','Use forward pipetting to transfer 100 μL of water.'),[[c('准备','Set up'),j>0],[c('吸水','Aspirate'),j>=4],[c('排水','Dispense'),j>=8],[c('退吸头','Eject'),j===10]],wrap(pic),[c('动作','Action'),j+' / 10',c('正向移液','Forward')],slide(c('设定体积','Set volume'),s.dial,20,200,5,' μL')+group(c('移动吸头','Tip position'),['tip','dip','move','remove','eject'].map((id,i)=>act(id,[c('装吸头','Fit tip'),c('浸入水中','Dip'),c('移至接收杯','Transfer'),c('移出','Withdraw'),c('退吸头','Eject')][i])).join(''))+group(c('移液按钮','Plunger'),act('press',c('第一挡','1st stop'))+act('blow',c('第二挡','2nd stop'))+act('release',c('缓慢松开','Release slowly'))),c('完成移液','Finish transfer'),todo[j],c('完成了正向移液的动作练习。100 μL 是设定体积，实际移出多少要通过独立的体积核查判断。','The sequence is complete. The setting was 100 μL. The actual volume needs independent verification.'))
})


define('centr',{mass:0,pos:0,lock:false},(s,a)=>{
 let chose=setNum(a,'m',s.mass),pos=setNum(a,'p',s.pos)
 if(s.lock&&(chose!==s.mass||s.pos!==pos))warn(s,'先解除模拟锁定，再调整配平管。','Unlock before changing the balance tube.')
 else{s.mass=chose;s.pos=pos}
 const m=[8,10,12][s.mass],good=m===10&&s.pos===4
 if(a==='lock'||a==='commit'){
 if(s.lock&&a==='lock')s.lock=false
 else if(!s.pos)warn(s,'转子上只有一支管。先在左图点击一个空位放入配平管。','Only one tube is present. Select an empty slot on the rotor.')
 else if(s.pos!==4)warn(s,'两管需关于转轴对称。找出穿过 1 号位和轴心的直线另一端。','With two tubes, locate the slot directly across the axis from position 1.')
 else if(m!==10)warn(s,'位置正确，但总质量不等。要比较管、盖与内容物的总质量。','Slots are opposite, but compare the total mass of each tube, cap and contents.')
 else if(a==='lock')s.lock=true
 else if(!s.lock)warn(s,'还没有核对转子和盖锁。','Confirm the rotor and lid checks before finishing.')
 else s.done=true
 }
 let pic=dot(130,122,115,'#baded3')+dot(130,122,109,'#062728')+dot(130,122,102,dial)+dot(130,122,38,steel)+dot(130,122,28,'#194f4b')+txt(130,128,'6 ×',soft,17),ov=''
 for(let i=1;i<=6;i++){
 const ang=(i-1)*Math.PI/3,x=130+Math.sin(ang)*74,y=122-Math.cos(ang)*74
 if(i===1||s.pos===i)pic+=lin(x,y,130,122,i===1?ice:good?mint:warm,2,'stroke-dasharray="3 4"')
 if(i===1)pic+=dot(x,y,23,ice,'#ebffef',2)+txt(x,y+6,'1','#082925',18)
 else ov+=hitPoint('p'+i,x,y,String(i),i===s.pos,'socket',9)
 }
 pic+=lcd(275,44,c('配平管总质量','Balance tube'),m.toFixed(1)+' g',s.pos?c('位置 ','Slot ')+s.pos:c('未放置','Not placed'),good?mint:warm)+txt(386,186,c('1 号管 10.0 g','Tube 1 · 10.0 g'),ice,17)
 return frame(c('在六孔转子中为 1 号管配平，完成启动前检查。','Balance tube 1 in a six-place rotor and complete a pre-run check.'),[[c('选管','Mass'),m===10],[c('对称放置','Position'),s.pos===4],[c('盖锁','Lid'),s.lock]],wrap(pic,ov),[c('六孔转子','Six slots'),s.lock?c('已锁定','Locked'):c('静止','At rest'),c('仅预检','Preflight')],options(c('同型配平管，含盖总质量','Matching tube, cap included'),['8.0 g','10.0 g','12.0 g'],s.mass,'m')+group(c('点选左图孔位或使用下方编号','Select a rotor slot'),many(5,i=>act('p'+(i+2),i+2,i+2===s.pos)))+group(c('检查固定与盖锁','Rotor and lid check'),act('lock',s.lock?c('解除锁定','Unlock'):c('检查转子固定并锁盖','Check rotor and lock lid'),s.lock)),c('完成配平检查','Check balance'),c('1 号管固定。选择总质量相等的同型管，并点选与它正对的孔位。','Tube 1 is fixed. Select an equal mass and the slot opposite it.'),c('等质量、同半径、位置相对。本练习只检查两管配平，不启动电机。实际容差与允许布局以转子说明书为准。','Equal mass, equal radius, opposite slots. This is a two-tube check only. Follow the rotor manual for permitted layouts and tolerance.'))
})
const beadXY=[[51,67],[90,31],[104,78],[158,56],[209,95],[73,128],[132,138],[169,166],[77,188],[51,170],[174,31],[194,189],[233,134],[110,213],[233,61],[175,213]]
define('chamber',{picks:[],vol:0},(s,a)=>{
 const i=setNum(a,'b',-1)
 if(i>=0)s.picks=s.picks.includes(i)?s.picks.filter(v=>v!==i):s.picks.concat(i)
 if(a==='clear')s.picks=[]
 s.vol=setNum(a,'v',s.vol)
 const n=s.picks.length,correct=n===12&&s.picks.every(x=>x<12),v=[1,0.1,0.4][s.vol]
 if(a==='commit'){
 if(s.picks.some(x=>x>=12))warn(s,'右边和下边压线的微球要排除，重复点击即可取消。','Exclude beads on the right and bottom edges. Select again to undo.')
 else if(!correct)warn(s,'仍有漏计。依次检查格内、上边和左边。内部细线仅用于分区。','Some beads are missing. Check the interior, top and left. Thin lines are guides.')
 else if(v!==0.1)warn(s,'面积 1 mm² 乘以深度 0.1 mm。注意 1 mm³ 等于 1 μL。','Multiply 1 mm² by 0.1 mm. One cubic millimetre is 1 μL.')
 else s.done=true
 }
 let pic=rect(51,31,182,182,'#1d4d49',0)+many(3,i=>lin(96.5+45.5*i,31,96.5+45.5*i,213)+lin(51,76.5+45.5*i,233,76.5+45.5*i))+lin(51,31,233,31,mint,2)+lin(51,31,51,213,mint,2)+lin(233,31,233,213,warm,2)+lin(51,213,233,213,warm,2)+lcd(277,43,c('已标记微球','Marked beads'),n+' / '+v,c('颗 / μL','beads / μL'))+txt(388,190,Math.round(n*1000/v).toLocaleString('en-US')+c(' 颗/mL',' beads/mL'),ice,19)
 const ov=beadXY.map(([x,y],i)=>({x,y,i})).sort((a,b)=>a.y-b.y||a.x-b.x).map(({x,y,i},j)=>hitPoint('b'+i,x,y,c('微球 ','Bead ')+(j+1),s.picks.includes(i),'bead',4.35)).join('')
 return frame(c('逐颗标记一个大格的标准微球，折算每毫升数量。','Mark the beads in one large square and convert to beads per mL.'),[[c('标记','Mark'),n>0],[c('选体积','Volume'),v===0.1],[c('核对','Check'),s.done]],wrap(pic,ov),[c('大格面积','Area'),'1 mm²',c('深度 0.1 mm','Depth 0.1 mm')],group(c('计数规则','Boundary rule'),`<div class="rNote">${c('点击左图微球。格内和上、左边界计入，右、下边界排除。再次点击可取消标记。','Click beads inside or on the top and left edges. Exclude the right and bottom edges. Click again to unmark.')}</div>`,badge('clear',c('清空标记','Clear marks')))+options(c('这个大格对应的体积','Volume counted'),['1 μL','0.1 μL','0.4 μL'],s.vol),verify(),c('每毫升微球数 = 计数总和 ÷ 计数体积（μL）× 1000。本例没有稀释。','Beads per mL = total count ÷ volume in μL × 1,000. No dilution here.'),c('格内 8 颗，上边和左边各 2 颗。共 12 颗，12 ÷ 0.1 × 1000 = 120,000 颗/mL。','8 inside, 2 on top and 2 on the left. 12 ÷ 0.1 × 1,000 = 120,000 beads/mL.'))
})
define('inverted',{obj:0,focus:18,x:3,seen:false},(s,a,v)=>{
 if(a==='focus')s.focus=v
 if(a==='x')s.x=v
 const clear=Math.abs(s.focus-(s.obj?55:50))<=2
 if(a==='v0'){s.obj=0;s.seen=false}
 if(a==='v1'&&!s.obj){
 if(!clear||s.x!==0)warn(s,'先用 10× 把靶标调清晰并居中，避免切到小视野后丢失目标。','Focus and centre at 10× first so the target stays in the smaller field.')
 else{s.seen=true;s.obj=1}
 }
 const crisp=Math.abs(s.focus-(s.obj?55:50))<=2
 if(a==='commit'){
 if(!s.obj)warn(s,'任务需要 20× 物镜下的图像。','Capture with the 20× objective.')
 else if(!crisp||s.x!==0)warn(s,'中心十字与圆心应重合，细线应清晰。微调焦距和横向位置。','Align the cross and circle, then fine-focus until lines are clear.')
 else s.done=true
 }
 const size=s.obj?2:1,blur=Math.max(0,Math.abs(s.focus-(s.obj?55:50))-1)*.19
 let pic=dot(135,121,112,'#123633','#b4d6c9',3)+dot(135,121,105,'#e2efcc')+`<defs><clipPath id="target6">${dot(135,121,105,'white')}</clipPath></defs><g clip-path="url(#target6)"><g transform="translate(${135+s.x*20*size},121) scale(${size})" style="filter:blur(${blur}px)">${many(4,i=>dot(0,0,12+i*9,'none','#226661',1.7))}${many(15,i=>lin(-105+i*15,49,-105+i*15,58+i%2*6,'#235955',1.3))}${dot(0,0,3,'#283939')}</g></g>`+lin(120,121,150,121,'#c07443',1.6)+lin(135,106,135,136,'#c07443',1.6)+boxArt('inverted',285,12,212,151)+txt(391,190,(s.obj?'20×':'10×')+'  ·  '+(crisp?c('清晰','Sharp'):c('离焦','Defocused')),crisp?mint:warm,19)
 return frame(c('在倒置显微镜下找到校准靶标，换高倍后拍摄。','Find the calibration target, switch objectives and capture it.'),[[c('低倍定位','Locate'),s.seen||crisp&&!s.x],[c('换物镜','Switch'),s.obj],[c('微调','Refocus'),s.obj&&crisp&&!s.x]],wrap(pic),[c('目标','Target'),s.x?c('偏离中心','Off centre'):c('居中','Centred'),c('校准片','Test slide')],options(c('物镜','Objective'),['10×','20×'],s.obj)+slide(c('载物台横向位置','Stage position'),s.x,-5,5,1,'','x')+slide(c('微调焦轮 · 示意刻度','Fine focus · model scale'),s.focus,0,100,1,'','focus'),c('拍摄并检查','Capture and check'),s.obj?c('视野缩小了。使用微调焦轮让同心圆重新清晰。','The field is narrower. Fine-focus the rings again.'):c('用载物台把靶标移至十字中心，再调焦看清细环。','Centre the target on the crosshair and bring the rings into focus.'),c('成功拍到居中的清晰靶标。换高倍前先居中，换倍后检查工作距离，再微调。','The target is sharp and centred. Centre before changing objectives, then check clearance and fine-focus.'))
})
define('scope',{channel:0,dial:80,gain:1},(s,a,v)=>{
 s.channel=setNum(a,'v',s.channel);s.gain=setNum(a,'g',s.gain);if(a==='dial')s.dial=v
 const raw=s.channel?Math.round(s.dial*(s.gain+1)*2.5):8,peak=Math.min(raw,255),clip=raw>=255,good=peak>=160&&peak<=230
 if(a==='commit'){
 if(!s.channel)warn(s,'已知校准片发绿光。先切换至绿色发射通道，再调曝光。','The reference emits green light. Select the green emission channel first.')
 else if(!good)warn(s,clip?'亮处达到 255，强弱细节丢失。降低曝光或增益。':'本练习的目标峰值为 160 至 230，请调节曝光或增益。',clip?'Clipped at 255. Reduce exposure or gain.':'Adjust exposure or gain for the exercise target of 160–230.')
 else s.done=true
 }
 const pic=dot(130,120,112,'#001813','#7aac9b',2)+many(19,i=>{
 let r=Math.sqrt(i)*22,x=130+Math.cos(i*2.4)*r,y=120+Math.sin(i*2.4)*r,col=s.channel?'#94ff84':'#ff7266',alpha=Math.min(1,raw*(1-i*.037)/255)
 return `<g opacity="${alpha}">${dot(x,y,14,col+'21')+dot(x,y,9,col+'44',col,1.5)+dot(x,y,5,col)}</g>`
 })+lcd(274,22,c('最亮像素','Peak pixel'),peak,'8 bit · 0 – 255',clip?warm:mint)+rect(274,160,221,12,'#062524')+rect(274+160/255*221,157,70/255*221,18,'#a9e68288')+rect(274+peak/255*221-2,151,4,29,clip?warm:ice)+txt(386,206,clip?c('像素饱和','Clipped'):c('目标 160 至 230','Target 160–230'),clip?warm:ice,16)
 return frame(c('拍摄绿色荧光校准片，将最亮像素调到 160 至 230。','Image a green fluorescence standard with a peak of 160–230.'),[[c('通道','Channel'),s.channel],[c('曝光','Exposure'),good],[c('采集','Capture'),s.done]],wrap(pic),[c('像素峰值','Peak'),peak+' / 255',clip?c('已饱和','Clipped'):'8 bit'],options(c('发射通道','Emission'),[c('红色','Red'),c('绿色','Green')],s.channel)+options(c('相对增益','Relative gain'),['1×','2×'],s.gain,'g')+slide(c('曝光时间','Exposure time'),s.dial,5,100,5,' ms'),c('采集图像','Capture image'),c('先选通道，再调曝光。亮点落在绿色标记区即可。本例的目标区间只用于练习。','Select the channel, then adjust exposure into the shaded region. This target is specific to this exercise.'),c('图像留出了高光余量。比较多个视野时还要保持照明、通道、曝光和增益一致。','The peak leaves headroom. Keep illumination, channel, exposure and gain fixed across comparable fields.'))
})


define('spec',{wave:0,cup:0,blank:false,read:false},(s,a)=>{
 const wave=setNum(a,'v',s.wave),cup=setNum(a,'c',s.cup)
 if(wave!==s.wave){s.wave=wave;s.blank=false;s.read=false}
 if(cup!==s.cup){s.cup=cup;s.read=false}
 if(a==='zero'){
 if(s.cup!==1)warn(s,'只有装有同一溶剂的空白比色皿才能作本例参比。','Use the matched solvent blank, not an empty holder or the test solution.')
 else{s.blank=true;s.read=false}
 }
 const nm=[450,520,650][s.wave],T=[75,25,60][s.wave]
 if(a==='commit'){
 if(nm!==520)warn(s,'方法要求 520 nm。改变波长后，需要重新测空白。','This method specifies 520 nm. Take a new blank after changing wavelengths.')
 else if(!s.blank)warn(s,'先在当前波长用溶剂空白调零，获得参比光强。','Zero with the solvent blank at this wavelength before reading.')
 else if(s.cup!==2)warn(s,'空白给出了参比，还需要换入有色水样。','Replace the reference with the coloured sample.')
 else s.read=s.done=true
 }
 const col=['#80ceff','#affd8c','#ff9977'][s.wave],has=s.cup>0,trans=s.cup===2?T:100
 let pic=rect(15,92,37,70,steel,7)+rect(52,112,22,30,ice,3)+rect(74,122,96,10,col,0)+rect(170,122,99,10,col,0)+rect(267,81,12,92,steel)
 if(has)pic+=rect(133,47,70,151,'#ace2dc24',4,'#eefeee')+rect(139,81,58,111,s.cup===1?'#a7f1eb55':'#dd7f98ba',2)+rect(203,119,64,16,'#0c3934',0)+`<g opacity="${trans/100}">${rect(203,122,64,10,col,0)}</g>`
 pic+=txt(150,223,nm+' nm',col,18)+lcd(297,57,c('吸光度','Absorbance'),s.blank&&has?(-Math.log10(trans/100)).toFixed(3):'—',s.blank&&has?'T = '+trans+'%':c('待测','Pending'),mint,209)
 return frame(c('测定有色水样在 520 nm 处的吸光度。','Measure absorbance of coloured water at 520 nm.'),[[c('选波长','Wavelength'),s.wave===1],[c('空白调零','Blank'),s.blank],[c('读样品','Measure'),s.read]],wrap(pic),[c('参比','Reference'),s.blank?nm+' nm':c('未调零','No blank'),'1 cm'],options(c('波长','Wavelength'),['450 nm','520 nm','650 nm'],s.wave)+options(c('比色皿槽 · 自动关盖','Cuvette · auto cover'),[c('空槽','Empty'),c('溶剂空白','Blank'),c('有色水样','Sample')],s.cup,'c')+group(c('参比校正','Reference'),act('zero',c('测空白并调零','Read blank and zero'))),record(),c('两只比色皿光程相同，透光面洁净、方向一致。更换波长会清除参比。','Use matched cells with clean optical faces in the same orientation. Changing wavelength clears the blank.'),c('透光率 25%，吸光度为 −log₁₀(0.25) ≈ 0.602。参比校正扣除了溶剂和比色皿的背景。','Transmittance is 25%. Absorbance is −log₁₀(0.25) ≈ 0.602 after blanking.'))
})
const wellNames=Array.from({length:12},(_,i)=>'ABC'[i/4|0]+(i%4+1))
define('plate',{role:0,wells:[0,0,0,0,0,0,0,0,0,0,0,0],align:0},(s,a)=>{
 s.role=setNum(a,'v',s.role);s.align=setNum(a,'a',s.align)
 const i=setNum(a,'w',-1)
 if(i>=0)s.wells[i]=s.wells[i]===s.role+1?0:s.role+1
 if(a==='clear')s.wells.fill(0)
 const blank=s.wells[0]===1&&s.wells.filter(v=>v===1).length===1,samples=[1,2,3].every(j=>s.wells[j]===2)&&s.wells.filter(v=>v===2).length===3
 if(a==='commit'){
 if(!blank)warn(s,'查阅板图。只有 A1 为溶剂空白，其余孔不应设为空白。','Check the map. Only A1 is a blank.')
 else if(!samples)warn(s,'需要三个等体积技术重复，分别在 A2、A3、A4。不要选取空孔。','Select all three equal-volume technical replicates at A2, A3 and A4, excluding unused wells.')
 else if(!s.align)warn(s,'检查托盘上的 A1 标记。仪器方向不同，须按实际标记对齐。','Match the A1 marker on the tray. Orientation depends on the model.')
 else s.done=true
 }
 const vals=['0.04','0.45','0.43','0.44']
 let pic=rect(9,8,288,224,'#cdeadd1b',13,'#78afa1')+many(4,i=>txt(78+58*i,38,i+1))+many(3,i=>txt(31,84+58*i,'ABC'[i]))+lcd(315,35,c('校正后均值','Corrected mean'),s.done?'0.400':'—','A · 520 nm',mint,194)+txt(411,181,c('空白 ','Blank ')+s.wells.filter(v=>v===1).length,ice)+txt(411,207,c('样品 ','Sample ')+s.wells.filter(v=>v===2).length,mint)
 const ov=wellNames.map((n,j)=>hitPoint('w'+j,78+j%4*58,78+58*(j/4|0),s.done&&j<4?vals[j]:n,!!s.wells[j],'well role'+s.wells[j],9.4)).join('')
 return frame(c('按板图指定空白和三个重复孔，读取校正均值。','Assign one blank and three replicates, then read the corrected mean.'),[[c('空白孔','Blank'),blank],[c('重复孔','Replicates'),samples],[c('对齐','Align'),s.align]],wrap(pic,ov),[c('孔板局部','Plate detail'),'A1 – C4',c('吸光度','Absorbance')],group(c('先选用途，再点左侧孔位','Assign by clicking wells'),act('v0',c('空白','Blank'),s.role===0)+act('v1',c('样品','Sample'),s.role===1),badge('clear',c('清空','Clear')))+options(c('孔板与托盘','Plate loading'),[c('待确认','Pending'),c('A1 标记对齐','A1 aligned')],s.align,'a'),c('读取孔板','Read plate'),c('板图给定 A1 为空白，A2 至 A4 为同一样品的等体积重复。再点同一孔可取消。','A1 is the blank. A2–A4 contain equal volumes of one sample. Click again to deselect.'),c('孔内显示原始读数。(0.45 + 0.43 + 0.44) ÷ 3 − 0.04 = 0.400。三个孔来自同一份样品。','Wells show raw readings. (0.45 + 0.43 + 0.44) ÷ 3 − 0.04 = 0.400. All three wells share a sample.'))
})
define('fluo',{mode:0,first:0,flash:0},(s,a)=>{
 const mode=setNum(a,'v',s.mode)
 if(mode!==s.mode){s.first=s.flash=0;s.mode=mode}
 if(['pulse','base','commit'].includes(a)){
 if(!s.mode)warn(s,'要获取 F₀ 和 Fₘ，请选已暗适应的示例。光下对应的参数定义不同。','Use the dark-adapted example for F₀ and Fₘ. Light-adapted parameters differ.')
 else if(a==='base'){s.first=1;s.flash=0}
 else if(!s.first)warn(s,'先用测量光读取并记录初始荧光 F₀。','Use measuring light to record initial fluorescence F₀ first.')
 else if(a==='pulse')s.flash=1
 else if(!s.flash)warn(s,'还缺少饱和脉冲获得的最大荧光 Fₘ。','The maximum fluorescence Fₘ from a saturation pulse is missing.')
 else s.done=true
 }
 let pic=lin(44,20,44,207)+lin(44,207,329,207)+many(5,i=>lin(44,207-i*41,329,207-i*41,'#69999466')+txt(35,212-41*i,i*200,soft,12,'end'))+txt(181,235,c('时间 →','Time →'))
 if(s.first)pic+=lin(44,166,155,166,mint,3)+txt(99,150,'F₀ = 200',mint)
 if(s.flash)pic+=`<path d="M155 166C162 44 201 43 225 43L245 43Q258 119 322 133" fill="none" stroke="${warm}" stroke-width="3"/>`+txt(214,29,'Fₘ = 800',warm)
 pic+=lcd(347,57,'Fᵥ / Fₘ',s.flash?'0.750':'—',c('相对荧光单位','Relative units'),mint,164)
 return frame(c('在示例信号上依次读取 F₀ 和 Fₘ，计算 Fᵥ/Fₘ。','Read F₀ and Fₘ from the example trace and calculate Fᵥ/Fₘ.'),[[c('选状态','State'),s.mode],['F₀',s.first],['Fₘ',s.flash]],wrap(pic),[c('模拟曲线','Model trace'),s.mode?c('暗适应','Dark-adapted'):c('光适应','Light-adapted'),'PAM'],options(c('选择已有示例记录','Example record'),[c('光适应','Light-adapted'),c('暗适应','Dark-adapted')],s.mode)+group(c('回放仪器信号','Simulate controls'),act('base',c('测量光 · 读取 F₀','Measuring light · F₀'),!!s.first)+act('pulse',c('饱和脉冲 · 读取 Fₘ','Saturation pulse · Fₘ'),!!s.flash)),c('记录 Fᵥ/Fₘ','Record Fᵥ/Fₘ'),c('练习使用暗适应下的初始值与最大值。选择记录后，依次触发测量光与饱和脉冲。','Use the dark-adapted trace. Trigger measuring light, then the saturation pulse.'),c('Fᵥ/Fₘ = (800 − 200) ÷ 800 = 0.750。它反映此例中的光系统 Ⅱ 最大光化学效率，不能单独判断生长速度。','Fᵥ/Fₘ = (800 − 200) ÷ 800 = 0.750. This describes maximum PSII photochemical efficiency, not growth rate.'))
})


const meter=(immersed,bubble,caption,num,unit,stable,tag)=>{
 const y=immersed?47:-17
 return rect(34,136,188,88,pool,6)+`<path d="M33 103V225H223V103" stroke="#c1e8db" fill="none" stroke-width="3"/><path d="M128 ${y+24} Q132 9 230 18T376 55" stroke="#88b5a5" fill="none" stroke-width="4"/>`+many(5,i=>lin(34,203-i*18,51,203-i*18,soft))+
 rect(103,y+22,50,70,steel,7)+rect(111,y+88,34,66,'#164241',7,ice)+rect(114,y+115,28,24,'#7ca290',4)+many(4,i=>lin(118+i*6,y+119,118+i*6,y+135,'#183d36',3))+
 (bubble?dot(133,204,8,'#d2fff083','#d9fff2')+dot(143,195,5,'#eaffff55',ice):'')+
 lcd(267,45,caption,num,unit,stable?mint:warm,235)+txt(384,195,tag,stable?ice:warm,17)
}
define('oxygen',{salt:0,in:0,bubble:0,wait:0,unit:0},(s,a)=>{
 const salt=setNum(a,'v',s.salt);if(salt!==s.salt)s.wait=0;s.salt=salt
 s.unit=setNum(a,'u',s.unit)
 if(a==='dip'){s.in=1;s.bubble=1;s.wait=0}
 if(a==='free'){if(!s.in)warn(s,'探头尚未放入水样。','Immerse the sensor first.');else s.bubble=0}
 if(a==='wait'){
 if(!s.in||s.bubble)warn(s,'确保感应面浸没且无附着气泡，再等待稳定。','Fully immerse the sensing face and dislodge bubbles first.')
 else s.wait=1
 }
 if(a==='commit'){
 if(!s.salt)warn(s,'记录卡标注盐度为 9 ppt，当前补偿设定与水样不符。','The reference card specifies 9 ppt. Match the salinity setting.')
 else if(!s.wait)warn(s,'感应面应完全浸没、无气泡，读数稳定后再记录。','Fully immerse the sensing face, remove bubbles and wait for stability.')
 else if(!s.unit)warn(s,'任务需要 mg/L。饱和度和质量浓度的单位不同。','The requested unit is mg/L. Saturation and mass concentration are different quantities.')
 else s.done=true
 }
 const pic=meter(s.in,s.bubble,c('光学溶解氧','Optical DO'),s.wait?(s.unit?(s.salt?'8.62':'9.09'):'100.0'):'—',s.unit?'mg/L':'%',s.wait,s.bubble?c('有附着气泡','Bubble present'):s.wait?c('示值稳定','Stable'):s.in?c('等待稳定','Not yet stable'):c('探头在空气中','Sensor in air'))
 return frame(c('按水样记录卡设置盐度，测量溶解氧浓度。','Match the salinity on the water sample card and record dissolved oxygen.'),[[c('补偿','Salinity'),s.salt],[c('浸没','Immerse'),s.in&&!s.bubble],[c('稳定','Stable'),s.wait]],wrap(pic),[c('样品卡','Sample'),'20 °C · 9 ppt',c('标准气压','1 atm')],options(c('盐度补偿','Salinity correction'),['0 ppt','9 ppt'],s.salt)+group(c('光学探头','Optical sensor'),act('dip',c('放入水样','Immerse'))+act('free',c('排除气泡','Clear bubbles'))+act('wait',waitlab()))+options(c('显示单位','Display units'),['%','mg/L'],s.unit,'u'),record(),c('本机已校准，不自动测盐度。按记录卡设定补偿，检查探头表面，记录 mg/L。','Calibrated meter with manual salinity. Match the sample, check the sensor and report mg/L.'),c('本例中 100% 饱和度对应约 8.62 mg/L。温度、盐度或气压改变时，换算结果也会改变。','Here, 100% saturation corresponds to about 8.62 mg/L. The conversion depends on temperature, salinity and pressure.'))
})
define('probe',{rinse:0,stage:0,wait:0,mode:0,ph:0,sp:0},(s,a)=>{
 s.mode=setNum(a,'v',s.mode)
 if(a==='rinse'){s.rinse=1;s.stage=s.wait=0}
 if(a==='dip'){
 if(!s.rinse)warn(s,'探头刚测过另一份样品，需按要求冲洗后再换样。','The probe just measured another sample. Rinse before changing samples.')
 else{s.stage=1;s.wait=0}
 }
 if(a==='wait'){
 if(!s.stage)warn(s,'先将探头浸至规定位置，确保电导池充满水且没有气泡。','Immerse to the indicated depth and ensure the conductivity cell is filled without bubbles.')
 else s.wait=1
 }
 if(a==='commit'){
 if(!s.wait)warn(s,'读数尚未稳定，请检查探头位置并等待稳定。','Check immersion and wait for stable readings.')
 else if(s.mode===1)warn(s,'电导率与实用盐度是不同的量。请切换至盐度通道。','Conductivity and practical salinity are distinct. Switch to salinity.')
 else{if(s.mode===0)s.ph=1;else s.sp=1
 if(s.sp&&s.ph)s.done=true;else s.mode=s.ph?2:0}
 }
 const pic=meter(s.stage,0,['pH',c('电导率','Conductivity'),c('实用盐度','Practical salinity')][s.mode],s.wait?['8.13','53.09','35.00'][s.mode]:'—',['pH','mS/cm','PSS-78'][s.mode],s.wait,s.wait?c('读数稳定','Stable'):s.stage?c('已浸没','Immersed'):s.rinse?c('已冲洗','Rinsed'):c('待冲洗','Rinse required'))
 return frame(c('用多参数仪记录同一水样的 pH 和实用盐度。','Log pH and practical salinity from the same water sample.'),[[c('换样','Sample'),s.stage],['pH',s.ph],[c('盐度','Salinity'),s.sp]],wrap(pic),['25 °C',s.ph?'pH 8.13':'pH —',s.sp?'S 35.00':'S —'],group(c('换样与读数','Sample and read'),act('rinse',c('冲洗探头','Rinse'))+act('dip',c('浸入水样','Immerse'))+act('wait',waitlab()))+options(c('切换通道','Channel'),['pH',c('电导率','Conductivity'),c('实用盐度','Salinity')],s.mode),c('记录当前通道','Log channel'),s.ph||s.sp?c('已记录一项，切换并核对另一通道的量和单位后继续记录。','One reading saved. Check and log the other channel.'):c('本机已校准。先冲洗，再浸入水样，等待稳定。两个通道需分别记录。','Calibrated probes. Rinse, immerse and wait for stability. Log each channel separately.'),c('pH 8.13，实用盐度 35.00。实用盐度由电导率等数据换算，不能直接抄写电导率数值。','pH 8.13 and practical salinity 35.00. Practical salinity is derived from conductivity with corrections.'))
})
define('quantum',{pos:0,shade:1,dial:25,saved:[false,false,false]},(s,a,v)=>{
 if(a==='dial')s.dial=v
 s.pos=setNum(a,'v',s.pos)
 if(a==='shadow')s.shade=1-s.shade
 const data=[280,340,310]
 if(a==='commit'){
 if(s.shade)warn(s,'身体遮挡了入射光。先移开遮挡，再读数。','Your shadow blocks the incident light. Move clear before logging.')
 else if(s.dial)warn(s,'本次要比较同一水平面，请调平传感器。','Set the sensor level to compare points on the same horizontal plane.')
 else{s.saved[s.pos]=true;s.done=s.saved.every(Boolean);if(!s.done)s.pos=s.saved.indexOf(false)}
 }
 let sx=80+s.pos*180,shown=Math.round(data[s.pos]*(s.shade ? 0.3 : 1)*Math.cos(s.dial*Math.PI/180))
 let pic=rect(14,5,492,14,steel,6)+lin(22,22,493,22,warm,4)+many(13,i=>lin(26+i*39,30,26+i*39,131,'#ffd88666',2,'stroke-dasharray="4 5"'))+lin(10,162,510,162,soft,2)+many(3,i=>txt(80+180*i,191,'ABC'[i],i===s.pos?mint:soft,18)+txt(80+180*i,223,s.saved[i]?data[i]:'—',s.saved[i]?mint:soft,21))
 pic+=`<g transform="translate(${sx} 144) rotate(${s.dial})">${rect(-39,-4,78,22,steel,7)+rect(-24,-12,48,9,'white')}</g>`+(s.shade?rect(sx-55,36,110,91,'#061e29cc')+txt(sx,87,c('遮挡','Shadow'),warm):'')
 return frame(c('在同一水平面测三个点的 PPFD，计算平均值。','Measure PPFD at three level positions and calculate the mean.'),[['A',s.saved[0]],['B',s.saved[1]],['C',s.saved[2]]],wrap(pic),['PPFD',shown,'μmol m⁻² s⁻¹'],options(c('测点 · 记录后自动切换','Location · auto-advance'),['A','B','C'],s.pos)+slide(c('探头倾角','Tilt'),s.dial,-30,30,5,'°')+group(c('光路','Light path'),act('shadow',s.shade?c('移开遮挡','Remove shadow'):c('模拟遮挡','Cast shadow'))),c('记录当前测点','Log this point'),c('这是垂直入射光的简化模型。去除遮挡，将倾角调至 0°，按点记录。','Simplified overhead light model. Remove shade, level to 0° and log each point.'),c('三点平均 PPFD 为 (280 + 340 + 310) ÷ 3 = 310 μmol m⁻² s⁻¹。还应保留各点读数，以反映空间差异。','Mean PPFD is (280 + 340 + 310) ÷ 3 = 310 μmol m⁻² s⁻¹. Keep the individual readings to show spatial variation.'))
})


function evaluate(k,a='',v){
 if(!cache[k]||a==='reset')cache[k]=JSON.parse(JSON.stringify(ops[k].start))
 const s=cache[k]
 if(a)s.warn=null
 const was=s.done
 if(was)a=''
 const r=ops[k].run(s,a,v)
 if(!was&&s.done){
  completed[k]=true;saveProgress()
  return ops[k].run(s,'')
 }
 return r
}
function stage(k,a='',v){
 const r=evaluate(k,a,v),s=cache[k]
 const step=r.steps.findIndex(z=>!z[1])
 return `<div class="runTop split"><div class="rGoal">${r.goal}</div><div class="flex runActions"><button class="rReset flex" data-how="1" aria-controls="walk6" aria-expanded="${showGuide}">${icon("list")}${showGuide?c("收起步骤","Hide steps"):c("查看步骤","Show steps")}</button><button class="rReset flex" data-do="reset">${icon('restore')}${c('重新操作','Reset')}</button></div></div>${stepsOf(k)}
 <div class="rShell" data-lab="${k}"><div class="rScreen">
 <div class="rRibbon split"><span class="flex"><i></i>${c('模拟仪器','Simulator')}</span><span>LAB　/　${two(labKeys.indexOf(k)+1)}</span></div>
 <div class="rLive">${s.done?r.pic.replaceAll('<button class="livePoint','<button disabled class="livePoint'):r.pic}</div>
 <div class="rDisplay split">${r.display.map((s,i)=>i===1?`<b>${s}</b>`:`<span>${s}</span>`).join('')}</div></div>
 <div class="rControls"><div class="rSteps">${r.steps.map(([label,on],i)=>`<span class="flex ${on?'ok':i===step?'now':''}"><i>${on?icon('check'):i+1}</i>${label}</span>`).join('')}</div>
 ${s.done?`<div class="rSuccess" role="status"><strong class="flex">${icon('check')}${c('模拟操作完成','Task complete')}</strong><p>${r.recap}</p></div><button class="rSubmit split" data-mode="2">${c('练习本仪器的 10 道题','Try the 10 questions')}${icon('arr')}</button>`:`<div class="rForm">${r.controls}</div><button class="rSubmit split" data-do="commit">${r.button}${icon('arr')}</button>`}</div></div>
 <div class="rMessage ${s.warn?'rWarn':''}" role="status"><b class="flex">${icon(s.warn?'alert':'note')}${s.warn?c('请检查','Check'):s.done?c('已完成','Finished'):c('操作提示','Hint')}</b><span>${s.warn?(s.warn==='guide'?r.guide:t(s.warn)):s.done?c('可重新操作，或进入易错题检验刚才的判断。','Repeat the task or check your understanding with the quiz.'):r.guide}</span></div>`
}
function interact(key,slider){
 const row=el('run')
 if(!row||!ops[page])return
 if(slider){
  const tmp=document.createElement('div')
  tmp.innerHTML=stage(page,key,Number(slider.value))
  for(const sel of ['.rLive','.rDisplay','.rSteps','.rMessage','[data-scale="'+key+'"]']){
   const b=tmp.querySelector(sel),old=row.querySelector(sel)
   if(old&&b)old.replaceWith(b)
  }
  return
 }
 const btn=document.activeElement,mirror=btn?.classList.contains('livePoint')
 row.innerHTML=stage(page,key)
 const again=row.querySelector((mirror?'.livePoint':'button:not(.livePoint)')+'[data-do="'+key+'"]')
 if(again)again.focus({preventScroll:true})
 if(row.querySelector('.rSuccess'))focusOn('.rControls [data-mode]')
}
return {stage,interact,evaluate,state:cache,keys:Object.keys(ops)}
})()
