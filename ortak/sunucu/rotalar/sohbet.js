// v2 — NaberApp: sohbetler, mesajlar, arkadaşlık, gruplar, anketler, tepkiler, GIF, notlar, gizlilik.
//
// Yoklama (polling) tasarımı — ücretsiz D1 kotası düşünülerek:
//  * Her değişiklik ilgili sohbetin chats.guncelleme alanını ve tek satırlık sayac('degisim') değerini günceller.
//  * Kullanıcıya özel değişiklikler (arkadaşlık isteği, davet, gruptan çıkarılma, "benden sil") users.sohbet_surum'u günceller.
//  * GET /api/guncellemeler?son=T : hiçbir şey değişmediyse sadece sayac satırını okuyup döner.
//  * İmleç (son) sunucu saatinden 5 sn geride verilir; yarışta kaçan yazma olmasın diye. İstemci id ile tekilleştirir.
import { hata, metin, simdi, GUN, yeniId, jsonOku, tamsayi, rastgele } from '../yardimci.js';
import { girisGerekli, adminGerekli, benzersizKod } from '../oturum.js';
import { sinirla } from '../sinir.js';
import { yaziyaCevir, hakKontrol, hakHarca } from '../ses.js';
import { planBilgi, SINIRLAR, TEPKILER } from '../../public/js/planlar.js';
import { llm, kumruSiniri, ozellikler } from './ai.js';
import { kumruSistem, kimlikTemizle } from '../kumru.js';

const DAKIKA = 60 * 1000;
const SAAT = 60 * DAKIKA;
const PAY = 5000;                 // imleç geri payı
const CEVRIMICI_MS = 150 * 1000;  // son 2,5 dk içinde görüldüyse çevrimiçi
const GORULME_YAZ_MS = 60 * 1000; // son görülme en fazla dakikada bir yazılır
const DUZENLEME_MS = 15 * DAKIKA;
const ANKET_MS = 30 * GUN;
const SAYFA = 50;
const SENKRON_SAYFA = 80;          // D1: sorgu başına en fazla 100 parametre
const SURELI = [0, 24 * 60 * 60, 7 * 24 * 60 * 60];
const SONSUZ = 253402300799000;    // "her zaman sessiz"
const GIF_URL = /^https:\/\/(media\d*|i)\.giphy\.com\/[A-Za-z0-9/._\-?=&%]+$/;
export const GENEL = 'genel';

const ph = (n, bas = 1) => Array.from({ length: n }, (_, i) => `$${i + bas}`).join(', ');
const parcala = (dizi, n = 90) => {
  const out = [];
  for (let i = 0; i < dizi.length; i += n) out.push(dizi.slice(i, i + n));
  return out;
};

// ---------------------------------------------------------------- yardımcılar

// Sohbette değişiklik oldu: yoklayanlar görsün
function degisim(chatId, t) {
  return [
    { sql: 'UPDATE chats SET guncelleme = $1 WHERE id = $2', params: [t, chatId] },
    { sql: "UPDATE sayac SET deger = $1 WHERE ad = 'degisim' AND deger < $1", params: [t] },
  ];
}
// Kişiye özel değişiklik (liste/arkadaşlar yeniden yüklenmeli)
function kisiDegisim(ids, t) {
  ids = [...new Set(ids.filter(Boolean))];
  if (!ids.length) return [];
  return [{ sql: `UPDATE users SET sohbet_surum = $1 WHERE id IN (${ph(ids.length, 2)})`, params: [t, ...ids] }];
}

export function kisi(u) {
  if (!u) return null;
  return {
    id: u.id,
    ad: u.ad,
    soyad: u.soyad,
    kullanici_adi: u.kullanici_adi,
    plan: u.plan,
    isim_rengi: u.plan === 'kral' ? u.isim_rengi || null : null,
    foto_id: u.foto_id || null,
  };
}

// Son görülme / çevrimiçi: karşılıklı gizlilik (ben gizlersem ben de göremem)
function kisiDurumu(hedef, bakan, engelli = false) {
  if (!hedef || !bakan || hedef.id === bakan.id || engelli) return null;
  if (hedef.son_gorulme_gizli || bakan.son_gorulme_gizli) return null;
  const sg = Number(hedef.son_gorulme) || 0;
  const cevrimici = simdi() - sg < CEVRIMICI_MS;
  return { cevrimici, son_gorulme: cevrimici ? null : sg || null };
}

async function engelVar(db, a, b) {
  return !!(await db.get(
    'SELECT 1 AS x FROM blocks WHERE (engelleyen_id = $1 AND engellenen_id = $2) OR (engelleyen_id = $2 AND engellenen_id = $1)',
    [a, b],
  ));
}
async function arkadasMi(db, a, b) {
  return !!(await db.get('SELECT 1 AS x FROM friends WHERE user_id = $1 AND arkadas_id = $2', [a, b]));
}

// Üyelik + sohbet satırı (üye değilse 404)
async function uyelik(c, chatId) {
  const u = girisGerekli(c);
  const r = await c.db.get(
    `SELECT c.*, m.rol, m.sessiz_bitis, m.son_okunan_id, m.katilma, m.sabit, m.arsiv
     FROM chat_members m JOIN chats c ON c.id = m.chat_id
     WHERE m.chat_id = $1 AND m.user_id = $2`,
    [String(chatId || ''), u.id],
  );
  if (!r) throw hata(404, 'Sohbet bulunamadı');
  return r;
}
const yonetici = (s) => s.rol === 'baskan' || s.rol === 'yardimci';

// Grup/genel ayarlarını kim değiştirebilir
function ayarYetkisi(c, s) {
  if (s.tip === 'genel') return !!c.user.admin;
  if (s.tip === 'grup') return yonetici(s);
  return true; // birebir ve kendime: iki taraf da
}

// Genel sohbete sistem satırı (örn. "Mert, Kraliso'nun testini çözdü: 6/10")
export async function sistemMesaji(db, chatId, yazi, url = null) {
  const t = simdi();
  await db.batch([
    {
      sql: `INSERT INTO messages (chat_id, gonderen_id, tip, metin, url, olusturma, guncelleme)
            VALUES ($1, NULL, 'sistem', $2, $3, $4, $4)`,
      params: [chatId, String(yazi).slice(0, 300), url, t],
    },
    ...degisim(chatId, t),
  ]);
}

// Yeni hesap genel sohbete eklenir (geçmişi görür)
export async function genelEkle(db, userId) {
  await db.run(
    "INSERT INTO chat_members (chat_id, user_id, rol, katilma) VALUES ('genel', $1, 'uye', 0) ON CONFLICT (chat_id, user_id) DO NOTHING",
    [userId],
  );
}

// ---------------------------------------------------------------- mesaj çıktısı

// Anket, bakan kişiye göre hazırlanır:
// - gizli oyda (anonim) kimin neye oy verdiği kimseye gönderilmez, sadece sayılar
// - "sonuçlar oy verince" seçiliyse oy vermeyen (anketi açan hariç) sayıları da göremez
function anketHazirla(a, tum, r, ben, admin) {
  const secenekler = jsonOku(a.secenekler_json, []);
  const benim = tum.filter((o) => o.u === ben).map((o) => o.i);
  const bitti = Number(a.bitis) < simdi();
  const gorur = admin || !a.sonuc_gizli || benim.length > 0 || r.gonderen_id === ben || bitti;
  return {
    soru: a.soru,
    secenekler,
    coklu: !!a.coklu_secim,
    anonim: !!a.anonim,
    sonuc_gizli: !!a.sonuc_gizli,
    bitis: a.bitis,
    benim,
    sayilar: gorur ? secenekler.map((_, i) => tum.filter((o) => o.i === i).length) : null,
    kisi: gorur ? new Set(tum.map((o) => o.u)).size : null,
    oylar: gorur && (!a.anonim || admin) ? tum : [],
  };
}

// Mesaj satırlarını istemciye hazırla (tepkiler, anket, yanıt, tek gösterimlik, gönderen bilgisi)
async function mesajlariHazirla(c, rows, { admin = false } = {}) {
  if (!rows.length) return { mesajlar: [], kisiler: {} };
  const ben = c.user.id;
  const ids = rows.map((r) => r.id);
  const anketIds = rows.filter((r) => r.tip === 'anket').map((r) => r.id);
  const tekIds = rows.filter((r) => r.tip === 'tek').map((r) => r.id);
  const yanitIds = [...new Set(rows.map((r) => r.yanit_id).filter(Boolean))];
  const sorgular = [];
  const ekle = (ad, sql, liste) => {
    for (const p of parcala(liste)) sorgular.push({ ad, sql: sql(ph(p.length)), params: p });
  };
  ekle('tepki', (x) => `SELECT message_id, user_id, emoji FROM message_reactions WHERE message_id IN (${x})`, ids);
  ekle('anket', (x) => `SELECT * FROM polls WHERE message_id IN (${x})`, anketIds);
  ekle('oy', (x) => `SELECT message_id, user_id, secenek_index FROM poll_votes WHERE message_id IN (${x})`, anketIds);
  ekle('tek', (x) => `SELECT message_id, user_id FROM tek_goruntuleme WHERE message_id IN (${x})`, tekIds);
  ekle('yanit', (x) => `SELECT id, gonderen_id, tip, metin, silindi_tarihi, dosya_ad FROM messages WHERE id IN (${x})`, yanitIds);
  for (const p of parcala(ids, 80)) {
    sorgular.push({ ad: 'yildiz', sql: `SELECT message_id FROM message_stars WHERE user_id = $1 AND message_id IN (${ph(p.length, 2)})`, params: [ben, ...p] });
  }
  const sonuc = sorgular.length ? await c.db.batch(sorgular.map(({ sql, params }) => ({ sql, params }))) : [];
  const g = { tepki: [], anket: [], oy: [], tek: [], yanit: [], yildiz: [] };
  sorgular.forEach((s, i) => g[s.ad].push(...(sonuc[i] || [])));

  const tepkiler = {};
  for (const t of g.tepki) (tepkiler[t.message_id] ||= []).push({ u: t.user_id, e: t.emoji });
  const oylar = {};
  for (const o of g.oy) (oylar[o.message_id] ||= []).push({ u: o.user_id, i: o.secenek_index });
  const anketler = Object.fromEntries(g.anket.map((a) => [a.message_id, a]));
  const acanlar = {};
  for (const t of g.tek) (acanlar[t.message_id] ||= []).push(t.user_id);
  const yanitlar = Object.fromEntries(g.yanit.map((y) => [y.id, y]));
  const yildizlar = new Set(g.yildiz.map((y) => y.message_id));

  const kisiIds = new Set();
  const mesajlar = rows.map((r) => {
    const silindi = !!r.silindi_tarihi;
    const goster = !silindi || admin;
    if (r.gonderen_id) kisiIds.add(r.gonderen_id);
    const m = {
      id: r.id,
      chat_id: r.chat_id,
      gonderen_id: r.gonderen_id,
      tip: r.tip,
      metin: goster ? r.metin : null,
      url: goster ? r.url : null,
      dosya: goster && r.dosya_id ? { id: r.dosya_id, ad: r.dosya_ad, boyut: r.dosya_boyut, mime: r.dosya_mime } : null,
      yanit_id: r.yanit_id || null,
      duzenlendi: !!r.duzenlendi,
      silindi,
      bitis: r.bitis || null,
      olusturma: r.olusturma,
      guncelleme: r.guncelleme,
      tepkiler: silindi ? [] : tepkiler[r.id] || [],
    };
    if (r.iletildi) m.iletildi = true;
    if (r.sure) m.sure = r.sure;
    if (goster && r.ceviri !== null && r.ceviri !== undefined) m.ceviri = r.ceviri;
    if (yildizlar.has(r.id)) m.yildiz = true;
    if (admin && silindi) m.silindi_tarihi = r.silindi_tarihi;
    if (admin) m.sikayetli = !!r.sikayetli;
    if (r.yanit_id) {
      const y = yanitlar[r.yanit_id];
      m.yanit = y
        ? {
          id: y.id,
          gonderen_id: y.gonderen_id,
          tip: y.tip,
          metin: y.silindi_tarihi ? null : (y.metin || y.dosya_ad || '').slice(0, 120),
          silindi: !!y.silindi_tarihi,
        }
        : { id: r.yanit_id, silindi: true };
      if (y?.gonderen_id) kisiIds.add(y.gonderen_id);
    }
    if (r.tip === 'anket' && anketler[r.id]) m.anket = anketHazirla(anketler[r.id], oylar[r.id] || [], r, ben, admin);
    if (m.anket) for (const o of m.anket.oylar) kisiIds.add(o.u);
    if (r.tip === 'tek') {
      const acan = acanlar[r.id] || [];
      m.tek = { acildi: acan.includes(ben), acan_sayisi: acan.length };
    }
    return m;
  });

  const kisiler = {};
  const kl = [...kisiIds];
  for (const p of parcala(kl)) {
    const us = await c.db.all(`SELECT id, ad, soyad, kullanici_adi, plan, isim_rengi, foto_id FROM users WHERE id IN (${ph(p.length)})`, p);
    for (const u of us) kisiler[u.id] = kisi(u);
  }
  return { mesajlar, kisiler };
}

// Kullanıcının görebileceği mesajlar için ortak koşul ($1 chat, $2 katilma, $3 ben, $4 şimdi)
const GORUNUR = `m.chat_id = $1 AND m.olusturma >= $2
  AND (m.bitis IS NULL OR m.bitis > $4)
  AND NOT EXISTS (SELECT 1 FROM message_hidden h WHERE h.message_id = m.id AND h.user_id = $3)`;

async function mesajSatirlari(c, s, { once, sonraG, sonraId, limit = SAYFA }) {
  const temel = [s.id, s.tip === 'genel' ? 0 : Number(s.katilma) || 0, c.user.id, simdi()];
  if (sonraG !== undefined) {
    return c.db.all(
      `SELECT m.* FROM messages m WHERE ${GORUNUR}
         AND (m.guncelleme > $5 OR (m.guncelleme = $5 AND m.id > $6))
       ORDER BY m.guncelleme, m.id LIMIT ${limit}`,
      [...temel, sonraG, sonraId || 0],
    );
  }
  if (once) {
    const r = await c.db.all(`SELECT m.* FROM messages m WHERE ${GORUNUR} AND m.id < $5 ORDER BY m.id DESC LIMIT ${limit}`, [...temel, once]);
    return r.reverse();
  }
  const r = await c.db.all(`SELECT m.* FROM messages m WHERE ${GORUNUR} ORDER BY m.id DESC LIMIT ${limit}`, temel);
  return r.reverse();
}

// Birebir sohbette karşı tarafın okuma durumu (iki taraf da okundu bilgisini açık tutuyorsa)
async function okumaBilgisi(c, s) {
  if (s.tip !== 'birebir' || c.user.okundu_kapali) return null;
  const k = await c.db.get(
    `SELECT m.son_okunan_id, u.okundu_kapali FROM chat_members m JOIN users u ON u.id = m.user_id
     WHERE m.chat_id = $1 AND m.user_id <> $2`,
    [s.id, c.user.id],
  );
  if (!k || k.okundu_kapali) return null;
  return Number(k.son_okunan_id) || 0;
}

// ---------------------------------------------------------------- sohbet özeti (liste satırı)

async function ozetler(c, satirlar) {
  if (!satirlar.length) return [];
  const ben = c.user;
  const now = simdi();
  const sorgular = [];
  for (const s of satirlar) {
    const katilma = s.tip === 'genel' ? 0 : Number(s.katilma) || 0;
    sorgular.push({
      sql: `SELECT m.id, m.tip, m.metin, m.dosya_ad, m.gonderen_id, m.silindi_tarihi, m.olusturma, u.ad AS gonderen_ad
            FROM messages m LEFT JOIN users u ON u.id = m.gonderen_id
            WHERE ${GORUNUR} ORDER BY m.id DESC LIMIT 1`,
      params: [s.id, katilma, ben.id, now],
    });
    sorgular.push({
      sql: `SELECT m.metin FROM messages m
            WHERE m.chat_id = $1 AND m.id > $2 AND m.olusturma >= $3 AND (m.gonderen_id IS NULL OR m.gonderen_id <> $4)
              AND m.silindi_tarihi IS NULL AND (m.bitis IS NULL OR m.bitis > $5)
            ORDER BY m.id LIMIT 100`,
      params: [s.id, Number(s.son_okunan_id) || 0, katilma, ben.id, now],
    });
    if (s.tip === 'birebir') {
      sorgular.push({
        sql: `SELECT u.id, u.ad, u.soyad, u.kullanici_adi, u.plan, u.isim_rengi, u.foto_id, u.son_gorulme, u.son_gorulme_gizli,
                (SELECT COUNT(*) FROM blocks b WHERE (b.engelleyen_id = u.id AND b.engellenen_id = $2) OR (b.engelleyen_id = $2 AND b.engellenen_id = u.id)) AS engel
              FROM chat_members m JOIN users u ON u.id = m.user_id WHERE m.chat_id = $1 AND m.user_id <> $2`,
        params: [s.id, ben.id],
      });
    } else {
      sorgular.push({ sql: 'SELECT COUNT(*) AS n FROM chat_members WHERE chat_id = $1', params: [s.id] });
    }
  }
  const r = await c.db.batch(sorgular);
  const bahis = `@${ben.kullanici_adi}`.toLocaleLowerCase('tr');
  return satirlar.map((s, i) => {
    const son = r[i * 3][0];
    const okunmamis = r[i * 3 + 1];
    const ek = r[i * 3 + 2];
    const o = {
      id: s.id,
      tip: s.tip,
      ad: s.ad,
      foto_id: s.foto_id || null,
      rol: s.rol,
      sessiz_bitis: Number(s.sessiz_bitis) || 0,
      sureli_sn: Number(s.sureli_sn) || 0,
      sabit_mesaj_id: s.sabit_mesaj_id || null,
      son_okunan_id: Number(s.son_okunan_id) || 0,
      sabit: Number(s.sabit) || 0,
      arsiv: !!Number(s.arsiv),
      okunmamis: okunmamis.length,
      bahsedildi: okunmamis.some((x) => (x.metin || '').toLocaleLowerCase('tr').includes(bahis)),
      guncelleme: s.guncelleme,
      olusturma: s.olusturma,
      son_mesaj: son
        ? {
          id: son.id,
          tip: son.tip,
          metin: son.silindi_tarihi ? null : (son.metin || son.dosya_ad || '').slice(0, 100),
          silindi: !!son.silindi_tarihi,
          gonderen_id: son.gonderen_id,
          gonderen_ad: son.gonderen_ad || null,
          olusturma: son.olusturma,
        }
        : null,
    };
    if (s.tip === 'birebir') {
      const k = ek[0];
      o.karsi = k ? { ...kisi(k), durum: kisiDurumu(k, ben, Number(k.engel) > 0), engel: Number(k.engel) > 0 } : null;
      o.ad = k ? `${k.ad}${k.soyad ? ' ' + k.soyad : ''}` : 'Silinmiş hesap';
    } else {
      o.uye_sayisi = Number(ek[0]?.n) || 0;
    }
    if (s.tip === 'kendime') o.ad = 'Ben';
    return o;
  });
}

const UYELIK_SQL = `SELECT c.*, m.rol, m.sessiz_bitis, m.son_okunan_id, m.katilma, m.sabit, m.arsiv
  FROM chat_members m JOIN chats c ON c.id = m.chat_id WHERE m.user_id = $1`;

async function bekleyenSayilari(c) {
  const [a, b, d] = await c.db.batch([
    { sql: "SELECT COUNT(*) AS n FROM friend_requests WHERE alici_id = $1 AND durum = 'bekliyor'", params: [c.user.id] },
    { sql: "SELECT COUNT(*) AS n FROM group_invites WHERE davetli_id = $1 AND durum = 'bekliyor'", params: [c.user.id] },
    {
      // Arkadaşların görmediğim durumları (engelliler hariç)
      sql: `SELECT COUNT(*) AS n FROM durumlar d JOIN friends f ON f.arkadas_id = d.user_id AND f.user_id = $1
             WHERE d.bitis > $2 AND NOT EXISTS (SELECT 1 FROM durum_goruntuleme v WHERE v.durum_id = d.id AND v.user_id = $1)
               AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.engelleyen_id = $1 AND b.engellenen_id = d.user_id) OR (b.engelleyen_id = d.user_id AND b.engellenen_id = $1))`,
      params: [c.user.id, simdi()],
    },
  ]);
  return { istek: Number(a[0]?.n) || 0, davet: Number(b[0]?.n) || 0, durum: Number(d[0]?.n) || 0 };
}

// ---------------------------------------------------------------- okundu

async function okunduIsaretle(c, chatId, mesajId) {
  mesajId = Number(mesajId) || 0;
  if (!mesajId) return;
  const s = await c.db.get(
    `SELECT c.tip, m.son_okunan_id FROM chat_members m JOIN chats c ON c.id = m.chat_id WHERE m.chat_id = $1 AND m.user_id = $2`,
    [chatId, c.user.id],
  );
  if (!s || Number(s.son_okunan_id) >= mesajId) return;
  const t = simdi();
  const islemler = [{
    sql: 'UPDATE chat_members SET son_okunan_id = $1 WHERE chat_id = $2 AND user_id = $3 AND son_okunan_id < $1',
    params: [mesajId, chatId, c.user.id],
  }];
  // Mavi tik sadece birebir sohbetlerde gösterilir; grupta yazma maliyeti olmasın diye yayılmaz
  if (s.tip === 'birebir') islemler.push(...degisim(chatId, t));
  await c.db.batch(islemler);
}

// ---------------------------------------------------------------- mesaj silme (admin/şikayet için de)

// Başka (silinmemiş) bir mesajda hâlâ kullanılan dosyaları ayıkla: iletilen mesajlar aynı dosyayı paylaşır
async function serbestDosyalar(db, dosyalar) {
  dosyalar = [...new Set(dosyalar.filter(Boolean))];
  const kullanilan = new Set();
  for (const p of parcala(dosyalar, 80)) {
    const rows = await db.all(`SELECT DISTINCT dosya_id FROM messages WHERE dosya_id IN (${ph(p.length)}) AND silindi_tarihi IS NULL`, p);
    for (const r of rows) kullanilan.add(r.dosya_id);
  }
  return dosyalar.filter((d) => !kullanilan.has(d));
}

export async function mesajSil(c, id, { sert = false } = {}) {
  const m = await c.db.get('SELECT id, chat_id, dosya_id FROM messages WHERE id = $1', [id]);
  if (!m) return;
  const t = simdi();
  const islemler = [
    sert
      ? { sql: 'UPDATE messages SET silindi_tarihi = $1, guncelleme = $1, metin = NULL, url = NULL, ceviri = NULL, dosya_id = NULL, dosya_ad = NULL, temizlendi = 1, sikayetli = 0 WHERE id = $2', params: [t, id] }
      : { sql: 'UPDATE messages SET silindi_tarihi = $1, guncelleme = $1 WHERE id = $2 AND silindi_tarihi IS NULL', params: [t, id] },
    { sql: 'UPDATE chats SET sabit_mesaj_id = NULL WHERE id = $1 AND sabit_mesaj_id = $2', params: [m.chat_id, id] },
    ...degisim(m.chat_id, t),
  ];
  await c.db.batch(islemler);
  if (sert && m.dosya_id) await c.fdb.run('DELETE FROM files WHERE id = $1', [m.dosya_id]);
}

export async function mesajSayisi(c) {
  return Number((await c.db.get('SELECT COUNT(*) AS n FROM messages')).n);
}

// ---------------------------------------------------------------- grup üyeliği yardımcıları

// Kod normalleştirme: "abc123", "ABC-123" → "ABC-123"
function kodNormal(v) {
  const kod = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (kod.length !== 6) throw hata(400, 'Arkadaş kodu 6 karakter (örn. ABC-123)');
  return `${kod.slice(0, 3)}-${kod.slice(3)}`;
}

// Arkadaş kodlarını kişi id'lerine çevir (bulunamayan kod hata verir)
async function kodlarCoz(c, kodlar) {
  const ids = [];
  for (const k of kodlar.slice(0, 10)) {
    const kod = kodNormal(k);
    const h = await c.db.get('SELECT id FROM users WHERE arkadas_kodu = $1 AND askida = 0', [kod]);
    if (!h || (await engelVar(c.db, c.user.id, h.id))) throw hata(404, `${kod} koduyla kimse bulunamadı`);
    ids.push(h.id);
  }
  return ids;
}

// Arkadaşlar listeden seçilir (hedefIds) veya kodla eklenir (kodluIds).
// Kodla eklenen kişi arkadaşın değilse doğrudan eklenmez, gruba davet gider.
async function uyeEkleVeyaDavet(c, s, hedefIds, t, kodluIds = []) {
  const ben = c.user;
  const eklenen = [];
  const davet = [];
  const hedefler = [...hedefIds.map((id) => ({ id: String(id) })), ...kodluIds.map((id) => ({ id, kodla: true }))];
  const gorulen = new Set();
  for (const { id, kodla } of hedefler) {
    if (id === ben.id || gorulen.has(id)) continue;
    gorulen.add(id);
    const h = await c.db.get('SELECT id, ad, gruba_ekleme FROM users WHERE id = $1 AND askida = 0', [id]);
    if (!h) continue;
    const arkadas = await arkadasMi(c.db, ben.id, id);
    if (!arkadas && !kodla) throw hata(400, `${h.ad} arkadaş listende değil`);
    if (await engelVar(c.db, ben.id, id)) throw hata(400, `${h.ad} eklenemiyor`);
    if (await c.db.get('SELECT 1 AS x FROM chat_members WHERE chat_id = $1 AND user_id = $2', [s.id, id])) continue;
    if (h.gruba_ekleme === 'kimse' || !arkadas) {
      const var_ = await c.db.get("SELECT id FROM group_invites WHERE chat_id = $1 AND davetli_id = $2 AND durum = 'bekliyor'", [s.id, id]);
      if (!var_) davet.push(h);
    } else {
      eklenen.push(h);
    }
  }
  const islemler = [];
  for (const h of eklenen) {
    islemler.push({
      sql: "INSERT INTO chat_members (chat_id, user_id, rol, katilma) VALUES ($1, $2, 'uye', $3) ON CONFLICT (chat_id, user_id) DO NOTHING",
      params: [s.id, h.id, t],
    });
  }
  for (const h of davet) {
    islemler.push({
      sql: "INSERT INTO group_invites (chat_id, davet_eden_id, davetli_id, durum, olusturma) VALUES ($1, $2, $3, 'bekliyor', $4)",
      params: [s.id, ben.id, h.id, t],
    });
  }
  if (eklenen.length) {
    islemler.push({
      sql: `INSERT INTO messages (chat_id, gonderen_id, tip, metin, olusturma, guncelleme) VALUES ($1, NULL, 'sistem', $2, $3, $3)`,
      params: [s.id, `${ben.ad}, ${eklenen.map((h) => h.ad).join(', ')} kişisini gruba ekledi`.slice(0, 300), t],
    });
  }
  islemler.push(...kisiDegisim([...eklenen, ...davet].map((h) => h.id), t), ...degisim(s.id, t));
  await c.db.batch(islemler);
  return { eklenen: eklenen.length, davet: davet.length };
}

// Başkan ayrılınca/silinince başkanlığı devret; kimse kalmadıysa grubu sil
async function baskanlikDevret(c, chatId) {
  const baskan = await c.db.get("SELECT user_id FROM chat_members WHERE chat_id = $1 AND rol = 'baskan'", [chatId]);
  if (baskan) return;
  const aday = await c.db.get(
    `SELECT user_id FROM chat_members WHERE chat_id = $1
     ORDER BY CASE rol WHEN 'yardimci' THEN 0 ELSE 1 END, katilma LIMIT 1`,
    [chatId],
  );
  if (aday) {
    await c.db.run("UPDATE chat_members SET rol = 'baskan' WHERE chat_id = $1 AND user_id = $2", [chatId, aday.user_id]);
  } else {
    await sohbetiSil(c, chatId);
  }
}

async function sohbetiSil(c, chatId) {
  const dosyalar = (await c.db.all('SELECT dosya_id FROM messages WHERE chat_id = $1 AND dosya_id IS NOT NULL', [chatId])).map((r) => r.dosya_id);
  const s = await c.db.get('SELECT foto_id FROM chats WHERE id = $1', [chatId]);
  if (s?.foto_id) dosyalar.push(s.foto_id);
  await c.db.run('DELETE FROM chats WHERE id = $1', [chatId]);
  for (const p of parcala(await serbestDosyalar(c.db, dosyalar), 50)) await c.fdb.run(`DELETE FROM files WHERE id IN (${ph(p.length)})`, p);
}

// Hesap silinmeden önce: başkan olduğu grupları devret
export async function kullaniciSohbetTemizle(c, userId) {
  const gruplar = await c.db.all("SELECT chat_id FROM chat_members WHERE user_id = $1 AND rol = 'baskan'", [userId]);
  await c.db.run('DELETE FROM chat_members WHERE user_id = $1', [userId]);
  for (const g of gruplar) await baskanlikDevret(c, g.chat_id);
  // Tek kişilik (kendime) sohbetler
  const kendime = await c.db.all("SELECT id FROM chats WHERE tip = 'kendime' AND birebir_anahtar = $1", [`k:${userId}`]);
  for (const k of kendime) await sohbetiSil(c, k.id);
}

// ---------------------------------------------------------------- GIF (GIPHY vekili; anahtar sunucuda)

async function giphy(c, yol, sorgu) {
  const anahtar = c.env.ayar.GIPHY_API_KEY;
  if (!anahtar) throw hata(404, 'GIF kapalı');
  const taban = c.env.ayar.GIPHY_API_URL || 'https://api.giphy.com/v1/gifs/';
  const u = new URL(yol, taban);
  u.searchParams.set('api_key', anahtar);
  u.searchParams.set('limit', '24');
  u.searchParams.set('rating', 'pg-13');
  for (const [k, v] of Object.entries(sorgu)) u.searchParams.set(k, v);
  let res;
  try {
    res = await fetch(u, { signal: AbortSignal.timeout(8000) });
  } catch {
    throw hata(503, 'GIF servisine ulaşılamadı');
  }
  if (!res.ok) throw hata(503, 'GIF servisine ulaşılamadı');
  const d = await res.json();
  const gifler = (d.data || []).map((g) => {
    const im = g.images || {};
    const ana = im.fixed_height || im.downsized || im.original || {};
    const kucuk = im.fixed_width_small || im.fixed_height_small || ana;
    return {
      id: g.id,
      url: ana.webp || ana.url,
      onizleme: kucuk.webp || kucuk.url,
      en: Number(ana.width) || 200,
      boy: Number(ana.height) || 200,
      baslik: (g.title || '').slice(0, 80),
    };
  }).filter((g) => GIF_URL.test(g.url || '') && GIF_URL.test(g.onizleme || ''));
  return { gifler, sonraki: (d.pagination?.offset || 0) + gifler.length, toplam: d.pagination?.total_count || 0 };
}

// ---------------------------------------------------------------- rotalar

// ---------------------------------------------------------------- mesaj gönderme yardımcıları

const ILETILEBILIR = ['metin', 'gif', 'gorsel', 'dosya', 'ses', 'konum', 'cikartma', 'kumru'];
const PLANLI_MAX = 7 * GUN;
const KUMRU_CAGRI = /(^|[^\p{L}\p{N}_])@kumru(?![\p{L}\p{N}_])/iu;

// İşi yanıtı geciktirmeden arkada yap (Cloudflare: waitUntil; Node: süreç zaten açık)
function arkaPlan(c, is) {
  const p = Promise.resolve().then(is).catch((e) => console.error('Arka plan hatası', e?.message || e));
  if (c.ctx?.waitUntil) c.ctx.waitUntil(p);
  return p;
}

// Bu kullanıcı bu sohbete yazabilir mi?
async function yazmaYetkisi(c, s, u) {
  if (s.tip === 'kendime' && !planBilgi(u.plan).kendime) throw hata(403, 'Kendine mesaj Premium özelliği', { premium: true });
  if (s.tip === 'birebir') {
    const k = await c.db.get('SELECT user_id FROM chat_members WHERE chat_id = $1 AND user_id <> $2', [s.id, u.id]);
    if (!k) throw hata(400, 'Bu kişiye artık mesaj gönderilemiyor');
    if (await engelVar(c.db, u.id, k.user_id)) throw hata(403, 'Bu kişiye mesaj gönderemezsin (engel var)');
  }
}

// İstek gövdesinden mesaj alanlarını doğrula → { tip, yazi, url, dosya, anket, sure }
async function govdeCoz(c, s, u, b) {
  const p = planBilgi(u.plan);
  const tip = String(b.tip || 'metin');
  const g = { tip, yazi: null, url: null, dosya: null, anket: null, sure: null };
  if (tip === 'metin') {
    g.yazi = metin(b.metin, SINIRLAR.mesaj, { alan: 'Mesaj' });
  } else if (tip === 'gif') {
    g.url = String(b.url || '');
    if (g.url.length > 500 || !GIF_URL.test(g.url)) throw hata(400, 'Geçersiz GIF');
  } else if (['gorsel', 'dosya', 'tek', 'ses'].includes(tip)) {
    const id = String(b.dosya_id || '');
    if (!/^[A-Za-z0-9]{8,40}$/.test(id)) throw hata(400, 'Dosya bulunamadı');
    const dosya = await c.fdb.get('SELECT id, sahip_id, tip, mime, ad, boyut FROM files WHERE id = $1', [id]);
    if (!dosya || dosya.sahip_id !== u.id) throw hata(400, 'Dosya bulunamadı');
    const beklenen = tip === 'tek' ? 'tek' : tip === 'ses' ? 'ses' : 'mesaj';
    if (dosya.tip !== beklenen) throw hata(400, 'Geçersiz dosya');
    const gorselMi = dosya.mime.startsWith('image/');
    if (tip === 'gorsel' && !gorselMi) throw hata(400, 'Bu bir görsel değil');
    if (tip === 'dosya' && !gorselMi && !p.dosya) throw hata(403, 'Dosya gönderme Premium özelliği', { premium: true });
    if (tip === 'tek' && s.tip === 'kendime') throw hata(400, 'Tek gösterimlik kendine gönderilmez');
    g.dosya = { id: dosya.id, ad: dosya.ad, boyut: Number(dosya.boyut), mime: dosya.mime };
    if (tip === 'ses' || (tip === 'tek' && dosya.mime.startsWith('audio/'))) {
      // Sesli mesaj süresi plana göre (Normal 1 dk, Premium/Kral 2 dk)
      const sn = Math.round(Number(b.sure) || 1);
      if (sn > p.sesSure + 1) {
        throw hata(400, p.sesSure < 120 ? '2 dakikalık sesli mesaj Premium özelliği' : 'Sesli mesaj en fazla 2 dakika olabilir', p.sesSure < 120 ? { premium: true } : undefined);
      }
      g.sure = Math.min(p.sesSure, Math.max(1, sn));
    } else {
      g.yazi = metin(b.metin, SINIRLAR.mesaj, { bos: true, alan: 'Açıklama' }) || null;
    }
  } else if (tip === 'konum') {
    const k = b.konum || {};
    const lat = Number(k.lat);
    const lon = Number(k.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) throw hata(400, 'Geçersiz konum');
    g.url = `${lat.toFixed(6)},${lon.toFixed(6)}`;
    g.yazi = metin(k.ad, 100, { bos: true, alan: 'Konum adı' }) || null;
  } else if (tip === 'anket') {
    const a = b.anket || {};
    const soru = metin(a.soru, SINIRLAR.soru, { alan: 'Anket sorusu' });
    if (!Array.isArray(a.secenekler) || a.secenekler.length < 2 || a.secenekler.length > 10) throw hata(400, 'Ankette 2-10 seçenek olmalı');
    const sec = a.secenekler.map((x) => metin(x, SINIRLAR.sik, { alan: 'Seçenek' }));
    if (new Set(sec.map((x) => x.toLocaleLowerCase('tr'))).size !== sec.length) throw hata(400, 'Aynı seçenek iki kez yazılmış');
    g.anket = { soru, secenekler: sec, coklu: a.coklu ? 1 : 0, anonim: a.anonim ? 1 : 0, sonuc_gizli: a.sonuc_gizli ? 1 : 0 };
    g.yazi = soru;
  } else {
    throw hata(400, 'Geçersiz mesaj tipi');
  }
  return g;
}

function planOzet(g) {
  if (g.tip === 'metin') return String(g.yazi || '').slice(0, 80);
  return { gif: 'GIF', gorsel: '📷 Fotoğraf', dosya: `📎 ${g.dosya?.ad || 'Dosya'}`, ses: '🎤 Sesli mesaj', konum: '📍 Konum', anket: `📊 ${g.anket?.soru || 'Anket'}` }[g.tip] || 'Mesaj';
}

// Mesajı kaydet (gönderen yoksa: Kumru ya da sistem). Sohbeti "değişti" olarak işaretler.
async function mesajYaz(db, s, gonderenId, g, { now = simdi(), istemciId = null, yanitId = null, iletildi = 0 } = {}) {
  // messages.bitis sadece kaybolan mesaj içindir; anketin 30 günlük süresi polls.bitis'te
  const bitis = Number(s.sureli_sn) ? now + Number(s.sureli_sn) * 1000 : null;
  const r = await db.get(
    `INSERT INTO messages (chat_id, gonderen_id, tip, metin, url, dosya_id, dosya_ad, dosya_boyut, dosya_mime, yanit_id, bitis, istemci_id, iletildi, sure, olusturma, guncelleme)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $15) RETURNING *`,
    [s.id, gonderenId, g.tip, g.yazi, g.url, g.dosya?.id || null, g.dosya?.ad || null, g.dosya ? Number(g.dosya.boyut) : null,
      g.dosya?.mime || null, yanitId, bitis, istemciId, iletildi ? 1 : 0, g.sure || null, now],
  );
  const islemler = [...degisim(s.id, now)];
  if (g.anket) {
    islemler.push({
      sql: 'INSERT INTO polls (message_id, soru, secenekler_json, coklu_secim, bitis, anonim, sonuc_gizli) VALUES ($1, $2, $3, $4, $5, $6, $7)',
      params: [r.id, g.anket.soru, JSON.stringify(g.anket.secenekler), g.anket.coklu, Math.min(bitis || Infinity, now + ANKET_MS),
        g.anket.anonim ? 1 : 0, g.anket.sonuc_gizli ? 1 : 0],
    });
  }
  if (gonderenId) {
    // Kendi mesajım okunmuş sayılır; yazıyor… biter
    islemler.push({
      sql: 'UPDATE chat_members SET son_okunan_id = $1, yaziyor = 0 WHERE chat_id = $2 AND user_id = $3',
      params: [r.id, s.id, gonderenId],
    });
  }
  await db.batch(islemler);
  return r;
}

// Gönderimden sonra: @kumru çağrısı (ileride bildirimler de buraya)
function mesajSonrasi(c, s, r, u) {
  if (r.tip === 'metin' && KUMRU_CAGRI.test(r.metin || '') && ozellikler(c.env).kumru) {
    arkaPlan(c, () => kumruCevapla(c, s, r, u));
  }
}

async function kumruCevapla(c, s, tetik, u) {
  try {
    await kumruSiniri(c);
  } catch {
    await mesajYaz(c.db, s, null, { tip: 'kumru', yazi: 'Biraz yoruldum, bir dakika sonra tekrar çağır. 🥱' }, { yanitId: tetik.id });
    return;
  }
  const rows = await c.db.all(
    `SELECT m.tip, m.metin, us.ad FROM messages m LEFT JOIN users us ON us.id = m.gonderen_id
      WHERE m.chat_id = $1 AND m.id <= $2 AND m.olusturma >= $3 AND m.silindi_tarihi IS NULL AND m.tip IN ('metin', 'kumru')
      ORDER BY m.id DESC LIMIT 16`,
    [s.id, tetik.id, s.tip === GENEL ? 0 : Number(s.katilma) || 0],
  );
  const yer = s.tip === 'grup' ? `"${s.ad}" grubunda` : s.tip === GENEL ? 'Genel sohbette' : s.tip === 'kendime' ? `${u.ad}'in kendine notlar sohbetinde` : 'birebir bir sohbette';
  const mesajlar = [{
    role: 'system',
    content: `${kumruSistem(u, { soru: tetik.metin })}\n\nŞu an NaberApp'te ${yer} biri seni "@kumru" diye çağırdı (çağıran: ${u.ad}). Sohbetin son mesajları aşağıda. Sadece çağrıya cevap ver: kısa (en fazla 5 cümle), esprili, sohbetin havasına uygun. Mesajın başına isim ya da "Kumru:" yazma.`,
  }];
  for (const r of rows.reverse()) {
    if (r.tip === 'kumru') mesajlar.push({ role: 'assistant', content: String(r.metin || '').slice(0, 1000) });
    else mesajlar.push({ role: 'user', content: `${r.ad || 'Biri'}: ${String(r.metin || '').slice(0, 500)}` });
  }
  let cevap;
  try {
    cevap = kimlikTemizle(await llm(c.env, mesajlar, { maxToken: 400, sicaklik: 0.9 }));
  } catch {
    cevap = 'Şu an kafa dinliyorum, biraz sonra tekrar çağır. 🕊️';
  }
  await mesajYaz(c.db, s, null, { tip: 'kumru', yazi: cevap.slice(0, 1500) }, { yanitId: tetik.id });
}

// Zamanı gelen zamanlanmış mesajları gönder (yoklamada ve zamanlanmış görevde çağrılır)
let sonPlanKontrol = 0;
export async function planliTeslim(env, now = simdi(), { zorla = false } = {}) {
  if (!zorla && now - sonPlanKontrol < 15 * 1000) return 0;
  sonPlanKontrol = now;
  const db = env.db;
  const rows = await db.all('SELECT * FROM planli_mesajlar WHERE zaman <= $1 ORDER BY zaman LIMIT 20', [now]);
  let n = 0;
  for (const p of rows) {
    // Önce sil: aynı anda iki istek aynı mesajı iki kez göndermesin
    const silindi = await db.get('DELETE FROM planli_mesajlar WHERE id = $1 RETURNING id', [p.id]);
    if (!silindi) continue;
    try {
      const s = await db.get(
        `SELECT c.*, m.katilma FROM chats c JOIN chat_members m ON m.chat_id = c.id AND m.user_id = $2 WHERE c.id = $1`,
        [p.chat_id, p.gonderen_id],
      );
      if (!s) continue;
      if (s.tip === 'birebir') {
        const k = await db.get('SELECT user_id FROM chat_members WHERE chat_id = $1 AND user_id <> $2', [s.id, p.gonderen_id]);
        if (!k || (await engelVar(db, p.gonderen_id, k.user_id))) continue;
      }
      const g = jsonOku(p.govde_json, null);
      if (!g) continue;
      await mesajYaz(db, s, p.gonderen_id, g, { now: simdi(), yanitId: g.yanit_id || null });
      n++;
    } catch (e) {
      console.error('Zamanlanmış mesaj gönderilemedi', e?.message);
    }
  }
  return n;
}

export const rotalar = [
  // ---------- Yoklama ----------
  ['GET', '/api/guncellemeler', async (c) => {
    const u = girisGerekli(c);
    const q = c.url.searchParams;
    const now = simdi();
    const son = Math.max(0, Number(q.get('son')) || 0);
    const acik = q.get('acik') || '';
    const yeniSon = now - PAY;

    const islemler = [];
    if (now - (Number(u.son_gorulme) || 0) > GORULME_YAZ_MS) {
      islemler.push(c.db.run('UPDATE users SET son_gorulme = $1 WHERE id = $2', [now, u.id]));
    }
    const okundu = q.get('okundu');
    if (okundu) {
      const [ch, id] = okundu.split(':');
      islemler.push(okunduIsaretle(c, ch, id));
    }
    await Promise.all(islemler);
    await planliTeslim(c.env, now).catch((e) => console.error('planlı', e?.message));

    const g = await c.db.get("SELECT deger FROM sayac WHERE ad = 'degisim'");
    const genelDegisti = Number(g?.deger) > son;
    const hesapDegisti = (Number(u.sohbet_surum) || 0) > son;
    const durumIste = q.get('durum') === '1' && acik;
    const yanit = { son: Math.max(son, yeniSon) };
    if (acik) {
      // Açık sohbette "yazıyor…" (sadece üyesi olduğum sohbet)
      yanit.yaziyor = (await c.db.all(
        `SELECT m.user_id FROM chat_members m WHERE m.chat_id = $1 AND m.yaziyor > $2 AND m.user_id <> $3
           AND EXISTS (SELECT 1 FROM chat_members b WHERE b.chat_id = $1 AND b.user_id = $3)`,
        [acik, now - 6000, u.id],
      )).map((r) => r.user_id);
    }
    if (!son) return { ...yanit, hesap: true };
    if (!genelDegisti && !hesapDegisti && !durumIste) return yanit;

    if (hesapDegisti) {
      yanit.hesap = true;
      yanit.gizlenen = (await c.db.all(
        'SELECT message_id FROM message_hidden WHERE user_id = $1 AND olusturma > $2', [u.id, son],
      )).map((r) => r.message_id);
      yanit.bekleyen = await bekleyenSayilari(c);
    }
    if (genelDegisti) {
      const degisen = await c.db.all(`${UYELIK_SQL} AND c.guncelleme > $2`, [u.id, son]);
      yanit.sohbetler = await ozetler(c, degisen);
      // Herkesten silinen mesajlar (açık olmayan sohbetler için de; istemci önbelleğini temizler)
      if (degisen.length) {
        const chatIds = degisen.map((s) => s.id);
        const sil = [];
        for (const p of parcala(chatIds, 80)) {
          sil.push(...await c.db.all(
            `SELECT id, chat_id FROM messages WHERE silindi_tarihi > $1 AND chat_id IN (${ph(p.length, 2)})`,
            [son, ...p],
          ));
        }
        if (sil.length) yanit.silinen = sil.map((r) => ({ id: r.id, chat_id: r.chat_id }));
      }
      const acikSohbet = acik && degisen.find((s) => s.id === acik);
      if (acikSohbet) {
        const rows = await mesajSatirlari(c, acikSohbet, { sonraG: son, sonraId: 0, limit: SENKRON_SAYFA });
        const h = await mesajlariHazirla(c, rows);
        yanit.acik = {
          id: acik,
          ...h,
          devam: rows.length === SENKRON_SAYFA,
          okuma: await okumaBilgisi(c, acikSohbet),
          sabit_mesaj_id: acikSohbet.sabit_mesaj_id || null,
          sureli_sn: Number(acikSohbet.sureli_sn) || 0,
        };
      }
    }
    if (durumIste) {
      const k = await c.db.get(
        `SELECT u.id, u.son_gorulme, u.son_gorulme_gizli FROM chat_members m JOIN chats ch ON ch.id = m.chat_id
         JOIN users u ON u.id = m.user_id WHERE m.chat_id = $1 AND ch.tip = 'birebir' AND m.user_id <> $2`,
        [acik, u.id],
      );
      if (k) yanit.karsi_durum = kisiDurumu(k, u, await engelVar(c.db, u.id, k.id));
    }
    return yanit;
  }],

  // ---------- Sohbet listesi ----------
  ['GET', '/api/sohbetler', async (c) => {
    const u = girisGerekli(c);
    const son = simdi() - PAY;
    const satirlar = await c.db.all(UYELIK_SQL, [u.id]);
    const sohbetler = await ozetler(c, satirlar);
    return { sohbetler, son, bekleyen: await bekleyenSayilari(c) };
  }],

  ['GET', '/api/sohbetler/:id', async (c) => {
    const s = await uyelik(c, c.params.id);
    const ben = c.user;
    const out = {
      id: s.id, tip: s.tip, ad: s.ad, foto_id: s.foto_id || null, sureli_sn: Number(s.sureli_sn) || 0,
      sabit_mesaj_id: s.sabit_mesaj_id || null, rol: s.rol, sessiz_bitis: Number(s.sessiz_bitis) || 0,
      olusturma: s.olusturma, aciklama: s.aciklama || '', sabit: Number(s.sabit) || 0, arsiv: !!Number(s.arsiv),
    };
    if (s.tip === 'grup' && yonetici(s)) out.davet_kodu = s.davet_kodu || null;
    const uyeler = await c.db.all(
      `SELECT u.id, u.ad, u.soyad, u.kullanici_adi, u.plan, u.isim_rengi, u.foto_id, u.hakkinda, u.son_gorulme, u.son_gorulme_gizli, m.rol, m.katilma
       FROM chat_members m JOIN users u ON u.id = m.user_id WHERE m.chat_id = $1
       ORDER BY CASE m.rol WHEN 'baskan' THEN 0 WHEN 'yardimci' THEN 1 ELSE 2 END, u.ad`,
      [s.id],
    );
    const engeller = new Set((await c.db.all(
      'SELECT engelleyen_id, engellenen_id FROM blocks WHERE engelleyen_id = $1 OR engellenen_id = $1', [ben.id],
    )).map((b) => (b.engelleyen_id === ben.id ? b.engellenen_id : b.engelleyen_id)));
    const arkadaslar = new Set((await c.db.all('SELECT arkadas_id FROM friends WHERE user_id = $1', [ben.id])).map((r) => r.arkadas_id));
    out.uyeler = uyeler.map((x) => ({
      ...kisi(x),
      rol: x.rol,
      durum: kisiDurumu(x, ben, engeller.has(x.id)),
      arkadas: arkadaslar.has(x.id),
      engelli: engeller.has(x.id),
    }));
    if (s.tip === 'birebir') {
      const k = out.uyeler.find((x) => x.id !== ben.id);
      const ku = k && uyeler.find((x) => x.id === k.id);
      out.karsi = k ? { ...k, hakkinda: k.engelli ? '' : ku?.hakkinda || '' } : null;
      out.ad = k ? `${k.ad}${k.soyad ? ' ' + k.soyad : ''}` : 'Silinmiş hesap';
      out.engel = k ? k.engelli : true;
      out.okuma = await okumaBilgisi(c, s);
    }
    if (s.tip === 'kendime') out.ad = 'Ben';
    if (s.tip === 'grup' && yonetici(s)) {
      out.davetliler = (await c.db.all(
        `SELECT g.id, u.id AS user_id, u.ad, u.soyad, u.kullanici_adi, u.plan, u.isim_rengi, u.foto_id
         FROM group_invites g JOIN users u ON u.id = g.davetli_id WHERE g.chat_id = $1 AND g.durum = 'bekliyor'`,
        [s.id],
      )).map((r) => ({ davet_id: r.id, ...kisi({ ...r, id: r.user_id }) }));
    }
    if (s.sabit_mesaj_id) {
      const rows = await c.db.all('SELECT * FROM messages WHERE id = $1 AND chat_id = $2 AND silindi_tarihi IS NULL', [s.sabit_mesaj_id, s.id]);
      out.sabit = (await mesajlariHazirla(c, rows)).mesajlar[0] || null;
    }
    return out;
  }],

  ['GET', '/api/sohbetler/:id/mesajlar', async (c) => {
    const s = await uyelik(c, c.params.id);
    const q = c.url.searchParams;
    const son = simdi() - PAY;
    let rows;
    let devam = false;
    if (q.has('sonra')) {
      rows = await mesajSatirlari(c, s, { sonraG: Number(q.get('sonra')) || 0, sonraId: Number(q.get('sonra_id')) || 0, limit: SENKRON_SAYFA });
      devam = rows.length === SENKRON_SAYFA;
    } else {
      const once = Number(q.get('once')) || 0;
      rows = await mesajSatirlari(c, s, { once, limit: SAYFA });
      devam = rows.length === SAYFA;
    }
    const h = await mesajlariHazirla(c, rows);
    return {
      ...h, devam, son,
      okuma: await okumaBilgisi(c, s),
      sabit_mesaj_id: s.sabit_mesaj_id || null,
      sureli_sn: Number(s.sureli_sn) || 0,
    };
  }],

  ['POST', '/api/sohbetler/:id/okundu', async (c) => {
    await uyelik(c, c.params.id);
    const b = await c.body();
    await okunduIsaretle(c, c.params.id, b.id);
    return { ok: true };
  }],

  // ---------- Mesaj gönder (zaman verilirse zamanlanmış mesaj) ----------
  ['POST', '/api/sohbetler/:id/mesajlar', async (c) => {
    const s = await uyelik(c, c.params.id);
    const u = c.user;
    const b = await c.body();
    const now = simdi();
    await yazmaYetkisi(c, s, u);

    // Çevrimdışı kuyruktan tekrar gelen aynı mesajı ikinci kez kaydetme
    const istemciId = typeof b.istemci_id === 'string' && /^[A-Za-z0-9_-]{8,40}$/.test(b.istemci_id) ? b.istemci_id : null;
    if (istemciId) {
      const iz = Math.max(now - 7 * GUN, (Number(b.istemci_zaman) || now) - 2 * DAKIKA);
      const ayni = await c.db.all(
        'SELECT * FROM messages WHERE chat_id = $1 AND guncelleme >= $2 AND gonderen_id = $3 AND istemci_id = $4 LIMIT 1',
        [s.id, iz, u.id, istemciId],
      );
      if (ayni.length) return { mesaj: (await mesajlariHazirla(c, ayni)).mesajlar[0], tekrar: true };
    }
    await sinirla(c, `mesaj:${u.id}`, 40, DAKIKA, 'Çok hızlı yazıyorsun, biraz yavaş');

    const g = await govdeCoz(c, s, u, b);
    let yanitId = null;
    if (b.yanit_id) {
      const y = await c.db.get('SELECT id FROM messages WHERE id = $1 AND chat_id = $2', [Number(b.yanit_id) || 0, s.id]);
      if (y) yanitId = y.id;
    }

    if (b.zaman) {
      const zaman = Number(b.zaman);
      if (!(zaman >= now + 50 * 1000) || zaman > now + PLANLI_MAX) throw hata(400, 'Zamanlanmış mesaj en erken 1 dakika, en geç 7 gün sonrası için kurulur');
      if (g.tip === 'tek') throw hata(400, 'Tek gösterimlik mesaj zamanlanamaz');
      const n = await c.db.get('SELECT COUNT(*) AS n FROM planli_mesajlar WHERE gonderen_id = $1', [u.id]);
      if (Number(n.n) >= 20) throw hata(400, 'En fazla 20 zamanlanmış mesajın olabilir');
      const r = await c.db.get(
        'INSERT INTO planli_mesajlar (chat_id, gonderen_id, govde_json, zaman, olusturma) VALUES ($1, $2, $3, $4, $5) RETURNING id',
        [s.id, u.id, JSON.stringify({ ...g, yanit_id: yanitId }), zaman, now],
      );
      return { planli: { id: r.id, zaman, ozet: planOzet(g) } };
    }

    const r = await mesajYaz(c.db, s, u.id, g, { now, istemciId, yanitId });
    mesajSonrasi(c, s, r, u);
    return { mesaj: (await mesajlariHazirla(c, [r])).mesajlar[0] };
  }],

  // ---------- Zamanlanmış mesajlar ----------
  ['GET', '/api/sohbetler/:id/planli', async (c) => {
    const s = await uyelik(c, c.params.id);
    const rows = await c.db.all(
      'SELECT id, govde_json, zaman FROM planli_mesajlar WHERE gonderen_id = $1 AND chat_id = $2 ORDER BY zaman LIMIT 50',
      [c.user.id, s.id],
    );
    return { planli: rows.map((r) => ({ id: r.id, zaman: r.zaman, ozet: planOzet(jsonOku(r.govde_json, {})) })) };
  }],

  ['DELETE', '/api/planli/:id', async (c) => {
    const u = girisGerekli(c);
    await c.db.run('DELETE FROM planli_mesajlar WHERE id = $1 AND gonderen_id = $2', [Number(c.params.id) || 0, u.id]);
    return { ok: true };
  }],

  // ---------- Yazıyor… (istemci yazarken en fazla 4 sn'de bir gönderir) ----------
  ['POST', '/api/sohbetler/:id/yaziyor', async (c) => {
    const u = girisGerekli(c);
    const t = simdi();
    await c.db.run(
      'UPDATE chat_members SET yaziyor = $1 WHERE chat_id = $2 AND user_id = $3 AND yaziyor < $4',
      [t, String(c.params.id), u.id, t - 3000],
    );
    return { ok: true };
  }],

  // ---------- İlet (en fazla 5 sohbete) ----------
  ['POST', '/api/mesajlar/:id/ilet', async (c) => {
    const u = girisGerekli(c);
    const m = await c.db.get('SELECT * FROM messages WHERE id = $1', [Number(c.params.id) || 0]);
    if (!m || m.silindi_tarihi) throw hata(404, 'Mesaj bulunamadı');
    const kaynak = await uyelik(c, m.chat_id);
    if (kaynak.tip !== GENEL && m.olusturma < Number(kaynak.katilma)) throw hata(404, 'Mesaj bulunamadı');
    if (!ILETILEBILIR.includes(m.tip)) throw hata(400, 'Bu mesaj iletilemez');
    if (m.tip === 'dosya' && !String(m.dosya_mime || '').startsWith('image/') && !planBilgi(u.plan).dosya) {
      throw hata(403, 'Dosya gönderme Premium özelliği', { premium: true });
    }
    if (m.dosya_id && !(await c.fdb.get('SELECT id FROM files WHERE id = $1', [m.dosya_id]))) {
      throw hata(410, 'Bu dosya artık sunucuda yok, iletilemez');
    }
    const b = await c.body();
    const hedefIds = [...new Set((Array.isArray(b.sohbetler) ? b.sohbetler : []).map(String))].slice(0, 5);
    if (!hedefIds.length) throw hata(400, 'Sohbet seç');
    await sinirla(c, `mesaj:${u.id}`, 40, DAKIKA, 'Çok hızlı yazıyorsun, biraz yavaş');
    const hedefler = [];
    for (const id of hedefIds) {
      const s = await uyelik(c, id);
      await yazmaYetkisi(c, s, u);
      hedefler.push(s);
    }
    const g = {
      tip: m.tip === 'kumru' ? 'metin' : m.tip,
      yazi: m.metin,
      url: m.url,
      dosya: m.dosya_id ? { id: m.dosya_id, ad: m.dosya_ad, boyut: m.dosya_boyut, mime: m.dosya_mime } : null,
      sure: m.sure || null,
      anket: null,
    };
    const t = simdi();
    for (const s of hedefler) await mesajYaz(c.db, s, u.id, g, { now: t, iletildi: 1 });
    return { iletilen: hedefler.length };
  }],

  // ---------- Yıldızlı mesajlar ----------
  ['POST', '/api/mesajlar/:id/yildiz', async (c) => {
    const u = girisGerekli(c);
    const m = await c.db.get('SELECT id, chat_id FROM messages WHERE id = $1', [Number(c.params.id) || 0]);
    if (!m) throw hata(404, 'Mesaj bulunamadı');
    await uyelik(c, m.chat_id);
    const b = await c.body();
    if (b.yildiz) {
      const n = await c.db.get('SELECT COUNT(*) AS n FROM message_stars WHERE user_id = $1', [u.id]);
      if (Number(n.n) >= 500) throw hata(400, 'En fazla 500 yıldızlı mesaj');
      await c.db.run(
        'INSERT INTO message_stars (user_id, message_id, olusturma) VALUES ($1, $2, $3) ON CONFLICT (user_id, message_id) DO NOTHING',
        [u.id, m.id, simdi()],
      );
    } else {
      await c.db.run('DELETE FROM message_stars WHERE user_id = $1 AND message_id = $2', [u.id, m.id]);
    }
    return { yildiz: !!b.yildiz };
  }],

  ['GET', '/api/yildizli', async (c) => {
    const u = girisGerekli(c);
    const rows = await c.db.all(
      `SELECT m.* FROM message_stars st
         JOIN messages m ON m.id = st.message_id
         JOIN chat_members cm ON cm.chat_id = m.chat_id AND cm.user_id = $1
        WHERE st.user_id = $1 AND m.silindi_tarihi IS NULL AND (m.bitis IS NULL OR m.bitis > $2)
        ORDER BY st.olusturma DESC LIMIT 200`,
      [u.id, simdi()],
    );
    return mesajlariHazirla(c, rows);
  }],

  // ---------- Mesaj bilgisi: grupta kimler okudu (sadece gönderen görür) ----------
  ['GET', '/api/mesajlar/:id/bilgi', async (c) => {
    const u = girisGerekli(c);
    const m = await c.db.get('SELECT id, chat_id, gonderen_id, olusturma FROM messages WHERE id = $1', [Number(c.params.id) || 0]);
    if (!m || m.gonderen_id !== u.id) throw hata(404, 'Mesaj bulunamadı');
    await uyelik(c, m.chat_id);
    const uyeler = await c.db.all(
      `SELECT u.*, cm.son_okunan_id FROM chat_members cm JOIN users u ON u.id = cm.user_id
        WHERE cm.chat_id = $1 AND cm.user_id <> $2 AND cm.katilma <= $3`,
      [m.chat_id, u.id, m.olusturma],
    );
    // Okundu bilgisi karşılıklıdır: ben kapattıysam kimseninkini göremem; kapatanın okuduğu görünmez
    const benKapali = !!u.okundu_kapali;
    const okuyan = benKapali ? [] : uyeler.filter((x) => !x.okundu_kapali && Number(x.son_okunan_id) >= m.id);
    return { okuyan: okuyan.map(kisi), kalan: uyeler.length - okuyan.length, gizli: benKapali };
  }],

  // ---------- Okunmamışları Kumru özetlesin ----------
  ['POST', '/api/sohbetler/:id/ozet', async (c) => {
    const s = await uyelik(c, c.params.id);
    const u = c.user;
    if (!ozellikler(c.env).kumru) throw hata(404, 'Kumru kapalı');
    await kumruSiniri(c);
    const rows = await c.db.all(
      `SELECT m.tip, m.metin, m.gonderen_id, us.ad FROM messages m LEFT JOIN users us ON us.id = m.gonderen_id
        WHERE m.chat_id = $1 AND m.id > $2 AND m.olusturma >= $3 AND m.silindi_tarihi IS NULL
          AND m.tip IN ('metin', 'kumru', 'anket', 'sistem')
        ORDER BY m.id DESC LIMIT 150`,
      [s.id, Number(s.son_okunan_id) || 0, s.tip === GENEL ? 0 : Number(s.katilma) || 0],
    );
    if (rows.length < 3) throw hata(400, 'Özetlenecek kadar okunmamış mesaj yok');
    const satirlar = rows.reverse().map((r) => `${r.tip === 'kumru' ? 'Kumru' : r.tip === 'sistem' ? '[bilgi]' : r.ad || 'Biri'}: ${String(r.metin || '').slice(0, 300)}`);
    const cevap = await llm(c.env, [
      { role: 'system', content: `${kumruSistem(u)}\n\nŞimdi görevin: aşağıdaki okunmamış sohbet mesajlarını ${u.ad} için özetlemek. En fazla 6 madde, kısa ve esprili ama doğru. Kim ne demiş, karar/plan varsa onu öne çıkar. Mesajlarda olmayan şeyi uydurma.` },
      { role: 'user', content: satirlar.join('\n').slice(0, 12000) },
    ], { maxToken: 600, sicaklik: 0.5 });
    return { ozet: kimlikTemizle(cevap).slice(0, 2500), adet: rows.length };
  }],

  // ---------- Mesaj düzenle (15 dk) ----------
  ['PUT', '/api/mesajlar/:id', async (c) => {
    const u = girisGerekli(c);
    const m = await c.db.get('SELECT * FROM messages WHERE id = $1', [Number(c.params.id) || 0]);
    if (!m || m.gonderen_id !== u.id) throw hata(404, 'Mesaj bulunamadı');
    await uyelik(c, m.chat_id);
    if (m.tip !== 'metin' || m.silindi_tarihi) throw hata(400, 'Bu mesaj düzenlenemez');
    if (simdi() - m.olusturma > DUZENLEME_MS) throw hata(400, 'Mesajlar sadece ilk 15 dakika düzenlenebilir');
    const b = await c.body();
    const yazi = metin(b.metin, SINIRLAR.mesaj, { alan: 'Mesaj' });
    const t = simdi();
    await c.db.batch([
      { sql: 'UPDATE messages SET metin = $1, duzenlendi = 1, guncelleme = $2 WHERE id = $3', params: [yazi, t, m.id] },
      ...degisim(m.chat_id, t),
    ]);
    return { ok: true, guncelleme: t };
  }],

  // ---------- Mesaj sil (benden / herkesten) ----------
  ['DELETE', '/api/mesajlar/:id', async (c) => {
    const u = girisGerekli(c);
    const m = await c.db.get('SELECT id, chat_id, gonderen_id, silindi_tarihi FROM messages WHERE id = $1', [Number(c.params.id) || 0]);
    if (!m) throw hata(404, 'Mesaj bulunamadı');
    const s = await uyelik(c, m.chat_id);
    const t = simdi();
    if (c.url.searchParams.get('herkes') === '1') {
      const yetki = m.gonderen_id === u.id
        || (s.tip === 'grup' && yonetici(s))
        || (s.tip === 'genel' && u.admin);
      if (!yetki) throw hata(403, 'Bu mesajı herkesten silemezsin');
      if (!m.gonderen_id && !u.admin) throw hata(403, 'Sistem mesajı silinemez');
      await mesajSil(c, m.id);
    } else {
      await c.db.batch([
        { sql: 'INSERT INTO message_hidden (message_id, user_id, olusturma) VALUES ($1, $2, $3) ON CONFLICT (message_id, user_id) DO NOTHING', params: [m.id, u.id, t] },
        ...kisiDegisim([u.id], t), // diğer cihazlarım da gizlesin
      ]);
    }
    return { ok: true };
  }],

  // ---------- Tepki ----------
  // ---------- Sesli mesajı yazıya çevir (bir kez çevrilir, herkes görür, tekrar bakmak hak harcamaz) ----------
  ['POST', '/api/mesajlar/:id/yaziya', async (c) => {
    girisGerekli(c);
    const m = await c.db.get(
      'SELECT id, chat_id, tip, dosya_id, sure, ceviri, silindi_tarihi, bitis FROM messages WHERE id = $1',
      [Number(c.params.id) || 0],
    );
    if (!m || m.silindi_tarihi || m.tip !== 'ses' || (m.bitis && m.bitis < simdi())) throw hata(404, 'Mesaj bulunamadı');
    await uyelik(c, m.chat_id);
    if (m.ceviri !== null && m.ceviri !== undefined) return { ceviri: m.ceviri };
    const { kalan } = await hakKontrol(c, 'ceviri');
    await sinirla(c, `ceviri-dk:${c.user.id}`, 10, 60 * 1000, 'Biraz yavaş, bir dakika sonra tekrar dene.');
    const f = m.dosya_id ? await c.fdb.get('SELECT mime, veri FROM files WHERE id = $1', [m.dosya_id]) : null;
    if (!f) throw hata(410, 'Bu sesli mesaj artık sunucuda yok');
    const yazi = [...(await yaziyaCevir(c, { veri: c.env.ikili(f.veri), mime: f.mime, sure: m.sure }))].slice(0, 4000).join('')
      || '(Konuşma anlaşılmadı)';
    const t = simdi();
    await c.db.batch([
      { sql: 'UPDATE messages SET ceviri = $1, guncelleme = $2 WHERE id = $3 AND ceviri IS NULL', params: [yazi, t, m.id] },
      ...degisim(m.chat_id, t),
    ]);
    await hakHarca(c, 'ceviri');
    const son = await c.db.get('SELECT ceviri FROM messages WHERE id = $1', [m.id]);
    return { ceviri: son?.ceviri ?? yazi, kalan: kalan - 1 };
  }],

  ['POST', '/api/mesajlar/:id/tepki', async (c) => {
    const u = girisGerekli(c);
    const m = await c.db.get('SELECT id, chat_id, silindi_tarihi, tip FROM messages WHERE id = $1', [Number(c.params.id) || 0]);
    if (!m || m.silindi_tarihi || m.tip === 'sistem') throw hata(404, 'Mesaj bulunamadı');
    await uyelik(c, m.chat_id);
    const b = await c.body();
    const emoji = String(b.emoji || '');
    if (emoji && !TEPKILER.includes(emoji)) throw hata(400, 'Geçersiz tepki');
    const t = simdi();
    await c.db.batch([
      emoji
        ? { sql: 'INSERT INTO message_reactions (message_id, user_id, emoji) VALUES ($1, $2, $3) ON CONFLICT (message_id, user_id) DO UPDATE SET emoji = excluded.emoji', params: [m.id, u.id, emoji] }
        : { sql: 'DELETE FROM message_reactions WHERE message_id = $1 AND user_id = $2', params: [m.id, u.id] },
      { sql: 'UPDATE messages SET guncelleme = $1 WHERE id = $2', params: [t, m.id] },
      ...degisim(m.chat_id, t),
    ]);
    return { ok: true };
  }],

  // ---------- Anket oyu ----------
  ['POST', '/api/mesajlar/:id/oy', async (c) => {
    const u = girisGerekli(c);
    const id = Number(c.params.id) || 0;
    const m = await c.db.get('SELECT m.id, m.chat_id, m.silindi_tarihi, p.secenekler_json, p.coklu_secim, p.bitis FROM messages m JOIN polls p ON p.message_id = m.id WHERE m.id = $1', [id]);
    if (!m || m.silindi_tarihi) throw hata(404, 'Anket bulunamadı');
    await uyelik(c, m.chat_id);
    if (m.bitis < simdi()) throw hata(400, 'Anket sona erdi');
    const b = await c.body();
    const n = jsonOku(m.secenekler_json, []).length;
    const secim = [...new Set((Array.isArray(b.secimler) ? b.secimler : []).map(Number))];
    for (const x of secim) if (!Number.isInteger(x) || x < 0 || x >= n) throw hata(400, 'Geçersiz seçim');
    if (!m.coklu_secim && secim.length > 1) throw hata(400, 'Bu ankette tek seçim yapılır');
    const t = simdi();
    await c.db.batch([
      { sql: 'DELETE FROM poll_votes WHERE message_id = $1 AND user_id = $2', params: [id, u.id] },
      ...secim.map((x) => ({ sql: 'INSERT INTO poll_votes (message_id, user_id, secenek_index) VALUES ($1, $2, $3)', params: [id, u.id, x] })),
      { sql: 'UPDATE messages SET guncelleme = $1 WHERE id = $2', params: [t, id] },
      ...degisim(m.chat_id, t),
    ]);
    const satir = await c.db.all('SELECT * FROM messages WHERE id = $1', [id]);
    const h = await mesajlariHazirla(c, satir);
    return { ok: true, mesaj: h.mesajlar[0], kisiler: h.kisiler };
  }],

  // ---------- Tek gösterimlik medyayı aç (sadece Android uygulaması) ----------
  ['POST', '/api/mesajlar/:id/ac', async (c) => {
    const u = girisGerekli(c);
    const m = await c.db.get('SELECT * FROM messages WHERE id = $1', [Number(c.params.id) || 0]);
    if (!m || m.tip !== 'tek' || m.silindi_tarihi) throw hata(404, 'Mesaj bulunamadı');
    await uyelik(c, m.chat_id);
    if (m.gonderen_id === u.id) throw hata(400, 'Kendi tek gösterimlik mesajını açamazsın');
    // Ekran görüntüsü engeli (FLAG_SECURE) sadece Android uygulamasında var; tek dinlemelik ses her yerde açılır
    if (!String(m.dosya_mime || '').startsWith('audio/') && c.req.headers.get('x-naber-uygulama') !== 'android') {
      throw hata(403, 'Tek gösterimlik medya sadece Android uygulamasında açılır', { apk: true });
    }
    const t = simdi();
    const ilk = await c.db.run(
      'INSERT INTO tek_goruntuleme (message_id, user_id, acildi) VALUES ($1, $2, $3) ON CONFLICT (message_id, user_id) DO NOTHING',
      [m.id, u.id, t],
    );
    if (!ilk.changes) throw hata(410, 'Bu medyayı zaten açtın');
    const f = m.dosya_id ? await c.fdb.get('SELECT mime, veri FROM files WHERE id = $1', [m.dosya_id]) : null;
    await c.db.batch([
      { sql: 'UPDATE messages SET guncelleme = $1 WHERE id = $2', params: [t, m.id] },
      ...degisim(m.chat_id, t),
    ]);
    // Herkes açtıysa dosyayı hemen sil
    const kalan = await c.db.get(
      `SELECT COUNT(*) AS n FROM chat_members cm WHERE cm.chat_id = $1 AND cm.user_id <> $2
       AND NOT EXISTS (SELECT 1 FROM tek_goruntuleme tg WHERE tg.message_id = $3 AND tg.user_id = cm.user_id)`,
      [m.chat_id, m.gonderen_id || '', m.id],
    );
    if (Number(kalan.n) === 0 && m.dosya_id) {
      await c.fdb.run('DELETE FROM files WHERE id = $1', [m.dosya_id]);
    }
    if (!f) throw hata(410, 'Bu medyanın süresi dolmuş');
    const veri = c.env.ikili(f.veri);
    return new Response(veri, {
      status: 200,
      headers: {
        'content-type': f.mime,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
        'content-security-policy': "default-src 'none'; sandbox",
      },
    });
  }],

  // ---------- Birebir / kendime ----------
  ['POST', '/api/sohbetler/birebir', async (c) => {
    const u = girisGerekli(c);
    const b = await c.body();
    const hedef = String(b.user_id || '');
    if (!hedef || hedef === u.id) throw hata(400, 'Geçersiz kişi');
    const anahtar = [u.id, hedef].sort().join(':');
    const var_ = await c.db.get('SELECT id FROM chats WHERE birebir_anahtar = $1', [anahtar]);
    if (var_) {
      if (!(await c.db.get('SELECT 1 AS x FROM chat_members WHERE chat_id = $1 AND user_id = $2', [var_.id, u.id]))) throw hata(404, 'Sohbet bulunamadı');
      return { id: var_.id };
    }
    if (!(await arkadasMi(c.db, u.id, hedef))) throw hata(400, 'Önce arkadaş olmalısınız');
    if (await engelVar(c.db, u.id, hedef)) throw hata(403, 'Bu kişiyle sohbet başlatılamıyor');
    const id = yeniId();
    const t = simdi();
    await c.db.batch([
      { sql: "INSERT INTO chats (id, tip, birebir_anahtar, olusturan_id, olusturma, guncelleme) VALUES ($1, 'birebir', $2, $3, $4, $4)", params: [id, anahtar, u.id, t] },
      { sql: "INSERT INTO chat_members (chat_id, user_id, rol, katilma) VALUES ($1, $2, 'uye', 0), ($1, $3, 'uye', 0)", params: [id, u.id, hedef] },
      ...degisim(id, t),
    ]);
    return { id };
  }],

  ['POST', '/api/sohbetler/kendime', async (c) => {
    const u = girisGerekli(c);
    if (!planBilgi(u.plan).kendime) throw hata(403, 'Kendine mesaj Premium özelliği', { premium: true });
    const anahtar = `k:${u.id}`;
    const var_ = await c.db.get('SELECT id FROM chats WHERE birebir_anahtar = $1', [anahtar]);
    if (var_) return { id: var_.id };
    const id = yeniId();
    const t = simdi();
    await c.db.batch([
      { sql: "INSERT INTO chats (id, tip, ad, birebir_anahtar, olusturan_id, olusturma, guncelleme) VALUES ($1, 'kendime', 'Ben', $2, $3, $4, $4)", params: [id, anahtar, u.id, t] },
      { sql: "INSERT INTO chat_members (chat_id, user_id, rol, katilma) VALUES ($1, $2, 'baskan', 0)", params: [id, u.id] },
      ...degisim(id, t),
    ]);
    return { id };
  }],

  // ---------- Gruplar ----------
  ['POST', '/api/gruplar', async (c) => {
    const u = girisGerekli(c);
    if (!planBilgi(u.plan).grup) throw hata(403, 'Grup kurmak Premium özelliği', { premium: true });
    const b = await c.body();
    const ad = metin(b.ad, SINIRLAR.baslik, { alan: 'Grup adı' });
    const uyeler = Array.isArray(b.uyeler) ? b.uyeler.slice(0, 100) : [];
    const kodlar = Array.isArray(b.kodlar) ? b.kodlar.slice(0, 10) : [];
    let foto = null;
    if (b.foto_id) {
      const f = await c.fdb.get('SELECT id, sahip_id, tip FROM files WHERE id = $1', [String(b.foto_id)]);
      if (!f || f.sahip_id !== u.id || f.tip !== 'grup') throw hata(400, 'Grup fotoğrafı bulunamadı');
      foto = f.id;
    }
    await sinirla(c, `grup:${u.id}`, 10, 60 * DAKIKA, 'Çok fazla grup kurdun, biraz bekle');
    if (kodlar.length) await sinirla(c, `arkistek:${u.id}`, 20, 60 * DAKIKA, 'Çok fazla deneme yaptın, biraz bekle');
    const kodluIds = await kodlarCoz(c, kodlar); // grup kurulmadan önce kodları doğrula
    const id = yeniId();
    const t = simdi();
    await c.db.batch([
      { sql: "INSERT INTO chats (id, tip, ad, foto_id, olusturan_id, olusturma, guncelleme) VALUES ($1, 'grup', $2, $3, $4, $5, $5)", params: [id, ad, foto, u.id, t] },
      { sql: "INSERT INTO chat_members (chat_id, user_id, rol, katilma) VALUES ($1, $2, 'baskan', $3)", params: [id, u.id, t] },
      { sql: "INSERT INTO messages (chat_id, gonderen_id, tip, metin, olusturma, guncelleme) VALUES ($1, NULL, 'sistem', $2, $3, $3)", params: [id, `${u.ad} grubu kurdu`, t] },
    ]);
    const s = { id, tip: 'grup', rol: 'baskan' };
    const sonuc = await uyeEkleVeyaDavet(c, s, uyeler, t, kodluIds);
    return { id, ...sonuc };
  }],

  // ---------- Durum: 24 saatlik hikâye, sadece arkadaşlar görür ----------
  ['GET', '/api/durumlar', async (c) => {
    const u = girisGerekli(c);
    const now = simdi();
    const [benim, gorenler, ark, gordugum] = await c.db.batch([
      { sql: 'SELECT * FROM durumlar WHERE user_id = $1 AND bitis > $2 ORDER BY olusturma', params: [u.id, now] },
      {
        sql: `SELECT v.durum_id, COUNT(*) AS n FROM durum_goruntuleme v JOIN durumlar d ON d.id = v.durum_id
               WHERE d.user_id = $1 AND d.bitis > $2 GROUP BY v.durum_id`,
        params: [u.id, now],
      },
      {
        sql: `SELECT d.*, us.ad, us.soyad, us.kullanici_adi, us.plan, us.isim_rengi, us.foto_id AS kisi_foto
               FROM durumlar d JOIN friends f ON f.arkadas_id = d.user_id AND f.user_id = $1 JOIN users us ON us.id = d.user_id
              WHERE d.bitis > $2 AND us.askida = 0
                AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.engelleyen_id = $1 AND b.engellenen_id = d.user_id) OR (b.engelleyen_id = d.user_id AND b.engellenen_id = $1))
              ORDER BY d.olusturma`,
        params: [u.id, now],
      },
      {
        sql: `SELECT v.durum_id FROM durum_goruntuleme v JOIN durumlar d ON d.id = v.durum_id WHERE v.user_id = $1 AND d.bitis > $2`,
        params: [u.id, now],
      },
    ]);
    const goren = Object.fromEntries(gorenler.map((r) => [r.durum_id, Number(r.n)]));
    const gordum = new Set(gordugum.map((r) => r.durum_id));
    const durumOz = (d) => ({ id: d.id, tip: d.tip, metin: d.metin || '', renk: d.renk || null, dosya_id: d.dosya_id || null, olusturma: d.olusturma, bitis: d.bitis });
    const kisiler = new Map();
    for (const d of ark) {
      if (!kisiler.has(d.user_id)) kisiler.set(d.user_id, { kisi: kisi({ ...d, id: d.user_id, foto_id: d.kisi_foto }), durumlar: [] });
      kisiler.get(d.user_id).durumlar.push({ ...durumOz(d), goruldu: gordum.has(d.id) });
    }
    const liste = [...kisiler.values()].map((k) => ({ ...k, hepsi_goruldu: k.durumlar.every((d) => d.goruldu), son: k.durumlar[k.durumlar.length - 1].olusturma }));
    liste.sort((a, b) => (a.hepsi_goruldu - b.hepsi_goruldu) || (b.son - a.son));
    return { benim: benim.map((d) => ({ ...durumOz(d), goren_sayisi: goren[d.id] || 0 })), arkadaslar: liste };
  }],

  ['POST', '/api/durumlar', async (c) => {
    const u = girisGerekli(c);
    const b = await c.body();
    const now = simdi();
    await sinirla(c, `durum:${u.id}`, 30, 60 * DAKIKA, 'Çok fazla durum paylaştın, biraz bekle');
    const n = await c.db.get('SELECT COUNT(*) AS n FROM durumlar WHERE user_id = $1 AND bitis > $2', [u.id, now]);
    if (Number(n.n) >= 30) throw hata(400, 'Aynı anda en fazla 30 durum');
    const tip = b.tip === 'gorsel' ? 'gorsel' : 'metin';
    const renk = /^#[0-9A-Fa-f]{6}$/.test(String(b.renk || '')) ? b.renk : '#7C5CFF';
    let dosyaId = null;
    let yazi;
    if (tip === 'gorsel') {
      const f = await c.fdb.get('SELECT id, sahip_id, tip FROM files WHERE id = $1', [String(b.dosya_id || '')]);
      if (!f || f.sahip_id !== u.id || f.tip !== 'durum') throw hata(400, 'Fotoğraf bulunamadı');
      dosyaId = f.id;
      yazi = metin(b.metin, 200, { bos: true, alan: 'Açıklama' }) || null;
    } else {
      yazi = metin(b.metin, 300, { alan: 'Durum' });
    }
    const id = yeniId();
    const bitis = now + GUN;
    const arkadaslar = (await c.db.all('SELECT arkadas_id FROM friends WHERE user_id = $1', [u.id])).map((r) => r.arkadas_id);
    await c.db.batch([
      { sql: 'INSERT INTO durumlar (id, user_id, tip, metin, renk, dosya_id, olusturma, bitis) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)', params: [id, u.id, tip, yazi, renk, dosyaId, now, bitis] },
      ...parcala(arkadaslar, 80).flatMap((p) => kisiDegisim(p, now)),
    ]);
    if (dosyaId) await c.fdb.run('UPDATE files SET silinme_tarihi = $1 WHERE id = $2', [bitis + GUN, dosyaId]);
    return { id, bitis };
  }],

  ['POST', '/api/durumlar/:id/gor', async (c) => {
    const u = girisGerekli(c);
    const d = await c.db.get('SELECT id, user_id FROM durumlar WHERE id = $1 AND bitis > $2', [String(c.params.id), simdi()]);
    if (!d || d.user_id === u.id) return { ok: true };
    if (!(await arkadasMi(c.db, u.id, d.user_id)) || (await engelVar(c.db, u.id, d.user_id))) throw hata(404, 'Durum bulunamadı');
    await c.db.run(
      'INSERT INTO durum_goruntuleme (durum_id, user_id, zaman) VALUES ($1, $2, $3) ON CONFLICT (durum_id, user_id) DO NOTHING',
      [d.id, u.id, simdi()],
    );
    return { ok: true };
  }],

  ['GET', '/api/durumlar/:id/gorenler', async (c) => {
    const u = girisGerekli(c);
    const d = await c.db.get('SELECT id, user_id FROM durumlar WHERE id = $1', [String(c.params.id)]);
    if (!d || d.user_id !== u.id) throw hata(404, 'Durum bulunamadı');
    const rows = await c.db.all(
      `SELECT v.zaman, us.id, us.ad, us.soyad, us.kullanici_adi, us.plan, us.isim_rengi, us.foto_id
         FROM durum_goruntuleme v JOIN users us ON us.id = v.user_id WHERE v.durum_id = $1 ORDER BY v.zaman DESC`,
      [d.id],
    );
    return { gorenler: rows.map((r) => ({ ...kisi(r), zaman: r.zaman })) };
  }],

  ['DELETE', '/api/durumlar/:id', async (c) => {
    const u = girisGerekli(c);
    const d = await c.db.get('SELECT id, user_id, dosya_id FROM durumlar WHERE id = $1', [String(c.params.id)]);
    if (!d || (d.user_id !== u.id && !u.admin)) throw hata(404, 'Durum bulunamadı');
    await c.db.run('DELETE FROM durumlar WHERE id = $1', [d.id]);
    if (d.dosya_id) await c.fdb.run('DELETE FROM files WHERE id = $1', [d.dosya_id]);
    return { ok: true };
  }],

  // ---------- Kişiye özel: listede sabitle / arşivle ----------
  ['PUT', '/api/sohbetler/:id/kisisel', async (c) => {
    const s = await uyelik(c, c.params.id);
    const u = c.user;
    const b = await c.body();
    const t = simdi();
    if (b.sabit !== undefined) {
      if (b.sabit) {
        const n = await c.db.get('SELECT COUNT(*) AS n FROM chat_members WHERE user_id = $1 AND sabit > 0 AND chat_id <> $2', [u.id, s.id]);
        if (Number(n.n) >= 3) throw hata(400, 'En fazla 3 sohbet sabitlenebilir');
      }
      await c.db.run('UPDATE chat_members SET sabit = $1 WHERE chat_id = $2 AND user_id = $3', [b.sabit ? t : 0, s.id, u.id]);
    }
    if (b.arsiv !== undefined) {
      await c.db.run('UPDATE chat_members SET arsiv = $1, sabit = CASE WHEN $1 = 1 THEN 0 ELSE sabit END WHERE chat_id = $2 AND user_id = $3', [b.arsiv ? 1 : 0, s.id, u.id]);
    }
    await c.db.batch(kisiDegisim([u.id], t));
    return { ok: true };
  }],

  // ---------- Medya, dosyalar ve linkler (sohbet bilgisinde galeri) ----------
  ['GET', '/api/sohbetler/:id/medya', async (c) => {
    const s = await uyelik(c, c.params.id);
    const q = c.url.searchParams;
    const tur = q.get('tur') || 'medya';
    const kosul = {
      medya: "m.tip IN ('gorsel', 'gif', 'cikartma')",
      dosya: "m.tip IN ('dosya', 'ses')",
      link: "m.tip = 'metin' AND (m.metin LIKE '%http://%' OR m.metin LIKE '%https://%')",
    }[tur];
    if (!kosul) throw hata(400, 'Geçersiz tür');
    const once = Number(q.get('once')) || 0;
    const rows = await c.db.all(
      `SELECT m.* FROM messages m WHERE ${GORUNUR} AND m.silindi_tarihi IS NULL AND ${kosul} ${once ? 'AND m.id < $5' : ''}
        ORDER BY m.id DESC LIMIT 60`,
      [s.id, s.tip === GENEL ? 0 : Number(s.katilma) || 0, c.user.id, simdi(), ...(once ? [once] : [])],
    );
    return { ...(await mesajlariHazirla(c, rows)), devam: rows.length === 60 };
  }],

  // ---------- Grup davet linki ----------
  ['POST', '/api/sohbetler/:id/davet-linki', async (c) => {
    const s = await uyelik(c, c.params.id);
    if (s.tip !== 'grup' || !yonetici(s)) throw hata(403, 'Davet linkini başkan ve yardımcılar yönetir');
    const b = await c.body();
    const kod = b.kapat ? null : rastgele(12);
    await c.db.run('UPDATE chats SET davet_kodu = $1 WHERE id = $2', [kod, s.id]);
    return { davet_kodu: kod };
  }],

  ['GET', '/api/davet/:kod', async (c) => {
    const u = girisGerekli(c);
    const g = await c.db.get(
      `SELECT c.id, c.ad, c.foto_id, c.aciklama, (SELECT COUNT(*) FROM chat_members m WHERE m.chat_id = c.id) AS uye_sayisi,
         (SELECT COUNT(*) FROM chat_members m WHERE m.chat_id = c.id AND m.user_id = $2) AS uyeyim
       FROM chats c WHERE c.davet_kodu = $1 AND c.tip = 'grup'`,
      [String(c.params.kod), u.id],
    );
    if (!g) throw hata(404, 'Bu davet linki geçersiz ya da kapatılmış');
    return { id: g.id, ad: g.ad, foto_id: g.foto_id || null, aciklama: g.aciklama || '', uye_sayisi: Number(g.uye_sayisi), uyeyim: Number(g.uyeyim) > 0 };
  }],

  ['POST', '/api/davet/:kod', async (c) => {
    const u = girisGerekli(c);
    await sinirla(c, `davetlink:${u.id}`, 10, 60 * DAKIKA, 'Çok fazla deneme yaptın, biraz bekle');
    const g = await c.db.get("SELECT id, ad FROM chats WHERE davet_kodu = $1 AND tip = 'grup'", [String(c.params.kod)]);
    if (!g) throw hata(404, 'Bu davet linki geçersiz ya da kapatılmış');
    const t = simdi();
    const r = await c.db.get(
      "INSERT INTO chat_members (chat_id, user_id, rol, katilma) VALUES ($1, $2, 'uye', $3) ON CONFLICT (chat_id, user_id) DO NOTHING RETURNING user_id",
      [g.id, u.id, t],
    );
    if (r) {
      await c.db.batch([
        { sql: "INSERT INTO messages (chat_id, gonderen_id, tip, metin, olusturma, guncelleme) VALUES ($1, NULL, 'sistem', $2, $3, $3)", params: [g.id, `${u.ad} davet linkiyle katıldı`, t] },
        { sql: "UPDATE group_invites SET durum = 'kabul' WHERE chat_id = $1 AND davetli_id = $2 AND durum = 'bekliyor'", params: [g.id, u.id] },
        ...kisiDegisim([u.id], t),
        ...degisim(g.id, t),
      ]);
    }
    return { id: g.id };
  }],

  // ---------- Profil: fotoğraf + hakkımda ----------
  ['PUT', '/api/ben/profil', async (c) => {
    const u = girisGerekli(c);
    const b = await c.body();
    const sorgular = [];
    if (b.hakkinda !== undefined) {
      sorgular.push({ sql: 'UPDATE users SET hakkinda = $1 WHERE id = $2', params: [metin(b.hakkinda, 140, { bos: true, alan: 'Hakkımda' }) || null, u.id] });
    }
    if (b.foto_id !== undefined) {
      let foto = null;
      if (b.foto_id) {
        const f = await c.fdb.get('SELECT id, sahip_id, tip FROM files WHERE id = $1', [String(b.foto_id)]);
        if (!f || f.sahip_id !== u.id || f.tip !== 'avatar') throw hata(400, 'Fotoğraf bulunamadı');
        foto = f.id;
        await c.fdb.run('UPDATE files SET silinme_tarihi = NULL WHERE id = $1', [foto]); // profil fotoğrafı kalıcı
      }
      if (u.foto_id && u.foto_id !== foto) await c.fdb.run('DELETE FROM files WHERE id = $1', [u.foto_id]);
      sorgular.push({ sql: 'UPDATE users SET foto_id = $1 WHERE id = $2', params: [foto, u.id] });
    }
    if (!sorgular.length) throw hata(400, 'Değişiklik yok');
    await c.db.batch(sorgular);
    return { ok: true };
  }],

  // ---------- Kişi profili (arkadaşım ya da ortak sohbetimiz varsa) ----------
  ['GET', '/api/kisiler/:id', async (c) => {
    const ben = girisGerekli(c);
    const id = String(c.params.id);
    const k = await c.db.get('SELECT * FROM users WHERE id = $1 AND askida = 0', [id]);
    if (!k) throw hata(404, 'Kişi bulunamadı');
    const arkadas = !!(await arkadasMi(c.db, ben.id, id));
    const ortak = await c.db.all(
      `SELECT c.id, c.ad, c.foto_id FROM chat_members a JOIN chat_members b ON b.chat_id = a.chat_id JOIN chats c ON c.id = a.chat_id
        WHERE a.user_id = $1 AND b.user_id = $2 AND c.tip = 'grup' ORDER BY c.ad LIMIT 50`,
      [ben.id, id],
    );
    if (id !== ben.id && !arkadas && !ortak.length && !ben.admin) throw hata(404, 'Kişi bulunamadı');
    const engel = await engelVar(c.db, ben.id, id);
    return {
      ...kisi(k),
      foto_id: engel ? null : k.foto_id || null,
      hakkinda: engel ? '' : k.hakkinda || '',
      durum: kisiDurumu(k, ben, engel),
      arkadas,
      engelli: engel,
      ortak_gruplar: ortak.map((g) => ({ id: g.id, ad: g.ad, foto_id: g.foto_id || null })),
    };
  }],

  ['PUT', '/api/sohbetler/:id', async (c) => {
    const s = await uyelik(c, c.params.id);
    const u = c.user;
    const b = await c.body();
    const t = simdi();
    const islemler = [];
    const sistem = (yazi) => islemler.push({
      sql: "INSERT INTO messages (chat_id, gonderen_id, tip, metin, olusturma, guncelleme) VALUES ($1, NULL, 'sistem', $2, $3, $3)",
      params: [s.id, yazi.slice(0, 300), t],
    });
    if (b.ad !== undefined || b.foto_id !== undefined) {
      if (s.tip !== 'grup' || !yonetici(s)) throw hata(403, 'Grup bilgisini sadece başkan ve yardımcılar değiştirir');
      if (b.ad !== undefined) {
        const ad = metin(b.ad, SINIRLAR.baslik, { alan: 'Grup adı' });
        islemler.push({ sql: 'UPDATE chats SET ad = $1 WHERE id = $2', params: [ad, s.id] });
        sistem(`${u.ad} grup adını "${ad}" yaptı`);
      }
      if (b.foto_id !== undefined) {
        let foto = null;
        if (b.foto_id) {
          if (!planBilgi(u.plan).grup) throw hata(403, 'Grup fotoğrafı Premium özelliği', { premium: true });
          const f = await c.fdb.get('SELECT id, sahip_id, tip FROM files WHERE id = $1', [String(b.foto_id)]);
          if (!f || f.sahip_id !== u.id || f.tip !== 'grup') throw hata(400, 'Fotoğraf bulunamadı');
          foto = f.id;
        }
        islemler.push({ sql: 'UPDATE chats SET foto_id = $1 WHERE id = $2', params: [foto, s.id] });
        if (s.foto_id && s.foto_id !== foto) await c.fdb.run('DELETE FROM files WHERE id = $1', [s.foto_id]);
        sistem(`${u.ad} grup fotoğrafını değiştirdi`);
      }
    }
    if (b.aciklama !== undefined) {
      if (s.tip !== 'grup' || !yonetici(s)) throw hata(403, 'Grup açıklamasını sadece başkan ve yardımcılar değiştirir');
      const aciklama = metin(b.aciklama, 300, { bos: true, alan: 'Açıklama' });
      islemler.push({ sql: 'UPDATE chats SET aciklama = $1 WHERE id = $2', params: [aciklama || null, s.id] });
      sistem(`${u.ad} grup açıklamasını değiştirdi`);
    }
    if (b.sureli_sn !== undefined) {
      const sn = Number(b.sureli_sn);
      if (!SURELI.includes(sn)) throw hata(400, 'Geçersiz süre');
      if (!ayarYetkisi(c, s)) throw hata(403, 'Bunu sadece başkan ve yardımcılar değiştirir');
      islemler.push({ sql: 'UPDATE chats SET sureli_sn = $1 WHERE id = $2', params: [sn, s.id] });
      sistem(sn ? `${u.ad} kaybolan mesajları açtı: ${sn === 86400 ? '24 saat' : '7 gün'}` : `${u.ad} kaybolan mesajları kapattı`);
    }
    if (!islemler.length) throw hata(400, 'Değişiklik yok');
    islemler.push(...degisim(s.id, t));
    await c.db.batch(islemler);
    return { ok: true };
  }],

  ['DELETE', '/api/sohbetler/:id', async (c) => {
    const s = await uyelik(c, c.params.id);
    if (s.tip !== 'grup' || s.rol !== 'baskan') throw hata(403, 'Grubu sadece başkan silebilir');
    const uyeler = (await c.db.all('SELECT user_id FROM chat_members WHERE chat_id = $1', [s.id])).map((r) => r.user_id);
    await sohbetiSil(c, s.id);
    await c.db.batch(kisiDegisim(uyeler, simdi()));
    return { ok: true };
  }],

  ['PUT', '/api/sohbetler/:id/sessiz', async (c) => {
    const s = await uyelik(c, c.params.id);
    const b = await c.body();
    const sure = { '8s': 8 * SAAT, '1h': 7 * GUN, hep: null, kapat: 0 }[b.sure];
    if (sure === undefined) throw hata(400, 'Geçersiz süre');
    const bitis = sure === null ? SONSUZ : sure ? simdi() + sure : 0;
    await c.db.batch([
      { sql: 'UPDATE chat_members SET sessiz_bitis = $1 WHERE chat_id = $2 AND user_id = $3', params: [bitis, s.id, c.user.id] },
      ...kisiDegisim([c.user.id], simdi()),
    ]);
    return { sessiz_bitis: bitis };
  }],

  ['PUT', '/api/sohbetler/:id/sabit', async (c) => {
    const s = await uyelik(c, c.params.id);
    const u = c.user;
    if (!planBilgi(u.plan).sabitleme) throw hata(403, 'Mesaj sabitleme Kral özelliği', { premium: true });
    if (!ayarYetkisi(c, s)) throw hata(403, 'Bu sohbette mesaj sabitleyemezsin');
    const b = await c.body();
    let mid = null;
    if (b.mesaj_id) {
      const m = await c.db.get('SELECT id FROM messages WHERE id = $1 AND chat_id = $2 AND silindi_tarihi IS NULL', [Number(b.mesaj_id) || 0, s.id]);
      if (!m) throw hata(404, 'Mesaj bulunamadı');
      mid = m.id;
    }
    const t = simdi();
    await c.db.batch([
      { sql: 'UPDATE chats SET sabit_mesaj_id = $1 WHERE id = $2', params: [mid, s.id] },
      { sql: "INSERT INTO messages (chat_id, gonderen_id, tip, metin, olusturma, guncelleme) VALUES ($1, NULL, 'sistem', $2, $3, $3)", params: [s.id, mid ? `${u.ad} bir mesajı sabitledi` : `${u.ad} sabitlenen mesajı kaldırdı`, t] },
      ...degisim(s.id, t),
    ]);
    return { ok: true };
  }],

  ['POST', '/api/sohbetler/:id/uyeler', async (c) => {
    const s = await uyelik(c, c.params.id);
    if (s.tip !== 'grup' || !yonetici(s)) throw hata(403, 'Üye eklemeyi başkan ve yardımcılar yapar');
    const b = await c.body();
    const ids = Array.isArray(b.user_ids) ? b.user_ids.slice(0, 50) : [];
    const kodlar = Array.isArray(b.kodlar) ? b.kodlar.slice(0, 10) : [];
    if (!ids.length && !kodlar.length) throw hata(400, 'Kimseyi seçmedin');
    if (kodlar.length) await sinirla(c, `arkistek:${c.user.id}`, 20, 60 * DAKIKA, 'Çok fazla deneme yaptın, biraz bekle');
    return uyeEkleVeyaDavet(c, s, ids, simdi(), await kodlarCoz(c, kodlar));
  }],

  ['DELETE', '/api/sohbetler/:id/uyeler/:userId', async (c) => {
    const s = await uyelik(c, c.params.id);
    const u = c.user;
    const hedef = c.params.userId;
    if (s.tip !== 'grup') throw hata(400, 'Bu sohbetten ayrılınamaz');
    const h = await c.db.get(
      'SELECT m.rol, u.ad FROM chat_members m JOIN users u ON u.id = m.user_id WHERE m.chat_id = $1 AND m.user_id = $2',
      [s.id, hedef],
    );
    if (!h) throw hata(404, 'Üye bulunamadı');
    const kendisi = hedef === u.id;
    if (!kendisi) {
      if (s.rol === 'yardimci' && h.rol !== 'uye') throw hata(403, 'Yardımcı sadece üyeleri çıkarabilir');
      if (!yonetici(s)) throw hata(403, 'Üyeleri sadece başkan ve yardımcılar çıkarır');
    }
    const t = simdi();
    await c.db.batch([
      { sql: 'DELETE FROM chat_members WHERE chat_id = $1 AND user_id = $2', params: [s.id, hedef] },
      { sql: "INSERT INTO messages (chat_id, gonderen_id, tip, metin, olusturma, guncelleme) VALUES ($1, NULL, 'sistem', $2, $3, $3)", params: [s.id, kendisi ? `${u.ad} gruptan ayrıldı` : `${u.ad}, ${h.ad} kişisini gruptan çıkardı`, t] },
      ...kisiDegisim([hedef], t),
      ...degisim(s.id, t),
    ]);
    if (h.rol === 'baskan') await baskanlikDevret(c, s.id);
    return { ok: true };
  }],

  ['PUT', '/api/sohbetler/:id/uyeler/:userId', async (c) => {
    const s = await uyelik(c, c.params.id);
    const u = c.user;
    if (s.tip !== 'grup' || s.rol !== 'baskan') throw hata(403, 'Rolleri sadece başkan değiştirir');
    const hedef = c.params.userId;
    if (hedef === u.id) throw hata(400, 'Kendi rolünü değiştiremezsin');
    const h = await c.db.get('SELECT m.rol, u.ad FROM chat_members m JOIN users u ON u.id = m.user_id WHERE m.chat_id = $1 AND m.user_id = $2', [s.id, hedef]);
    if (!h) throw hata(404, 'Üye bulunamadı');
    const b = await c.body();
    const rol = b.rol;
    if (!['baskan', 'yardimci', 'uye'].includes(rol)) throw hata(400, 'Geçersiz rol');
    if (rol === 'yardimci' && !planBilgi(u.plan).yardimci) throw hata(403, 'Yardımcı atama Kral özelliği', { premium: true });
    const t = simdi();
    const islemler = [{ sql: 'UPDATE chat_members SET rol = $1 WHERE chat_id = $2 AND user_id = $3', params: [rol, s.id, hedef] }];
    let yazi;
    if (rol === 'baskan') {
      islemler.push({ sql: "UPDATE chat_members SET rol = 'uye' WHERE chat_id = $1 AND user_id = $2", params: [s.id, u.id] });
      yazi = `${u.ad} başkanlığı ${h.ad} kişisine devretti`;
    } else if (rol === 'yardimci') {
      yazi = `${u.ad}, ${h.ad} kişisini yardımcı yaptı`;
    } else {
      yazi = `${h.ad} artık üye`;
    }
    islemler.push(
      { sql: "INSERT INTO messages (chat_id, gonderen_id, tip, metin, olusturma, guncelleme) VALUES ($1, NULL, 'sistem', $2, $3, $3)", params: [s.id, yazi, t] },
      ...degisim(s.id, t),
    );
    await c.db.batch(islemler);
    return { ok: true };
  }],

  ['POST', '/api/davetler/:id', async (c) => {
    const u = girisGerekli(c);
    const d = await c.db.get("SELECT * FROM group_invites WHERE id = $1 AND davetli_id = $2 AND durum = 'bekliyor'", [Number(c.params.id) || 0, u.id]);
    if (!d) throw hata(404, 'Davet bulunamadı');
    const b = await c.body();
    const t = simdi();
    if (b.islem === 'kabul') {
      const s = await c.db.get('SELECT id FROM chats WHERE id = $1', [d.chat_id]);
      if (!s) {
        await c.db.run('DELETE FROM group_invites WHERE id = $1', [d.id]);
        throw hata(404, 'Grup artık yok');
      }
      await c.db.batch([
        { sql: "UPDATE group_invites SET durum = 'kabul' WHERE id = $1", params: [d.id] },
        { sql: "INSERT INTO chat_members (chat_id, user_id, rol, katilma) VALUES ($1, $2, 'uye', $3) ON CONFLICT (chat_id, user_id) DO NOTHING", params: [d.chat_id, u.id, t] },
        { sql: "INSERT INTO messages (chat_id, gonderen_id, tip, metin, olusturma, guncelleme) VALUES ($1, NULL, 'sistem', $2, $3, $3)", params: [d.chat_id, `${u.ad} gruba katıldı`, t] },
        ...kisiDegisim([u.id], t),
        ...degisim(d.chat_id, t),
      ]);
      return { id: d.chat_id };
    }
    if (b.islem === 'red') {
      await c.db.batch([
        { sql: 'DELETE FROM group_invites WHERE id = $1', params: [d.id] },
        ...kisiDegisim([u.id], t),
      ]);
      return { ok: true };
    }
    throw hata(400, 'Geçersiz işlem');
  }],

  // ---------- Arkadaşlar ----------
  ['GET', '/api/arkadaslar', async (c) => {
    const u = girisGerekli(c);
    const [ark, gelen, giden, davet, engel] = await c.db.batch([
      {
        sql: `SELECT u.id, u.ad, u.soyad, u.kullanici_adi, u.plan, u.isim_rengi, u.foto_id, u.son_gorulme, u.son_gorulme_gizli
              FROM friends f JOIN users u ON u.id = f.arkadas_id WHERE f.user_id = $1 ORDER BY u.ad`,
        params: [u.id],
      },
      {
        sql: `SELECT r.id, r.olusturma, u.id AS uid, u.ad, u.soyad, u.kullanici_adi, u.plan, u.isim_rengi, u.foto_id
              FROM friend_requests r JOIN users u ON u.id = r.gonderen_id WHERE r.alici_id = $1 AND r.durum = 'bekliyor' ORDER BY r.olusturma DESC`,
        params: [u.id],
      },
      {
        sql: `SELECT r.id, r.olusturma, u.id AS uid, u.ad, u.soyad, u.kullanici_adi, u.plan, u.isim_rengi, u.foto_id
              FROM friend_requests r JOIN users u ON u.id = r.alici_id WHERE r.gonderen_id = $1 AND r.durum = 'bekliyor' ORDER BY r.olusturma DESC`,
        params: [u.id],
      },
      {
        sql: `SELECT g.id, g.olusturma, ch.id AS chat_id, ch.ad AS grup_ad, ch.foto_id AS grup_foto, u.id AS uid, u.ad, u.soyad, u.kullanici_adi, u.plan, u.isim_rengi, u.foto_id
              FROM group_invites g JOIN chats ch ON ch.id = g.chat_id JOIN users u ON u.id = g.davet_eden_id
              WHERE g.davetli_id = $1 AND g.durum = 'bekliyor' ORDER BY g.olusturma DESC`,
        params: [u.id],
      },
      {
        sql: `SELECT u.id, u.ad, u.soyad, u.kullanici_adi, u.plan, u.isim_rengi, u.foto_id FROM blocks b JOIN users u ON u.id = b.engellenen_id
              WHERE b.engelleyen_id = $1 ORDER BY b.olusturma DESC`,
        params: [u.id],
      },
    ]);
    const kisiAl = (r) => kisi({ ...r, id: r.uid });
    return {
      kod: u.arkadas_kodu,
      arkadaslar: ark.map((r) => ({ ...kisi(r), durum: kisiDurumu(r, u) })),
      gelen: gelen.map((r) => ({ id: r.id, olusturma: r.olusturma, kisi: kisiAl(r) })),
      giden: giden.map((r) => ({ id: r.id, olusturma: r.olusturma, kisi: kisiAl(r) })),
      davetler: davet.map((r) => ({ id: r.id, olusturma: r.olusturma, sohbet: { id: r.chat_id, ad: r.grup_ad, foto_id: r.grup_foto }, davet_eden: kisiAl(r) })),
      engellenenler: engel.map(kisi),
    };
  }],

  ['POST', '/api/ben/kod-yenile', async (c) => {
    const u = girisGerekli(c);
    await sinirla(c, `kodyenile:${u.id}`, 5, 60 * DAKIKA, 'Kodunu çok sık yeniledin, biraz bekle');
    const kod = await benzersizKod(c.db);
    await c.db.run('UPDATE users SET arkadas_kodu = $1 WHERE id = $2', [kod, u.id]);
    return { arkadas_kodu: kod };
  }],

  ['POST', '/api/arkadaslar/istek', async (c) => {
    const u = girisGerekli(c);
    await sinirla(c, `arkistek:${u.id}`, 20, 60 * DAKIKA, 'Çok fazla deneme yaptın, biraz bekle');
    const b = await c.body();
    let h;
    if (b.user_id) {
      // Aynı gruptakiler birbirine kod girmeden istek atabilir
      h = await c.db.get(
        `SELECT u.id, u.ad FROM users u WHERE u.id = $1 AND u.askida = 0 AND EXISTS (
           SELECT 1 FROM chat_members a JOIN chat_members b ON b.chat_id = a.chat_id JOIN chats ch ON ch.id = a.chat_id
           WHERE a.user_id = $2 AND b.user_id = u.id AND ch.tip = 'grup')`,
        [String(b.user_id), u.id],
      );
      if (!h || (await engelVar(c.db, u.id, h.id))) throw hata(404, 'Bu kişiye istek gönderilemiyor');
    } else {
      const kod = kodNormal(b.kod);
      h = await c.db.get('SELECT id, ad FROM users WHERE arkadas_kodu = $1 AND askida = 0', [kod]);
      if (!h || (await engelVar(c.db, u.id, h.id))) throw hata(404, 'Bu kodla kimse bulunamadı');
    }
    if (h.id === u.id) throw hata(400, 'Bu senin kendi kodun 🙂');
    if (await arkadasMi(c.db, u.id, h.id)) throw hata(400, `${h.ad} zaten arkadaşın`);
    const t = simdi();
    // Karşı taraf zaten istek göndermişse doğrudan arkadaş olun
    const ters = await c.db.get("SELECT id FROM friend_requests WHERE gonderen_id = $1 AND alici_id = $2 AND durum = 'bekliyor'", [h.id, u.id]);
    if (ters) {
      await c.db.batch([
        { sql: "UPDATE friend_requests SET durum = 'kabul' WHERE id = $1", params: [ters.id] },
        { sql: 'INSERT INTO friends (user_id, arkadas_id, olusturma) VALUES ($1, $2, $3), ($2, $1, $3) ON CONFLICT (user_id, arkadas_id) DO NOTHING', params: [u.id, h.id, t] },
        ...kisiDegisim([u.id, h.id], t),
      ]);
      return { arkadas: true, ad: h.ad };
    }
    const var_ = await c.db.get("SELECT id FROM friend_requests WHERE gonderen_id = $1 AND alici_id = $2 AND durum = 'bekliyor'", [u.id, h.id]);
    if (var_) return { gonderildi: true, ad: h.ad };
    await c.db.batch([
      { sql: "INSERT INTO friend_requests (gonderen_id, alici_id, durum, olusturma) VALUES ($1, $2, 'bekliyor', $3)", params: [u.id, h.id, t] },
      ...kisiDegisim([u.id, h.id], t),
    ]);
    return { gonderildi: true, ad: h.ad };
  }],

  ['POST', '/api/arkadaslar/istek/:id', async (c) => {
    const u = girisGerekli(c);
    const r = await c.db.get("SELECT * FROM friend_requests WHERE id = $1 AND durum = 'bekliyor'", [Number(c.params.id) || 0]);
    if (!r || (r.alici_id !== u.id && r.gonderen_id !== u.id)) throw hata(404, 'İstek bulunamadı');
    const b = await c.body();
    const t = simdi();
    if (b.islem === 'kabul' && r.alici_id === u.id) {
      if (await engelVar(c.db, r.gonderen_id, r.alici_id)) throw hata(400, 'Bu istek kabul edilemiyor');
      await c.db.batch([
        { sql: "UPDATE friend_requests SET durum = 'kabul' WHERE id = $1", params: [r.id] },
        { sql: 'INSERT INTO friends (user_id, arkadas_id, olusturma) VALUES ($1, $2, $3), ($2, $1, $3) ON CONFLICT (user_id, arkadas_id) DO NOTHING', params: [r.gonderen_id, r.alici_id, t] },
        ...kisiDegisim([r.gonderen_id, r.alici_id], t),
      ]);
      return { ok: true };
    }
    if ((b.islem === 'red' && r.alici_id === u.id) || (b.islem === 'iptal' && r.gonderen_id === u.id)) {
      await c.db.batch([
        { sql: 'DELETE FROM friend_requests WHERE id = $1', params: [r.id] },
        ...kisiDegisim([r.gonderen_id, r.alici_id], t),
      ]);
      return { ok: true };
    }
    throw hata(400, 'Geçersiz işlem');
  }],

  ['DELETE', '/api/arkadaslar/:userId', async (c) => {
    const u = girisGerekli(c);
    const h = c.params.userId;
    const t = simdi();
    await c.db.batch([
      { sql: 'DELETE FROM friends WHERE (user_id = $1 AND arkadas_id = $2) OR (user_id = $2 AND arkadas_id = $1)', params: [u.id, h] },
      ...kisiDegisim([u.id, h], t),
    ]);
    return { ok: true };
  }],

  ['POST', '/api/engel', async (c) => {
    const u = girisGerekli(c);
    const b = await c.body();
    const h = await c.db.get('SELECT id, admin FROM users WHERE id = $1', [String(b.user_id || '')]);
    if (!h || h.id === u.id) throw hata(404, 'Kişi bulunamadı');
    const t = simdi();
    await c.db.batch([
      { sql: 'INSERT INTO blocks (engelleyen_id, engellenen_id, olusturma) VALUES ($1, $2, $3) ON CONFLICT (engelleyen_id, engellenen_id) DO NOTHING', params: [u.id, h.id, t] },
      { sql: 'DELETE FROM friends WHERE (user_id = $1 AND arkadas_id = $2) OR (user_id = $2 AND arkadas_id = $1)', params: [u.id, h.id] },
      { sql: "DELETE FROM friend_requests WHERE durum = 'bekliyor' AND ((gonderen_id = $1 AND alici_id = $2) OR (gonderen_id = $2 AND alici_id = $1))", params: [u.id, h.id] },
      ...kisiDegisim([u.id, h.id], t),
    ]);
    // Birebir sohbet varsa iki tarafın listesinde de durum güncellensin
    const s = await c.db.get('SELECT id FROM chats WHERE birebir_anahtar = $1', [[u.id, h.id].sort().join(':')]);
    if (s) await c.db.batch(degisim(s.id, t));
    return { ok: true };
  }],

  ['DELETE', '/api/engel/:userId', async (c) => {
    const u = girisGerekli(c);
    const h = c.params.userId;
    const t = simdi();
    await c.db.batch([
      { sql: 'DELETE FROM blocks WHERE engelleyen_id = $1 AND engellenen_id = $2', params: [u.id, h] },
      ...kisiDegisim([u.id, h], t),
    ]);
    const s = await c.db.get('SELECT id FROM chats WHERE birebir_anahtar = $1', [[u.id, h].sort().join(':')]);
    if (s) await c.db.batch(degisim(s.id, t));
    return { ok: true };
  }],

  // ---------- Gizlilik ----------
  ['PUT', '/api/ben/gizlilik', async (c) => {
    const u = girisGerekli(c);
    const b = await c.body();
    const sg = b.son_gorulme_gizli !== undefined ? (b.son_gorulme_gizli ? 1 : 0) : u.son_gorulme_gizli;
    const ok = b.okundu_kapali !== undefined ? (b.okundu_kapali ? 1 : 0) : u.okundu_kapali;
    const ge = b.gruba_ekleme !== undefined ? String(b.gruba_ekleme) : u.gruba_ekleme;
    if (!['arkadaslar', 'kimse'].includes(ge)) throw hata(400, 'Geçersiz seçim');
    await c.db.run('UPDATE users SET son_gorulme_gizli = $1, okundu_kapali = $2, gruba_ekleme = $3 WHERE id = $4', [sg, ok, ge, u.id]);
    return { ok: true };
  }],

  // ---------- GIF ----------
  ['GET', '/api/gif', async (c) => {
    const u = girisGerekli(c);
    await sinirla(c, `gif:${u.id}`, 40, DAKIKA, 'Çok fazla GIF araması, biraz bekle');
    const q = (c.url.searchParams.get('q') || '').trim().slice(0, 50);
    const offset = String(tamsayi(c.url.searchParams.get('offset') || 0, { min: 0, max: 4999 }));
    return q ? giphy(c, 'search', { q, offset, lang: 'tr' }) : giphy(c, 'trending', { offset });
  }],

  ['GET', '/api/gif/kayitli', async (c) => {
    const u = girisGerekli(c);
    const rows = await c.db.all('SELECT gif_url, olusturma FROM saved_gifs WHERE user_id = $1 ORDER BY olusturma DESC LIMIT 200', [u.id]);
    return { gifler: rows.map((r) => ({ url: r.gif_url, olusturma: r.olusturma })) };
  }],

  ['POST', '/api/gif/kayitli', async (c) => {
    const u = girisGerekli(c);
    const b = await c.body();
    const url = String(b.url || '');
    if (url.length > 500 || !GIF_URL.test(url)) throw hata(400, 'Geçersiz GIF');
    const n = await c.db.get('SELECT COUNT(*) AS n FROM saved_gifs WHERE user_id = $1', [u.id]);
    if (Number(n.n) >= 200) throw hata(400, 'En fazla 200 GIF kaydedebilirsin');
    await c.db.run('INSERT INTO saved_gifs (user_id, gif_url, olusturma) VALUES ($1, $2, $3) ON CONFLICT (user_id, gif_url) DO NOTHING', [u.id, url, simdi()]);
    return { ok: true };
  }],

  ['DELETE', '/api/gif/kayitli', async (c) => {
    const u = girisGerekli(c);
    await c.db.run('DELETE FROM saved_gifs WHERE user_id = $1 AND gif_url = $2', [u.id, c.url.searchParams.get('url') || '']);
    return { ok: true };
  }],

  // ---------- Notlarım (Premium / Kral) ----------
  ['GET', '/api/notlar', async (c) => {
    const u = girisGerekli(c);
    if (!planBilgi(u.plan).kendime) throw hata(403, 'Notlarım Premium özelliği', { premium: true });
    const rows = await c.db.all('SELECT id, baslik, metin, sabit, olusturma, guncelleme FROM notes WHERE user_id = $1 ORDER BY sabit DESC, guncelleme DESC', [u.id]);
    return { notlar: rows.map((r) => ({ ...r, sabit: !!r.sabit })) };
  }],

  ['POST', '/api/notlar', async (c) => {
    const u = girisGerekli(c);
    if (!planBilgi(u.plan).kendime) throw hata(403, 'Notlarım Premium özelliği', { premium: true });
    const b = await c.body();
    const baslik = metin(b.baslik, SINIRLAR.baslik, { alan: 'Başlık' });
    const yazi = metin(b.metin, 5000, { bos: true, alan: 'Not' });
    const n = await c.db.get('SELECT COUNT(*) AS n FROM notes WHERE user_id = $1', [u.id]);
    if (Number(n.n) >= 500) throw hata(400, 'En fazla 500 not tutabilirsin');
    const id = yeniId();
    const t = simdi();
    await c.db.run('INSERT INTO notes (id, user_id, baslik, metin, sabit, olusturma, guncelleme) VALUES ($1, $2, $3, $4, $5, $6, $6)', [id, u.id, baslik, yazi, b.sabit ? 1 : 0, t]);
    return { id, guncelleme: t };
  }],

  ['PUT', '/api/notlar/:id', async (c) => {
    const u = girisGerekli(c);
    if (!planBilgi(u.plan).kendime) throw hata(403, 'Notlarım Premium özelliği', { premium: true });
    const n = await c.db.get('SELECT * FROM notes WHERE id = $1 AND user_id = $2', [c.params.id, u.id]);
    if (!n) throw hata(404, 'Not bulunamadı');
    const b = await c.body();
    const baslik = b.baslik !== undefined ? metin(b.baslik, SINIRLAR.baslik, { alan: 'Başlık' }) : n.baslik;
    const yazi = b.metin !== undefined ? metin(b.metin, 5000, { bos: true, alan: 'Not' }) : n.metin;
    const sabit = b.sabit !== undefined ? (b.sabit ? 1 : 0) : n.sabit;
    const t = simdi();
    await c.db.run('UPDATE notes SET baslik = $1, metin = $2, sabit = $3, guncelleme = $4 WHERE id = $5', [baslik, yazi, sabit, t, n.id]);
    return { ok: true, guncelleme: t };
  }],

  ['DELETE', '/api/notlar/:id', async (c) => {
    const u = girisGerekli(c);
    await c.db.run('DELETE FROM notes WHERE id = $1 AND user_id = $2', [c.params.id, u.id]);
    return { ok: true };
  }],

  // ---------- Admin: tüm sohbetler, mesajlar, notlar ----------
  ['GET', '/api/admin/sohbetler', async (c) => {
    adminGerekli(c);
    const rows = await c.db.all(
      `SELECT c.id, c.tip, c.ad, c.olusturma, c.guncelleme, c.sureli_sn,
         (SELECT COUNT(*) FROM chat_members m WHERE m.chat_id = c.id) AS uye_sayisi,
         (SELECT COUNT(*) FROM messages x WHERE x.chat_id = c.id) AS mesaj_sayisi
       FROM chats c ORDER BY c.guncelleme DESC LIMIT 500`,
    );
    const uyeler = await c.db.all(
      `SELECT m.chat_id, u.id, u.ad, u.soyad, u.kullanici_adi, u.plan, u.isim_rengi, u.foto_id
       FROM chat_members m JOIN users u ON u.id = m.user_id JOIN chats c ON c.id = m.chat_id WHERE c.tip IN ('birebir', 'kendime')`,
    );
    const ad = {};
    for (const x of uyeler) (ad[x.chat_id] ||= []).push(kisi(x));
    const notSayisi = await c.db.all('SELECT user_id, COUNT(*) AS n FROM notes GROUP BY user_id');
    return {
      sohbetler: rows.map((r) => ({
        ...r,
        uye_sayisi: Number(r.uye_sayisi),
        mesaj_sayisi: Number(r.mesaj_sayisi),
        uyeler: ad[r.id] || undefined,
      })),
      notlar: notSayisi.map((r) => ({ user_id: r.user_id, n: Number(r.n) })),
    };
  }],

  ['GET', '/api/admin/sohbetler/:id/mesajlar', async (c) => {
    adminGerekli(c);
    const s = await c.db.get('SELECT * FROM chats WHERE id = $1', [c.params.id]);
    if (!s) throw hata(404, 'Sohbet bulunamadı');
    const once = Number(c.url.searchParams.get('once')) || 0;
    const rows = once
      ? await c.db.all(`SELECT * FROM messages WHERE chat_id = $1 AND id < $2 ORDER BY id DESC LIMIT ${SAYFA}`, [s.id, once])
      : await c.db.all(`SELECT * FROM messages WHERE chat_id = $1 ORDER BY id DESC LIMIT ${SAYFA}`, [s.id]);
    rows.reverse();
    const h = await mesajlariHazirla(c, rows, { admin: true });
    const uyeler = (await c.db.all(
      `SELECT u.id, u.ad, u.soyad, u.kullanici_adi, u.plan, u.isim_rengi, u.foto_id, m.rol FROM chat_members m JOIN users u ON u.id = m.user_id WHERE m.chat_id = $1`,
      [s.id],
    )).map((x) => ({ ...kisi(x), rol: x.rol }));
    return { sohbet: { id: s.id, tip: s.tip, ad: s.ad }, uyeler, ...h, devam: rows.length === SAYFA };
  }],

  ['DELETE', '/api/admin/mesajlar/:id', async (c) => {
    adminGerekli(c);
    await mesajSil(c, Number(c.params.id) || 0, { sert: true });
    return { ok: true };
  }],

  ['GET', '/api/admin/notlar/:userId', async (c) => {
    adminGerekli(c);
    const rows = await c.db.all('SELECT id, baslik, metin, sabit, olusturma, guncelleme FROM notes WHERE user_id = $1 ORDER BY guncelleme DESC', [c.params.userId]);
    return { notlar: rows };
  }],

  // Admin her dosyayı (tek gösterimlik dahil) görebilir
  ['GET', '/api/admin/dosya/:id', async (c) => {
    adminGerekli(c);
    const f = await c.fdb.get('SELECT mime, veri FROM files WHERE id = $1', [c.params.id]);
    if (!f) throw hata(404, 'Dosya bulunamadı');
    return new Response(c.env.ikili(f.veri), {
      headers: { 'content-type': f.mime, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" },
    });
  }],
];

// ---------------------------------------------------------------- günlük temizlik

export async function sohbetTemizligi(env, now) {
  const db = env.db;
  const fdb = env.dosyaDb;
  const rapor = {};
  // 1) Süresi dolan mesajlar (kaybolan mesajlar + 30 günlük anketler); şikayetli olanlar 30 gün saklanır
  let n = 0;
  for (;;) {
    const rows = await db.all(
      `SELECT id, dosya_id FROM messages WHERE bitis IS NOT NULL AND bitis < $1
         AND (sikayetli = 0 OR bitis < $2) LIMIT 80`,
      [now, now - 30 * GUN],
    );
    if (!rows.length) break;
    const ids = rows.map((r) => r.id);
    await db.run(`DELETE FROM messages WHERE id IN (${ph(ids.length)})`, ids);
    const dosyalar = rows.map((r) => r.dosya_id).filter(Boolean);
    const serbest = await serbestDosyalar(db, dosyalar);
    for (const p of parcala(serbest, 80)) await fdb.run(`DELETE FROM files WHERE id IN (${ph(p.length)})`, p);
    n += ids.length;
  }
  rapor.kaybolan_mesaj = n;

  // 1b) 30 günü dolan anketler: soru, seçenekler ve oylar kalıcı silinir, sohbette "Anket sona erdi" kalır
  let a = 0;
  for (;;) {
    const rows = await db.all(
      `SELECT p.message_id AS id, m.chat_id FROM polls p JOIN messages m ON m.id = p.message_id
        WHERE p.bitis < $1 AND (m.sikayetli = 0 OR p.bitis < $2) LIMIT 80`,
      [now, now - 30 * GUN],
    );
    if (!rows.length) break;
    const ids = rows.map((r) => r.id);
    const sohbetler = [...new Set(rows.map((r) => r.chat_id))];
    await db.batch([
      { sql: `DELETE FROM poll_votes WHERE message_id IN (${ph(ids.length)})`, params: ids },
      { sql: `DELETE FROM polls WHERE message_id IN (${ph(ids.length)})`, params: ids },
      { sql: `UPDATE messages SET metin = NULL, temizlendi = 1, guncelleme = $1 WHERE id IN (${ph(ids.length, 2)})`, params: [now, ...ids] },
      { sql: `UPDATE chats SET guncelleme = $1 WHERE id IN (${ph(sohbetler.length, 2)})`, params: [now, ...sohbetler] },
      { sql: "UPDATE sayac SET deger = $1 WHERE ad = 'degisim' AND deger < $1", params: [now] },
    ]);
    a += ids.length;
  }
  rapor.biten_anket = a;

  // 1c) Süresi dolan durumlar (24 saat) ve fotoğrafları
  const durumlar = await db.all('SELECT id, dosya_id FROM durumlar WHERE bitis < $1 LIMIT 500', [now]);
  for (const p of parcala(durumlar, 80)) {
    await db.run(`DELETE FROM durumlar WHERE id IN (${ph(p.length)})`, p.map((d) => d.id));
    const dosyalar = p.map((d) => d.dosya_id).filter(Boolean);
    if (dosyalar.length) await fdb.run(`DELETE FROM files WHERE id IN (${ph(dosyalar.length)})`, dosyalar);
  }
  rapor.biten_durum = durumlar.length;

  // 2) Herkesten silinen mesajların içeriği: admin 1 gün görür, şikayetliyse 30 gün; sonra kalıcı olarak temizlenir
  let s = 0;
  for (;;) {
    const rows = await db.all(
      `SELECT id, dosya_id FROM messages WHERE silindi_tarihi IS NOT NULL AND temizlendi = 0
         AND ((sikayetli = 0 AND silindi_tarihi < $1) OR silindi_tarihi < $2) LIMIT 80`,
      [now - GUN, now - 30 * GUN],
    );
    if (!rows.length) break;
    const ids = rows.map((r) => r.id);
    await db.run(
      `UPDATE messages SET metin = NULL, url = NULL, ceviri = NULL, dosya_id = NULL, dosya_ad = NULL, temizlendi = 1, sikayetli = 0 WHERE id IN (${ph(ids.length)})`,
      ids,
    );
    await db.run(`DELETE FROM message_reactions WHERE message_id IN (${ph(ids.length)})`, ids);
    await db.run(`DELETE FROM polls WHERE message_id IN (${ph(ids.length)})`, ids);
    const dosyalar = rows.map((r) => r.dosya_id).filter(Boolean);
    const serbest = await serbestDosyalar(db, dosyalar);
    for (const p of parcala(serbest, 80)) await fdb.run(`DELETE FROM files WHERE id IN (${ph(p.length)})`, p);
    s += ids.length;
  }
  rapor.silinen_mesaj_temizlendi = s;

  // 3) Üyesi kalmayan sohbetler (genel hariç) ve eski "benden sil" kayıtları bırakılır (mesajla birlikte silinir)
  const bos = await db.all(
    "SELECT c.id FROM chats c WHERE c.tip <> 'genel' AND NOT EXISTS (SELECT 1 FROM chat_members m WHERE m.chat_id = c.id) LIMIT 200",
  );
  for (const b of bos) {
    const dosyalar = (await db.all('SELECT dosya_id FROM messages WHERE chat_id = $1 AND dosya_id IS NOT NULL', [b.id])).map((r) => r.dosya_id);
    await db.run('DELETE FROM chats WHERE id = $1', [b.id]);
    for (const p of parcala(await serbestDosyalar(db, dosyalar), 80)) await fdb.run(`DELETE FROM files WHERE id IN (${ph(p.length)})`, p);
  }
  rapor.bos_sohbet = bos.length;

  // 4) Eski arkadaşlık/davet kayıtları
  await db.run("DELETE FROM friend_requests WHERE durum <> 'bekliyor' AND olusturma < $1", [now - 30 * GUN]);
  await db.run("DELETE FROM group_invites WHERE durum <> 'bekliyor' AND olusturma < $1", [now - 30 * GUN]);
  return rapor;
}
