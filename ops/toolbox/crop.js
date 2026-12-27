// Only the view is scaled. All stored coordinates are oriented source pixels.
function createCrop(host, image, onChange) {
  const W = image.naturalWidth || image.width, H = image.naturalHeight || image.height;
  if (!W || !H) throw Error('请先加载原图。');
  const stage = document.createElement('div');
  stage.className = 'cropStage';
  stage.tabIndex = 0;
  stage.setAttribute('role', 'group');
  stage.innerHTML = '<div class="cropFrame"><div class="cropMask"><div></div></div><div class="cropBox"></div></div>';
  const frame = stage.querySelector('.cropFrame'), box = stage.querySelector('.cropBox');
  frame.prepend(image);
  for (const side of ['n', 'e', 's', 'w', 'nw', 'ne', 'se', 'sw']) {
    const handle = document.createElement('span');
    handle.dataset.handle = side;
    box.append(handle);
  }
  host.replaceChildren(stage);

  const full = {x: 0, y: 0, width: W, height: H};
  const get = () => ({...rect});
  const clamp = (n, min, max) => Math.max(min, Math.min(max, Math.round(n)));
  let rect = full, ratio = 0, unit, drag;
  function render() {
    const {x, y, width, height} = rect;
    frame.style.setProperty('--crop-left', x / W * 100 + '%');
    frame.style.setProperty('--crop-top', y / H * 100 + '%');
    frame.style.setProperty('--crop-width', width / W * 100 + '%');
    frame.style.setProperty('--crop-height', height / H * 100 + '%');
    box.classList.toggle('cropFull', width === W && height === H);
    stage.setAttribute('aria-label', '裁剪区域，左上角 ' + x + '，' + y + '，宽 ' + width +
      '，高 ' + height + ' 像素。方向键微移，按住 Shift 每次移动 10 像素。');
  }
  function layout() {
    const scale = Math.min((stage.clientWidth - 28) / W, (stage.clientHeight - 28) / H);
    if (scale <= 0) return;
    frame.style.width = Math.max(1, W * scale) + 'px';
    frame.style.height = Math.max(1, H * scale) + 'px';
  }
  const observer = new ResizeObserver(layout);
  observer.observe(stage);
  layout();
  render();

  function commit(x, y, width, height) {
    const next = {x: clamp(x, 0, W - width), y: clamp(y, 0, H - height), width, height};
    if (Object.keys(next).some(k => next[k] !== rect[k])) {
      rect = next;
      render();
      onChange(get());
    }
    return get();
  }

  // Snap common ratios to exact whole-pixel multiples. Extremely small images
  // that cannot contain one full unit use the nearest available pixel.
  function fit(w, h, maxW = W, maxH = H) {
    if (!ratio) return [clamp(w, 1, maxW), clamp(h, 1, maxH)];
    if (unit) {
      const [uw, uh] = unit;
      const limit = Math.floor(Math.min(maxW / uw, maxH / uh));
      if (limit >= 1) {
        const count = clamp(w / uw, 1, limit);
        return [count * uw, count * uh];
      }
    }
    const width = Math.min(w, maxW, maxH * ratio);
    return [clamp(width, 1, maxW), clamp(width / ratio, 1, maxH)];
  }
  function setRatio(value) {
    ratio = Number.isFinite(value) && value > 0 ? value : 0;
    unit = null;
    if (!ratio) return get();
    for (let n = 1; n <= 32; n++) {
      const w = Math.round(ratio * n);
      if (w > 0 && Math.abs(w / n - ratio) < 1e-9) {
        unit = [w, n];
        break;
      }
    }
    const [w, h] = fit(W, H);
    return commit((W - w) / 2, (H - h) / 2, w, h);
  }
  function set(patch) {
    const value = k => Number.isFinite(patch[k]) ? patch[k] : rect[k];
    let w = value('width'), h = value('height');
    if (ratio && w === rect.width && h !== rect.height) w = h * ratio;
    [w, h] = fit(w, h);
    return commit(value('x'), value('y'), w, h);
  }
  function reset() {
    setRatio(0);
    return set(full);
  }

  function point(e) {
    const bounds = frame.getBoundingClientRect();
    return [Math.round((e.clientX - bounds.left) * W / bounds.width),
            Math.round((e.clientY - bounds.top) * H / bounds.height)];
  }
  function start(e) {
    if (drag || e.button !== 0 || !e.isPrimary) return;
    const [x, y] = point(e);
    const mode = e.target.dataset.handle ||
      (e.target === box && !box.classList.contains('cropFull') && !e.altKey ? 'move' : 'draw');
    drag = {id: e.pointerId, x, y, mode, rect, px: e.clientX, py: e.clientY};
    stage.focus({preventScroll: true});
    stage.setPointerCapture(e.pointerId);
    stage.style.cursor = mode === 'move' ? 'grabbing' : mode === 'draw' ? 'crosshair' : mode + '-resize';
    e.preventDefault();
  }
  function update(e) {
    if (e.pointerId !== drag?.id) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.px, e.clientY - drag.py) < 2) return;
    drag.moved = true;
    const [x, y] = point(e), dx = x - drag.x, dy = y - drag.y;
    const {mode, rect: r} = drag;
    if (mode === 'move') return commit(r.x + dx, r.y + dy, r.width, r.height);

    // The opposite corner or edge stays fixed. For a new selection the first
    // pointer position is the anchor, and dragging in any direction is valid.
    const draw = mode === 'draw';
    const left = draw ? dx < 0 || drag.x >= W : mode.includes('w');
    const top = draw ? dy < 0 || drag.y >= H : mode.includes('n');
    const horizontal = draw || left || mode.includes('e');
    const vertical = draw || top || mode.includes('s');
    // A redraw started next to an edge still needs space for one ratio unit.
    const minW = Math.min(W, unit?.[0] || 1), minH = Math.min(H, unit?.[1] || 1);
    const ax = draw ? clamp(drag.x, left ? minW : 0, left ? W : W - minW) : r.x + (left ? r.width : 0);
    const ay = draw ? clamp(drag.y, top ? minH : 0, top ? H : H - minH) : r.y + (top ? r.height : 0);
    let w = draw ? Math.abs(x - ax) : r.width + (left ? -dx : dx);
    const h = draw ? Math.abs(y - ay) : r.height + (top ? -dy : dy);
    if (ratio) {
      if (draw) w = Math.max(w, h * ratio);
      else if (!horizontal || (vertical && Math.abs(dy * ratio) > Math.abs(dx))) w = h * ratio;
    }
    const [width, height] = fit(horizontal || ratio ? w : r.width, vertical ? h : r.height,
      horizontal ? (left ? ax : W - ax) : W, vertical ? (top ? ay : H - ay) : H);
    commit(horizontal ? ax - (left ? width : 0) : ax + (r.width - width) / 2,
           vertical ? ay - (top ? height : 0) : ay + (r.height - height) / 2, width, height);
  }
  function end(e) {
    if (drag?.id !== e.pointerId) return;
    if (e.type === 'pointerup') update(e);
    drag = null;
    stage.style.cursor = '';
  }
  stage.onpointerdown = start;
  stage.onpointermove = update;
  stage.onpointerup = stage.onpointercancel = stage.onlostpointercapture = end;
  stage.onkeydown = e => {
    if (drag || e.altKey || e.ctrlKey || e.metaKey) return;
    const delta = {ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1]}[e.key];
    if (!delta) return;
    e.preventDefault();
    const step = e.shiftKey ? 10 : 1;
    commit(rect.x + step * delta[0], rect.y + step * delta[1], rect.width, rect.height);
  };
  return {get, set, setRatio, reset, destroy() {
    observer.disconnect();
    stage.remove();
  }};
}
