/* Gliedert eine Anleitung: Einleitung (alles vor dem Maschenanschlag), Tipps, dann die einzelnen Teile */
const TIPP_TITEL = /tipps?(?![\p{L}])|(?<![\p{L}])tips?(?![\p{L}])|^hinweise?(?![\p{L}])/iu;
const TIPP_ABSATZ = /^(?:[\p{L}-]*tipps?|tips?|hinweise?|note)(?![\p{L}])/iu;
const KEIN_TEIL = /^(?:fig|abb|abbildung|figure|bild)\b/i;
const TEIL_NAME = /^(?:(?:linke|rechte|left|right)[rs]?\s+)?(?:vorder|rücken|rumpf|ärmel|armkugel|passe|kragen|hals|blende|bündchen|kapuze|tasche|schulter|ferse|spitze|fuß|schaft|daumen|körper|front|back|body|sleeve|yoke|collar|neck|hood|pocket|heel|toe|foot|leg|cuff|thumb|finishing|fertigstellung)/i;
const NUR_ANGABEN = /maschenprobe|gauge|swatch|nadel|needle|material|garn|yarn|abkürz|abbrev|größe|sizing/i;
const ANSCHLAG = [
  /anschlag\s*:?\s*\d/i,
  /\d[^.]{0,80}?(?:maschen|\bm\b)[^.]{0,90}?anschlagen/i,
  /anschlagen\s*:?\s*\d/i,
  /\bschlage?n?\b[^.]{0,80}?\d[^.]{0,40}?(?:maschen|\bm\b)[^.]{0,80}?\ban\b/i,
  /\bcast(?:ing)?[ -]on\b[^.|]{0,40}?\d/i,
  /\bCO\s+\d/,
];

const ersteZeile = s => s.text.split('\n')[0].trim();
const kopfzeile = s => { const z = ersteZeile(s); return z.length <= 70 && (s.text.includes('\n') || z.endsWith(':')) ? z : ''; };

// Ergebnis: [{ art: 'vorab' | 'tipps' | 'teil', id, titel, kopf, schritte }]. Leer, wenn es nichts zu gliedern gibt.
function gliedern(schritte) {
  const bloecke = [];
  let b = null, tipp = null;
  const neu = (kopf, name, art) => { const x = { kopf, name, art, schritte: [] }; bloecke.push(x); return x; };
  const schonAnschlag = () => bloecke.some(x => !x.art && hatAnschlag(x));
  const hatAnschlag = x => !NUR_ANGABEN.test(x.name) && x.schritte.some(s => s.art !== 'titel' && ANSCHLAG.some(r => r.test(s.text)));

  for (const s of schritte) {
    if (s.art === 'titel') {
      tipp = null;
      if (s.bereich) { b = neu(s, s.text, s.bereich); b.fest = true; b.schritte.push(s); continue; }
      if (KEIN_TEIL.test(s.text) && b) { b.schritte.push(s); continue; }
      // Überschrift ohne Text davor: gehört mit der nächsten zusammen.
      const leer = b && !b.fest && b.schritte.length && b.schritte.every(x => x.art === 'titel');
      if (TIPP_TITEL.test(s.text)) { tipp = neu(s, s.text, 'tipps'); tipp.frei = !schonAnschlag(); tipp.schritte.push(s); continue; }
      if (!leer) b = neu(s, s.text, '');
      b.schritte.push(s);
      continue;
    }
    if (s.bereich === 'vorab' || s.bereich === 'tipps') { neu(null, '', s.bereich).schritte.push(s); continue; }
    if (TIPP_ABSATZ.test(ersteZeile(s)) && !s.bereich) { neu(null, '', 'tipps').schritte.push(s); continue; }
    if (tipp && (tipp.frei || tipp.schritte.length === 1)) { tipp.schritte.push(s); continue; }
    tipp = null;
    const name = kopfzeile(s);
    if (!b || s.bereich === 'teil' || (name && TEIL_NAME.test(name))) { b = neu(null, name, s.bereich || ''); }
    b.schritte.push(s);
  }

  // Die Arbeit beginnt beim Teil mit dem ersten Maschenanschlag, sonst bei einer eindeutigen Überschrift.
  const offen = bloecke.filter(x => !x.art || x.art === 'teil');
  let start = offen.find(x => x.art === 'teil') || offen.find(hatAnschlag)
    || offen.find(x => x.schritte.some(s => s.art === 'titel' && /beginnt hier|pattern instructions|^instructions|^anleitung\b|^strickanleitung/i.test(s.text)));
  if (start && !start.kopf && !start.art) {
    // Ohne Überschrift: genau vor dem Absatz mit dem Anschlag trennen.
    const i = start.schritte.findIndex(s => ANSCHLAG.some(r => r.test(s.text)));
    if (i > 0) {
      const rest = { kopf: null, name: kopfzeile(start.schritte[i]), art: '', schritte: start.schritte.splice(i) };
      bloecke.splice(bloecke.indexOf(start) + 1, 0, rest);
      start = rest;
    }
  }
  const vorab = { art: 'vorab', id: 'vorab', titel: 'Einleitung und Material', schritte: [] };
  const tipps = { art: 'tipps', id: 'tipps', titel: 'Tipps', schritte: [] };
  const teile = [];
  let begonnen = !start;
  for (const x of bloecke) {
    if (x === start) begonnen = true;
    if (x.art === 'tipps') tipps.schritte.push(...x.schritte);
    else if (x.art === 'vorab' || !begonnen) vorab.schritte.push(...x.schritte);
    else teile.push({ art: 'teil', id: x.schritte[0].id, titel: (x.name || 'Anleitung').replace(/\s*:\s*$/, ''), kopf: x.kopf, schritte: x.schritte.filter(s => s !== x.kopf) });
  }
  const alle = [vorab, tipps].filter(g => g.schritte.length).concat(teile);
  return alle.length > 1 ? alle : [];
}
