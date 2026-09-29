const fs = require('fs');
const path = require('path');
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
function invalid(message) { return Object.assign(new Error(message), { status: 400 }); }
function imageType(buffer) {
  if (buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'png';
  if (buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255) return 'jpeg';
  if (/^GIF8[79]a$/.test(buffer.subarray(0,6).toString())) return 'gif';
  if (buffer.subarray(0,4).toString() === 'RIFF' && buffer.subarray(8,12).toString() === 'WEBP') return 'webp';
  throw invalid('Use a PNG, JPEG, GIF or WebP image.');
}
function decodeImage(raw) {
  if (typeof raw !== 'string' || !raw.length) throw invalid('Image data is required.');
  const match = raw.match(/^data:image\/(png|jpe?g|webp|gif);base64,([A-Za-z0-9+/]*={0,2})$/);
  if (raw.startsWith('data:') && !match) throw invalid('Unsupported image data URL.');
  const encoded = match ? match[2] : raw;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length % 4 !== 0) throw invalid('Invalid base64 image.');
  const buffer = Buffer.from(encoded, 'base64');
  if (!buffer.length || buffer.length > MAX_IMAGE_BYTES) throw invalid('Images must be between 1 byte and 10 MB.');
  const type = imageType(buffer);
  if (match && match[1].replace('jpg','jpeg') !== type) throw invalid('Image content does not match its MIME type.');
  return { buffer, type, ext: type === 'jpeg' ? 'jpg' : type };
}
function localReference(url, root, storePublic) {
  const roots = { '/media/': path.join(root,'data','media'), '/tuiglo-assets/': storePublic };
  for (const [prefix, dir] of Object.entries(roots)) {
    if (!url.startsWith(prefix)) continue;
    let relative;
    try { relative = decodeURIComponent(url.slice(prefix.length)); } catch { throw invalid('Invalid reference URL.'); }
    const file = path.resolve(dir, relative);
    if (!file.startsWith(path.resolve(dir) + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) throw invalid('Reference image not found.');
    if (fs.statSync(file).size > MAX_IMAGE_BYTES) throw invalid('Reference image exceeds 10 MB.');
    const buffer = fs.readFileSync(file);
    return { buffer, type: imageType(buffer), filename: path.basename(file) };
  }
  throw invalid('Unsupported local reference path.');
}
module.exports = { decodeImage, imageType, localReference, invalid, MAX_IMAGE_BYTES };
