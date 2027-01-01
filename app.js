const app = document.getElementById('app');
const blatt = document.getElementById('blatt');
const neueId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const istId = t => typeof t === 'string' && /^[a-z0-9]+$/.test(t);
const fertig = s => s.ist >= s.soll;
const kuerzen = (t, n) => t.length > n ? t.slice(0, n - 1) + '…' : t;

// Baut Elemente; Texte landen nie als HTML in der Seite.
function el(name, eig = {}, ...kinder) {
  const e = document.createElement(name);
  for (const [k, v] of Object.entries(eig)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'value') e.value = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kinder.flat().filter(k => k != null && k !== false));
  return e;
}

let hinweisZeit;
function hinweis(text) {
  const h = document.getElementById('hinweis');
  h.textContent = text;
  h.classList.add('da');
  clearTimeout(hinweisZeit);
  hinweisZeit = setTimeout(() => h.classList.remove('da'), 3500);
}

let kette = Promise.resolve();
function sichern(a) {
  const kopie = structuredClone(a);
  kette = kette.then(() => speicher.sichern(kopie))
    .catch(() => hinweis('Speichern hat nicht geklappt. Ist auf dem Gerät noch Platz?'));
  return kette;
}

function stand(a) {
  const r = a.schritte.filter(s => s.art === 'reihe');
  const b = a.bilder || [];
  return { fertig: r.filter(fertig).length + b.reduce((n, x) => n + x.erledigt.length, 0), alle: r.length + b.reduce((n, x) => n + x.reihen, 0), reihen: r.length };
}

function strickband({ fertig: f, alle }) {
  const p = alle ? f / alle * 100 : 0;
  return el('div', { class: 'band', role: 'progressbar', 'aria-label': 'Fortschritt', 'aria-valuemin': 0, 'aria-valuemax': alle, 'aria-valuenow': f },
    el('div', { style: `width:${p}%` }));
}

const reihenWort = n => n === 1 ? '1 Reihe' : `${n} Reihen`;
const zuSchritten = roh => roh.map(s => ({ id: neueId(), ist: 0, notiz: '', ...s }));

/* ---------- Übersicht ---------- */
const anhaenge = a => [...(a.bilder || []).flatMap(b => b.entwurf?.vorlage ? [b.id, b.entwurf.vorlage.id] : [b.id]), ...(a.pdf ? [a.pdf.id] : [])];
const nurEinBild = a => !a.schritte.length && !a.pdf && a.bilder?.length === 1;
const adresse = a => nurEinBild(a) ? `#/b/${a.id}/${a.bilder[0].id}` : `#/a/${a.id}`;
const leereAnleitung = titel => ({ id: neueId(), titel, quelle: '', erstellt: Date.now(), genutzt: Date.now(), schritte: [], bilder: [] });

function kachel(titel, text, eig) {
  return el(eig.href ? 'a' : 'button', { ...eig, class: `kachel ${eig.class || ''}` }, el('strong', {}, titel), el('span', {}, text));
}

async function uebersicht() {
  const liste = (await speicher.alle()).sort((x, y) => y.genutzt - x.genutzt);
  const datei = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: einspielen });
  const pdf = el('input', { type: 'file', accept: '.pdf,application/pdf', hidden: true, onchange: () => {
    const d = pdf.files[0];
    pdf.value = '';
    if (d) pdfEinlesen(d);
  } });
  const bild = bildWahl(async d => {
    const a = leereAnleitung(d.name && !/^(image|img)/i.test(d.name) ? d.name.replace(/\.[^.]+$/, '') : 'Diagramm');
    const neu = await bildAnhaengen(a, d);
    navigator.storage?.persist?.();
    location.hash = zielNach(a, neu);
  });
  app.replaceChildren(
    el('header', { class: 'kopf' }, el('h1', {}, 'Woolly Thoughts')),
    el('main', {},
      el('div', { class: 'kacheln' },
        kachel('PDF hochladen', 'Die App sucht die Diagramme heraus und macht sie zum Abhaken bereit.', { class: 'gross', onclick: () => pdf.click() }),
        kachel('Diagramm als Bild', 'Foto oder Screenshot', { onclick: () => bild.click() }),
        kachel('Text einfügen', 'Reihen zum Abhaken', { href: '#/neu' }),
        kachel('Muster zeichnen', 'Eigene Strickmuster in deiner Maschenprobe', { class: 'quer', href: '#/m' })),
      pdf, bild,
      el('h2', { class: 'abschnitt' }, 'Meine Anleitungen'),
      liste.length
        ? el('ul', { class: 'liste' }, liste.map(a => {
            const s = stand(a), n = a.bilder?.length || 0;
            return el('li', {}, el('a', { href: adresse(a) },
              el('strong', {}, a.titel),
              s.alle ? strickband(s) : null,
              el('span', { class: 'leise' }, [
                !s.alle ? 'Nichts zum Abhaken' : s.fertig === s.alle ? 'Fertig gestrickt' : `${s.fertig} von ${reihenWort(s.alle)}`,
                a.pdf && 'PDF', n > 1 && `${n} Diagramme`].filter(Boolean).join(' · '))));
          }))
        : el('p', { class: 'leer leise' }, 'Noch leer. Lade oben deine erste Anleitung hoch.'),
      el('section', { class: 'sicherung' },
        el('h2', {}, 'Sicherung'),
        el('p', { class: 'leise' }, 'Deine Anleitungen liegen nur auf diesem Gerät. Speichere ab und zu eine Sicherung, zum Beispiel in iCloud Drive.'),
        el('div', { class: 'zeile' },
          el('button', { class: 'knopf', onclick: ausgeben, disabled: !liste.length }, 'Sicherung speichern'),
          el('button', { class: 'knopf', onclick: () => datei.click() }, 'Sicherung einspielen')),
        datei)));
}

const alsText = blob => new Promise((ok, nein) => {
  const l = new FileReader();
  l.onload = () => ok(l.result);
  l.onerror = () => nein(l.error);
  l.readAsDataURL(blob);
});
function alsBlob(t) {
  const m = typeof t === 'string' && t.match(/^data:(image\/(?:jpeg|png)|application\/pdf);base64,/);
  if (!m) return null;
  return new Blob([Uint8Array.from(atob(t.slice(m[0].length)), z => z.charCodeAt(0))], { type: m[1] });
}

async function ausgeben() {
  const name = `Woolly-Thoughts-Sicherung-${new Date().toISOString().slice(0, 10)}.json`;
  const anleitungen = await speicher.alle();
  // Stückweise zusammensetzen, damit große PDFs nicht als ein Riesentext im Speicher liegen.
  const teile = [`{"app":"maschenwerk","version":3,"anleitungen":${JSON.stringify(anleitungen)},"bilder":{`];
  let erstes = true;
  for (const id of anleitungen.flatMap(anhaenge)) {
    const x = await speicher.bildHolen(id);
    if (!x) continue;
    teile.push(new Blob([`${erstes ? '' : ','}"${id}":"${await alsText(x.blob)}"`]));
    erstes = false;
  }
  teile.push('}}');
  const datei = new File(teile, name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [datei] }) && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ files: [datei] }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(datei);
  el('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function bildPruefen(b) {
  const anteil = (v, sonst) => v >= 0 && v <= 1 ? +v : sonst;
  const reihen = Math.min(400, Math.max(1, Math.floor(+b.reihen) || 1));
  const gueltig = n => Number.isInteger(+n) && +n >= 1 && +n <= reihen;
  let oben = anteil(b.oben, 0), unten = anteil(b.unten, 1);
  if (unten <= oben) { oben = 0; unten = 1; }
  const entwurf = b.entwurf && entwurfPruefen(b.entwurf, Math.floor(+b.maschen), reihen);
  return { id: b.id, ...(entwurf ? { entwurf } : {}), name: typeof b.name === 'string' ? b.name : '', reihen, maschen: Math.max(0, Math.floor(+b.maschen) || 0),
    oben, unten, links: anteil(b.links, 0), rechts: anteil(b.rechts, 1), vonUnten: b.vonUnten !== false, erkannt: !!b.erkannt,
    erledigt: [...new Set((Array.isArray(b.erledigt) ? b.erledigt : []).filter(gueltig).map(Number))], runde: Math.max(1, Math.floor(+b.runde) || 1),
    ...(b.seite >= 1 && b.ort ? { seite: Math.floor(+b.seite), ort: { x: anteil(b.ort.x, 0), y: anteil(b.ort.y, 0), b: anteil(b.ort.b, 0), h: anteil(b.ort.h, 0) } } : {}),
    notizen: Object.fromEntries(Object.entries(b.notizen || {}).filter(([n, t]) => gueltig(n) && typeof t === 'string')) };
}

function pruefen(a) {
  if (!a || typeof a.titel !== 'string' || !Array.isArray(a.schritte)) throw new Error('unbekannt');
  const text = t => typeof t === 'string' ? t : '';
  return {
    id: istId(a.id) ? a.id : neueId(),
    titel: a.titel, quelle: text(a.quelle), erstellt: +a.erstellt || Date.now(), genutzt: +a.genutzt || Date.now(),
    bilder: (Array.isArray(a.bilder) ? a.bilder : []).filter(b => istId(b?.id)).map(bildPruefen),
    ...(typeof a.absaetze === 'boolean' ? { absaetze: a.absaetze } : {}),
    ...(a.klapp && typeof a.klapp === 'object' ? { klapp: Object.fromEntries(Object.entries(a.klapp).filter(([k, v]) => istId(k) && typeof v === 'boolean')) } : {}),
    ...(typeof a.groesse === 'string' ? { groesse: a.groesse } : {}),
    ...(Array.isArray(a.groessen) ? { groessen: a.groessen.filter(g => typeof g === 'string').slice(0, 20) } : {}),
    ...(istId(a.pdf?.id) ? { pdf: { id: a.pdf.id, seiten: Math.max(1, Math.floor(+a.pdf.seiten) || 1) } } : {}),
    schritte: a.schritte.map(s => ({
      id: istId(s.id) ? s.id : neueId(),
      art: ['reihe', 'text', 'titel'].includes(s.art) ? s.art : 'text',
      label: text(s.label), text: text(s.text), notiz: text(s.notiz),
      ...(['vorab', 'tipps', 'teil'].includes(s.bereich) ? { bereich: s.bereich } : {}),
      ...(s.erledigt === true ? { erledigt: true } : {}), ...(+s.zaehler >= 1 ? { zaehler: Math.min(9999, Math.floor(+s.zaehler)) } : {}),
      soll: Math.max(1, Math.floor(+s.soll) || 1), ist: Math.max(0, Math.floor(+s.ist) || 0),
    })),
  };
}

async function einspielen(e) {
  const datei = e.target.files[0];
  e.target.value = '';
  if (!datei) return;
  try {
    const d = JSON.parse(await datei.text());
    if (d.app !== 'maschenwerk') throw new Error('unbekannt');
    const neu = d.anleitungen.map(pruefen);
    const bilder = [];
    const anhang = (id, art) => {
      const blob = alsBlob(d.bilder?.[id]);
      if (!blob?.type.startsWith(art)) return false;
      bilder.push({ id, blob });
      return true;
    };
    for (const a of neu) {
      a.bilder = a.bilder.filter(b => anhang(b.id, 'image/'));
      for (const b of a.bilder) if (b.entwurf?.vorlage && !anhang(b.entwurf.vorlage.id, 'image/')) delete b.entwurf.vorlage;
      if (a.pdf && !anhang(a.pdf.id, 'application/pdf')) delete a.pdf;
    }
    const da = new Set((await speicher.alle()).map(a => a.id));
    const doppelt = neu.filter(a => da.has(a.id)).length;
    if (doppelt && !confirm(`${doppelt} Anleitung(en) gibt es hier schon. Mit dem Stand aus der Sicherung überschreiben?`)) return;
    await speicher.alleSichern(neu, bilder);
    hinweis(`${neu.length} Anleitung(en) eingespielt`);
    uebersicht();
  } catch { hinweis('Diese Datei ist keine Sicherung aus dieser App.'); }
}

/* ---------- Neue Anleitung ---------- */
function neu() {
  const titel = el('input', { id: 'titel', type: 'text', placeholder: 'z. B. Mütze mit Zopfmuster', autocomplete: 'off' });
  const text = el('textarea', { id: 'text', rows: 12, placeholder: 'Reihe 1: 2 re, 2 li …\nReihe 2: …', oninput: zeigen });
  const ergebnis = el('div', { class: 'vorschau' });
  const los = el('button', { class: 'knopf haupt breit', disabled: true, onclick: anlegen }, 'Anleitung speichern');
  let schritte = [];

  function zeigen() {
    schritte = aufteilen(text.value);
    const n = schritte.filter(s => s.art === 'reihe').length;
    los.disabled = !schritte.length;
    ergebnis.replaceChildren(...(schritte.length ? [
      el('h2', {}, `${reihenWort(n)} zum Abhaken`),
      el('p', { class: 'leise' }, 'Passt etwas nicht? Nach dem Speichern kannst du jede Zeile ändern, trennen oder verbinden.'),
      el('ol', {}, schritte.slice(0, 40).map(s => el('li', { class: s.art },
        s.label && el('b', {}, s.label + ' '), kuerzen(s.text, 90), s.soll > 1 && el('span', { class: 'mal' }, ` ${s.soll}×`)))),
      schritte.length > 40 && el('p', { class: 'leise' }, `und ${schritte.length - 40} weitere Zeilen`),
    ].filter(Boolean) : []));
  }

  async function anlegen() {
    const erster = schritte.find(s => s.art === 'titel');
    const a = { id: neueId(), titel: titel.value.trim() || erster?.text || 'Ohne Titel', quelle: text.value,
      erstellt: Date.now(), genutzt: Date.now(), schritte: zuSchritten(schritte), bilder: [] };
    los.disabled = true;
    try { await speicher.sichern(a); }
    catch { los.disabled = false; hinweis('Speichern hat nicht geklappt. Ist auf dem Gerät noch Platz?'); return; }
    navigator.storage?.persist?.();
    location.replace(`#/a/${a.id}`);
  }

  app.replaceChildren(
    el('header', { class: 'kopf' }, el('a', { class: 'zurueck', href: '#/' }, 'Übersicht'), el('h1', {}, 'Text einfügen')),
    el('main', { class: 'formular' },
      el('label', { for: 'titel' }, 'Name'), titel,
      el('label', { for: 'text' }, 'Text der Anleitung'), text,
      ergebnis, los));
}

/* ---------- Stricken ---------- */
let wach = null, wachGewollt = false;
async function wachHalten() {
  if (!wachGewollt || document.visibilityState !== 'visible') return;
  try { wach = await navigator.wakeLock.request('screen'); } catch { wach = null; }
}
document.addEventListener('visibilitychange', wachHalten);

async function stricken(id) {
  const a = await speicher.holen(id);
  if (!a) { location.replace('#/'); return; }
  if (a.pdf && a.absaetze === undefined) {
    // Aus einer früheren Fassung: Reihen wieder zu Absätzen machen, sofern noch nichts eingetragen ist.
    a.absaetze = false;
    if (!a.schritte.some(s => s.ist || s.notiz)) {
      try { await textNeuLesen(a); a.schritte = zuSchritten(absaetze(a.quelle)); a.absaetze = true; } catch { /* Text bleibt, wie er ist */ }
    }
  }
  a.genutzt = Date.now();
  sichern(a);
  wachGewollt = 'wakeLock' in navigator;
  wachHalten();

  const verlauf = [];
  const liste = el('ol', { class: 'reihen' });
  const groessen = el('div', { class: 'groessen' });
  const oben = el('div', { class: 'stand' });
  const leiste = el('div', { class: 'leiste' });
  const wahl = bildWahl(async datei => {
    await kette;
    const neu = await bildAnhaengen(a, datei);
    if (neu.length > 1) stricken(a.id); else location.hash = zielNach(a, neu);
  });
  const vorschauen = [];
  addEventListener('hashchange', () => vorschauen.forEach(URL.revokeObjectURL), { once: true });
  const karte = (b, i) => {
    const img = el('img', { alt: '', loading: 'lazy' }), s = { fertig: b.erledigt.length, alle: b.reihen };
    speicher.bildHolen(b.id).then(x => { if (x) { img.src = URL.createObjectURL(x.blob); vorschauen.push(img.src); } });
    return el('li', {}, el('a', { href: `#/b/${a.id}/${b.id}` }, el('span', { class: 'bildchen' }, img),
      el('strong', {}, b.name || `Diagramm ${i + 1}`), strickband(s), el('span', { class: 'leise' }, `${s.fertig} von ${reihenWort(s.alle)}`)));
  };
  const schriften = el('section', { class: 'schriften' },
    a.bilder?.length ? [el('h2', {}, a.bilder.length === 1 ? '1 Diagramm' : `${a.bilder.length} Diagramme`), el('ul', { class: 'karten' }, a.bilder.map(karte))]
      : a.pdf && el('p', { class: 'leise' }, 'In dieser PDF hat die App kein Diagramm gefunden. Öffne die Original-PDF, um eines selbst zu markieren.'),
    el('div', { class: 'zeile' },
      a.pdf && el('a', { class: 'knopf', href: `#/p/${a.id}` }, 'Original-PDF ansehen'),
      el('button', { class: 'knopf', onclick: () => wahl.click() }, 'Diagramm als Bild hinzufügen'),
      el('a', { class: 'knopf', href: `#/m/${a.id}` }, 'Muster zeichnen')), wahl,
    a.schritte.length ? el('h2', { class: 'abschnitt' }, a.absaetze ? 'Anleitung' : 'Text zum Abhaken') : null);
  liste.classList.toggle('lesen', !!a.absaetze);
  const absatzStand = el('p', { class: 'leise' });
  if (a.absaetze) schriften.append(absatzStand);
  app.replaceChildren(
    el('header', { class: 'kopf' },
      el('a', { class: 'zurueck', href: '#/' }, 'Übersicht'),
      el('h1', {}, a.titel),
      oben),
    el('main', { class: 'mitleiste' }, schriften, groessen, liste,
      el('div', { class: 'zeile verwalten' }, [
        a.pdf && a.quelle && el('button', { class: 'knopf', onclick: umstellen }, a.absaetze ? 'Text in Reihen zum Abhaken aufteilen' : 'Text in Absätzen zeigen'),
        el('button', { class: 'knopf', onclick: umbenennen }, 'Umbenennen'),
        !a.absaetze && el('button', { class: 'knopf', onclick: vonVorn }, 'Von vorn beginnen'),
        el('button', { class: 'knopf gefahr', onclick: weg }, 'Löschen')].filter(Boolean))),
    leiste);

  const aktuell = () => a.schritte.find(s => s.art === 'reihe' && !fertig(s));
  const name = s => s.label || kuerzen(s.text, 24) || 'Reihe';

  function merken() {
    verlauf.push(structuredClone(a.schritte));
    if (verlauf.length > 50) verlauf.shift();
  }
  function aendern(f) { merken(); f(); zeichnen(); sichern(a); }

  function antippen(s) {
    aendern(() => { s.ist = fertig(s) ? (s.soll > 1 ? s.soll - 1 : 0) : s.ist + 1; });
  }
  function weiter() {
    const s = aktuell();
    if (!s) return;
    aendern(() => s.ist++);
    hinschauen(true);
  }
  function hinschauen(sanft) {
    const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
    liste.querySelector('.jetzt')?.scrollIntoView({ block: 'center', behavior: sanft && !ruhig ? 'smooth' : 'auto' });
  }

  let alleGroessen = [];
  const namen = () => a.groessen?.length ? a.groessen : groessenFinden(a.schritte.map(s => s.text).join('\n'));
  function mitGroesse(text) {
    if (!a.groesse) return text;
    return nachGroesse(text, alleGroessen, a.groesse).map(t =>
      t.wert === undefined ? t.text : el(t.wert ? 'strong' : 'span', { class: t.wert ? 'meine' : 'andere' }, t.text));
  }
  function groessenZeigen() {
    alleGroessen = namen();
    groessen.hidden = !a.schritte.length;
    groessen.replaceChildren(
      ...(alleGroessen.length ? [el('p', { id: 'g-titel' }, 'Meine Größe'),
        el('div', { class: 'zeile', role: 'group', 'aria-labelledby': 'g-titel' }, alleGroessen.map(g =>
          el('button', { class: 'knopf', 'aria-pressed': String(g === a.groesse), onclick: () => {
            const stelle = scrollY;
            if (g === a.groesse) delete a.groesse; else a.groesse = g;
            groessenZeigen(); zeichnen(); sichern(a);
            scrollTo(0, stelle);
          } }, g)))] : []),
      el('button', { class: 'textknopf', onclick: groessenEintragen }, alleGroessen.length ? 'Größen ändern' : 'Größen eintragen'));
  }
  function groessenEintragen() {
    const t = prompt('Alle Größen in der Reihenfolge der Anleitung, mit Komma getrennt. Leer lassen, damit die App selbst sucht.', alleGroessen.join(', '));
    if (t === null) return;
    const neu = [...new Set(t.split(',').map(x => x.trim()).filter(Boolean))];
    if (neu.length === 1) return hinweis('Bitte mindestens zwei Größen eintragen.');
    if (neu.length) a.groessen = neu; else delete a.groessen;
    if (!namen().includes(a.groesse)) delete a.groesse;
    groessenZeigen(); zeichnen(); sichern(a);
  }

  /* Teile zum Ein- und Ausklappen. Einleitung und Tipps sind anfangs zu. */
  let teile = [];
  const istOffen = g => a.klapp?.[g.id] ?? g.art === 'teil';
  const klappen = (g, offen) => { a.klapp = { ...a.klapp, [g.id]: offen }; };
  const klappAlle = el('button', { class: 'textknopf', hidden: true, onclick: () => {
    const auf = !teile.some(istOffen);
    teile.forEach(g => klappen(g, auf));
    zeichnen(); sichern(a);
  } });
  schriften.append(klappAlle);
  function teilZeigen(g, zeileFuer) {
    const inhalt = el('ol', { class: 'teilinhalt', id: `t-${g.id}` }), stand = el('small');
    const knopf = el('button', { class: 'klapp', 'aria-controls': `t-${g.id}`, onclick: () => { klappen(g, !istOffen(g)); zeigen(); klappWort(); sichern(a); } },
      el('span', { class: 'pfeil', 'aria-hidden': 'true' }), el('span', {}, g.titel, stand));
    const e = el('li', { class: `teil ${g.art}` }, el('div', { class: 'teilkopf' }, el('h2', {}, knopf),
      g.kopf && el('button', { class: 'mehr', 'aria-label': `${g.titel}: Notiz und Bearbeiten`, onclick: () => oeffnen(g.kopf) })),
      g.kopf?.notiz && el('button', { class: 'notiz', onclick: () => oeffnen(g.kopf) }, g.kopf.notiz), inhalt);
    g.zaehlen = () => {
      const alle = g.schritte.filter(istAbsatz), n = alle.filter(s => s.erledigt).length;
      stand.textContent = !alle.length || g.art !== 'teil' ? '' : n === alle.length ? 'Erledigt' : n ? `${n} von ${alle.length} erledigt` : '';
      e.classList.toggle('ganz', !!alle.length && n === alle.length);
    };
    function zeigen() {
      const offen = istOffen(g);
      knopf.setAttribute('aria-expanded', String(offen));
      inhalt.hidden = !offen;
      if (offen && !inhalt.childElementCount) inhalt.append(...g.schritte.map(zeileFuer));
    }
    zeigen();
    return e;
  }
  const klappWort = () => { klappAlle.textContent = teile.some(istOffen) ? 'Alle Teile einklappen' : 'Alle Teile ausklappen'; };

  const istAbsatz = s => a.absaetze && s.art === 'text' && /[\p{L}\d]/u.test(s.text);
  function absatzZaehlen() {
    const alle = (teile.length ? teile.filter(g => g.art === 'teil').flatMap(g => g.schritte) : a.schritte).filter(istAbsatz);
    teile.forEach(g => g.zaehlen?.());
    absatzStand.textContent = `${alle.filter(s => s.erledigt).length} von ${alle.length} Absätzen erledigt`;
  }
  function absatzLeiste(s, zeile) {
    const zahl = el('b'), wort = el('small'), was = kuerzen(s.text, 30);
    const haken = el('button', { class: 'erledigt', onclick: () => { if (s.erledigt) delete s.erledigt; else s.erledigt = true; zeigen(); sichern(a); } },
      el('span', { class: 'kasten', 'aria-hidden': 'true' }), 'Erledigt');
    haken.setAttribute('aria-label', `Erledigt: ${was}`);
    const minus = el('button', { class: 'minus', 'aria-label': 'Eine Reihe zurück', onclick: () => stellen((s.zaehler || 0) - 1) }, '−');
    function stellen(n) {
      n = Math.min(9999, Math.max(0, n));
      if (n) s.zaehler = n; else delete s.zaehler;
      zeigen(); sichern(a);
    }
    function eintragen() {
      const t = prompt('Bei welcher Reihe bist du? 0 setzt den Zähler zurück.', s.zaehler || 0);
      if (t === null) return;
      if (!/^\s*\d+\s*$/.test(t)) return hinweis('Bitte eine Zahl eintragen.');
      stellen(+t);
    }
    function zeigen() {
      const n = s.zaehler || 0;
      zahl.textContent = n;
      wort.textContent = n === 1 ? 'Reihe' : 'Reihen';
      minus.disabled = !n;
      haken.setAttribute('aria-pressed', String(!!s.erledigt));
      zeile.classList.toggle('fertig', !!s.erledigt);
      absatzZaehlen();
    }
    zeile.append(el('div', { class: 'absatz' }, haken,
      el('div', { class: 'zaehler', role: 'group', 'aria-label': `Reihenzähler: ${was}` }, minus,
        el('button', { class: 'zahl', 'aria-live': 'polite', onclick: eintragen }, zahl, wort),
        el('button', { class: 'plus', 'aria-label': 'Eine Reihe weiter', onclick: () => stellen((s.zaehler || 0) + 1) }, '+'))));
    zeigen();
    return zeile;
  }

  function zeichnen() {
    const jetzt = aktuell(), st = stand(a);
    oben.replaceChildren(strickband(st), el('span', { class: 'leise' }, `${st.fertig} von ${reihenWort(st.alle)}`));
    const zeileFuer = s => {
      const inhalt = [
        s.label && el('b', {}, s.label),
        s.text && el('span', { class: 'text' }, mitGroesse(s.text)),
        s.art === 'reihe' && s.soll > 1 && el('span', { class: 'mal' }, `${Math.min(s.ist, s.soll)} von ${s.soll}`),
      ];
      const mehr = el('button', { class: 'mehr', 'aria-label': `${name(s)}: Notiz und Bearbeiten`, onclick: () => oeffnen(s) });
      const zeile = el('li', { class: [s.art, fertig(s) && s.art === 'reihe' && 'fertig', s === jetzt && 'jetzt'].filter(Boolean).join(' ') },
        s.art === 'reihe'
          ? el('button', { class: 'haken', 'aria-pressed': String(fertig(s)), onclick: () => antippen(s) },
              el('span', { class: 'kasten', 'aria-hidden': 'true' }), el('span', { class: 'inhalt' }, inhalt))
          : el(s.art === 'titel' ? 'h2' : 'p', { class: 'inhalt' }, inhalt),
        mehr,
        s.notiz && el('button', { class: 'notiz', onclick: () => oeffnen(s) }, s.notiz));
      return istAbsatz(s) ? absatzLeiste(s, zeile) : zeile;
    };
    teile = a.absaetze ? gliedern(a.schritte) : [];
    liste.classList.toggle('gegliedert', !!teile.length);
    liste.replaceChildren(...(teile.length ? teile.map(g => teilZeigen(g, zeileFuer)) : a.schritte.map(zeileFuer)));
    klappAlle.hidden = !teile.length;
    absatzZaehlen();
    klappWort();
    leiste.hidden = !st.reihen;
    leiste.replaceChildren(
      el('button', { class: 'knopf', disabled: !verlauf.length, onclick: () => { a.schritte = verlauf.pop(); zeichnen(); sichern(a); hinschauen(true); } }, 'Rückgängig'),
      el('button', { class: 'knopf haupt', disabled: !jetzt, onclick: weiter },
        !jetzt ? 'Alles fertig'
          : jetzt.soll > 1 ? `${jetzt.ist + 1} von ${jetzt.soll} gestrickt` : jetzt.label ? `${jetzt.label} gestrickt` : 'Schritt erledigt'));
  }

  /* Blatt: Notiz und Bearbeiten */
  function oeffnen(s) {
    const i = a.schritte.indexOf(s);
    const feld = (id, titel, e) => [el('label', { for: id }, titel), e];
    const notiz = el('textarea', { id: 'b-notiz', rows: 3, placeholder: 'z. B. hier 4er-Nadel nehmen' });
    notiz.value = s.notiz;
    const label = el('input', { id: 'b-label', type: 'text', value: s.label, placeholder: 'z. B. Reihe 5', autocomplete: 'off' });
    const text = el('textarea', { id: 'b-text', rows: 4 });
    text.value = s.text;
    const art = el('select', { id: 'b-art' }, [['reihe', 'Reihe zum Abhaken'], ['text', 'Nur Text'], ['titel', 'Überschrift']].map(([v, t]) => el('option', { value: v, selected: v === s.art }, t)));
    art.value = s.art;
    const bereich = a.absaetze && el('select', { id: 'b-bereich' }, [['', 'Automatisch'], ['vorab', 'Einleitung und Material'], ['tipps', 'Tipps'], ['teil', 'Hier beginnt ein eigener Teil']].map(([v, t]) => el('option', { value: v }, t)));
    if (bereich) bereich.value = s.bereich || '';
    const soll = el('input', { id: 'b-soll', type: 'number', inputmode: 'numeric', min: 1, max: 999, value: s.soll });
    const letzte = el('input', { id: 'b-letzte', type: 'number', inputmode: 'numeric', min: 1, max: 400, value: vorschlag() });
    const mal = el('input', { id: 'b-mal', type: 'number', inputmode: 'numeric', min: 1, max: 100, value: s.label ? 1 : s.soll });

    function vorschlag() {
      const m = !s.label && s.text.match(/(\d+)\s*\.?\s*(?:-|–|—|bis|to)\s*(\d+)/i);
      return m && +m[2] > +m[1] ? m[2] - m[1] + 1 : 1;
    }
    const zahl = (e, max) => Math.min(max, Math.max(1, Math.floor(+e.value) || 1));

    function uebernehmen() {
      const teile = text.value.split('\n').map(t => t.trim()).filter(Boolean);
      const neueSoll = zahl(soll, 999), alsAbsatz = a.absaetze && art.value !== 'reihe';
      const gleich = s.notiz === notiz.value.trim() && s.label === label.value.trim() && s.text === teile.join('\n') && s.art === art.value && s.soll === neueSoll && (!bereich || (s.bereich || '') === bereich.value);
      if (gleich) return;
      const war = fertig(s);
      Object.assign(s, { notiz: notiz.value.trim(), label: label.value.trim(), text: (alsAbsatz ? teile.join('\n') : teile[0]) || '', art: art.value });
      if (bereich) { if (bereich.value) s.bereich = bereich.value; else delete s.bereich; }
      if (neueSoll !== s.soll) { s.soll = neueSoll; s.ist = war ? neueSoll : Math.min(s.ist, neueSoll); }
      // Jede weitere Zeile im Textfeld wird eine eigene Reihe.
      if (!alsAbsatz) a.schritte.splice(a.schritte.indexOf(s) + 1, 0, ...zuSchritten(teile.slice(1).map(t => ({ art: s.art, label: '', text: t, soll: 1 }))));
    }
    const mitAenderung = f => () => { blatt.close(); aendern(() => { uebernehmen(); f?.(); }); };

    function wiederholen() {
      const wdh = !s.label && s.soll > 1 && /wiederhol|wdh|rep/i.test(s.text);
      const stelle = a.schritte.indexOf(s);
      const davor = a.schritte.slice(0, wdh ? stelle : stelle + 1).filter(x => x.art === 'reihe').slice(-zahl(letzte, 400));
      const anzahl = zahl(mal, 100);
      if (!davor.length) return hinweis('Davor steht keine Reihe, die sich wiederholen lässt.');
      if (davor.length * anzahl > 2000) return hinweis('Das wären über 2000 Reihen. Nimm eine kleinere Zahl.');
      const kopien = [];
      for (let k = 0; k < anzahl; k++) kopien.push(...zuSchritten(davor.map(({ art, label, text, soll }) => ({ art, label, text, soll }))));
      // Eine „noch 3x wiederholen“-Zeile bleibt als Text stehen, die Reihen folgen darunter.
      if (wdh) { s.art = 'text'; s.soll = 1; s.ist = 0; }
      a.schritte.splice(stelle + 1, 0, ...kopien);
      hinweis(`${reihenWort(kopien.length)} eingefügt`);
    }

    blatt.replaceChildren(el('form', { method: 'dialog', class: 'formular', onsubmit: e => { e.preventDefault(); mitAenderung()(); } },
      el('div', { class: 'blattkopf' }, el('h2', {}, kuerzen(name(s), 28)),
        el('button', { type: 'button', class: 'knopf', onclick: () => blatt.close() }, 'Abbrechen'),
        el('button', { class: 'knopf haupt' }, 'Sichern')),
      feld('b-notiz', 'Notiz', notiz),
      s.art === 'reihe' && el('button', { type: 'button', class: 'knopf breit', onclick: mitAenderung(() => {
        a.schritte.slice(0, a.schritte.indexOf(s) + 1).forEach(x => { if (x.art === 'reihe') x.ist = x.soll; });
      }) }, 'Bis hierher alles abhaken'),
      el('details', {}, el('summary', {}, 'Zeile bearbeiten'),
        feld('b-text', a.absaetze ? 'Text' : 'Text (neue Zeile = neue Reihe)', text),
        feld('b-label', 'Bezeichnung', label),
        feld('b-art', 'Art', art),
        bereich && feld('b-bereich', 'Gehört zu', bereich),
        feld('b-soll', 'Wie oft stricken?', soll),
        el('div', { class: 'zeile' },
          i > 0 && el('button', { type: 'button', class: 'knopf', onclick: mitAenderung(() => {
            const j = a.schritte.indexOf(s), v = a.schritte[j - 1];
            v.text = [v.text, s.label, s.text].filter(Boolean).join(' ');
            v.notiz = [v.notiz, s.notiz].filter(Boolean).join('\n');
            a.schritte.splice(j, 1);
          }) }, 'Mit Zeile davor verbinden'),
          el('button', { type: 'button', class: 'knopf gefahr', onclick: () => {
            if (a.absaetze && !confirm('Diesen Absatz löschen? Das lässt sich nicht rückgängig machen.')) return;
            blatt.close(); aendern(() => a.schritte.splice(a.schritte.indexOf(s), 1));
            hinweis(a.absaetze ? 'Absatz gelöscht.' : 'Zeile gelöscht. „Rückgängig“ holt sie zurück.');
          } }, 'Zeile löschen'))),
      !a.absaetze && el('details', {}, el('summary', {}, 'Reihen wiederholen'),
        el('p', { class: 'leise' }, 'Fügt die letzten Reihen noch einmal zum Abhaken ein.'),
        el('div', { class: 'paar' },
          el('div', {}, feld('b-letzte', 'Letzte Reihen', letzte)),
          el('div', {}, feld('b-mal', 'Wie oft noch?', mal))),
        el('button', { type: 'button', class: 'knopf breit', onclick: mitAenderung(wiederholen) }, 'Reihen einfügen'))));
    blatt.showModal();
    blatt.scrollTop = 0;
  }

  function umbenennen() {
    const t = prompt('Name der Anleitung', a.titel)?.trim();
    if (!t) return;
    a.titel = t;
    app.querySelector('h1').textContent = t;
    sichern(a);
  }
  async function umstellen() {
    if (a.schritte.some(s => s.ist || s.notiz || s.erledigt || s.zaehler) && !confirm('Haken, Zähler und Notizen im Text gehen dabei verloren. Die Diagramme bleiben unverändert. Trotzdem umstellen?')) return;
    if (!a.absaetze) {
      try { await textNeuLesen(a); } catch { hinweis('Die PDF ließ sich nicht noch einmal lesen.'); return; }
    }
    a.absaetze = !a.absaetze;
    a.schritte = zuSchritten((a.absaetze ? absaetze : aufteilen)(a.quelle));
    await sichern(a);
    stricken(a.id);
  }
  function vonVorn() {
    if (!confirm('Alle Haken entfernen? Deine Notizen bleiben erhalten.')) return;
    aendern(() => a.schritte.forEach(s => { s.ist = 0; }));
    hinschauen();
  }
  async function weg() {
    if (!confirm(`„${a.titel}“ mit allen Notizen löschen? Das lässt sich nicht rückgängig machen.`)) return;
    await kette;
    await speicher.loeschen(a.id, anhaenge(a));
    location.replace('#/');
  }

  groessenZeigen();
  zeichnen();
  if (!a.bilder?.length && a.schritte.some(s => s.ist)) hinschauen(); else scrollTo(0, 0);
}

/* ---------- Seitenwechsel ---------- */
async function zeigeSeite() {
  if (blatt.open) blatt.close();
  wachGewollt = false;
  wach?.release().catch(() => {});
  wach = null;
  await kette;
  const m = location.hash.match(/^#\/a\/([a-z0-9]+)$/);
  const b = location.hash.match(/^#\/b\/([a-z0-9]+)\/([a-z0-9]+)(\/neu)?$/);
  const p = location.hash.match(/^#\/p\/([a-z0-9]+)$/);
  const z = location.hash.match(/^#\/m(?:\/([a-z0-9]+)(?:\/([a-z0-9]+))?)?$/);
  try {
    if (b) { wachGewollt = 'wakeLock' in navigator; wachHalten(); await strickschrift(b[1], b[2], !!b[3]); }
    else if (p) await pdfAnsicht(p[1]);
    else if (location.hash === '#/malen') await musterMalen();
    else if (z?.[2]) await musterOeffnen(z[1], z[2]);
    else if (z) { await musterNeu(z[1]); scrollTo(0, 0); }
    else if (m) await stricken(m[1]);
    else { if (location.hash === '#/neu') neu(); else await uebersicht(); scrollTo(0, 0); }
  } catch {
    app.replaceChildren(el('main', {}, el('p', {}, 'Die gespeicherten Anleitungen lassen sich gerade nicht öffnen. Schließ die App und öffne sie neu. Im privaten Modus von Safari funktioniert das Speichern nicht.')));
  }
}
blatt.addEventListener('click', e => { if (e.target === blatt) blatt.close(); });
/* ---------- Nach oben und zurück wischen ---------- */
const nachOben = el('button', { class: 'nachoben', 'aria-label': 'Nach oben', hidden: true, onclick: () => scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) });
document.body.append(nachOben);
addEventListener('scroll', () => { nachOben.hidden = scrollY < innerHeight * 0.8; }, { passive: true });

const wischPfeil = el('div', { class: 'wischpfeil', 'aria-hidden': 'true' });
document.body.append(wischPfeil);
let wisch = null;
const wischEnde = () => { wisch = null; wischPfeil.style.transform = ''; wischPfeil.classList.remove('weit'); };
addEventListener('touchstart', e => {
  if (wisch) return wischEnde();
  const t = e.touches[0], link = app.querySelector('.zurueck');
  if (e.touches.length > 1 || t.clientX > 24 || !link || blatt.open || e.target.closest('canvas, input, .griff')) return;
  // Sonst würde Safari zusätzlich selbst zurückblättern.
  if (e.cancelable) e.preventDefault();
  wisch = { x: t.clientX, y: t.clientY, link, ziel: e.target, dx: 0, quer: null };
}, { passive: false });
addEventListener('touchmove', e => {
  if (!wisch) return;
  const t = e.touches[0], dx = t.clientX - wisch.x, dy = t.clientY - wisch.y;
  if (wisch.quer === null && Math.hypot(dx, dy) > 10) wisch.quer = dx > Math.abs(dy);
  if (wisch.quer === false) { scrollBy(0, (wisch.letztY ?? wisch.y) - t.clientY); wisch.letztY = t.clientY; return; }
  if (!wisch.quer) return;
  if (e.cancelable) e.preventDefault();
  wisch.dx = dx;
  wischPfeil.style.transform = `translate(${Math.max(0, Math.min(dx, 110)) * 0.6}px, -50%)`;
  wischPfeil.classList.toggle('weit', dx > 80);
}, { passive: false });
addEventListener('touchend', () => {
  if (!wisch) return;
  const { link, ziel, dx, quer } = wisch;
  wischEnde();
  if (quer && dx > 80) link.click(); else if (quer === null) ziel.click?.();
});
addEventListener('touchcancel', wischEnde);

addEventListener('hashchange', zeigeSeite);
zeigeSeite();
navigator.serviceWorker?.register('sw.js').catch(() => {});
