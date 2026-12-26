// Work from the full decoded source. Only an explicit save or replacement
// transfers the rendered file to the private catalogue.
async function editPhoto(parent, source, {name, bytes, save, replaceLabel}) {
  const image = await decodePhoto(source);
  const W = image.naturalWidth, H = image.naturalHeight;
  const dialog = document.createElement('dialog');
  dialog.className = 'photoEditor';
  dialog.setAttribute('aria-label', '裁剪与格式转换');
  dialog.innerHTML = `
    <div class="peHeader">
      <h2>裁剪与格式转换</h2><span class="peName"></span>
      <button type="button" data-pe="close" aria-label="关闭编辑器">关闭</button>
    </div>
    <div class="peBody">
      <div class="peMain">
        <div class="peTools">
          <b>裁剪比例</b>
          <div class="peRatios" role="group" aria-label="裁剪比例"></div>
          <button type="button" data-pe="reset">复原</button>
        </div>
        <div class="peBoard">
          <div class="peHost"></div>
          <div class="peOutput" hidden><img alt="成品预览"></div>
        </div>
        <div class="peBelow"><small>拖动框选，拖动选区移动，拖动边角调整大小。方向键微调。</small>
          <button type="button" data-pe="preview" aria-pressed="false">预览成品</button></div>
      </div>
      <div class="peSidebar">
        <b>选区位置和尺寸 <small>像素</small></b>
        <div class="peCoords">
          <label>左距<input type="number" data-axis="x" min="0"></label>
          <label>上距<input type="number" data-axis="y" min="0"></label>
          <label>宽度<input type="number" data-axis="width" min="1"></label>
          <label>高度<input type="number" data-axis="height" min="1"></label>
        </div>
        <b>输出格式</b>
        <div class="peFormats" role="group" aria-label="输出格式">
          <button type="button" data-format="jpeg">JPG</button>
          <button type="button" data-format="png">PNG</button>
          <button type="button" data-format="webp">WebP</button>
        </div>
        <p class="peHint"></p>
        <label class="peQuality">画质<input type="range" min="1" max="100" value="92"><output>92</output></label>
        <label class="mlChoice"><input type="checkbox" data-pe="resize">长边限制为 1920 像素</label>
        <div class="peSummary">
          <small>输出文件</small><strong></strong><small class="peFilename"></small>
        </div>
        <small>只转格式时保留全图。输出会移除拍摄信息，上传时不会再次转码。</small>
      </div>
    </div>
    <div class="peFoot">
      <p role="status" aria-live="polite"></p>
      <button type="button" data-pe="download">下载到电脑</button>
      <button type="button" data-pe="replace"></button>
      <button type="button" data-pe="save" class="mlPrimary">另存到图库</button>
    </div>`;
  const find = selector => dialog.querySelector(selector);
  const control = key => find('[data-pe="'+key+'"]');
  const preview = control('preview'), output = find('.peOutput'), host = find('.peHost');
  const formats = find('.peFormats'), ratios = find('.peRatios');
  const quality = find('.peQuality input'), resize = control('resize');
  const status = find('.peFoot p'), summary = find('.peSummary strong');
  const fields = Array.from(dialog.querySelectorAll('[data-axis]'));
  const sourceFormat = image.dataset.format;
  const pretty = {jpeg:'JPG', png:'PNG', webp:'WebP'};
  const stem = Array.from(name.replace(/\.[^.]+$/, '').replace(/[<>:/\\\x00-\x1f]/g,'_').replace(/^\.+/,'')).slice(0,125).join('') || 'image';
  let format = sourceFormat, crop, timer, encoding = false, queued = false;
  let generation = 0, result, url, pending = false, response;
  control('save').hidden = !save;
  control('replace').hidden = !replaceLabel;
  control('replace').textContent = replaceLabel || '';
  if (!save) control('replace').classList.add('mlPrimary');
  find('.peName').textContent = name+'　·　'+pretty[sourceFormat]+'　'+W+' × '+H+' px　·　'+bytes(source.size);
  const note = (message, error=false) => {
    status.textContent = message;
    status.classList.toggle('mlError', error);
  };
  function canUse() {
    const tooBig = result?.size > 12 * 1024 * 1024;
    control('save').disabled = control('replace').disabled = !result || tooBig || pending;
    control('download').disabled = !result || pending;
    preview.disabled = !result;
    control('close').disabled = pending;
  }
  function showPreview(visible) {
    output.hidden = !visible;
    host.style.visibility = visible ? 'hidden' : '';
    preview.textContent = visible ? '继续裁剪' : '预览成品';
    preview.setAttribute('aria-pressed', String(visible));
    if (visible) find('.peOutput img').src = url;
    else find('.peOutput img').removeAttribute('src');
  }
  function release() {
    if (url) URL.revokeObjectURL(url);
    url = result = null;
  }
  async function render() {
    if (encoding) { queued = true; return; }
    encoding = true;
    const ticket = generation;
    const rect = crop.get();
    const options = {format, quality:Number(quality.value), compress:resize.checked};
    try {
      const rendered = await renderPhoto(image, rect, options);
      if (!dialog.open || ticket !== generation) return;
      const ext = format === 'jpeg' ? 'jpg' : format;
      const suffix = rect.width === W && rect.height === H ? '导出' : '裁剪';
      result = new File([rendered.blob], stem+'_'+suffix+'.'+ext, {type:rendered.blob.type});
      url = URL.createObjectURL(result);
      summary.textContent = rendered.width+' × '+rendered.height+' px · '+bytes(result.size);
      find('.peFilename').textContent = result.name;
      if (result.size > 12*1024*1024) note('超过 12 MiB，可直接下载，或缩小后再存入图库。', true);
      else note(save ? '另存只添加副本，原图和官网保持不变。' : '确认替换前，官网保持不变。');
    } catch (err) {
      if (ticket === generation) {
        summary.textContent = '未生成';
        note(err.message, true);
      }
    } finally {
      encoding = false;
      canUse();
      if (queued && dialog.open) { queued = false; render(); }
    }
  }
  function change() {
    if (!crop || pending) return;
    const rect = crop.get();
    for (const field of fields) field.value = rect[field.dataset.axis];
    showPreview(false);
    release();
    canUse();
    ++generation;
    queued = false;
    clearTimeout(timer);
    summary.textContent = '正在生成…';
    find('.peFilename').textContent = '';
    note('');
    timer = setTimeout(render, 180);
  }
  function setFormat(next) {
    format = next;
    for (const f of formats.children) f.setAttribute('aria-pressed', String(f.dataset.format===format));
    find('.peQuality').hidden = format === 'png';
    find('.peHint').textContent = {png:'无损编码，保留透明区域。',jpeg:'适合照片，透明区域将填为白色。',webp:'适合网页，支持透明区域。'}[format];
    change();
  }
  function selectRatio(next, reset=false) {
    if (reset) for (const r of ratios.children) r.setAttribute('aria-pressed', String(r===ratios.firstChild));
    if (reset) crop.reset();
    else crop.setRatio(next);
    change();
  }
  const choices = [['自由',0], ['原比例',W/H], ['1:1',1], ['4:3',4/3], ['3:2',3/2], ['16:9',16/9], ['3:4',3/4], ['9:16',9/16]];
  for (const [label, value] of choices) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.onclick = () => {
      selectRatio(value);
      for (const other of ratios.children) other.setAttribute('aria-pressed',String(button===other));
    };
    ratios.append(button);
  }
  for (const f of formats.children) f.onclick = () => setFormat(f.dataset.format);
  for (const input of fields) {
    input.max = ['x','width'].includes(input.dataset.axis) ? W : H;
    input.onkeydown = e => { if (e.key === 'Enter') input.blur(); };
    input.onchange = () => {
      const value = input.valueAsNumber;
      if (Number.isSafeInteger(value)) crop.set({[input.dataset.axis]:value});
      change();
    };
  }
  quality.oninput = () => { find('.peQuality output').textContent = quality.value; change(); };
  resize.onchange = change;
  preview.onclick = () => showPreview(output.hidden);
  control('reset').onclick = () => selectRatio(0, true);
  control('close').onclick = () => dialog.close();
  control('download').onclick = () => {
    if (!result) return;
    const link = document.createElement('a');
    link.href = url;
    link.download = result.name;
    link.click();
    note('已请求下载，未上传到图库。');
  };
  control('replace').onclick = () => {
    if (!result || !replaceLabel) return;
    response = {file:result};
    dialog.close();
  };
  control('save').onclick = async () => {
    if (!save || pending || !result) return;
    pending = true;
    find('.peBody').inert = true;
    canUse();
    note('正在保存副本…');
    try {
      response = {item:await save(result)};
      dialog.close();
    } catch (err) {
      note(err.message,true);
    } finally {
      pending = false;
      find('.peBody').inert = false;
      canUse();
    }
  };
  dialog.oncancel = e => { if (pending) e.preventDefault(); };
  parent.append(dialog);
  try {
    dialog.showModal();
    crop = createCrop(host, image, change);
    selectRatio(0, true);
    setFormat(sourceFormat);
    await new Promise(resolve => dialog.addEventListener('close', resolve, {once:true}));
    return response;
  } finally {
    ++generation;
    clearTimeout(timer);
    release();
    crop?.destroy();
    dialog.remove();
  }
}
