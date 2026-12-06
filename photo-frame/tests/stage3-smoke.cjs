const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
class Element {
  constructor() { this.value=''; this.textContent=''; this.style={}; this.dataset={}; this.events={}; this.attributes={}; this.children=[]; this.disabled=false; this.checked=false; }
  addEventListener(t,fn) { this.events[t]=fn; } setAttribute(k,v) { this.attributes[k]=String(v); }
  append(...items) { this.children.push(...items); } appendChild(item) { this.children.push(item); } replaceChildren() { this.children=[]; }
  dispatchEvent(e) { return this.events[e.type]?.(e); } click() { if(this.download) downloads.push(this.download); else return this.events.click?.(); } remove() {}
}
const els={}; for(const m of html.matchAll(/id="([^"]+)"/g)) els[m[1]]=new Element();
for(const m of html.matchAll(/<input\b[^>]*\bid="([^"]+)"[^>]*>/g)) { els[m[1]].value=(m[0].match(/\bvalue="([^"]*)"/)||[])[1]||''; els[m[1]].checked=/\bchecked\b/.test(m[0]); }
for(const m of html.matchAll(/<select\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)) els[m[1]].value=(m[2].match(/<option\b[^>]*\bvalue="([^"]*)"/)||[])[1]||'';
const curated=['archive','gallery','diary'].map(id => { const e=new Element(); e.dataset.curated=id; return e; });
const document={ createElement:()=>new Element(), body:{appendChild(){}}, querySelectorAll(q){ if(q==='[data-curated]')return curated; if(q==='[data-preset-card]')return els.presetCards.children.filter(e=>e.dataset.presetCard); return []; } };
const state={ template:'classic', color:'auto', image:null }, downloads=[]; let blobs=[], transactions=0;
const storeData=new Map([['同名',{name:'同名', frame:'classic', color:'auto', settings:{signatureFont:'sans'}, font:null}]]);
const scope={ document, state, $:id=>els[id], Event:class{constructor(type){this.type=type}}, Blob, URL:{createObjectURL(blob){blobs.push(blob);return 'blob:1'},revokeObjectURL(){}}, setTimeout(){}, fonts:{sans:'sans',serif:'serif',kai:'kai',handwriting:'handwriting',script:'script',signatureElegant:'elegant',signatureFlowing:'flowing',signatureCasual:'casual',custom:'custom'}, customFontData:null, frameStyles:{classic:{},gallery:{},postcard:{}}, photoSpecificFields:['title','subtitle','exportName'],
  applyFrameStyle(frame){state.template=frame}, beginEditorTransaction(){transactions++}, endEditorTransaction(){transactions++}, drawTemplatePreviews(){}, scheduleBatchPreviews(){}, updatePresetButtons(){},
  presetOperation:async(mode,fn)=>fn({getAll:()=>Array.from(storeData.values()),add:p=>{if(storeData.has(p.name))throw Error('duplicate');storeData.set(p.name,p);return p}}),
  refreshPresets:async()=>scope.renderPresetCards(Array.from(storeData.values())),
  bufferToBase64:b=>Buffer.from(b).toString('base64'),
  validateImportedPreset:d=>{if(!d.preset.name||!d.preset.settings)throw Error('invalid');let p=d.preset;return {...p,font:p.font?{name:p.font.name,buffer:Buffer.from(p.font.base64,'base64')}:null}} };
vm.createContext(scope); vm.runInContext(fs.readFileSync(path.join(__dirname,'../stage3.js'),'utf8'),scope);
(async()=>{
  els.title.value='原有标题';els.signature.value='山河';scope.syncStage3Controls();
  assert.equal(els.signatureCards.children[0].children[0].textContent,'山河');
  assert.equal(els.signatureCards.children.at(-1).disabled,true);
  curated[1].click();assert.equal(state.template,'gallery');assert.equal(els.title.value,'原有标题');assert.equal(transactions,2);assert.equal(els.marginBottom.value,'24');
  await scope.refreshStage3Cards();assert.equal(els.presetCards.children.length,1);
  els.presetCards.children[0].click();assert.equal(els.presetList.value,'同名');
  await els.backupPresets.events.click();assert.equal(downloads[0],'留白_模板备份.json');
  const backup=JSON.parse(await blobs[0].text());assert.equal(backup.presets.length,1);
  backup.presets.push({name:'新字体模板', frame:'classic', color:'auto',settings:{signatureFont:'custom'},font:{name:'test.woff',base64:Buffer.from('font').toString('base64')}});
  await els.restorePresets.events.change({target:{files:[{size:100,text:async()=>JSON.stringify(backup)}],value:'x'}});
  assert.equal(storeData.size,2);assert.equal(storeData.get('同名').settings.signatureFont,'sans');assert.equal(storeData.get('新字体模板').font.buffer.toString(),'font');
  assert(els.presetStatus.textContent.includes('1 个同名模板'));
  backup.presets.push({name:'',settings:{}});
  await els.restorePresets.events.change({target:{files:[{size:100,text:async()=>JSON.stringify(backup)}],value:'x'}});
  assert.equal(storeData.size,2,'invalid backup does not write any templates');
  console.log('Curated styles, signature comparison, preset cards and collision-safe backup passed');
})().catch(e=>{console.error(e);process.exitCode=1});
