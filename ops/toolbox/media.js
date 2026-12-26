// Inline in the authenticated desktop page. The public website never sees this catalogue.
async function mountMedia(container, request, canEdit, onPick) {
  const ui = document.createElement('div');
  ui.className = 'mediaLibrary';
  ui.innerHTML = `
    <div class="mlBar">
      <input type="search" aria-label="搜索图库" placeholder="搜索标题、文件名或出处">
      <select aria-label="筛选图片">
        <option value="active">未归档</option><option value="upload">后台上传</option>
        <option value="site">官网原图</option><option value="approved">可公开</option>
        <option value="pending">待核对</option><option value="archived">已归档</option>
      </select>
      <button type="button" data-cmd="refresh">刷新图库</button>
      <button type="button" class="mlPrimary" data-cmd="upload">＋ 上传图片</button>
      <input hidden type="file" accept=".png,.jpg,.jpeg,.webp" multiple>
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
      <img alt=""><p></p></dialog>`;
  container.replaceChildren(ui);
  const find = selector => ui.querySelector(selector);
  const cmd = name => find('[data-cmd="' + name + '"]');
  const search = find('input[type="search"]'), filter = find('select'), files = find('input[type="file"]');
  const title = find('input[type="text"]'), credit = find('textarea'), allowed = find('input[type="checkbox"]');
  const grid = find('.mlGrid'), detail = find('.mlDetails'), preview = find('.mlZoom img'), modal = find('dialog');
  const batchSize = 9;
  let items = [], current, page = 0, changed = false, busy = false;
  const status = item => item.archived ? '已归档' : item.approved ? '可公开' : '待核对';
  const origin = item => item.source === 'site' ? '官网原图' : '上传';
  const setMessage = (msg = '', error = false) => {
    find('.mlMessage').textContent = msg;
    find('.mlMessage').classList.toggle('mlError', error);
  };
  find('.mlHelp').textContent = canEdit
    ? '支持 JPG、PNG、WebP，每张最多 12 MiB、2500 万像素。上传只保存去除元数据的网页副本，长边不超过 3200 像素。原件请自行留存。'
    : '图库为只读模式。官网原图沿用现有展示，新增引用需要先核对授权。';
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
  async function display(img, item, thumb) {
    img.removeAttribute('src');
    img.alt = item.title;
    img.dataset.key = item.id;
    try {
      let data = thumb && cache.get(item.id);
      if (!data) {
        data = request('media-file', {id: item.id, thumb});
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
    cmd('pick').disabled = changed || current.archived || !current.approved;
    find('.mlHint').textContent = changed ? '请先保存修改。' : current.archived
      ? '恢复后可以继续编辑和选用。'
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
    title.disabled = credit.disabled = allowed.disabled = !canEdit || item.archived;
    cmd('save').hidden = !canEdit || item.archived;
    cmd('archive').textContent = item.archived ? '恢复' : '归档';
    const dims = item.width ? item.width + ' × ' + item.height + ' px · ' : '';
    find('.mlFile').textContent = item.name + ' · ' + dims + Math.ceil(item.size / 1024) + ' KiB';
    controls();
    display(preview, item, true);
  }
  function render(preferred) {
    const q = search.value.trim().toLowerCase();
    const result = items.filter(item => {
      if (![item.name, item.title, item.credit].join(' ').toLowerCase().includes(q)) return false;
      if (filter.value === 'archived') return item.archived;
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
      let last, added = 0, duplicate = 0;
      const errors = [];
      for (const [index, file] of selected.entries()) {
        setMessage('正在上传 ' + (index+1) + ' / ' + selected.length);
        try {
          if (file.size > 12 * 1024 * 1024) throw Error('超过 12 MiB');
          last = await request('media-upload', file);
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
  detail.hidden = true;
  await run(() => load());
}
