/* PDF einlesen: Diagramme suchen, Text übernehmen, Seiten anzeigen */
let pdfjs;
async function pdfOeffnen(blob) {
  pdfjs ||= import('./pdfjs/pdf.min.js').then(m => {
    m.GlobalWorkerOptions.workerSrc = new URL('pdfjs/pdf.worker.min.js', document.baseURI).href;
    return m;
  }).catch(e => { pdfjs = null; throw e; });
  const m = await pdfjs;
  const auftrag = m.getDocument({ data: new Uint8Array(await blob.arrayBuffer()),
    standardFontDataUrl: new URL('pdfjs/schriften/', document.baseURI).href, wasmUrl: new URL('pdfjs/wasm/', document.baseURI).href });
  const doc = await auftrag.promise;
  return { doc, zu: () => auftrag.destroy() };
}

// Zeichnet eine Seite oder einen Ausschnitt davon (Maße in Punkten der PDF).
async function seiteZeichnen(seite, massstab, teil) {
  const v = seite.getViewport({ scale: massstab, offsetX: teil ? -teil.x * massstab : 0, offsetY: teil ? -teil.y * massstab : 0 });
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(teil ? teil.b * massstab : v.width));
  c.height = Math.max(1, Math.round(teil ? teil.h * massstab : v.height));
  const x = c.getContext('2d', { willReadFrequently: true });
  await seite.render({ canvasContext: x, canvas: c, viewport: v }).promise;
  return c;
}
const freigeben = c => { c.width = c.height = 0; };

// Textzeilen mit ihrer Lage auf der Seite (Punkte, von oben gemessen).
async function seitenText(seite) {
  const v = seite.getViewport({ scale: 1 }), zeilen = [];
  let z = null;
  for (const t of (await seite.getTextContent()).items) {
    if (t.str === undefined) continue;
    const [x, y] = v.convertToViewportPoint(t.transform[4], t.transform[5]);
    const h = t.height || Math.hypot(t.transform[2], t.transform[3]) || 10;
    // Große Lücke in derselben Zeile: eigene Spalte oder Beschriftung.
    if (z && t.str.trim() && x > z.rechts + 2.5 * h) { if (z.text.trim()) zeilen.push(z); z = null; }
    if (t.str.trim() || z) {
      if (!z) z = { text: '', x, y, h, rechts: x };
      z.text += t.str;
      if (t.str.trim()) { z.rechts = Math.max(z.rechts, x + t.width); z.h = Math.max(z.h, h); }
    }
    if (t.hasEOL && z) { if (z.text.trim()) zeilen.push(z); z = null; }
  }
  if (z?.text.trim()) zeilen.push(z);
  return zeilen;
}

function nameAus(zeilen, d) {
  const zelle = (d.unten - d.oben) / d.reihen, breit = Math.max(40, zelle * 4);
  const t = zeilen.filter(z => z.y <= d.oben + zelle * 0.5 && z.y > d.oben - breit && z.x < d.rechts && z.rechts > d.links - 20
    && z.text.trim().length <= 34 && /[\p{L}]/u.test(z.text)).sort((p, q) => q.y - p.y)[0];
  return t?.text.trim() || '';
}

// Text einer Seite mit Leerzeilen zwischen den Absätzen. funde: Diagramme mit Lage in Punkten.
function seiteAlsText(zeilen, hoehe, funde) {
  const drin = zeilen.filter(z => {
    const t = z.text.trim(), mitte = z.y - z.h * 0.3;
    // Beschriftungen in und direkt an Diagrammen gehören zum Diagramm.
    if (funde.some(d => mitte > d.y && mitte < d.y + d.h && z.rechts > d.x && z.x < d.x + d.b)) return false;
    if (funde.some(d => (t === d.name || /^[\d\s]+$/.test(t)) && z.y > d.y - 45 && z.y < d.y + d.h + 25 && z.rechts > d.x - 25 && z.x < d.x + d.b + 25)) return false;
    return !(/^(?:Seite\s*)?\d{1,3}(?:\s*(?:\/|von)\s*\d{1,3})?$/i.test(t) && (z.y > hoehe * 0.93 || z.y < hoehe * 0.06));
  });
  const abstaende = drin.slice(1).map((z, i) => z.y - drin[i].y).filter((d, i) => d > 2 && d < drin[i].h * 3).sort((p, q) => p - q);
  const normal = abstaende[Math.floor(abstaende.length * 0.4)] || 14;
  let text = '', vor = null;
  for (const z of drin) {
    if (vor) {
      const d = z.y - vor.y, groesser = Math.abs(z.h - vor.h) > Math.max(z.h, vor.h) * 0.15;
      if (Math.abs(d) <= 2 && z.x > vor.x) text += ' | ';
      else text += d < 0 || d > Math.max(normal * 1.3, z.h * 1.25) || groesser ? '\n\n' : '\n';
    }
    // Fett gedruckte Größen: „35- 35 -35“ wieder zusammenziehen.
    text += z.text.trim().replace(/(\d)- (\d+) -(?=\d)/g, '$1-$2-');
    vor = z;
  }
  return text;
}
// Läuft ein Satz über den Seitenwechsel, bleibt er ein Absatz.
const seitenVerbinden = texte => texte.filter(Boolean).reduce((a, b) => !a ? b : a + (/[\p{Ll},-]$/u.test(a) && /^\p{Ll}/u.test(b) ? '\n' : '\n\n') + b, '');

const fundeAuf = (a, nr, v) => a.bilder.filter(b => b.seite === nr && b.ort)
  .map(b => ({ name: b.name, x: b.ort.x * v.width, y: b.ort.y * v.height, b: b.ort.b * v.width, h: b.ort.h * v.height }));

// Früher eingelesene PDFs: Text noch einmal in Absätzen holen.
async function textNeuLesen(a) {
  const ablage = await speicher.bildHolen(a.pdf.id);
  if (!ablage) return;
  const pdf = await pdfOeffnen(ablage.blob);
  try {
    const texte = [];
    for (let n = 1; n <= pdf.doc.numPages; n++) {
      const seite = await pdf.doc.getPage(n), v = seite.getViewport({ scale: 1 });
      texte.push(seiteAlsText(await seitenText(seite), v.height, fundeAuf(a, n, v)));
    }
    a.quelle = seitenVerbinden(texte);
  } finally { pdf.zu(); }
}

async function ausschnittAnlegen(a, seite, nr, d, name) {
  const v = seite.getViewport({ scale: 1 }), t = ausschnitt(d, v.width, v.height);
  const c = await seiteZeichnen(seite, Math.min(8, 2200 / Math.max(t.b, t.h)), t);
  const b = await schriftAnlegen(a, await alsJpeg(c), t.raster, { name: name || `Diagramm ${a.bilder.length + 1}`, seite: nr,
    ort: { x: t.x / v.width, y: t.y / v.height, b: t.b / v.width, h: t.h / v.height } });
  freigeben(c);
  return b;
}

async function pdfEinlesen(datei) {
  const text = el('p', {}, 'PDF wird geöffnet …'), balken = el('div', {});
  let abbruch = false;
  const stopp = () => { abbruch = true; };
  addEventListener('hashchange', stopp, { once: true });
  app.replaceChildren(el('header', { class: 'kopf' }, el('h1', {}, 'PDF wird durchsucht')),
    el('main', { class: 'warten' }, balken, text, el('button', { class: 'knopf', onclick: () => { stopp(); uebersicht(); } }, 'Abbrechen')));
  scrollTo(0, 0);

  const a = leereAnleitung(datei.name.replace(/\.pdf$/i, '').replace(/[_]+/g, ' ').trim() || 'Anleitung');
  let pdf;
  try {
    pdf = await pdfOeffnen(datei);
    const { doc } = pdf, texte = [];
    for (let n = 1; n <= doc.numPages && !abbruch; n++) {
      text.textContent = `Seite ${n} von ${doc.numPages}${a.bilder.length ? `, ${a.bilder.length} ${a.bilder.length === 1 ? 'Diagramm' : 'Diagramme'} gefunden` : ''}`;
      balken.replaceChildren(strickband({ fertig: n - 1, alle: doc.numPages }));
      const seite = await doc.getPage(n), v = seite.getViewport({ scale: 1 });
      const f = 2000 / Math.max(v.width, v.height), c = await seiteZeichnen(seite, f);
      const funde = diagrammeFinden(c.getContext('2d').getImageData(0, 0, c.width, c.height).data, c.width, c.height)
        .map(d => ({ ...d, links: d.links / f, rechts: d.rechts / f, oben: d.oben / f, unten: d.unten / f }));
      freigeben(c);
      const zeilen = await seitenText(seite).catch(() => []);
      for (const d of funde) { if (abbruch) break; await ausschnittAnlegen(a, seite, n, d, nameAus(zeilen, d)); }
      texte.push(seiteAlsText(zeilen, v.height, fundeAuf(a, n, v)));
      seite.cleanup();
    }
    if (abbruch) { await speicher.loeschen(a.id, anhaenge(a)); return; }
    a.quelle = seitenVerbinden(texte);
    a.schritte = zuSchritten(absaetze(a.quelle));
    a.absaetze = true;
    a.pdf = { id: neueId(), seiten: doc.numPages };
    await speicher.bildSichern({ id: a.pdf.id, blob: new Blob([datei], { type: 'application/pdf' }) });
    await speicher.sichern(a);
    navigator.storage?.persist?.();
    removeEventListener('hashchange', stopp);
    location.hash = `#/a/${a.id}`;
    hinweis(a.bilder.length ? `${a.bilder.length} ${a.bilder.length === 1 ? 'Diagramm' : 'Diagramme'} gefunden` : 'Kein Diagramm gefunden');
  } catch (e) {
    await speicher.loeschen(a.id, anhaenge(a)).catch(() => {});
    if (abbruch) return;
    removeEventListener('hashchange', stopp);
    console.error(e);
    hinweis(e?.name === 'PasswordException' ? 'Diese PDF ist mit einem Passwort geschützt und lässt sich nicht öffnen.'
      : e?.name === 'InvalidPDFException' ? 'Diese Datei ist keine lesbare PDF.'
      : e?.name === 'QuotaExceededError' ? 'Auf dem Gerät ist nicht genug Platz für diese PDF.' : 'Die PDF ließ sich nicht einlesen. Versuch es noch einmal.');
    uebersicht();
  } finally { pdf?.zu(); }
}

/* Original-PDF ansehen, Diagramme öffnen oder selbst markieren */
async function pdfAnsicht(id) {
  const a = await speicher.holen(id), ablage = a?.pdf && await speicher.bildHolen(a.pdf.id);
  if (!ablage) { location.replace(a ? `#/a/${a.id}` : '#/'); return; }
  const seiten = el('div', { class: 'seiten' }), leiste = el('div', { class: 'leiste eine' });
  app.replaceChildren(el('header', { class: 'kopf' }, el('a', { class: 'zurueck', href: `#/a/${a.id}` }, 'Anleitung'), el('h1', {}, a.titel),
    el('p', { class: 'leise' }, 'Tippe auf ein umrandetes Diagramm, um es abzuhaken.')), el('main', { class: 'mitleiste' }, seiten), leiste);
  const pdf = await pdfOeffnen(ablage.blob);
  let weg = false, markieren = false;
  const sichtbar = new IntersectionObserver(es => es.forEach(e => e.isIntersecting ? zeigen(e.target) : raeumen(e.target)), { rootMargin: '800px 0px' });
  const ende = () => { weg = true; sichtbar.disconnect(); pdf.zu(); };
  addEventListener('hashchange', ende, { once: true });

  async function zeigen(s) {
    if (s.dataset.da) return;
    s.dataset.da = '1';
    try {
      const seite = await pdf.doc.getPage(+s.dataset.nr);
      const f = Math.min(3, s.clientWidth * Math.min(2, devicePixelRatio || 1) * 1.3 / seite.getViewport({ scale: 1 }).width);
      const c = await seiteZeichnen(seite, f);
      if (weg || !s.dataset.da) return freigeben(c);
      s.querySelector('canvas')?.remove();
      s.prepend(c);
    } catch { delete s.dataset.da; }
  }
  function raeumen(s) {
    delete s.dataset.da;
    const c = s.querySelector('canvas');
    if (c) { freigeben(c); c.remove(); }
  }
  function modus(an) {
    markieren = an;
    seiten.classList.toggle('markieren', an);
    leiste.replaceChildren(el('button', { class: `knopf ${an ? '' : 'haupt'}`, onclick: () => modus(!an) }, an ? 'Abbrechen' : 'Diagramm selbst markieren'));
    if (an) hinweis('Zieh mit dem Finger einen Rahmen um das Kästchenmuster.');
  }

  function rahmenZiehen(s, nr) {
    s.addEventListener('pointerdown', e => {
      if (!markieren) return;
      e.preventDefault();
      s.setPointerCapture(e.pointerId);
      const wo = ev => { const r = s.getBoundingClientRect(); return [Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height))]; };
      const [x0, y0] = wo(e), r = el('div', { class: 'auswahl' });
      let o = { x: x0, y: y0, b: 0, h: 0 };
      s.append(r);
      const zug = ev => {
        const [x, y] = wo(ev);
        o = { x: Math.min(x, x0), y: Math.min(y, y0), b: Math.abs(x - x0), h: Math.abs(y - y0) };
        r.style.cssText = `left:${o.x * 100}%;top:${o.y * 100}%;width:${o.b * 100}%;height:${o.h * 100}%`;
      };
      const fertigZiehen = async ev => {
        s.removeEventListener('pointermove', zug);
        s.removeEventListener('pointerup', fertigZiehen);
        s.removeEventListener('pointercancel', fertigZiehen);
        r.remove();
        if (ev.type === 'pointercancel' || o.b < 0.03 || o.h < 0.02) return;
        modus(false);
        try {
          const seite = await pdf.doc.getPage(nr), v = seite.getViewport({ scale: 1 });
          const teil = { x: o.x * v.width, y: o.y * v.height, b: o.b * v.width, h: o.h * v.height };
          const c = await seiteZeichnen(seite, Math.min(8, 2000 / Math.max(teil.b, teil.h)), teil);
          const g = rasterFinden(c.getContext('2d').getImageData(0, 0, c.width, c.height).data, c.width, c.height);
          a.bilder ||= [];
          const b = await schriftAnlegen(a, await alsJpeg(c), g, { name: `Diagramm ${a.bilder.length + 1}`, seite: nr, ort: o });
          freigeben(c);
          await speicher.sichern(a);
          location.hash = `#/b/${a.id}/${b.id}/neu`;
        } catch { hinweis('Der Ausschnitt ließ sich nicht übernehmen. Versuch es noch einmal.'); }
      };
      s.addEventListener('pointermove', zug);
      s.addEventListener('pointerup', fertigZiehen);
      s.addEventListener('pointercancel', fertigZiehen);
    });
  }

  for (let nr = 1; nr <= pdf.doc.numPages && !weg; nr++) {
    const v = (await pdf.doc.getPage(nr)).getViewport({ scale: 1 });
    const s = el('div', { class: 'seite', 'data-nr': nr, style: `aspect-ratio:${v.width}/${v.height}` },
      (a.bilder || []).filter(b => b.seite === nr && b.ort).map(b => el('a', { class: 'fund', href: `#/b/${a.id}/${b.id}`, 'aria-label': `${b.name || 'Diagramm'} abhaken`,
        style: `left:${b.ort.x * 100}%;top:${b.ort.y * 100}%;width:${b.ort.b * 100}%;height:${b.ort.h * 100}%` })));
    rahmenZiehen(s, nr);
    seiten.append(s);
    sichtbar.observe(s);
  }
  modus(false);
}
