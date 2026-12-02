import JSZip from 'jszip';

/**
 * Packs an array of Blob objects into a zip file and triggers download.
 * @param {Blob[]} blobs - Array of blob objects
 * @param {string[]} names - Corresponding file names (including extensions)
 * @param {string} zipName - Name of the resulting zip file (default: 'compressed.zip')
 */
export async function downloadZip(blobs, names, zipName = 'compressed.zip') {
  const zip = new JSZip();

  // Add each blob to the zip
  blobs.forEach((blob, index) => {
    // Use the provided name; ensure it has a valid extension
    const name = names[index] || `file_${index}.jpg`;
    zip.file(name, blob);
  });

  // Generate the zip and trigger download
  const content = await zip.generateAsync({
    type: 'blob',
    streamFiles: true,
  });

  // Create a temporary link and click it
  const link = document.createElement('a');
  link.href = URL.createObjectURL(content);
  link.download = zipName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  URL.revokeObjectURL(content);
}