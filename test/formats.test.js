/**
 * Тесты кодировщиков всех форматов вывода (BMP/ICO/TIFF/PDF) + статическая
 * проверка поддержки всех входных/выходных форматов в converter.js.
 * Запуск: node test/formats.test.js
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { encodeBMP, encodeTIFF, encodeICO, encodePDF } from '../src/encoders.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE = path.resolve(__dirname, '..');

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.log(`  ✗ ${name}: ${e.message}`); failed++; }
}
async function testAsync(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.log(`  ✗ ${name}: ${e.message}`); failed++; }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'Assertion failed'); }

// Мок canvas с RGBA-данными (2x2)
function mockCanvas(w, h) {
  const rgba = new Uint8ClampedArray(w * h * 4).fill(200);
  return {
    width: w, height: h,
    getContext: () => ({
      getImageData: () => ({ data: rgba }),
      drawImage: () => {},
    }),
    toBlob: (cb, mime) => cb(new Blob([new Uint8Array([1, 2, 3, 4])], { type: mime })),
  };
}

async function run() {
  console.log('=== Тесты форматов Privacy Compressor ===\n');

  // ---------- ВЫХОДНЫЕ ФОРМАТЫ: сигнатуры Blob ----------
  console.log('1. Энкодеры вывода (сигнатуры Blob):');

  await testAsync('BMP → сигнатура "BM", тип image/bmp', async () => {
    const blob = encodeBMP(mockCanvas(2, 2));
    assert(blob.type === 'image/bmp', 'type');
    const buf = Buffer.from(await blob.arrayBuffer());
    assert(buf[0] === 0x42 && buf[1] === 0x4D, 'signature BM');
  });

  await testAsync('TIFF → тип image/tiff, сигнатура II/MM', async () => {
    const blob = encodeTIFF(mockCanvas(2, 2));
    assert(blob.type === 'image/tiff', 'type');
    const buf = Buffer.from(await blob.arrayBuffer());
    const isII = buf[0] === 0x49 && buf[1] === 0x49;
    const isMM = buf[0] === 0x4D && buf[1] === 0x4D;
    assert(isII || isMM, 'TIFF signature');
  });

  await testAsync('ICO → тип image/x-icon, header count=3', async () => {
    const factory = (w, h) => mockCanvas(w, h);
    const blob = await encodeICO(mockCanvas(4, 4), factory);
    assert(blob.type === 'image/x-icon', 'type');
    const buf = Buffer.from(await blob.arrayBuffer());
    assert(buf.readUInt16LE(2) === 1, 'type=icon');
    assert(buf.readUInt16LE(4) === 3, 'count=3');
  });

  await testAsync('PDF → тип application/pdf, %PDF…%%EOF', async () => {
    const blob = await encodePDF(mockCanvas(4, 4));
    assert(blob.type === 'application/pdf', 'type');
    const text = Buffer.from(await blob.arrayBuffer()).toString('latin1');
    assert(text.startsWith('%PDF-1.4'), 'header');
    assert(text.trimEnd().endsWith('%%EOF'), 'EOF');
  });

  // ---------- converter.js: поддержка всех форматов ----------
  console.log('\n2. converter.js — поддержка форматов:');
  const conv = fs.readFileSync(path.join(BASE, 'src/converter.js'), 'utf-8');
  const enc = fs.readFileSync(path.join(BASE, 'src/encoders.js'), 'utf-8');

  test('импортирует энкодеры из encoders.js', () => assert(conv.includes("from './encoders.js'")));
  test('диспетчер BMP', () => assert(conv.includes("format === 'BMP'")));
  test('диспетчер ICO', () => assert(conv.includes("format === 'ICO'")));
  test('диспетчер TIFF', () => assert(conv.includes("format === 'TIFF'")));
  test('диспетчер PDF', () => assert(conv.includes("format === 'PDF'")));
  test('нативный toBlob для WebP/AVIF/JPEG/PNG', () => {
    assert(conv.includes("'image/webp'"));
    assert(conv.includes("'image/avif'"));
    assert(conv.includes("'image/jpeg'"));
    assert(conv.includes("'image/png'"));
  });
  test('детект TIFF по расширению .tif/.tiff', () => {
    assert(conv.includes(".tif") && conv.includes(".tiff"));
  });
  test('детект HEIC/HEIF', () => assert(conv.includes(".heic") && conv.includes(".heif")));
  test('downscale-only (naturalWidth, без апскейла)', () => assert(conv.includes('naturalWidth')));
  test('encoders.js экспортирует 4 энкодера', () => {
    assert(enc.includes('export function encodeBMP'));
    assert(enc.includes('export function encodeTIFF'));
    assert(enc.includes('export async function encodeICO'));
    assert(enc.includes('export async function encodePDF'));
  });

  // ---------- ВХОДНЫЕ ФОРМАТЫ: accept + processFiles ----------
  console.log('\n3. Входные форматы (index.html accept + main.js):');
  const html = fs.readFileSync(path.join(BASE, 'index.html'), 'utf-8');
  const main = fs.readFileSync(path.join(BASE, 'src/main.js'), 'utf-8');
  for (const f of ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/heic', 'image/gif', 'image/bmp', 'image/svg+xml', 'image/tiff']) {
    test(`accept содержит ${f}`, () => assert(html.includes(f)));
  }
  for (const e of ['jpg', 'png', 'webp', 'avif', 'heic', 'gif', 'bmp', 'svg', 'tif', 'tiff']) {
    test(`processFiles допускает .${e}`, () => assert(main.includes(`'${e}'`)));
  }

  console.log('\n' + '='.repeat(50));
  console.log(`Результат: ${passed} пройдено, ${failed} не пройдено`);
  if (failed > 0) process.exit(1);
  console.log('Все тесты форматов пройдены!');
}

run();