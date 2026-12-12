// NaberApp yerel deposu: mesajlar ve sohbet özetleri IndexedDB'de, medya Cache API'de.
// Her hesap kendi veritabanını kullanır (aynı cihazda iki hesap karışmasın).

const SURUM = 1;
let db = null;
let dbAd = null;
let medyaCache = null;

export const MEDYA_SINIRLARI = [100, 250, 500, 1024]; // MB
export function medyaSiniri() {
  return (Number(localStorage.getItem('medya-sinir')) || 500) * 1024 * 1024;
}
export function medyaSiniriAyarla(mb) {
  localStorage.setItem('medya-sinir', String(mb));
  return medyaTemizle();
}

function istek(r) {
  return new Promise((coz, red) => {
    r.onsuccess = () => coz(r.result);
    r.onerror = () => red(r.error);
  });
}
function islemBitti(tx) {
  return new Promise((coz, red) => {
    tx.oncomplete = () => coz();
    tx.onerror = () => red(tx.error);
    tx.onabort = () => red(tx.error);
  });
}

export async function depoAc(userId) {
  const ad = `naberapp-${userId}`;
  if (db && dbAd === ad) return db;
  if (db) db.close();
  dbAd = ad;
  db = await new Promise((coz, red) => {
    const r = indexedDB.open(ad, SURUM);
    r.onupgradeneeded = () => {
      const d = r.result;
      const m = d.createObjectStore('mesajlar', { keyPath: 'id' });
      m.createIndex('sohbet', ['chat_id', 'id']);
      d.createObjectStore('sohbetler', { keyPath: 'id' });
      d.createObjectStore('kuyruk', { keyPath: 'istemci_id' });
      d.createObjectStore('meta', { keyPath: 'k' });
      d.createObjectStore('kisiler', { keyPath: 'id' });
      d.createObjectStore('medya', { keyPath: 'id' });
    };
    r.onsuccess = () => coz(r.result);
    r.onerror = () => red(r.error);
    r.onblocked = () => red(new Error('Yerel depo açılamadı'));
  });
  // Başka sekme bu depoyu silmek isterse (çıkış ya da hesap değişimi) bağlantıyı bırak ve
  // sayfayı yenile; yoksa silme sonsuza kadar bekler. Hesap değiştiği için bu sekme de yeni hâli gösterir.
  db.onversionchange = () => {
    db?.close();
    db = null;
    dbAd = null;
    location.reload();
  };
  medyaCache = null;
  return db;
}

export function depoHazirMi() { return !!db; }

// Çıkışta bu cihazdaki tüm NaberApp verisini sil
export async function depoSil(userId) {
  try {
    if (db) { db.close(); db = null; dbAd = null; }
    // Eski sürümde açık kalmış bir sekme silmeyi bekletebilir: en fazla 3 sn bekle, silme arkada sürer
    await Promise.race([istek(indexedDB.deleteDatabase(`naberapp-${userId}`)), new Promise((coz) => setTimeout(coz, 3000))]);
  } catch { /* */ }
  try { await caches.delete(`naber-medya-${userId}`); } catch { /* */ }
}

const tx = (store, mod = 'readonly') => db.transaction(store, mod).objectStore(store);

// ---------- meta ----------
export async function metaAl(k, varsayilan = null) {
  if (!db) return varsayilan;
  const r = await istek(tx('meta').get(k));
  return r ? r.v : varsayilan;
}
export async function metaYaz(k, v) {
  if (!db) return;
  await istek(tx('meta', 'readwrite').put({ k, v }));
}

// ---------- sohbet özetleri ----------
export async function sohbetleriAl() {
  if (!db) return [];
  return istek(tx('sohbetler').getAll());
}
export async function sohbetleriYaz(liste, { tamListe = false } = {}) {
  if (!db) return;
  const t = db.transaction('sohbetler', 'readwrite');
  const s = t.objectStore('sohbetler');
  if (tamListe) s.clear();
  for (const x of liste) s.put(x);
  await islemBitti(t);
}
export async function sohbetSilYerel(id) {
  if (!db) return;
  const t = db.transaction(['sohbetler', 'mesajlar', 'meta'], 'readwrite');
  t.objectStore('sohbetler').delete(id);
  const idx = t.objectStore('mesajlar').index('sohbet');
  idx.openCursor(IDBKeyRange.bound([id, -Infinity], [id, []])).onsuccess = (ev) => {
    const c = ev.target.result;
    if (c) { c.delete(); c.continue(); }
  };
  t.objectStore('meta').delete(`senkron:${id}`);
  t.objectStore('meta').delete(`bas:${id}`);
  await islemBitti(t);
}

// ---------- mesajlar ----------
// Bir sohbetin son N mesajı (id sırasıyla). Geçici (gönderilmemiş) mesajlar string id ile en sona düşer.
export async function mesajlariAl(chatId, { once = null, limit = 80 } = {}) {
  if (!db) return [];
  const idx = tx('mesajlar').index('sohbet');
  const ust = once != null ? [chatId, once] : [chatId, []];
  const aralik = IDBKeyRange.bound([chatId, -Infinity], ust, false, once != null);
  const out = [];
  await new Promise((coz, red) => {
    const r = idx.openCursor(aralik, 'prev');
    r.onsuccess = () => {
      const c = r.result;
      if (!c || out.length >= limit) return coz();
      out.push(c.value);
      c.continue();
    };
    r.onerror = () => red(r.error);
  });
  return out.reverse();
}
export async function mesajAl(id) {
  if (!db) return null;
  return istek(tx('mesajlar').get(id));
}
export async function mesajlariYaz(liste) {
  if (!db || !liste.length) return;
  const t = db.transaction('mesajlar', 'readwrite');
  const s = t.objectStore('mesajlar');
  for (const m of liste) s.put(m);
  await islemBitti(t);
}
export async function mesajlariSil(ids) {
  if (!db || !ids.length) return;
  const t = db.transaction('mesajlar', 'readwrite');
  const s = t.objectStore('mesajlar');
  for (const id of ids) s.delete(id);
  await islemBitti(t);
}

// ---------- kişiler ----------
export async function kisileriYaz(map) {
  const liste = Object.values(map || {});
  if (!db || !liste.length) return;
  const t = db.transaction('kisiler', 'readwrite');
  for (const k of liste) t.objectStore('kisiler').put(k);
  await islemBitti(t);
}
export async function kisileriAl() {
  if (!db) return {};
  const l = await istek(tx('kisiler').getAll());
  return Object.fromEntries(l.map((k) => [k.id, k]));
}

// ---------- gönderim kuyruğu (çevrimdışı) ----------
export async function kuyrugaEkle(is) {
  await istek(tx('kuyruk', 'readwrite').put(is));
}
export async function kuyrukAl() {
  if (!db) return [];
  const l = await istek(tx('kuyruk').getAll());
  return l.sort((a, b) => a.zaman - b.zaman);
}
export async function kuyruktanSil(istemciId) {
  await istek(tx('kuyruk', 'readwrite').delete(istemciId));
}

// ---------- medya (Cache API) ----------
async function cacheAc() {
  if (medyaCache) return medyaCache;
  if (!('caches' in window) || !dbAd) return null;
  medyaCache = await caches.open(dbAd.replace('naberapp-', 'naber-medya-'));
  return medyaCache;
}
const nesneUrl = new Map(); // dosyaId -> objectURL (oturum içi)
function urlKaydet(id, blob) {
  const eski = nesneUrl.get(id);
  if (eski) return eski;
  const u = URL.createObjectURL(blob);
  nesneUrl.set(id, u);
  if (nesneUrl.size > 300) {
    const [ilk] = nesneUrl.keys();
    URL.revokeObjectURL(nesneUrl.get(ilk));
    nesneUrl.delete(ilk);
  }
  return u;
}

// Kendi gönderdiğim dosyayı yüklemeden önce önbelleğe koy
export async function medyaKoy(id, blob) {
  const c = await cacheAc();
  if (!c) return;
  await c.put(`/api/dosya/${id}`, new Response(blob, { headers: { 'content-type': blob.type || 'application/octet-stream' } }));
  await istek(tx('medya', 'readwrite').put({ id, boyut: blob.size, son: Date.now() }));
  medyaTemizle();
}

/**
 * Dosyayı önce bu cihazdan, yoksa sunucudan getir.
 * @returns {Promise<{url:string, blob:Blob}|null>} null: sunucudan da silinmiş (30 gün) ve cihazda yok
 */
export async function medyaGetir(id) {
  if (nesneUrl.has(id)) return { url: nesneUrl.get(id) };
  const c = await cacheAc();
  const anahtar = `/api/dosya/${id}`;
  if (c) {
    const r = await c.match(anahtar);
    if (r) {
      const blob = await r.blob();
      if (db) tx('medya', 'readwrite').put({ id, boyut: blob.size, son: Date.now() });
      return { url: urlKaydet(id, blob), blob };
    }
  }
  let res;
  try {
    res = await fetch(anahtar, { credentials: 'same-origin' });
  } catch {
    throw new Error('çevrimdışı');
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('indirilemedi');
  const blob = await res.blob();
  if (c && blob.size < medyaSiniri() / 4) {
    try {
      await c.put(anahtar, new Response(blob, { headers: { 'content-type': res.headers.get('content-type') || '' } }));
      if (db) await istek(tx('medya', 'readwrite').put({ id, boyut: blob.size, son: Date.now() }));
      medyaTemizle();
    } catch { /* kota dolu olabilir */ }
  }
  return { url: urlKaydet(id, blob), blob };
}

// Herkesten silinen mesajın dosyasını bu cihazdan da sil
export async function medyaSil(id) {
  const u = nesneUrl.get(id);
  if (u) { URL.revokeObjectURL(u); nesneUrl.delete(id); }
  const c = await cacheAc();
  if (c) await c.delete(`/api/dosya/${id}`);
  if (db) await istek(tx('medya', 'readwrite').delete(id));
}

export async function medyaKullanim() {
  if (!db) return { bayt: 0, adet: 0 };
  const l = await istek(tx('medya').getAll());
  return { bayt: l.reduce((a, x) => a + (x.boyut || 0), 0), adet: l.length };
}

// Sınır aşıldıysa en uzun süredir açılmayan medyayı sil
let temizleniyor = false;
export async function medyaTemizle({ hepsi = false } = {}) {
  if (!db || temizleniyor) return;
  temizleniyor = true;
  try {
    const l = (await istek(tx('medya').getAll())).sort((a, b) => a.son - b.son);
    let toplam = l.reduce((a, x) => a + (x.boyut || 0), 0);
    const sinir = hepsi ? 0 : medyaSiniri();
    for (const x of l) {
      if (toplam <= sinir) break;
      await medyaSil(x.id);
      toplam -= x.boyut || 0;
    }
  } finally {
    temizleniyor = false;
  }
}

// Tarayıcıdan kalıcı depolama iste (silinmesin)
export async function kaliciDepolamaIste() {
  try {
    if (navigator.storage?.persisted && await navigator.storage.persisted()) return true;
    if (navigator.storage?.persist) return await navigator.storage.persist();
  } catch { /* */ }
  return false;
}
export async function kaliciMi() {
  try { return !!(await navigator.storage?.persisted?.()); } catch { return false; }
}
