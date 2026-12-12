import { hata, metin, simdi, yeniId, jsonOku, tamsayi, GUN, rastgele } from '../yardimci.js';
import { adminGerekli, kullaniciAdiDogrula, sifreDogrula, benzersizKod, girisLinkiOlustur } from '../oturum.js';
import { PLANLAR, SINIRLAR } from '../../public/js/planlar.js';
import { testSil, testDosyalari, dosyaSuresiAyarla, sonucOlustur, testGetir, testOzeti, yerTutucular } from './testler.js';
import { genelEkle, mesajSil, mesajSayisi, kullaniciSohbetTemizle } from './sohbet.js';
import { sesKullanim, WHISPER_GUNLUK } from '../ses.js';

const PLAN_ADLARI = Object.keys(PLANLAR);
const RENK = /^#[0-9a-fA-F]{6}$/;

function planDogrula(p) {
  if (!PLAN_ADLARI.includes(p)) throw hata(400, 'Geçersiz plan');
  return p;
}

// Yeni hesap (yönetici panelinden ya da kayıt linkinden). Kullanıcı adı alınmışsa 409.
export async function hesapOlustur(c, { ad, soyad, kadi, sifre, plan, kayitLinkId = null }) {
  const alinmis = hata(409, 'Bu kullanıcı adı alınmış, başka bir tane dene');
  if (await c.db.get('SELECT 1 AS x FROM users WHERE kullanici_adi = $1', [kadi])) throw alinmis;
  const id = yeniId();
  try {
    await c.db.run(
      `INSERT INTO users (id, ad, soyad, kullanici_adi, sifre_hash, plan, arkadas_kodu, olusturma, kayit_link_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [id, ad, soyad, kadi, await c.env.sifre.hashle(sifre), plan, await benzersizKod(c.db), simdi(), kayitLinkId],
    );
  } catch (err) {
    // Aynı anda aynı adı alan iki kişi: benzersizlik hatası
    if (await c.db.get('SELECT 1 AS x FROM users WHERE kullanici_adi = $1', [kadi])) throw alinmis;
    throw err;
  }
  await genelEkle(c.db, id);
  return id;
}

async function kullaniciSatiri(c, id) {
  const u = await c.db.get('SELECT * FROM users WHERE id = $1', [id]);
  if (!u) throw hata(404, 'Kullanıcı bulunamadı');
  return u;
}

async function puanlariYenidenHesapla(c, testId) {
  const sorular = await c.db.all("SELECT id, dogru_index FROM questions WHERE test_id = $1 AND tip <> 'anket'", [testId]);
  const dogru = Object.fromEntries(sorular.map((q) => [q.id, q.dogru_index]));
  const denemeler = await c.db.all('SELECT id FROM attempts WHERE test_id = $1', [testId]);
  const cevaplar = await c.db.all(
    'SELECT aa.attempt_id, aa.question_id, aa.secilen_index FROM attempt_answers aa JOIN attempts a ON a.id = aa.attempt_id WHERE a.test_id = $1',
    [testId],
  );
  const puan = {};
  for (const r of cevaplar) {
    if (r.question_id in dogru && dogru[r.question_id] === r.secilen_index) puan[r.attempt_id] = (puan[r.attempt_id] || 0) + 1;
  }
  const islemler = denemeler.map((d) => ({
    sql: 'UPDATE attempts SET puan = $1, toplam = $2 WHERE id = $3',
    params: [puan[d.id] || 0, sorular.length, d.id],
  }));
  if (islemler.length) await c.db.batch(islemler);
}

export const rotalar = [
  // ---------- Kullanıcılar ----------
  ['GET', '/api/admin/kullanicilar', async (c) => {
    adminGerekli(c);
    const rows = await c.db.all(
      `SELECT u.id, u.ad, u.soyad, u.kullanici_adi, u.plan, u.admin, u.askida, u.arkadas_kodu, u.isim_rengi, u.olusturma, u.son_gorulme, u.kayit_link_id,
              (SELECT COUNT(*) FROM tests t WHERE t.user_id = u.id) AS test_sayisi
       FROM users u ORDER BY u.olusturma DESC`,
    );
    return {
      kullanicilar: rows.map(({ kayit_link_id: kl, ...r }) => ({ ...r, admin: !!r.admin, askida: !!r.askida, linkle: !!kl, test_sayisi: Number(r.test_sayisi) })),
    };
  }],

  ['POST', '/api/admin/kullanicilar', async (c) => {
    adminGerekli(c);
    const b = await c.body();
    const kadi = kullaniciAdiDogrula(b.kullanici_adi);
    const ad = metin(b.ad, SINIRLAR.isim, { alan: 'Ad' });
    const soyad = metin(b.soyad, SINIRLAR.isim, { bos: true, alan: 'Soyad' });
    const sifre = sifreDogrula(b.sifre);
    const plan = planDogrula(b.plan || 'normal');
    return { id: await hesapOlustur(c, { ad, soyad, kadi, sifre, plan }) };
  }],

  ['PUT', '/api/admin/kullanicilar/:id', async (c) => {
    adminGerekli(c);
    const u = await kullaniciSatiri(c, c.params.id);
    const b = await c.body();
    const ad = b.ad !== undefined ? metin(b.ad, SINIRLAR.isim, { alan: 'Ad' }) : u.ad;
    const soyad = b.soyad !== undefined ? metin(b.soyad, SINIRLAR.isim, { bos: true, alan: 'Soyad' }) : u.soyad;
    let kadi = u.kullanici_adi;
    if (b.kullanici_adi !== undefined && b.kullanici_adi !== u.kullanici_adi) {
      kadi = kullaniciAdiDogrula(b.kullanici_adi);
      if (u.admin && c.env.ayar.ADMIN_USERNAME) throw hata(400, 'Yönetici kullanıcı adı ADMIN_USERNAME ile belirlenir');
      if (await c.db.get('SELECT 1 AS x FROM users WHERE kullanici_adi = $1 AND id <> $2', [kadi, u.id])) throw hata(409, 'Bu kullanıcı adı alınmış');
    }
    const plan = b.plan !== undefined ? planDogrula(b.plan) : u.plan;
    let askida = b.askida !== undefined ? (b.askida ? 1 : 0) : u.askida;
    if (u.admin) askida = 0;
    let renk = b.isim_rengi !== undefined ? b.isim_rengi : u.isim_rengi;
    if (renk && !RENK.test(renk)) throw hata(400, 'Renk #RRGGBB biçiminde olmalı');
    await c.db.run(
      'UPDATE users SET ad = $1, soyad = $2, kullanici_adi = $3, plan = $4, askida = $5, isim_rengi = $6 WHERE id = $7',
      [ad, soyad, kadi, plan, askida, renk || null, u.id],
    );
    if (askida) await c.db.run('DELETE FROM sessions WHERE user_id = $1', [u.id]);
    return { ok: true };
  }],

  ['POST', '/api/admin/kullanicilar/:id/sifre', async (c) => {
    adminGerekli(c);
    const u = await kullaniciSatiri(c, c.params.id);
    const b = await c.body();
    const sifre = sifreDogrula(b.sifre);
    await c.db.run('UPDATE users SET sifre_hash = $1 WHERE id = $2', [await c.env.sifre.hashle(sifre), u.id]);
    await c.db.run('DELETE FROM sessions WHERE user_id = $1', [u.id]);
    return { ok: true };
  }],

  // Kayıt linki: tek açık link olur; yenisi açılınca eskisi kapanır.
  ['GET', '/api/admin/kayit-linki', async (c) => {
    adminGerekli(c);
    const l = await c.db.get('SELECT token, sinir, kullanilan, olusturma FROM kayit_linkleri WHERE acik = 1 ORDER BY olusturma DESC LIMIT 1');
    return { link: l ? { token: l.token, sinir: l.sinir === null ? null : Number(l.sinir), kullanilan: Number(l.kullanilan), olusturma: Number(l.olusturma) } : null };
  }],

  ['POST', '/api/admin/kayit-linki', async (c) => {
    const ben = adminGerekli(c);
    const b = await c.body();
    const sinir = b.sinir === null || b.sinir === undefined || b.sinir === '' ? null : tamsayi(b.sinir, { min: 1, max: 100, alan: 'Kişi sınırı' });
    const token = rastgele(24);
    const olusturma = simdi();
    await c.db.batch([
      { sql: 'UPDATE kayit_linkleri SET acik = 0 WHERE acik = 1', params: [] },
      { sql: 'INSERT INTO kayit_linkleri (id, token, olusturan_id, sinir, kullanilan, acik, olusturma) VALUES ($1, $2, $3, $4, 0, 1, $5)', params: [yeniId(), token, ben.id, sinir, olusturma] },
    ]);
    return { link: { token, sinir, kullanilan: 0, olusturma } };
  }],

  ['DELETE', '/api/admin/kayit-linki', async (c) => {
    adminGerekli(c);
    await c.db.run('UPDATE kayit_linkleri SET acik = 0 WHERE acik = 1', []);
    return { ok: true };
  }],

  // Tek kullanımlık giriş linki (3 gün). Yönetici hesabına ve askıdaki hesaba verilmez.
  ['POST', '/api/admin/kullanicilar/:id/giris-linki', async (c) => {
    adminGerekli(c);
    const u = await kullaniciSatiri(c, c.params.id);
    if (u.admin) throw hata(400, 'Yönetici hesabı için giriş linki oluşturulmaz');
    if (u.askida) throw hata(400, 'Hesap askıda; önce askıdan çıkar');
    return girisLinkiOlustur(c, u.id);
  }],

  ['POST', '/api/admin/kullanicilar/:id/kod-sifirla', async (c) => {
    adminGerekli(c);
    const u = await kullaniciSatiri(c, c.params.id);
    const kod = await benzersizKod(c.db);
    await c.db.run('UPDATE users SET arkadas_kodu = $1 WHERE id = $2', [kod, u.id]);
    return { arkadas_kodu: kod };
  }],

  ['DELETE', '/api/admin/kullanicilar/:id', async (c) => {
    const ben = adminGerekli(c);
    const u = await kullaniciSatiri(c, c.params.id);
    if (u.id === ben.id || u.admin) throw hata(400, 'Yönetici hesabı silinemez');
    const testler = (await c.db.all('SELECT id FROM tests WHERE user_id = $1', [u.id])).map((r) => r.id);
    const dosyalar = await testDosyalari(c.db, testler);
    await kullaniciSohbetTemizle(c, u.id);
    await c.db.run('DELETE FROM users WHERE id = $1', [u.id]);
    for (let i = 0; i < dosyalar.length; i += 50) {
      const p = dosyalar.slice(i, i + 50);
      await c.fdb.run(`DELETE FROM files WHERE id IN (${yerTutucular(p.length)})`, p);
    }
    await c.fdb.run('DELETE FROM files WHERE sahip_id = $1', [u.id]);
    return { ok: true };
  }],

  // ---------- Hazır sorular ----------
  ['GET', '/api/admin/hazir-sorular', async (c) => {
    adminGerekli(c);
    const rows = await c.db.all('SELECT * FROM preset_questions ORDER BY id');
    return { sorular: rows.map((r) => ({ id: r.id, kategori: r.kategori || 'Genel', tip: r.tip, soru: r.soru, siklar: jsonOku(r.siklar_json, []), dogru_index: r.dogru_index })) };
  }],

  ['POST', '/api/admin/hazir-sorular', async (c) => {
    adminGerekli(c);
    const s = hazirDogrula(await c.body());
    const r = await c.db.get(
      'INSERT INTO preset_questions (kategori, tip, soru, siklar_json, dogru_index) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [s.kategori, s.tip, s.soru, JSON.stringify(s.siklar), s.dogru],
    );
    return { id: r.id };
  }],

  ['PUT', '/api/admin/hazir-sorular/:id', async (c) => {
    adminGerekli(c);
    const s = hazirDogrula(await c.body());
    await c.db.run(
      'UPDATE preset_questions SET kategori = $1, tip = $2, soru = $3, siklar_json = $4, dogru_index = $5 WHERE id = $6',
      [s.kategori, s.tip, s.soru, JSON.stringify(s.siklar), s.dogru, Number(c.params.id) || 0],
    );
    return { ok: true };
  }],

  ['DELETE', '/api/admin/hazir-sorular/:id', async (c) => {
    adminGerekli(c);
    await c.db.run('DELETE FROM preset_questions WHERE id = $1', [Number(c.params.id) || 0]);
    return { ok: true };
  }],

  // ---------- Testler ----------
  ['GET', '/api/admin/testler', async (c) => {
    adminGerekli(c);
    const rows = await c.db.all(
      `SELECT t.id, t.baslik, t.olusturma, t.expires_at, u.ad, u.soyad, u.kullanici_adi,
              (SELECT COUNT(*) FROM attempts a WHERE a.test_id = t.id) AS cozen,
              (SELECT COUNT(*) FROM questions q WHERE q.test_id = t.id) AS soru_sayisi
       FROM tests t JOIN users u ON u.id = t.user_id ORDER BY t.olusturma DESC LIMIT 500`,
    );
    return { testler: rows.map((r) => ({ ...r, cozen: Number(r.cozen), soru_sayisi: Number(r.soru_sayisi) })) };
  }],

  ['GET', '/api/admin/testler/:id', async (c) => {
    adminGerekli(c);
    const t = await testGetir(c, c.params.id);
    const sorular = await c.db.all('SELECT * FROM questions WHERE test_id = $1 ORDER BY sira', [t.id]);
    const denemeler = await c.db.all('SELECT * FROM attempts WHERE test_id = $1 ORDER BY puan DESC, olusturma', [t.id]);
    const cevaplar = await c.db.all(
      'SELECT aa.* FROM attempt_answers aa JOIN attempts a ON a.id = aa.attempt_id WHERE a.test_id = $1',
      [t.id],
    );
    const cMap = {};
    for (const r of cevaplar) (cMap[r.attempt_id] ||= {})[r.question_id] = r.secilen_index;
    return {
      test: testOzeti(t),
      sorular: sorular.map((q) => ({
        id: q.id, tip: q.tip, soru: q.soru, siklar: jsonOku(q.siklar_json, []), dogru_index: q.dogru_index,
      })),
      denemeler: denemeler.map((a) => ({
        id: a.id, isim: a.gorunen_isim, puan: a.puan, toplam: a.toplam, user_id: a.user_id, olusturma: a.olusturma,
        cevaplar: cMap[a.id] || {},
      })),
    };
  }],

  ['PUT', '/api/admin/testler/:id', async (c) => {
    adminGerekli(c);
    const t = await testGetir(c, c.params.id);
    const b = await c.body();
    const islemler = [];
    if (b.baslik !== undefined) {
      islemler.push({ sql: 'UPDATE tests SET baslik = $1 WHERE id = $2', params: [metin(b.baslik, SINIRLAR.baslik, { alan: 'Başlık' }), t.id] });
    }
    let yeniBitis = null;
    if (b.uzat_gun !== undefined) {
      const g = tamsayi(b.uzat_gun, { min: -365, max: 365, alan: 'Gün' });
      yeniBitis = Number(t.expires_at) + g * GUN;
      islemler.push({ sql: 'UPDATE tests SET expires_at = $1 WHERE id = $2', params: [yeniBitis, t.id] });
    }
    let puanDegisti = false;
    if (Array.isArray(b.sorular)) {
      const mevcut = Object.fromEntries((await c.db.all('SELECT * FROM questions WHERE test_id = $1', [t.id])).map((q) => [q.id, q]));
      for (const s of b.sorular) {
        const q = mevcut[s.id];
        if (!q) continue;
        const soru = metin(s.soru, SINIRLAR.soru, { alan: 'Soru' });
        const eskiSik = jsonOku(q.siklar_json, []);
        let siklar = eskiSik;
        if (q.tip !== 'dogruyanlis' && Array.isArray(s.siklar)) {
          if (s.siklar.length !== eskiSik.length) throw hata(400, 'Şık sayısı değiştirilemez (verilen cevaplar bozulur)');
          siklar = s.siklar.map((x) => metin(x, SINIRLAR.sik, { alan: 'Şık' }));
        }
        let dogru = q.dogru_index;
        if (q.tip !== 'anket' && s.dogru_index !== undefined) {
          dogru = tamsayi(s.dogru_index, { min: 0, max: siklar.length - 1, alan: 'Doğru cevap' });
          if (dogru !== q.dogru_index) puanDegisti = true;
        }
        islemler.push({
          sql: 'UPDATE questions SET soru = $1, siklar_json = $2, dogru_index = $3 WHERE id = $4',
          params: [soru, JSON.stringify(siklar), dogru, q.id],
        });
      }
    }
    if (islemler.length) await c.db.batch(islemler);
    if (puanDegisti) await puanlariYenidenHesapla(c, t.id);
    if (yeniBitis) await dosyaSuresiAyarla(c.fdb, await testDosyalari(c.db, [t.id]), yeniBitis);
    return { ok: true };
  }],

  ['DELETE', '/api/admin/testler/:id', async (c) => {
    adminGerekli(c);
    const t = await testGetir(c, c.params.id);
    await testSil(c, t.id);
    return { ok: true };
  }],

  // "Trol" yetkileri
  ['PUT', '/api/admin/denemeler/:id', async (c) => {
    adminGerekli(c);
    const a = await c.db.get('SELECT * FROM attempts WHERE id = $1', [Number(c.params.id) || 0]);
    if (!a) throw hata(404, 'Bulunamadı');
    const b = await c.body();
    const isim = b.isim !== undefined ? metin(b.isim, SINIRLAR.isim, { alan: 'İsim' }) : a.gorunen_isim;
    const puan = b.puan !== undefined ? tamsayi(b.puan, { min: 0, max: 1000, alan: 'Puan' }) : a.puan;
    await c.db.run('UPDATE attempts SET gorunen_isim = $1, puan = $2, ai_yorum = NULL WHERE id = $3', [isim, puan, a.id]);
    return { ok: true };
  }],

  ['DELETE', '/api/admin/denemeler/:id', async (c) => {
    adminGerekli(c);
    await c.db.run('DELETE FROM attempts WHERE id = $1', [Number(c.params.id) || 0]);
    return { ok: true };
  }],

  ['DELETE', '/api/admin/denemeler/:id/cevap/:soruId', async (c) => {
    adminGerekli(c);
    await c.db.run('DELETE FROM attempt_answers WHERE attempt_id = $1 AND question_id = $2', [Number(c.params.id) || 0, Number(c.params.soruId) || 0]);
    return { ok: true };
  }],

  ['GET', '/api/admin/denemeler/:id', async (c) => {
    adminGerekli(c);
    const a = await c.db.get('SELECT * FROM attempts WHERE id = $1', [Number(c.params.id) || 0]);
    if (!a) throw hata(404, 'Bulunamadı');
    const t = await testGetir(c, a.test_id);
    return sonucOlustur(c, t, a);
  }],

  // ---------- Şikayetler ----------
  ['GET', '/api/admin/sikayetler', async (c) => {
    adminGerekli(c);
    const durum = c.url.searchParams.get('durum') === 'kapali' ? 'kapali' : 'acik';
    const rows = await c.db.all(
      `SELECT r.*, s.ad AS sikayetci_ad, s.kullanici_adi AS sikayetci_kadi,
              h.ad AS hedef_ad, h.kullanici_adi AS hedef_kadi, h.askida AS hedef_askida
       FROM reports r
       LEFT JOIN users s ON s.id = r.sikayet_eden_id
       LEFT JOIN users h ON h.id = r.hedef_user_id
       WHERE r.durum = $1 ORDER BY r.olusturma DESC LIMIT 300`,
      [durum],
    );
    // İçerik önizlemesi
    const out = [];
    for (const r of rows) {
      let icerik = null;
      if (r.hedef_tipi === 'test') {
        const t = await c.db.get('SELECT id, baslik FROM tests WHERE id = $1', [r.hedef_id]);
        icerik = t ? { baslik: t.baslik, link: `/test/${t.id}` } : null;
      } else if (r.hedef_tipi === 'kullanici') {
        icerik = r.hedef_kadi ? { baslik: `@${r.hedef_kadi}` } : null;
      } else if (r.hedef_tipi === 'mesaj') {
        const m = await c.db.get('SELECT id, tip, metin, url, chat_id FROM messages WHERE id = $1', [Number(r.hedef_id) || 0]).catch(() => null);
        icerik = m ? { baslik: m.metin || `[${m.tip}]`, url: m.url, chat_id: m.chat_id } : null;
      } else if (r.hedef_tipi === 'paket') {
        const p = await c.db.get('SELECT id, ad, cikartma_sayisi FROM sticker_packs WHERE id = $1', [r.hedef_id]).catch(() => null);
        icerik = p ? { baslik: `${p.ad} (${p.cikartma_sayisi} çıkartma)`, paket_id: p.id } : null;
      }
      out.push({ ...r, hedef_askida: !!r.hedef_askida, icerik });
    }
    return { sikayetler: out };
  }],

  ['POST', '/api/admin/sikayetler/:id/islem', async (c) => {
    adminGerekli(c);
    const r = await c.db.get('SELECT * FROM reports WHERE id = $1', [Number(c.params.id) || 0]);
    if (!r) throw hata(404, 'Şikayet bulunamadı');
    const b = await c.body();
    const islem = b.islem;
    if (islem === 'sil') {
      if (r.hedef_tipi === 'test') {
        if (await c.db.get('SELECT 1 AS x FROM tests WHERE id = $1', [r.hedef_id])) await testSil(c, r.hedef_id);
      } else if (r.hedef_tipi === 'mesaj') {
        await mesajSil(c, Number(r.hedef_id), { sert: true });
      } else if (r.hedef_tipi === 'paket' && c.env.paketSil) {
        await c.env.paketSil(c, r.hedef_id);
      } else if (r.hedef_tipi === 'kullanici') {
        throw hata(400, 'Kullanıcıyı silmek için Kullanıcılar bölümünü kullan');
      }
      await c.db.run("UPDATE reports SET durum = 'kapali', sonuc = 'silindi' WHERE hedef_tipi = $1 AND hedef_id = $2", [r.hedef_tipi, r.hedef_id]);
    } else if (islem === 'uyar') {
      const mesaj = metin(b.mesaj || `Şikayet üzerine uyarıldın: ${r.sebep}`, 300, { alan: 'Uyarı' });
      await c.db.run('UPDATE users SET uyari = $1 WHERE id = $2', [mesaj, r.hedef_user_id]);
      await c.db.run("UPDATE reports SET sonuc = 'uyarildi' WHERE id = $1", [r.id]);
    } else if (islem === 'askiya') {
      const h = await c.db.get('SELECT admin FROM users WHERE id = $1', [r.hedef_user_id]);
      if (!h) throw hata(404, 'Kullanıcı bulunamadı');
      if (h.admin) throw hata(400, 'Yönetici askıya alınamaz');
      await c.db.run('UPDATE users SET askida = 1 WHERE id = $1', [r.hedef_user_id]);
      await c.db.run('DELETE FROM sessions WHERE user_id = $1', [r.hedef_user_id]);
      await c.db.run("UPDATE reports SET sonuc = 'askiya_alindi' WHERE id = $1", [r.id]);
    } else if (islem === 'kapat') {
      await c.db.run("UPDATE reports SET durum = 'kapali' WHERE id = $1", [r.id]);
      // Açık şikayeti kalmayan mesaj artık 30 gün saklanmaz
      if (r.hedef_tipi === 'mesaj') {
        const acik = await c.db.get("SELECT 1 AS x FROM reports WHERE hedef_tipi = 'mesaj' AND hedef_id = $1 AND durum = 'acik'", [r.hedef_id]);
        if (!acik) await c.db.run('UPDATE messages SET sikayetli = 0 WHERE id = $1', [Number(r.hedef_id) || 0]);
      }
    } else {
      throw hata(400, 'Geçersiz işlem');
    }
    return { ok: true };
  }],

  // ---------- İstatistik ----------
  ['GET', '/api/admin/istatistik', async (c) => {
    adminGerekli(c);
    const say = async (sql, p = []) => Number((await c.db.get(sql, p)).n);
    const sayilar = {
      kullanici: await say('SELECT COUNT(*) AS n FROM users'),
      test: await say('SELECT COUNT(*) AS n FROM tests WHERE expires_at > $1', [simdi()]),
      cozum: await say('SELECT COUNT(*) AS n FROM attempts'),
      sikayet: await say("SELECT COUNT(*) AS n FROM reports WHERE durum = 'acik'"),
    };
    sayilar.mesaj = await mesajSayisi(c);
    const dosya = await c.fdb.get('SELECT COUNT(*) AS n, COALESCE(SUM(boyut), 0) AS b FROM files');
    sayilar.dosya = Number(dosya.n);
    sayilar.dosya_bayt = Number(dosya.b);
    const kullanim = await c.env.istatistik(c);
    // Sesi yazıya çevirme (Groq Whisper ücretsiz günlük kotası, Türkiye günü)
    const w = await sesKullanim(c);
    const ai = [];
    if (c.env.ayar.GROQ_API_KEY) {
      ai.push(
        { ad: 'Ses → yazı istekleri (Whisper)', kullanilan: w.istek, sinir: WHISPER_GUNLUK.istek, birim: 'adet' },
        { ad: 'Ses → yazı saniyesi (Whisper)', kullanilan: w.saniye, sinir: WHISPER_GUNLUK.saniye, birim: 'adet', not: 'Her istek en az 10 saniye sayılır. Kota dolunca yedek servise geçilir.' },
      );
    }
    if (c.env.ayar.GEMINI_API_KEY) ai.push({ ad: 'Yedek servisle çevrilen ses', kullanilan: w.yedek, birim: 'adet' });
    return { sayilar, kullanim, ai, platform: c.env.platform };
  }],
];

function hazirDogrula(b) {
  const tip = b.tip;
  if (!['coktan', 'dogruyanlis', 'anket'].includes(tip)) throw hata(400, 'Geçersiz tip');
  const soru = metin(b.soru, SINIRLAR.soru, { alan: 'Soru' });
  const kategori = metin(b.kategori, 30, { bos: true, alan: 'Kategori' }) || 'Genel';
  let siklar = ['Doğru', 'Yanlış'];
  let dogru = null;
  if (tip !== 'dogruyanlis') {
    if (!Array.isArray(b.siklar) || b.siklar.length < 2 || b.siklar.length > 4) throw hata(400, '2-4 şık olmalı');
    siklar = b.siklar.map((x) => metin(x, SINIRLAR.sik, { alan: 'Şık' }));
  }
  if (tip !== 'anket') {
    // Hazır sorularda doğru cevap isteğe bağlı (kişiye göre değişir); verilmişse geçerli olmalı
    if (b.dogru_index !== null && b.dogru_index !== undefined && b.dogru_index !== '') {
      dogru = tamsayi(b.dogru_index, { min: 0, max: siklar.length - 1, alan: 'Doğru cevap' });
    }
  }
  return { kategori, tip, soru, siklar, dogru };
}
