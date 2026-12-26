// Course entries share the same structure, whether opened from search, lessons or practice.
const newLessons={
 balance:{
  title:['分析天平','Analytical balance'],
  subject:['去皮与净质量','Tare and net mass'],
  signal:['质量读数 · g / mg','Mass · g / mg'],
  intro:['测定样品的质量，区分容器质量与样品净质量。','Measure the mass of a sample and separate it from the mass of its container.'],
  q:['天平能显示到 0.1 mg，称量误差就一定小于 0.1 mg 吗？','Does a 0.1 mg display increment guarantee an error below 0.1 mg?'],
  principle:['天平显示的最小质量变化称为可读性。空容器重 12.0000 g，加入样品后总质量为 12.0250 g，两次示值之差为 0.0250 g，即 25.0 mg。若已用空容器去皮，屏幕会直接显示样品的净质量。','Readability is the smallest displayed mass increment. An empty vessel reads 12.0000 g and the loaded vessel reads 12.0250 g. The difference is 0.0250 g, or 25.0 mg. Taring the empty vessel displays the net mass directly.'],
  limit:['末位数字只能说明显示分度。判断称量结果是否可靠，还需要参考校准结果和重复称量时的波动。','The last digit indicates display resolution. Calibration and repeatability are also needed to judge the reliability of a result.'],
  record:[['质量单位','Unit'],['去皮状态','Tare status'],['空容器质量','Container mass'],['重复示值','Repeat readings']],
  case:['空称量皿的读数为 4.3120 g，未去皮时皿和样品合计 4.3235 g。样品净质量是多少？','An empty dish reads 4.3120 g. Without taring, the loaded dish reads 4.3235 g. What is the net sample mass?'],
  options:[['1.15 mg','1.15 mg'],['11.5 mg','11.5 mg'],['115 mg','115 mg']],
  correct:1,
  why:['两次示值相减得到 0.0115 g，换算为毫克时乘以 1,000。若读数已去皮，就不应再扣一次容器质量。','Subtract the two readings to get 0.0115 g. Multiplying by 1,000 gives 11.5 mg. A tared reading already excludes the container.'],
  ref:['METTLER TOLEDO · Analytical Balance Accuracy','https://www.mt.com/us/en/home/products/Laboratory_Weighing_Solutions/analytical-balances/analytical-balance-accuracy.html'],
  aliases:'天平 称重 分析称 称量 净重 精度 balance weighing scale tare'
 },
 chamber:{
  title:['血细胞计数板','Hemocytometer'],
  subject:['计数区域与体积','Counting area and volume'],
  signal:['计数与数密度 · 个/mL','Count and number density · particles/mL'],
  intro:['用面积和深度已知的计数室估算单位体积内的颗粒数。','Relate the number of particles in a ruled area to its known volume.'],
  q:['都数到 40 个颗粒，为什么算出的密度可能相差四倍？','How can two counts of 40 imply a fourfold difference in density?'],
  principle:['以标准深度的改良 Neubauer 计数板为例，每个大格面积为 1 mm²，计数室深度为 0.1 mm。一个大格对应 0.1 μL，也就是 0.0001 mL。总数相同，覆盖的体积越大，换算的密度越低。','On a standard improved Neubauer chamber, a 1 mm² large square and a depth of 0.1 mm define a volume of 0.1 µL, or 0.0001 mL. For the same total count, a larger volume implies a lower number density.'],
  limit:['换用其他计数板时，先核对格网面积和计数室深度。记录中还应写清统计的是单个细胞、整个群体还是其他颗粒。','Other chambers may use a different grid or depth. Record whether you counted individual cells, whole colonies or other particles.'],
  record:[['计数板型号','Chamber model'],['计数面积','Area counted'],['计数室深度','Depth'],['计数单位','Object counted']],
  case:['四个大格共计 80 颗标准微球，每格对应 0.1 μL。该悬液中每毫升约有多少颗微球？','Four large squares contain 80 reference beads in total. Each square represents 0.1 µL. How many beads per mL does this imply?'],
  options:[['20,000 颗/mL','20,000 beads/mL'],['800,000 颗/mL','800,000 beads/mL'],['200,000 颗/mL','200,000 beads/mL']],
  correct:2,
  why:['四格合计 0.4 μL，即 0.0004 mL。80 ÷ 0.0004 = 200,000。若误把四格总数当成一格计数，结果就会高估四倍。','Four squares cover 0.4 µL, or 0.0004 mL. Dividing 80 by 0.0004 gives 200,000. Assigning the total to one square overestimates the density fourfold.'],
  ref:['Marienfeld Superior · Neubauer-improved counting grid','https://www.marienfeld-superior.com/counting-grids.html'],
  aliases:'血球计数板 血球板 计数室 细胞计数 计数池 细胞密度 血细胞计数板 Neubauer haemocytometer cell counting'
 },
 pipette:{
  title:['微量移液器','Micropipette'],
  subject:['偏倚与重复性','Bias and repeatability'],
  signal:['设定体积与实际体积 · μL','Set and delivered volume · µL'],
  intro:['比较设定体积、实测体积均值及多次读数的离散程度。','Compare the set volume with the average and spread of repeated measurements.'],
  q:['三次移液体积几乎一样，就说明移液准确吗？','Are nearly identical deliveries necessarily accurate?'],
  principle:['设定体积是目标值。多次实测体积的均值与目标值之差反映这组测量的偏倚，读数之间的离散程度反映重复性。两者回答不同的问题。','The setting gives the target volume. The difference between the mean delivered volume and the target estimates bias, while the spread describes repeatability.'],
  limit:['还要考虑吸头、液体性质和参考测量的不确定度。少量重复结果只能描述这次比较，不能替代完整的校准。','The tip, liquid properties and reference measurement uncertainty also matter. A few replicates describe this comparison but cannot replace calibration.'],
  record:[['量程','Volume range'],['设定体积','Set volume'],['各次实测值','Delivered volumes'],['吸头型号','Tip type']],
  case:['目标为 100.0 μL，三次测得 97.9、98.0 和 98.1 μL。如何概括这组结果？','The target is 100.0 µL. Measurements are 97.9, 98.0 and 98.1 µL. Which statement describes the results?'],
  options:[['读数集中，均值低于目标 2.0 μL','The readings cluster 2.0 µL below target.'],['读数分散，均值恰好等于目标','The readings vary widely around the target.'],['最大值与最小值相差 2.0 μL','The range is 2.0 µL.']],
  correct:0,
  why:['均值为 98.0 μL，均值比目标低 2.0 μL，极差只有 0.2 μL。读数集中也可能伴随明显偏差。','The average is 98.0 µL, giving a bias estimate of −2.0 µL. The range is just 0.2 µL. A tight cluster can still be off target.'],
  ref:['Eppendorf · Calibration and adjustment of pipettes','https://www.eppendorf.com/media/MAIN/01-Lab-Academy/Pipette-Maintenance/Userguide_025_Pipettes_Calibration-and-adju.pdf'],
  aliases:'移液枪 枪头 移液管 加样器 移液器 pipetting precision accuracy'
 },
 inverted:{
  title:['倒置显微镜','Inverted microscope'],
  subject:['工作距离与容器底厚','Working distance and vessel thickness'],
  signal:['容器底部的显微图像','Images through the vessel base'],
  intro:['从容器下方观察样品，理解物镜与成像平面的关系。','View a sample from below and relate objective position to the focal plane.'],
  q:['换了观察容器，为什么同一支物镜可能看不清？','Why might the same objective give a blurred image in a different vessel?'],
  principle:['倒置显微镜的物镜位于载物台下方，透过容器底部观察样品。容器底厚会影响物镜能否对焦，也会影响经过底部材料的光线如何会聚。','An inverted microscope has its objectives below the stage. The base of the vessel lies in the light path, so its thickness influences both focus accessibility and image quality.'],
  limit:['视野模糊时，应结合物镜的工作距离、设计校正厚度和观察平面来判断。仅凭一张模糊照片，很难断定样品的形态发生了变化。','Check the objective’s working distance, specified correction thickness and focal plane. A blurred image alone cannot establish a change in the sample’s shape.'],
  record:[['物镜倍率','Objective'],['工作距离','Working distance'],['容器底厚','Base thickness'],['焦平面','Focal plane']],
  case:['同一组标准微球换到厚底容器后难以对焦。哪项信息最能帮助解释这一变化？','Reference beads become difficult to focus on in a thick-bottomed vessel. Which information is most useful?'],
  options:[['相机存储空间','Available camera storage'],['容器底厚与物镜的适用规格','Base thickness and objective specifications'],['图像导出文件名','The image file name']],
  correct:1,
  why:['物镜与样品之间增加了光学材料。要判断焦面是否可达、成像是否受影响，需要核对工作距离和物镜允许的底厚范围。','The intervening material changed. Check working distance and the thickness range for which the objective is corrected.'],
  ref:['Nikon · Inverted microscope','https://www.healthcare.nikon.com/en/ss/cell-image-lab/glossary/inverted-microscope.html'],
  ref2:['Evident · Microscope objective specifications','https://evidentscientific.com/en/microscope-resource/knowledge-hub/anatomy/specifications'],
  aliases:'倒置显微镜 倒置生物显微镜 物镜 显微观察 调焦 载物台 inverted microscopy'
 },
 oxygen:{
  title:['溶解氧测定仪','Dissolved oxygen meter'],
  subject:['溶氧浓度与饱和度','Concentration and saturation'],
  signal:['溶解氧 · mg/L 与 %','Dissolved oxygen · mg/L and %'],
  intro:['区分水中氧的浓度和相对于空气平衡值的饱和度。','Distinguish dissolved oxygen concentration from percent air saturation.'],
  q:['两份水样的溶氧都是 6 mg/L，饱和度也相同吗？','Do two water samples at 6 mg/L have the same oxygen saturation?'],
  principle:['浓度表示单位体积的水中含有多少溶解氧。饱和度则将实测浓度与同温度、盐度和气压下的空气平衡浓度相比较。即使浓度相同，参照值不同也会得到不同的饱和度。','Concentration describes the mass of dissolved oxygen per unit volume. Percent saturation compares this concentration with equilibrium at the same temperature, salinity and atmospheric pressure.'],
  limit:['比较不同水体时，需要同时查看环境条件和仪器补偿设置。一次读数也无法区分光合作用、呼吸和气体交换各自的贡献。','Compare environmental conditions and compensation settings across sites. A single reading cannot separate photosynthesis, respiration and gas exchange.'],
  record:[['温度与盐度','Temperature and salinity'],['气压','Air pressure'],['测量深度','Depth'],['单位与时间','Unit and time']],
  case:['两份水样的实测溶氧均为 6 mg/L，甲、乙的空气平衡浓度分别为 8 和 10 mg/L。两者饱和度各是多少？','Both samples contain 6 mg/L of oxygen. Their equilibrium values are 8 and 10 mg/L. What are their respective saturation percentages?'],
  options:[['甲、乙都是 60%','Both 60%'],['甲 60%，乙 75%','A 60%, B 75%'],['甲 75%，乙 60%','A 75%, B 60%']],
  correct:2,
  why:['实测浓度除以平衡浓度，再乘以 100%。甲为 6 ÷ 8 = 75%，乙为 6 ÷ 10 = 60%。','Divide the measured concentration by the equilibrium concentration and express it as a percentage. The ratios are 6/8 and 6/10.'],
  ref:['USGS · DOTABLES, dissolved oxygen solubility','https://www.usgs.gov/tools/dotables'],
  ref2:['USGS · National Field Manual, Chapter A6.2','https://www.usgs.gov/publications/chapter-a62-dissolved-oxygen'],
  aliases:'溶氧仪 溶解氧仪 溶氧量 溶氧饱和度 DO dissolved oxygen saturation'
 },
 quantum:{
  title:['光合有效辐射计','PAR quantum sensor'],
  subject:['光子通量密度与时间','Photon flux density and time'],
  signal:['光合光子通量密度 · PPFD','Photosynthetic photon flux density · PPFD'],
  intro:['记录测量平面接收的光子通量密度，比较不同位置和时段的光照。','Measure photon flux density on a plane and compare light across positions and times.'],
  q:['瞬时光照读数相同，一天接收到的光子总量也相同吗？','Does the same instantaneous reading imply the same daily light exposure?'],
  principle:['常规量子传感器测量 400–700 nm 波段内，单位面积、单位时间接收的光子物质的量，常用单位为 μmol·m⁻²·s⁻¹。把一段时间内的读数对时间积分，可得到该时段单位面积接收的光子总量。','A conventional quantum sensor measures incident photon flux density across 400–700 nm in µmol m⁻² s⁻¹. Integrating the readings over time gives the photon exposure per unit area.'],
  limit:['探头位置与朝向会改变读数。受光面接收到的光子并不一定全部被样品吸收，光照读数也不能直接替代光合速率。','Sensor position and orientation matter. The sample may absorb only part of the incident light. These readings alone cannot establish photosynthetic rate.'],
  record:[['探头类型','Sensor type'],['位置与朝向','Position and orientation'],['测量时间','Time'],['读数单位','Unit']],
  case:['两块水平传感器分别连续记录到 100 μmol·m⁻²·s⁻¹ 持续 2 小时和 200 μmol·m⁻²·s⁻¹ 持续 1 小时。两者累计接收量如何？','One horizontal sensor records 100 µmol m⁻² s⁻¹ for 2 hours, another 200 µmol m⁻² s⁻¹ for 1 hour. How do the totals compare?'],
  options:[['均为 0.72 mol/m²','Both receive 0.72 mol/m².'],['第二块是第一块的两倍','The second receives twice as much.'],['第一块是第二块的两倍','The first receives twice as much.']],
  correct:0,
  why:['100 × 7,200 和 200 × 3,600 均为 720,000 μmol/m²，换算后为 0.72 mol/m²。瞬时强度不同，累计值仍可相同。','Both products equal 720,000 µmol/m², or 0.72 mol/m². Different instantaneous intensities can produce equal totals.'],
  ref:['LI-COR · Quantum sensor performance','https://www.licor.com/support/LI-190R-and-LI-191R/topics/quantum-performance.html'],
  aliases:'量子传感器 光强 光照 光量子计 光量子通量 PAR PPFD photon flux'
 }
}
Object.assign(lab,newLessons)
for(const [k,a] of Object.entries(newLessons))equipment.push([k,a.title,a.intro,a.q,a.limit])
const lessonGroups=[
 {title:['基础操作','Lab basics'],keys:['balance','pipette','centr']},
 {title:['显微与计数','Microscopy & counting'],keys:['chamber','inverted','scope']},
 {title:['光学测量','Optical readings'],keys:['spec','plate','fluo']},
 {title:['环境测量','Environmental readings'],keys:['oxygen','probe','quantum']}
]
const lessonOrder=lessonGroups.flatMap(group=>group.keys)
equipment.sort((a,b)=>lessonOrder.indexOf(a[0])-lessonOrder.indexOf(b[0]))
Object.assign(icons,{
 balance:'<path d="M4 15V3h16v12M4 15h16l1.5 5H2.5zM12 7v5m-5 0h10m-8 5.5h6M7 3v12m10-12v12"/>',
 chamber:'<rect x="2" y="5" width="20" height="14" rx="1.5"/><path d="M5 5v14m14-14v14M6 12h12"/><path d="M10 7h4v3h-4zM10 14h4v3h-4zM12 7v3m0 4v3"/>',
 pipette:'<path d="m13 6 5 5-6 6-5-5zM15 8l4-4m-2-2 5 5M9 14l-5 5-1 2 2-1 5-5M12 5l7 7m-8-3 2 2m-4 0 2 2"/>',
 inverted:'<path d="M4 21h16M8 21v-3c6 0 10-1 10-5V4h-7v2M9 6h4v2H9zM4 11h12m-7 2h4l-1 4h-2zM5 17l-3-3 2-2 4 4m9 1v4"/>',
 oxygen:'<rect x="2" y="5" width="12" height="16" rx="2"/><rect x="5" y="8" width="6" height="5" rx=".5"/><path d="M6 17h.1m3.9 0h.1M8 5V4c0-3 11-3 11 1v3m-2 0h4v9h-4zm0 12h4"/>',
 quantum:'<path d="M9 3v2M4 5l1.5 1.5M2 10h2m10 0h2m-3.5-3.5L14 5M6 11a3 3 0 1 1 6 0M3 15h12v4H3zM6 15v-2h6v2m3 2h3v-6h4v10h-4v-4"/>'
})
