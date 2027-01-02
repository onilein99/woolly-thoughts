/* Strickschriften: Bild laden, Raster einstellen, Reihen durchstreichen */
function bildLaden(blob) {
  return new Promise((ok, nein) => {
    const url = URL.createObjectURL(blob), img = new Image();
    img.onload = () => { ok(img); setTimeout(() => URL.revokeObjectURL(url), 1000); };
    img.onerror = () => { URL.revokeObjectURL(url); nein(new Error('Bild')); };
    img.src = url;
  });
}
function aufLeinwand(img, max) {
  const f = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * f));
  c.height = Math.max(1, Math.round(img.naturalHeight * f));
  const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#fff';
  x.fillRect(0, 0, c.width, c.height);
  x.drawImage(img, 0, 0, c.width, c.height);
  return c;
}
function rasterAus(img) {
  const c = aufLeinwand(img, 1400);
  return rasterFinden(c.getContext('2d').getImageData(0, 0, c.width, c.height).data, c.width, c.height);
}

const alsJpeg = c => new Promise((ok, nein) => c.toBlob(b => b ? ok(b) : nein(new Error('Bild')), 'image/jpeg', 0.92));

async function schriftAnlegen(a, blob, gefunden, mehr = {}) {
  const b = { id: neueId(), name: '', oben: 0.05, unten: 0.95, links: 0, rechts: 1, reihen: 20, maschen: 0,
    ...gefunden, vonUnten: true, erledigt: [], runde: 1, notizen: {}, erkannt: !!gefunden, ...mehr };
  await speicher.bildSichern({ id: b.id, blob });
  a.bilder.push(b);
  return b;
}

// Bereich um ein Diagramm mit etwas Rand; Raster als Anteile dieses Bereichs.
function ausschnitt(d, breite, hoehe) {
  const zelle = (d.unten - d.oben) / d.reihen, rand = Math.max(8, zelle * 0.8);
  const x = Math.max(0, d.links - rand), y = Math.max(0, d.oben - rand);
  const b = Math.min(breite, d.rechts + rand) - x, h = Math.min(hoehe, d.unten + rand) - y;
  return { x, y, b, h, raster: { links: (d.links - x) / b, rechts: (d.rechts - x) / b, oben: (d.oben - y) / h, unten: (d.unten - y) / h, reihen: d.reihen, maschen: d.maschen } };
}

// Legt das Bild ab. Zeigt es mehrere Diagramme, wird jedes einzeln angelegt.
async function bildAnhaengen(a, datei) {
  const img = await bildLaden(datei), c = aufLeinwand(img, 2400);
  a.bilder ||= [];
  const suche = aufLeinwand(img, 1600);
  const viele = diagrammeFinden(suche.getContext('2d').getImageData(0, 0, suche.width, suche.height).data, suche.width, suche.height);
  const neu = [];
  if (viele.length > 1) {
    const f = c.width / suche.width;
    for (const d of viele) {
      const t = ausschnitt(d, suche.width, suche.height), k = document.createElement('canvas');
      k.width = Math.round(t.b * f); k.height = Math.round(t.h * f);
      k.getContext('2d').drawImage(c, t.x * f, t.y * f, t.b * f, t.h * f, 0, 0, k.width, k.height);
      neu.push(await schriftAnlegen(a, await alsJpeg(k), t.raster, { name: `Diagramm ${a.bilder.length + 1}` }));
    }
  } else neu.push(await schriftAnlegen(a, await alsJpeg(c), rasterAus(img)));
  await speicher.sichern(a);
  return neu;
}
const zielNach = (a, neu) => neu.length > 1 ? `#/a/${a.id}` : `#/b/${a.id}/${neu[0].id}${neu[0].erkannt ? '' : '/neu'}`;

function bildWahl(beiWahl) {
  const e = el('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
    const d = e.files[0];
    e.value = '';
    if (!d) return;
    try { await beiWahl(d); } catch { hinweis('Dieses Bild lässt sich nicht öffnen. Versuch es mit einem Screenshot.'); }
  } });
  return e;
}

async function strickschrift(aid, bid, einstellen) {
  const a = await speicher.holen(aid);
  const b = a?.bilder?.find(x => x.id === bid);
  const ablage = b && await speicher.bildHolen(bid);
  if (!ablage) { location.replace('#/'); return; }
  a.genutzt = Date.now();
  sichern(a);
  const url = URL.createObjectURL(ablage.blob);
  addEventListener('hashchange', () => URL.revokeObjectURL(url), { once: true });

  const verlauf = [];
  let gross = false;
  const titel = () => b.name || 'Strickschrift';
  const h1 = el('h1', {}, titel());
  const oben = el('div', { class: 'stand' });
  const ebene = el('div', { class: 'ebene' });
  const bild = el('img', { src: url, alt: 'Strickschrift', draggable: 'false' });
  const flaeche = el('div', { class: 'schrift' }, bild, ebene);
  const rahmen = el('div', { class: 'rahmen' }, flaeche);
  const unten = el('div', { class: 'schriftinfo' });
  const leiste = el('div', { class: 'leiste' });
  const gehoert = a.schritte.length || a.pdf || a.bilder.length > 1;
  const zurueck = el('a', { class: 'zurueck', href: gehoert ? `#/a/${a.id}` : '#/' }, gehoert ? kuerzen(a.titel, 28) : 'Übersicht');
  app.replaceChildren(el('header', { class: 'kopf' }, zurueck, h1, oben),
    el('main', { class: 'mitleiste' }, rahmen, unten), leiste);

  const hoehe = () => (b.unten - b.oben) / b.reihen;
  const lage = nr => b.oben + (b.vonUnten ? b.reihen - nr : nr - 1) * hoehe();
  const naechste = () => { for (let n = 1; n <= b.reihen; n++) if (!b.erledigt.includes(n)) return n; return 0; };
  const pz = v => `${v * 100}%`;
  const kasten = (klasse, nr, ...k) => el('div', { class: klasse, style: `top:${pz(lage(nr))};height:${pz(hoehe())};left:${pz(b.links)};width:${pz(b.rechts - b.links)}` }, ...k);

  function aendern(f) {
    verlauf.push(JSON.stringify([b.erledigt, b.runde]));
    if (verlauf.length > 50) verlauf.shift();
    f(); zeichnen(); sichern(a);
  }
  const umschalten = nr => aendern(() => { b.erledigt = b.erledigt.includes(nr) ? b.erledigt.filter(n => n !== nr) : [...b.erledigt, nr]; });

  function hinschauen() {
    const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
    ebene.querySelector('.dran')?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: ruhig ? 'auto' : 'smooth' });
  }

  /* Zahlen an der nächsten Reihe: wie viele gleiche Maschen aufeinander folgen */
  let leser = null, leserFuer = '';
  function folgen(nr) {
    const zeile = b.vonUnten ? b.reihen - nr : nr - 1;
    if (b.entwurf) return folgenAusFeld(b.entwurf.feld, b.maschen, zeile);
    const stand = [b.oben, b.unten, b.links, b.rechts, b.reihen, b.maschen].join();
    if (stand !== leserFuer) {
      leserFuer = stand;
      try { leser = bild.naturalWidth ? folgenLeser(bild, b) : null; } catch { leser = null; }
    }
    return leser?.(zeile) || [];
  }
  // Der Streifen liegt auf der Seite der schon gestrickten Reihen, damit er nichts Wichtiges verdeckt.
  function folgenStreifen(nr) {
    const zahlen = folgen(nr), proMasche = bild.clientWidth * (b.rechts - b.links) / b.maschen;
    if (!zahlen.length) return '';
    const schrift = Math.min(15, Math.max(8, proMasche * 1.15));
    const kante = lage(nr) + (b.vonUnten ? hoehe() : 0);
    return el('div', { class: `folgen ${b.vonUnten ? 'unter' : 'ueber'}`, role: 'img', 'aria-label': `Reihe ${nr}, gleiche Maschen von links nach rechts: ${zahlen.join(', ')}`,
      style: `top:${pz(kante)};left:${pz(b.links)};width:${pz(b.rechts - b.links)};font-size:${schrift}px` },
      zahlen.map(n => el('span', { style: `flex:${n} 1 0` }, n * proMasche >= String(n).length * schrift * 0.55 ? n : '')));
  }

  function zeichnen() {
    if (einstellen) return zeichneEinstellen();
    const dran = naechste();
    h1.textContent = titel();
    flaeche.classList.toggle('gross', gross);
    oben.replaceChildren(strickband({ fertig: b.erledigt.length, alle: b.reihen }),
      el('span', { class: 'leise' }, `${b.erledigt.length} von ${reihenWort(b.reihen)}${b.runde > 1 ? `, ${b.runde}. Wiederholung` : ''}`));
    ebene.replaceChildren(...b.erledigt.map(n => kasten('weg', n)), dran ? kasten('dran', dran) : '', dran ? folgenStreifen(dran) : '');
    flaeche.classList.toggle('mitfolgen', !!ebene.querySelector('.folgen'));
    flaeche.classList.toggle('vonoben', !b.vonUnten);
    const nr = Object.keys(b.notizen).map(Number).sort((x, y) => x - y);
    unten.replaceChildren(
      el('p', { class: 'leise' }, `Tippe auf eine Reihe, um sie durchzustreichen. Reihe 1 ist ${b.vonUnten ? 'unten' : 'oben'}.${ebene.querySelector('.folgen') ? ' Die Zahlen an der umrandeten Reihe zeigen, wie viele gleiche Maschen nacheinander kommen.' : ''}`),
      nr.length ? el('ul', {}, nr.map(n => el('li', {}, el('button', { class: 'notiz', onclick: () => notieren(n) }, `Reihe ${n}: ${b.notizen[n]}`)))) : '',
      el('div', { class: 'zeile' },
        el('button', { class: 'knopf', onclick: () => { gross = !gross; zeichnen(); hinschauen(); } }, gross ? 'Ganze Breite zeigen' : 'Größer zeigen'),
        dran ? el('button', { class: 'knopf', onclick: () => notieren(dran) }, `Notiz zu Reihe ${dran}`) : '',
        b.entwurf ? el('a', { class: 'knopf', href: `#/m/${a.id}/${b.id}` }, 'Muster bearbeiten')
          : el('button', { class: 'knopf', onclick: () => { einstellen = true; zeichnen(); scrollTo(0, 0); } }, 'Raster einstellen'),
        el('button', { class: 'knopf', onclick: umbenennen }, 'Umbenennen'),
        el('button', { class: 'knopf gefahr', onclick: entfernen }, 'Löschen')));
    leiste.replaceChildren(
      el('button', { class: 'knopf', disabled: !verlauf.length, onclick: () => { [b.erledigt, b.runde] = JSON.parse(verlauf.pop()); zeichnen(); sichern(a); hinschauen(); } }, 'Rückgängig'),
      el('button', { class: 'knopf haupt', onclick: () => {
        if (dran) umschalten(dran); else aendern(() => { b.erledigt = []; b.runde++; });
        hinschauen();
      } }, dran ? `Reihe ${dran} gestrickt` : 'Muster von vorn beginnen'));
  }

  flaeche.addEventListener('click', e => {
    if (einstellen) return;
    const r = bild.getBoundingClientRect();
    const pos = ((e.clientY - r.top) / r.height - b.oben) / hoehe();
    if (pos < 0 || pos >= b.reihen) return;
    umschalten(b.vonUnten ? b.reihen - Math.floor(pos) : Math.floor(pos) + 1);
  });

  /* Raster einstellen */
  function zeichneEinstellen() {
    h1.textContent = 'Raster einstellen';
    flaeche.classList.remove('gross', 'mitfolgen');
    oben.replaceChildren(el('p', { class: 'leise' }, b.erkannt
      ? 'Liegen die Linien auf den Reihen? Sonst zieh die beiden Balken an den oberen und unteren Rand und passe die Anzahl an.'
      : 'Die Reihen ließen sich nicht erkennen. Zieh die beiden Balken an den oberen und unteren Rand und trag die Anzahl ein.'));
    const linien = el('div', { class: 'linien' });
    const legen = () => linien.replaceChildren(...Array.from({ length: b.reihen + 1 }, (_, i) =>
      el('div', { style: `top:${pz(b.oben + i * hoehe())};left:${pz(b.links)};width:${pz(b.rechts - b.links)}` })));
    const griff = (kante, name) => {
      const g = el('div', { class: `griff ${kante}`, role: 'slider', tabindex: 0, 'aria-label': name, 'aria-valuemin': 0, 'aria-valuemax': 100 });
      const setze = v => {
        b[kante] = kante === 'oben' ? Math.min(b.unten - 0.02, Math.max(0, v)) : Math.max(b.oben + 0.02, Math.min(1, v));
        g.style.top = pz(b[kante]);
        g.setAttribute('aria-valuenow', Math.round(b[kante] * 100));
        legen();
      };
      g.addEventListener('pointerdown', e => {
        g.setPointerCapture(e.pointerId);
        const r = bild.getBoundingClientRect(), versatz = (e.clientY - r.top) / r.height - b[kante];
        const zug = ev => { const q = bild.getBoundingClientRect(); setze((ev.clientY - q.top) / q.height - versatz); };
        g.addEventListener('pointermove', zug);
        const ende = () => g.removeEventListener('pointermove', zug);
        g.addEventListener('pointerup', ende, { once: true });
        g.addEventListener('pointercancel', ende, { once: true });
      });
      g.addEventListener('keydown', e => {
        const s = { ArrowUp: -0.002, ArrowDown: 0.002 }[e.key];
        if (s) { e.preventDefault(); setze(b[kante] + s); }
      });
      setze(b[kante]);
      return g;
    };
    ebene.replaceChildren(linien, griff('oben', 'Oberer Rand'), griff('unten', 'Unterer Rand'));
    const zahl = el('input', { id: 'r-zahl', type: 'number', inputmode: 'numeric', min: 1, max: 400, value: b.reihen, oninput: () => {
      const n = Math.floor(+zahl.value);
      if (n >= 1 && n <= 400) { b.reihen = n; legen(); }
    } });
    const stufe = d => { b.reihen = Math.min(400, Math.max(1, b.reihen + d)); zahl.value = b.reihen; legen(); };
    const richtung = el('select', { id: 'r-richtung', onchange: () => { b.vonUnten = richtung.value === 'unten'; } },
      el('option', { value: 'unten' }, 'Unten'), el('option', { value: 'oben' }, 'Oben'));
    richtung.value = b.vonUnten ? 'unten' : 'oben';
    unten.replaceChildren(el('div', { class: 'formular' },
      el('label', { for: 'r-zahl' }, 'Anzahl der Reihen'),
      el('div', { class: 'stufen' }, el('button', { class: 'knopf', 'aria-label': 'Eine Reihe weniger', onclick: () => stufe(-1) }, '−'), zahl,
        el('button', { class: 'knopf', 'aria-label': 'Eine Reihe mehr', onclick: () => stufe(1) }, '+')),
      el('label', { for: 'r-richtung' }, 'Wo beginnt Reihe 1?'), richtung));
    leiste.replaceChildren(
      el('button', { class: 'knopf', onclick: () => {
        const r = rasterAus(bild);
        if (!r) return hinweis('In diesem Bild ist kein Raster zu erkennen.');
        Object.assign(b, r, { erkannt: true });
        zeichnen();
      } }, 'Neu erkennen'),
      el('button', { class: 'knopf haupt', onclick: () => {
        b.erledigt = b.erledigt.filter(n => n <= b.reihen);
        verlauf.length = 0;
        einstellen = false;
        history.replaceState(null, '', `#/b/${a.id}/${b.id}`);
        sichern(a); zeichnen(); hinschauen();
      } }, 'Passt so'));
  }

  function notieren(n) {
    const t = prompt(`Notiz zu Reihe ${n} (leer lassen zum Entfernen)`, b.notizen[n] || '');
    if (t === null) return;
    if (t.trim()) b.notizen[n] = t.trim(); else delete b.notizen[n];
    zeichnen(); sichern(a);
  }
  function umbenennen() {
    const t = prompt('Name der Strickschrift', titel())?.trim();
    if (!t) return;
    if (!gehoert) a.titel = t;
    b.name = t;
    zeichnen(); sichern(a);
  }
  async function entfernen() {
    if (!confirm(`„${titel()}“ mit allen Notizen löschen? Das lässt sich nicht rückgängig machen.`)) return;
    await kette;
    const rest = a.bilder.filter(x => x !== b);
    if (!rest.length && !a.schritte.length && !a.pdf) await speicher.loeschen(a.id);
    else { a.bilder = rest; await speicher.sichern(a); }
    await speicher.bildLoeschen(b.id);
    if (b.entwurf?.vorlage) await speicher.bildLoeschen(b.entwurf.vorlage.id);
    location.replace(rest.length || a.schritte.length || a.pdf ? `#/a/${a.id}` : '#/');
  }

  await bild.decode().catch(() => {});
  zeichnen();
  if (!einstellen && b.erledigt.length) hinschauen(); else scrollTo(0, 0);
}
