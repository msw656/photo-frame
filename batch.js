'use strict';

const batchLimits = { files: 100, bytes: 512 * 1024 * 1024 };
let batchFiles = [];
let batchCancelled = false;
let batchBusy = false;
let batchSelectedIndex = -1;
let batchPreviewToken = 0;
let batchPreviewTimer;
let batchPreviewItems = [];
let batchInputMode = 'add';
const supportedImages = new Set(['image/jpeg', 'image/png', 'image/webp']);

function setBatchView(grid) {
  $('batchList').classList.toggle('grid-view', grid);
  $('batchListView').setAttribute('aria-pressed', !grid);
  $('batchGridView').setAttribute('aria-pressed', grid);
}
$('batchListView').addEventListener('click', () => setBatchView(false));
$('batchGridView').addEventListener('click', () => setBatchView(true));

function updateBatchList() {
  const list = $('batchList');
  list.replaceChildren();
  batchPreviewItems = [];
  batchFiles.forEach((file, index) => {
    const row = document.createElement('div');
    row.className = 'batch-row';
    const preview = document.createElement('button');
    preview.type = 'button'; preview.className = 'batch-preview';
    const thumbnail = document.createElement('canvas');
    thumbnail.width = thumbnail.height = 1;
    thumbnail.setAttribute('aria-hidden', 'true');
    const caption = document.createElement('span');
    caption.textContent = `${index + 1}. ${file.name}`;
    preview.append(thumbnail, caption);
    preview.title = `预览 ${file.name}`;
    preview.addEventListener('click', () => selectBatchPhoto(index));
    const remove = document.createElement('button');
    remove.type = 'button'; remove.className = 'batch-remove'; remove.textContent = '移除';
    remove.setAttribute('aria-label', `移除 ${file.name}`);
    remove.addEventListener('click', () => {
      const selected = batchFiles[batchSelectedIndex];
      batchFiles.splice(index, 1);
      failedBatchFiles = failedBatchFiles.filter(failed => failed !== file);
      $('retryBatch').hidden = !failedBatchFiles.length;
      batchSelectedIndex = batchFiles.indexOf(selected);
      if (selected === file && typeof editorSelectPhoto === 'function') editorSelectPhoto(null);
      if (typeof forgetBatchPhoto === 'function') forgetBatchPhoto(file);
      updateBatchList();
      if (selected === file && batchFiles.length) selectBatchPhoto(Math.min(index, batchFiles.length - 1));
    });
    row.append(preview, remove); list.appendChild(row);
    batchPreviewItems.push({ file, thumbnail, preview });
  });
  $('batchCount').textContent = batchFiles.length ? `已选择 ${batchFiles.length} 张照片` : '尚未选择照片';
  $('clearBatch').disabled = !batchFiles.length || batchBusy;
  $('replaceBatch').disabled = !batchFiles.length || batchBusy;
  $('exportBatch').disabled = !batchFiles.length || batchBusy;
  updateBatchNavigation();
  scheduleBatchPreviews();
}

function updateBatchNavigation() {
  const valid = batchSelectedIndex >= 0 && batchSelectedIndex < batchFiles.length;
  $('previewBatchNavigation').hidden = !valid || batchFiles.length < 2;
  $('batchCurrent').textContent = valid ? `${batchSelectedIndex + 1} / ${batchFiles.length}` : '选择照片后可逐张查看';
  $('batchPrev').disabled = batchBusy || !valid || batchSelectedIndex === 0;
  $('batchNext').disabled = batchBusy || !valid || batchSelectedIndex === batchFiles.length - 1;
  batchPreviewItems.forEach((item, index) => {
    item.preview.classList.toggle('selected', valid && index === batchSelectedIndex);
    item.preview.setAttribute('aria-pressed', valid && index === batchSelectedIndex);
  });
  updateBatchBadges();
}

function updateBatchBadges() {
  batchPreviewItems.forEach(item => {
    const adjusted = typeof isBatchPhotoAdjusted === 'function' && isBatchPhotoAdjusted(item.file);
    item.preview.classList.toggle('has-adjustments', !!adjusted);
    item.preview.title = `${item.file.name}${adjusted ? ' · 已单独调整' : ''}`;
    item.preview.setAttribute('aria-label', `${item.file.name}${adjusted ? '，已单独调整' : '，使用整组设置'}`);
  });
}

function syncBatchSelection(file) {
  batchSelectedIndex = batchFiles.indexOf(file);
  if (typeof editorSelectPhoto === 'function') editorSelectPhoto(batchSelectedIndex >= 0 ? file : null);
  updateBatchNavigation();
}

function selectBatchPhoto(index) {
  if (index < 0 || index >= batchFiles.length || batchBusy) return;
  // In automatic-color mode, picking a different image means the next adjustment
  // should belong to that image. The user can still explicitly select all photos.
  if (index !== batchSelectedIndex && typeof editingScope !== 'undefined' && editingScope === 'all' &&
      typeof editBase !== 'undefined' && editBase.frame === 'custom' && editBase.values.bgMode === 'photo-auto' &&
      typeof setEditingScope === 'function') setEditingScope('one');
  batchSelectedIndex = index;
  updateBatchNavigation();
  loadFile(batchFiles[index]);
}
$('batchPrev').addEventListener('click', () => selectBatchPhoto(batchSelectedIndex - 1));
$('batchNext').addEventListener('click', () => selectBatchPhoto(batchSelectedIndex + 1));

function scheduleBatchPreviews() {
  if (typeof invalidateBatchPreflight === 'function') invalidateBatchPreflight();
  const token = ++batchPreviewToken;
  clearTimeout(batchPreviewTimer);
  if (!batchFiles.length || batchBusy) {
    $('batchPreviewStatus').textContent = '';
    return;
  }
  $('batchPreviewStatus').textContent = '正在准备效果预览…';
  batchPreviewTimer = setTimeout(() => { generateBatchPreviews(token); }, 180);
}

async function generateBatchPreviews(token) {
  const items = batchPreviewItems.slice();
  let failures = 0;
  for (let i = 0; i < items.length; i++) {
    if (token !== batchPreviewToken || batchBusy) return;
    const { file, thumbnail } = items[i];
    $('batchPreviewStatus').textContent = `正在生成效果预览 ${i + 1} / ${items.length}…`;
    try {
      const [image, metadata] = await Promise.all([
        loadBatchImage(file),
        (file.type === 'image/jpeg' ? file.slice(0, 8 * 1024 * 1024) : file).arrayBuffer()
      ]);
      if (token !== batchPreviewToken || batchBusy) return;
      const settings = typeof getBatchRenderSettings === 'function' ? getBatchRenderSettings(file) : null;
      draw(thumbnail, settings?.frame || state.template, { ...settings, preview: false, image, exif: readPhotoExif(metadata), outputSize: 320 });
    } catch { failures++; }
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  if (token === batchPreviewToken) $('batchPreviewStatus').textContent = failures ? `${failures} 张照片预览失败，可尝试单独打开。` : '缩略图已按当前设置更新，点击可查看大图。';
}

$('chooseBatch').addEventListener('click', () => { batchInputMode = 'add'; $('batchInput').click(); });
$('replaceBatch').addEventListener('click', () => { batchInputMode = 'replace'; $('batchInput').click(); });
$('batchInput').addEventListener('change', event => {
  const files = Array.from(event.target.files);
  event.target.value = '';
  if (!files.length) return;
  const valid = files.filter(file => supportedImages.has(file.type));
  const replacing = batchInputMode === 'replace' && batchFiles.length > 0;
  if (valid.length + (replacing ? 0 : batchFiles.length) > batchLimits.files) {
    $('batchStatus').textContent = `一次最多选择 ${batchLimits.files} 张照片，请减少选择数量。`;
    return;
  }
  if (!valid.length) { $('batchStatus').textContent = '请选择 JPG、PNG 或 WebP 照片。'; return; }
  if (replacing && !window.confirm('替换整组将移除当前照片及其单张调整和撤销记录。确定继续吗？')) return;
  const startNew = replacing || !batchFiles.length;
  if (startNew) {
    if (typeof resetBatchEditing === 'function') resetBatchEditing();
    failedBatchFiles = [];
    $('retryBatch').hidden = true;
    batchFiles = valid;
    batchSelectedIndex = 0;
  } else batchFiles.push(...valid);
  updateBatchList();
  $('batchStatus').textContent = files.length > valid.length ? `已忽略 ${files.length - valid.length} 个不支持的文件。` : '已选择照片，可点击名称逐张预览。';
  if (startNew) loadFile(batchFiles[0]);
});
$('clearBatch').addEventListener('click', () => { if (!batchFiles.length || !window.confirm('清空列表将移除当前照片及其单张调整和撤销记录。确定继续吗？')) return; if (typeof resetBatchEditing === 'function') resetBatchEditing(); batchFiles = []; failedBatchFiles = []; $('retryBatch').hidden = true; batchSelectedIndex = -1; updateBatchList(); $('batchStatus').textContent = ''; });
$('cancelBatch').addEventListener('click', () => { batchCancelled = true; $('batchStatus').textContent = '正在取消，当前照片处理结束后停止。'; });

const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  let crc = value;
  for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  return crc >>> 0;
});
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
  return (crc ^ 0xffffffff) >>> 0;
}

function createZip(entries) {
  const encoder = new TextEncoder();
  const chunks = [], directory = [];
  let offset = 0;
  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    const header = new Uint8Array(30 + name.length), v = new DataView(header.buffer);
    v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x800, true);
    v.setUint32(14, entry.crc, true); v.setUint32(18, entry.blob.size, true); v.setUint32(22, entry.blob.size, true); v.setUint16(26, name.length, true);
    header.set(name, 30);
    const central = new Uint8Array(46 + name.length), c = new DataView(central.buffer);
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x800, true);
    c.setUint32(16, entry.crc, true); c.setUint32(20, entry.blob.size, true); c.setUint32(24, entry.blob.size, true); c.setUint16(28, name.length, true); c.setUint32(42, offset, true);
    central.set(name, 46);
    chunks.push(header, entry.blob); directory.push(central);
    offset += header.length + entry.blob.size;
  }
  const directorySize = directory.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22), e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, entries.length, true); e.setUint16(10, entries.length, true);
  e.setUint32(12, directorySize, true); e.setUint32(16, offset, true);
  return new Blob([...chunks, ...directory, end], { type: 'application/zip' });
}

function batchOutputName(file, extension, used) {
  const base = (file.name.replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/[. ]+$/, '') || '照片').slice(0, 180);
  let result = `${base}_留白.${extension}`;
  let suffix = 2;
  while (used.has(result.toLowerCase())) result = `${base}_留白 (${suffix++}).${extension}`;
  used.add(result.toLowerCase());
  return result;
}

function loadBatchImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => { URL.revokeObjectURL(url); image.naturalWidth && image.naturalHeight ? resolve(image) : reject(new Error('图片尺寸无效')); };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('图片无法打开')); };
    image.src = url;
  });
}

function encodeBatchCanvas(target, format, quality) {
  return new Promise((resolve, reject) => {
    try { target.toBlob(blob => blob ? resolve(blob) : reject(new Error('图片编码失败')), format, quality); }
    catch { reject(new Error('图片编码失败')); }
  });
}

function setBatchBusy(busy, savedControls) {
  batchBusy = busy;
  $('cancelBatch').hidden = !busy;
  if (busy) {
    ++batchPreviewToken;
    clearTimeout(batchPreviewTimer);
    const controls = [...document.querySelectorAll('button, input, select')].filter(element => element !== $('cancelBatch'));
    controls.forEach(element => { savedControls.push([element, element.disabled]); element.disabled = true; });
  } else {
    savedControls.forEach(([element, disabled]) => { element.disabled = disabled; });
    updateBatchList();
  }
}

let failedBatchFiles = [];
async function exportBatchFiles(files) {
  if (!files.length || batchBusy) return;
  batchCancelled = false;
  const savedControls = [], entries = [], failures = [], usedNames = new Set();
  const format = $('format').value, quality = Number($('quality').value) / 100;
  const extension = format === 'image/png' ? 'png' : 'jpg';
  const target = document.createElement('canvas');
  let total = 0;
  setBatchBusy(true, savedControls);
  try {
    for (let i = 0; i < files.length; i++) {
      if (batchCancelled) break;
      const file = files[i];
      $('batchStatus').textContent = `正在处理 ${i + 1} / ${files.length}：${file.name}`;
      await new Promise(resolve => setTimeout(resolve, 0));
      try {
        const [image, metadata] = await Promise.all([
          loadBatchImage(file),
          (file.type === 'image/jpeg' ? file.slice(0, 8 * 1024 * 1024) : file).arrayBuffer()
        ]);
        const exif = readPhotoExif(metadata);
        if (batchCancelled) break;
        const settings = typeof getBatchRenderSettings === 'function' ? getBatchRenderSettings(file) : null;
        draw(target, settings?.frame || state.template, { ...settings, preview: false, image, exif });
        const blob = await encodeBatchCanvas(target, format, quality);
        if (batchCancelled) break;
        total += blob.size;
        if (total > batchLimits.bytes) throw new Error('输出总大小超过 512 MB，请分批处理');
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const name = batchOutputName(file, extension, usedNames);
        entries.push({ name, blob, crc: crc32(bytes) });
      } catch (error) {
        if (error.message.includes('512 MB')) throw error;
        failures.push({ file, message: `${file.name}：${error.message || '处理失败'}` });
      }
    }
    if (batchCancelled) { $('batchStatus').textContent = '已取消批量处理，没有导出文件。'; return; }
    failedBatchFiles = failures.map(failure => failure.file);
    $('retryBatch').hidden = !failedBatchFiles.length;
    if (!entries.length) { $('batchStatus').textContent = `没有可导出的照片。${failures.map(failure => failure.message).join('；')}`; return; }
    const zip = createZip(entries);
    const url = URL.createObjectURL(zip);
    const link = document.createElement('a'); link.href = url; link.download = '留白_批量处理.zip';
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    $('batchStatus').textContent = `已导出 ${entries.length} 张照片。${failures.length ? ` ${failures.length} 张失败：${failures.map(failure => failure.message).join('；')}` : '请查看浏览器的下载记录。'}${files !== batchFiles ? ' 本次 ZIP 仅包含重试成功的照片。' : ''}`;
  } catch (error) {
    $('batchStatus').textContent = `批量处理失败：${error.message || '请重试'}。没有导出文件。`;
  } finally {
    target.width = target.height = 1;
    backgroundCache = null;
    setBatchBusy(false, savedControls);
  }
}
$('exportBatch').addEventListener('click', () => typeof openBatchPreflight === 'function' ? openBatchPreflight() : exportBatchFiles(batchFiles));
$('retryBatch').addEventListener('click', () => exportBatchFiles(failedBatchFiles));
