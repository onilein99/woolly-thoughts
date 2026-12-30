// Alle Daten liegen nur auf diesem Gerät (IndexedDB).
const speicher = (() => {
  let db;
  const offen = () => db ||= new Promise((ok, nein) => {
    const a = indexedDB.open('maschenwerk', 2);
    a.onupgradeneeded = () => {
      for (const n of ['anleitungen', 'bilder']) if (!a.result.objectStoreNames.contains(n)) a.result.createObjectStore(n, { keyPath: 'id' });
    };
    a.onsuccess = () => { a.result.onversionchange = () => { a.result.close(); db = null; }; ok(a.result); };
    a.onerror = () => { db = null; nein(a.error); };
  });
  const tun = async (wo, modus, f) => {
    const t = (await offen()).transaction(wo, modus);
    const anfrage = f(t);
    return new Promise((ok, nein) => {
      t.oncomplete = () => ok(anfrage?.result);
      t.onerror = t.onabort = () => nein(t.error);
    });
  };
  const A = 'anleitungen', B = 'bilder';
  return {
    alle: () => tun(A, 'readonly', t => t.objectStore(A).getAll()),
    holen: id => tun(A, 'readonly', t => t.objectStore(A).get(id)),
    sichern: a => tun(A, 'readwrite', t => t.objectStore(A).put(a)),
    alleSichern: (liste, bilder) => tun([A, B], 'readwrite', t => {
      liste.forEach(a => t.objectStore(A).put(a));
      bilder.forEach(b => t.objectStore(B).put(b));
    }),
    // Löscht die Anleitung samt ihren Bildern.
    loeschen: (id, bildIds = []) => tun([A, B], 'readwrite', t => {
      t.objectStore(A).delete(id);
      bildIds.forEach(b => t.objectStore(B).delete(b));
    }),
    bildHolen: id => tun(B, 'readonly', t => t.objectStore(B).get(id)),
    bildSichern: b => tun(B, 'readwrite', t => t.objectStore(B).put(b)),
    bildLoeschen: id => tun(B, 'readwrite', t => t.objectStore(B).delete(id)),
  };
})();
