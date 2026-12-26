// Check the actual image container before asking the browser to allocate pixels.
// Library filenames can retain a previous extension after WebP compression.
function photoHeader(buffer) {
  const data = new DataView(buffer), length = data.byteLength;
  const byte = i => data.getUint8(i);
  const tag = i => String.fromCharCode(byte(i), byte(i+1), byte(i+2), byte(i+3));
  const bad = () => { throw Error('图片文件不完整或格式无效，请选择静态 JPG、PNG 或 WebP。'); };
  const animated = () => { throw Error('暂不支持动图，请先导出一帧静态图片。'); };
  function dimensions(type, width, height) {
    if (!width || !height) bad();
    if (Math.max(width, height) > 16384 || width * height > 25000000)
      throw Error('图片过大，请使用不超过 2500 万像素、单边不超过 16384 像素的图片。');
    return {type, width, height};
  }
  if (length < 12) bad();
  if (data.getUint32(0) === 0x89504e47 && data.getUint32(4) === 0x0d0a1a0a) {
    if (length < 33 || data.getUint32(8) !== 13 || tag(12) !== 'IHDR') bad();
    const result = dimensions('image/png', data.getUint32(16), data.getUint32(20));
    let pixels = false;
    for (let i = 8; i+12 <= length;) {
      const size = data.getUint32(i), name = tag(i+4);
      i += 12 + size;
      if (i > length) bad();
      if (name === 'acTL' || name === 'fcTL' || name === 'fdAT') animated();
      if (name === 'IDAT') pixels = true;
      if (name === 'IEND' && !size && i === length && pixels) return result;
    }
    bad();
  }
  if (tag(0) === 'RIFF' && tag(8) === 'WEBP') {
    if (data.getUint32(4, true) + 8 !== length) bad();
    const u24 = i => data.getUint16(i, true) + byte(i+2) * 65536;
    let canvas, pixels, i = 12;
    for (; i+8 <= length;) {
      const name = tag(i), size = data.getUint32(i+4, true), start = i+8;
      i = start + size + (size & 1);
      if (i > length) bad();
      if (name === 'ANIM' || name === 'ANMF') animated();
      if (name === 'VP8X') {
        if (start !== 20 || size !== 10) bad();
        if (byte(start) & 2) animated();
        canvas = dimensions('image/webp', 1+u24(start+4), 1+u24(start+7));
      } else if (name === 'VP8 ') {
        if (pixels || size < 10 || u24(start+3) !== 0x2a019d) bad();
        pixels = dimensions('image/webp', data.getUint16(start+6, true) & 16383,
          data.getUint16(start+8, true) & 16383);
      } else if (name === 'VP8L') {
        if (pixels || size < 5 || byte(start) !== 0x2f) bad();
        const bits = data.getUint32(start+1, true);
        pixels = dimensions('image/webp', 1+(bits & 16383), 1+((bits >>> 14) & 16383));
      }
    }
    if (i !== length || !pixels || (canvas && (canvas.width !== pixels.width || canvas.height !== pixels.height))) bad();
    return pixels;
  }
  if (data.getUint16(0) === 0xffd8) {
    // Skip APP/EXIF segments by length, including any embedded thumbnail.
    for (let i = 2; i+4 <= length;) {
      if (byte(i) !== 0xff) bad();
      while (i < length && byte(i) === 0xff) i++;
      if (i+3 > length) bad();
      const code = byte(i++), size = data.getUint16(i);
      if (code === 0xda || code === 0xd9 || size < 2 || i+size > length) bad();
      if (code >= 0xc0 && code <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(code)) {
        if (size < 8) bad();
        return dimensions('image/jpeg', data.getUint16(i+5), data.getUint16(i+3));
      }
      i += size;
    }
  }
  bad();
}

async function decodePhoto(blob) {
  if (!(blob instanceof Blob) || !blob.size || blob.size > 12 * 1024 * 1024)
    throw Error('请选择非空图片，单张不超过 12 MiB。');
  const buffer = await blob.arrayBuffer().catch(() => { throw Error('无法读取图片，请重新选择文件。'); });
  const {type, width, height} = photoHeader(buffer);
  const image = new Image(), url = URL.createObjectURL(blob.slice(0, blob.size, type));
  try {
    image.src = url;
    await image.decode();
    // Browser decoding applies the camera orientation. A quarter turn exchanges axes.
    const w = image.naturalWidth, h = image.naturalHeight;
    if ((w !== width || h !== height) && (w !== height || h !== width)) throw Error();
    image.dataset.format = type.slice(6);
    return image;
  } catch {
    throw Error('无法解码原图，请检查图片是否完整。');
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function renderPhoto(image, rect, options) {
  const {x, y, width: w, height: h} = rect || {};
  const {format, quality = 90, compress} = options || {};
  if (!(image instanceof HTMLImageElement) || !image.complete ||
      ![x, y, w, h].every(Number.isSafeInteger) || x < 0 || y < 0 || w < 1 || h < 1 ||
      x+w > image.naturalWidth || y+h > image.naturalHeight || w*h > 25000000 || Math.max(w,h) > 16384)
    throw Error('请在原图范围内选择有效的裁剪区域。');
  if (!['jpeg', 'png', 'webp'].includes(format) || typeof compress !== 'boolean' ||
      !Number.isInteger(quality) || quality < 1 || quality > 100)
    throw Error('请核对输出格式、画质和压缩选项。');
  const scale = compress ? Math.min(1, 1920 / Math.max(w, h)) : 1;
  const width = Math.max(1, Math.round(w * scale)), height = Math.max(1, Math.round(h * scale));
  const canvas = document.createElement('canvas'), mime = 'image/' + format;
  canvas.width = width;
  canvas.height = height;
  try {
    const ctx = canvas.getContext('2d');
    if (format === 'jpeg') {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, x, y, w, h, 0, 0, width, height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, mime, quality / 100));
    if (!blob?.size || blob.type !== mime) throw Error();
    return {blob, width, height};
  } catch {
    throw Error('无法生成该格式的图片，请尝试缩小尺寸或切换输出格式。');
  } finally {
    canvas.width = canvas.height = 0;
  }
}
