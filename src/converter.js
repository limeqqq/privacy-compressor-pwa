import { heicTo } from 'heic-to';
import { encodeBMP, encodeTIFF, encodeICO, encodePDF } from './encoders.js';

/**
 * Processes a single file:
 * - HEIC/HEIF: converts via heic-to (modern libheif)
 * - TIFF/TIF: decodes via UTIF2 to RGBA canvas
 * - BMP/GIF/SVG/others: native via Image
 * - Resizes/compresses via HTML5 Canvas (downscale-only)
 * - Strips EXIF/GPS naturally via canvas re-encoding
 * Returns a Blob in the target format.
 */
export async function convertFile(
  file,
  { format = 'WebP', quality = 0.8, maxWidth = 0, maxHeight = 0, stripMetadata = true, grayscale = false }
) {
  let img;
  let url;
  let sourceCanvas = null; // для TIFF (уже готовый canvas-источник)

  try {
    const name = file.name.toLowerCase();
    const isTiff = name.endsWith('.tif') || name.endsWith('.tiff') || (file.type && file.type === 'image/tiff');
    const isHeic = (file.type && file.type.startsWith('image/heic')) || name.endsWith('.heic') || name.endsWith('.heif');

    if (isTiff) {
      // TIFF: декодируем через UTIF2 в RGBA и кладём на canvas
      const buffer = await file.arrayBuffer();
      const ifds = UTIF.decode(buffer);
      if (!ifds || ifds.length === 0) throw new Error('UTIF: no IFDs');
      UTIF.decodeImage(buffer, ifds[0]);
      const rgba = UTIF.toRGBA8(ifds[0]);
      const w = ifds[0].width;
      const h = ifds[0].height;
      sourceCanvas = document.createElement('canvas');
      sourceCanvas.width = w;
      sourceCanvas.height = h;
      const sctx = sourceCanvas.getContext('2d');
      const imageData = new ImageData(new Uint8ClampedArray(rgba), w, h);
      sctx.putImageData(imageData, 0, 0);
      img = sourceCanvas;
    } else if (isHeic) {
      // HEIC/HEIF: modern libheif via heic-to
      const resultBlob = await heicTo({
        blob: file,
        type: 'image/jpeg',
        quality: 1.0,
      });
      url = URL.createObjectURL(resultBlob);
      img = new Image();
      img.src = url;
    } else {
      // BMP/GIF/SVG/PNG/JPEG/WEBP/AVIF — нативно через Image
      url = URL.createObjectURL(file);
      img = new Image();
      img.src = url;
    }

    // Wait for image to load (для canvas-источника load не нужен)
    if (!sourceCanvas) {
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });
    }

    // Step 2: Determine output dimensions (downscale-only, no upscale)
    let width = img.naturalWidth || img.width;
    let height = img.naturalHeight || img.height;
    // SVG без явных width/height может дать 0 — берём viewBox или дефолт
    if (!width || !height) {
      width = img.width || 300;
      height = img.height || 150;
    }
    let resized = false;

    if (maxWidth > 0 || maxHeight > 0) {
      const aspect = width / height;
      // Only shrink if the original long side is LARGER than the target.
      // Never upscale (original <= target keeps original 1:1).
      if (maxWidth > 0 && maxHeight > 0) {
        if (width > maxWidth || height > maxHeight) {
          if (width / maxWidth > height / maxHeight) {
            width = maxWidth;
            height = maxWidth / aspect;
          } else {
            height = maxHeight;
            width = maxHeight * aspect;
          }
          resized = true;
        }
      } else if (maxWidth > 0) {
        if (width > maxWidth) {
          height = (maxWidth / width) * height;
          width = maxWidth;
          resized = true;
        }
      } else if (maxHeight > 0) {
        if (height > maxHeight) {
          width = (maxHeight / height) * width;
          height = maxHeight;
          resized = true;
        }
      }
    }
    // Если пресет выбран, но апскейл не применялся — помечаем "без ресайза"
    const noResize = (maxWidth > 0 || maxHeight > 0) && !resized;

    // Step 3: Draw to canvas and export as target format
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // Фон: для JPEG/PDF/BMP заливаем белым (иначе прозрачность даёт чёрный артефакт).
    // Для PNG/WebP/AVIF/ICO/TIFF оставляем прозрачность.
    if (format === 'JPEG' || format === 'PDF' || format === 'BMP') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
    } else {
      ctx.clearRect(0, 0, width, height);
    }

    // Grayscale-фильтр (существенно уменьшает размер)
    if (grayscale) {
      ctx.filter = 'grayscale(100%)';
    }

    // Draw image scaled
    ctx.drawImage(img, 0, 0, width, height);
    // Сбрасываем фильтр, чтобы не влиять на后续
    ctx.filter = 'none';

    // Map target format to a canvas MIME type.
    // AVIF is not universally supported by canvas.toBlob — we attempt it and
    // fall back to WebP (then original) if the browser can't encode it.
    const mimeFor = (fmt) =>
      fmt === 'JPEG' ? 'image/jpeg'
      : fmt === 'WebP' ? 'image/webp'
      : fmt === 'AVIF' ? 'image/avif'
      : 'image/png';

    const canvasToBlob = (mime) =>
      new Promise((resolve) => canvas.toBlob(resolve, mime, quality));

    // Диспетчер форматов: нативные (toBlob) vs собственные энкодеры
    let blob;
    if (format === 'BMP') {
      blob = encodeBMP(canvas);
    } else if (format === 'TIFF') {
      blob = encodeTIFF(canvas);
    } else if (format === 'ICO') {
      blob = await encodeICO(canvas);
    } else if (format === 'PDF') {
      blob = await encodePDF(canvas);
    } else {
      blob = await canvasToBlob(mimeFor(format));
      // AVIF fallback: если браузер не умеет AVIF — откат на WebP
      if (!blob && format === 'AVIF') {
        blob = await canvasToBlob('image/webp');
      }
    }

    URL.revokeObjectURL(url);

    if (!blob) {
      // Last-resort fallback: return original file
      return file;
    }
    // Помечаем флаг "без ресайза" для UI
    try { blob.__noResize = noResize; } catch (e) {}
    return blob;
  } catch (error) {
    console.error('Conversion error for', file.name, error);
    if (url) URL.revokeObjectURL(url);
    // Propagate the error so the UI marks the file as failed
    // and it is NOT added to the output ZIP as a mislabeled file.
    throw error;
  }
}