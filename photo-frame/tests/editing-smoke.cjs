const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
class Element {
  constructor() { this.value = ''; this.type = ''; this.checked = false; this.disabled = false; this.hidden = false; this.attributes = {}; this.listeners = {}; this.dataset = {}; this.classList = { toggle() {} }; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  emit(type, extra = {}) { for (const fn of this.listeners[type] || []) fn({ type, ...extra }); }
}
const els = {};
for (const match of html.matchAll(/id="([^"]+)"/g)) els[match[1]] = new Element();
for (const match of html.matchAll(/<input\b[^>]*\bid="([^"]+)"[^>]*>/g)) { const e=els[match[1]], tag=match[0]; e.value=(tag.match(/\bvalue="([^"]*)"/)||[])[1]||'';e.checked=/\bchecked\b/.test(tag); }
for (const match of html.matchAll(/<select\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)) els[match[1]].value=(match[2].match(/<option\b[^>]*\bvalue="([^"]*)"/)||[])[1]||'';
for (const match of html.matchAll(/<input\b[^>]*>/g)) { const id = (match[0].match(/\bid="([^"]+)"/) || [])[1]; if (id && els[id]) els[id].type = (match[0].match(/\btype="([^"]+)"/) || [])[1] || 'text'; }
const frame = new Element(), color = new Element(); frame.dataset.template = 'classic'; color.dataset.color = 'auto';
const document = { listeners: {}, addEventListener(type, fn) { this.listeners[type] = fn; }, emit(type) { if (this.listeners[type]) this.listeners[type]({ type }); }, querySelectorAll(q) { if (q === '[data-template]') return [frame]; if (q === '[data-color]') return [color]; return [frame, color]; } };
const state = { template: 'blur', color: 'auto' };
const scope = { document, state, setTimeout, $: id => els[id], syncControls() {}, updateQuality() {}, draw() {}, drawTemplatePreviews() {}, scheduleBatchPreviews() {}, updateBatchBadges() {} };
vm.createContext(scope);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../editing.js'), 'utf8'), scope);
const a = { name: 'a.jpg' }, b = { name: 'b.jpg' };
scope.editorSelectPhoto(a);
els.editOne.emit('click');
els.bgColor.value = '#123456'; els.bgColor.emit('input');
els.radius.value = '8'; els.radius.emit('input');
assert.equal(scope.getBatchRenderSettings(a).values.bgColor, '#123456');
assert.notEqual(scope.getBatchRenderSettings(b).values.bgColor, '#123456');
els.undoEdit.emit('click');
assert.notEqual(scope.getBatchRenderSettings(a).values.radius, '8');
assert.equal(scope.getBatchRenderSettings(a).values.bgColor, '#123456');
scope.editorSelectPhoto(b);
assert.notEqual(els.bgColor.value, '#123456');
els.editAll.emit('click');
els.shadow.value = '12'; els.shadow.emit('input');
assert.equal(scope.getBatchRenderSettings(a).values.shadow, '12');
assert.equal(scope.getBatchRenderSettings(a).values.bgColor, '#123456');
scope.editorSelectPhoto(a);
assert.equal(scope.getActiveBatchPreviewSettings().values.bgColor, '#123456');
els.editOne.emit('click'); els.resetOne.emit('click');
assert.equal(scope.isBatchPhotoAdjusted(a), false);
assert.equal(scope.getBatchRenderSettings(a).values.shadow, '12');
els.undoEdit.emit('click'); assert.equal(scope.isBatchPhotoAdjusted(a), true);
assert.equal(scope.getBatchRenderSettings(a).values.bgColor, '#123456');
scope.resetBatchEditing();
assert.equal(els.batchEditScope.hidden, true);
scope.editorSelectPhoto(a); els.editOne.emit('click');
const inheritedRadius = els.radius.value;
els.radius.value = '9'; els.radius.emit('input');
scope.editorSelectPhoto(b); els.radius.value = '13'; els.radius.emit('input');
scope.editorSelectPhoto(a); assert.equal(els.radius.value, '9');
els.editAll.emit('click'); els.shadow.value = '27'; els.shadow.emit('input');
els.editOne.emit('click'); els.undoEdit.emit('click');
assert.equal(els.radius.value, inheritedRadius, 'photo undo survives navigation and scope changes');
assert.equal(els.shadow.value, '27', 'photo undo retains newer group settings');
scope.editorSelectPhoto(b); assert.equal(els.radius.value, '13');
els.undoEdit.emit('click'); assert.equal(els.radius.value, inheritedRadius, 'each photo keeps its own undo history');
els.editAll.emit('click'); els.undoEdit.emit('click');
assert.notEqual(els.shadow.value, '27', 'group history remains independent');
scope.resetBatchEditing();
const previousQuality = els.quality.value;
els.quality.value = '82'; els.quality.emit('input'); els.undoEdit.emit('click');
assert.equal(els.quality.value, previousQuality);
const originalFrame = state.template, originalMargin = els.marginLeft.value;
scope.beginEditorTransaction(); state.template = 'classic'; frame.emit('click');
els.marginLeft.value = '18'; els.marginLeft.emit('input'); scope.endEditorTransaction();
els.undoEdit.emit('click'); assert.equal(state.template, originalFrame); assert.equal(els.marginLeft.value, originalMargin);
console.log('Batch individual overrides, shared inheritance, scope switching and undo passed');

(async () => {
  const flush = () => new Promise(resolve => setTimeout(resolve, 5));
  const initialShadow = els.shadow.value;
  els.shadow.emit('pointerdown');
  for (const amount of ['20', '28', '36', '42']) { els.shadow.value = amount; els.shadow.emit('input'); }
  document.emit('pointerup'); await flush();
  els.undoEdit.emit('click');
  assert.equal(els.shadow.value, initialShadow, 'one undo restores the value before the full drag');

  els.shadow.emit('pointerdown'); els.shadow.value = '20'; els.shadow.emit('input'); document.emit('pointerup'); await flush();
  els.shadow.emit('pointerdown'); els.shadow.value = '30'; els.shadow.emit('input'); els.shadow.value = '40'; els.shadow.emit('input'); document.emit('pointerup'); await flush();
  els.undoEdit.emit('click'); assert.equal(els.shadow.value, '20', 'separate drags remain separate undo steps');
  els.undoEdit.emit('click'); assert.equal(els.shadow.value, initialShadow);

  els.shadow.emit('keydown', { key: 'ArrowRight' });
  for (const amount of ['16', '17', '18']) { els.shadow.value = amount; els.shadow.emit('input'); }
  els.shadow.emit('keyup', { key: 'ArrowRight' }); await flush();
  els.undoEdit.emit('click'); assert.equal(els.shadow.value, initialShadow, 'keyboard repeats form one undo step');

  const margins = ['marginLeft', 'marginRight', 'marginTop', 'marginBottom'];
  const before = margins.map(id => els[id].value);
  els.uniformMargin.emit('pointerdown');
  for (const value of ['9', '10', '11']) { margins.forEach(id => { els[id].value = value; }); els.marginLeft.emit('input'); }
  document.emit('pointerup'); await flush();
  els.undoEdit.emit('click');
  assert.deepEqual(margins.map(id => els[id].value), before, 'unified-margin drag restores all four previous values');
  const oldMode = els.infoMode.value, oldTitleVisible = els.showTitle.checked, oldCameraVisible = els.showCamera.checked;
  els.infoMode.value = 'photo'; els.showTitle.checked = false; els.showCamera.checked = true; els.textLayout.value = 'split';
  els.infoMode.emit('input');
  els.undoEdit.emit('click');
  assert.equal(els.infoMode.value, oldMode); assert.equal(els.showTitle.checked, oldTitleVisible); assert.equal(els.showCamera.checked, oldCameraVisible);
  console.log('Continuous slider, keyboard and unified-margin undo grouping passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
