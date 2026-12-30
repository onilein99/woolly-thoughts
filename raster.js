// Findet das Kästchenraster einer Strickschrift in einem Bild.
(function (global) {
  // Längste Folge gleichmäßig verteilter Linien; einzelne fehlende Linien werden überbrückt.
  function kette(linien) {
    let beste = null;
    const nah = (ziel, tol) => {
      let b = null;
      for (const l of linien) if (Math.abs(l - ziel) <= tol && (b === null || Math.abs(l - ziel) < Math.abs(b - ziel))) b = l;
      return b;
    };
    for (let i = 0; i < linien.length; i++) {
      for (let j = i + 1; j < linien.length && j < i + 5; j++) {
        let p = linien[j] - linien[i];
        if (p < 6) continue;
        let ende = linien[j], n = 1;
        for (;;) {
          const tol = Math.max(1.5, p * 0.14);
          let naechste = nah(ende + p, tol);
          if (naechste !== null) n++;
          else {
            const zwei = nah(ende + 2 * p, tol);
            if (zwei === null || nah(zwei + p, tol) === null) break;
            naechste = zwei; n += 2;
          }
          ende = naechste;
          p = (ende - linien[i]) / n;
        }
        if (n >= 3 && (!beste || n > beste.anzahl)) beste = { von: linien[i], bis: ende, anzahl: n };
      }
    }
    return beste;
  }

  // Linien entlang einer Achse: Stellen, die dunkler sind als beide Nachbarn.
  function achse(hell, breite, hoehe, senkrecht, d, kanten) {
    const laenge = senkrecht ? breite : hoehe, quer = senkrecht ? hoehe : breite;
    const an = (a, q) => hell[senkrecht ? q * breite + a : a * breite + q];
    const zahl = new Float32Array(laenge);
    for (let a = Math.max(3, d); a < laenge - Math.max(3, d); a++) {
      let n = 0;
      for (let q = 0; q < quer; q++) if (an(a, q) < Math.min(an(a - d, q), an(a + d, q)) - 14
          || (kanten && Math.abs(an(a - 2, q) - an(a + 2, q)) > 45 && Math.abs(an(a - 2, q) - an(a - 3, q)) < 12 && Math.abs(an(a + 2, q) - an(a + 3, q)) < 12)) n++;
      zahl[a] = n;
    }
    const grenze = Math.max(...zahl) * 0.45;
    if (grenze < quer * 0.08) return null;
    const linien = [];
    for (let a = 0; a < laenge; a++) {
      if (zahl[a] < grenze) continue;
      let summe = 0, gewicht = 0;
      for (; a < laenge && zahl[a] >= grenze; a++) { summe += a * zahl[a]; gewicht += zahl[a]; }
      linien.push(summe / gewicht + 0.5);
    }
    return linien.length > 400 ? null : kette(linien);
  }

  // rgba: Pixel wie aus getImageData. Ergebnis in Anteilen von 0 bis 1.
  function helligkeit(rgba, breite, hoehe) {
    const hell = new Uint8Array(breite * hoehe);
    for (let i = 0; i < hell.length; i++) hell[i] = rgba[i * 4] * 0.3 + rgba[i * 4 + 1] * 0.59 + rgba[i * 4 + 2] * 0.11;
    return hell;
  }
  const rasterFinden = (rgba, breite, hoehe) => rasterIn(helligkeit(rgba, breite, hoehe), breite, hoehe);
  function rasterIn(hell, breite, hoehe) {
    // Einmal nur mit Linien, einmal zusätzlich mit Farbkanten: Es gewinnt das feinste Raster, das fast die ganze Breite abdeckt.
    const suche = senkrecht => {
      const alle = [false, true].flatMap(kanten => [2, 3, 5, 8].map(d => achse(hell, breite, hoehe, senkrecht, d, kanten))).filter(Boolean);
      const weit = Math.max(0, ...alle.map(k => k.bis - k.von));
      return alle.filter(k => k.bis - k.von > weit * 0.88).reduce((b, k) => !b || k.anzahl > b.anzahl ? k : b, null);
    };
    const z = suche(false);
    if (!z) return null;
    const s = suche(true);
    return { oben: z.von / hoehe, unten: z.bis / hoehe, reihen: z.anzahl,
      links: s ? s.von / breite : 0, rechts: s ? s.bis / breite : 1, maschen: s ? s.anzahl : 0 };
  }

  // Sucht auf einer ganzen Seite alle Kästchenraster. Ergebnis in Pixeln.
  function diagrammeFinden(rgba, breite, hoehe) {
    const hell = helligkeit(rgba, breite, hoehe), maske = new Uint8Array(breite * hoehe);
    const mindest = Math.max(24, Math.round(Math.max(breite, hoehe) / 70));
    // Lange, dünne, dunkle Linien waagerecht und senkrecht markieren.
    const linien = (laenge, quer, schritt, querSchritt) => {
      for (let q = 4; q < quer - 4; q++) {
        let start = -1, letzte = -9;
        for (let a = 0; a <= laenge; a++) {
          const i = q * querSchritt + a * schritt, h = hell[i] + 14;
          const an = a < laenge && ((h < hell[i - 2 * querSchritt] && h < hell[i + 2 * querSchritt]) || (h < hell[i - 4 * querSchritt] && h < hell[i + 4 * querSchritt])
            // Farbkante zwischen zwei ausgemalten Kästchen
            || Math.abs(hell[i - 2 * querSchritt] - hell[i + 2 * querSchritt]) > 45);
          if (an) { if (start < 0) start = a; letzte = a; }
          else if (start >= 0 && (a - letzte > 3 || a === laenge)) {
            if (letzte - start >= mindest) for (let b = start; b <= letzte; b++) maske[q * querSchritt + b * schritt] = 1;
            start = -1;
          }
        }
      }
    };
    linien(breite, hoehe, 1, breite);
    linien(hoehe, breite, breite, 1);

    // Zusammenhängende Linien gehören zum selben Raster.
    const aus = [], stapel = [];
    let felder = [];
    for (let i = 0; i < maske.length; i++) {
      if (maske[i] !== 1) continue;
      let x0 = breite, x1 = 0, y0 = hoehe, y1 = 0;
      stapel.push(i); maske[i] = 2;
      while (stapel.length) {
        const p = stapel.pop(), x = p % breite, y = (p - x) / breite;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= breite || ny >= hoehe) continue;
          const n = ny * breite + nx;
          if (maske[n] === 1) { maske[n] = 2; stapel.push(n); }
        }
      }
      if (x1 - x0 >= mindest || y1 - y0 >= mindest) felder.push([x0, y0, x1, y1]);
    }
    // In ausgemalten Diagrammen reißen Linien ab: überlappende Teile wieder zusammenfügen.
    for (let weiter = true; weiter;) {
      weiter = false;
      const neu = [];
      for (const f of felder) {
        const n = neu.find(g => f[0] <= g[2] + 4 && f[2] >= g[0] - 4 && f[1] <= g[3] + 4 && f[3] >= g[1] - 4);
        if (n) { n[0] = Math.min(n[0], f[0]); n[1] = Math.min(n[1], f[1]); n[2] = Math.max(n[2], f[2]); n[3] = Math.max(n[3], f[3]); weiter = true; }
        else neu.push(f);
      }
      felder = neu;
    }
    for (let [x0, y0, x1, y1] of felder) {
      if (x1 - x0 < mindest || y1 - y0 < mindest) continue;
      const rand = 9;
      x0 = Math.max(0, x0 - rand); y0 = Math.max(0, y0 - rand); x1 = Math.min(breite - 1, x1 + rand); y1 = Math.min(hoehe - 1, y1 + rand);
      const b = x1 - x0 + 1, h = y1 - y0 + 1, teil = new Uint8Array(b * h);
      for (let y = 0; y < h; y++) teil.set(hell.subarray((y0 + y) * breite + x0, (y0 + y) * breite + x0 + b), y * b);
      const g = rasterIn(teil, b, h);
      if (!g || g.reihen < 3 || g.maschen < 3) continue;
      const d = { links: x0 + g.links * b, rechts: x0 + g.rechts * b, oben: y0 + g.oben * h, unten: y0 + g.unten * h, reihen: g.reihen, maschen: g.maschen };
      // Größentabellen haben breite Zellen, Strickschriften fast quadratische.
      const verhaeltnis = ((d.rechts - d.links) / d.maschen) / ((d.unten - d.oben) / d.reihen);
      if (verhaeltnis > 0.4 && verhaeltnis < 2.3) aus.push(d);
    }
    return aus.sort((a, b) => Math.abs(a.oben - b.oben) > hoehe * 0.03 ? a.oben - b.oben : a.links - b.links);
  }
  global.rasterFinden = rasterFinden;
  global.diagrammeFinden = diagrammeFinden;
})(globalThis);
