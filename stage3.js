'use strict';

const curatedStyles = {
  archive: { frame: 'classic', values: { marginLeft:'6', marginRight:'6', marginTop:'6', marginBottom:'18', radius:'0', shadow:'0', textLayout:'split', textFont:'sans', signatureFont:'handwriting', titlePosition:'left', subtitlePosition:'left', signaturePosition:'right', fontSize:'100', signatureSize:'100', infoMode:'custom' }, checks: { showCamera:true, showSettings:true, showTitle:true, showSubtitle:true, showSignature:true } },
  gallery: { frame: 'gallery', values: { marginLeft:'10', marginRight:'10', marginTop:'10', marginBottom:'24', radius:'0', shadow:'6', textLayout:'magazine', textFont:'serif', signatureFont:'handwriting', titlePosition:'left', subtitlePosition:'left', signaturePosition:'right', fontSize:'100', signatureSize:'100', infoMode:'custom' }, checks: { showCamera:false, showSettings:false, showTitle:true, showSubtitle:true, showSignature:true } },
  diary: { frame: 'postcard', values: { marginLeft:'7', marginRight:'7', marginTop:'7', marginBottom:'26', radius:'1', shadow:'8', textLayout:'center', textFont:'serif', signatureFont:'handwriting', titlePosition:'center', subtitlePosition:'center', signaturePosition:'center', fontSize:'100', signatureSize:'110', infoMode:'custom' }, checks: { showCamera:false, showSettings:false, showTitle:true, showSubtitle:true, showSignature:true } }
};
document.querySelectorAll('[data-curated]').forEach(button => button.addEventListener('click', () => {
  const style = curatedStyles[button.dataset.curated];
  beginEditorTransaction();
  try {
    applyFrameStyle(style.frame);
    Object.entries(style.values).forEach(([id, value]) => { $(id).value = value; });
    Object.entries(style.checks).forEach(([id, value]) => { $(id).checked = value; });
    ['titleScale','cameraScale','subtitleScale','settingsScale','titleOpacity','cameraOpacity','subtitleOpacity','settingsOpacity','signatureOpacity'].forEach(id => { $(id).value = '100'; });
    ['titleColor','cameraColor','subtitleColor','settingsColor','signatureColor'].forEach(id => { $(id).value = 'auto'; });
    $('marginLeft').dispatchEvent(new Event('input', { bubbles:true }));
    drawTemplatePreviews();
  } finally { endEditorTransaction(); }
  if (typeof scheduleBatchPreviews === 'function') scheduleBatchPreviews();
}));

const signatureChoices = [
  ['sans','简约黑体'], ['serif','优雅衬线'], ['kai','中文楷体'], ['handwriting','中英文手写'],
  ['script','英文手写'], ['signatureElegant','优雅连笔'], ['signatureFlowing','流畅连笔'], ['signatureCasual','自然手写'], ['custom','已导入字体']
];
const signatureChoiceButtons = signatureChoices.map(([id, label]) => {
  const button = document.createElement('button'); button.type = 'button'; button.className = 'signature-card';
  button.dataset.signatureChoice = id;
  const sample = document.createElement('span'); sample.className = 'signature-card-sample';
  const name = document.createElement('small'); name.textContent = label;
  button.append(sample, name);
  button.addEventListener('click', () => { $('signatureFont').value = id; $('signatureFont').dispatchEvent(new Event('input', { bubbles:true })); });
  $('signatureCards').appendChild(button);
  return { id, button, sample };
});
function syncStage3Controls() {
  const text = $('signature').value.trim() || '山河 · Signature';
  signatureChoiceButtons.forEach(({ id, button, sample }) => {
    sample.textContent = text; sample.style.fontFamily = fonts[id] || fonts.sans;
    button.disabled = id === 'custom' && !customFontData;
    button.setAttribute('aria-pressed', $('signatureFont').value === id);
    button.title = id === 'custom' ? (customFontData ? `已导入：${customFontData.name}` : '请先导入字体') : '依赖本机字体，未安装时使用替代字体';
  });
}
syncStage3Controls();

let stage3Presets = [];
let stage3RefreshVersion = 0;
function updatePresetCardSelection() {
  document.querySelectorAll('[data-preset-card]').forEach(button => button.setAttribute('aria-pressed', button.dataset.presetCard === $('presetList').value));
}
function renderPresetCards(presets) {
  stage3Presets = presets;
  const list = $('presetCards'); list.replaceChildren();
  if (!presets.length) { const empty = document.createElement('p'); empty.className = 'field-hint'; empty.textContent = '还没有保存模板；保存后可在这里预览。'; list.appendChild(empty); return; }
  presets.forEach(preset => {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'preset-card'; button.dataset.presetCard = preset.name;
    const thumb = document.createElement('span'); thumb.className = `preset-card-thumb ${Object.hasOwn(frameStyles, preset.frame) ? preset.frame : 'classic'}`;
    if (state.image && Object.hasOwn(frameStyles, preset.frame)) {
      const preview = document.createElement('canvas'); preview.setAttribute('aria-hidden', 'true');
      const values = { ...frameStyles[preset.frame], ...preset.settings };
      if (values.textFont === 'custom') values.textFont = 'sans';
      if (values.signatureFont === 'custom') values.signatureFont = 'handwriting';
      ['titleScale','cameraScale','subtitleScale','settingsScale','titleOpacity','cameraOpacity','subtitleOpacity','settingsOpacity','signatureOpacity'].forEach(id => { if (!values[id]) values[id] = '100'; });
      ['titleColor','cameraColor','subtitleColor','settingsColor','signatureColor'].forEach(id => { if (!values[id]) values[id] = 'auto'; });
      try { draw(preview, preset.frame, { preview:false, image:state.image, exif:state.exif, values, checks:{ showCamera:!!preset.showCamera, showSettings:!!preset.showSettings, showTitle:preset.showTitle !== false, showSubtitle:preset.showSubtitle !== false, showSignature:preset.showSignature !== false }, color:preset.color, outputSize:180 }); thumb.appendChild(preview); } catch { /* Keep the neutral thumbnail if this photo cannot be drawn. */ }
    }
    const name = document.createElement('strong'); name.textContent = preset.name;
    const summary = document.createElement('small');
    const frameNames = { blur:'光影虚化', mist:'柔光虚化', gradient:'暮色渐变', classic:'经典留白', dark:'暗调质感', polaroid:'拍立得', gallery:'展馆灰', film:'胶片棕', postcard:'手写明信片', custom:'自定义背景' };
    summary.textContent = `${frameNames[preset.frame] || preset.frame} · ${photoSpecificFields.some(id => Object.hasOwn(preset.settings, id)) ? '包含标题或文件名' : '保留当前标题'}${preset.font ? ' · 含导入字体（缩略图用替代字体）' : ''}`;
    button.append(thumb, name, summary);
    button.addEventListener('click', () => { $('presetList').value = preset.name; updatePresetButtons(); });
    list.appendChild(button);
  });
  updatePresetCardSelection();
}
async function refreshStage3Cards() {
  const version = ++stage3RefreshVersion;
  try { const presets = await presetOperation('readonly', store => store.getAll()); if (version === stage3RefreshVersion) renderPresetCards(presets.sort((a,b) => a.name.localeCompare(b.name, 'zh-CN'))); } catch { /* Existing preset status reports storage failures. */ }
}
refreshStage3Cards();

$('backupPresets').addEventListener('click', async () => {
  try {
    const presets = await presetOperation('readonly', store => store.getAll());
    if (!presets.length) { $('presetStatus').textContent = '暂无模板可备份。'; return; }
    const records = presets.map(preset => ({ ...preset, font: preset.font ? { name:preset.font.name, base64:bufferToBase64(preset.font.buffer) } : null }));
    const blob = new Blob([JSON.stringify({ format:'liubai-template-backup', version:1, presets:records })], { type:'application/json' });
    if (blob.size > 150 * 1024 * 1024) { $('presetStatus').textContent = '备份超过 150 MB，请使用单个模板导出功能分别备份。'; return; }
    const url = URL.createObjectURL(blob), link = document.createElement('a'); link.href = url; link.download = '留白_模板备份.json';
    document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    $('presetStatus').textContent = `已备份 ${presets.length} 个模板，请妥善保存备份文件。`;
  } catch { $('presetStatus').textContent = '模板备份失败，请检查浏览器存储和可用内存。'; }
});
$('restorePresets').addEventListener('change', async event => {
  const file = event.target.files[0]; event.target.value = '';
  if (!file) return;
  if (file.size > 150 * 1024 * 1024) { $('presetStatus').textContent = '备份文件超过 150 MB，无法导入。'; return; }
  try {
    const data = JSON.parse(await file.text());
    if (!data || data.format !== 'liubai-template-backup' || data.version !== 1 || !Array.isArray(data.presets) || data.presets.length > 1000) throw new Error('invalid');
    const incoming = data.presets.map(preset => validateImportedPreset({ format:'liubai-template', version:1, preset }));
    if (new Set(incoming.map(preset => preset.name)).size !== incoming.length) throw new Error('duplicate');
    const existing = await presetOperation('readonly', store => store.getAll());
    const names = new Set(existing.map(preset => preset.name));
    const additions = incoming.filter(preset => !names.has(preset.name));
    if (additions.length) await presetOperation('readwrite', store => { let request; additions.forEach(preset => { request = store.add(preset); }); return request; });
    await refreshPresets();
    $('presetStatus').textContent = `已恢复 ${additions.length} 个模板；${incoming.length - additions.length} 个同名模板保留原版本。`;
  } catch { $('presetStatus').textContent = '恢复失败：备份格式无效、模板名称重复或存储空间不足；现有模板未覆盖。'; }
});
