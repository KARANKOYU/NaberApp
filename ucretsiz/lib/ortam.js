// Cloudflare ortamı: D1 adaptörü, PBKDF2 şifre hash'i, ücretsiz kota takibi.
// Ortak çekirdeğin (../../ortak/sunucu) beklediği env nesnesini üretir.

const PBKDF2_TUR = 25000; // Ücretsiz planda istek başına 10 ms CPU sınırı: ~3-4 ms sürer (README'ye bak)
const enc = new TextEncoder();

// ---------- Kota sayacı (yaklaşık; her örnek kendi sayacını 30 sn'de bir veritabanına yazar) ----------
const sayac = { gun: '', istek: 0, okuma: 0, yazma: 0, son: Date.now() };
const bugun = () => new Date().toISOString().slice(0, 10);

function metaSay(meta) {
  if (!meta) return;
  sayac.okuma += meta.rows_read || 0;
  sayac.yazma += meta.rows_written || 0;
}

export function istekSay() {
  const g = bugun();
  if (sayac.gun !== g) { sayac.gun = g; sayac.istek = 0; sayac.okuma = 0; sayac.yazma = 0; }
  sayac.istek++;
}

export async function kotaYaz(db, zorla = false) {
  if (!sayac.istek && !sayac.okuma && !sayac.yazma) return;
  if (!zorla && Date.now() - sayac.son < 30_000 && sayac.istek < 50) return;
  const { gun, istek, okuma, yazma } = sayac;
  sayac.istek = 0; sayac.okuma = 0; sayac.yazma = 0; sayac.son = Date.now();
  try {
    await db.prepare(
      `INSERT INTO kota (gun, istek, okuma, yazma) VALUES (?1, ?2, ?3, ?4)
       ON CONFLICT (gun) DO UPDATE SET istek = istek + ?2, okuma = okuma + ?3, yazma = yazma + ?4`,
    ).bind(gun || bugun(), istek, okuma, yazma).run();
  } catch (e) {
    console.error('kota yazılamadı', e?.message);
  }
}

// ---------- D1 adaptörü ----------
// Ortak SQL'ler $1, $2 ile yazılır; D1 (SQLite) bunları ?1, ?2 olarak bekler.
const cevir = (sql) => sql.replace(/\$(\d+)/g, '?$1');
function param(p) {
  if (p === undefined) return null;
  if (typeof p === 'boolean') return p ? 1 : 0;
  if (p instanceof Uint8Array) return p.buffer.slice(p.byteOffset, p.byteOffset + p.byteLength);
  return p;
}
function d1(db) {
  const hazirla = (sql, params = []) => db.prepare(cevir(sql)).bind(...params.map(param));
  return {
    async all(sql, params) {
      const r = await hazirla(sql, params).all();
      metaSay(r.meta);
      return r.results;
    },
    async get(sql, params) {
      const r = await hazirla(sql, params).all();
      metaSay(r.meta);
      return r.results[0] ?? null;
    },
    async run(sql, params) {
      const r = await hazirla(sql, params).run();
      metaSay(r.meta);
      return { changes: r.meta?.changes ?? 0 };
    },
    async batch(liste) {
      if (!liste.length) return [];
      const r = await db.batch(liste.map(({ sql, params }) => hazirla(sql, params)));
      r.forEach((x) => metaSay(x.meta));
      return r.map((x) => x.results);
    },
  };
}

// ---------- PBKDF2 (Workers WebCrypto) ----------
function b64(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
function b64coz(s) {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}
async function turet(sifre, tuz, tur) {
  const anahtar = await crypto.subtle.importKey('raw', enc.encode(sifre), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: tuz, iterations: tur }, anahtar, 256));
}
const sifre = {
  async hashle(s) {
    const tuz = crypto.getRandomValues(new Uint8Array(16));
    return `pbkdf2$${PBKDF2_TUR}$${b64(tuz)}$${b64(await turet(s, tuz, PBKDF2_TUR))}`;
  },
  async dogrula(s, h) {
    const [tip, tur, tuz, hash] = String(h || '').split('$');
    if (tip !== 'pbkdf2') return false;
    const hesap = await turet(s, b64coz(tuz), Number(tur));
    const beklenen = b64coz(hash);
    if (hesap.length !== beklenen.length) return false;
    let fark = 0;
    for (let i = 0; i < hesap.length; i++) fark |= hesap[i] ^ beklenen[i];
    return fark === 0;
  },
};

function ikili(v) {
  if (v instanceof Uint8Array) return v;
  if (v instanceof ArrayBuffer) return new Uint8Array(v);
  if (Array.isArray(v)) return Uint8Array.from(v);
  return new Uint8Array(0);
}

const MB = 1024 * 1024;

export function ortamOlustur(cfEnv) {
  const db = d1(cfEnv.DB);
  const dosyaDb = d1(cfEnv.DOSYALAR);
  return {
    platform: 'cloudflare',
    ayar: cfEnv,
    db,
    dosyaDb,
    sifre,
    ikili,
    async istatistik() {
      await kotaYaz(cfEnv.DB, true);
      const k = (await db.get('SELECT istek, okuma, yazma FROM kota WHERE gun = $1', [bugun()])) || { istek: 0, okuma: 0, yazma: 0 };
      const boyut = async (d) => {
        const r = await d.prepare('SELECT 1').all();
        return r.meta?.size_after ?? null;
      };
      const anaBoyut = await boyut(cfEnv.DB);
      const dosyaBoyut = await boyut(cfEnv.DOSYALAR);
      const not = 'Yaklaşık değer (her sunucu örneği kendi sayacını 30 sn arayla yazar). Kesin rakam: Cloudflare paneli.';
      return [
        { ad: 'Functions isteği (günlük)', kullanilan: k.istek, sinir: 100000, birim: 'adet', not },
        { ad: 'D1 okunan satır (günlük)', kullanilan: k.okuma, sinir: 5000000, birim: 'adet' },
        { ad: 'D1 yazılan satır (günlük)', kullanilan: k.yazma, sinir: 100000, birim: 'adet' },
        { ad: 'Ana veritabanı (D1)', kullanilan: anaBoyut, sinir: 500 * MB, birim: 'bayt' },
        { ad: 'Dosyalar veritabanı (D1)', kullanilan: dosyaBoyut, sinir: 500 * MB, birim: 'bayt', not: 'Dolarsa ikinci bir dosyalar2 veritabanı eklenebilir (README).' },
      ];
    },
  };
}
