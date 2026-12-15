/* Offline-first data store: IndexedDB primary; localStorage recovery mirror. */
window.StudioStorage=(()=>{
 'use strict';
 const PREFIX='personal-volei-studio',DB='personal-volei-studio-pwa',STORE='records',META='personal-volei-pwa-mirror:';
 const KEYS=['9-fi','9-fs','9-pi-out','9-pi-in','9-ps','9-font','9-last','8-fi','8-fs','8-font'].map(x=>PREFIX+x);
 const allowed=new Set(KEYS),cache=new Map();let db=null,programs,queue=Promise.resolve(),pending=0,mirrorOK=true,clock=0;
 const clone=x=>JSON.parse(JSON.stringify(x));
 const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const bounded=(x,min,max)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
 const int=(x,min,max)=>Number.isInteger(x)&&bounded(x,min,max);
 const nullable=(x,min,max)=>x===null||bounded(x,min,max);
 const txt=(x,n)=>typeof x==='string'&&x.length<=n;
 function validate(k,v){
   if(!allowed.has(k))return false;
   if(k.endsWith('-font'))return typeof v==='boolean';
   if(k.endsWith('-last'))return obj(v)&&Object.hasOwn(programs,v.key)&&['out','in'].includes(v.mode)&&(v.key==='pi'||v.mode==='out');
   const [,ver,p,m]=k.match(/studio(\d)-(fi|fs|pi|ps)(?:-(in|out))?$/)||[];if(!p||!obj(v))return false;
   const ex=m==='in'?programs[p].indoor:programs[p].ex,n=ex.length,total=programs[p].minutes*60;
   const settings=v.settings;
   if(!Array.isArray(settings)||settings.length!==n||!settings.every(a=>obj(a)&&int(a.sets,1,6)&&txt(a.reps,32)&&a.reps.trim()&&int(a.rest,10,600)&&txt(a.load??'',60)))return false;
   if(ver==='8')return true;
   return int(v.idx,0,n-1)&&Array.isArray(v.done)&&v.done.length===n&&v.done.every((d,i)=>int(d,0,settings[i].sets))&&Array.isArray(v.skip)&&v.skip.length===n&&v.skip.every((s,i)=>typeof s==='boolean'&&(!s||ex[i].optional))&&bounded(v.globalLeft,0,total)&&nullable(v.globalEnd,0,Number.MAX_SAFE_INTEGER)&&nullable(v.workStart,0,Number.MAX_SAFE_INTEGER)&&bounded(v.workSec,0,Number.MAX_SAFE_INTEGER)&&nullable(v.restEnd,0,Number.MAX_SAFE_INTEGER)&&nullable(v.restLeft,0,600)&&nullable(v.restStarted,0,Number.MAX_SAFE_INTEGER)&&nullable(v.restActual,0,Number.MAX_SAFE_INTEGER)&&['ever','warn','due','finished'].every(x=>typeof v[x]==='boolean');
 }
 function status(msg,ok){const el=document.getElementById('saveState');if(el){el.textContent=msg;el.dataset.ok=String(ok)}}
 function getLocal(k){try{const raw=localStorage.getItem(k);if(raw===null)return null;const value=JSON.parse(raw);const t=Number(localStorage.getItem(META+k)||0);return {key:k,value,updatedAt:Number.isFinite(t)?t:0}}catch{return null}}
 function mirror(r){try{localStorage.setItem(r.key,JSON.stringify(r.value));localStorage.setItem(META+r.key,String(r.updatedAt));return true}catch{mirrorOK=false;return false}}
 function openDB(){return new Promise((resolve,reject)=>{if(!window.indexedDB){reject(Error('IndexedDB indisponível'));return}const req=indexedDB.open(DB,1);let done=false;const timeout=setTimeout(()=>{done=true;reject(Error('Abertura do banco demorou demais'))},4000);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE,{keyPath:'key'})};req.onerror=()=>{clearTimeout(timeout);reject(req.error)};req.onblocked=()=>{clearTimeout(timeout);done=true;reject(Error('Banco bloqueado por outra aba'))};req.onsuccess=()=>{clearTimeout(timeout);if(done){req.result.close();return}resolve(req.result)}})}
 function all(){return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readonly'),req=tx.objectStore(STORE).getAll();req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
 function put(records){return new Promise((resolve,reject)=>{if(!db){reject(Error('IndexedDB indisponível'));return}try{const tx=db.transaction(STORE,'readwrite');for(const r of records)tx.objectStore(STORE).put(r);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Transação cancelada'))}catch(e){reject(e)}})}
 function nextStamp(){return clock=Math.max(Date.now(),clock+1)}
 async function init(p){programs=p;status('Abrindo banco…',false);try{db=await openDB();db.onversionchange=()=>{db?.close();db=null;status('Reabra para usar o banco',false)};for(const r of await all())if(allowed.has(r.key)&&validate(r.key,r.value)){cache.set(r.key,r);clock=Math.max(clock,r.updatedAt||0)}}catch{db=null}
   const migrate=[];for(const k of KEYS){const r=getLocal(k),prior=cache.get(k);if(r&&validate(k,r.value)&&(!prior||r.updatedAt>prior.updatedAt)){cache.set(k,r);migrate.push(r);clock=Math.max(clock,r.updatedAt)}else if(prior)mirror(prior)}
   if(db){try{if(migrate.length)await put(migrate);status('Dados salvos · IndexedDB',true)}catch{status('Banco falhou · confira backup',false)}}else{try{localStorage.setItem(META+'test','1');localStorage.removeItem(META+'test');status('Dados locais · modo reserva',true)}catch{mirrorOK=false;status('Somente memória · exporte backup',false)}}
 }
 function read(k){return cache.has(k)?clone(cache.get(k).value):null}
 function write(k,v){if(!validate(k,v)){status('Registro inválido · exporte backup',false);console.warn('Registro inválido',k);return}const r={key:k,value:clone(v),updatedAt:nextStamp()};cache.set(k,r);const mirrored=mirror(r);if(!db){status(mirrored?'Salvo · modo reserva':'Somente memória · exporte backup',mirrored);return}pending++;status('Salvando…',false);queue=queue.then(()=>put([r])).then(()=>{if(--pending===0)status('Dados salvos · IndexedDB',true)},()=>{if(--pending===0)status(mirrorOK?'Banco falhou · modo reserva':'Falha ao salvar · exporte backup',false)})}
 function exportBackup(){const records=Object.fromEntries([...cache].map(([k,r])=>[k,r.value]));const body=JSON.stringify({format:'personal-volei-studio-backup',version:1,createdAt:new Date().toISOString(),records},null,2);const url=URL.createObjectURL(new Blob([body],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='personal-volei-backup-'+new Date().toISOString().slice(0,10)+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
 function parseBackup(raw){if(raw.length>1_000_000)throw Error('Arquivo excede 1 MB');const x=JSON.parse(raw);if(!obj(x)||x.format!=='personal-volei-studio-backup'||x.version!==1||!obj(x.records))throw Error('Formato ou versão não reconhecidos');const entries=Object.entries(x.records);if(!entries.length)throw Error('Backup vazio');for(const [k,v] of entries)if(!validate(k,v))throw Error('Registro incompatível: '+k);return Object.fromEntries(entries)}
 async function restore(data){await queue;const records=Object.entries(data).map(([key,value])=>({key,value:clone(value),updatedAt:nextStamp()}));if(db){await put(records);for(const r of records){cache.set(r.key,r);mirror(r)}status('Backup restaurado · IndexedDB',true)}else{throw Error('Restauração segura exige IndexedDB. Abra o app instalado e tente novamente.')}}
 return {init,read,write,exportBackup,parseBackup,restore};
})();
