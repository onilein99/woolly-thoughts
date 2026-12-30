// Teilt beliebigen Anleitungstext in Überschriften, Texte und abhakbare Reihen auf.
(function (global) {
  const EINHEIT = '(?:Hinreihen?|Rückreihen?|Reihen?|Runden?|Rdn?|HR|RR|Rows?|Rounds?|Rnds?|R)';
  const ZAHLEN = '\\d{1,3}\\.?(?:\\s*(?:-|–|—|bis|to|,|und|and|&|\\+)\\s*\\d{1,3}\\.?)*';
  const VORN = new RegExp(`^(${EINHEIT})\\.?\\s*(${ZAHLEN})(?![\\d\\p{L}])\\s*(.*)$`, 'iu');
  const HINTEN = new RegExp(`^(${ZAHLEN})\\s*(${EINHEIT})(?!\\p{L})\\.?\\s*(.*)$`, 'iu');
  const ENGLISCH = /^(\d{1,3})(?:st|nd|rd|th)\s+(row|round|rnd)\b\.?\s*(.*)$/i;
  const OHNE_ZAHL = /^((?:alle\s+)?(?:Hinreihen?|Rückreihen?)|HR|RR)\s*:\s*(.+)$/i;
  const NUMMER = /^(\d{1,3})\s*[.):]\s+(\S.*)$/;
  const MASCHEN = /^(?:M|re|li|Maschen?|rechte?|linke?|LM|KM|fM|h?Stb|DStb|U|x|mal|k\d*|p\d*|sts?|sc|hdc|dc|ch|cm)(?![\p{L}])/iu;
  const TUN = /strick|häkel|anschlag|anschlagen|abkett|zunehm|abnehm|wiederhol|\bwdh|aufnehm|stilllegen|zusammennäh|vernäh|wenden|\bknit\b|\bpurl\b|cast on|bind off|cast off|\brepeat\b|\brep\b|crochet|\bwork\b|increase|decrease/i;
  const WDH = /wiederhol|\bwdh|\brepeat|\brep\b/i;
  const NEUBEGINN = /^(?:(?:die\s+)?(?:reihen?|runden?)\s.*wiederhol|wiederhol|wdh|rep(?:eat)?\b|nächste|folgende|next|dann\b|danach|weiter)/i;
  const SATZ = /^(?:Das|Die|Der|Den|Dem|Es|Nun|Jetzt|In|Im|Am|An|Ab|Auf|Bei|Mit|Für|Über|Wenn|Diagramm|Now|Then|When|Work|Continue|The|At)\s/;
  const NAMEN = { reihen: 'Reihe', r: 'Reihe', runden: 'Runde', rd: 'Runde', rdn: 'Runde', hinreihen: 'Hinreihe', hr: 'Hinreihe',
    'rückreihen': 'Rückreihe', rr: 'Rückreihe', rows: 'Row', rounds: 'Round', rnd: 'Round', rnds: 'Round' };

  const einheitName = e => NAMEN[e.toLowerCase()] || e[0].toUpperCase() + e.slice(1).toLowerCase();
  const saeubern = t => t.replace(/^\s*[:.)–—-]+\s*/, '').replace(/^(\([^)]*\))\s*[:.–-]\s*/, '$1 ').trim();
  const schritt = (art, text, label = '', soll = 1) => ({ art, label, text, soll });

  function kopf(zeile) {
    let m = zeile.match(ENGLISCH);
    if (m) return { einheit: m[2], zahlen: m[1], rest: m[3] };
    m = zeile.match(HINTEN);
    // „3. Reihe“ ist eine Nummer, „3 Reihen“ eine Anzahl.
    if (m && /\.\s*$/.test(m[1])) return { einheit: m[2], zahlen: m[1], rest: m[3] };
    m = zeile.match(VORN);
    if (!m || m[1] === 'r') return null;
    let [, einheit, zahlen, rest] = m;
    if (/\d\D+\d/.test(zahlen) && MASCHEN.test(rest)) {
      // „Reihe 1 - 2 M re“: die 2 gehört schon zu den Maschen.
      const erste = zahlen.match(/^\d+\.?/)[0];
      rest = zahlen.slice(erste.length) + ' ' + rest;
      zahlen = erste;
    }
    return { einheit, zahlen, rest };
  }

  function anzahl(text) {
    if (WDH.test(text)) {
      const m = text.match(/(\d{1,3})\s*(?:x|×|mal|times)(?!\p{L})/iu);
      if (m) return Math.max(1, +m[1]);
    }
    const treffer = [...text.matchAll(/(\S+\s+)?(?<![\d–-])(\d{1,3})\s+(?:Reihen|Runden|Rdn?|R|rows|rounds|rnds)(?!\p{L})/giu)];
    if (treffer.length === 1 && !/jede|alle|every|nach/i.test(treffer[0][1] || '')) return Math.max(1, +treffer[0][2]);
    return 1;
  }

  function reihen({ einheit, zahlen, rest }, zeile) {
    const n = zahlen.match(/\d+/g).map(Number);
    const mitTrenner = /^\s*[:(]/.test(rest);
    if (n.length > 1 && !mitTrenner && WDH.test(rest)) return [schritt('reihe', zeile, '', anzahl(zeile))];
    const name = einheitName(einheit), text = saeubern(rest);
    if (n.length === 1) return [schritt('reihe', text, `${name} ${n[0]}`)];
    const bereich = n.length === 2 && /-|–|—|bis|to/i.test(zahlen);
    if (bereich && n[1] > n[0] && n[1] - n[0] < 400) {
      return Array.from({ length: n[1] - n[0] + 1 }, (_, i) => schritt('reihe', text, `${name} ${n[0] + i}`));
    }
    return [schritt('reihe', text, `${name} ${zahlen.trim().replace(/(\d)\./g, '$1')}`, n.length)];
  }

  function istTitel(zeile, frei) {
    if (zeile.length > 45 || zeile.split(/\s+/).length > 6 || /[.,;]$/.test(zeile)) return false;
    if (!/^[\p{Lu}\d*#]/u.test(zeile) || !/\p{L}{3}/u.test(zeile) || TUN.test(zeile)) return false;
    const gross = zeile === zeile.toUpperCase();
    return gross || /:$/.test(zeile) || (frei && !/:/.test(zeile));
  }

  // Ist die Zeile nur ein Umbruch der vorigen?
  function gehoertDazu(zeile, vorige, inReihe) {
    if (/^\p{Ll}/u.test(zeile) && !NEUBEGINN.test(zeile)) return inReihe || vorige.length > 45;
    if (NEUBEGINN.test(zeile) && /^\p{Lu}/u.test(zeile)) return false;
    if (vorige.length < 45 && SATZ.test(zeile) && !/[,;(–-]$/.test(vorige)) return false;
    if (/[.!?]$/.test(vorige)) return inReihe && vorige.length > 60;
    return inReihe || (vorige.length > 45 && !/:$/.test(vorige));
  }

  function aufteilen(roh) {
    const text = roh.replace(/\r\n?/g, '\n').replace(/\u00ad/g, '').replace(/[\u00a0\t]/g, ' ')
      // Mehrere Reihen in einer Zeile trennen.
      .replace(/([.;!)*])[ ]+(?=(?:Reihen?|Runden?|Rd|Rows?|Rounds?|Rnds?)\.? ?\d[^:\n]{0,20}:)/g, '$1\n')
      .replace(/([.;!)*])[ ]+(?=\d{1,3}\. ?(?:Reihe|Runde|Rd|R)\b[^:\n]{0,15}:)/g, '$1\n');
    const zeilen = text.split('\n').map(z => z.replace(/ {2,}/g, ' ').trim());

    const nummern = zeilen.map(z => kopf(z) ? null : z.match(NUMMER)).filter(Boolean).map(m => +m[1]);
    const nummeriert = nummern.some((n, i) => i && n === nummern[i - 1] + 1);
    const hatReihen = nummeriert || zeilen.some(z => kopf(z) || OHNE_ZAHL.test(z));

    const aus = [];
    let offen = null;      // Schritte, an die eine umbrochene Zeile angehängt wird
    let frei = true;       // davor war eine Leerzeile
    let vorige = '';
    for (const z of zeilen) {
      if (!z) { offen = null; frei = true; continue; }
      let neu = null, m;
      const k = kopf(z);
      if (k) neu = reihen(k, z);
      else if ((m = z.match(OHNE_ZAHL))) neu = [schritt('reihe', m[2], einheitName(m[1]))];
      else if (nummeriert && (m = z.match(NUMMER))) neu = [schritt('reihe', m[2], `Reihe ${m[1]}`, anzahl(m[2]))];
      else if (istTitel(z, frei)) neu = [schritt('titel', z.replace(/:$/, ''))];

      if (neu) offen = neu[0].art === 'titel' ? null : neu;
      else if (!hatReihen) neu = [schritt('reihe', z, '', anzahl(z))];
      else if (offen && gehoertDazu(z, vorige, !!offen[0].label)) {
        for (const s of offen) {
          s.text = /\p{L}-$/u.test(s.text) && /^\p{Ll}/u.test(z) ? s.text.slice(0, -1) + z : `${s.text} ${z}`.trim();
          if (!s.label) { s.art = TUN.test(s.text) ? 'reihe' : s.art; s.soll = s.art === 'reihe' ? anzahl(s.text) : 1; }
        }
      } else {
        const tun = TUN.test(z);
        neu = offen = [schritt(tun ? 'reihe' : 'text', z, '', tun ? anzahl(z) : 1)];
      }
      if (neu) aus.push(...neu);
      frei = false;
      vorige = z;
    }
    return aus;
  }

  // Lässt den Text, wie er ist: Überschriften und Absätze, nichts zum Abhaken.
  function absaetze(roh) {
    const aus = [];
    for (const block of roh.replace(/\r\n?/g, '\n').replace(/\u00ad/g, '').split(/\n\s*\n/)) {
      const zeilen = block.split('\n').map(z => z.replace(/\s+/g, ' ').trim()).filter(Boolean);
      if (!zeilen.length) continue;
      if (/^\p{L}/u.test(zeilen[0]) && istTitel(zeilen[0], zeilen.length === 1)) aus.push(schritt('titel', zeilen.shift()));
      if (!zeilen.length) continue;
      const breit = Math.max(...zeilen.map(z => z.length));
      let text = zeilen[0];
      for (let i = 1; i < zeilen.length; i++) {
        const z = zeilen[i], vor = zeilen[i - 1];
        // Volle Zeilen waren nur umbrochen, kurze Zeilen enden absichtlich dort.
        const umbruch = breit >= 40 && vor.length > breit * 0.72 && !kopf(z) && !/^[•*–-]\s/.test(z);
        if (!umbruch) text += '\n' + z;
        else if (/\p{Ll}-$/u.test(text) && /^\p{Ll}/u.test(z) && !/^(?:und|oder|bis)\s/.test(z)) text = text.slice(0, -1) + z;
        else text += ' ' + z;
      }
      aus.push(schritt('text', text.replace(/(\d)- (\d+) -(?=\d)/g, '$1-$2-')));
    }
    return aus;
  }

  global.aufteilen = aufteilen;
  global.absaetze = absaetze;
  if (typeof module !== 'undefined') module.exports = { aufteilen };
})(globalThis);
