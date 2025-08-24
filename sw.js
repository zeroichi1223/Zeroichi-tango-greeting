const CACHE='koala-greetings30-v1';
const ASSETS=['./','./index.html','./style.css','./app.js','./greetings.json','./manifest.webmanifest','./assets/koala.svg'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k))))) });
self.addEventListener('fetch',e=>{
  const url = new URL(e.request.url);
  e.respondWith(
    caches.match(e.request).then(m => m || fetch(e.request).then(r => {
      const copy = r.clone(); caches.open(CACHE).then(c=>c.put(e.request, copy)); return r;
    }).catch(()=>{
      if(url.pathname.endsWith('/')||url.pathname.endsWith('index.html')) return caches.match('./index.html');
    }))
  );
});