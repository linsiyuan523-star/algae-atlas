const howTo={
 balance:[
 ['确认天平调平、校准并归零。放入空皿，关闭防风门，等示值稳定。','Check level, calibration and zero. Place the empty dish, close the shield and wait for stability.'],
 ['按 TARE，确认显示 0.0000 g。开门取出称量皿，在天平外加样。','Press TARE and check for 0.0000 g. Open the shield and remove the dish to add the sample.'],
 ['放回带样皿，关门并等待稳定，记录净质量。若再次去皮，样品质量也会被扣除。','Return the loaded dish, close the shield and wait. Record net mass. Taring again would subtract the sample.']],
 pipette:[
 ['将滑块调至任务体积，装匹配吸头。在空气中按住第一挡，再将尖端垂直浅浸入水。','Set the volume and fit a tip. Press to the first stop in air, then dip the tip vertically just below the water surface.'],
 ['缓慢松开按钮吸水，稍停后提出吸头。移动到接收杯，让尖端轻触内壁。','Release slowly to aspirate. Pause briefly and withdraw. Move the tip to the inner wall of the receiver.'],
 ['先压到第一挡，再压至第二挡。保持按压移出吸头，松开按钮后退吸头。','Press to the first stop, then the second. Keep it down while withdrawing, release in air, then eject the tip.']],
 centr:[
 ['本题只练习两管配平。先检查转子、管和盖，发现裂纹或变形应停止使用。','This is a two-tube exercise. Inspect the rotor, tubes and lids. Do not use cracked or deformed parts.'],
 ['比较两管含盖的总质量，选择与 1 号管相同的配平管。液面高度相同也可能不等重。','Match the total mass including caps to tube 1. Equal fill heights can conceal different masses.'],
 ['沿 1 号位到轴心的直线找对侧孔位，点选放入后检查转子固定及盖锁，完成预检。','Find the slot across the centre from tube 1. Select it, check rotor fastening and lid lock, then finish the preflight.']],
 chamber:[
 ['先看计数板标注的面积和深度，面积乘深度就是一个大格的体积。','Read the area and depth of this chamber. Multiply them to obtain the volume of one large square.'],
 ['逐行点击大格内的微球。外框压线时计上、计左，不计下、右。内部细线只帮助定位。','Click each bead row by row. Include top and left edges, exclude bottom and right edges. Inner lines are guides only.'],
 ['选取计数体积，检查换算结果。本例只计一个大格，未稀释。换算到每毫升后再记录。','Select the counted volume. This undiluted example uses one large square. Check the conversion to a per-mL value.']],
 inverted:[
 ['先选 10× 物镜，看清圆形视野内的校准靶标。十字为中心，靶标随载物台移动。','Start with the 10× objective. The cross marks the centre. Moving the stage shifts the target.'],
 ['拖动横向位置滑块让圆心对准十字，再微调焦轮，直到细环边缘清楚。','Move the stage slider to put the rings on the crosshair, then adjust fine focus until their edges are sharp.'],
 ['换到 20× 后检查靶标是否仍在中心，微调至清晰再拍摄。失去目标可切回低倍。','Change to 20×, check centring and fine-focus before capture. Return to low power if you lose the target.']],
 scope:[
 ['本例拍摄发绿光的标准片。选匹配的发射通道，观察光点和最亮像素。','The slide emits green fluorescence. Choose the matching emission channel and inspect the brightest pixel.'],
 ['峰值达到 255 时，先降低曝光或增益。调节滑块，让指示线落在本题的绿色目标区。','At a peak of 255, reduce exposure or gain. Move the indicator into the green target band for this exercise.'],
 ['采集并核对峰值。比较其他视野时，用相同采集参数检查有无饱和，并保留原始图像。','Capture and check the peak. Keep acquisition settings consistent across fields, check clipping and retain raw images.']],
 spec:[
 ['按题目选择波长。核对光程、比色皿方向和透光面，确认没有指纹和气泡。','Set the requested wavelength. Check path length and orientation, clean optical faces and avoid bubbles.'],
 ['放入溶剂空白并调零。更换波长后需在新波长重新测空白。','Insert the solvent blank and zero. Repeat blanking after changing wavelength.'],
 ['换入有色水样，读出吸光度和透光率。本例自动关盖，实际仪器应按说明书操作。','Insert the coloured sample. Read absorbance and transmittance. The simulated holder closes automatically.']],
 plate:[
 ['核对吸光度模式和波长。先选“空白”，再点击溶剂所在的 A1 孔。','Check absorbance mode and wavelength. Select Blank and click A1, which contains the solvent.'],
 ['切换为“样品”，点选 A2、A3 和 A4。检查液量一致，孔中无气泡，未使用的孔留空。','Select Sample and mark A2, A3 and A4. Check equal volumes and avoid bubbles. Leave unused wells unassigned.'],
 ['按托盘 A1 标记对齐，读取孔板。核对各孔原始值，再检查校正均值是否只扣了一次空白。','Align to the tray A1 marker and read. Check the raw values and ensure the blank was subtracted only once.']],
 fluo:[
 ['从示例记录中选择暗适应状态。检查信号量程，并确认所读参数是 F₀ 和 Fₘ。','Choose the dark-adapted example. Check signal range and confirm that the parameters are F₀ and Fₘ.'],
 ['点击测量光读取 F₀，观察初始基线。点击饱和脉冲，观察曲线上显示的峰值 Fₘ。','Use measuring light to read the initial F₀ baseline. Select the saturation pulse and inspect the peak Fₘ.'],
 ['用峰值减去初始值，再除以峰值。记录 Fᵥ/Fₘ 与适应状态，便于后续比较。','Subtract the initial reading from the peak and divide by the peak. Record Fᵥ/Fₘ and the adaptation state.']],
 oxygen:[
 ['本例为已校准的光学溶氧仪。按照样品卡核对温度、气压，并匹配手动盐度补偿值。','This optical meter is calibrated. Check temperature and pressure against the sample card and set salinity manually.'],
 ['将探头放入水样，确认感应面浸没。排除附着气泡，等待稳定标志出现。','Immerse the sensing face in the sample. Remove attached bubbles and wait for a stable reading.'],
 ['在饱和度与浓度间切换。本题要求用 mg/L 记录，注意同时保留温度和盐度信息。','Compare saturation and concentration. Record in mg/L as requested, keeping temperature and salinity with the result.']],
 probe:[
 ['本机两个通道均已校准。换样冲洗探头，避免上一份样品残留影响结果。','Both channels are calibrated. Rinse between samples to prevent carryover.'],
 ['浸入水样，确认电导池充满水且无气泡。等待稳定，再记录 pH。','Immerse the probes. Check the conductivity cell is filled without bubbles. Wait for stability and log pH.'],
 ['面板切换到待记录的通道。核对实用盐度与电导率的区别，记录第二项并复核。','The display selects the outstanding channel. Distinguish practical salinity from conductivity, then log the second value.']],
 quantum:[
 ['本例比较同一水平面的三个位置，使用测量光合光子通量密度的量子传感器。','This exercise compares three positions on a horizontal plane using a quantum sensor for PPFD.'],
 ['移开遮挡，将探头调平。每记录一个点，面板自动切换到下一个未记录的测点。','Remove the shadow and level the sensor. Logging a point advances to the next unrecorded position.'],
 ['保留三个读数并计算等权平均值。改变高度或角度后，不能直接按原条件比较。','Keep all three readings and compute an equal-weight mean. A change of height or angle alters the comparison.']]
}
let showGuide=false
const stepsOf=k=>`<div class="walk6" id="walk6" ${showGuide?'':'hidden'}>${howTo[k].map((x,i)=>`<div><b>${two(i+1)}</b><p>${t(x)}</p></div>`).join('')}</div>`
