'use strict';

let preflightVersion = 0;
let preflightResults = [];
let preflightFilter = 'all';
let preflightReady = false;
const localSignatureFonts = new Set(['handwriting', 'script', 'signatureElegant', 'signatureFlowing', 'signatureLight', 'signatureCasual', 'signatureClassic', 'kai', 'pingfang', 'xiaozhuan', 'shoujin']);

function preflightGeometry(image, values) {
  const w = image.naturalWidth, h = image.naturalHeight, short = Math.min(w, h);
  const number = id => Number(values[id] ?? $(id).value) || 0;
  const left = short * number('marginLeft') / 100, right = short * number('marginRight') / 100;
  const top = short * number('marginTop') / 100, bottom = short * number('marginBottom') / 100;
  let frameW = w + left + right, frameH = h + top + bottom;
  const ratio = number('aspect');
  if (ratio > 0) { if (frameW / frameH < ratio) frameW = frameH * ratio; else frameH = frameW / ratio; }
  const longest = Math.max(frameW, frameH), requested = number('outputSize');
  const scale = requested > 0 ? requested / longest : Math.min(1, 6000 / longest);
  return { width: Math.max(1, Math.round(frameW * scale)), height: Math.max(1, Math.round(frameH * scale)), short: short * scale, bottom: bottom * scale };
}

function inspectBatchPhoto(image, exif, settings) {
  const values = settings?.values || {}, checks = settings?.checks || {};
  const value = id => values[id] ?? $(id).value;
  const shown = id => checks[id] ?? $(id).checked;
  const geometry = preflightGeometry(image, values), issues = [];
  const layout = value('textLayout'), lines = [];
  const title = shown('showTitle') && String(value('title')).trim();
  const subtitle = shown('showSubtitle') && String(value('subtitle')).trim();
  const signature = shown('showSignature') && String(value('signature')).trim();
  if (layout !== 'signature') {
    if (shown('showCamera') && !exif.camera) issues.push('缺少相机型号');
    if (shown('showSettings') && !exif.settings) issues.push('缺少拍摄参数');
    if (title) lines.push((layout === 'magazine' ? .044 : .034) * Number(value('titleScale')) / 100);
    if (shown('showCamera') && exif.camera) lines.push(.029 * Number(value('cameraScale')) / 100);
    if (subtitle) lines.push(.024 * Number(value('subtitleScale')) / 100);
    if (shown('showSettings') && exif.settings) lines.push(.022 * Number(value('settingsScale')) / 100);
  }
  const textVisible = lines.length > 0;
  const signatureSize = .026 * Number(value('signatureSize')) / 100;
  if (signature && !['split', 'overlay'].includes(layout)) lines.push(signatureSize);
  const scale = Number(value('fontSize')) / 100;
  const textSizes = lines.map(size => Math.max(1, Math.min(geometry.short * size * scale, geometry.bottom / (lines.length + 1) * .7)));
  if (signature && layout === 'split') textSizes.push(Math.max(1, Math.min(geometry.short * signatureSize * scale, geometry.bottom / (lines.length + 1) * .7)));
  if (signature && layout === 'overlay') textSizes.push(Math.max(1, geometry.short * signatureSize * scale));
  if (textSizes.some(size => size < 12)) issues.push('文字可能偏小（估算小于 12 px）');
  const selectedFonts = [textVisible && value('textFont'), signature && value('signatureFont')].filter(Boolean);
  if (selectedFonts.includes('custom') && (typeof customFontData === 'undefined' || !customFontData)) issues.push('自定义字体未加载，请重新导入');
  else if (selectedFonts.some(font => localSignatureFonts.has(font))) issues.push('字体依赖本机安装，效果请核对');
  return { ...geometry, issues };
}

function invalidateBatchPreflight() {
  ++preflightVersion;
  if ($('batchPreflight').hidden) return;
  preflightReady = false;
  $('confirmBatchExport').disabled = true;
  $('preflightSummary').textContent = '照片或设置已变化，请点击“检查并导出 ZIP”重新检查。';
}

function renderPreflight() {
  const list = $('preflightList'); list.replaceChildren();
  const visible = preflightResults.filter(item => preflightFilter === 'all' || (preflightFilter === 'issues' ? item.issues.length : item.adjusted));
  document.querySelectorAll('[data-preflight-filter]').forEach(button => button.setAttribute('aria-pressed', button.dataset.preflightFilter === preflightFilter));
  if (!visible.length) { const empty = document.createElement('p'); empty.className = 'field-hint'; empty.textContent = '此筛选下没有照片。'; list.appendChild(empty); return; }
  visible.forEach(item => {
    const row = document.createElement('div'); row.className = 'preflight-row';
    const button = document.createElement('button'); button.type = 'button'; button.className = 'preflight-photo';
    button.appendChild(item.thumbnail);
    const details = document.createElement('span');
    const name = document.createElement('strong'); name.textContent = item.name;
    const size = document.createElement('small'); size.textContent = item.width ? `${item.width} × ${item.height} px${item.adjusted ? ' · 已单独调整' : ''}` : '无法检查';
    const issue = document.createElement('small'); issue.className = item.issues.length ? 'preflight-warning' : 'preflight-ok'; issue.textContent = item.issues.length ? item.issues.join('；') : '未发现提示';
    details.append(name, size, issue); button.appendChild(details);
    button.addEventListener('click', () => { $('batchPreflight').hidden = true; selectBatchPhoto(batchFiles.indexOf(item.file)); });
    row.appendChild(button); list.appendChild(row);
  });
}

async function openBatchPreflight() {
  if (!batchFiles.length || batchBusy) return;
  const version = ++preflightVersion, files = batchFiles.slice();
  preflightResults = []; preflightFilter = 'all'; preflightReady = false;
  $('batchPreflight').hidden = false; $('confirmBatchExport').disabled = true;
  $('preflightList').replaceChildren();
  for (let i = 0; i < files.length; i++) {
    if (version !== preflightVersion) return;
    const file = files[i], thumbnail = document.createElement('canvas');
    thumbnail.width = thumbnail.height = 1;
    $('preflightSummary').textContent = `正在检查 ${i + 1} / ${files.length}…`;
    try {
      const [image, metadata] = await Promise.all([loadBatchImage(file), (file.type === 'image/jpeg' ? file.slice(0, 8 * 1024 * 1024) : file).arrayBuffer()]);
      if (version !== preflightVersion) return;
      const exif = readPhotoExif(metadata), settings = getBatchRenderSettings(file);
      const result = inspectBatchPhoto(image, exif, settings);
      draw(thumbnail, settings.frame || state.template, { ...settings, preview: false, image, exif, outputSize: 240 });
      preflightResults.push({ file, name: file.name, thumbnail, ...result, adjusted: isBatchPhotoAdjusted(file) });
    } catch { preflightResults.push({ file, name: file.name, thumbnail, issues: ['照片检查失败，请尝试单独打开'], adjusted: isBatchPhotoAdjusted(file) }); }
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  if (version !== preflightVersion) return;
  preflightReady = true;
  const issueCount = preflightResults.filter(item => item.issues.length).length;
  $('preflightSummary').textContent = `已检查 ${files.length} 张，其中 ${issueCount} 张有提示。确认后将导出全部照片。`;
  $('confirmBatchExport').disabled = false;
  renderPreflight();
  if (typeof $('batchPreflight').scrollIntoView === 'function') $('batchPreflight').scrollIntoView({ block: 'nearest' });
}

document.querySelectorAll('[data-preflight-filter]').forEach(button => button.addEventListener('click', () => { preflightFilter = button.dataset.preflightFilter; renderPreflight(); }));
$('closePreflight').addEventListener('click', () => { ++preflightVersion; preflightReady = false; $('batchPreflight').hidden = true; });
$('confirmBatchExport').addEventListener('click', () => {
  if (!preflightReady || batchBusy) return;
  preflightReady = false; $('batchPreflight').hidden = true;
  exportBatchFiles(batchFiles);
});
