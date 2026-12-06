'use strict';

// Presets are derived from existing margins, so older saved templates remain valid.
const marginPresets = {
  marginBalanced: { label: '均衡留白', values: ['6', '6', '6', '12'] },
  marginBottomPreset: { label: '宽底留白', values: ['6', '6', '6', '24'] },
  marginWide: { label: '宽幅留白', values: ['12', '12', '12', '24'] }
};
const marginIds = ['marginLeft', 'marginRight', 'marginTop', 'marginBottom'];
let tonePreviewTimer;

function syncStage2Controls() {
  let selectedMargin = null;
  Object.entries(marginPresets).forEach(([id, preset]) => {
    const selected = preset.values.every((value, index) => $(marginIds[index]).value === value);
    $(id).setAttribute('aria-pressed', selected);
    if (selected) selectedMargin = preset.label;
  });
  $('marginPresetStatus').textContent = selectedMargin || '自定义';

  $('autoToneCards').hidden = state.template !== 'custom' || $('bgMode').value !== 'photo-auto';
  document.querySelectorAll('[data-tone]').forEach(card => card.setAttribute('aria-pressed', card.dataset.tone === $('autoTone').value));

  const one = typeof editingScope !== 'undefined' && editingScope === 'one';
  const fixed = state.template === 'custom' && $('bgMode').value === 'solid';
  const automatic = state.template === 'custom' && $('bgMode').value === 'photo-auto';
  $('batchFixedBackground').setAttribute('aria-pressed', fixed);
  $('batchAutoBackground').setAttribute('aria-pressed', automatic);
  $('batchBackgroundColorLabel').hidden = !fixed;
  $('batchAutoToneLabel').hidden = !automatic;
  $('batchBackgroundColor').value = $('bgColor').value;
  $('batchAutoTone').value = $('autoTone').value;
  const scopeName = one && editingFile ? `仅当前照片：${editingFile.name}` : '全部照片';
  $('batchBackgroundStatus').textContent = `${scopeName}。` + (fixed ? (one ? '当前照片使用选定的固定颜色。' : '未单独设置背景的照片使用同一颜色。') : automatic ? (one ? '当前照片按自身内容取色。' : '使用同一种取色风格，每张照片根据自身内容分别计算颜色。') : '当前使用相框自身背景，可在上方选择背景方式。');
}

Object.entries(marginPresets).forEach(([id, preset]) => {
  $(id).addEventListener('click', () => {
    beginEditorTransaction();
    try {
      marginIds.forEach((field, index) => { $(field).value = preset.values[index]; });
      $(marginIds[0]).dispatchEvent(new Event('input', { bubbles: true }));
    } finally { endEditorTransaction(); }
  });
});

document.querySelectorAll('[data-tone]').forEach(card => card.addEventListener('click', () => {
  $('autoTone').value = card.dataset.tone;
  $('autoTone').dispatchEvent(new Event('input', { bubbles: true }));
}));

function renderTonePreviews() {
  if ($('autoToneCards').hidden) return;
  const cards = document.querySelectorAll('[data-tone]');
  $('tonePreviewHint').hidden = !!state.image;
  cards.forEach(card => {
    const preview = card.querySelector('canvas');
    preview.hidden = !state.image;
    if (!state.image) return;
    const active = typeof getActiveBatchPreviewSettings === 'function' ? getActiveBatchPreviewSettings() : null;
    const values = { ...(active && active.frame === 'custom' ? active.values : {}), bgMode: 'photo-auto', autoTone: card.dataset.tone };
    const options = { image: state.image, exif: state.exif, values, outputSize: 240, preview: false };
    if (active && active.frame === 'custom') { options.checks = active.checks; options.color = active.color; }
    draw(preview, 'custom', options);
  });
}
function scheduleTonePreviews() {
  clearTimeout(tonePreviewTimer);
  tonePreviewTimer = setTimeout(renderTonePreviews, 120);
}

function chooseBatchBackground(mode) {
  beginEditorTransaction();
  try {
    state.template = 'custom';
    $('bgMode').value = mode;
    document.querySelectorAll('[data-template]').forEach(item => {
      const selected = item.dataset.template === 'custom';
      item.classList.toggle('active', selected);
      item.setAttribute('aria-pressed', selected);
    });
    syncControls(); draw(); drawTemplatePreviews();
  } finally { endEditorTransaction(); }
  syncStage2Controls();
  if (typeof scheduleBatchPreviews === 'function') scheduleBatchPreviews();
  scheduleTonePreviews();
}
$('batchFixedBackground').addEventListener('click', () => chooseBatchBackground('solid'));
$('batchAutoBackground').addEventListener('click', () => {
  const switchToOne = typeof editingScope !== 'undefined' && editingScope === 'all' && !!editingFile;
  chooseBatchBackground('photo-auto');
  if (switchToOne) setEditingScope('one');
});
$('batchBackgroundColor').addEventListener('input', () => {
  if (state.template !== 'custom' || $('bgMode').value !== 'solid') return;
  $('bgColor').value = $('batchBackgroundColor').value;
  $('bgColor').dispatchEvent(new Event('input', { bubbles: true }));
});
$('batchAutoTone').addEventListener('input', () => {
  if (state.template !== 'custom' || $('bgMode').value !== 'photo-auto') return;
  $('autoTone').value = $('batchAutoTone').value;
  $('autoTone').dispatchEvent(new Event('input', { bubbles: true }));
});
editFields.concat(editChecks).forEach(id => $(id).addEventListener('input', scheduleTonePreviews));
document.querySelectorAll('[data-template], [data-color]').forEach(item => item.addEventListener('click', scheduleTonePreviews));
syncStage2Controls();
