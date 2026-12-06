'use strict';

// File-specific edits store only differences so unmodified properties continue to follow the group.
const editFields = [
  'title', 'subtitle', 'signature', 'titlePosition', 'subtitlePosition', 'signaturePosition',
  'textFont', 'signatureFont', 'textLayout', 'infoMode', 'marginLeft', 'marginRight', 'marginTop', 'marginBottom',
  'fontSize', 'signatureSize', 'titleScale', 'cameraScale', 'subtitleScale', 'settingsScale',
  'titleColor', 'cameraColor', 'subtitleColor', 'settingsColor', 'signatureColor',
  'titleOpacity', 'cameraOpacity', 'subtitleOpacity', 'settingsOpacity', 'signatureOpacity',
  'radius', 'shadow', 'blurAmount', 'bgMode', 'bgColor', 'bgColorEnd', 'autoTone', 'aspect', 'outputSize'
];
const editChecks = ['showCamera', 'showSettings', 'showTitle', 'showSubtitle', 'showSignature'];
const editGlobalFields = ['format', 'quality', 'exportName'];
let editingScope = 'all';
let editingFile = null;
let editOverrides = new Map();
let editBase = captureEditor();
let editLast = captureEditor();
let editHistory = [];
let editHistories = new Map();
let editorLocked = false;
let rangeGesture = null;

function captureEditor() {
  return {
    frame: state.template, color: state.color,
    fontData: typeof customFontData === 'undefined' ? null : customFontData,
    fontRevision: typeof customFontRevision === 'undefined' ? 0 : customFontRevision,
    values: Object.fromEntries(editFields.map(id => [id, $(id).value])),
    checks: Object.fromEntries(editChecks.map(id => [id, $(id).checked])),
    global: Object.fromEntries(editGlobalFields.map(id => [id, $(id).value]))
  };
}
function mergeEditor(base, changes) {
  return { frame: changes.frame || base.frame, color: changes.color || base.color, values: { ...base.values, ...changes.values }, checks: { ...base.checks, ...changes.checks }, global: { ...base.global } };
}
function editorDifference(current, base) {
  const delta = { values: {}, checks: {} };
  if (current.frame !== base.frame) delta.frame = current.frame;
  if (current.color !== base.color) delta.color = current.color;
  editFields.forEach(id => { if (current.values[id] !== base.values[id]) delta.values[id] = current.values[id]; });
  editChecks.forEach(id => { if (current.checks[id] !== base.checks[id]) delta.checks[id] = current.checks[id]; });
  return delta;
}
function hasEditorDifference(delta) {
  return !!(delta && (delta.frame || delta.color || Object.keys(delta.values).length || Object.keys(delta.checks).length));
}
function recordScope(current) {
  if (editingScope === 'one' && editingFile) {
    editBase = { ...editBase, global: { ...current.global } };
    const delta = editorDifference(current, editBase);
    if (hasEditorDifference(delta)) editOverrides.set(editingFile, delta);
    else editOverrides.delete(editingFile);
  } else editBase = current;
  updateEditScope();
}
function applyEditorSnapshot(snapshot) {
  state.template = snapshot.frame;
  state.color = snapshot.color;
  editFields.forEach(id => { $(id).value = snapshot.values[id]; });
  editChecks.forEach(id => { $(id).checked = snapshot.checks[id]; });
  if (snapshot.global) { editGlobalFields.forEach(id => { $(id).value = snapshot.global[id]; }); updateQuality(); }
  document.querySelectorAll('[data-template]').forEach(item => {
    const selected = item.dataset.template === state.template;
    item.classList.toggle('active', selected); item.setAttribute('aria-pressed', selected);
  });
  document.querySelectorAll('[data-color]').forEach(item => {
    const selected = item.dataset.color === state.color;
    item.classList.toggle('active', selected); item.setAttribute('aria-pressed', selected);
  });
  syncControls(); draw(); drawTemplatePreviews();
  if (typeof scheduleBatchPreviews === 'function') scheduleBatchPreviews();
}
function resetEditHistory() {
  rangeGesture = null;
  editHistory = [];
  editHistories = new Map();
  editLast = captureEditor();
  $('undoEdit').disabled = true;
}
function historyKey() { return editingScope === 'one' && editingFile ? editingFile : 'all'; }
function saveHistoryForScope() { editHistories.set(historyKey(), editHistory); rangeGesture = null; }
function loadHistoryForScope() {
  rangeGesture = null;
  editHistory = editHistories.get(historyKey()) || [];
  editLast = captureEditor();
  $('undoEdit').disabled = !editHistory.length;
}
function editorChanged() {
  if (editorLocked) return;
  const current = captureEditor();
  if (JSON.stringify(current) === JSON.stringify(editLast)) return;
  if (!rangeGesture || !rangeGesture.recorded) {
    editHistory.push({ before: editLast, after: current, override: editingScope === 'one' && editingFile ? editOverrides.get(editingFile) || null : null });
    if (editHistory.length > 60) editHistory.shift();
    if (rangeGesture) rangeGesture.recorded = true;
  } else if (editHistory.length) editHistory[editHistory.length - 1].after = current;
  editLast = current;
  recordScope(current);
  if (editingScope === 'all' && editingFile && editOverrides.has(editingFile)) draw();
  $('undoEdit').disabled = false;
}
function beginEditorTransaction() { rangeGesture = null; editorLocked = true; }
function endEditorTransaction() { if (editorLocked) { editorLocked = false; editorChanged(); } }

$('undoEdit').addEventListener('click', async () => {
  rangeGesture = null;
  const entry = editHistory.pop();
  if (!entry) return;
  const current = captureEditor();
  const previous = editingScope === 'one' && editingFile ? mergeEditor(editBase, entry.override || {}) : current;
  if (editingScope !== 'one' || !editingFile) {
    if (entry.before.frame !== entry.after.frame) previous.frame = entry.before.frame;
    if (entry.before.color !== entry.after.color) previous.color = entry.before.color;
    editFields.forEach(id => { if (entry.before.values[id] !== entry.after.values[id]) previous.values[id] = entry.before.values[id]; });
    editChecks.forEach(id => { if (entry.before.checks[id] !== entry.after.checks[id]) previous.checks[id] = entry.before.checks[id]; });
  }
  previous.global = { ...current.global };
  editGlobalFields.forEach(id => { if (entry.before.global[id] !== entry.after.global[id]) previous.global[id] = entry.before.global[id]; });
  const fontChanged = entry.before.fontRevision !== entry.after.fontRevision;
  previous.fontData = fontChanged ? entry.before.fontData : current.fontData;
  previous.fontRevision = fontChanged ? entry.before.fontRevision : current.fontRevision;
  editorLocked = true;
  $('undoEdit').disabled = true;
  try {
    if (previous.fontData && previous.fontRevision !== (typeof customFontRevision === 'undefined' ? 0 : customFontRevision)) await loadCustomFont(previous.fontData.buffer, previous.fontData.name);
    applyEditorSnapshot(previous);
  } catch { editHistory.push(entry); notify('无法恢复上一步的字体，请重新导入。'); }
  finally { editorLocked = false; }
  editLast = captureEditor();
  recordScope(editLast);
  $('undoEdit').disabled = !editHistory.length;
});
editFields.concat(editChecks).forEach(id => $(id).addEventListener('input', editorChanged));
['quality', 'exportName'].forEach(id => $(id).addEventListener('input', editorChanged));
['format', 'qualityPreset'].forEach(id => $(id).addEventListener('change', editorChanged));
document.querySelectorAll('[data-template], [data-color]').forEach(button => button.addEventListener('click', editorChanged));
['insertCamera', 'insertSettings'].forEach(id => $(id).addEventListener('click', editorChanged));

// One continuous drag (including the unified-margin slider) is one undo step.
const rangeIds = [...editFields, 'quality', 'uniformMargin'].filter(id => $(id).type === 'range');
function startRangeGesture(id, kind) {
  if (!rangeGesture || rangeGesture.id !== id || rangeGesture.kind !== kind) rangeGesture = { id, kind, recorded: false };
}
function finishRangeGesture(kind) {
  const gesture = rangeGesture;
  if (!gesture || (kind && gesture.kind !== kind)) return;
  setTimeout(() => { if (rangeGesture === gesture) rangeGesture = null; }, 0);
}
rangeIds.forEach(id => {
  const element = $(id);
  element.addEventListener('pointerdown', () => { rangeGesture = { id, kind: 'pointer', recorded: false }; });
  element.addEventListener('pointercancel', () => finishRangeGesture('pointer'));
  element.addEventListener('blur', () => finishRangeGesture());
  element.addEventListener('keydown', event => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(event.key)) startRangeGesture(id, 'keyboard');
  });
  element.addEventListener('keyup', event => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(event.key)) finishRangeGesture('keyboard');
  });
});
document.addEventListener('pointerup', () => finishRangeGesture('pointer'));
document.addEventListener('pointercancel', () => finishRangeGesture('pointer'));
if (typeof window !== 'undefined') window.addEventListener('blur', () => { rangeGesture = null; });

function updateEditScope() {
  $('batchEditScope').hidden = !editingFile;
  $('editAll').setAttribute('aria-pressed', editingScope === 'all');
  $('editOne').setAttribute('aria-pressed', editingScope === 'one');
  $('resetOne').disabled = editingScope !== 'one' || !editingFile || !editOverrides.has(editingFile);
  $('fontFile').disabled = editingScope === 'one';
  $('scopeStatus').textContent = editingScope === 'one' && editingFile ? `正在编辑当前照片：${editingFile.name}${editOverrides.has(editingFile) ? ' · 已单独调整' : ''}。格式、质量和导入字体对整组共享。` : editingFile && editOverrides.has(editingFile) ? `正在编辑全部照片；${editingFile.name} 已单独调整，预览包含其单独设置。` : '正在编辑全部照片；已有单独调整的项目会保留。';
  $('undoEdit').title = editingScope === 'one' && editingFile ? `撤销 ${editingFile.name} 的上一步操作` : '撤销全部照片范围的上一步操作';
  if (typeof updateBatchBadges === 'function') updateBatchBadges();
  if (typeof syncStage2Controls === 'function') syncStage2Controls();
}
function setEditingScope(scope) {
  if (!editingFile || scope === editingScope) return;
  saveHistoryForScope();
  if (editingScope === 'all') editBase = captureEditor();
  editingScope = scope;
  const settings = scope === 'one' ? mergeEditor(editBase, editOverrides.get(editingFile) || {}) : editBase;
  editorLocked = true;
  try { applyEditorSnapshot(settings); } finally { editorLocked = false; }
  loadHistoryForScope(); updateEditScope();
}
$('editAll').addEventListener('click', () => setEditingScope('all'));
$('editOne').addEventListener('click', () => setEditingScope('one'));
$('resetOne').addEventListener('click', () => {
  if (!editingFile || editingScope !== 'one') return;
  editorLocked = true;
  try { applyEditorSnapshot(editBase); } finally { editorLocked = false; }
  editorChanged();
  if (typeof scheduleBatchPreviews === 'function') scheduleBatchPreviews();
});
function editorSelectPhoto(file) {
  saveHistoryForScope();
  editingFile = file;
  if (!file && editingScope === 'one') { editingScope = 'all'; editorLocked = true; try { applyEditorSnapshot(editBase); } finally { editorLocked = false; } }
  else if (file && editingScope === 'one') { editorLocked = true; try { applyEditorSnapshot(mergeEditor(editBase, editOverrides.get(file) || {})); } finally { editorLocked = false; } }
  loadHistoryForScope(); updateEditScope();
}
function forgetBatchPhoto(file) { editOverrides.delete(file); editHistories.delete(file); }
function resetBatchEditing() {
  if (editingScope === 'one') { editorLocked = true; try { applyEditorSnapshot(editBase); } finally { editorLocked = false; } }
  editingScope = 'all'; editingFile = null; editOverrides = new Map(); editBase = captureEditor();
  resetEditHistory(); updateEditScope();
}
function getBatchRenderSettings(file) {
  return mergeEditor(editBase, editOverrides.get(file) || {});
}
function isBatchPhotoAdjusted(file) { return editOverrides.has(file); }
function getActiveBatchPreviewSettings() {
  return editingScope === 'all' && editingFile && editOverrides.has(editingFile) ? getBatchRenderSettings(editingFile) : null;
}
function editorRefreshExportName() {
  const name = $('exportName').value;
  editBase = { ...editBase, global: { ...editBase.global, exportName: name } };
  editLast = { ...editLast, global: { ...editLast.global, exportName: name } };
}
