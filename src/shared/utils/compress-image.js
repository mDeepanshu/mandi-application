// Shrinks a picked/captured photo to a small square JPEG for a party avatar.
// Free-plan storage only works if each photo is tiny (~15–30 KB), and the backend
// rejects anything over 200 KB, so nothing is uploaded without going through here.

const MAX_BYTES = 150 * 1024; // stay well under the backend's 200 KB limit

const loadImage = (file) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    // Browsers apply the photo's EXIF rotation when drawing an <img>, so phone photos come out upright
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("This photo could not be read"));
    };
    img.src = url;
  });

const base64Bytes = (base64) => Math.floor((base64.length * 3) / 4);

/**
 * @param {File} file image from <input type="file">
 * @returns {Promise<{ base64: string, previewUrl: string, bytes: number }>}
 *   base64 without the "data:" prefix (what PUT /party/photo expects); previewUrl is a data URL for <img>/<Avatar>
 */
export async function compressImage(file, { size = 256, quality = 0.7 } = {}) {
  if (!file || !file.type.startsWith("image/")) throw new Error("Please pick an image file");

  const img = await loadImage(file);

  // Centre-crop to a square so the round avatar isn't squashed
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  const sx = (img.naturalWidth - side) / 2;
  const sy = (img.naturalHeight - side) / 2;

  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff"; // transparent PNGs would otherwise turn black in JPEG
  ctx.fillRect(0, 0, size, size);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);

  // Normally one pass is ~15–30 KB; step quality down for unusually detailed photos
  let q = quality;
  let dataUrl = canvas.toDataURL("image/jpeg", q);
  while (base64Bytes(dataUrl.split(",")[1]) > MAX_BYTES && q > 0.3) {
    q -= 0.1;
    dataUrl = canvas.toDataURL("image/jpeg", q);
  }

  const base64 = dataUrl.split(",")[1];
  return { base64, previewUrl: dataUrl, bytes: base64Bytes(base64) };
}

// "L GIGI BAI" -> "LG"; used as the avatar fallback when a party has no photo
export const initialsOf = (name) =>
  String(name ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");
