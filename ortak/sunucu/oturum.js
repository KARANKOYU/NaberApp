import { hata, hmac, rastgele, cerez, cerezleriOku, simdi, GUN, arkadasKodu, yeniId, esitMi } from './yardimci.js';

const OTURUM_CEREZ = 'oturum';
const OTURUM_SURE = 30 * GUN;

async function oturumAnahtari(env, token) {
  return hmac(env.ayar.SESSION_SECRET || 'gizli-yok', token);
}

export async function oturumAc(c, userId) {
  const token = rastgele(40);
  const id = await oturumAnahtari(c.env, token);
  const bitis = simdi() + OTURUM_SURE;
  await c.db.run('INSERT INTO sessions (id, user_id, bitis, olusturma) VALUES ($1, $2, $3, $4)', [id, userId, bitis, simdi()]);
  c.cerezler.push(cerez(OTURUM_CEREZ, token, { maxAge: OTURUM_SURE / 1000, guvenli: c.guvenli }));
}

// Tek kullanımlık giriş linki: token sadece linkte durur, veritabanında HMAC'i saklanır
export const GIRIS_LINKI_SURE = 3 * GUN;
export const girisLinkiGecerliMi = (token) => typeof token === 'string' && /^[A-Za-z0-9]{32}$/.test(token);
export async function girisLinkiId(env, token) {
  return hmac(env.ayar.SESSION_SECRET || 'gizli-yok', `giris-linki:${token}`);
}
export async function girisLinkiOlustur(c, userId) {
  const token = rastgele(32);
  const bitis = simdi() + GIRIS_LINKI_SURE;
  await c.db.batch([
    { sql: 'DELETE FROM giris_linkleri WHERE user_id = $1', params: [userId] }, // yeni link eskisini geçersiz kılar
    { sql: 'INSERT INTO giris_linkleri (id, user_id, olusturan_id, bitis, olusturma) VALUES ($1, $2, $3, $4, $5)', params: [await girisLinkiId(c.env, token), userId, c.user?.id || null, bitis, simdi()] },
  ]);
  return { token, bitis };
}

export async function oturumKapat(c) {
  const token = cerezleriOku(c.req)[OTURUM_CEREZ];
  if (token) {
    const id = await oturumAnahtari(c.env, token);
    await c.db.run('DELETE FROM sessions WHERE id = $1', [id]);
  }
  c.cerezler.push(cerez(OTURUM_CEREZ, '', { maxAge: 0, guvenli: c.guvenli }));
}

// İstekteki oturumu çöz; kullanıcı satırını döndür (yoksa null)
export async function kullaniciGetir(c) {
  const token = cerezleriOku(c.req)[OTURUM_CEREZ];
  if (!token || token.length > 100) return null;
  const id = await oturumAnahtari(c.env, token);
  const u = await c.db.get(
    `SELECT u.* , s.bitis AS oturum_bitis FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = $1`,
    [id],
  );
  if (!u) return null;
  if (u.oturum_bitis < simdi()) {
    await c.db.run('DELETE FROM sessions WHERE id = $1', [id]);
    return null;
  }
  u.oturum_id = id;
  return u;
}

export function girisGerekli(c) {
  if (!c.user) throw hata(401, 'Giriş yapman gerekiyor');
  if (c.user.askida) throw hata(403, 'Hesabın askıya alındı. Yöneticiyle konuş.');
  return c.user;
}

export function adminGerekli(c) {
  girisGerekli(c);
  if (!c.user.admin) throw hata(403, 'Bu sayfa sadece yönetici için');
  return c.user;
}

// Kullanıcı adı kuralları
export function kullaniciAdiDogrula(v) {
  v = String(v || '').trim().toLocaleLowerCase('tr');
  if (!/^[a-z0-9_.]{3,20}$/.test(v)) throw hata(400, 'Kullanıcı adı 3-20 karakter olmalı (a-z, 0-9, _ .)');
  return v;
}

export function sifreDogrula(v) {
  if (typeof v !== 'string' || v.length < 6 || v.length > 100) throw hata(400, 'Şifre 6-100 karakter olmalı');
  return v;
}

export async function benzersizKod(db) {
  for (let i = 0; i < 10; i++) {
    const k = arkadasKodu();
    const var_ = await db.get('SELECT 1 AS x FROM users WHERE arkadas_kodu = $1', [k]);
    if (!var_) return k;
  }
  throw hata(500, 'Kod üretilemedi');
}

// İlk admin hesabını ortam değişkenlerinden oluştur (yoksa)
let adminHazir = false;
export async function adminHazirla(env) {
  if (adminHazir) return;
  const ad = (env.ayar.ADMIN_USERNAME || '').trim().toLocaleLowerCase('tr');
  if (!ad || !env.ayar.ADMIN_PASSWORD) return;
  const mevcut = await env.db.get('SELECT id, admin FROM users WHERE kullanici_adi = $1', [ad]);
  if (!mevcut) {
    const hash = await env.sifre.hashle(env.ayar.ADMIN_PASSWORD);
    const id = yeniId();
    await env.db.run(
      `INSERT INTO users (id, ad, soyad, kullanici_adi, sifre_hash, plan, admin, arkadas_kodu, olusturma)
       VALUES ($1, $2, $3, $4, $5, 'kral', 1, $6, $7)`,
      [id, 'Yönetici', '', ad, hash, await benzersizKod(env.db), simdi()],
    );
    await env.db.run(
      "INSERT INTO chat_members (chat_id, user_id, rol, katilma) VALUES ('genel', $1, 'uye', 0) ON CONFLICT (chat_id, user_id) DO NOTHING",
      [id],
    );
  } else if (!mevcut.admin) {
    await env.db.run('UPDATE users SET admin = 1 WHERE id = $1', [mevcut.id]);
  }
  adminHazir = true;
}

// Admin şifresi her zaman ortam değişkeninden kontrol edilir (secret / .env tek kaynak)
export function adminSifresiMi(env, kullaniciAdi, sifre) {
  const ad = (env.ayar.ADMIN_USERNAME || '').trim().toLocaleLowerCase('tr');
  return !!ad && kullaniciAdi === ad && !!env.ayar.ADMIN_PASSWORD && esitMi(sifre, env.ayar.ADMIN_PASSWORD);
}
