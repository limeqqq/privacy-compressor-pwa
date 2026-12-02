/**
 * UI module: Drag-and-drop, file list rendering, progress updates.
 */

import { heicTo } from 'heic-to';

// DOM element references (set by main.js after DOM loads)
const dropZone = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const addBtn = document.getElementById('add-btn');
const settingsForm = document.getElementById('settings-form');
const formatSelect = document.getElementById('output-format');
const qualityInput = document.getElementById('quality-value');
const qualitySlider = document.getElementById('quality');
const resizeOriginal = document.getElementById('resize-original');
const resize1920 = document.getElementById('resize-1920');
const resize1280 = document.getElementById('resize-1280');
const stripCheckbox = document.getElementById('strip-metadata');
const startBtn = document.getElementById('start-processing');
const clearBtn = document.getElementById('clear-list');
const fileList = document.getElementById('file-list');
const statusDiv = document.getElementById('status');

// File queue: { file, status, originalSize, processedSize, percent, thumbnailUrl }
// status: 'pending' | 'processing' | 'done' | 'error'

/**
 * Formats bytes into human readable string (KB/MB).
 * @param {number} bytes
 * @returns {string}
 */
function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

/**
 * Status badge label in Russian.
 * @param {string} status
 * @returns {string}
 */
function statusLabel(status) {
  switch (status) {
    case 'pending':   return 'В очереди';
    case 'processing': return 'Обработка…';
    case 'done':      return 'Готово';
    case 'error':     return 'Ошибка конвертации';
    default:          return status;
  }
}

/**
 * Renders a single file row in the file list.
 * Clean HTML: thumbnail + name + status badge + sizes (only after processing).
 * @param {Object} fileInfo - File info object
 * @returns {HTMLLIElement}
 */
function renderFileRow(fileInfo) {
  const li = document.createElement('li');
  li.className = `file-item ${fileInfo.status}`;

  const processedSizeStr = fileInfo.processedSize > 0 && fileInfo.originalSize > 0
    ? formatBytes(fileInfo.processedSize)
    : '—';
  const percentStr = fileInfo.processedSize > 0 && fileInfo.originalSize > 0
    ? `${fileInfo.percent}% saved`
    : '';

  // Generate preview block — clean, no broken quotes
  const isHeic = fileInfo.name.toLowerCase().endsWith('.heic') || fileInfo.name.toLowerCase().endsWith('.heif');
  let previewHtml = '';

  if (isHeic) {
    previewHtml = `
      <div class="file-thumb file-thumb-heic">
        <span class="heic-badge">HEIC</span>
      </div>
    `;
  } else {
    const objectUrl = URL.createObjectURL(fileInfo.file);
    previewHtml = `
      <div class="file-thumb">
        <img src="${objectUrl}" alt="preview" class="thumb-img" />
      </div>
    `;
  }

  li.innerHTML = `
    <div class="file-preview">${previewHtml}</div>
    <div class="file-info">
      <span class="file-name">${fileInfo.name}</span>
      <span class="file-status-badge status-${fileInfo.status}">${statusLabel(fileInfo.status)}</span>
      <div class="file-sizes">
        <span class="original-size">${formatBytes(fileInfo.originalSize)}</span>
        ${fileInfo.processedSize > 0 ? `→ <span class="processed-size">${processedSizeStr}</span>` : ''}
        ${percentStr ? `<span class="save-percent">${percentStr}</span>` : ''}
      </div>
      ${fileInfo.noResize ? `<span class="noresize-badge">Без ресайза (оригинал меньше)</span>` : ''}
      <button class="copy-btn" title="Копировать изображение">Копировать</button>
    </div>
  `;

  return { li, isHeic };
}

/**
 * Generates a HEIC thumbnail in the background and swaps it into the card.
 * Called after the card is already in the DOM.
 * @param {HTMLLIElement} li
 * @param {File} file
 */
function generateHeicThumbnail(li, file) {
  const timeoutPromise = new Promise((_, reject) => {
    setTimeout(() => reject(new Error('HEIC preview timeout (8s)')), 8000);
  });

  // Ensure we pass a proper Blob to heic-to
  const blob = file instanceof Blob ? file : new Blob([file]);

  Promise.race([
    heicTo({ blob: blob, type: 'image/jpeg', quality: 0.3 }),
    timeoutPromise,
  ])
    .then((jpegBlob) => {
      const url = URL.createObjectURL(jpegBlob);
      const thumbEl = li.querySelector('.file-thumb');
      if (thumbEl) {
        thumbEl.classList.remove('file-thumb-heic');
        thumbEl.innerHTML = `<img src="${url}" alt="preview" class="thumb-img" />`;
      }
    })
    .catch((err) => {
      console.warn('Не удалось сгенерировать превью HEIC:', err);
      const badge = li.querySelector('.heic-badge');
      if (badge) {
        badge.classList.add('no-spin');
      }
    });
}

/**
 * Adds a file to the processing queue UI.
 * New files are added at the TOP (prepend).
 * @param {File} file
 * @returns {Object|null} fileInfo
 */
export function addFileToQueue(file) {
  // Check for duplicates by name + size
  const existing = Array.from(fileList.children).find(
    (el) => {
      const nameEl = el.querySelector('.file-name');
      return nameEl && nameEl.textContent === file.name;
    }
  );
  if (existing) return null;

  const fileInfo = {
    file,
    status: 'pending',
    originalSize: file.size,
    processedSize: 0,
    percent: 0,
    name: file.name,
  };

  const { li, isHeic } = renderFileRow(fileInfo);
  fileList.prepend(li);

  // HEIC: generate thumbnail in background after card is in DOM
  if (isHeic) {
    generateHeicThumbnail(li, file);
  }

  return fileInfo;
}

/**
 * Updates a file info row in the UI.
 * @param {Object} fileInfo
 * @param {Object} updates - Partial updates (status, processedSize, percent, error)
 */
export function updateFileInUI(fileInfo, updates = {}) {
  const matchingLi = Array.from(fileList.children).find(
    (el) => {
      const nameEl = el.querySelector('.file-name');
      return nameEl && nameEl.textContent === fileInfo.name;
    }
  );
  if (!matchingLi) return;

  const info = { ...fileInfo, ...updates };

  // Update status class
  matchingLi.className = `file-item ${info.status}`;

  // Update status badge text
  const badge = matchingLi.querySelector('.file-status-badge');
  if (badge) {
    badge.textContent = statusLabel(info.status);
    badge.className = `file-status-badge status-${info.status}`;
  }

  // Update progress bar width
  const progressBar = matchingLi.querySelector('.progress-bar');
  if (progressBar) {
    progressBar.style.width = `${info.percent}%`;
  }

  // Update saved percentage text
  const savePercent = matchingLi.querySelector('.save-percent');
  if (savePercent) {
    savePercent.textContent = info.processedSize > 0 && info.originalSize > 0
      ? `${info.percent}% saved`
      : '';
  }

  // Update sizes — show processed size only if we have a real value
  const processedSizeSpan = matchingLi.querySelector('.processed-size');
  if (processedSizeSpan) {
    processedSizeSpan.textContent = info.processedSize > 0 ? formatBytes(info.processedSize) : '—';
  }

  // Add/remove the "no resize" gray badge
  const fileInfoEl = matchingLi.querySelector('.file-info');
  const existingBadge = matchingLi.querySelector('.noresize-badge');
  if (info.noResize && fileInfoEl && !existingBadge) {
    const b = document.createElement('span');
    b.className = 'noresize-badge';
    b.textContent = 'Без ресайза (оригинал меньше)';
    fileInfoEl.appendChild(b);
  } else if (!info.noResize && existingBadge) {
    existingBadge.remove();
  }

  // Кнопка "Копировать" — копирует готовый Blob в буфер обмена
  const copyBtn = matchingLi.querySelector('.copy-btn');
  if (copyBtn && info.processedBlob) {
    copyBtn.onclick = async () => {
      try {
        const blob = info.processedBlob;
        const item = new ClipboardItem({ [blob.type || 'image/png']: blob });
        await navigator.clipboard.write([item]);
        copyBtn.textContent = 'Скопировано!';
        setTimeout(() => { copyBtn.textContent = 'Копировать'; }, 1500);
      } catch (err) {
        console.warn('Clipboard error:', err);
        copyBtn.textContent = 'Ошибка';
        setTimeout(() => { copyBtn.textContent = 'Копировать'; }, 1500);
      }
    };
  }
}

/**
 * Marks a file as errored with a clear message.
 * @param {Object} fileInfo
 * @param {Error} err
 */
export function markFileError(fileInfo, err) {
  console.error(`Conversion error for ${fileInfo.name}:`, err);
  updateFileInUI(fileInfo, {
    status: 'error',
    processedSize: 0,
    percent: 0,
  });
}

/**
 * Clears the entire file list UI.
 */
export function clearFileListUI() {
  // Revoke thumbnail object URLs to free memory
  Array.from(fileList.children).forEach((li) => {
    const thumbImg = li.querySelector('.thumb-img');
    if (thumbImg && thumbImg.src && thumbImg.src.startsWith('blob:')) {
      URL.revokeObjectURL(thumbImg.src);
    }
  });
  fileList.innerHTML = '';
}

/**
 * Sets the overall status message.
 * @param {string} message
 * @param {string} type - 'info' | 'success' | 'error'
 */
export function setStatus(message, type = 'info') {
  if (!statusDiv) return;
  statusDiv.textContent = message;
  statusDiv.className = `status ${type}`;
  statusDiv.style.display = 'block';
}

/**
 * Hides the status message.
 */
export function hideStatus() {
  if (!statusDiv) return;
  statusDiv.style.display = 'none';
}

// Настройка Drag-and-Drop событий
export function setupDragAndDrop(onDrop) {
  // Клик по пустому пространству дроп-зоны НЕ открывает выбор файлов.
  // Выбор файлов — только через кнопку «Обзор» (#add-btn / label[for=file-input]).

  // Drag enter
  dropZone.addEventListener('dragenter', (e) => {
    e.preventDefault();
    dropZone.classList.add('drag-over');
  });

  // Drag over
  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('drag-over');
  });

  // Drag leave
  dropZone.addEventListener('dragleave', (e) => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
  });

  // Drop
  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    const files = e.dataTransfer.files;
    onDrop(files);
  });
}

// Обработка выбора через input
export function setupFileInput(onChange) {
  fileInput.addEventListener('change', (e) => {
    onChange(e.target.files);
  });
}

/**
 * Обновляет градиентную заливку ползунка качества с учётом радиуса бегунка (16px),
 * чтобы цветная линия заканчивалась ровно у центра кружка и не выпирала за него.
 */
export function updateQualitySliderBackground() {
  if (!qualitySlider) return;
  const min = Number(qualitySlider.min) || 0;
  const max = Number(qualitySlider.max) || 100;
  const val = Number(qualitySlider.value);
  const ratio = (val - min) / (max - min); // 0..1
  const percent = ratio * 100;
  const offset = (0.5 - ratio) * 16; // сдвиг с учётом ширины thumb 16px
  qualitySlider.style.background = `linear-gradient(to right, #00d4aa 0%, #00d4aa calc(${percent}% + ${offset}px), rgba(255, 255, 255, 0.1) calc(${percent}% + ${offset}px), rgba(255, 255, 255, 0.1) 100%)`;
}

// Export the DOM elements so main.js can reference them
export { dropZone, fileInput, addBtn, settingsForm, formatSelect, qualityInput, qualitySlider, resizeOriginal, resize1920, resize1280, stripCheckbox, startBtn, clearBtn, fileList, statusDiv };