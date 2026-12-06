const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const elements = {};
class Element {
  constructor() { this.value = ''; this.hidden = false; this.disabled = false; this.events = {}; this.children = []; this.attributes = {}; this.classList = { toggle: (name, enabled) => { this[name] = enabled; } }; }
  addEventListener(type, fn) { this.events[type] = fn; }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  replaceChildren() { this.children = []; }
  append(...items) { this.children.push(...items); }
  appendChild(item) { this.children.push(item); }
  click() { if (this.download) downloads.push(this.download); else if (this.events.click) return this.events.click(); }
  remove() {}
  toBlob(callback, type, quality) { callback(new Blob([JSON.stringify({ camera: lastExif, style: lastStyle, type, quality })], { type })); }
}
for (const id of ['batchList','batchListView','batchGridView','batchCount','batchPrev','batchNext','batchCurrent','previewBatchNavigation','batchPreviewStatus','clearBatch','exportBatch','retryBatch','chooseBatch','replaceBatch','batchInput','batchStatus','cancelBatch','format','quality']) elements[id] = new Element();
elements.format.value = 'image/jpeg'; elements.quality.value = '94';
const documents = [];
const document = { getElementById: id => elements[id], querySelectorAll: () => [], createElement: () => new Element(), body: { appendChild() {} } };
let lastExif, lastStyle, originalPreview, metadataReads = 0;
const previewCameras = [];
const downloads = [], urls = new Map(); let nextUrl = 0;
const URL = { createObjectURL(object) { const key = `blob:${++nextUrl}`; urls.set(key, object); return key; }, revokeObjectURL() {} };
class Image { set src(url) { this.naturalWidth = 800; this.naturalHeight = 600; setTimeout(() => this.onload(), 1); } }
const state = { template: 'blur' };
const scope = { document, window: { confirm: () => false }, $: id => elements[id], state, Image, URL, Blob, TextEncoder, DataView, Uint8Array, Set, clearTimeout, setTimeout: (fn, delay) => delay >= 180 ? 0 : setTimeout(fn, delay),
  readPhotoExif(buffer) { metadataReads++; return { camera: new TextDecoder().decode(buffer) }; },
  getBatchRenderSettings(file) { return { frame: file.camera === 'Canon EOS R5' ? 'classic' : 'blur', values: { marginLeft: file.camera === 'Canon EOS R5' ? '12' : '6' }, checks: {} }; },
  draw(target, style, options) { assert.equal(options.preview, false); assert.equal(style, options.exif.camera === 'Canon EOS R5' ? 'classic' : 'blur'); assert.equal(options.values.marginLeft, style === 'classic' ? '12' : '6'); lastExif = options.exif.camera; lastStyle = style; if (options.outputSize) { previewCameras.push(options.exif.camera); target.width = options.outputSize; } },
  loadFile(file) { originalPreview = file; }, backgroundCache: null };
vm.createContext(scope);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../batch.js'), 'utf8'), scope);

function file(name, camera) {
  const data = new TextEncoder().encode(camera);
  return { name, camera, type: 'image/jpeg', slice() { return this; }, async arrayBuffer() { return data.buffer; } };
}
function parseZip(buffer) {
  const bytes = new Uint8Array(buffer), view = new DataView(buffer), decoder = new TextDecoder();
  const entries = [];
  let offset = 0;
  while (view.getUint32(offset, true) === 0x04034b50) {
    const size = view.getUint32(offset + 18, true), nameLength = view.getUint16(offset + 26, true), extra = view.getUint16(offset + 28, true);
    const start = offset + 30 + nameLength + extra;
    const name = decoder.decode(bytes.subarray(offset + 30, offset + 30 + nameLength));
    const content = decoder.decode(bytes.subarray(start, start + size));
    assert.equal(scope.crc32(bytes.subarray(start, start + size)), view.getUint32(offset + 14, true));
    entries.push({ name, content: JSON.parse(content) });
    offset = start + size;
  }
  assert.equal(view.getUint32(offset, true), 0x02014b50);
  return entries;
}

(async () => {
  const files = [file('旅行.jpg', 'NIKON D750'), file('旅行.jpg', 'Canon EOS R5')];
  elements.batchInput.events.change({ target: { files, value: 'test' } });
  assert.equal(originalPreview, files[0]);
  scope.syncBatchSelection(files[0]);
  assert.equal(elements.previewBatchNavigation.hidden, false);
  assert.equal(elements.batchPrev.disabled, true);
  assert.equal(elements.batchNext.disabled, false);
  scope.editingScope = 'all';
  scope.editBase = { frame: 'custom', values: { bgMode: 'photo-auto' } };
  scope.setEditingScope = value => { scope.editingScope = value; };
  elements.batchNext.events.click();
  assert.equal(originalPreview, files[1]);
  assert.equal(scope.editingScope, 'one', 'moving to another photo selects individual editing in automatic-color mode');
  assert.equal(elements.batchCurrent.textContent, '2 / 2');
  assert.equal(elements.batchNext.disabled, true);
  elements.batchPrev.events.click();
  assert.equal(originalPreview, files[0]);
  assert.equal(elements.exportBatch.disabled, false);
  elements.batchGridView.events.click();
  assert.equal(elements.batchList['grid-view'], true);
  assert.equal(elements.batchGridView.attributes['aria-pressed'], 'true');
  elements.batchListView.events.click();
  assert.equal(elements.batchList['grid-view'], false);
  await scope.generateBatchPreviews(vm.runInContext('batchPreviewToken', scope));
  assert.deepEqual(previewCameras, ['NIKON D750', 'Canon EOS R5']);
  assert.equal(elements.batchList.children[0].children[0].children[0].width, 320);
  assert(elements.batchPreviewStatus.textContent.includes('已按当前设置更新'));
  metadataReads = 0;
  await elements.exportBatch.events.click();
  assert.equal(metadataReads, 2);
  assert.equal(downloads[0], '留白_批量处理.zip');
  const zip = [...urls.values()].find(value => value instanceof Blob && value.type === 'application/zip');
  const zipBuffer = await zip.arrayBuffer();
  if (process.env.LIUBAI_TEST_ZIP) fs.writeFileSync(process.env.LIUBAI_TEST_ZIP, Buffer.from(zipBuffer));
  const entries = parseZip(zipBuffer);
  assert.deepEqual(entries.map(entry => entry.name), ['旅行_留白.jpg', '旅行_留白 (2).jpg']);
  assert.deepEqual(entries.map(entry => entry.content.camera), ['NIKON D750', 'Canon EOS R5']);
  assert.deepEqual(entries.map(entry => entry.content.style), ['blur', 'classic']);
  assert(entries.every(entry => entry.content.type === 'image/jpeg' && entry.content.quality === 0.94));
  assert.equal(scope.crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  assert(elements.batchStatus.textContent.includes('2 张'));
  const extra = file('extra.jpg', 'NIKON D750');
  let resets = 0; scope.resetBatchEditing = () => { resets++; };
  elements.chooseBatch.events.click();
  elements.batchInput.events.change({ target: { files: [extra], value: 'test' } });
  assert.equal(vm.runInContext('batchFiles.length', scope), 3, 'adding preserves the existing batch');
  assert.equal(resets, 0, 'adding does not reset individual edits or history');
  elements.replaceBatch.events.click();
  elements.batchInput.events.change({ target: { files: [extra], value: 'test' } });
  assert.equal(vm.runInContext('batchFiles.length', scope), 3, 'cancelling replacement preserves the batch');
  assert.equal(resets, 0, 'cancelled replacement does not reset individual edits or history');
  scope.window.confirm = () => true;
  let shouldFail = true;
  const broken = { name: '坏文件.jpg', type: 'image/jpeg', slice() { return this; }, async arrayBuffer() { if (shouldFail) throw new Error('读取失败'); return new TextEncoder().encode('Retry camera').buffer; } };
  elements.replaceBatch.events.click();
  elements.batchInput.events.change({ target: { files: [files[0], broken], value: 'test' } });
  await elements.exportBatch.events.click();
  assert(elements.batchStatus.textContent.includes('1 张失败'));
  assert(elements.batchStatus.textContent.includes('坏文件.jpg'));
  assert.equal(elements.retryBatch.hidden, false);
  shouldFail = false;
  await elements.retryBatch.events.click();
  assert.equal(elements.retryBatch.hidden, true);
  assert(elements.batchStatus.textContent.includes('仅包含重试成功'));
  const beforeCancel = downloads.length;
  elements.replaceBatch.events.click();
  elements.batchInput.events.change({ target: { files, value: 'test' } });
  const running = elements.exportBatch.events.click();
  elements.cancelBatch.events.click();
  await running;
  assert.equal(downloads.length, beforeCancel);
  assert(elements.batchStatus.textContent.includes('已取消'));
  console.log('Batch EXIF isolation, duplicate filenames, ZIP records and CRC passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
