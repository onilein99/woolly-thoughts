// Bei jeder neuen Fassung der App die Nummer erhöhen.
const CACHE = 'maschenwerk-15';
const DATEIEN = ['index.html', 'style.css', 'erkennung.js', 'groesse.js', 'speicher.js', 'raster.js', 'strickschrift.js', 'pdf.js', 'muster.js', 'gliederung.js', 'folgen.js', 'app.js', 'manifest.json', 'icon.png', 'fonts/bebas-neue.woff2', 'fonts/mulish.woff2'];
// PDF.js ist groß und ändert sich selten, deshalb ein eigener Speicher.
const PDF_CACHE = 'maschenwerk-pdfjs-6.5.438';
const PDF_DATEIEN = ['pdf.min.js', 'pdf.worker.min.js', 'wasm/openjpeg.wasm', 'wasm/jbig2.wasm', 'wasm/qcms_bg.wasm', 'schriften/FoxitDingbats.pfb', 'schriften/FoxitFixed.pfb', 'schriften/FoxitFixedBold.pfb', 'schriften/FoxitFixedBoldItalic.pfb', 'schriften/FoxitFixedItalic.pfb', 'schriften/FoxitSerif.pfb', 'schriften/FoxitSerifBold.pfb', 'schriften/FoxitSerifBoldItalic.pfb', 'schriften/FoxitSerifItalic.pfb', 'schriften/FoxitSymbol.pfb', 'schriften/LiberationSans-Bold.ttf', 'schriften/LiberationSans-BoldItalic.ttf', 'schriften/LiberationSans-Italic.ttf', 'schriften/LiberationSans-Regular.ttf'].map(d => 'pdfjs/' + d);
self.addEventListener('install', e => e.waitUntil(
  caches.has(PDF_CACHE).then(da => da || caches.open(PDF_CACHE).then(c => c.addAll(PDF_DATEIEN).catch(f => caches.delete(PDF_CACHE).then(() => { throw f; })))).then(() =>
  caches.open(CACHE).then(c => c.addAll(DATEIEN.map(d => new Request(d, { cache: 'reload' }))))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('maschenwerk-') && n !== CACHE && n !== PDF_CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const ziel = e.request.mode === 'navigate' ? 'index.html' : e.request;
  e.respondWith(caches.open(CACHE).then(c => c.match(ziel)).then(r => r || caches.match(ziel)).then(r => r || fetch(e.request)));
});
