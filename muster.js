/* Eigene Strickmuster zeichnen: Kästchen für Kästchen, im Verhältnis der Maschenprobe */
const MUSTER_GRENZEN = { maschen: 200, reihen: 300, probe: 100, farben: 20 };
const MUSTER_FARBEN = ['#ffffff', '#ba9a76', '#303030', '#8c2f3b', '#55735a', '#3d5f80'];

// Bildvorlage: Lage und Breite in Maschen, gemessen ab der linken oberen Ecke des Musters.
function vorlagePruefen(v) {
  if (!istId(v?.id) || ![v.x, v.y, v.b].every(Number.isFinite) || v.b <= 0) return null;
  return { id: v.id, x: v.x, y: v.y, b: v.b, staerke: v.staerke >= 0.1 && v.staerke <= 1 ? v.staerke : 0.7, an: v.an !== false, grund: Number.isInteger(v.grund) && v.grund >= 0 && v.grund < MUSTER_GRENZEN.farben ? v.grund : 0 };
}

// Prüft einen Entwurf (aus Sicherung oder Zwischenspeicher); sonst null.
function entwurfPruefen(e, maschen, reihen) {
  const ganz = (n, max) => Number.isInteger(n) && n >= 1 && n <= max;
  if (!e || !ganz(maschen, MUSTER_GRENZEN.maschen) || !ganz(reihen, MUSTER_GRENZEN.reihen)) return null;
  const farben = (Array.isArray(e.farben) ? e.farben : []).filter(f => /^#[0-9a-f]{6}$/i.test(f)).slice(0, MUSTER_GRENZEN.farben);
  if (!farben.length || typeof e.feld !== 'string' || e.feld.length !== maschen * reihen) return null;
  if ([...e.feld].some(z => !(parseInt(z, 36) < farben.length))) return null;
  const probe = (n, sonst) => +n >= 1 && +n <= MUSTER_GRENZEN.probe ? +n : sonst;
  const vorlage = vorlagePruefen(e.vorlage);
  return { farben, feld: e.feld, mp: probe(e.mp, 20), rp: probe(e.rp, 28), ...(vorlage ? { vorlage } : {}) };
}

// Der angefangene Entwurf bleibt liegen, auch wenn die App geschlossen wird.
const zwischen = {
  lesen() {
    try {
      const e = JSON.parse(localStorage.getItem('entwurf')), g = entwurfPruefen(e, e?.maschen, e?.reihen);
      return g && { ...g, name: String(e.name || ''), maschen: e.maschen, reihen: e.reihen, ...(istId(e.aid) ? { aid: e.aid } : {}), ...(istId(e.bid) ? { bid: e.bid } : {}) };
    } catch { return null; }
  },
  sichern(e) { try { localStorage.setItem('entwurf', JSON.stringify(e)); } catch { hinweis('Der Entwurf ließ sich nicht zwischenspeichern.'); } },
  weg() { localStorage.removeItem('entwurf'); },
  // Entwurf aufgeben; seine Bildvorlage nur löschen, wenn kein gespeichertes Diagramm sie braucht.
  async verwerfen() {
    const e = this.lesen();
    this.weg();
    if (e?.vorlage) await vorlageLoeschen(e.vorlage.id, e);
  },
};
async function vorlageLoeschen(id, e) {
  const a = e.aid && await speicher.holen(e.aid);
  if (a?.bilder?.find(b => b.id === e.bid)?.entwurf?.vorlage?.id !== id) await speicher.bildLoeschen(id);
}

const cm = n => n.toLocaleString('de-DE', { maximumFractionDigits: 1 });
const massText = e => `${e.maschen} Maschen × ${reihenWort(e.reihen)}, gestrickt etwa ${cm(e.maschen / e.mp * 10)} × ${cm(e.reihen / e.rp * 10)}\u00a0cm`;

// Eingabefelder für Größe und Maschenprobe
function musterFelder(e) {
  const feld = (id, titel, wert, max, schritt = 1) => {
    const i = el('input', { id, type: 'number', inputmode: schritt === 1 ? 'numeric' : 'decimal', min: 1, max, step: schritt, value: wert, required: true, oninput: zeigen });
    return [i, el('div', {}, el('label', { for: id }, titel), i)];
  };
  const [m, mFeld] = feld('m-maschen', 'Maschen (Breite)', e.maschen, MUSTER_GRENZEN.maschen);
  const [r, rFeld] = feld('m-reihen', 'Reihen (Höhe)', e.reihen, MUSTER_GRENZEN.reihen);
  const [mp, mpFeld] = feld('m-mp', 'Maschen auf 10 cm', e.mp, MUSTER_GRENZEN.probe, 0.5);
  const [rp, rpFeld] = feld('m-rp', 'Reihen auf 10 cm', e.rp, MUSTER_GRENZEN.probe, 0.5);
  const mass = el('p', { class: 'leise', 'aria-live': 'polite' });
  const lesen = () => {
    const w = { maschen: +m.value, reihen: +r.value, mp: +mp.value, rp: +rp.value };
    const gut = Number.isInteger(w.maschen) && w.maschen >= 1 && w.maschen <= MUSTER_GRENZEN.maschen && Number.isInteger(w.reihen) && w.reihen >= 1 && w.reihen <= MUSTER_GRENZEN.reihen
      && [w.mp, w.rp].every(n => n >= 1 && n <= MUSTER_GRENZEN.probe);
    return gut ? w : null;
  };
  function zeigen() {
    const w = lesen();
    mass.textContent = w ? massText(w) : `Bitte Zahlen eintragen: höchstens ${MUSTER_GRENZEN.maschen} Maschen und ${MUSTER_GRENZEN.reihen} Reihen.`;
  }
  zeigen();
  return { lesen, inhalt: [el('h2', {}, 'Größe des Musters'), el('div', { class: 'paar' }, mFeld, rFeld), el('h2', {}, 'Maschenprobe'), el('div', { class: 'paar' }, mpFeld, rpFeld), mass] };
}

/* Neues Muster anlegen; aid: gleich in dieses Projekt */
async function musterNeu(aid) {
  const a = aid && await speicher.holen(aid);
  const alt = zwischen.lesen();
  const felder = musterFelder({ maschen: 24, reihen: 24, mp: 20, rp: 28 });
  const name = el('input', { id: 'm-name', type: 'text', placeholder: 'z. B. Sternenborte', autocomplete: 'off' });
  app.replaceChildren(
    el('header', { class: 'kopf' }, el('a', { class: 'zurueck', href: a ? `#/a/${a.id}` : '#/' }, a ? kuerzen(a.titel, 28) : 'Übersicht'), el('h1', {}, 'Muster zeichnen')),
    el('main', {},
      alt && el('div', { class: 'angefangen' }, el('p', {}, `Angefangen: „${alt.name}“, ${alt.maschen} × ${alt.reihen}`), el('a', { class: 'knopf haupt', href: '#/malen' }, 'Weiterzeichnen')),
      el('form', { class: 'formular', onsubmit: async ev => {
        ev.preventDefault();
        const w = felder.lesen();
        if (!w) return hinweis('Bitte alle vier Zahlen prüfen.');
        if (alt && !confirm(`Dein angefangener Entwurf „${alt.name}“ wird dabei verworfen. Trotzdem neu beginnen?`)) return;
        await zwischen.verwerfen();
        zwischen.sichern({ ...w, name: name.value.trim() || 'Mein Muster', farben: MUSTER_FARBEN, feld: '0'.repeat(w.maschen * w.reihen), ...(a ? { aid: a.id } : {}) });
        location.hash = '#/malen';
      } },
        el('label', { for: 'm-name' }, 'Name'), name, felder.inhalt,
        el('button', { class: 'knopf haupt breit' }, 'Loslegen'))));
}

/* Gespeichertes Muster wieder öffnen */
async function musterOeffnen(aid, bid) {
  const a = await speicher.holen(aid), b = a?.bilder?.find(x => x.id === bid), alt = zwischen.lesen();
  if (!b?.entwurf) { location.replace('#/'); return; }
  if (alt?.bid !== bid) {
    if (alt && !confirm(`Dein angefangener Entwurf „${alt.name}“ wird dabei verworfen. Trotzdem dieses Muster öffnen?`)) { location.replace(`#/b/${aid}/${bid}`); return; }
    await zwischen.verwerfen();
    zwischen.sichern({ ...b.entwurf, name: b.name || a.titel, maschen: b.maschen, reihen: b.reihen, aid, bid });
  }
  location.replace('#/malen');
}

function farbeLesbar(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  return r * 0.3 + g * 0.59 + b * 0.11 > 140 ? '#202020' : '#ffffff';
}

const GARNFARBEN = ['#ffffff', '#f3ead8', '#dfd0b2', '#ba9a76', '#8a6242', '#4e3524', '#d9d9d9', '#9a9a9a', '#5c5c5c', '#303030', '#000000', '#f2c84b', '#d9902f', '#c65a2e', '#b3282d', '#7d1f35', '#f0b7bd', '#d0648a', '#8a6bb0', '#4d3a73', '#a9cbe3', '#4f86b5', '#233f6b', '#2f7f86', '#a9c4a0', '#6f8f4e', '#55735a', '#234a36'];
function hexZuHsl(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), max = Math.max(r, g, b), d = max - Math.min(r, g, b), l = max - d / 2;
  const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d ? d / (1 - Math.abs(2 * l - 1)) * 100 : 0, l * 100];
}
function hslZuHex(h, s, l) {
  const a = s / 100 * Math.min(l / 100, 1 - l / 100);
  return '#' + [0, 8, 4].map(n => { const k = (n + h / 30) % 12; return Math.round(255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }).join('');
}
// Eigene Farbauswahl: der eingebaute Farbwähler öffnet sich auf dem iPhone nicht zuverlässig.
function farbBlatt(titel, start, beiWahl) {
  let hex = start;
  const probe = el('div', { class: 'farbprobe', role: 'img', 'aria-label': 'Gewählte Farbe' });
  const regler = (id, name, max) => { const i = el('input', { id, type: 'range', min: 0, max, step: 1, oninput: () => { hex = hslZuHex(+ton.value, +satt.value, +hell.value); malen(); } }); return [i, el('label', { for: id }, name)]; };
  const [ton, tonName] = regler('f-ton', 'Farbton', 359), [satt, sattName] = regler('f-satt', 'Kräftigkeit', 100), [hell, hellName] = regler('f-hell', 'Helligkeit', 100);
  const felder = el('div', { class: 'farbfeld' }, GARNFARBEN.map(f => el('button', { type: 'button', class: 'farbe', style: `background:${f}`, 'data-farbe': f, 'aria-label': `Farbe ${f}`, onclick: () => { hex = f; stellen(); malen(); } })));
  const stellen = () => { [ton.value, satt.value, hell.value] = hexZuHsl(hex).map(Math.round); };
  function malen() {
    probe.style.background = hex;
    satt.style.background = `linear-gradient(to right, ${hslZuHex(+ton.value, 0, +hell.value)}, ${hslZuHex(+ton.value, 100, +hell.value)})`;
    hell.style.background = `linear-gradient(to right, #000, ${hslZuHex(+ton.value, +satt.value, 50)}, #fff)`;
    felder.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.farbe === hex)));
  }
  stellen(); malen();
  blatt.replaceChildren(el('div', { class: 'blattkopf' }, el('h2', {}, titel), el('button', { type: 'button', class: 'knopf', onclick: () => blatt.close() }, 'Abbrechen'), el('button', { type: 'button', class: 'knopf haupt', onclick: () => { blatt.close(); beiWahl(hex); } }, 'Übernehmen')),
    probe, felder, el('div', { class: 'farbregler' }, tonName, ton, sattName, satt, hellName, hell));
  blatt.showModal();
  blatt.scrollTop = 0;
}

// Fertiges Diagramm als Bild, mit Reihen- und Maschenzahlen
async function musterBild(e) {
  const v = e.mp / e.rp, zb = Math.max(4, Math.min(40, Math.floor(2200 / Math.max(e.maschen, e.reihen * v)))), zh = zb * v;
  const schrift = Math.max(11, Math.min(20, zb * 0.55)), rand = 8, rechts = schrift * 2.4, unten = schrift * 2;
  const b = e.maschen * zb, h = e.reihen * zh, c = document.createElement('canvas');
  c.width = Math.ceil(b + rand + rechts); c.height = Math.ceil(h + rand + unten);
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  for (let r = 0; r < e.reihen; r++) for (let m = 0; m < e.maschen; m++) {
    x.fillStyle = e.farben[parseInt(e.feld[r * e.maschen + m], 36)];
    x.fillRect(rand + m * zb, rand + r * zh, zb + 0.5, zh + 0.5);
  }
  const strich = (x1, y1, x2, y2, dick) => { x.lineWidth = dick; x.strokeStyle = dick > 1 ? '#444' : '#8a8a8a'; x.beginPath(); x.moveTo(x1, y1); x.lineTo(x2, y2); x.stroke(); };
  for (const dick of [false, true]) {
    for (let m = 0; m <= e.maschen; m++) { const n = e.maschen - m; if ((n % 10 === 0 || m === 0) === dick) strich(rand + m * zb, rand, rand + m * zb, rand + h, dick ? 2 : 1); }
    for (let r = 0; r <= e.reihen; r++) { const n = e.reihen - r; if ((n % 10 === 0 || r === 0) === dick) strich(rand, rand + r * zh, rand + b, rand + r * zh, dick ? 2 : 1); }
  }
  x.fillStyle = '#303030'; x.font = `${schrift}px sans-serif`; x.textBaseline = 'middle';
  const jede = platz => [1, 2, 5, 10, 20, 50].find(n => n * platz >= schrift * 1.3) || 50;
  const zeige = (n, s) => n === 1 || (n % s === 0 && !(s === 2 && n === 2));
  const sr = jede(zh), sm = jede(zb / 1.3);
  for (let n = 1; n <= e.reihen; n++) if (zeige(n, sr)) x.fillText(n, rand + b + 5, rand + (e.reihen - n + 0.5) * zh);
  x.textAlign = 'center';
  for (let n = 1; n <= e.maschen; n++) if (zeige(n, sm)) x.fillText(n, rand + (e.maschen - n + 0.5) * zb, rand + h + schrift);
  const blob = await new Promise((ok, nein) => c.toBlob(z => z ? ok(z) : nein(new Error('Bild')), 'image/png'));
  return { blob, raster: { links: rand / c.width, rechts: (rand + b) / c.width, oben: rand / c.height, unten: (rand + h) / c.height, reihen: e.reihen, maschen: e.maschen } };
}

/* Zeichenfläche */
async function musterMalen() {
  const e = zwischen.lesen();
  if (!e) { location.replace('#/m'); return; }
  const ziel = e.aid && await speicher.holen(e.aid);
  if (!ziel) { delete e.aid; delete e.bid; }
  let vorlageBild = null;
  const vorlageLaden = async () => {
    vorlageBild = null;
    const x = e.vorlage && await speicher.bildHolen(e.vorlage.id);
    if (x) vorlageBild = await bildLaden(x.blob).catch(() => null);
    if (!vorlageBild) delete e.vorlage;
  };
  await vorlageLaden();
  let feld = [...e.feld].map(z => parseInt(z, 36)), farbe = Math.min(1, e.farben.length - 1), werkzeug = 'stift';
  const zurueck = [], vor = [];
  const RAND_R = 30, RAND_U = 20;
  let breite = 0, hoehe = 0, zb = 20, ox = 0, oy = 0;
  const zh = () => zb * e.mp / e.rp;

  const c = el('canvas', { class: 'malen', role: 'img', 'aria-label': 'Zeichenfläche' });
  const h1 = el('h1', {}, e.name), info = el('p', { class: 'leise' });
  const palette = el('div', { class: 'palette', role: 'group', 'aria-label': 'Farben' });
  const werkzeuge = el('div', { class: 'werkzeuge' });
  const leiste = el('div', { class: 'leiste' });
  const wahl = bildWahl(vorlageNehmen);
  app.replaceChildren(
    el('header', { class: 'kopf' }, el('a', { class: 'zurueck', href: ziel ? (e.bid ? `#/b/${e.aid}/${e.bid}` : `#/a/${e.aid}`) : '#/' }, ziel ? kuerzen(ziel.titel, 28) : 'Übersicht'), h1, info),
    el('main', { class: 'mitleiste' }, c, palette, werkzeuge, wahl), leiste);

  // Das Bild scheint durch die Farbe, die als Untergrund liegt. Ist sie ganz übermalt, gilt die häufigste.
  function grundFinden(neu) {
    if (!e.vorlage || (!neu && feld.includes(e.vorlage.grund))) return;
    const n = e.farben.map(() => 0);
    feld.forEach(f => n[f]++);
    e.vorlage.grund = n.indexOf(Math.max(...n));
  }
  const packen = () => feld.map(n => n.toString(36)).join('');
  function ablegen() { grundFinden(); e.feld = packen(); zwischen.sichern(e); }
  const foto = () => JSON.stringify([e.farben, packen(), e.maschen, e.reihen]);
  function merken(davor = foto()) { zurueck.push(davor); if (zurueck.length > 60) zurueck.shift(); vor.length = 0; }
  function laden(t) {
    const [farben, f, maschen, reihen] = JSON.parse(t), anders = maschen !== e.maschen || reihen !== e.reihen;
    Object.assign(e, { farben, maschen, reihen }); feld = [...f].map(z => parseInt(z, 36));
    farbe = Math.min(farbe, farben.length - 1);
    if (anders) einpassen();
    ablegen(); alles();
  }

  function begrenzen() {
    const b = e.maschen * zb, h = e.reihen * zh(), pb = breite - RAND_R, ph = hoehe - RAND_U;
    ox = b <= pb ? (pb - b) / 2 : Math.min(0, Math.max(pb - b, ox));
    oy = h <= ph ? (ph - h) / 2 : Math.min(0, Math.max(ph - h, oy));
  }
  const ganz = () => Math.min((breite - RAND_R) / e.maschen, (hoehe - RAND_U) / (e.reihen * e.mp / e.rp));
  function einpassen() { zb = Math.min(48, ganz()); begrenzen(); }
  function zoomen(f, px = (breite - RAND_R) / 2, py = (hoehe - RAND_U) / 2) {
    const neu = Math.max(Math.min(ganz(), 48), Math.min(60, zb * f)), k = neu / zb;
    ox = px - (px - ox) * k; oy = py - (py - oy) * k; zb = neu;
    begrenzen(); malen();
  }

  let geplant = false;
  function malen() { if (!geplant) { geplant = true; requestAnimationFrame(() => { geplant = false; jetztMalen(); }); } }
  function jetztMalen() {
    const d = devicePixelRatio || 1, x = c.getContext('2d'), h = zh(), pb = breite - RAND_R, ph = hoehe - RAND_U;
    x.setTransform(d, 0, 0, d, 0, 0);
    x.fillStyle = '#262626'; x.fillRect(0, 0, breite, hoehe);
    const m0 = Math.max(0, Math.floor(-ox / zb)), m1 = Math.min(e.maschen, Math.ceil((pb - ox) / zb));
    const r0 = Math.max(0, Math.floor(-oy / h)), r1 = Math.min(e.reihen, Math.ceil((ph - oy) / h));
    x.save(); x.beginPath(); x.rect(0, 0, pb, ph); x.clip();
    const v = vorlageBild && e.vorlage.an ? e.vorlage : null;
    if (v) {
      x.fillStyle = e.farben[v.grund] || e.farben[0]; x.fillRect(ox, oy, e.maschen * zb, e.reihen * h);
      x.save(); x.beginPath(); x.rect(ox, oy, e.maschen * zb, e.reihen * h); x.clip();
      x.globalAlpha = v.staerke;
      x.drawImage(vorlageBild, ox + v.x * zb, oy + v.y * zb, v.b * zb, v.b * zb * vorlageBild.naturalHeight / vorlageBild.naturalWidth);
      x.restore();
    }
    for (let r = r0; r < r1; r++) for (let m = m0; m < m1; m++) {
      if (v && feld[r * e.maschen + m] === v.grund) continue;
      x.fillStyle = e.farben[feld[r * e.maschen + m]];
      x.fillRect(ox + m * zb, oy + r * h, zb + 0.5, h + 0.5);
    }
    const strich = (a, b, f, g, dick) => { x.strokeStyle = dick ? '#5a5a5a' : 'rgb(128 128 128 / .55)'; x.lineWidth = dick ? 1.5 : 0.75; x.beginPath(); x.moveTo(a, b); x.lineTo(f, g); x.stroke(); };
    const fein = Math.min(zb, h) >= 5;
    for (let m = m0; m <= m1; m++) { const dick = (e.maschen - m) % 10 === 0; if (fein || dick) strich(ox + m * zb, oy + r0 * h, ox + m * zb, oy + r1 * h, dick); }
    for (let r = r0; r <= r1; r++) { const dick = (e.reihen - r) % 10 === 0; if (fein || dick) strich(ox + m0 * zb, oy + r * h, ox + m1 * zb, oy + r * h, dick); }
    x.restore();
    x.fillStyle = '#b8b8b8'; x.font = '11px Mulish, sans-serif'; x.textBaseline = 'middle';
    const jede = platz => [1, 2, 5, 10, 20, 50].find(n => n * platz >= 15) || 100;
    const sr = jede(h), sm = jede(zb / 1.4);
    x.textAlign = 'left';
    for (let r = r0; r < r1; r++) { const n = e.reihen - r, y = oy + (r + 0.5) * h; if ((n === 1 || (n % sr === 0 && !(sr === 2 && n === 2))) && y > 5 && y < ph) x.fillText(n, Math.min(pb, ox + e.maschen * zb) + 5, y); }
    x.textAlign = 'center';
    for (let m = m0; m < m1; m++) { const n = e.maschen - m, q = ox + (m + 0.5) * zb; if ((n === 1 || (n % sm === 0 && !(sm === 2 && n === 2))) && q > 5 && q < pb) x.fillText(n, q, Math.min(ph, oy + e.reihen * h) + 11); }
  }

  function alles() {
    h1.textContent = e.name;
    info.textContent = massText(e);
    palette.replaceChildren(...e.farben.map((f, i) => el('button', { class: 'farbe', style: `background:${f};color:${farbeLesbar(f)}`, 'aria-pressed': String(i === farbe), 'aria-label': i === farbe ? `Farbe ${i + 1} ändern` : `Farbe ${i + 1}`, onclick: () => { if (i === farbe && !/hand|bild/.test(werkzeug)) return farbeWaehlen(i); farbe = i; if (/hand|bild/.test(werkzeug)) werkzeug = 'stift'; alles(); } }, i === farbe ? '✓' : '')),
      e.farben.length < MUSTER_GRENZEN.farben ? el('button', { class: 'farbe neu', 'aria-label': 'Farbe hinzufügen', onclick: () => farbeWaehlen(null) }, '+') : '');
    const art = (w, t) => el('button', { class: 'knopf', 'aria-pressed': String(werkzeug === w), onclick: () => { werkzeug = w; alles(); } }, t);
    const v = vorlageBild && e.vorlage;
    werkzeuge.replaceChildren(
      el('div', { class: 'zeile', role: 'group', 'aria-label': 'Werkzeug' }, art('stift', 'Stift'), art('fuellen', 'Füllen'), art('hand', 'Verschieben')),
      el('p', { class: 'leise' }, 'Tippe die gewählte Farbe noch einmal an, um sie zu ändern.'),
      el('div', { class: 'zeile' },
        el('button', { class: 'knopf', 'aria-label': 'Kleiner zeigen', onclick: () => zoomen(1 / 1.5) }, '−'),
        el('button', { class: 'knopf', 'aria-label': 'Größer zeigen', onclick: () => zoomen(1.5) }, '+'),
        el('button', { class: 'knopf', onclick: () => { einpassen(); malen(); } }, 'Alles zeigen'),
        el('button', { class: 'knopf', disabled: !vor.length, onclick: () => { zurueck.push(foto()); laden(vor.pop()); } }, 'Wiederholen')),
      el('div', { class: 'vorlage' }, el('h2', {}, 'Bild zum Nachmalen'), v ? [
        el('p', { class: 'leise' }, werkzeug === 'bild' ? 'Jetzt bewegst du das Bild: mit einem Finger verschieben, mit zwei Fingern vergrößern.' : 'Das Bild scheint durch, wo noch nichts gemalt ist. Im fertigen Diagramm ist es nicht zu sehen.'),
        el('div', { class: 'zeile' }, werkzeug === 'bild' ? el('button', { class: 'knopf haupt', onclick: () => { werkzeug = 'stift'; alles(); } }, 'Bild sitzt') : el('button', { class: 'knopf', onclick: () => { v.an = true; werkzeug = 'bild'; ablegen(); alles(); c.scrollIntoView({ block: 'center' }); } }, 'Bild anpassen'),
          werkzeug === 'bild' && el('button', { class: 'knopf', 'aria-label': 'Bild kleiner', onclick: () => bildZoomen(1 / 1.1) }, '−'),
          werkzeug === 'bild' && el('button', { class: 'knopf', 'aria-label': 'Bild größer', onclick: () => bildZoomen(1.1) }, '+'),
          werkzeug !== 'bild' && el('button', { class: 'knopf', onclick: () => { v.an = !v.an; ablegen(); alles(); } }, v.an ? 'Ausblenden' : 'Einblenden'),
          el('button', { class: 'knopf', onclick: () => wahl.click() }, 'Anderes Bild'),
          el('button', { class: 'knopf gefahr', onclick: vorlageEntfernen }, 'Bild entfernen')),
        el('label', { for: 'v-staerke' }, 'Wie kräftig das Bild durchscheint'),
        el('input', { id: 'v-staerke', type: 'range', min: 10, max: 100, value: Math.round(v.staerke * 100), oninput: ev => { v.staerke = ev.target.value / 100; v.an = true; malen(); }, onchange: () => { ablegen(); alles(); } }),
      ] : el('button', { class: 'knopf', onclick: () => wahl.click() }, 'Bild einfügen')),
      el('p', { class: 'leise' }, 'Mit zwei Fingern verschiebst und vergrößerst du das Muster. Reihe 1 ist unten, Masche 1 rechts.'),
      el('div', { class: 'zeile' },
        el('button', { class: 'knopf', onclick: groesse }, 'Größe und Maschenprobe'),
        el('button', { class: 'knopf', onclick: () => { const t = prompt('Name des Musters', e.name)?.trim(); if (t) { e.name = t; ablegen(); alles(); } } }, 'Umbenennen'),
        el('button', { class: 'knopf gefahr', onclick: async () => { if (confirm(e.bid ? 'Änderungen verwerfen? Das gespeicherte Diagramm bleibt, wie es war.' : 'Diesen Entwurf verwerfen? Das lässt sich nicht rückgängig machen.')) { await zwischen.verwerfen(); location.hash = ziel ? (e.bid ? `#/b/${e.aid}/${e.bid}` : `#/a/${e.aid}`) : '#/'; } } }, 'Verwerfen')));
    leiste.replaceChildren(
      el('button', { class: 'knopf', disabled: !zurueck.length, onclick: () => { vor.push(foto()); laden(zurueck.pop()); } }, 'Rückgängig'),
      el('button', { class: 'knopf haupt', onclick: fertigstellen }, e.bid ? 'Änderungen speichern' : 'Zum Projekt'));
    malen();
  }

  function farbeWaehlen(nr) {
    farbBlatt(nr === null ? 'Neue Farbe' : 'Farbe ändern', nr === null ? '#d9902f' : e.farben[nr], hex => {
      merken();
      if (nr === null) { e.farben = [...e.farben, hex]; farbe = e.farben.length - 1; } else e.farben = e.farben.map((f, i) => i === nr ? hex : f);
      if (/hand|bild/.test(werkzeug)) werkzeug = 'stift';
      ablegen(); alles();
    });
  }

  async function vorlageNehmen(datei) {
    const blob = await alsJpeg(aufLeinwand(await bildLaden(datei), 1600)), alt = e.vorlage?.id, id = neueId();
    await speicher.bildSichern({ id, blob });
    e.vorlage = { id, x: 0, y: 0, b: e.maschen, staerke: 0.7, an: true, grund: 0 };
    grundFinden(true);
    await vorlageLaden();
    // So einpassen, dass das ganze Bild ins Muster passt.
    const hoch = e.reihen * e.mp / e.rp, v = vorlageBild.naturalHeight / vorlageBild.naturalWidth;
    e.vorlage.b = Math.min(e.maschen, hoch / v);
    e.vorlage.x = (e.maschen - e.vorlage.b) / 2; e.vorlage.y = (hoch - e.vorlage.b * v) / 2;
    werkzeug = 'bild';
    ablegen(); alles();
    c.scrollIntoView({ block: 'center' });
    if (alt) await vorlageLoeschen(alt, e);
  }
  async function vorlageEntfernen() {
    if (!confirm('Das Bild zum Nachmalen entfernen? Dein gezeichnetes Muster bleibt.')) return;
    const id = e.vorlage.id;
    delete e.vorlage; vorlageBild = null;
    if (werkzeug === 'bild') werkzeug = 'stift';
    ablegen(); alles();
    await vorlageLoeschen(id, e);
  }
  // px, py: Punkt auf der Zeichenfläche, der beim Vergrößern stehen bleibt
  function bildZoomen(f, px, py) {
    const v = e.vorlage, neu = Math.max(e.maschen * 0.1, Math.min(e.maschen * 20, v.b * f)), k = neu / v.b;
    const qx = px === undefined ? v.x + v.b / 2 : (px - ox) / zb, qy = py === undefined ? v.y + v.b * vorlageBild.naturalHeight / vorlageBild.naturalWidth / 2 : (py - oy) / zb;
    v.x = qx - (qx - v.x) * k; v.y = qy - (qy - v.y) * k; v.b = neu;
    if (px === undefined) ablegen();
    malen();
  }

  function groesse() {
    const felder = musterFelder(e);
    blatt.replaceChildren(el('form', { method: 'dialog', class: 'formular', onsubmit: ev => {
      ev.preventDefault();
      const w = felder.lesen();
      if (!w) return hinweis('Bitte alle vier Zahlen prüfen.');
      const weg = feld.some((n, i) => n && ((i / e.maschen | 0) < e.reihen - w.reihen || i % e.maschen < e.maschen - w.maschen));
      if (weg && !confirm('Dabei wird oben oder links etwas vom Muster abgeschnitten. Trotzdem ändern?')) return;
      if (w.maschen !== e.maschen || w.reihen !== e.reihen) {
        merken();
        const neu = Array(w.maschen * w.reihen).fill(0);
        for (let r = 1; r <= Math.min(w.reihen, e.reihen); r++) for (let m = 1; m <= Math.min(w.maschen, e.maschen); m++) neu[(w.reihen - r) * w.maschen + w.maschen - m] = feld[(e.reihen - r) * e.maschen + e.maschen - m];
        feld = neu;
      }
      if (e.vorlage) { e.vorlage.x += w.maschen - e.maschen; e.vorlage.y += w.reihen * w.mp / w.rp - e.reihen * e.mp / e.rp; }
      Object.assign(e, w);
      blatt.close(); einpassen(); ablegen(); alles();
    } },
      el('div', { class: 'blattkopf' }, el('h2', {}, 'Größe'), el('button', { type: 'button', class: 'knopf', onclick: () => blatt.close() }, 'Abbrechen'), el('button', { class: 'knopf haupt' }, 'Übernehmen')),
      felder.inhalt, el('p', { class: 'leise' }, 'Neue Reihen kommen oben dazu, neue Maschen links.')));
    blatt.showModal();
    blatt.scrollTop = 0;
  }

  async function ablegenIn(a) {
    const { blob, raster } = await musterBild(e), entwurf = { farben: e.farben, feld: e.feld, mp: e.mp, rp: e.rp, ...(e.vorlage ? { vorlage: e.vorlage } : {}) };
    a.bilder ||= [];
    let b = e.bid && a.bilder.find(x => x.id === e.bid);
    const alteVorlage = b && b.entwurf?.vorlage?.id;
    if (b) {
      await speicher.bildSichern({ id: b.id, blob });
      Object.assign(b, raster, { name: e.name, entwurf, erledigt: b.erledigt.filter(n => n <= e.reihen), notizen: Object.fromEntries(Object.entries(b.notizen).filter(([n]) => +n <= e.reihen)) });
    } else b = await schriftAnlegen(a, blob, raster, { name: e.name, entwurf });
    a.genutzt = Date.now();
    await speicher.sichern(a);
    if (alteVorlage && alteVorlage !== e.vorlage?.id) await speicher.bildLoeschen(alteVorlage);
    zwischen.weg();
    navigator.storage?.persist?.();
    hinweis('Als Diagramm gespeichert');
    location.hash = `#/b/${a.id}/${b.id}`;
  }
  async function fertigstellen() {
    ablegen();
    await kette;
    const sicher = async id => {
      const a = id ? await speicher.holen(id) : leereAnleitung(e.name);
      if (!a) return hinweis('Dieses Projekt gibt es nicht mehr.');
      try { await ablegenIn(a); } catch { hinweis('Speichern hat nicht geklappt. Dein Entwurf bleibt erhalten.'); }
    };
    if (e.aid) return sicher(e.aid);
    const liste = (await speicher.alle()).sort((p, q) => q.genutzt - p.genutzt);
    const nehmen = id => { blatt.close(); sicher(id); };
    blatt.replaceChildren(el('div', { class: 'blattkopf' }, el('h2', {}, 'In welches Projekt?'), el('button', { class: 'knopf', onclick: () => blatt.close() }, 'Abbrechen')),
      el('div', { class: 'auswahlliste' }, el('button', { class: 'knopf haupt', onclick: () => nehmen(null) }, 'Neues Projekt'),
        liste.map(a => el('button', { class: 'knopf', onclick: () => nehmen(a.id) }, kuerzen(a.titel, 60)))));
    blatt.showModal();
    blatt.scrollTop = 0;
  }

  /* Finger, Stift und Maus */
  const finger = new Map();
  let davor = null, letzte = null, griff = null;
  const ort = ev => { const r = c.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; };
  const zelle = p => {
    if (p.x > breite - RAND_R || p.y > hoehe - RAND_U) return null;
    const m = Math.floor((p.x - ox) / zb), r = Math.floor((p.y - oy) / zh());
    return m >= 0 && r >= 0 && m < e.maschen && r < e.reihen ? { m, r } : null;
  };
  const setzen = (m, r) => { feld[r * e.maschen + m] = farbe; };
  function linie(a, b) {
    const n = Math.max(Math.abs(b.m - a.m), Math.abs(b.r - a.r), 1);
    for (let i = 0; i <= n; i++) setzen(Math.round(a.m + (b.m - a.m) * i / n), Math.round(a.r + (b.r - a.r) * i / n));
  }
  function fuellen({ m, r }) {
    const alt = feld[r * e.maschen + m], stapel = [[m, r]];
    if (alt === farbe) return;
    while (stapel.length) {
      const [x, y] = stapel.pop();
      if (x < 0 || y < 0 || x >= e.maschen || y >= e.reihen || feld[y * e.maschen + x] !== alt) continue;
      setzen(x, y);
      stapel.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
  }
  const lage = () => { const p = [...finger.values()], q = p[1] || p[0]; return { x: (p[0].x + q.x) / 2, y: (p[0].y + q.y) / 2, w: Math.hypot(p[0].x - q.x, p[0].y - q.y) }; };
  function strichEnde(verwerfen) {
    if (davor === null) return;
    const vorher = davor;
    davor = letzte = null;
    if (verwerfen) { feld = [...JSON.parse(vorher)[1]].map(z => parseInt(z, 36)); malen(); return; }
    if (vorher === foto()) return;
    merken(vorher); ablegen(); alles();
  }
  c.addEventListener('pointerdown', ev => {
    ev.preventDefault();
    try { c.setPointerCapture(ev.pointerId); } catch { /* Zeiger schon weg */ }
    finger.set(ev.pointerId, ort(ev));
    if (finger.size > 1 || /hand|bild/.test(werkzeug)) { strichEnde(true); griff = lage(); return; }
    const z = zelle(ort(ev));
    davor = foto();
    if (!z) return;
    if (werkzeug === 'fuellen') fuellen(z); else { setzen(z.m, z.r); letzte = z; }
    malen();
  });
  c.addEventListener('pointermove', ev => {
    if (!finger.has(ev.pointerId)) return;
    finger.set(ev.pointerId, ort(ev));
    if (griff) {
      const l = lage();
      if (werkzeug === 'bild' && e.vorlage) {
        e.vorlage.x += (l.x - griff.x) / zb; e.vorlage.y += (l.y - griff.y) / zb;
        if (finger.size > 1 && griff.w > 20) bildZoomen(l.w / griff.w, l.x, l.y); else malen();
        griff = l;
        return;
      }
      ox += l.x - griff.x; oy += l.y - griff.y;
      if (finger.size > 1 && griff.w > 20) zoomen(l.w / griff.w, l.x, l.y); else { begrenzen(); malen(); }
      griff = l;
      return;
    }
    if (davor === null || werkzeug !== 'stift') return;
    for (const q of ev.getCoalescedEvents?.().length ? ev.getCoalescedEvents() : [ev]) {
      const z = zelle(ort(q));
      if (z) { if (letzte) linie(letzte, z); else setzen(z.m, z.r); }
      letzte = z;
    }
    malen();
  });
  const los = ev => {
    if (!finger.delete(ev.pointerId)) return;
    if (griff) { griff = finger.size ? lage() : null; if (!griff && werkzeug === 'bild') ablegen(); } else strichEnde(ev.type === 'pointercancel');
  };
  c.addEventListener('pointerup', los);
  c.addEventListener('pointercancel', los);
  c.addEventListener('wheel', ev => { ev.preventDefault(); if (ev.ctrlKey) { const p = ort(ev); zoomen(Math.exp(-ev.deltaY / 100), p.x, p.y); } else { ox -= ev.deltaX; oy -= ev.deltaY; begrenzen(); malen(); } }, { passive: false });

  const waechter = new ResizeObserver(() => {
    const r = c.getBoundingClientRect(), d = devicePixelRatio || 1, erst = !breite;
    if (!r.width || (r.width === breite && r.height === hoehe)) return;
    breite = r.width; hoehe = r.height;
    c.width = Math.round(breite * d); c.height = Math.round(hoehe * d);
    if (erst || zb < ganz()) einpassen(); else begrenzen();
    jetztMalen();
  });
  waechter.observe(c);
  addEventListener('hashchange', () => waechter.disconnect(), { once: true });
  alles();
  scrollTo(0, 0);
}
