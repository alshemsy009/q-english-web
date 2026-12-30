/* Keeps the whole app on the phone, so it opens without the internet. build.py fills in VERSION, FILES and FONTS.
   Other apps live on the same address: only this app's own caches are touched. */
const VERSION='qenglish-b64918734e21',FILES=["./", "fonts/Andika-Bold.ttf", "fonts/Andika-Regular.ttf", "fonts/ComicNeue-Bold.ttf", "fonts/ComicNeue-Regular.ttf", "fonts/PatrickHand-Regular.ttf", "html2pdf.bundle.min.js", "icon-180.png", "icon-192.png", "icon-512.png", "index.html", "manifest.webmanifest", "pdfread.js", "web.js"],FONTS=["https://fonts.googleapis.com/css2?family=Andika:wght@400;700&family=Comic+Neue:wght@400;700&family=Patrick+Hand&display=swap", "https://fonts.googleapis.com/css2?family=Baloo+Bhaijaan+2:wght@500;700;800&family=Tajawal:wght@400;500;700&display=swap"];
async function fonts(c){for(const u of FONTS)try{const r=await fetch(u);if(!r.ok)continue;await c.put(u,r.clone());await Promise.all([...(await r.text()).matchAll(/url\((https:[^)]+)\)/g)].map(async m=>{const f=await fetch(m[1]);if(f.ok)await c.put(m[1],f)}))}catch(e){}}
self.addEventListener('install',e=>e.waitUntil(caches.open(VERSION).then(async c=>{await c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})));await fonts(c)}).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(l=>Promise.all(l.filter(k=>k.startsWith('qenglish-')&&k!==VERSION).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url),own=u.origin===location.origin;
  if(e.request.method!=='GET'||!own&&!/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname))return;
  e.respondWith(caches.open(VERSION).then(async c=>{
    const r=await c.match(own?e.request:e.request.url,{ignoreSearch:own,ignoreVary:true});if(r)return r;
    const n=await fetch(e.request);if(own&&n.ok&&n.status===200)c.put(e.request,n.clone());return n}));
});
