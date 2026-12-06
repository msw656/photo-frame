const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const elements = new Map();
const document = { getElementById(id) { if (!elements.has(id)) elements.set(id, { addEventListener() {} }); return elements.get(id); } };
const scope = { document, Blob, TextEncoder, Uint8Array, DataView };
vm.createContext(scope);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../exif.js'), 'utf8'), scope);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../diagnostics.js'), 'utf8'), scope);
(async () => {
  const jpeg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' });
  const result = scope.jpegWithExif(jpeg);
  assert.equal(scope.readPhotoExif(await result.arrayBuffer()).camera, 'NIKON D750');
  console.log('Diagnostic JPEG EXIF fixture passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
