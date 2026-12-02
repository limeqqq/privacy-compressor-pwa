import { convertFile } from './converter.js';
import { downloadZip } from './zip.js';
import { addFileToQueue, updateFileInUI, clearFileListUI, setStatus, hideStatus, markFileError, setupDragAndDrop, setupFileInput, updateQualitySliderBackground } from './ui.js';

// App state
let appSettings = {
  format: 'WebP',       // WebP, JPEG, PNG, AVIF
  quality: 0.8,         // 0.1 - 1.0
  maxWidth: 0,          // 0 = original
  maxHeight: 0,
  stripMetadata: true,  // canvas re-encoding strips EXIF automatically
  grayscale: false,     // оттенки серого
  suffix: '_min',       // суффикс имени файла
};

let fileQueue = []; // Array of { file, fileInfo }

// --- Settings UI event listeners (initialized after DOM loads) ---
let formatSelect, qualitySlider, qualityValue, stripCheckbox;
let startBtn, clearBtn;

// Update settings from UI with null checks
function updateSettingsFromUI() {
  if (!formatSelect || !qualitySlider || !qualityValue || !stripCheckbox) return;

  appSettings.format = formatSelect.value;
  // Slider value 10-100, canvas toBlob expects 0-1
  const quality = parseFloat(qualitySlider.value) /100;
  appSettings.quality = quality;
  if (qualityValue) {
    const lossless = ['PNG', 'BMP', 'ICO', 'TIFF'].includes(formatSelect.value);
    qualityValue.textContent = lossless
      ? 'Без потерь'
      : Math.round(appSettings.quality * 100) + '%';
  }

  // Determine max dimensions from the scale chips (name="scale")
  const scaleInput = document.querySelector('input[name="scale"]:checked');
  const scaleVal = scaleInput ? scaleInput.value : 'original';
  if (scaleVal === '1920') {
    appSettings.maxWidth = 1920;
    appSettings.maxHeight = 0;
  } else if (scaleVal === '1280') {
    appSettings.maxWidth = 1280;
    appSettings.maxHeight = 0;
  } else if (scaleVal === '720') {
    appSettings.maxWidth = 720;
    appSettings.maxHeight = 0;
  } else {
    appSettings.maxWidth = 0;
    appSettings.maxHeight = 0;
  }

  appSettings.stripMetadata = stripCheckbox.checked;

  const grayscaleCb = document.getElementById('grayscale');
  if (grayscaleCb) appSettings.grayscale = grayscaleCb.checked;

  const suffixInput = document.getElementById('filename-suffix');
  if (suffixInput) appSettings.suffix = suffixInput.value;
}

// Initialize everything after DOM is ready
function initApp() {
  // Cache DOM elements with null safety
  formatSelect = document.getElementById('output-format');
  qualitySlider = document.getElementById('quality');
  qualityValue = document.getElementById('quality-value');
  stripCheckbox = document.getElementById('strip-metadata');

  startBtn = document.getElementById('start-processing');
  clearBtn = document.getElementById('clear-list');

  // --- Scale chips: переключение класса active + чтение настроек ---
  const scaleBtns = document.querySelectorAll('.scale-btn');
  scaleBtns.forEach((btn) => {
    const radio = btn.querySelector('input[type="radio"]');
    if (!radio) return;
    radio.addEventListener('change', () => {
      scaleBtns.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      updateSettingsFromUI();
    });
  });

  // Initialize settings
  updateSettingsFromUI();

  // --- Качество: обновление метки, заполнения и состояния ---

  // Запоминаем значение ползунка для форматов с качеством (WebP/JPEG)
  let lastNonPngQuality = 80;

  // Форматы без настройки качества (без потерь / фиксированный профиль)
  const LOSSLESS_FORMATS = ['PNG', 'BMP', 'ICO', 'TIFF'];

  function updateQualitySliderState() {
    if (!formatSelect || !qualitySlider || !qualityValue) return;

    if (LOSSLESS_FORMATS.includes(formatSelect.value)) {
      // Без потерь: ползунок в 100% и заблокирован
      if (!qualitySlider.disabled) {
        lastNonPngQuality = qualitySlider.value; // запоминаем перед сбросом
      }
      qualitySlider.value = 100;
      appSettings.quality = 1;
      qualitySlider.disabled = true;
      qualitySlider.style.opacity = '0.5';
      qualityValue.textContent = 'Без потерь';
    } else {
      // WebP/JPEG — восстанавливаем прежнее значение и разблокируем
      qualitySlider.disabled = false;
      qualitySlider.style.opacity = '1';
      qualitySlider.value = lastNonPngQuality;
      appSettings.quality = Number(lastNonPngQuality) / 100;
      qualityValue.textContent = Math.round(appSettings.quality * 100) + '%';
    }
    updateQualitySliderBackground();
  }

  // Инициализируем состояние слайдера при загрузке
  updateQualitySliderState();

  // Реагируем на движение ползунка в реальном времени
  if (qualitySlider) {
    qualitySlider.addEventListener('input', (e) => {
      const val = parseInt(e.target.value);
      appSettings.quality = val / 100;
      // Обновляем градиентную заливку с учётом радиуса бегунка
      updateQualitySliderBackground();
      // На PNG показываем подсказку N/A, на остальных — числовое значение
      if (qualityValue) {
        qualityValue.textContent = (formatSelect && formatSelect.value === 'PNG')
          ? 'N/A (PNG)'
          : val + '%';
      }
    });
    // Пересчитываем заливку при изменении ширины окна
    window.addEventListener('resize', updateQualitySliderBackground);
  }

  // Переключаем состояние слайдера и читаем настройки при изменении формата
  if (formatSelect) {
    formatSelect.addEventListener('change', () => {
      updateSettingsFromUI();
      updateQualitySliderState();
    });
  }

  // --- File input / Drag-and-Drop ---

  // Browse button
  const addBtn = document.getElementById('add-btn');
  const fileInput = document.getElementById('file-input');
  if (addBtn && fileInput) {
    addBtn.addEventListener('click', () => {
      fileInput.click();
    });
  }

  // Настройка DnD и файл-инпута через ui.js
  setupDragAndDrop(processFiles);
  setupFileInput(processFiles);

  // Process files function
  async function processFiles(files) {
    for (const file of files) {
      // Only accept image files
      if (!file.type || !file.type.startsWith('image/')) {
        // Also accept .heic/.heif by name
        const ext = file.name.split('.').pop().toLowerCase();
        if (ext !== 'heic' && ext !== 'heif' && ext !== 'jpg' && ext !== 'jpeg' && ext !== 'png' && ext !== 'webp' && ext !== 'avif' && ext !== 'bmp' && ext !== 'gif' && ext !== 'svg' && ext !== 'tif' && ext !== 'tiff') {
          continue;
        }
      }
      const fileInfo = await addFileToQueue(file);
      if (fileInfo) {
        fileQueue.push({ file, fileInfo });
      }
    }
    if (fileQueue.length > 0) {
      setStatus(`${fileQueue.length} file(s) added to queue`, 'info');
    }
  }

  // Поддерживаемые форматы (явная ссылка для валидации)
  const supportedFormats = ['WebP', 'JPEG', 'PNG'];

  // --- Processing ---

  // Хранение результатов для кнопки ZIP
  let lastProcessedBlobs = [];
  let lastOutputNames = [];

  if (startBtn) {
    startBtn.addEventListener('click', async () => {
      if (fileQueue.length === 0) return;

      // Re-read all settings from the UI so format/quality/resize are current
      updateSettingsFromUI();

      // Disable buttons during processing
      startBtn.disabled = true;
      startBtn.textContent = 'Processing...';
      if (clearBtn) clearBtn.disabled = true;

      // Process files sequentially (one at a time to keep UI responsive)
      const processedBlobs = [];
      const outputNames = [];

      for (const { file, fileInfo } of fileQueue) {
        try {
          // Update status
          updateFileInUI(fileInfo, { status: 'processing' });

          // Convert the file
          const blob = await convertFile(file, {
            format: appSettings.format,
            quality: appSettings.quality,
            maxWidth: appSettings.maxWidth,
            maxHeight: appSettings.maxHeight,
            stripMetadata: appSettings.stripMetadata,
            grayscale: appSettings.grayscale,
          });

          // Update with processed size
          const newSize = blob.size;
          updateFileInUI(fileInfo, {
            status: 'done',
            processedSize: newSize,
            percent: Math.round((1 - newSize / fileInfo.originalSize) * 100),
            noResize: !!blob.__noResize,
            processedBlob: blob,
          });

          processedBlobs.push(blob);
          const ext = appSettings.format === 'JPEG' ? 'jpg'
            : appSettings.format === 'WebP' ? 'webp'
            : appSettings.format === 'AVIF' ? 'avif'
            : appSettings.format === 'ICO' ? 'ico'
            : appSettings.format === 'BMP' ? 'bmp'
            : appSettings.format === 'TIFF' ? 'tiff'
            : appSettings.format === 'PDF' ? 'pdf'
            : 'png';
          const suffix = appSettings.suffix || '';
          outputNames.push(file.name.replace(/\.[^.]+$/, '') + suffix + '.' + ext);
        } catch (err) {
          markFileError(fileInfo, err);
          setStatus(`Ошибка конвертации: ${file.name}`, 'error');
        }
      }

      // Сохраняем для кнопки скачивания ZIP
      lastProcessedBlobs = processedBlobs;
      lastOutputNames = outputNames;

      // Авто-скачивание ZIP после обработки
      if (processedBlobs.length > 0) {
        downloadZip(processedBlobs, outputNames, 'compressed.zip');
      }

      // Re-enable buttons
      startBtn.disabled = false;
      startBtn.textContent = 'Начать обработку';
      if (clearBtn) clearBtn.disabled = false;
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      fileQueue = [];
      lastProcessedBlobs = [];
      lastOutputNames = [];
      clearFileListUI();
      setStatus('', 'info');
      hideStatus();
    });
  }

  // --- Service Worker registration (try/catch, non-blocking) ---
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', async () => {
      try {
        const registration = await navigator.serviceWorker.register('./sw.js', { scope: './' });
        console.log('SW registered:', registration);
      } catch (err) {
        console.error('SW registration failed:', err);
      }
    });
  }
}

// Wait for DOM to be fully parsed before initializing
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}