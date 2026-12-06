'use strict';

const presetFields = [
  'title', 'subtitle', 'signature', 'titlePosition', 'subtitlePosition', 'signaturePosition',
  'textFont', 'signatureFont', 'marginLeft', 'marginRight', 'marginTop', 'marginBottom',
  'fontSize', 'signatureSize', 'titleScale', 'cameraScale', 'subtitleScale', 'settingsScale', 'titleColor', 'cameraColor', 'subtitleColor', 'settingsColor', 'signatureColor', 'titleOpacity', 'cameraOpacity', 'subtitleOpacity', 'settingsOpacity', 'signatureOpacity', 'textLayout', 'infoMode', 'radius', 'shadow', 'blurAmount', 'bgMode', 'bgColor', 'bgColorEnd', 'autoTone', 'aspect', 'outputSize', 'format', 'quality', 'exportName'
];
const photoSpecificFields = ['title', 'subtitle', 'exportName'];
let presetDatabase;

function openPresetDatabase() {
  if (!presetDatabase) {
    presetDatabase = new Promise((resolve, reject) => {
      const request = indexedDB.open('liubai-photo-frame', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('presets', { keyPath: 'name' });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('数据库被其他页面占用'));
    }).catch(error => { presetDatabase = null; throw error; });
  }
  return presetDatabase;
}

async function presetOperation(mode, action) {
  const db = await openPresetDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('presets', mode);
    let request;
    try { request = action(transaction.objectStore('presets')); }
    catch (error) { transaction.abort(); reject(error); return; }
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error || request.error || new Error('操作失败'));
    transaction.onerror = () => {};
  });
}

async function refreshPresets(selected = '') {
  const presets = await presetOperation('readonly', store => store.getAll());
  const list = $('presetList');
  list.replaceChildren();
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = '选择一个模板';
  list.appendChild(placeholder);
  presets.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN')).forEach(preset => {
    const option = document.createElement('option');
    option.value = preset.name;
    option.textContent = preset.name;
    list.appendChild(option);
  });
  list.value = selected;
  updatePresetButtons();
  if (typeof renderPresetCards === 'function') renderPresetCards(presets);
}

function updatePresetButtons() {
  if (typeof updatePresetCardSelection === 'function') updatePresetCardSelection();
  const disabled = !$('presetList').value;
  ['applyPreset', 'deletePreset', 'updatePreset', 'renamePreset', 'copyPreset', 'exportPreset'].forEach(id => { $(id).disabled = disabled; });
  $('savedPreview').hidden = true;
  if (!disabled) showSavedPreview($('presetList').value).catch(presetError);
}

async function showSavedPreview(name) {
  const preset = await presetOperation('readonly', store => store.get(name));
  if (!preset || $('presetList').value !== name) return;
  $('savedThumb').className = `thumb ${Object.hasOwn(frameStyles, preset.frame) ? preset.frame : 'classic'}`;
  $('savedThumb').style.background = preset.frame === 'custom' && /^#[0-9a-f]{6}$/i.test(preset.settings.bgColor || '') ? preset.settings.bgColor : '';
  let thumbnail = $('savedThumb').querySelector('canvas');
  if (state.image) {
    if (!thumbnail) { thumbnail = document.createElement('canvas'); thumbnail.setAttribute('aria-hidden', 'true'); $('savedThumb').appendChild(thumbnail); }
    const values = { ...frameStyles[preset.frame], ...preset.settings };
    ['titleScale', 'cameraScale', 'subtitleScale', 'settingsScale', 'titleOpacity', 'cameraOpacity', 'subtitleOpacity', 'settingsOpacity', 'signatureOpacity'].forEach(id => { if (!values[id]) values[id] = '100'; });
    ['titleColor', 'cameraColor', 'subtitleColor', 'settingsColor', 'signatureColor'].forEach(id => { if (!values[id]) values[id] = 'auto'; });
    if (values.textFont === 'custom') values.textFont = 'sans';
    if (values.signatureFont === 'custom') values.signatureFont = 'handwriting';
    draw(thumbnail, preset.frame, { preview: false, image: state.image, values, checks: { showCamera: !!preset.showCamera, showSettings: !!preset.showSettings, showTitle: preset.showTitle !== false, showSubtitle: preset.showSubtitle !== false, showSignature: preset.showSignature !== false }, color: preset.color, outputSize: 320 });
    $('savedThumb').classList.add('has-photo');
  } else $('savedThumb').classList.remove('has-photo');
  $('savedPreviewName').textContent = preset.name;
  $('savedPreviewDescription').textContent = `应用将更改风格、文字样式和导出设置${photoSpecificFields.some(id => Object.hasOwn(preset.settings, id)) ? '，并覆盖部分文字或文件名' : '；保留当前文字和文件名'}${preset.font ? '。自定义字体将在应用时加载' : ''}。`;
  $('savedPreview').hidden = false;
}
function refreshSelectedPresetPreview() {
  if ($('presetList').value) showSavedPreview($('presetList').value).catch(presetError);
}

function presetError() {
  $('presetStatus').textContent = '模板存储不可用或空间不足，请检查浏览器的本地存储设置。';
}

$('presetList').addEventListener('change', updatePresetButtons);
function collectPreset(name) {
  const settings = Object.fromEntries(presetFields.map(id => [id, $(id).value]));
  if (!$('presetIncludeText').checked) photoSpecificFields.forEach(id => delete settings[id]);
  const usesCustomFont = settings.textFont === 'custom' || settings.signatureFont === 'custom';
  if (usesCustomFont && !customFontData) throw new Error('请先重新导入所选字体，再保存模板。');
  return { name, settings, frame: state.template, color: state.color, font: usesCustomFont ? customFontData : null, showCamera: $('showCamera').checked, showSettings: $('showSettings').checked, showTitle: $('showTitle').checked, showSubtitle: $('showSubtitle').checked, showSignature: $('showSignature').checked };
}

$('savePreset').addEventListener('click', async () => {
  const name = $('presetName').value.trim();
  if (!name) { $('presetStatus').textContent = '请先输入模板名称。'; return; }
  try {
    const preset = collectPreset(name);
    await presetOperation('readwrite', store => store.add(preset));
    await refreshPresets(name);
    $('presetStatus').textContent = `模板“${name}”已保存。`;
  } catch (error) {
    if (error && error.name === 'ConstraintError') $('presetStatus').textContent = '已有同名模板，请换一个名称。';
    else if (error && error.message.includes('字体')) $('presetStatus').textContent = error.message;
    else presetError();
  }
});

$('applyPreset').addEventListener('click', async () => {
  const name = $('presetList').value;
  if (!name) return;
  try {
    const preset = await presetOperation('readonly', store => store.get(name));
    if (!preset) { await refreshPresets(); $('presetStatus').textContent = '找不到该模板，请重新选择。'; return; }
    if (typeof beginEditorTransaction === 'function') beginEditorTransaction();
    if (preset.font && typeof editingScope !== 'undefined' && editingScope === 'one') {
      if (typeof endEditorTransaction === 'function') endEditorTransaction();
      $('presetStatus').textContent = '自定义字体由整批照片共享，请先切换到“全部照片”再应用此模板。';
      return;
    }
    if (preset.font) await loadCustomFont(preset.font.buffer, preset.font.name);
    const frame = Array.from(document.querySelectorAll('[data-template]')).find(item => item.dataset.template === preset.frame);
    const color = Array.from(document.querySelectorAll('[data-color]')).find(item => item.dataset.color === preset.color);
    if (frame) frame.click();
    if (color) color.click();
    presetFields.forEach(id => { if (typeof preset.settings[id] === 'string') $(id).value = preset.settings[id]; });
    $('textLayout').value = preset.settings.textLayout || 'stacked';
    $('signatureSize').value = preset.settings.signatureSize || '100';
    $('autoTone').value = preset.settings.autoTone || 'original';
    $('infoMode').value = preset.settings.infoMode || 'custom';
    ['titleScale', 'cameraScale', 'subtitleScale', 'settingsScale'].forEach(id => { $(id).value = preset.settings[id] || '100'; });
    ['titleColor', 'cameraColor', 'subtitleColor', 'settingsColor', 'signatureColor'].forEach(id => { $(id).value = preset.settings[id] || 'auto'; });
    ['titleOpacity', 'cameraOpacity', 'subtitleOpacity', 'settingsOpacity', 'signatureOpacity'].forEach(id => { $(id).value = preset.settings[id] || '100'; });
    $('showCamera').checked = typeof preset.showCamera === 'boolean' ? preset.showCamera : false;
    $('showSettings').checked = typeof preset.showSettings === 'boolean' ? preset.showSettings : false;
    ['showTitle', 'showSubtitle', 'showSignature'].forEach(id => { $(id).checked = typeof preset[id] === 'boolean' ? preset[id] : true; });
    $('presetIncludeText').checked = photoSpecificFields.some(id => Object.hasOwn(preset.settings, id));
    $('marginLeft').dispatchEvent(new Event('input'));
    $('format').dispatchEvent(new Event('change'));
    drawTemplatePreviews();
    $('presetName').value = name;
    $('presetStatus').textContent = `已应用“${name}”。${$('presetIncludeText').checked ? '模板包含保存时的文字或文件名。' : '当前照片文字和文件名已保留。'}`;
    if (typeof endEditorTransaction === 'function') endEditorTransaction();
  } catch { if (typeof endEditorTransaction === 'function') endEditorTransaction(); $('presetStatus').textContent = '应用模板失败，请检查模板字体或浏览器存储。'; }
});

$('deletePreset').addEventListener('click', async () => {
  const name = $('presetList').value;
  if (!name) return;
  try {
    await presetOperation('readwrite', store => store.delete(name));
    await refreshPresets();
    $('presetStatus').textContent = `已删除模板“${name}”。`;
  } catch { presetError(); }
});

async function selectedPreset() {
  const name = $('presetList').value;
  return name ? presetOperation('readonly', store => store.get(name)) : null;
}

$('updatePreset').addEventListener('click', async () => {
  const name = $('presetList').value;
  if (!name) return;
  try {
    const old = await selectedPreset();
    if (!old) { await refreshPresets(); $('presetStatus').textContent = '模板不存在，请重新选择。'; return; }
    await presetOperation('readwrite', store => store.put(collectPreset(name)));
    if (typeof refreshStage3Cards === 'function') refreshStage3Cards();
    $('presetStatus').textContent = `已用当前设置更新“${name}”。`;
  } catch (error) { if (error.message.includes('字体')) $('presetStatus').textContent = error.message; else presetError(); }
});

async function duplicatePreset(rename) {
  const name = $('presetName').value.trim();
  const previous = $('presetList').value;
  if (!previous || !name) { $('presetStatus').textContent = '请选择模板并在上方输入新名称。'; return; }
  if (name === previous) { $('presetStatus').textContent = '请输入不同的新名称。'; return; }
  try {
    const original = await selectedPreset();
    if (!original) { await refreshPresets(); $('presetStatus').textContent = '模板不存在，请重新选择。'; return; }
    await presetOperation('readwrite', store => {
      const request = store.add({ ...original, name });
      if (rename) store.delete(previous);
      return request;
    });
    await refreshPresets(name);
    $('presetStatus').textContent = `${rename ? '已重命名为' : '已复制为'}“${name}”。`;
  } catch (error) {
    if (error && error.name === 'ConstraintError') $('presetStatus').textContent = '已有同名模板，请换一个名称。';
    else presetError();
  }
}
$('renamePreset').addEventListener('click', () => duplicatePreset(true));
$('copyPreset').addEventListener('click', () => duplicatePreset(false));

function bufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}
function base64ToBuffer(text) {
  const binary = atob(text);
  if (binary.length > 50 * 1024 * 1024) throw new Error('字体文件过大');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}
$('exportPreset').addEventListener('click', async () => {
  try {
    const preset = await selectedPreset();
    if (!preset) return;
    const font = preset.font ? { name: preset.font.name, base64: bufferToBase64(preset.font.buffer) } : null;
    const data = JSON.stringify({ format: 'liubai-template', version: 1, preset: { ...preset, font } });
    const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${preset.name.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/[. ]+$/, '') || '留白模板'}.json`;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    $('presetStatus').textContent = '模板已导出，可在其他浏览器中导入。';
  } catch { $('presetStatus').textContent = '模板导出失败，请检查浏览器存储。'; }
});

function validateImportedPreset(data) {
  if (!data || data.format !== 'liubai-template' || data.version !== 1 || !data.preset || typeof data.preset !== 'object') throw new Error('模板文件格式无效');
  const item = data.preset;
  const name = typeof item.name === 'string' ? item.name.trim() : '';
  if (!name || name.length > 40 || !Object.hasOwn(frameStyles, item.frame) || !['auto', '#242420', '#ffffff', '#ac704d'].includes(item.color) || !item.settings || typeof item.settings !== 'object') throw new Error('模板内容无效');
  const settings = {};
  presetFields.forEach(id => {
    const val = item.settings[id];
    if (val === undefined) return;
    if (typeof val !== 'string' || val.length > 120) throw new Error('模板设置无效');
    const element = $(id);
    if (element.tagName === 'SELECT' && !Array.from(element.options).some(option => option.value === val)) throw new Error('模板选项无效');
    if (element.type === 'range' && (!Number.isFinite(Number(val)) || Number(val) < Number(element.min) || Number(val) > Number(element.max))) throw new Error('模板参数超出范围');
    if (element.type === 'color' && !/^#[0-9a-f]{6}$/i.test(val)) throw new Error('模板颜色无效');
    settings[id] = val;
  });
  let font = null;
  if (item.font) {
    if (typeof item.font.name !== 'string' || item.font.name.length > 200 || typeof item.font.base64 !== 'string' || item.font.base64.length > 70 * 1024 * 1024) throw new Error('模板字体无效');
    font = { name: item.font.name, buffer: base64ToBuffer(item.font.base64) };
  }
  if ((settings.textFont === 'custom' || settings.signatureFont === 'custom') && !font) throw new Error('模板缺少字体文件');
  for (const id of ['showCamera', 'showSettings', 'showTitle', 'showSubtitle', 'showSignature']) {
    if (item[id] !== undefined && typeof item[id] !== 'boolean') throw new Error('模板信息显示设置无效');
  }
  return { name, settings, frame: item.frame, color: item.color, font, showCamera: item.showCamera, showSettings: item.showSettings, showTitle: item.showTitle, showSubtitle: item.showSubtitle, showSignature: item.showSignature };
}
$('importPreset').addEventListener('change', async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  if (file.size > 72 * 1024 * 1024) { $('presetStatus').textContent = '模板文件过大，无法导入。'; return; }
  try {
    const preset = validateImportedPreset(JSON.parse(await file.text()));
    await presetOperation('readwrite', store => store.add(preset));
    await refreshPresets(preset.name);
    $('presetStatus').textContent = `已导入“${preset.name}”，点击应用模板即可使用。`;
  } catch (error) {
    $('presetStatus').textContent = error.name === 'ConstraintError' ? '已有同名模板，请先重命名现有模板。' : '导入失败：文件格式无效、存储空间不足或浏览器不支持。';
  }
});

refreshPresets().catch(presetError);
