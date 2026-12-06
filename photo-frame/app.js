'use strict';

const $ = id => document.getElementById(id);
const canvas = $('preview');
const context = canvas.getContext('2d');
const input = $('fileInput');
const state = { image: null, filename: '', template: 'blur', color: 'auto', exif: {} };
const frameStyles = {
  blur: { marginLeft: '7', marginRight: '7', marginTop: '7', marginBottom: '20', radius: '2', shadow: '24', blurAmount: '24', textLayout: 'center', textFont: 'sans', titlePosition: 'center', subtitlePosition: 'center', signaturePosition: 'right' },
  mist: { marginLeft: '8', marginRight: '8', marginTop: '8', marginBottom: '20', radius: '2', shadow: '18', blurAmount: '30', textLayout: 'center', titlePosition: 'center', subtitlePosition: 'center', signaturePosition: 'right' },
  gradient: { marginLeft: '7', marginRight: '7', marginTop: '7', marginBottom: '18', radius: '2', shadow: '25', textLayout: 'split', titlePosition: 'left', subtitlePosition: 'left', signaturePosition: 'right' },
  classic: { marginLeft: '6', marginRight: '6', marginTop: '6', marginBottom: '18', radius: '0', shadow: '0', textLayout: 'split', textFont: 'sans', titlePosition: 'left', subtitlePosition: 'left', signaturePosition: 'right' },
  dark: { marginLeft: '6', marginRight: '6', marginTop: '6', marginBottom: '18', radius: '0', shadow: '16', textLayout: 'split', titlePosition: 'left', subtitlePosition: 'left', signaturePosition: 'right' },
  polaroid: { marginLeft: '5', marginRight: '5', marginTop: '5', marginBottom: '25', radius: '0', shadow: '14', textLayout: 'center', titlePosition: 'center', subtitlePosition: 'center', signaturePosition: 'center' },
  gallery: { marginLeft: '9', marginRight: '9', marginTop: '9', marginBottom: '22', radius: '0', shadow: '6', textLayout: 'split', titlePosition: 'left', subtitlePosition: 'left', signaturePosition: 'right' },
  film: { marginLeft: '7', marginRight: '7', marginTop: '7', marginBottom: '19', radius: '1', shadow: '20', textLayout: 'center', titlePosition: 'center', subtitlePosition: 'center', signaturePosition: 'right' },
  postcard: { marginLeft: '6', marginRight: '6', marginTop: '6', marginBottom: '28', radius: '0', shadow: '8', textLayout: 'magazine', textFont: 'serif', titlePosition: 'left', subtitlePosition: 'left', signaturePosition: 'right' },
  custom: { marginLeft: '7', marginRight: '7', marginTop: '7', marginBottom: '18', radius: '1', shadow: '16', textLayout: 'center', titlePosition: 'center', subtitlePosition: 'center', signaturePosition: 'right' }
};
const fonts = {
  sans: '"Microsoft YaHei", "PingFang SC", sans-serif',
  serif: '"Songti SC", SimSun, serif',
  kai: 'KaiTi, STKaiti, serif',
  georgia: 'Georgia, "Songti SC", SimSun, serif',
  script: '"Segoe Script", "Brush Script MT", cursive',
  signatureElegant: '"Edwardian Script ITC", "Segoe Script", cursive',
  signatureFlowing: '"Kunstler Script", "Segoe Script", cursive',
  signatureLight: '"Vladimir Script", "Segoe Script", cursive',
  signatureCasual: '"Bradley Hand ITC", "Segoe Script", cursive',
  signatureClassic: '"Lucida Handwriting", "Segoe Script", cursive',
  handwriting: '"Segoe Script", "STXingkai", "华文行楷", KaiTi, cursive',
  pingfang: '"PingFang SC", "Microsoft YaHei", sans-serif',
  xiaozhuan: '"方正小篆体", "方正小篆", "FZXiaoZhuanTi-S13S", KaiTi, serif',
  shoujin: '"瘦金体", "方正瘦金书简体", "FZShouJinShu-S10S", KaiTi, serif',
  custom: '"Liubai Custom Font", KaiTi, serif'
};
let backgroundCache = null;
const photoColors = new WeakMap();
let customFont = null;
let customFontData = null;
let customFontRevision = 0;
let messageTimer;
let loadVersion = 0;

function notify(text) {
  $('message').textContent = text;
  $('message').classList.add('show');
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => $('message').classList.remove('show'), 3500);
}

function loadFile(file) {
  if (!file) return;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    notify('请选择 JPG、PNG 或 WebP 格式的图片');
    return;
  }
  const version = ++loadVersion;
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => {
    URL.revokeObjectURL(url);
    if (version !== loadVersion) return;
    if (!image.naturalWidth || !image.naturalHeight) { notify('无法读取这张图片，请更换图片'); return; }
    state.image = image;
    if (typeof syncBatchSelection === 'function') syncBatchSelection(file);
    backgroundCache = null;
    state.filename = file.name.replace(/\.[^.]+$/, '') || '照片';
    $('exportName').value = `${state.filename}_留白`;
    if (typeof editorRefreshExportName === 'function') editorRefreshExportName();
    state.exif = {};
    $('exifStatus').textContent = '正在读取拍摄信息…';
    $('insertCamera').disabled = true;
    $('insertSettings').disabled = true;
    const metadataSource = file.type === 'image/jpeg' ? file.slice(0, 8 * 1024 * 1024) : file;
    metadataSource.arrayBuffer().then(buffer => {
      if (version !== loadVersion) return;
      state.exif = readPhotoExif(buffer);
      const { camera, settings } = state.exif;
      $('exifStatus').textContent = [camera, settings].filter(Boolean).join(' / ') || '未找到相机型号或拍摄参数，可手动填写。';
      $('insertCamera').disabled = !camera;
      $('insertSettings').disabled = !settings;
      draw();
      drawTemplatePreviews();
      if (!$('panel-saved').hidden && typeof refreshSelectedPresetPreview === 'function') refreshSelectedPresetPreview();
    }).catch(() => { if (version === loadVersion) $('exifStatus').textContent = '无法读取拍摄信息，可手动填写。'; });
    $('fileInfo').textContent = file.name;
    $('dimensions').textContent = `${image.naturalWidth} × ${image.naturalHeight} px`;
    $('emptyState').hidden = true;
    canvas.hidden = false;
    $('compareOriginal').disabled = false;
    showOriginal(false);
    document.querySelector('.preview-panel').classList.add('has-image');
    $('export').disabled = false;
    $('sampleBackground').disabled = false;
    if (typeof refreshStage3Cards === 'function') refreshStage3Cards();
    draw();
    drawTemplatePreviews();
    if (!$('panel-saved').hidden && typeof refreshSelectedPresetPreview === 'function') refreshSelectedPresetPreview();
  };
  image.onerror = () => { URL.revokeObjectURL(url); if (version === loadVersion) notify('图片读取失败，请尝试其他图片'); };
  image.src = url;
}

function drawText(context, text, x, y, maxWidth, fontSize, weight, color, align = 'left', font = 'sans', opacity = 1) {
  if (!text) return;
  context.save();
  context.globalAlpha = opacity;
  context.font = `${weight} ${Math.round(fontSize)}px ${fonts[font] || fonts.sans}`;
  context.fillStyle = color;
  context.textAlign = align;
  context.textBaseline = 'middle';
  context.fillText(text, x, y, Math.max(1, maxWidth));
  context.restore();
}

function roundedPath(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function drawBlurBackground(context, image, width, height, amount) {
  const ratio = width / height;
  const maxDimension = Math.min(900, Math.max(width, height));
  const smallWidth = Math.max(1, Math.round(maxDimension * Math.min(1, ratio)));
  const smallHeight = Math.max(1, Math.round(maxDimension * Math.min(1, 1 / ratio)));
  const blurSize = amount * maxDimension / 900;
  const key = `${smallWidth}:${smallHeight}:${blurSize}`;
  if (!backgroundCache || backgroundCache.key !== key || backgroundCache.image !== image) {
    const layer = document.createElement('canvas');
    layer.width = smallWidth;
    layer.height = smallHeight;
    const ctx = layer.getContext('2d');
    const factor = Math.max(smallWidth / image.naturalWidth, smallHeight / image.naturalHeight) * 1.25;
    const imageWidth = image.naturalWidth * factor;
    const imageHeight = image.naturalHeight * factor;
    ctx.filter = `blur(${blurSize}px)`;
    ctx.drawImage(image, (smallWidth - imageWidth) / 2, (smallHeight - imageHeight) / 2, imageWidth, imageHeight);
    backgroundCache = { key, layer, image };
  }
  context.drawImage(backgroundCache.layer, 0, 0, width, height);
}

function draw(target = canvas, styleName = state.template, options = {}) {
  if (target === canvas && !options.values && typeof getActiveBatchPreviewSettings === 'function') {
    const activeSettings = getActiveBatchPreviewSettings();
    if (activeSettings) { options = { ...options, ...activeSettings }; styleName = activeSettings.frame; }
  }
  const image = options.image || state.image;
  if (!image) return;
  const context = target.getContext('2d');
  const previewingStyle = options.preview !== undefined ? options.preview : target !== canvas;
  const style = previewingStyle ? frameStyles[styleName] : null;
  const value = id => options.values && Object.hasOwn(options.values, id) ? options.values[id] : style && style[id] !== undefined ? style[id] : $(id).value;
  const checked = id => options.checks && Object.hasOwn(options.checks, id) ? options.checks[id] : $(id).checked;
  const w = image.naturalWidth;
  const h = image.naturalHeight;
  const type = styleName;
  const shortSide = Math.min(w, h);
  const rawLeft = shortSide * Number(value('marginLeft')) / 100;
  const rawRight = shortSide * Number(value('marginRight')) / 100;
  const rawTop = shortSide * Number(value('marginTop')) / 100;
  const rawBottom = shortSide * Number(value('marginBottom')) / 100;
  let frameW = w + rawLeft + rawRight;
  let frameH = h + rawTop + rawBottom;
  const ratio = Number(value('aspect'));
  if (ratio > 0) {
    if (frameW / frameH < ratio) frameW = frameH * ratio;
    else frameH = frameW / ratio;
  }
  const maxSide = Math.max(frameW, frameH);
  const requestedSize = options.outputSize || (previewingStyle ? 240 : Number(value('outputSize')));
  const scale = requestedSize > 0 ? requestedSize / maxSide : Math.min(1, 6000 / maxSide);
  const photoW = w * scale;
  const photoH = h * scale;
  const edge = Math.max(1, shortSide * scale * 0.04);
  const bottom = rawBottom * scale;
  target.width = Math.max(1, Math.round(frameW * scale));
  target.height = Math.max(1, Math.round(frameH * scale));
  const photoX = (target.width - (w + rawLeft + rawRight) * scale) / 2 + rawLeft * scale;
  const photoY = (target.height - (h + rawTop + rawBottom) * scale) / 2 + rawTop * scale;
  if (target === canvas) {
    $('outputDimensions').textContent = `导出尺寸：${target.width} × ${target.height} px（完整保留照片，通过扩展背景适配比例）`;
    $('outputWarning').textContent = scale > 1.001 ? `照片将放大约 ${scale.toFixed(2)} 倍，放大不会增加原图细节。` : scale < 0.999 ? '照片将在导出时缩小；接近原图尺寸模式的输出长边最多为 6000 px。' : '当前照片按原始像素大小绘制，边框会增加画面尺寸。';
    updateExportSummary();
  }
  const isBlur = type === 'blur' || type === 'mist';
  const baseColor = type === 'custom' && value('bgMode') === 'photo-auto' ? adjustPhotoColor(getPhotoAverageColor(image) || value('bgColor'), value('autoTone')) : value('bgColor');
  if (isBlur) {
    drawBlurBackground(context, image, target.width, target.height, Number(value('blurAmount')));
    context.fillStyle = type === 'blur' ? 'rgba(13, 18, 17, .45)' : 'rgba(248, 244, 236, .55)';
  } else if (type === 'gradient' || (type === 'custom' && value('bgMode') === 'gradient')) {
    const gradient = context.createLinearGradient(0, 0, target.width, target.height);
    gradient.addColorStop(0, type === 'custom' ? value('bgColor') : '#424b50');
    if (type !== 'custom') gradient.addColorStop(0.52, '#283336');
    gradient.addColorStop(1, type === 'custom' ? value('bgColorEnd') : '#776052');
    context.fillStyle = gradient;
  } else {
    context.fillStyle = type === 'custom' ? baseColor : type === 'dark' ? '#252724' : type === 'film' ? '#342c28' : type === 'gallery' ? '#e9e8e3' : type === 'postcard' ? '#f6efdf' : type === 'polaroid' ? '#f8f4eb' : '#ffffff';
  }
  context.fillRect(0, 0, target.width, target.height);
  const radius = Math.min(photoW, photoH) * Number(value('radius')) / 100;
  const shadow = Number(value('shadow')) / 100;
  if (shadow) {
    context.save();
    context.shadowColor = `rgba(0,0,0,${shadow})`;
    context.shadowBlur = Math.max(1, edge * 0.7);
    context.shadowOffsetY = edge * 0.2;
    context.fillStyle = '#222';
    roundedPath(context, photoX, photoY, photoW, photoH, radius);
    context.fill();
    context.restore();
  }
  context.save();
  roundedPath(context, photoX, photoY, photoW, photoH, radius);
  context.clip();
  context.drawImage(image, photoX, photoY, photoW, photoH);
  context.restore();
  const backgroundBrightness = type === 'custom' ? (colorBrightness(baseColor) + (value('bgMode') === 'gradient' ? colorBrightness(value('bgColorEnd')) : colorBrightness(baseColor))) / 2 : 255;
  const defaultColor = ['dark', 'blur', 'gradient', 'film'].includes(type) || (type === 'custom' && backgroundBrightness < 145) ? '#f4f3ee' : '#292b28';
  const selectedColor = options.color || state.color;
  const color = previewingStyle || selectedColor === 'auto' ? defaultColor : selectedColor;
  const lineColor = id => value(id) === 'auto' ? color : value(id);
  const title = checked('showTitle') ? value('title').trim() : '';
  const subtitle = checked('showSubtitle') ? value('subtitle').trim() : '';
  const signature = checked('showSignature') ? value('signature').trim() : '';
  const exif = options.exif || state.exif;
  const fontScale = Number(value('fontSize')) / 100;
  const layout = value('textLayout');
  const lines = [
    { text: title, kind: 'title', position: value('titlePosition'), font: value('textFont'), size: (layout === 'magazine' ? 0.044 : 0.034) * Number(value('titleScale')) / 100, color: lineColor('titleColor'), opacity: Number(value('titleOpacity')) / 100, weight: '600' },
    { text: checked('showCamera') ? exif.camera || '' : '', position: value('titlePosition'), font: value('textFont'), size: 0.029 * Number(value('cameraScale')) / 100, color: lineColor('cameraColor'), opacity: Number(value('cameraOpacity')) / 100, weight: '600' },
    { text: subtitle, position: value('subtitlePosition'), font: value('textFont'), size: 0.024 * Number(value('subtitleScale')) / 100, color: lineColor('subtitleColor'), opacity: Number(value('subtitleOpacity')) / 100, weight: '400' },
    { text: checked('showSettings') ? exif.settings || '' : '', position: value('subtitlePosition'), font: value('textFont'), size: 0.022 * Number(value('settingsScale')) / 100, color: lineColor('settingsColor'), opacity: Number(value('settingsOpacity')) / 100, weight: '400' }
  ].filter(line => line.text);
  const signatureLine = { text: signature, kind: 'signature', position: value('signaturePosition'), font: value('signatureFont'), size: 0.026 * Number(value('signatureSize')) / 100, color: lineColor('signatureColor'), opacity: Number(value('signatureOpacity')) / 100, weight: '400' };
  if (layout === 'signature') lines.length = 0;
  if (signature && !['split', 'overlay'].includes(layout)) lines.push(signatureLine);
  lines.forEach((line, index) => {
    const position = layout === 'center' ? 'center' : layout === 'split' ? 'left' : layout === 'magazine' ? (line.kind === 'signature' ? 'right' : 'left') : line.position;
    const x = position === 'left' ? photoX : position === 'center' ? photoX + photoW / 2 : photoX + photoW;
    const y = photoY + photoH + bottom * (index + 1) / (lines.length + 1);
    const size = Math.max(1, Math.min(Math.min(photoW, photoH) * line.size * fontScale, bottom / (lines.length + 1) * 0.7));
    drawText(context, line.text, x, y, layout === 'split' && signature ? photoW * 0.62 : photoW, size, line.weight, line.color, position, line.font, line.opacity);
  });
  if (signature && layout === 'split') {
    const y = photoY + photoH + (lines.length ? bottom / (lines.length + 1) : bottom / 2);
    const size = Math.max(1, Math.min(Math.min(photoW, photoH) * signatureLine.size * fontScale, bottom / (lines.length + 1) * 0.7));
    drawText(context, signature, photoX + photoW, y, photoW * 0.32, size, '400', signatureLine.color, 'right', signatureLine.font, signatureLine.opacity);
  }
  if (signature && layout === 'overlay') {
    const size = Math.max(1, Math.min(photoW, photoH) * signatureLine.size * fontScale);
    context.save(); context.shadowColor = 'rgba(0,0,0,.9)'; context.shadowBlur = size * 0.35;
    drawText(context, signature, photoX + photoW - edge * 0.45, photoY + photoH - edge * 0.65, photoW * 0.7, size, '400', value('signatureColor') === 'auto' ? '#fff' : signatureLine.color, 'right', signatureLine.font, signatureLine.opacity);
    context.restore();
  }
}

function getPhotoAverageColor(image) {
  if (photoColors.has(image)) return photoColors.get(image);
  try {
    const sample = document.createElement('canvas'); sample.width = sample.height = 32;
    const ctx = sample.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, 32, 32);
    const pixels = ctx.getImageData(0, 0, 32, 32).data;
    let red = 0, green = 0, blue = 0, alpha = 0;
    for (let i = 0; i < pixels.length; i += 4) { const weight = pixels[i + 3] / 255; red += pixels[i] * weight; green += pixels[i + 1] * weight; blue += pixels[i + 2] * weight; alpha += weight; }
    const color = alpha ? `#${[red, green, blue].map(channel => Math.round(channel / alpha).toString(16).padStart(2, '0')).join('')}` : null;
    photoColors.set(image, color);
    return color;
  } catch { return null; }
}

function colorBrightness(hex) {
  const rgb = /^#([a-f0-9]{6})$/i.exec(hex);
  if (!rgb) return 255;
  const n = parseInt(rgb[1], 16);
  return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000;
}

function adjustPhotoColor(hex, tone) {
  if (tone === 'original' || !/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const channels = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));
  const gray = channels[0] * 0.299 + channels[1] * 0.587 + channels[2] * 0.114;
  const saturation = tone === 'soft' ? 0.6 : 0.75;
  const mix = tone === 'dark' ? 0 : 255;
  const amount = tone === 'soft' ? 0.18 : tone === 'light' ? 0.5 : 0.35;
  return `#${channels.map(channel => Math.round((gray + (channel - gray) * saturation) * (1 - amount) + mix * amount).toString(16).padStart(2, '0')).join('')}`;
}

function updateExportSummary() {
  $('exportSummary').textContent = state.image ? `${$('format').value === 'image/png' ? 'PNG · 无损' : `JPG · 质量 ${$('quality').value}%`} · ${canvas.width} × ${canvas.height} px` : '选择照片后即可导出';
}

function syncControls() {
  ['marginLeft', 'marginRight', 'marginTop', 'marginBottom'].forEach(margin => { $(`${margin}Value`).textContent = `${$(margin).value}%`; });
  $('fontValue').textContent = `${$('fontSize').value}%`;
  const margins = ['marginLeft', 'marginRight', 'marginTop', 'marginBottom'].map(id => $(id).value);
  $('uniformMargin').value = margins[0];
  $('uniformMarginValue').textContent = margins.every(value => value === margins[0]) ? `${margins[0]}%` : '分别设置';
  $('signatureSizeValue').textContent = `${$('signatureSize').value}%`;
  $('textFontSample').style.fontFamily = fonts[$('textFont').value] || fonts.sans;
  $('signatureFontSample').style.fontFamily = fonts[$('signatureFont').value] || fonts.sans;
  $('textFontSample').textContent = $('title').value.trim() || '山河 · Moments';
  $('signatureFontSample').textContent = $('signature').value.trim() || '山河 · Signature';
  const signatureFontNotes = {
    handwriting: '中英文分别调用本机手写字体；未安装时会使用替代字体。',
    kai: '使用本机楷体或华文楷体；未安装时会使用替代字体。',
    xiaozhuan: '方正小篆需要在本机安装；未安装时会使用替代字体。',
    shoujin: '瘦金体需要在本机安装；未安装时会使用替代字体。',
    pingfang: 'PingFang SC 需要在本机安装；未安装时会使用替代字体。',
    script: '英文手写依赖本机 Segoe Script 或 Brush Script MT；未安装时会使用替代字体。',
    signatureElegant: '优雅连笔依赖本机 Edwardian Script ITC；未安装时会使用替代字体。',
    signatureFlowing: '流畅连笔依赖本机 Kunstler Script；未安装时会使用替代字体。',
    signatureLight: '灵动连笔依赖本机 Vladimir Script；未安装时会使用替代字体。',
    signatureCasual: '自然手写依赖本机 Bradley Hand ITC；未安装时会使用替代字体。',
    signatureClassic: '书信手写依赖本机 Lucida Handwriting；未安装时会使用替代字体。',
    custom: '使用当前导入的字体文件；是否支持中英文取决于字体本身。',
    sans: '使用本机黑体；不同设备可能显示略有差异。',
    serif: '使用本机衬线字体；不同设备可能显示略有差异。'
  };
  $('signatureFontNote').textContent = signatureFontNotes[$('signatureFont').value] || '字体依赖本机环境；未安装时会使用替代字体。';
  $('radiusValue').textContent = `${$('radius').value}%`;
  $('shadowValue').textContent = `${$('shadow').value}%`;
  $('blurValue').textContent = $('blurAmount').value;
  $('blurAmount').disabled = !['blur', 'mist'].includes(state.template);
  $('backgroundControls').hidden = state.template !== 'custom';
  $('bgEndLabel').hidden = $('bgMode').value !== 'gradient';
  $('autoToneLabel').hidden = $('bgMode').value !== 'photo-auto';
  $('bgColorLabel').hidden = $('bgMode').value === 'photo-auto';
  $('sampleBackground').hidden = $('bgMode').value === 'photo-auto';
  $('bgModeHint').textContent = $('bgMode').value === 'photo-auto' ? '每张照片分别计算平均色；取色失败时使用上次设置的背景颜色。' : '当前颜色会用于所有照片；如需分别取色，请选择“每张照片自动取色”。';
  if (typeof syncStage2Controls === 'function') syncStage2Controls();
  if (typeof syncStage3Controls === 'function') syncStage3Controls();
}

function applyFrameStyle(name) {
  state.template = name;
  Object.entries(frameStyles[name]).forEach(([id, value]) => { $(id).value = value; });
  state.color = 'auto';
  document.querySelectorAll('[data-color]').forEach(item => {
    const selected = item.dataset.color === 'auto';
    item.classList.toggle('active', selected);
    item.setAttribute('aria-pressed', selected);
  });
  document.querySelectorAll('[data-template]').forEach(item => {
    const selected = item.dataset.template === name;
    item.classList.toggle('active', selected);
    item.setAttribute('aria-pressed', selected);
  });
  syncControls();
  draw();
  if (typeof scheduleBatchPreviews === 'function') scheduleBatchPreviews();
}

function drawTemplatePreviews() {
  if (!state.image) return;
  document.querySelectorAll('[data-template]').forEach(button => {
    const thumb = button.querySelector('.thumb');
    let preview = thumb.querySelector('canvas');
    if (!preview) {
      preview = document.createElement('canvas');
      preview.setAttribute('aria-hidden', 'true');
      thumb.appendChild(preview);
    }
    draw(preview, button.dataset.template);
    thumb.classList.add('has-photo');
  });
  if (typeof scheduleTonePreviews === 'function') scheduleTonePreviews();
}

const tabs = [...document.querySelectorAll('[data-tab]')];
function selectTab(name) {
  tabs.forEach(tab => {
    const active = tab.dataset.tab === name;
    tab.setAttribute('aria-selected', active);
    tab.tabIndex = active ? 0 : -1;
    $(`panel-${tab.dataset.tab}`).hidden = !active;
  });
  document.querySelector('.editor-content').scrollTop = 0;
  if (name === 'saved' && typeof refreshSelectedPresetPreview === 'function') refreshSelectedPresetPreview();
}

function showOriginal(show) {
  const original = $('originalPreview');
  const visible = Boolean(show && state.image);
  if (visible) {
    const scale = Math.min(1, 1800 / Math.max(state.image.naturalWidth, state.image.naturalHeight));
    original.width = Math.max(1, Math.round(state.image.naturalWidth * scale));
    original.height = Math.max(1, Math.round(state.image.naturalHeight * scale));
    original.getContext('2d').drawImage(state.image, 0, 0, original.width, original.height);
  }
  original.hidden = !visible;
  canvas.hidden = visible || !state.image;
  $('compareOriginal').textContent = visible ? '返回相框' : '查看原图';
  $('compareOriginal').setAttribute('aria-pressed', visible);
}
const compareButton = $('compareOriginal');
const compareHoldDuration = 250;
let comparePointer = null;
let compareKeyboard = null;
let suppressCompareClick = false;
compareButton.addEventListener('pointerdown', event => {
  if (!state.image || (event.button !== undefined && event.button !== 0)) return;
  suppressCompareClick = false;
  comparePointer = { id: event.pointerId, started: Date.now(), previous: compareButton.getAttribute('aria-pressed') === 'true' };
  try { if (compareButton.setPointerCapture) compareButton.setPointerCapture(event.pointerId); } catch { /* Capture may be unavailable. */ }
  showOriginal(true);
});
compareButton.addEventListener('pointerup', event => {
  if (!comparePointer || comparePointer.id !== event.pointerId) return;
  const gesture = comparePointer; comparePointer = null;
  showOriginal(gesture.previous);
  suppressCompareClick = Date.now() - gesture.started >= compareHoldDuration;
  if (suppressCompareClick) setTimeout(() => { suppressCompareClick = false; }, 0);
});
function cancelComparePointer() {
  if (!comparePointer) return;
  const previous = comparePointer.previous; comparePointer = null;
  showOriginal(previous);
  suppressCompareClick = true;
  setTimeout(() => { suppressCompareClick = false; }, 0);
}
compareButton.addEventListener('pointercancel', cancelComparePointer);
compareButton.addEventListener('lostpointercapture', cancelComparePointer);
compareButton.addEventListener('contextmenu', event => event.preventDefault());
compareButton.addEventListener('click', () => {
  if (suppressCompareClick) { suppressCompareClick = false; return; }
  showOriginal(compareButton.getAttribute('aria-pressed') !== 'true');
});
compareButton.addEventListener('keydown', event => {
  if (!state.image || ![' ', 'Enter'].includes(event.key)) return;
  event.preventDefault();
  if (compareKeyboard) return;
  suppressCompareClick = false;
  compareKeyboard = { key: event.key, started: Date.now(), previous: compareButton.getAttribute('aria-pressed') === 'true' };
  showOriginal(true);
});
compareButton.addEventListener('keyup', event => {
  if (!compareKeyboard || compareKeyboard.key !== event.key) return;
  event.preventDefault();
  const gesture = compareKeyboard; compareKeyboard = null;
  showOriginal(Date.now() - gesture.started >= compareHoldDuration ? gesture.previous : !gesture.previous);
});
compareButton.addEventListener('blur', () => {
  cancelComparePointer();
  if (compareKeyboard) { const previous = compareKeyboard.previous; compareKeyboard = null; showOriginal(previous); }
});
$('previewBackground').addEventListener('click', () => {
  const active = $('previewBackground').getAttribute('aria-pressed') !== 'true';
  $('previewBackground').setAttribute('aria-pressed', active);
  $('previewBackground').querySelector('span').textContent = active ? '浅色底' : '深色底';
  $('dropzone').classList.toggle('dark-background', active);
});
tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => selectTab(tab.dataset.tab));
  tab.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    selectTab(tabs[next].dataset.tab);
    tabs[next].focus();
  });
});

document.querySelectorAll('[data-open]').forEach(button => button.addEventListener('click', () => input.click()));
input.addEventListener('change', () => { loadFile(input.files[0]); input.value = ''; });
const dropzone = $('dropzone');
['dragenter', 'dragover'].forEach(event => dropzone.addEventListener(event, e => { e.preventDefault(); dropzone.classList.add('dragging'); }));
['dragleave', 'drop'].forEach(event => dropzone.addEventListener(event, e => { e.preventDefault(); dropzone.classList.remove('dragging'); }));
dropzone.addEventListener('drop', e => loadFile(e.dataTransfer.files[0]));
document.querySelectorAll('[data-template]').forEach(button => button.addEventListener('click', () => applyFrameStyle(button.dataset.template)));
document.querySelectorAll('[data-color]').forEach(button => button.addEventListener('click', () => {
  state.color = button.dataset.color;
  document.querySelectorAll('[data-color]').forEach(item => { const selected = item === button; item.classList.toggle('active', selected); item.setAttribute('aria-pressed', selected); });
  draw();
  if (typeof scheduleBatchPreviews === 'function') scheduleBatchPreviews();
}));
async function loadCustomFont(buffer, name) {
  const font = new FontFace('Liubai Custom Font', buffer);
  await font.load();
  if (customFont) document.fonts.delete(customFont);
  document.fonts.add(font);
  customFont = font;
  customFontData = { name, buffer };
  customFontRevision++;
  ['textFont', 'signatureFont'].forEach(id => {
    const option = $(id).querySelector('option[value="custom"]');
    option.disabled = false;
    option.textContent = `已导入：${name}`;
  });
  $('fontStatus').textContent = `已加载 ${name}。可在字体列表中选择；单独导入的字体刷新后需重新导入，保存模板可同时保存所选字体。`;
  syncControls();
  draw();
  drawTemplatePreviews();
  if (typeof refreshStage3Cards === 'function') refreshStage3Cards();
  if (typeof scheduleBatchPreviews === 'function') scheduleBatchPreviews();
  if (typeof editorChanged === 'function') editorChanged();
}
$('fontFile').addEventListener('change', async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  if (!/\.(ttf|otf|woff2?)$/i.test(file.name) || file.size > 50 * 1024 * 1024) {
    $('fontStatus').textContent = '请选择 50 MB 以内的 TTF、OTF、WOFF 或 WOFF2 字体文件。';
    return;
  }
  try {
    $('fontStatus').textContent = '正在加载字体…';
    await loadCustomFont(await file.arrayBuffer(), file.name);
  } catch {
    $('fontStatus').textContent = '字体加载失败，请确认文件格式有效并尝试其他字体。';
  }
});
['title', 'subtitle', 'signature', 'titlePosition', 'subtitlePosition', 'signaturePosition', 'textFont', 'signatureFont', 'textLayout', 'showCamera', 'showSettings', 'showTitle', 'showSubtitle', 'showSignature', 'marginLeft', 'marginRight', 'marginTop', 'marginBottom', 'fontSize', 'signatureSize', 'titleScale', 'cameraScale', 'subtitleScale', 'settingsScale', 'titleColor', 'cameraColor', 'subtitleColor', 'settingsColor', 'signatureColor', 'titleOpacity', 'cameraOpacity', 'subtitleOpacity', 'settingsOpacity', 'signatureOpacity', 'radius', 'shadow', 'blurAmount', 'aspect', 'outputSize', 'bgMode', 'bgColor', 'bgColorEnd', 'autoTone'].forEach(id => $(id).addEventListener('input', () => {
  if (['showCamera', 'showSettings', 'showTitle', 'showSubtitle', 'showSignature', 'textLayout'].includes(id)) $('infoMode').value = 'custom';
  syncControls();
  draw();
  if (['title', 'subtitle', 'signature', 'textFont', 'signatureFont', 'textLayout', 'showCamera', 'showSettings', 'showTitle', 'showSubtitle', 'showSignature', 'fontSize', 'signatureSize', 'titleScale', 'cameraScale', 'subtitleScale', 'settingsScale', 'titleColor', 'cameraColor', 'subtitleColor', 'settingsColor', 'signatureColor', 'titleOpacity', 'cameraOpacity', 'subtitleOpacity', 'settingsOpacity', 'signatureOpacity', 'aspect', 'bgMode', 'bgColor', 'bgColorEnd', 'autoTone'].includes(id)) drawTemplatePreviews();
  if (typeof scheduleBatchPreviews === 'function') scheduleBatchPreviews();
}));
$('infoMode').addEventListener('input', () => {
  const mode = $('infoMode').value;
  if (mode === 'custom') return;
  const camera = mode === 'photo';
  const titles = mode === 'art';
  $('showCamera').checked = camera;
  $('showSettings').checked = camera;
  $('showTitle').checked = titles;
  $('showSubtitle').checked = titles;
  $('showSignature').checked = true;
  $('textLayout').value = camera ? 'split' : titles ? 'magazine' : 'center';
  syncControls(); draw(); drawTemplatePreviews();
  if (typeof scheduleBatchPreviews === 'function') scheduleBatchPreviews();
});
$('uniformMargin').addEventListener('input', () => {
  ['marginLeft', 'marginRight', 'marginTop', 'marginBottom'].forEach(id => { $(id).value = $('uniformMargin').value; });
  $('marginLeft').dispatchEvent(new Event('input'));
});
$('sampleBackground').addEventListener('click', () => {
  if (!state.image) return;
  const color = getPhotoAverageColor(state.image);
  if (color) {
    $('bgColor').value = color;
    $('bgColor').dispatchEvent(new Event('input'));
    notify('已提取照片的平均颜色');
  } else { notify('无法从这张照片提取颜色'); }
});
[['insertCamera', 'camera', 'title'], ['insertSettings', 'settings', 'subtitle']].forEach(([button, field, target]) => $(button).addEventListener('click', () => {
  if (!state.exif[field]) return;
  $(target).value = state.exif[field];
  $(field === 'camera' ? 'showCamera' : 'showSettings').checked = false;
  $(target === 'title' ? 'showTitle' : 'showSubtitle').checked = true;
  $('infoMode').value = 'custom';
  draw();
  drawTemplatePreviews();
  if (typeof scheduleBatchPreviews === 'function') scheduleBatchPreviews();
}));
function updateQuality() {
  const isJpeg = $('format').value === 'image/jpeg';
  $('quality').disabled = !isJpeg;
  $('qualityPreset').disabled = !isJpeg;
  $('qualityValue').textContent = `${$('quality').value}%`;
  $('qualityPreset').value = ['82', '94'].includes($('quality').value) ? $('quality').value : 'custom';
  $('qualityHint').textContent = isJpeg ? '数值越高通常越清晰，文件也越大。' : 'PNG 使用无损压缩，不受质量滑块影响。';
  updateExportSummary();
}
$('quality').addEventListener('input', updateQuality);
$('qualityPreset').addEventListener('change', () => {
  if ($('qualityPreset').value === 'custom') return;
  $('quality').value = $('qualityPreset').value;
  updateQuality();
});
$('format').addEventListener('change', updateQuality);
applyFrameStyle('blur');
$('export').addEventListener('click', () => {
  if (!state.image) return;
  const format = $('format').value;
  try {
    canvas.toBlob(blob => {
      if (!blob) { notify('导出失败，请尝试尺寸较小的照片'); return; }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const name = ($('exportName').value.trim() || `${state.filename}_留白`).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/[. ]+$/, '') || '留白';
      link.download = `${name}.${format === 'image/png' ? 'png' : 'jpg'}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      notify('图片已导出，请查看浏览器的下载记录');
    }, format, Number($('quality').value) / 100);
  } catch (error) { notify('导出失败，请尝试尺寸较小的照片'); }
});
