/**
 * Кодировщики форматов вне нативного Canvas API.
 * Вынесены в отдельный модуль для удобства тестирования.
 */
import UTIF from 'utif2';

/** BMP (24-bit, bottom-up, BGR) из canvas. */
export function encodeBMP(canvas) {
  const w = canvas.width, h = canvas.height;
  const ctx = canvas.getContext('2d');
  const { data } = ctx.getImageData(0, 0, w, h);
  const rowSize = Math.floor((24 * w + 31) / 32) * 4; // выравнивание по 4 байта
  const pixelArraySize = rowSize * h;
  const fileSize = 54 + pixelArraySize;
  const buffer = new ArrayBuffer(fileSize);
  const view = new DataView(buffer);
  // BITMAPFILEHEADER
  view.setUint16(0, 0x4D42, true);   // 'BM'
  view.setUint32(2, fileSize, true);
  view.setUint32(10, 54, true);       // offset to pixels
  // BITMAPINFOHEADER
  view.setUint32(14, 40, true);       // header size
  view.setInt32(18, w, true);
  view.setInt32(22, h, true);         // bottom-up (положительная высота)
  view.setUint16(26, 1, true);        // planes
  view.setUint16(28, 24, true);       // bpp
  view.setUint32(34, pixelArraySize, true);
  // Пиксели (снизу вверх, BGR)
  let offset = 54;
  for (let y = h - 1; y >= 0; y--) {
    const rowStart = offset;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      view.setUint8(offset++, data[i + 2]); // B
      view.setUint8(offset++, data[i + 1]); // G
      view.setUint8(offset++, data[i]);     // R
    }
    while (offset - rowStart < rowSize) view.setUint8(offset++, 0);
  }
  return new Blob([buffer], { type: 'image/bmp' });
}

/** TIFF через UTIF.encodeImage (RGBA). */
export function encodeTIFF(canvas) {
  const w = canvas.width, h = canvas.height;
  const ctx = canvas.getContext('2d');
  const { data } = ctx.getImageData(0, 0, w, h);
  const tiff = UTIF.encodeImage(data.buffer, w, h);
  return new Blob([tiff], { type: 'image/tiff' });
}

/** ICO-контейнер с PNG-иконами 16/32/48. */
export async function encodeICO(canvas, createCanvas) {
  const makeCanvas = createCanvas || ((w, h) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  });
  const sizes = [16, 32, 48];
  const pngBlobs = [];
  for (const s of sizes) {
    const c = makeCanvas(s, s);
    c.getContext('2d').drawImage(canvas, 0, 0, s, s);
    const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
    pngBlobs.push(await blob.arrayBuffer());
  }
  const count = sizes.length;
  const headerSize = 6 + count * 16;
  let total = headerSize;
  for (const b of pngBlobs) total += b.byteLength;
  const buffer = new ArrayBuffer(total);
  const view = new DataView(buffer);
  view.setUint16(0, 0, true);      // reserved
  view.setUint16(2, 1, true);      // type = icon
  view.setUint16(4, count, true);
  let dirOffset = 6;
  let dataOffset = headerSize;
  for (let i = 0; i < count; i++) {
    const s = sizes[i];
    view.setUint8(dirOffset, s === 256 ? 0 : s); // width
    view.setUint8(dirOffset + 1, s === 256 ? 0 : s); // height
    view.setUint8(dirOffset + 2, 0); // colors
    view.setUint8(dirOffset + 3, 0); // reserved
    view.setUint16(dirOffset + 4, 1, true); // planes
    view.setUint16(dirOffset + 6, 32, true); // bpp
    view.setUint32(dirOffset + 8, pngBlobs[i].byteLength, true);
    view.setUint32(dirOffset + 12, dataOffset, true);
    new Uint8Array(buffer, dataOffset, pngBlobs[i].byteLength).set(new Uint8Array(pngBlobs[i]));
    dirOffset += 16;
    dataOffset += pngBlobs[i].byteLength;
  }
  return new Blob([buffer], { type: 'image/x-icon' });
}

/** Минимальный PDF-документ с встроенным JPEG. */
export async function encodePDF(canvas) {
  const w = canvas.width, h = canvas.height;
  const jpegBlob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.92));
  const jpeg = new Uint8Array(await jpegBlob.arrayBuffer());
  const enc = new TextEncoder();
  const parts = [];
  let length = 0;
  const push = (arr) => { parts.push(arr); length += arr.length; };

  push(enc.encode('%PDF-1.4\n'));
  const objOffsets = [];
  const addObj = (offset) => objOffsets.push(offset);

  addObj(length);
  push(enc.encode('1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n'));
  addObj(length);
  push(enc.encode('2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n'));
  addObj(length);
  push(enc.encode(`3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${w} ${h}]/Resources<</XObject<</Im0 4 0 R>>>>/Contents 5 0 R>>endobj\n`));
  addObj(length);
  push(enc.encode(`4 0 obj<</Type/XObject/Subtype/Image/Width ${w}/Height ${h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpeg.length}>>stream\n`));
  push(jpeg);
  push(enc.encode('\nendstream endobj\n'));
  addObj(length);
  const contentBytes = enc.encode(`q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q`);
  push(enc.encode(`5 0 obj<</Length ${contentBytes.length}>>stream\n`));
  push(contentBytes);
  push(enc.encode('\nendstream endobj\n'));

  const xrefOffset = length;
  push(enc.encode('xref\n0 6\n0000000000 65535 f \n'));
  for (const off of objOffsets) {
    push(enc.encode(String(off).padStart(10, '0') + ' 00000 n \n'));
  }
  push(enc.encode(`trailer<</Size 6/Root 1 0 R>>\nstartxref\n${xrefOffset}\n%%EOF`));

  return new Blob(parts, { type: 'application/pdf' });
}