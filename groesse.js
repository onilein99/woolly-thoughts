// Findet die Größen einer Anleitung und die Zahlenreihen, in denen je Größe ein Wert steht.
(function (global) {
  const BUCHSTABEN = '(?:[2-9]X[SL]|X{0,5}[SL]|M)';
  const NAME = `${BUCHSTABEN}(?:/${BUCHSTABEN})*`;
  const TRENNER = '\\s*[-–—,;|()/]+\\s*';
  const NAMENREIHE = new RegExp(`(?<![\\p{L}\\d/-])${NAME}(?:${TRENNER}${NAME})+(?![\\p{L}\\d])`, 'gu');
  const NUMMERNREIHE = /(?:Größen?|Grössen?|GRÖSSEN?|GRÖẞEN?|Groessen?|Gr\.|Sizes?)[^\d\n]{0,30}\n?[^\d\n]{0,12}(\d{1,3}(?:\/\d{1,3})*(?:\s*[-–—,;|()]+\s*\d{1,3}(?:\/\d{1,3})*)*)(?!\s*(?:cm|x\b|%|M\b|Maschen))/giu;
  const ZAHL = '\\d+(?:[.,]\\d+)?[½¼¾⅓⅔⅛]?';
  // 80-88-96 oder 80/88/96
  const STRICHE = new RegExp(`(?<![\\p{L}\\d.,/–-])${ZAHL}(?:\\s*[-–—/]\\s*${ZAHL})+(?![\\p{L}\\d]|\\s*[-–—/]\\s*\\d)`, 'gu');
  // 80 (88, 96, 104) oder 80 (88) 96 (104)
  const KLAMMERN = new RegExp(`(?<![\\p{L}\\d.,/–-])${ZAHL}\\s*\\(\\s*${ZAHL}(?:\\s*[-–—,;:/|()]+\\s*${ZAHL})*\\s*\\)(?:\\s*${ZAHL}\\s*\\(\\s*${ZAHL}\\s*\\))*`, 'gu');
  const FOLGE = ['XXXXS', 'XXXS', 'XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', 'XXXXL', 'XXXXXL'];
  const rang = t => FOLGE.indexOf(t.replace(/^(\d)X/, (_, n) => 'X'.repeat(+n)));

  const zerlegen = t => {
    const teile = t.split(/[-–—,;|()]+/).map(x => x.trim()).filter(Boolean);
    return teile.length > 1 ? teile : t.split('/').map(x => x.trim()).filter(Boolean);
  };

  function groessenFinden(text) {
    let beste = [];
    for (const m of text.matchAll(NAMENREIHE)) {
      const n = zerlegen(m[0]);
      // „XS – XXXL“ ist eine Spanne, keine Aufzählung.
      if (n.length === 2 && !n[0].includes('/') && rang(n[1]) !== rang(n[0]) + 1) continue;
      if (n.length > beste.length && new Set(n).size === n.length) beste = n;
    }
    if (beste.length > 1) return beste;
    for (const m of text.matchAll(NUMMERNREIHE)) {
      const n = zerlegen(m[1]);
      if (n.length > beste.length && new Set(n).size === n.length && (n.length > 2 || m[1].includes('/'))) beste = n;
    }
    return beste.length > 1 ? beste : [];
  }

  // Zerlegt einen Text in Stücke: { text, wert: true | false | undefined }.
  // wert true = gehört zur gewählten Größe, false = gehört zu einer anderen.
  function nachGroesse(text, namen, wahl) {
    const nr = namen.indexOf(wahl), n = namen.length;
    if (nr < 0 || n < 2) return [{ text }];
    const stellen = [];
    const eintragen = (start, ganz, muster) => {
      if (stellen.some(s => start < s.bis && start + ganz.length > s.von)) return true;
      const w = [...ganz.matchAll(muster)];
      if (w.length !== n) return false;
      stellen.push({ von: start, bis: start + ganz.length, werte: w.map(x => [start + x.index, start + x.index + x[0].length]) });
      return true;
    };
    for (const m of text.matchAll(NAMENREIHE)) {
      if (zerlegen(m[0]).join() === namen.join()) eintragen(m.index, m[0], new RegExp(namen.some(x => x.includes('/')) ? NAME : BUCHSTABEN, 'gu'));
    }
    for (const m of text.matchAll(KLAMMERN)) {
      // „88,96“ kann eine Kommazahl sein oder zwei Werte; die Anzahl entscheidet.
      if (!eintragen(m.index, m[0], new RegExp(ZAHL, 'gu'))) eintragen(m.index, m[0], /\d+(?:\.\d+)?[½¼¾⅓⅔⅛]?/gu);
    }
    for (const m of text.matchAll(STRICHE)) {
      // Bei nur zwei Größen sind „Reihe 1-2“ oder „Nr. 3-4“ keine Größenwerte.
      if (n === 2 && /(?:\b(?:Reihen?|Runden?|Rd|Rdn|Nr|R|Rows?|Rounds?|Rnds?)\.?|[Dd]iagramm)\s*$/i.test(text.slice(0, m.index))) continue;
      eintragen(m.index, m[0], new RegExp(ZAHL, 'gu'));
    }
    const aus = [];
    let pos = 0;
    const dazu = (bis, wert) => { if (bis > pos) aus.push({ text: text.slice(pos, bis), wert }); pos = bis; };
    for (const s of stellen.sort((a, b) => a.von - b.von)) {
      dazu(s.von);
      dazu(s.werte[nr][0], false);
      dazu(s.werte[nr][1], true);
      dazu(s.bis, false);
    }
    dazu(text.length);
    return aus;
  }

  global.groessenFinden = groessenFinden;
  global.nachGroesse = nachGroesse;
})(this);
