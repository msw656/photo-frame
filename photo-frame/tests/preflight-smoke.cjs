const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
class Element {
  constructor() { this.value = ''; this.checked = false; this.hidden = false; this.disabled = false; this.dataset = {}; this.events = {}; this.children = []; this.attributes = {}; }
  addEventListener(type, fn) { this.events[type] = fn; }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  replaceChildren() { this.children = []; }
  appendChild(child) { this.children.push(child); }
  append(...children) { this.children.push(...children); }
}
const els = {};
for (const m of html.matchAll(/id="([^"]+)"/g)) els[m[1]] = new Element();
for (const m of html.matchAll(/<input\b[^>]*\bid="([^"]+)"[^>]*>/g)) { els[m[1]].value = (m[0].match(/\bvalue="([^"]*)"/) || [])[1] || ''; els[m[1]].checked = /\bchecked\b/.test(m[0]); }
for (const m of html.matchAll(/<select\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)) els[m[1]].value = (m[2].match(/<option\b[^>]*\bvalue="([^"]*)"/) || [])[1] || '';
const filters = ['all','issues','adjusted'].map(value => { const e = new Element(); e.dataset.preflightFilter = value; return e; });
const document = { querySelectorAll(q) { return q === '[data-preflight-filter]' ? filters : []; }, createElement() { return new Element(); } };
const file = name => ({ name, type: 'image/jpeg', slice() { return this; }, async arrayBuffer() { return new ArrayBuffer(1); } });
const a = file('a.jpg'), b = file('b.jpg');
const globalValues = Object.fromEntries(['marginLeft','marginRight','marginTop','marginBottom','aspect','outputSize','textLayout','title','subtitle','signature','titleScale','cameraScale','subtitleScale','settingsScale','signatureSize','fontSize','textFont','signatureFont'].map(id => [id, els[id].value]));
Object.assign(globalValues, { marginLeft:'6', marginRight:'6', marginTop:'6', marginBottom:'12', aspect:'0', outputSize:'1200', textLayout:'center', title:'测试', subtitle:'', signature:'', titleScale:'100', cameraScale:'100', subtitleScale:'100', settingsScale:'100', signatureSize:'100', fontSize:'100', textFont:'sans', signatureFont:'sans' });
let exported = null, draws = 0;
const scope = { document, $: id => els[id], batchFiles:[a,b], batchBusy:false, state:{template:'classic'}, customFontData:null, setTimeout,
  loadBatchImage: async () => ({ naturalWidth:1200, naturalHeight:800 }), readPhotoExif: () => ({}),
  getBatchRenderSettings: f => ({ frame:'classic', values:{...globalValues, ...(f === b ? { marginBottom:'0' } : {})}, checks:{showTitle:true,showSubtitle:false,showSignature:false,showCamera:true,showSettings:true} }),
  isBatchPhotoAdjusted: f => f === b, draw() { draws++; }, selectBatchPhoto() {}, exportBatchFiles(files) { exported = files; } };
vm.createContext(scope);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../preflight.js'), 'utf8'), scope);
(async () => {
  await scope.openBatchPreflight();
  assert.equal(draws, 2); assert.equal(els.confirmBatchExport.disabled, false);
  assert(els.preflightSummary.textContent.includes('2 张'));
  const results = vm.runInContext('preflightResults', scope);
  assert(results[0].issues.includes('缺少相机型号'));
  assert(results[1].issues.some(issue => issue.includes('文字可能偏小')));
  assert(results[0].width > 0 && results[0].height > 0);
  const signatureOnly = scope.inspectBatchPhoto({ naturalWidth:1200, naturalHeight:800 }, {}, { values:{...globalValues, textLayout:'signature', signature:'山河', signatureFont:'signatureElegant'}, checks:{showTitle:true,showSignature:true,showCamera:true,showSettings:true} });
  assert(!signatureOnly.issues.includes('缺少相机型号'), 'hidden camera information is not treated as missing');
  assert(signatureOnly.issues.some(issue => issue.includes('字体依赖本机')));
  filters[2].events.click(); assert.equal(els.preflightList.children.length, 1, 'adjusted filter finds one photo');
  els.confirmBatchExport.events.click(); assert.equal(exported.length, 2, 'filter never changes export scope');
  await scope.openBatchPreflight(); scope.invalidateBatchPreflight();
  assert.equal(els.confirmBatchExport.disabled, true, 'changes invalidate an old check');
  els.confirmBatchExport.events.click(); assert.equal(exported.length, 2);
  console.log('Batch preflight, per-photo checks, filters, full export and invalidation passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
