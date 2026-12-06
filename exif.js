'use strict';

// Read only photographic EXIF fields needed for the watermark; malformed metadata is ignored.
function readPhotoExif(buffer) {
  const view = new DataView(buffer);
  const length = view.byteLength;
  const ascii = (offset, count) => {
    let result = '';
    for (let i = 0; i < count && offset + i < length; i++) {
      const byte = view.getUint8(offset + i);
      if (!byte) break;
      result += String.fromCharCode(byte);
    }
    return result.trim();
  };
  try {
    let tiff = -1;
    if (length >= 4 && view.getUint16(0) === 0xffd8) {
      let p = 2;
      while (p + 4 <= length && view.getUint8(p) === 0xff) {
        const marker = view.getUint8(p + 1);
        if (marker === 0xda || marker === 0xd9) break;
        const size = view.getUint16(p + 2);
        if (size < 2 || p + 2 + size > length) break;
        if (marker === 0xe1 && ascii(p + 4, 4) === 'Exif') { tiff = p + 10; break; }
        p += 2 + size;
      }
    } else if (length >= 8 && view.getUint32(0) === 0x89504e47) {
      let p = 8;
      while (p + 12 <= length) {
        const size = view.getUint32(p);
        if (size > length - p - 12) break;
        if (ascii(p + 4, 4) === 'eXIf') { tiff = p + 8; break; }
        p += size + 12;
      }
    } else if (length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') {
      let p = 12;
      while (p + 8 <= length) {
        const size = view.getUint32(p + 4, true);
        if (size > length - p - 8) break;
        if (ascii(p, 4) === 'EXIF') { tiff = ascii(p + 8, 4) === 'Exif' ? p + 14 : p + 8; break; }
        p += 8 + size + (size % 2);
      }
    }
    if (tiff < 0 || tiff + 8 > length) return {};
    const little = ascii(tiff, 2) === 'II';
    if (!little && ascii(tiff, 2) !== 'MM') return {};
    const u16 = p => view.getUint16(p, little);
    const u32 = p => view.getUint32(p, little);
    if (u16(tiff + 2) !== 42) return {};
    const fields = {};
    function readDirectory(offset) {
      const start = tiff + offset;
      if (start < tiff || start + 2 > length) return;
      const count = Math.min(u16(start), 256);
      for (let i = 0; i < count; i++) {
        const p = start + 2 + i * 12;
        if (p + 12 > length) break;
        const tag = u16(p), type = u16(p + 2), n = u32(p + 4);
        const unit = ({ 1: 1, 2: 1, 3: 2, 4: 4, 5: 8 })[type];
        if (!unit || !n || n > 10000) continue;
        const value = unit * n <= 4 ? p + 8 : tiff + u32(p + 8);
        if (value < tiff || value + unit * n > length) continue;
        if (type === 2) fields[tag] = ascii(value, n);
        else if (type === 3) fields[tag] = u16(value);
        else if (type === 4) fields[tag] = u32(value);
        else if (type === 5) { const divisor = u32(value + 4); if (divisor) fields[tag] = u32(value) / divisor; }
      }
    }
    readDirectory(u32(tiff + 4));
    if (fields[0x8769]) readDirectory(fields[0x8769]);
    const make = fields[0x010f] || '';
    const model = fields[0x0110] || '';
    const displayMake = /^NIKON(?:\s+CORPORATION)?$/i.test(make) ? 'NIKON' : make;
    const camera = model && displayMake && !model.toLowerCase().includes(displayMake.toLowerCase()) ? `${displayMake} ${model}` : model || displayMake;
    const parts = [];
    if (fields[0x920a]) parts.push(`${Number(fields[0x920a].toFixed(1))}mm`);
    if (fields[0x829d]) parts.push(`f/${Number(fields[0x829d].toFixed(1))}`);
    const exposure = fields[0x829a];
    if (exposure) parts.push(exposure < 1 ? `1/${Math.round(1 / exposure)}s` : `${Number(exposure.toFixed(2))}s`);
    if (fields[0x8827]) parts.push(`ISO ${fields[0x8827]}`);
    return { camera, settings: parts.join('  ·  ') };
  } catch { return {}; }
}
