# 🖼️ Privacy Compressor & Asset Stripper (PWA)

**English** | [Русский](README.ru.md)

> 🚀 **Live Demo:** [https://limeqqq.github.io/privacy-compressor-pwa/](https://limeqqq.github.io/privacy-compressor-pwa/)

![Local Only](https://img.shields.io/badge/Local%20Only-100%25-00d4aa)
![PWA](https://img.shields.io/badge/PWA-Installable-00b4d8)
![Zero Tracking](https://img.shields.io/badge/Zero%20Tracking-None-00d4aa)
![Offline Ready](https://img.shields.io/badge/Offline%20Ready-Cache--First-00b4d8)

> A fast **client-side** PWA tool for local image compression and EXIF/GPS metadata stripping. **Your files never leave your device** — no uploads to external servers, no analytics.

---

## ✨ Overview

Privacy Compressor is a 100% offline Progressive Web App that batch-compresses images, converts formats, and **guaranteed-removes all hidden metadata** (EXIF, GPS, camera serial numbers, etc.). All processing happens entirely in the browser via the HTML5 Canvas — pixel re-rendering physically wipes every tag.

---

## 📥 Supported Formats

| Direction | Formats |
|-----------|---------|
| **Input** | JPEG, PNG, WebP, AVIF, HEIC/HEIF, BMP, GIF, SVG, TIFF |
| **Output** | WebP, AVIF, JPEG, PNG, ICO, BMP, TIFF, PDF |

---

## 🔑 Key Features

- **100% Client-side & Offline** — Service Worker with Cache-First strategy, the app works without an internet connection.
- **Strict downscaling (no upscale)** — images are never enlarged beyond the original resolution.
- **Custom resolution & scale selection** — presets (Original / 1920 / 1280 / 720) with aspect ratio preserved.
- **EXIF/GPS stripping** — canvas re-encoding physically removes all metadata tags.
- **Multi-format support** — broad input and output format coverage (see table above).
- **Batch processing** — queue multiple files, processed sequentially to keep the UI responsive.
- **Convenient export** — ZIP packaging, copy image to clipboard, custom filename suffix.
- **File picker only via the "Browse" button** + neon Drag & Drop with glow animation.
- **Grayscale filter** and white background for JPEG — significant size reduction without artifacts.
- **Installable PWA** on desktop and mobile.

---

## 🛠️ Tech Stack

- **Vanilla JavaScript** (ES Modules)
- **HTML5 Canvas API** — resize, compress, strip EXIF
- **Vite** — dev server and production build
- **heic-to** (modern libheif 1.23) — HEIC/HEIF decoding
- **utif2** — TIFF decoding
- **jszip** — ZIP packaging
- **Node.js** — automated tests
- **PWA** — `manifest.json` + Service Worker

---

## 🚀 Quick Start

```bash
# Install dependencies
npm install

# Development mode (http://localhost:5173)
npm run dev

# Production build (dist/)
npm run build

# Preview the production build
npm run preview

# Tests
npm test
```

---

## 🔐 Privacy Guarantees

- **0 backend** — all operations run locally in the browser.
- **No files ever leave your device.**
- Canvas re-rendering physically removes all EXIF/GPS tags.
- No analytics, tracking, or external requests.

---

## 📄 License

ISC