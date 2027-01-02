/* Zählt in einer Diagrammreihe, wie viele gleiche Maschen aufeinander folgen */
// Untergrund eines Kästchens: eher heller Wert, damit dicke dunkle Linien darin nicht stören.
const grundwert = l => l.sort((a, b) => a - b)[Math.floor(l.length * 0.88)];

// Aus einem gezeichneten Muster: die Farben stehen fest.
function folgenAusFeld(feld, maschen, zeile) {
  const aus = [];
  for (let m = 0; m < maschen; m++) {
    const z = feld[zeile * maschen + m];
    if (m && z === feld[zeile * maschen + m - 1]) aus[aus.length - 1]++; else aus.push(1);
  }
  return aus;
}

// Aus einem Bild: liefert eine Funktion, die für eine Zeile (0 = oben) die Längen von links nach rechts nennt.
function folgenLeser(img, b) {
  if (!(b.maschen >= 1) || !(b.reihen >= 1)) return null;
  const zelle = 40, B = Math.round(b.maschen * zelle), H = Math.round(b.reihen * zelle);
  if (B * H > 16e6) return null;
  const c = document.createElement('canvas');
  c.width = B; c.height = H;
  const x = c.getContext('2d', { willReadFrequently: true }), iw = img.naturalWidth, ih = img.naturalHeight;
  x.fillStyle = '#fff'; x.fillRect(0, 0, B, H);
  x.imageSmoothingQuality = 'high';
  x.drawImage(img, b.links * iw, b.oben * ih, (b.rechts - b.links) * iw, (b.unten - b.oben) * ih, 0, 0, B, H);
  const d = x.getImageData(0, 0, B, H).data;
  const hell = (px, py) => { const i = (py * B + px) * 4; return d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; };

  const N = 8, RAND = 8, SCHRITT = 3; // 8 × 8 Felder zu je 3 Pixeln im Inneren des Kästchens
  function lesen(r, m) {
    const x0 = m * zelle, y0 = r * zelle, farbe = [[], [], []];
    for (let py = RAND; py < zelle - RAND; py += 2) for (let px = RAND; px < zelle - RAND; px += 2) {
      const i = ((y0 + py) * B + x0 + px) * 4;
      for (let k = 0; k < 3; k++) farbe[k].push(d[i + k]);
    }
    const grund = farbe.map(grundwert), karte = new Float32Array(N * N);
    let tinte = 0;
    for (let j = 0; j < N * SCHRITT; j++) for (let i = 0; i < N * SCHRITT; i++) {
      const p = ((y0 + RAND + j) * B + x0 + RAND + i) * 4;
      if (Math.abs(d[p] - grund[0]) + Math.abs(d[p + 1] - grund[1]) + Math.abs(d[p + 2] - grund[2]) > 240) {
        karte[(j / SCHRITT | 0) * N + (i / SCHRITT | 0)]++; tinte++;
      }
    }
    // Dunkle Stellen dicht am linken und rechten Rand: dort läuft eine Zopflinie ins Nachbarkästchen.
    // Gezählt wird das längste dunkle Stück, damit Reste der Rasterlinien nicht stören.
    const kante = (von, weiterInnen) => {
      let beste = null, ab = -1, stuecke = 0;
      for (let py = 4; py <= zelle - 4; py++) {
        const dunkel = py < zelle - 4 && hell(x0 + von, y0 + py) < 110 && hell(x0 + von + 1, y0 + py) < 110;
        if (dunkel && ab < 0) ab = py;
        if (!dunkel && ab >= 0) { if (!beste || py - ab > beste.bis - beste.von + 1) beste = { von: ab, bis: py - 1 }; if (ab > 4 && py < zelle - 4 && py - ab > 3) stuecke++; ab = -1; }
      }
      // Durchgehend dunkel: das ist eine dicke Rasterlinie, also etwas weiter innen nachsehen.
      if (beste && beste.bis - beste.von >= (zelle - 8) * 0.9) return weiterInnen === undefined ? null : kante(weiterInnen);
      // Zwei Stücke übereinander sind die Spitzen eines Zeichens wie X, keine Zopflinie.
      return stuecke < 2 && beste && beste.bis > beste.von ? beste : null;
    };
    return { grund, karte, tinte: tinte / (N * SCHRITT) ** 2, links: kante(4, 6), rechts: kante(zelle - 6, zelle - 8) };
  }
  const zellen = Array.from({ length: b.reihen }, (_, r) => Array.from({ length: b.maschen }, (_, m) => lesen(r, m)));
  const andereFarbe = (p, q) => Math.max(...p.grund.map((v, k) => Math.abs(v - q.grund[k]))) > 38;

  // Reine Farbmuster: einzelne Zeichen darauf (Pfeile, Rahmen) sind Beiwerk und zählen nicht.
  const alle = zellen.flat(), LEER = 0.03, GLEICH = 0.82;
  const bunt = alle.filter(z => andereFarbe(z, alle[0])).length, mitZeichen = alle.filter(z => z.tinte > LEER).length;
  const nurFarbe = Math.min(bunt, alle.length - bunt) > alle.length * 0.08 && mitZeichen < alle.length * 0.2;

  function aehnlich(p, q) {
    let beste = 0;
    for (let sy = -1; sy <= 1; sy++) for (let sx = -1; sx <= 1; sx++) {
      let pq = 0, pp = 0, qq = 0;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const u = p.karte[j * N + i], k = j + sy, l = i + sx, v = k >= 0 && l >= 0 && k < N && l < N ? q.karte[k * N + l] : 0;
        pq += u * v; pp += u * u; qq += v * v;
      }
      beste = Math.max(beste, pq / Math.sqrt(pp * qq || 1));
    }
    return beste;
  }
  function gleich(p, q) {
    if (andereFarbe(p, q)) return false;
    if (nurFarbe) return true;
    const a = p.tinte > LEER, c2 = q.tinte > LEER;
    return a === c2 && (!a || (aehnlich(p, q) > GLEICH && Math.max(p.tinte, q.tinte) < 2.5 * Math.min(p.tinte, q.tinte)));
  }
  const mitte = k => (k.von + k.bis) / 2;
  const verbunden = (p, q) => !nurFarbe && p.rechts && q.links && p.rechts.von <= q.links.bis + 4 && q.links.von <= p.rechts.bis + 4;

  return zeile => {
    const z = zellen[zeile], n = z.length;
    const gl = [], verb = [], trennen = new Set(), zopf = new Set();
    for (let m = 0; m < n - 1; m++) { gl.push(gleich(z[m], z[m + 1])); verb.push(!!verbunden(z[m], z[m + 1])); }
    // Zopf: durchgehende Linie über mehrere Kästchen, die nicht einfach lauter gleiche Zeichen sind.
    for (let a = 0; a < n - 1; a++) {
      if (!verb[a]) continue;
      let e = a;
      while (verb[e + 1]) e++;
      if (gl.slice(a, e + 1).includes(false)) {
        for (let m = a; m <= e; m++) zopf.add(m);
        if (a > 0) trennen.add(a - 1);
        if (e + 1 < n - 1) trennen.add(e + 1);
        // Knickt die Linie, beginnt an der Spitze der nächste Zopf.
        let lauf = 0;
        for (let m = a + 1; m <= e; m++) {
          const weg = mitte(z[m].rechts) - mitte(z[m - 1].rechts), steigt = Math.abs(weg) < 2 ? 0 : Math.sign(weg);
          if (steigt && lauf && steigt !== lauf) trennen.add(m - 1);
          lauf = steigt || lauf;
        }
      }
      a = e;
    }
    const aus = [1];
    for (let m = 0; m < n - 1; m++) {
      if (!trennen.has(m) && (zopf.has(m) || gl[m])) aus[aus.length - 1]++; else aus.push(1);
    }
    return aus;
  };
}
