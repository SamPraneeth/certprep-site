import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const ROOT = process.argv[2];
const mem = {};
globalThis.window = globalThis;
globalThis.localStorage = { getItem:k=>mem[k]??null, setItem:(k,v)=>{mem[k]=String(v)}, removeItem:k=>{delete mem[k]} };
globalThis.location = { hash:'', origin:'http://localhost:8000', pathname:'/', href:'http://localhost:8000/' };
globalThis.history = { replaceState(){}, pushState(){} };
globalThis.confirm = () => true; globalThis.alert = () => {};
globalThis.SITE_CONFIG = { siteName:'CertPath', supabaseUrl:'', supabaseAnonKey:'', contentMode: process.argv[3]||'preview' };
class El { constructor(tag='div'){ this.tagName=tag.toUpperCase(); this._html=''; this.children=[]; this.dataset={}; this.style={}; this.classList={add(){},remove(){},toggle(){},contains(){return false}}; this.value=''; this.checked=false; this.disabled=false; this.textContent=''; this.attrs={} }
  set innerHTML(v){ if(typeof v!=='string') throw new Error('innerHTML non-string'); this._html=v } get innerHTML(){ return this._html }
  querySelector(){ return new El() } querySelectorAll(){ return [] } addEventListener(){} removeEventListener(){} setAttribute(k,v){this.attrs[k]=v} getAttribute(k){return this.attrs[k]??null} removeAttribute(){} focus(){} scrollIntoView(){} append(){} appendChild(c){return c} prepend(){} remove(){} closest(){ return null } insertAdjacentHTML(){} }
globalThis.HTMLElement = El;
globalThis.document = { title:'', createElement:t=>new El(t), querySelector:()=>new El(), querySelectorAll:()=>[], getElementById:()=>new El(), addEventListener(){}, body:new El('body'), documentElement:new El('html'), head:new El('head'), activeElement:null };
globalThis.addEventListener = ()=>{}; globalThis.scrollTo=()=>{}; document.removeEventListener=()=>{}; globalThis.performance=globalThis.performance; globalThis.removeEventListener=()=>{};
globalThis.fetch = async (u) => { const p = path.join(ROOT, String(u).replace(/^\.?\//,'').split('?')[0]); if(!fs.existsSync(p)) return { ok:false, status:404, json:async()=>{throw new Error('404 '+u)} }; const t=fs.readFileSync(p,'utf8'); return { ok:true, status:200, json:async()=>JSON.parse(t), text:async()=>t }; };
globalThis.requestAnimationFrame = f=>setTimeout(f,0);
const imp = m => import(pathToFileURL(path.join(ROOT,'assets/js',m)).href);
const V = await imp('views.js'); const E = await imp('engine.js'); const S = await imp('store.js');
const runs = [];
const t = (name, fn, p={}, q=new URLSearchParams()) => runs.push([name, fn, p, q]);
t('home', V.home); t('browse', V.browse);
for (const ex of ['ccao-f','clf-c02']) { t('hub '+ex, V.hub, {exam:ex}); t('kb '+ex, V.kb, {exam:ex}); t('examples '+ex, V.examplesView, {exam:ex}); t('mocks '+ex, V.mocks, {exam:ex}); t('study '+ex, V.study, {exam:ex}); }
t('article', V.article, {id: JSON.parse(fs.readFileSync(path.join(ROOT,'data/kb.json'))).articles[0].id});
t('article missing', V.article, {id:'nope'}); t('hub missing', V.hub, {exam:'nope'});
t('progress empty', V.progress); t('examDay', V.examDay); t('onlineRules', V.onlineRules); t('testimonials', V.testimonials); t('account', V.account, {}, new URLSearchParams('next=/results/x')); t('about', V.about);
t('run full1', E.renderRun, {exam:'ccao-f', set:'full1'}); t('run aws', E.renderRun, {exam:'clf-c02', set:'sample'});
t('quiz d1', E.renderQuiz, {exam:'ccao-f', domain:'1'}); t('quiz aws d2', E.renderQuiz, {exam:'clf-c02', domain:'2'});
let fail = 0;
for (const [name, fn, p, q] of runs) {
  const el = new El('main');
  try { const r = await fn(el, p, q); if (typeof r === 'function') r(); const h = el.innerHTML; if (!h || h.length < 40) throw new Error('empty output'); if (/undefined|\[object Object\]|NaN/.test(h.replace(/<[^>]+>/g,' '))) { const m = h.replace(/<[^>]+>/g,' ').match(/.{0,50}(undefined|\[object Object\]|NaN).{0,30}/); throw new Error('bad text: '+m[0]); } console.log('ok  ', name.padEnd(22), h.length, 'chars'); }
  catch (e) { fail++; console.log('FAIL', name.padEnd(22), e.message.split('\n')[0]); }
}
// results with a fake attempt built from real questions
const qs = JSON.parse(fs.readFileSync(path.join(ROOT,'data/questions/ccao-f.json'))).questions.filter(q=>q.set==='t1');

const st = JSON.parse(mem['certpath.v1']||'{}'); console.log('saved runs', Object.keys(st.runs||{}));
const run = (st.runs||{})['ccao-f:full1']; if(!run){console.log('no run saved (expected in public mode)'); process.exit(fail?1:0);} const cat = JSON.parse(fs.readFileSync(path.join(ROOT,'data/catalog.json')));
const all = JSON.parse(fs.readFileSync(path.join(ROOT,'data/questions/ccao-f.json'))).questions; const byId=Object.fromEntries(all.map(q=>[q.id,q]));
console.log('run order', run.order.length, 'first opts', JSON.stringify(run.order[0].opts));
// answer: first half right, rest wrong, a few blank, two flagged
const answers = run.order.map((o,i)=>{ const q=byId[o.qid]; const sel = i<35 ? q.correct.map((_,n)=>n) : i<65 ? [q.correct.length] : []; return {qid:o.qid, opts:o.opts, sel, flagged:i%30===0}; });
const isRight=E.isRight; let c=0; const bd={}; for(const a of answers){const q=byId[a.qid]; const ok=isRight(q,a.sel); if(ok)c++; const d=bd[q.domain]||(bd[q.domain]={c:0,t:0}); d.t++; if(ok)d.c++;}
const att={id:S.newId(), exam:'ccao-f', setId:'full1', mode:'timed', examVersion:run.examVersion, correct:c, total:answers.length, score:c/answers.length, byDomain:bd, seconds:3000, timeUp:false, answers, finishedAt:Date.now()};
S.addAttempt(att); console.log('score', c, '/', answers.length);
for (const [name, fn, p, q] of [['results', V.results, {id:att.id}, new URLSearchParams()], ['results missed', V.results, {id:att.id}, new URLSearchParams('show=missed')], ['results bad id', V.results, {id:'zzz'}, new URLSearchParams()], ['progress w/ data', V.progress, {}, new URLSearchParams()], ['study after', V.study, {exam:'ccao-f'}, new URLSearchParams()], ['run resume', E.renderRun, {exam:'ccao-f', set:'full1'}, new URLSearchParams()]]) {
  const el = new El('main'); try { const r = await fn(el,p,q); if(typeof r==='function') r(); const h=el.innerHTML; const txt=h.replace(/<[^>]+>/g,' '); const m=txt.match(/.{0,50}(undefined|\[object Object\]|NaN).{0,30}/); if(m) throw new Error('bad text: '+m[0]); console.log('ok  ', name.padEnd(22), h.length, 'chars', name==='results'? '| '+txt.replace(/\s+/g,' ').slice(0,300):''); } catch(e){ fail++; console.log('FAIL', name, e.message.split('\n')[0]); }
}

process.exitCode = fail ? 1 : 0;
