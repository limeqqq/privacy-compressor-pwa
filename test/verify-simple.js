/**
 * Privacy Compressor & Asset Stripper — Простая верификация (только Node.js)
 * Запуск: node test/verify-simple.js
 */

import fs from 'fs';
import path from 'path';

const BASE = process.cwd();
let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.log(`  ✗ ${name}: ${err.message}`);
    failed++;
  }
}

function assert(condition, msg) {
  if (!condition) throw new Error(msg || 'Assertion failed');
}

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.resolve(BASE, rel), 'utf-8'));
}

function readFile(rel) {
  return fs.readFileSync(path.resolve(BASE, rel), 'utf-8');
}

console.log('=== Верификация Privacy Compressor & Asset Stripper ===\n');

// ========== package.json ==========
console.log('1. package.json:');
{
  const pkg = readJson('package.json');
  test('"type" равен "module"', () => assert(pkg.type === 'module'));
  test('скрипт dev = "vite"', () => assert(pkg.scripts.dev === 'vite'));
  test('скрипт build = "vite build"', () => assert(pkg.scripts.build === 'vite build'));
  test('скрипт preview = "vite preview"', () => assert(pkg.scripts.preview === 'vite preview'));
  test('зависимость heic-to есть', () => assert(typeof pkg.dependencies['heic-to'] === 'string'));
  test('зависимость jszip есть', () => assert(typeof pkg.dependencies.jszip === 'string'));
}

// ========== manifest.json ==========
console.log('\n2. public/manifest.json:');
{
  const manifest = readJson('public/manifest.json');
  test('валидный JSON', () => assert(typeof manifest === 'object'));
  test('display = standalone', () => assert(manifest.display === 'standalone'));
  test('name есть', () => assert(typeof manifest.name === 'string'));
  test('short_name есть', () => assert(typeof manifest.short_name === 'string'));
  test('theme_color есть', () => assert(typeof manifest.theme_color === 'string'));
  test('background_color есть', () => assert(typeof manifest.background_color === 'string'));
  test('иконки есть', () => assert(Array.isArray(manifest.icons) && manifest.icons.length > 0));
  test('пути к иконкам локальные (без CDN)', () => {
    for (const icon of manifest.icons) {
      assert(!icon.src.match(/^https?:\/\//), `Иконка ${icon.src} указывает на внешний URL`);
    }
  });
}

// ========== sw.js ==========
console.log('\n3. public/sw.js:');
{
  const sw = readFile('public/sw.js');
  test('содержит install/activate/fetch', () => {
    assert(sw.includes('install') && sw.includes('activate') && sw.includes('fetch'));
  });
  test('использует cache-first (caches.match)', () => assert(sw.includes('caches.match')));
  test('кэширует статические файлы', () => assert(sw.includes('urlsToCache')));
  test('не содержит внешних бэкендов', () => {
    assert(!sw.match(/https?:\/\/[^'"]+/g), 'SW содержит внешние URL');
  });
}

// ========== converter.js ==========
console.log('\n4. src/converter.js:');
{
  const conv = readFile('src/converter.js');
  test('использует современную библиотеку heic-to', () => assert(conv.includes("from 'heic-to'")));
  test('вызывает heicTo для декодирования HEIC', () => assert(conv.includes('heicTo(')));
  test('распознаёт HEIC по mime image/heic', () => assert(conv.includes('image/heic')));
  test('распознаёт HEIC по расширению .heic', () => assert(conv.includes(".heic")));
  test('распознаёт HEIF по расширению .heif', () => assert(conv.includes(".heif")));
  test('использует canvas.toBlob', () => assert(conv.includes('canvas.toBlob')));
  test('поддерживает JPEG/WebP/PNG через toBlob', () => {
    assert(conv.includes("'image/jpeg'"));
    assert(conv.includes("'image/webp'"));
    assert(conv.includes("'image/png'"));
  });
  test('не содержит внешних бэкендов', () => assert(!conv.match(/https?:\/\/[^'"]+/g)));
  test('не импортирует неиспользуемый JSZip', () => assert(!conv.includes("import JSZip")));
}

// ========== main.js ==========
console.log('\n5. src/main.js:');
{
  const main = readFile('src/main.js');
  test('нормализует качество (деление на 100)', () => assert(main.match(/quality\s*=\s*.*\/100/)));
  test('поддерживает форматы WebP, JPEG, PNG', () => {
    assert(main.includes("'WebP'"));
    assert(main.includes("'JPEG'"));
    assert(main.includes("'PNG'"));
  });
  test('обрабатывает файлы последовательно (await в цикле)', () => assert(main.includes('await convertFile')));
  test('регистрирует Service Worker', () => assert(main.includes('serviceWorker.register')));
  test('не содержит внешних бэкендов', () => assert(!main.match(/https?:\/\/[^'"]+/g)));
}

// ========== ui.js ==========
console.log('\n6. src/ui.js:');
{
  const ui = readFile('src/ui.js');
  test('содержит formatBytes', () => assert(ui.includes('formatBytes')));
  test('обрабатывает DnD (dragover, drop)', () => {
    assert(ui.includes('dragover'));
    assert(ui.includes('drop'));
  });
  test('обновляет прогресс-бары', () => assert(ui.includes('progress-bar')));
  test('отображает % экономии', () => assert(ui.includes('saved')));
  test('экспортирует addFileToQueue, updateFileInUI, clearFileListUI', () => {
    assert(ui.includes('export function addFileToQueue'));
    assert(ui.includes('export function updateFileInUI'));
    assert(ui.includes('export function clearFileListUI'));
  });
}

// ========== zip.js ==========
console.log('\n7. src/zip.js:');
{
  const zip = readFile('src/zip.js');
  test('использует JSZip', () => assert(zip.includes('jszip')));
  test('генерирует blob тип', () => assert(zip.includes("type: 'blob'")));
  test('triggering скачивание через link.click', () => assert(zip.includes('link.click')));
}

// ========== index.html ==========
console.log('\n8. index.html:');
{
  const html = readFile('index.html');
  test('содержит drop-zone', () => assert(html.includes('drop-zone')));
  test('содержит селект output-format', () => assert(html.includes('output-format')));
  test('содержит слайдер quality', () => assert(html.includes('id="quality"')));
  test('содержит чекбокс strip-metadata', () => assert(html.includes('strip-metadata')));
  test('содержит кнопку начала обработки', () => assert(html.includes('start-processing')));
  test('кнопка ZIP убрана (авто-скачивание)', () => assert(!html.includes('download-zip')));
  test('содержит кнопку очистки', () => assert(html.includes('clear-list')));
  test('не содержит внешних CDN', () => {
    const cdn = html.match(/https?:\/\/[^'"]*(cdnjs|googleapis|unpkg|jsdelivr)[^'"]*/g);
    assert(!cdn, `Найдены внешние CDN: ${cdn}`);
  });
}

// ========== ИТОГ ==========
console.log('\n' + '='.repeat(60));
console.log(`Результат: ${passed} пройдено, ${failed} не пройдено`);
if (failed > 0) {
  process.exit(1);
} else {
  console.log('Все проверки пройдены успешно!');
}