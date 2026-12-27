// TIFF is an editor input only. Decode the chosen IFD locally; never send the
// raw file, embedded metadata, other pages or scientific channels to the desk.
function isTiff(buffer) {
  if (buffer.byteLength < 4) return false;
  const magic = new DataView(buffer).getUint32(0);
  return [0x49492a00, 0x4d4d002a, 0x49492b00, 0x4d4d002b].includes(magic);
}

function tiffCheck(ok, detail = '文件不完整或数据损坏') {
  if (!ok) throw Error('无法读取 TIFF，' + detail + '。请保留原件，并尝试从原软件导出普通 TIFF 或 PNG。');
}

function tiffDirectory(buffer) {
  tiffCheck(isTiff(buffer) && buffer.byteLength >= 8);
  const view = new DataView(buffer), little = view.getUint8(0) === 73;
  const word = pos => view.getUint16(pos, little);
  const long = pos => view.getUint32(pos, little);
  tiffCheck(word(2) === 42, '暂不支持 BigTIFF');
  const pages = [], seen = new Set();
  for (let pos = long(4); pos; ) {
    tiffCheck(pos >= 8 && pos + 2 <= view.byteLength && !seen.has(pos));
    const n = word(pos), end = pos + 2 + n * 12;
    tiffCheck(n && end + 4 <= view.byteLength);
    tiffCheck(pages.length < 2048, '页数超过 2048');
    seen.add(pos);
    pages.push(pos);
    pos = long(end);
  }
  tiffCheck(pages.length);
  function fields(page) {
    tiffCheck(Number.isInteger(page) && page >= 0 && page < pages.length, '页码无效');
    const at = pages[page], entries = new Map();
    for (let i = 0, pos = at + 2; i < word(at); i++, pos += 12) entries.set(word(pos), pos);
    // Read only the numeric tags used for decoding. Unknown private tags are ignored.
    return (tag, fallback = [], limit = 8) => {
      if (!entries.has(tag)) return fallback;
      const p = entries.get(tag), type = word(p + 2), count = long(p + 4);
      const unit = ({1:1, 3:2, 4:4, 7:1})[type];
      tiffCheck(unit && count > 0 && count <= limit);
      const offset = count * unit <= 4 ? p + 8 : long(p + 8);
      tiffCheck(offset + count * unit <= view.byteLength);
      if (unit === 1) return new Uint8Array(buffer, offset, count);
      const read = unit === 2 ? word : long;
      return Array.from({length:count}, (_, i) => read(offset + i * unit));
    };
  }
  return {pages:pages.length, fields, little};
}

// TIFF 6.0, sections 9 and 13. Each block has a fixed maximum expanded size.
function unpackTiffBits(input, out) {
  let p = 0, i = 0;
  while (i < input.length && p < out.length) {
    const cmd = input[i++];
    if (cmd === 128) continue;
    const n = cmd < 128 ? cmd + 1 : 257 - cmd;
    tiffCheck(p + n <= out.length && i + (cmd < 128 ? n : 1) <= input.length);
    if (cmd < 128) { out.set(input.subarray(i, i+n), p); i += n; }
    else out.fill(input[i++], p, p+n);
    p += n;
  }
  tiffCheck(p === out.length);
}

function unpackTiffLzw(input, out) {
  // Dictionary entries are bounded references to already decoded bytes.
  const start = new Uint32Array(4096), size = new Uint16Array(4096);
  let p = 0, bit = 0, width = 9, next = 258, previous = -1;
  while (bit + width <= input.length * 8) {
    const i = bit >>> 3;
    const bits = (input[i] << 16) | (input[i+1] << 8) | input[i+2];
    const code = (bits >>> (24 - width - (bit & 7))) & ((1 << width) - 1);
    bit += width;
    if (code === 256) { next = 258; width = 9; previous = -1; continue; }
    if (code === 257) break;
    const here = p;
    tiffCheck(code <= next && p < out.length);
    if (code < 256) out[p++] = code;
    else {
      const special = code === next;
      tiffCheck(!special || previous >= 0);
      const off = special ? previous : start[code], length = special ? p - previous : size[code];
      tiffCheck(length > 0 && off + length <= p && p + length + Number(special) <= out.length);
      out.copyWithin(p, off, off + length);
      p += length;
      if (special) out[p++] = out[off];
    }
    if (previous >= 0 && next < 4096) {
      start[next] = previous;
      size[next++] = here - previous + 1;
      if (width < 12 && next === (1 << width) - 1) width++;
    }
    previous = here;
  }
  tiffCheck(p === out.length);
}

async function unpackTiffBlock(input, length, compression) {
  if (compression === 1) {
    tiffCheck(input.length >= length);
    return input.subarray(0, length);
  }
  const out = new Uint8Array(length);
  if (compression === 32773) unpackTiffBits(input, out);
  else if (compression === 5) unpackTiffLzw(input, out);
  else {
    tiffCheck(typeof DecompressionStream === 'function', '当前浏览器不支持解压，请使用新版 Edge 或 Chrome');
    const stream = new Blob([input]).stream().pipeThrough(new DecompressionStream('deflate'));
    let pos = 0;
    try {
      for await (const part of stream) {
        tiffCheck(pos + part.length <= length);
        out.set(part, pos);
        pos += part.length;
      }
    } catch { tiffCheck(false, 'Deflate 数据损坏'); }
    tiffCheck(pos === length);
  }
  return out;
}

async function decodeTiff(buffer, page = 0) {
  const {pages, fields, little} = tiffDirectory(buffer);
  const list = fields(page);
  const value = (tag, fallback) => list(tag, [fallback], 1)[0];
  const w = value(256), h = value(257), photo = value(262), compression = value(259, 1);
  const channels = value(277, 1), layout = value(284, 1), separate = layout === 2;
  const bits = list(258, [1]), depth = bits[0], orient = value(274, 1);
  const predictor = value(317, 1), alpha = value(338, 0);
  tiffCheck(w && h && w*h <= 25000000 && Math.max(w,h) <= 16384,
    '单页最多 2500 万像素，单边最多 16384 像素');
  tiffCheck([1, 5, 7, 8, 32946, 32773].includes(compression), '暂不支持该压缩编码（'+compression+'）');
  tiffCheck([0,1,2,3,5].includes(photo) || (photo === 6 && compression === 7), '暂不支持该色彩模式');
  const base = (photo === 2 || photo === 6) ? 3 : photo === 5 ? 4 : 1;
  tiffCheck([1,2].includes(layout) && (channels === base || channels === base+1 && base !== 4) &&
    (bits.length === 1 || bits.length === channels) && bits.every(b => b === depth) &&
    list(339, [1]).every(v => v === 1) && [0,1,2].includes(alpha) &&
    ([8,16].includes(depth) || (channels === 1 && [1,2,4].includes(depth))),
    '支持无符号灰度、调色板、RGB 和 CMYK，暂不支持浮点或额外科研通道');
  tiffCheck(orient >= 1 && orient <= 8 && value(266, 1) === 1 &&
    (predictor === 1 || (predictor === 2 && depth >= 8)), '方向、位序或预测方式不受支持');
  const palette = photo === 3 ? list(320, [], 3 * (1 << depth)) : null;
  if (palette) tiffCheck(palette.length === 3 * (1 << depth));
  // Do not silently turn an unlabelled scientific channel into transparency.
  const unlabelled = channels > base && alpha === 0;
  const jpeg = compression === 7, tables = jpeg ? list(347, [], 65536) : null;
  if (jpeg) tiffCheck(!separate && depth === 8 && [1,2,6].includes(photo) && channels === base &&
    predictor === 1 && typeof createImageBitmap === 'function', '不支持该 JPEG 压缩方式');

  const tiled = value(322) !== undefined, bw = tiled ? value(322) : w;
  const bh = tiled ? value(323) : Math.min(h, value(278,h));
  tiffCheck(bw && bh && bw <= 16384 && bh <= 16384 && bw * bh <= 25000000);
  const across = Math.ceil(w / bw), blocks = across * Math.ceil(h / bh);
  const count = blocks * (separate ? channels : 1);
  tiffCheck(count <= 131072 && (!tiled || blocks * bw * bh <= 50000000), '分块数或填充区域过大');
  const offsets = list(tiled ? 324 : 273, [], count), lengths = list(tiled ? 325 : 279, [], count);
  tiffCheck(offsets.length === count && lengths.length === count);
  let total = 0;
  for (let i=0; i<count; i++) {
    tiffCheck(offsets[i] >= 8 && lengths[i] > 0 && offsets[i] + lengths[i] <= buffer.byteLength);
    total += lengths[i];
  }
  tiffCheck(total <= buffer.byteLength * 2);
  const width = orient >= 5 ? h : w, height = orient >= 5 ? w : h;
  const [origin, dx, dy] = [
    [0,1,w], [w-1,-1,w], [w*h-1,-1,-w], [(h-1)*w,1,-w],
    [0,h,1], [h-1,h,-1], [w*h-1,-h,-1], [(w-1)*h,-h,1]
  ][orient-1];
  const data = new Uint8ClampedArray(4*w*h);
  const max = (1<<depth)-1, stride = separate ? 1 : channels;
  const rowBytes = Math.ceil(bw * depth * stride / 8);
  const samples = new Uint32Array(channels);
  let yieldAt = Date.now() + 35;
  for (let k = 0; k < blocks; k++) {
    const left = k % across * bw, top = Math.floor(k / across) * bh;
    const rows = Math.min(bh, h-top), cols = Math.min(bw, w-left);
    const planes = [];
    for (let j=0; j<(separate?channels:1); j++) {
      const i = k + j*blocks;
      const input = new Uint8Array(buffer, offsets[i], lengths[i]);
      const raw = jpeg ? await tiffJpeg(input,tables,bw,tiled?bh:rows) :
        await unpackTiffBlock(input, rowBytes * (tiled ? bh : rows), compression);
      planes.push(raw);
    }
    for (let y=0; y<rows; y++) {
      samples.fill(0);
      let dst = (origin + left*dx + (top+y)*dy) * 4;
      for (let x=0; x<cols; x++, dst+=dx*4) {
        if (jpeg) {
          const p = (y*bw+x)*4, raw = planes[0];
          data[dst]=raw[p]; data[dst+1]=raw[p+1]; data[dst+2]=raw[p+2]; data[dst+3]=255;
          continue;
        }
        for (let c=0; c<channels; c++) {
          const raw = planes[separate ? c : 0], bit = (x*stride + (separate ? 0 : c))*depth;
          const i = y*rowBytes + (bit >>> 3);
          let v = raw[i];
          if (depth === 16) v = little ? v | (raw[i+1]<<8) : (v<<8) | raw[i+1];
          else if (depth < 8) v = (v >>> (8-depth-(bit&7))) & max;
          samples[c] = predictor === 2 ? (samples[c]+v)&max : v;
        }
        const a = channels > base && !unlabelled ? samples[base] : max;
        const scale = alpha === 1 && a ? 255/a : 255/max;
        if (palette) {
          for (let c=0; c<3; c++) data[dst+c] = palette[samples[0]+c*(max+1)] / 257;
        } else if (photo === 5) {
          const kScale = (max-samples[3]) * scale / max;
          for (let c=0; c<3; c++) data[dst+c] = (max-samples[c])*kScale;
        } else if (photo === 2) {
          for (let c=0; c<3; c++) data[dst+c] = samples[c]*scale;
        } else {
          const gray = (photo === 0 ? max-samples[0] : samples[0])*scale;
          data[dst] = data[dst+1] = data[dst+2] = gray;
        }
        data[dst+3] = a*255/max;
      }
      if (!(y%32) && Date.now() > yieldAt) {
        await new Promise(resolve => setTimeout(resolve, 0));
        yieldAt = Date.now()+35;
      }
    }
  }
  return {width,height,data,pages,depth,photo,unlabelled};
}

// TIFF Technical Note 2: the JPEG tables may be shared by all tiles/strips.
async function tiffJpeg(input, tables, width, height) {
  const pieces = tables.length ? [tables.slice(0,-2), input.subarray(2)] : [input];
  const blob = new Blob(pieces,{type:'image/jpeg'});
  const info = photoHeader(await blob.arrayBuffer());
  tiffCheck(info.type === 'image/jpeg' && info.width === width && info.height === height);
  const image = await createImageBitmap(blob,{imageOrientation:'none'}).catch(()=>null);
  tiffCheck(image && image.width===width && image.height===height,'无法解码内嵌的 JPEG 图块');
  const canvas = document.createElement('canvas');
  canvas.width=width; canvas.height=height;
  try {
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image,0,0);
    return ctx.getImageData(0,0,width,height).data;
  } finally {
    image.close();
    canvas.width=canvas.height=0;
  }
}
