// Inline in the authenticated desktop page. The public website never sees this catalogue.
async function mountMedia(container, request, canEdit, onPick) {
  const canReplace = canEdit && owner && !onPick;
  const ui = document.createElement('div');
  ui.className = 'mediaLibrary';
  ui.innerHTML = `
    <div class="mlBar">
      <input type="search" aria-label="搜索图库" placeholder="搜索标题、文件名或出处">
      <select aria-label="筛选图片">
        <option value="active">未归档</option><option value="upload">后台上传</option>
        <option value="site">官网配图</option><option value="replaced">已替换</option><option value="approved">可公开</option>
        <option value="pending">待核对</option><option value="archived">已归档</option>
      </select>
      <button type="button" data-cmd="refresh">刷新图库</button>
      <button type="button" data-cmd="local">编辑本地图片</button>
      <label class="mlChoice"><input class="mlCompress" type="checkbox" checked>自动压缩</label>
      <button type="button" class="mlPrimary" data-cmd="upload">＋ 上传图片</button>
      <input hidden type="file" accept=".png,.jpg,.jpeg,.webp,.tif,.tiff" multiple>
    </div>
    <p class="mlHelp"></p><div class="mlMessage" role="status" aria-live="polite"></div>
    <div class="mlLayout">
      <div><div class="mlGrid"></div>
      <div class="mlPage"><small></small>
        <button type="button" data-cmd="prev">上一页</button>
        <button type="button" data-cmd="next">下一页</button>
      </div></div>
      <div class="mlDetails">
        <button type="button" class="mlZoom" aria-label="放大预览"><img alt=""><span>放大预览</span></button>
        <small class="mlFile"></small>
        <button type="button" class="mlEdit" data-cmd="edit">裁剪与格式转换</button>
        <div class="mlSwitch" hidden>
          <button type="button" class="mlPrimary" data-cmd="replace">替换图片</button>
          <button type="button" data-cmd="restore">恢复上一版</button>
        </div>
        <label>图片标题<input type="text" maxlength="120" required></label>
        <label>出处与授权依据<textarea rows="3" maxlength="360" placeholder="填写作者、来源和适用的许可或授权范围"></textarea></label>
        <label class="mlConsent"><input type="checkbox">我已核对授权，此图可用于官网</label>
        <div class="mlActions">
          <button type="button" class="mlPrimary" data-cmd="save">保存资料</button>
          <button type="button" data-cmd="archive">归档</button>
          <button type="button" class="mlPrimary" data-cmd="pick">选用此图</button>
        </div>
        <small class="mlHint"></small>
      </div>
    </div>
    <dialog aria-label="图片放大预览"><div class="mlPage"><b></b><button type="button">关闭</button></div>
      <img alt=""><p></p></dialog>
    <dialog class="mlSwap" aria-label="替换图片">
      <div class="mlPage">
        <h2>替换图片</h2>
        <label class="mlChoice"><input class="mlCompress" type="checkbox" checked>自动压缩</label>
        <button type="button" data-cmd="edit-new">裁剪与格式转换</button>
        <button type="button" data-cmd="choose">选择新图片</button>
        <input hidden type="file" accept=".png,.jpg,.jpeg,.webp,.tif,.tiff">
      </div>
      <p class="mlMode"></p>
      <div class="mlCompare">
        <figure><b>当前图片</b><img alt=""><figcaption></figcaption></figure>
        <figure><b>新图片</b><div class="mlEmpty">选择图片后在这里预览</div><img hidden alt=""><figcaption></figcaption></figure>
      </div>
      <details class="mlScope"><summary></summary><p></p></details>
      <div class="mlFields">
        <label>新图片标题<input type="text" maxlength="120" required></label>
        <label>新图片出处与授权依据<textarea rows="2" maxlength="360" placeholder="填写作者、来源和适用的许可或授权范围" required></textarea></label>
      </div>
      <label class="mlChoice mlRights"><input type="checkbox">我已核对新图的出处和授权，确认可用于官网</label>
      <p class="mlResult" role="status" aria-live="polite"></p>
      <div class="mlPage"><small>确认前官网保持原样。取消后，已上传的新图留在私有图库。</small>
        <button type="button" data-cmd="cancel">取消</button>
        <button type="button" class="mlPrimary" data-cmd="confirm-replace" disabled>确认替换</button>
      </div>
    </dialog>
    <input type="file" class="mlLocal" hidden accept=".png,.jpg,.jpeg,.webp,.tif,.tiff">
    <input type="file" class="mlSwapLocal" hidden accept=".png,.jpg,.jpeg,.webp,.tif,.tiff">`;
  container.replaceChildren(ui);
  const find = selector => ui.querySelector(selector);
  const cmd = name => find('[data-cmd="' + name + '"]');
  const search = find('input[type="search"]'), filter = find('select'), files = find('.mlBar input[multiple]');
  const title = find('input[type="text"]'), credit = find('textarea'), allowed = find('.mlConsent input');
  const compress = find('.mlBar .mlCompress');
  const grid = find('.mlGrid'), detail = find('.mlDetails'), preview = find('.mlZoom img'), modal = find('dialog');
  const batchSize = 9;
  let items = [], current, page = 0, changed = false, busy = false;
  const status = item => item.archived ? '已归档' : item.approved ? '可公开' : '待核对';
  const origin = item => item.replaced ? '已替换' : item.source === 'site' ? '官网原图' : '上传';
  const bytes = n => n < 1024 ? n + ' B' : n < 1048576 ? (n/1024).toFixed(1) + ' KiB' : (n/1048576).toFixed(2) + ' MiB';
  function describe(item, img) {
    const w = item.width || img?.naturalWidth, h = item.height || img?.naturalHeight;
    const size = item.compressed ? bytes(item.originalSize) + ' → ' + bytes(item.size)
      : bytes(item.size) + (item.compressed === false ? ' · 原文件' : '');
    return [item.name, w ? w + ' × ' + h + ' px' : '', size].filter(Boolean).join(' · ');
  }
  const setMessage = (msg = '', error = false) => {
    find('.mlMessage').textContent = msg;
    find('.mlMessage').classList.toggle('mlError', error);
  };
  function modeHelp(el, checked) {
    el.textContent = 'TIF/TIFF 或超过 12 MiB 的图片先在本机编辑（最大 256 MiB、单页 2500 万像素）。图库接收 JPG、PNG、WebP 成品，每张最多 12 MiB。' + (checked
      ? '默认转为 WebP，长边最多 1920 像素，可在编辑器调整。'
      : 'TIFF 默认转为原尺寸 PNG。直接上传的网页格式原文件可能含拍摄位置，请先核对。');
    el.classList.toggle('mlError', !checked);
  }
  find('.mlBar .mlChoice').hidden = !canEdit;
  compress.onchange = () => modeHelp(find('.mlHelp'), compress.checked);
  if (canEdit) compress.onchange();
  else find('.mlHelp').textContent = '图库为只读模式。官网原图沿用现有展示，新增引用需要先核对授权。';
  cmd('local').hidden = !canEdit;
  cmd('upload').hidden = cmd('save').hidden = cmd('archive').hidden = !canEdit;
  cmd('pick').hidden = typeof onPick !== 'function';
  if (onPick && !canEdit) filter.value = 'approved';

  async function run(fn) {
    if (busy) return;
    busy = true;
    for (const el of ui.querySelectorAll('.mlLayout,.mlBar')) el.inert = true;
    setMessage('正在处理…');
    try { await fn(); } catch (e) { setMessage(e.message, true); }
    finally {
      busy = false;
      for (const el of ui.querySelectorAll('.mlLayout,.mlBar')) el.inert = false;
    }
  }
  const confirmChange = () => !changed || confirm('图片资料有未保存的修改，放弃这些修改吗？');

  // Hold only the visible previews. Release blob URLs as soon as the browser decodes each image.
  const cache = new Map();
  async function display(img, item, thumb, original = false) {
    img.removeAttribute('src');
    img.alt = item.title;
    img.dataset.key = item.id;
    try {
      let data = thumb && cache.get(item.id);
      if (!data) {
        data = request('media-file', {id: item.id, thumb, ...(original && {original: true})});
        if (thumb) {
          if (cache.size >= 24) cache.delete(cache.keys().next().value);
          cache.set(item.id, data);
        }
      }
      const blob = await data;
      if (img.dataset.key !== item.id || !ui.contains(img)) return;
      const url = URL.createObjectURL(blob);
      img.src = url;
      try { await img.decode(); } finally { URL.revokeObjectURL(url); }
      return true;
    } catch (err) {
      if (thumb) cache.delete(item.id);
      if (img.dataset.key === item.id && ui.contains(img)) {
        img.alt = '预览失败';
        setMessage('图片预览失败，请刷新后再试。' + err.message, true);
      }
    }
  }
  function controls() {
    cmd('save').disabled = !changed;
    cmd('archive').disabled = changed;
    cmd('edit').disabled = cmd('replace').disabled = changed;
    cmd('pick').disabled = changed || current.archived || !current.approved;
    find('.mlHint').textContent = changed ? '请先保存修改。' : current.archived
      ? '恢复后可以继续编辑和选用。'
      : current.replaced ? '原图为 ' + (current.originalName || '原版本') + '。图片资料随替换版本保存。'
      : '归档后无法选用。若补充图文正在使用此图，请先更新相应页面。';
  }
  function select(item) {
    current = item;
    changed = false;
    detail.hidden = !item;
    if (!item) return;
    for (const node of grid.children) node.setAttribute('aria-pressed', String(node.dataset.id === item.id));
    title.value = item.title;
    credit.value = item.credit;
    allowed.checked = item.approved;
    title.disabled = credit.disabled = allowed.disabled = !canEdit || item.archived || !!item.replaced;
    cmd('save').hidden = !canEdit || item.archived || !!item.replaced;
    cmd('archive').hidden = !canEdit || !!item.replaced;
    cmd('edit').hidden = !canEdit || item.archived;
    find('.mlSwitch').hidden = !canReplace || item.archived;
    cmd('restore').hidden = !item.replaced;
    cmd('archive').textContent = item.archived ? '恢复' : '归档';
    find('.mlFile').textContent = describe(item);
    controls();
    display(preview, item, true);
  }
  function render(preferred) {
    const q = search.value.trim().toLowerCase();
    const result = items.filter(item => {
      if (![item.name, item.originalName, item.title, item.credit].join(' ').toLowerCase().includes(q)) return false;
      if (filter.value === 'archived') return item.archived;
      if (filter.value === 'replaced') return item.replaced;
      return !item.archived && ['active', item.source, item.approved ? 'approved' : 'pending'].includes(filter.value);
    });
    const index = result.findIndex(row => row.id === preferred);
    const pages = Math.ceil(result.length / batchSize);
    page = index >= 0 ? Math.floor(index / batchSize) : Math.max(0, Math.min(page, pages - 1));
    cmd('prev').disabled = page === 0;
    cmd('next').disabled = page >= pages - 1;
    find('.mlPage small').textContent = result.length + ' 张' + (pages ? '　' + (page+1) + ' / ' + pages + ' 页' : '');
    const rows = result.slice(page * batchSize, (page+1) * batchSize);
    grid.replaceChildren();
    if (!rows.length) {
      const empty = document.createElement('p');
      empty.textContent = '这里暂无图片。可切换筛选条件或清空搜索。';
      grid.append(empty);
    }
    for (const row of rows) {
      const card = document.createElement('button');
      card.type = 'button';
      card.dataset.id = row.id;
      card.innerHTML = '<img alt=""><strong></strong><small></small>';
      card.querySelector('strong').textContent = row.title;
      card.querySelector('small').textContent = origin(row) + ' · ' + status(row);
      if (row.approved && !row.archived) card.className = 'mlReady';
      card.title = row.title + ' · ' + row.name;
      card.onclick = () => {
        if (row.id !== current?.id && confirmChange()) { select(row); setMessage(); }
      };
      grid.append(card);
      display(card.querySelector('img'), row, true);
    }
    select(result[index] || rows[0]);
  }
  async function load(id) {
    items = (await request('media', {})).items;
    cache.clear();
    render(id);
    setMessage();
  }
  let oldSearch = '', oldFilter = filter.value;
  function refilter() {
    if (!confirmChange()) {
      search.value = oldSearch;
      filter.value = oldFilter;
      return;
    }
    oldSearch = search.value;
    oldFilter = filter.value;
    page = 0;
    render();
    setMessage();
  }
  search.oninput = filter.onchange = refilter;
  cmd('prev').onclick = () => { if (confirmChange()) { page--; render(); } };
  cmd('next').onclick = () => { if (confirmChange()) { page++; render(); } };
  cmd('refresh').onclick = () => {
    if (confirmChange()) run(() => load(current?.id));
  };
  for (const input of [title, credit, allowed]) input.oninput = () => {
    if (input === credit && credit.value !== current.credit) allowed.checked = false;
    changed = title.value !== current.title || credit.value !== current.credit || allowed.checked !== current.approved;
    controls();
  };
  function update(fields, message) {
    return run(async () => {
      const result = await request('media-update', {id: current.id, revision: current.revision, ...fields});
      items = items.map(row => row.id === result.id ? result : row);
      if (result.archived !== current.archived) {
        oldFilter = filter.value = result.archived ? 'archived' : 'active';
      }
      render(result.id);
      setMessage(message);
    });
  }
  cmd('save').onclick = () => {
    if (!title.value.trim()) return setMessage('请填写图片标题。', true);
    if (allowed.checked && !credit.value.trim()) return setMessage('请先填写出处与授权依据。', true);
    update({title: title.value, credit: credit.value, approved: allowed.checked}, '图片资料已保存。');
  };
  cmd('archive').onclick = () => {
    if (current.archived || confirm('归档“' + current.title + '”？将从选图列表移除，之后可以恢复。'))
      update({archived: !current.archived}, current.archived ? '图片已恢复。' : '图片已归档。');
  };
  cmd('pick').onclick = () => {
    if (onPick && !changed && current.approved && !current.archived) onPick(current);
  };
  cmd('upload').onclick = () => { if (confirmChange()) files.click(); };
  files.onchange = () => {
    const selected = Array.from(files.files);
    files.value = '';
    if (!selected.length) return;
    run(async () => {
      let last, added = 0, duplicate = 0, skipped = 0;
      const errors = [];
      for (const [index, file] of selected.entries()) {
        setMessage('正在上传 ' + (index+1) + ' / ' + selected.length);
        try {
          if (await needsPhotoEditor(file)) {
            setMessage('正在本机读取 ' + file.name + '，确认另存后才上传成品。');
            const result = await editPhoto(ui, file, {
              name:file.name, bytes, autoCompress:compress.checked,
              save: rendered => request('media-upload',rendered,{compress:false})
            });
            if (!result?.item) { skipped++; continue; }
            last = result.item;
          } else {
            last = await request('media-upload', file, {compress: compress.checked});
          }
          if (last.duplicate) duplicate++;
          else added++;
        } catch (err) { errors.push(file.name + ' · ' + err.message); }
      }
      if (last) {
        oldSearch = search.value = '';
        oldFilter = filter.value = last.archived ? 'archived' : 'active';
        await load(last.id);
      }
      setMessage('新增 ' + added + ' 张，重复 ' + duplicate + ' 张。' +
        (skipped ? '跳过 ' + skipped + ' 张。' : '') +
        (errors.length ? '失败 ' + errors.length + ' 张。' + errors.slice(0,3).join('；') : '上传不会改变官网。'), !!errors.length);
    });
  };
  find('.mlZoom').onclick = () => {
    modal.querySelector('b').textContent = current.title;
    modal.querySelector('p').textContent = current.credit || '尚未填写图片出处';
    modal.showModal();
    display(modal.querySelector('img'), current, false);
  };
  modal.querySelector('button').onclick = () => modal.close();
  modal.onclose = () => {
    modal.querySelector('img').dataset.key = '';
    modal.querySelector('img').removeAttribute('src');
  };
  let openSwap;
  if (canEdit) {
    const local = find('.mlLocal');
    async function editor(input) {
      const target = !input && current;
      const source = input || await request('media-source', {id:target.id});
      setMessage('正在本机读取图片…');
      const result = await editPhoto(ui, source, {
        name: input ? input.name : target.name, bytes,
        save: file => request('media-upload',file,{compress:false}),
        replaceLabel: target && canReplace ? '用于替换…' : ''
      });
      setMessage();
      if (result?.file) return openSwap(result.file);
      if (!result?.item) return;
      const item = result.item;
      oldSearch = search.value = '';
      oldFilter = filter.value = item.archived ? 'archived' : 'active';
      await load(item.id);
      if (current?.id !== item.id) setMessage('相同文件已用于替换，未重复保存。可切换至“已替换”查看。');
      else setMessage(item.duplicate ? '图库中已有相同文件，未重复保存。' : '已另存到图库。原图和官网均未改变，选用新图前请核对出处和授权。');
    }
    cmd('edit').onclick = () => run(() => editor(null));
    cmd('local').onclick = () => { if (confirmChange()) local.click(); };
    local.onchange = () => {
      const file = local.files[0];
      local.value = '';
      if (file) run(() => editor(file));
    };
  }
  if (canReplace) {
    const swap = find('.mlSwap'), picker = find('.mlSwap input[type=file]');
    const mode = find('.mlSwap .mlCompress'), rights = find('.mlRights input');
    const nextTitle = find('.mlSwap input[type=text]'), nextCredit = find('.mlSwap textarea');
    const [before, after] = swap.querySelectorAll('img');
    const [oldData, newData] = swap.querySelectorAll('figcaption');
    const submit = cmd('confirm-replace');
    let info, upload, file, pending = false;
    function message(text = '', error = false) {
      find('.mlResult').textContent = text;
      find('.mlResult').classList.toggle('mlError', error);
    }
    function ready() {
      submit.disabled = pending || !upload || !rights.checked || !nextTitle.value.trim() || !nextCredit.value.trim();
    }
    for (const input of [nextTitle, nextCredit, rights]) input.oninput = () => {
      if (input === nextCredit) rights.checked = false;
      ready();
    };
    async function processSwap(text, fn) {
      if (pending) return;
      const lock = state => {
        pending = state;
        for (const el of swap.querySelectorAll('button, input, textarea')) el.disabled = state;
        ready();
      };
      lock(true);
      message(text);
      try { await fn(); } catch (err) { message(err.message, true); }
      finally { lock(false); }
    }
    async function inspect() {
      const data = await request('image-info', {id: current.id});
      if (data.blocked) throw Error(data.blocked);
      return data;
    }
    async function finished(result, action) {
      oldSearch = search.value = '';
      oldFilter = filter.value = 'active';
      const msg = action + (result.pages.length
        ? '，已同步更新 ' + result.pages.length + ' 个页面。' : '，仅更新图库，未改动官网。');
      try { await load(result.item.id); setMessage(msg); }
      catch { setMessage(msg + '图库刷新失败，请手动刷新。', true); }
    }
    function resetNew() {
      upload = null;
      after.removeAttribute('src');
      after.hidden = true;
      find('.mlEmpty').hidden = false;
      newData.textContent = '';
      rights.checked = false;
      ready();
    }
    let edited = false;
    function fileMode(isEdited) {
      edited = isEdited;
      mode.closest('label').hidden = edited;
      mode.checked = !edited && compress.checked;
      modeHelp(find('.mlMode'), mode.checked);
      if (edited) {
        find('.mlMode').classList.remove('mlError');
        find('.mlMode').textContent = '已按编辑器所选格式和尺寸生成，发布时保留此文件，不会再次转码。';
      }
    }
    cmd('replace').onclick = () => run(() => openSwap());
    openSwap = async prepared => {
      info = await inspect();
      file = prepared || null;
      fileMode(!!prepared);
      nextTitle.value = nextCredit.value = '';
      resetNew();
      oldData.textContent = describe(info.item);
      const scope = find('.mlScope');
      scope.open = false;
      scope.hidden = !info.pages.length;
      scope.querySelector('summary').textContent = '将同步更新 ' + info.pages.length + ' 个页面，点击查看';
      scope.querySelector('p').textContent = info.pages.join('　·　');
      submit.textContent = info.pages.length ? '确认替换并发布' : '仅替换图库图片';
      setMessage();
      swap.showModal();
      await processSwap('正在加载当前图片…', async () => {
        if (!await display(before, info.item, false)) {
          swap.close();
          return;
        }
        oldData.textContent = describe(info.item, before);
        message(info.pages.length ? '旧图将保留，替换后可以恢复上一版。' : '未发现正在引用此图的页面。此次替换仅更新图库。');
      });
      if (prepared && swap.open) {
        nextTitle.value = info.item.title;
        nextCredit.value = info.item.credit;
        await prepare(false);
      }
    };
    function prepare(resetText) {
      resetNew();
      if (resetText) nextTitle.value = nextCredit.value = '';
      return processSwap('正在处理新图片…', async () => {
        if (file.size > 12 * 1024 * 1024) throw Error('图片超过 12 MiB，请先缩小图片。');
        const candidate = await request('media-upload', file, {compress: mode.checked});
        if (candidate.archived) throw Error('这张新图已归档，请先在图库中恢复。');
        if (candidate.id === info.item.id) throw Error('选择了同一张图片，请换一张。');
        if (!await display(after, candidate, false, true)) throw Error('新图片预览失败，请重新选择。');
        after.hidden = false;
        find('.mlEmpty').hidden = true;
        newData.textContent = describe(candidate, after);
        if (resetText) {
          nextTitle.value = candidate.title;
          nextCredit.value = candidate.credit;
        }
        upload = candidate;
        const larger = candidate.compressed && candidate.size >= candidate.originalSize;
        message(larger ? '转换后未减小文件，可取消自动压缩以保留原图。'
          : info.pages.length ? '旧图将保留，替换后可以恢复上一版。' : '此次替换仅更新图库，官网保持原样。');
      });
    }
    mode.onchange = () => {
      modeHelp(find('.mlMode'), mode.checked);
      if (file) prepare(false);
    };
    const newLocal = find('.mlSwapLocal');
    async function editNew(source, chosen, direct=false) {
      let result;
      await processSwap('正在本机读取图片…', async () => {
        if (direct && !await needsPhotoEditor(source)) {
          result = {file:source, original:true};
          return;
        }
        result = await editPhoto(ui, source, {name:source.name, bytes, replaceLabel:'使用编辑结果',
          autoCompress:direct && (edited ? compress.checked : mode.checked)});
        if (!result) message('已取消编辑。');
      });
      if (!result) return;
      file = result.file;
      if (!result.original || edited) fileMode(!result.original);
      await prepare(chosen);
    }
    cmd('edit-new').onclick = () => file ? editNew(file,false) : newLocal.click();
    newLocal.onchange = () => {
      const source = newLocal.files[0];
      newLocal.value = '';
      if (source) editNew(source,true);
    };
    cmd('choose').onclick = () => picker.click();
    picker.onchange = () => {
      if (!picker.files.length) return;
      const source = picker.files[0];
      picker.value = '';
      editNew(source,true,true);
    };
    swap.oncancel = event => { if (pending) event.preventDefault(); };
    cmd('cancel').onclick = () => swap.close();
    swap.onclose = () => {
      before.removeAttribute('src');
      if (file && swap.returnValue !== 'saved') run(() => load(current.id));
      file = upload = info = null;
      swap.returnValue = '';
    };
    submit.onclick = () => processSwap('正在替换…', async () => {
      const result = await request('image-replace', {id: info.item.id, stamp: info.stamp,
        replacement: upload.id, title: nextTitle.value.trim(), credit: nextCredit.value.trim(), approved: rights.checked});
      swap.close('saved');
      await run(() => finished(result, '图片已替换'));
    });
    cmd('restore').onclick = () => run(async () => {
      const data = await inspect(), previous = data.history[0];
      if (!previous) throw Error('没有可恢复的版本，请刷新图库。');
      const impact = data.pages.length ? '将同步更新 ' + data.pages.length + ' 个页面。' : '仅更新图库，官网保持原样。';
      if (!confirm('将“' + data.item.title + '”恢复为上一版“' + previous.title + '”（' + previous.name + '）？\n' + impact)) {
        setMessage();
        return;
      }
      const result = await request('image-restore', {id: data.item.id, stamp: data.stamp});
      await finished(result, '已恢复上一版');
    });
  }
  detail.hidden = true;
  await run(() => load());
}
