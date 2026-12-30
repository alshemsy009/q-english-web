/* What the page gets from Android or claude.ai elsewhere: saving files, backup, and working without the internet. */
'use strict';
(()=>{
const el=(t,p={},...k)=>{const e=Object.assign(document.createElement(t),p);e.append(...k);return e};
let box=null;
function dialog(title,text,...buttons){
  if(box)box.remove();
  box=el('div',{className:'wdlg'},el('div',{className:'panel'},el('h2',{textContent:title}),el('p',{textContent:text}),...buttons,el('button',{className:'btn alt',textContent:'إغلاق',onclick:()=>{box.remove();box=null}})));
  box.firstChild.setAttribute('role','dialog');box.firstChild.setAttribute('aria-label',title);document.body.append(box);
}
/* iPhone only opens its share sheet straight from a tap, so the finished file waits behind a button */
function give(name,blob){
  const f=new File([blob],name,{type:blob.type||'application/octet-stream'}),u=URL.createObjectURL(f),b=[];
  let can=false;try{can=!!navigator.canShare&&navigator.canShare({files:[f]})}catch(e){}
  if(can)b.push(el('button',{className:'btn go',textContent:'مشاركة أو طباعة أو حفظ',onclick:()=>navigator.share({files:[f]}).catch(e=>{if(e.name!=='AbortError')box&&(box.querySelector('p').textContent='تعذّرت المشاركة. استعمل «تنزيل».')})}));
  b.push(el('a',{className:'btn'+(can?' alt':' go'),textContent:'تنزيل',href:u,download:name}));
  dialog('الملف جاهز',name,...b);
}
window.claude={use:n=>Promise.resolve(n==='downloads'?{save:async o=>give(o.filename,o.data)}:null)};

/* backup: everything the app keeps, in one file */
const KEYS=/^english-bank-/;
function backup(){
  const d={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(KEYS.test(k))d[k]=localStorage.getItem(k)}
  const t=new Date(),z=n=>String(n).padStart(2,'0');
  give(`Q-English ${t.getFullYear()}-${z(t.getMonth()+1)}-${z(t.getDate())}.json`,new Blob([JSON.stringify({app:'q-english',data:d})],{type:'application/json'}));
}
async function restore(file){
  let d=null;try{const j=JSON.parse(await file.text());if(j.app==='q-english'&&j.data&&Object.entries(j.data).every(([k,v])=>KEYS.test(k)&&typeof v==='string'&&(JSON.parse(k.endsWith('-cur')?'0':v),true)))d=j.data}catch(e){}
  if(!d||!Object.keys(d).length){dialog('النسخة الاحتياطية','هذا الملف مو نسخة احتياطية من Q-English.');return}
  dialog('استعادة النسخة','راح تنحذف الأسئلة والأوراق الموجودة هنا، وتحل محلها اللي بالملف.',el('button',{className:'btn del',textContent:'استعادة',onclick:()=>{
    const old={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(KEYS.test(k))old[k]=localStorage.getItem(k)}
    const put=o=>{Object.keys(localStorage).filter(k=>KEYS.test(k)).forEach(k=>localStorage.removeItem(k));for(const k in o)localStorage.setItem(k,o[k])};
    try{put(d)}catch(e){put(old);dialog('استعادة النسخة','ما كفت الذاكرة. بياناتك القديمة باقية مثل ما هي.');return}
    location.reload()}}));
}
addEventListener('DOMContentLoaded',()=>{
  const v=document.getElementById('ver');v.textContent='💾 نسخة احتياطية';v.hidden=false;
  v.onclick=()=>{const i=el('input',{type:'file',accept:'.json,application/json',hidden:true,onchange:()=>i.files[0]&&restore(i.files[0])});
    dialog('النسخة الاحتياطية','أسئلتك وأوراقك محفوظة بهذا الجهاز فقط. احفظ نسخة منها كل فترة.',el('button',{className:'btn go',textContent:'حفظ نسخة',onclick:backup}),el('label',{className:'btn alt',textContent:'استعادة نسخة'},i))};
  const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
  if(ios&&!navigator.standalone)v.after(el('p',{className:'whint',textContent:'قبل ما تبدأ: اضغط «مشاركة» ثم «إضافة إلى الشاشة الرئيسية»، وافتح التطبيق من هناك. اللي تكتبه هنا ما ينتقل وياه.'}));
  try{navigator.storage.persist().catch(()=>{})}catch(e){}
  if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});
});
})();
