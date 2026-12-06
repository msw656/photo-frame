const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const scope = {};
vm.createContext(scope);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../exif.js'), 'utf8'), scope);

function makeJpeg(make, model) {
  const values = [make, model].map(value => Buffer.from(`${value}\0`, 'ascii'));
  const tiff = Buffer.alloc(38 + values[0].length + values[1].length);
  tiff.write('II', 0); tiff.writeUInt16LE(42, 2); tiff.writeUInt32LE(8, 4); tiff.writeUInt16LE(2, 8);
  let offset = 38;
  values.forEach((value, index) => {
    const entry = 10 + index * 12;
    tiff.writeUInt16LE(index === 0 ? 0x010f : 0x0110, entry);
    tiff.writeUInt16LE(2, entry + 2); tiff.writeUInt32LE(value.length, entry + 4);
    if (value.length <= 4) value.copy(tiff, entry + 8);
    else { tiff.writeUInt32LE(offset, entry + 8); value.copy(tiff, offset); offset += value.length; }
  });
  const length = Buffer.alloc(2); length.writeUInt16BE(tiff.length + 8);
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe1]), length, Buffer.from('Exif\0\0', 'ascii'), tiff, Buffer.from([0xff, 0xd9])]);
  return jpeg.buffer.slice(jpeg.byteOffset, jpeg.byteOffset + jpeg.byteLength);
}

for (const [make, model, expected] of [
  ['NIKON CORPORATION', 'NIKON D750', 'NIKON D750'],
  ['NIKON CORPORATION', 'D750', 'NIKON D750'],
  ['NIKON', 'NIKON Z 6', 'NIKON Z 6'],
  ['Canon', 'Canon EOS R5', 'Canon EOS R5'],
  ['SONY', 'ILCE-7M4', 'SONY ILCE-7M4']
]) assert.equal(scope.readPhotoExif(makeJpeg(make, model)).camera, expected);
console.log('Camera EXIF manufacturer and model formatting passed');
