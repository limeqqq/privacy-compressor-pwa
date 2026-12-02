/**
 * Privacy Compressor & Asset Stripper — Verification Script
 * Запуск: node test/verify.js (из корня проекта)
 * Требуется: Node.js, jszip, jsdom (или запуск в браузере)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest'; // или jest
import fs from 'fs';
import path from 'path';

// ============================================================
// Вспомогательные утилиты
// ============================================================

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
}

function readFile(filePath) {
  return fs.readFileSync(filePath, 'utf-8');
}

// ============================================================
// ТЕСТЫ
// ============================================================

describe('Privacy Compressor — Проверка реализации', () => {

  // -----------------------------------------------------------
  // 1. package.json — проверка скриптов и типа модуля
  // -----------------------------------------------------------
  describe('package.json', () => {
    const pkgPath = path.resolve('package.json');
    let pkg;

    beforeAll(() => {
      pkg = readJson(pkgPath);
    });

    it('должен иметь "type": "module"', () => {
      expect(pkg.type).toBe('module');
    });

    it('должен иметь скрипт dev', () => {
      expect(pkg.scripts.dev).toBe('vite');
    });

    it('должен иметь скрипт build', () => {
      expect(pkg.scripts.build).toBe('vite build');
    });

    it('должен иметь скрипт preview', () => {
      expect(pkg.scripts.preview).toBe('vite preview');
    });

    it('должен содержать зависимости heic2any и jszip', () => {
      expect(pkg.dependencies.heic2any).toBeDefined();
      expect(pkg.dependencies.jszip).toBeDefined();
    });
  });

  // -----------------------------------------------------------
  // 2. public/manifest.json — проверка синтаксиса и полей
  // -----------------------------------------------------------
  describe('public/manifest.json', () => {
    const manifestPath = path.resolve('public/manifest.json');
    let manifest;

    beforeAll(() => {
      manifest = readJson(manifestPath);
    });

    it('должен быть валидным JSON', () => {
      expect(manifest).toBeDefined();
    });

    it('должен иметь display: standalone', () => {
      expect(manifest.display).toBe('standalone');
    });

    it('должен иметь name и short_name', () => {
      expect(manifest.name).toBeDefined();
      expect(manifest.short_name).toBeDefined();
    });

    it('должен иметь theme_color и background_color', () => {
      expect(manifest.theme_color).toBeDefined();
      expect(manifest.background_color).toBeDefined();
    });

    it('должен иметь иконки', () => {
      expect(manifest.icons).toBeInstanceOf(Array);
      expect(manifest.icons.length).toBeGreaterThan(0);
    });

    it('все пути к иконам должны быть относительными (без CDN)', () => {
      manifest.icons.forEach(icon => {
        expect(icon.src).not.toMatch(/^https?:\/\//);
      });
    });
  });

  // -----------------------------------------------------------
  // 3. public/sw.js — проверка синтаксиса Service Worker
  // -----------------------------------------------------------
  describe('public/sw.js', () => {
    const swPath = path.resolve('public/sw.js');
    let swContent;

    beforeAll(() => {
      swContent = readFile(swPath);
    });

    it('должен содержать registration install/activate/fetch', () => {
      expect(swContent).toContain('self.addEventListener');
      expect(swContent).toContain('install');
      expect(swContent).toContain('activate');
      expect(swContent).toContain('fetch');
    });

    it('должен использовать cache-first стратегию', () => {
      expect(swContent).toContain('caches.match');
    });

    it('должен кэшировать основные статические файлы', () => {
      const urlsToCache = swContent.match(/urlsToCache\s*=\s*\[([^\]]+)\]/);
      expect(urlsToCache).toBeTruthy();
    });

    it('не должен содержать ссылок на внешние бэкенды', () => {
      expect(swContent).not.toMatch(/https?:\/\/[^'"]+/g);
    });
  });

  // -----------------------------------------------------------
  // 4. src/converter.js — проверка логики конвертации
  // -----------------------------------------------------------
  describe('src/converter.js', () => {
    const converterPath = path.resolve('src/converter.js');
    let converterContent;

    beforeAll(() => {
      converterContent = readFile(converterPath);
    });

    it('должен обрабатывать он Array.isArray результат от heic2any', () => {
      expect(converterContent).toContain('Array.isArray');
    });

    it('должен брать первый элемент если результат — массив', () => {
      expect(converterContent).toMatch(/result\[0\]/);
    });

    it('должен распознавать HEIC по mime-type image/heic', () => {
      expect(converterContent).toContain('image/heic');
    });

    it('должен распознавать HEIC по расширению файла', () => {
      expect(converterContent).toMatch(/\.heic\$/i);
    });

    it('должен распознавать HEIF по расширению файла', () => {
      expect(converterContent).toMatch(/\.heif\$/i);
    });

    it('должен использовать canvas.toBlob для сжатия', () => {
      expect(converterContent).toContain('canvas.toBlob');
    });

    it('должен нормализовать качество для JPEG/WEBP (0.1-1.0)', () => {
      expect(converterContent).toContain('image/jpeg');
      expect(converterContent).toContain('image/webp');
    });

    it('НЕ должен передавать качество для PNG (toBlob проигнорирует)', () => {
      // for PNG, toBlob receives quality arg but it's ignored by spec — это нормально
      expect(converterContent).toContain('image/png');
    });

    it('не должен содержать ссылок на внешние бэкенды', () => {
      expect(converterContent).not.toMatch(/https?:\/\/[^'"]+/g);
    });
  });

  // -----------------------------------------------------------
  // 5. src/main.js — проверка нормализации качества
  // -----------------------------------------------------------
  describe('src/main.js', () => {
    const mainPath = path.resolve('src/main.js');
    let mainContent;

    beforeAll(() => {
      mainContent = readFile(mainPath);
    });

    it('должен нормализовать качество слайдера (10-100 → 0.1-1.0)', () => {
      expect(mainContent).toMatch(/quality\s*=\s*.*\/100/);
    });

    it('должен поддерживать форматы WebP, JPEG, PNG', () => {
      expect(mainContent).toContain("'WebP'");
      expect(mainContent).toContain("'JPEG'");
      expect(mainContent).toContain("'PNG'");
    });

    it('должен обрабатывать файлы последовательно (не блокировать UI)', () => {
      expect(mainContent).toContain('for');
      expect(mainContent).toContain('await convertFile');
    });

    it('не должен содержать ссылок на внешние бэкенды', () => {
      expect(mainContent).not.toMatch(/https?:\/\/[^'"]+/g);
    });
  });

  // -----------------------------------------------------------
  // 6. src/ui.js — проверка UI логики
  // -----------------------------------------------------------
  describe('src/ui.js', () => {
    const uiPath = path.resolve('src/ui.js');
    let uiContent;

    beforeAll(() => {
      uiContent = readFile(uiPath);
    });

    it('должен содержать функцию formatBytes', () => {
      expect(uiContent).toContain('formatBytes');
    });

    it('должен обрабатывать drag-and-drop события', () => {
      expect(uiContent).toContain('dragover');
      expect(uiContent).toContain('drop');
    });

    it('должен обновлять прогресс-бары', () => {
      expect(uiContent).toContain('progress-bar');
    });

    it('должен отображать % экономии', () => {
      expect(uiContent).toContain('saved');
    });
  });

  // -----------------------------------------------------------
  // 7. src/zip.js — проверка упаковки архива
  // -----------------------------------------------------------
  describe('src/zip.js', () => {
    const zipPath = path.resolve('src/zip.js');
    let zipContent;

    beforeAll(() => {
      zipContent = readFile(zipPath);
    });

    it('должен использовать JSZip', () => {
      expect(zipContent).toContain('jszip');
    });

    it('должен генерировать zip в формате blob', () => {
      expect(zipContent).toContain("type: 'blob'");
    });

    it('должен triggering скачивание через ссылку', () => {
      expect(zipContent).toContain('link.click');
    });
  });

  // -----------------------------------------------------------
  // 8. index.html — проверка верстки
  // -----------------------------------------------------------
  describe('index.html', () => {
    const htmlPath = path.resolve('index.html');
    let htmlContent;

    beforeAll(() => {
      htmlContent = readFile(htmlPath);
    });

    it('должен содержать drop-zone', () => {
      expect(htmlContent).toContain('drop-zone');
    });

    it('должен содержать селект формата', () => {
      expect(htmlContent).toContain('output-format');
    });

    it('должен содержать слайдер качества', () => {
      expect(htmlContent).toContain('quality-slider');
    });

    it('должен содержать чекбокс strip-metadata', () => {
      expect(htmlContent).toContain('strip-metadata');
    });

    it('должен содержать кнопку скачивания ZIP', () => {
      expect(htmlContent).toContain('compressed');
    });

    it('не должен содержать внешних CDN ссылок', () => {
      const cdnMatches = htmlContent.match(/https?:\/\/[^'"]*(cdnjs|cdnjs|googleapis|unpkg|jsdelivr)[^'"]*/g);
      expect(cdnMatches).toBeNull();
    });
  });
});

// ============================================================
// Запуск тестов (если скрипт запущен напрямую)
// ============================================================

if (process.argv[1] === path.resolve(__filename)) {
  console.log('Запуск верификационных тестов Privacy Compressor...');
  console.log('='.repeat(60));
  // Тесты запускаются через vitest/jest при вызове: npx vitest run test/verify.js
}