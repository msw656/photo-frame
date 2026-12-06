'use strict';

const diagnosticStatus = document.getElementById('diagnosticStatus');
const diagnosticResults = document.getElementById('diagnosticResults');

function diagnosticBlob(canvas, type) {
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error(`${type} 编码失败`)), type, 0.94));
}
function diagnosticImage(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('生成的图片无法打开')); };
    image.src = url;
  });
}
function jpegWithExif(jpeg) {
  const model = new TextEncoder().encode('NIKON D750\0');
  const tiff = new Uint8Array(26 + model.length);
  const t = new DataView(tiff.buffer);
  tiff.set([0x49, 0x49], 0); t.setUint16(2, 42, true); t.setUint32(4, 8, true); t.setUint16(8, 1, true);
  t.setUint16(10, 0x0110, true); t.setUint16(12, 2, true); t.setUint32(14, model.length, true); t.setUint32(18, 26, true); tiff.set(model, 26);
  const exifHeader = new Uint8Array([0x45, 0x78, 0x69, 0x66, 0, 0]);
  const segment = new Uint8Array(4 + exifHeader.length + tiff.length);
  segment.set([0xff, 0xe1], 0); new DataView(segment.buffer).setUint16(2, segment.length - 2, false);
  segment.set(exifHeader, 4); segment.set(tiff, 4 + exifHeader.length);
  return new Blob([jpeg.slice(0, 2), segment, jpeg.slice(2)], { type: 'image/jpeg' });
}
function diagnosticResult(text, ok) {
  const item = document.createElement('li');
  item.textContent = `${ok ? '通过' : '未通过'}：${text}`;
  item.className = ok ? 'diagnostic-pass' : 'diagnostic-fail';
  diagnosticResults.appendChild(item);
}
document.getElementById('runDiagnostic').addEventListener('click', async event => {
  event.currentTarget.disabled = true;
  diagnosticResults.replaceChildren();
  diagnosticStatus.textContent = '正在检查浏览器的图片编码能力…';
  let passed = true;
  try {
    const source = document.createElement('canvas'); source.width = 24; source.height = 16;
    const sourceContext = source.getContext('2d'); sourceContext.fillStyle = '#d43a32'; sourceContext.fillRect(0, 0, 24, 16);
    const withExif = jpegWithExif(await diagnosticBlob(source, 'image/jpeg'));
    const originalExif = readPhotoExif(await withExif.arrayBuffer());
    const exifReadable = originalExif.camera === 'NIKON D750';
    diagnosticResult('测试原图中的相机型号可以读取', exifReadable); passed &&= exifReadable;
    const image = await diagnosticImage(withExif);
    for (const [label, type] of [['JPG', 'image/jpeg'], ['PNG', 'image/png']]) {
      const result = document.createElement('canvas'); result.width = 36; result.height = 24;
      result.getContext('2d').drawImage(image, 0, 0, 36, 24);
      const blob = await diagnosticBlob(result, type);
      const decoded = await diagnosticImage(blob);
      const correctSize = blob.type === type && decoded.naturalWidth === 36 && decoded.naturalHeight === 24;
      diagnosticResult(`${label} 格式及输出尺寸 36 × 24`, correctSize); passed &&= correctSize;
      const check = document.createElement('canvas'); check.width = 36; check.height = 24;
      const checkContext = check.getContext('2d'); checkContext.drawImage(decoded, 0, 0);
      const pixel = checkContext.getImageData(12, 12, 1, 1).data;
      const colorCorrect = pixel[0] > 150 && pixel[1] < 100 && pixel[2] < 100;
      diagnosticResult(`${label} 画面颜色保持正常`, colorCorrect); passed &&= colorCorrect;
      const metadata = readPhotoExif(await blob.arrayBuffer());
      const noExif = !metadata.camera && !metadata.settings;
      diagnosticResult(`${label} 重新编码后没有读取到原图相机 EXIF`, noExif); passed &&= noExif;
    }
    diagnosticStatus.textContent = passed ? '浏览器导出自检通过。' : '部分项目未通过，请保留结果以便排查。';
  } catch (error) { diagnosticResult(error.message || '浏览器不支持测试功能', false); diagnosticStatus.textContent = '自检未完成，请保留结果以便排查。'; }
  finally { event.currentTarget.disabled = false; }
});
