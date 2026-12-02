# Privacy Compressor & Asset Stripper (PWA) — Technical Specification

## Project Goal
A client-side only Progressive Web Application (PWA) for batch image compression, format conversion (including HEIC), and automatic EXIF/GPS metadata stripping. 100% offline, zero server processing.

## Tech Stack
- Vanilla JavaScript (ES Modules) + Vite (for dev/build bundling)
- HTML5 Canvas API (for resizing, rasterization, and automatic EXIF stripping)
- Styling: Modern clean CSS (Dark theme by default, modern cards, responsive)
- External libraries:
  - `heic2any` (for client-side HEIC -> JPEG/PNG conversion)
  - `jszip` (for downloading multiple files in a single .zip)
- PWA: `manifest.json` + `sw.js` (Service Worker cache-first for offline functionality)

## Key Features & User Flow
1. **Drag-and-Drop / File Picker:**
   - Accepts multiple files or folders.
   - Formats: JPEG, PNG, WEBP, AVIF, HEIC.
2. **Settings Panel:**
   - Target format selector: WebP (default), JPEG, PNG.
   - Quality slider: 10% to 100% (default: 80%).
   - Resize mode: Original, or Max Width/Height (e.g., 1920px, 1280px) keeping aspect ratio.
   - Strip Metadata toggle: Enabled by default (re-encoding via Canvas naturally strips all EXIF/GPS tags).
3. **Batch Processing & Feedback:**
   - Table/Card list of added files showing: File name, original size, processed size, saved % reduction, status (pending, processing, done).
   - Non-blocking execution (sequential or chunked processing to keep UI smooth).
4. **Export Options:**
   - Individual download button per processed image.
   - "Download All as ZIP" button using JSZip.
5. **PWA Standalone Setup:**
   - Service worker caches index.html, scripts, and vendor bundles.
   - App installable on mobile/desktop.

## Architecture & Code Guidelines
- Keep code strictly modular:
  - `src/converter.js`: Image conversion, HEIC detection, canvas resizing, EXIF wipe.
  - `src/ui.js`: Drag-and-drop events, rendering file queue, updating progress indicators.
  - `src/zip.js`: Packing output blobs into a zip file.
  - `src/main.js`: App bootstrap and event wiring.
- No backend endpoints allowed. Everything must resolve via browser Blob and Object URLs.