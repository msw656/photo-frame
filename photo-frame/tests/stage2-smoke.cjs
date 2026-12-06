const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
class Element {
  constructor() { this.value = ''; this.type = ''; this.checked = false; this.disabled = false; this.hidden = false; this.attributes = {}; this.listeners = {}; this.dataset = {}; this.classList = { toggle() {} }; this.canvas = {}; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  querySelector() { return this.canvas; }
  emit(type) { for (const fn of this.listeners[type] || []) fn({ type }); }
  dispatchEvent(event) { this.emit(event.type); }
}
const els = {};
for (const match of html.matchAll(/id="([^"]+)"/g)) els[match[1]] = new Element();
for (const match of html.matchAll(/<input\b[^>]*\bid="([^"]+)"[^>]*>/g)) { const e = els[match[1]], tag = match[0]; e.value = (tag.match(/\bvalue="([^"]*)"/) || [])[1] || ''; e.checked = /\bchecked\b/.test(tag); e.type = (tag.match(/\btype="([^"]+)"/) || [])[1] || ''; }
for (const match of html.matchAll(/<select\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)) els[match[1]].value = (match[2].match(/<option\b[^>]*\bvalue="([^"]*)"/) || [])[1] || '';
const frame = new Element(), color = new Element(); frame.dataset.template = 'custom'; color.dataset.color = 'auto';
const cards = ['original', 'soft', 'light', 'dark'].map(tone => { const card = new Element(); card.dataset.tone = tone; return card; });
const document = { addEventListener() {}, querySelectorAll(q) { if (q === '[data-template]') return [frame]; if (q === '[data-color]') return [color]; if (q === '[data-tone]') return cards; return [frame, color]; } };
const state = { template: 'classic', color: 'auto', image: { naturalWidth: 1000, naturalHeight: 700 } };
const draws = [];
const scope = { document, state, setTimeout, clearTimeout, Event: class { constructor(type) { this.type = type; } }, $: id => els[id], syncControls() { if (scope.syncStage2Controls) scope.syncStage2Controls(); }, updateQuality() {}, draw(...args) { draws.push(args); }, drawTemplatePreviews() {}, scheduleBatchPreviews() {}, updateBatchBadges() {} };
vm.createContext(scope);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../editing.js'), 'utf8'), scope);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../stage2.js'), 'utf8'), scope);
const margins = ['marginLeft', 'marginRight', 'marginTop', 'marginBottom'];
const before = margins.map(id => els[id].value);
els.title.value = '保留文字'; els.title.emit('input');
els.marginBottomPreset.emit('click');
assert.deepEqual(margins.map(id => els[id].value), ['6', '6', '6', '24']);
assert.equal(els.title.value, '保留文字');
els.undoEdit.emit('click');
assert.deepEqual(margins.map(id => els[id].value), before, 'one undo restores all margins');
assert.equal(els.title.value, '保留文字');
els.marginWide.emit('click'); scope.syncStage2Controls();
assert.equal(els.marginWide.attributes['aria-pressed'], 'true');
els.marginLeft.value = '13'; els.marginLeft.emit('input'); scope.syncStage2Controls();
assert.equal(els.marginPresetStatus.textContent, '自定义');

const a = { name: 'a.jpg' }, b = { name: 'b.jpg' };
scope.editorSelectPhoto(a); els.editOne.emit('click');
els.bgColor.value = '#123456'; els.bgColor.emit('input');
els.batchAutoBackground.emit('click'); assert.equal(state.template, 'custom');
assert.equal(scope.getBatchRenderSettings(a).values.bgMode, 'photo-auto');
assert.notEqual(scope.getBatchRenderSettings(b).frame, 'custom');
els.batchAutoTone.value = 'dark'; els.batchAutoTone.emit('input');
assert.equal(scope.getBatchRenderSettings(a).values.autoTone, 'dark');
assert.notEqual(scope.getBatchRenderSettings(b).values.autoTone, 'dark');
els.editAll.emit('click');
const geometry = margins.map(id => els[id].value);
els.batchAutoBackground.emit('click');
assert.equal(state.template, 'custom'); assert.equal(els.bgMode.value, 'photo-auto');
assert.deepEqual(margins.map(id => els[id].value), geometry);
assert.equal(scope.getBatchRenderSettings(a).values.bgColor, '#123456');
assert.notEqual(scope.getBatchRenderSettings(b).values.bgColor, '#123456');
assert.equal(scope.getBatchRenderSettings(b).values.bgMode, 'photo-auto');
assert.equal(vm.runInContext('editingScope', scope), 'one', 'automatic color switches to editing the current photo');
els.editAll.emit('click');
els.batchAutoTone.value = 'soft'; els.batchAutoTone.emit('input');
assert.equal(scope.getBatchRenderSettings(b).values.autoTone, 'soft');
assert.equal(scope.getBatchRenderSettings(a).values.autoTone, 'dark');
scope.renderTonePreviews();
const previews = draws.filter(args => args[0] && cards.some(card => card.canvas === args[0]));
assert.deepEqual(previews.slice(-4).map(args => args[2].values.autoTone), ['original', 'soft', 'light', 'dark']);
assert.ok(previews.slice(-4).every(args => args[2].image === state.image && args[2].preview === false));
cards[2].emit('click'); assert.equal(els.autoTone.value, 'light');
els.undoEdit.emit('click'); assert.notEqual(els.autoTone.value, 'light');
els.batchFixedBackground.emit('click'); els.batchBackgroundColor.value = '#aabbcc'; els.batchBackgroundColor.emit('input');
assert.equal(els.bgColor.value, '#aabbcc');
assert.equal(scope.getBatchRenderSettings(b).values.bgColor, '#aabbcc');
assert.equal(scope.getBatchRenderSettings(a).values.bgColor, '#123456');
console.log('Stage 2 presets, undo, tone comparisons and batch background overrides passed');
