/** Crops to the portrait ratio used on the site and re-encodes, so uploads stay small and lose their EXIF data. */
export async function resizePhoto(file: File, width = 640, height = 768): Promise<Blob> {
  const image = await createImageBitmap(file);
  const scale = Math.max(width / image.width, height / image.height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  // Centred horizontally, aligned to the top where the face usually is.
  canvas
    .getContext('2d')!
    .drawImage(image, (width - image.width * scale) / 2, 0, image.width * scale, image.height * scale);
  image.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Encoding failed'))), 'image/webp', 0.85),
  );
}
