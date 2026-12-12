import { hata, metin, simdi, GUN, testId, rastgele, jsonOku, herkeseAcikKullanici, tamsayi, iyelik } from '../yardimci.js';
import { sistemMesaji, GENEL } from './sohbet.js';
import { girisGerekli } from '../oturum.js';
import { planBilgi, SINIRLAR, TEPKILER } from '../../public/js/planlar.js';
import { sinirla } from '../sinir.js';

const KAPAK_RENK_SAYISI = 8;

export function yerTutucular(n, bas = 1) {
  return Array.from({ length: n }, (_, i) => `$${i + bas}`).join(', ');
}

// Bir testin kullandığı dosya kimlikleri
export async function testDosyalari(db, testIdleri) {
  if (!testIdleri.length) return [];
  const ph = yerTutucular(testIdleri.length);
  const t = await db.all(`SELECT kapak_id FROM tests WHERE id IN (${ph}) AND kapak_id IS NOT NULL`, testIdleri);
  const q = await db.all(`SELECT gorsel_id, sik_gorsel_json FROM questions WHERE test_id IN (${ph})`, testIdleri);
  const ids = t.map((r) => r.kapak_id);
  for (const r of q) {
    if (r.gorsel_id) ids.push(r.gorsel_id);
    for (const g of jsonOku(r.sik_gorsel_json, []) || []) if (g) ids.push(g);
  }
  return ids;
}

export async function dosyalariSil(fdb, ids) {
  for (let i = 0; i < ids.length; i += 50) {
    const parca = ids.slice(i, i + 50);
    await fdb.run(`DELETE FROM files WHERE id IN (${yerTutucular(parca.length)})`, parca);
  }
}

export async function dosyaSuresiAyarla(fdb, ids, silinme) {
  for (let i = 0; i < ids.length; i += 50) {
    const parca = ids.slice(i, i + 50);
    await fdb.run(`UPDATE files SET silinme_tarihi = $1 WHERE id IN (${yerTutucular(parca.length, 2)})`, [silinme, ...parca]);
  }
}

export async function testSil(c, id) {
  const ids = await testDosyalari(c.db, [id]);
  await c.db.run('DELETE FROM tests WHERE id = $1', [id]);
  await dosyalariSil(c.fdb, ids);
}

// Kullanıcının yüklediği dosyanın gerçekten ona ait olduğunu doğrula
async function dosyaSahibiMi(c, id, tip) {
  if (!id) return null;
  if (typeof id !== 'string' || id.length > 40) throw hata(400, 'Geçersiz dosya');
  const f = await c.fdb.get('SELECT id, sahip_id, tip FROM files WHERE id = $1', [id]);
  if (!f || f.sahip_id !== c.user.id || f.tip !== tip) throw hata(400, 'Dosya bulunamadı, tekrar yükle');
  return id;
}

function soruDogrula(s, i) {
  const n = i + 1;
  const tip = s.tip;
  if (!['coktan', 'dogruyanlis', 'anket'].includes(tip)) throw hata(400, `${n}. sorunun tipi geçersiz`);
  const soru = metin(s.soru, SINIRLAR.soru, { alan: `${n}. soru` });
  let siklar;
  let dogru = null;
  if (tip === 'dogruyanlis') {
    siklar = ['Doğru', 'Yanlış'];
    dogru = tamsayi(s.dogru_index, { min: 0, max: 1, alan: `${n}. sorunun doğru cevabı` });
  } else {
    if (!Array.isArray(s.siklar) || s.siklar.length < 2 || s.siklar.length > 4) {
      throw hata(400, `${n}. soruda 2-4 şık olmalı`);
    }
    // Resmi olan şıkta yazı isteğe bağlı (resim sahipliği ve plan aşağıda kontrol edilir)
    const resimli = (j) => Array.isArray(s.sik_gorseller) && typeof s.sik_gorseller[j] === 'string' && s.sik_gorseller[j].length > 0;
    siklar = s.siklar.map((x, j) => metin(x, SINIRLAR.sik, { bos: resimli(j), alan: `${n}. sorunun ${j + 1}. şıkkı` }));
    if (tip === 'coktan') {
      dogru = tamsayi(s.dogru_index, { min: 0, max: siklar.length - 1, alan: `${n}. sorunun doğru cevabı` });
    }
  }
  return { tip, soru, siklar, dogru };
}

async function testGetir(c, id) {
  if (!/^[A-Za-z0-9]{8}$/.test(id)) throw hata(404, 'Test bulunamadı');
  const t = await c.db.get(
    `SELECT t.*, u.ad AS sahip_ad, u.soyad AS sahip_soyad, u.kullanici_adi AS sahip_kadi, u.plan AS sahip_plan,
            u.isim_rengi AS sahip_renk
     FROM tests t JOIN users u ON u.id = t.user_id WHERE t.id = $1`,
    [id],
  );
  if (!t) throw hata(404, 'Test bulunamadı. Süresi dolup silinmiş olabilir.');
  return t;
}

function testOzeti(t) {
  return {
    id: t.id,
    baslik: t.baslik,
    kapak_id: t.kapak_id,
    renk: t.renk,
    olusturma: t.olusturma,
    expires_at: t.expires_at,
    sahip: {
      id: t.user_id,
      ad: t.sahip_ad,
      soyad: t.sahip_soyad,
      kullanici_adi: t.sahip_kadi,
      plan: t.sahip_plan,
      isim_rengi: t.sahip_plan === 'kral' ? t.sahip_renk : null,
    },
  };
}

function soruSatiri(q, cevaplariGoster) {
  const s = {
    id: q.id,
    sira: q.sira,
    tip: q.tip,
    soru: q.soru,
    siklar: jsonOku(q.siklar_json, []),
    gorsel_id: q.gorsel_id,
    sik_gorseller: jsonOku(q.sik_gorsel_json, null),
  };
  if (cevaplariGoster && q.tip !== 'anket') s.dogru_index = q.dogru_index;
  return s;
}

async function anketDagilimi(c, testId_) {
  const rows = await c.db.all(
    `SELECT aa.question_id, aa.secilen_index, COUNT(*) AS n
     FROM attempt_answers aa
     JOIN attempts a ON a.id = aa.attempt_id
     JOIN questions q ON q.id = aa.question_id
     WHERE a.test_id = $1 AND q.tip = 'anket'
     GROUP BY aa.question_id, aa.secilen_index`,
    [testId_],
  );
  const d = {};
  for (const r of rows) {
    d[r.question_id] ||= {};
    d[r.question_id][r.secilen_index] = Number(r.n);
  }
  return d;
}

function yetkiliMi(c, t) {
  return !!c.user && (c.user.id === t.user_id || !!c.user.admin);
}

// Sonuç ekranı verisi
async function sonucOlustur(c, t, a) {
  const sorular = await c.db.all('SELECT * FROM questions WHERE test_id = $1 ORDER BY sira', [t.id]);
  const cevaplar = await c.db.all('SELECT question_id, secilen_index FROM attempt_answers WHERE attempt_id = $1', [a.id]);
  const cMap = Object.fromEntries(cevaplar.map((r) => [r.question_id, r.secilen_index]));
  const dagilim = await anketDagilimi(c, t.id);
  const ust = await c.db.get('SELECT COUNT(*) AS n FROM attempts WHERE test_id = $1 AND puan > $2', [t.id, a.puan]);
  const toplamKisi = await c.db.get('SELECT COUNT(*) AS n FROM attempts WHERE test_id = $1', [t.id]);
  return {
    test: testOzeti(t),
    deneme: {
      id: a.id,
      isim: a.gorunen_isim,
      puan: a.puan,
      toplam: a.toplam,
      ai_yorum: a.ai_yorum,
      olusturma: a.olusturma,
    },
    sira: Number(ust.n) + 1,
    katilimci: Number(toplamKisi.n),
    sorular: sorular.map((q) => ({
      ...soruSatiri(q, true),
      secilen: cMap[q.id] ?? null,
      dagilim: q.tip === 'anket' ? dagilim[q.id] || {} : undefined,
    })),
  };
}

export async function denemeYetkisi(c, testId_, attemptId, anahtar) {
  const t = await testGetir(c, testId_);
  const a = await c.db.get('SELECT * FROM attempts WHERE id = $1 AND test_id = $2', [Number(attemptId) || 0, t.id]);
  if (!a) throw hata(404, 'Sonuç bulunamadı');
  const izin = (anahtar && a.anahtar === anahtar) || (c.user && (a.user_id === c.user.id || yetkiliMi(c, t)));
  if (!izin) throw hata(403, 'Bu sonucu görme yetkin yok');
  return { t, a };
}

async function liste(c, sql, params, tum) {
  const limit = tum ? 500 : 5;
  return c.db.all(`${sql} LIMIT ${limit}`, params);
}

export const rotalar = [
  ['GET', '/api/testlerim', async (c) => {
    const u = girisGerekli(c);
    const tum = c.url.searchParams.get('tum') === '1';
    const testler = await liste(
      c,
      `SELECT t.id, t.baslik, t.kapak_id, t.renk, t.expires_at, t.olusturma,
              (SELECT COUNT(*) FROM attempts a WHERE a.test_id = t.id) AS cozen
       FROM tests t WHERE t.user_id = $1 AND t.expires_at > $2 ORDER BY t.olusturma DESC`,
      [u.id, simdi()],
      tum,
    );
    const say = await c.db.get('SELECT COUNT(*) AS n FROM tests WHERE user_id = $1 AND expires_at > $2', [u.id, simdi()]);
    return { testler: testler.map((t) => ({ ...t, cozen: Number(t.cozen) })), toplam: Number(say.n) };
  }],

  ['GET', '/api/cozduklerim', async (c) => {
    const u = girisGerekli(c);
    const tum = c.url.searchParams.get('tum') === '1';
    const rows = await liste(
      c,
      `SELECT a.id AS deneme_id, a.puan, a.toplam, a.olusturma, t.id, t.baslik, t.kapak_id, t.renk,
              us.ad AS sahip_ad,
              (SELECT COUNT(*) FROM attempts b WHERE b.test_id = a.test_id AND b.puan > a.puan) + 1 AS sira
       FROM attempts a
       JOIN tests t ON t.id = a.test_id
       JOIN users us ON us.id = t.user_id
       WHERE a.user_id = $1 AND t.expires_at > $2
       ORDER BY a.olusturma DESC`,
      [u.id, simdi()],
      tum,
    );
    const say = await c.db.get(
      'SELECT COUNT(*) AS n FROM attempts a JOIN tests t ON t.id = a.test_id WHERE a.user_id = $1 AND t.expires_at > $2',
      [u.id, simdi()],
    );
    return { testler: rows.map((r) => ({ ...r, sira: Number(r.sira) })), toplam: Number(say.n) };
  }],

  ['GET', '/api/hazir-sorular', async (c) => {
    girisGerekli(c);
    const rows = await c.db.all('SELECT * FROM preset_questions ORDER BY id');
    return { sorular: rows.map((r) => ({ id: r.id, kategori: r.kategori || 'Genel', tip: r.tip, soru: r.soru, siklar: jsonOku(r.siklar_json, []), dogru_index: r.dogru_index })) };
  }],

  ['POST', '/api/testler', async (c) => {
    const u = girisGerekli(c);
    const p = planBilgi(u.plan);
    const b = await c.body();
    const baslik = metin(b.baslik || 'Beni ne kadar tanıyorsun?', SINIRLAR.baslik, { alan: 'Başlık' });
    if (!Array.isArray(b.sorular) || b.sorular.length < 1) throw hata(400, 'En az bir soru ekle');
    if (b.sorular.length > p.soru) {
      throw hata(403, `${p.ad} planında en fazla ${p.soru} soru ekleyebilirsin`, { premium: true });
    }
    const aktif = await c.db.get('SELECT COUNT(*) AS n FROM tests WHERE user_id = $1 AND expires_at > $2', [u.id, simdi()]);
    if (Number(aktif.n) >= p.aktifTest) {
      throw hata(403, `${p.ad} planında aynı anda en fazla ${p.aktifTest} aktif testin olabilir`, { premium: u.plan === 'normal' });
    }
    let gun = SINIRLAR.testGun;
    if (b.sure_gun !== undefined && b.sure_gun !== null && b.sure_gun !== '') {
      gun = tamsayi(b.sure_gun, { min: 1, max: 60, alan: 'Süre' });
      if (gun > p.maxGun) throw hata(403, `${p.ad} planında test süresi en fazla ${p.maxGun} gün`, { premium: true });
      if (u.plan !== 'kral' && gun !== SINIRLAR.testGun) gun = SINIRLAR.testGun;
    }
    let kapak = null;
    if (b.kapak_id) {
      if (!p.kapak) throw hata(403, 'Kendi test kapağı Premium özelliği', { premium: true });
      kapak = await dosyaSahibiMi(c, b.kapak_id, 'kapak');
    }
    const sorular = b.sorular.map(soruDogrula);
    const dosyalar = kapak ? [kapak] : [];
    for (let i = 0; i < b.sorular.length; i++) {
      const s = b.sorular[i];
      sorular[i].gorsel = null;
      sorular[i].sikGorsel = null;
      if (s.gorsel_id || (Array.isArray(s.sik_gorseller) && s.sik_gorseller.some(Boolean))) {
        if (!p.gorsel) throw hata(403, 'Soru ve şıklara görsel ekleme Premium özelliği', { premium: true });
        if (s.gorsel_id) { sorular[i].gorsel = await dosyaSahibiMi(c, s.gorsel_id, 'soru'); dosyalar.push(sorular[i].gorsel); }
        if (Array.isArray(s.sik_gorseller) && sorular[i].tip !== 'dogruyanlis') {
          const arr = [];
          for (let j = 0; j < sorular[i].siklar.length; j++) {
            const g = s.sik_gorseller[j] ? await dosyaSahibiMi(c, s.sik_gorseller[j], 'soru') : null;
            if (g) dosyalar.push(g);
            arr.push(g);
          }
          if (arr.some(Boolean)) sorular[i].sikGorsel = arr;
        }
      }
    }
    const renk = Number.isInteger(b.renk) && b.renk >= 0 && b.renk < KAPAK_RENK_SAYISI ? b.renk : Math.floor(Math.random() * KAPAK_RENK_SAYISI);

    let id;
    for (let i = 0; i < 5; i++) {
      id = testId();
      if (!(await c.db.get('SELECT 1 AS x FROM tests WHERE id = $1', [id]))) break;
    }
    const olusturma = simdi();
    const bitis = olusturma + gun * GUN;
    await c.db.batch([
      {
        sql: 'INSERT INTO tests (id, user_id, baslik, kapak_id, renk, olusturma, expires_at) VALUES ($1, $2, $3, $4, $5, $6, $7)',
        params: [id, u.id, baslik, kapak, renk, olusturma, bitis],
      },
      ...sorular.map((s, i) => ({
        sql: `INSERT INTO questions (test_id, sira, tip, soru, siklar_json, dogru_index, gorsel_id, sik_gorsel_json)
              VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        params: [id, i, s.tip, s.soru, JSON.stringify(s.siklar), s.dogru, s.gorsel, s.sikGorsel ? JSON.stringify(s.sikGorsel) : null],
      })),
    ]);
    // Test görselleri test ile birlikte silinir
    if (dosyalar.length) await dosyaSuresiAyarla(c.fdb, dosyalar, bitis);
    return { id };
  }],

  ['GET', '/api/testler/:id', async (c) => {
    const t = await testGetir(c, c.params.id);
    const ozet = testOzeti(t);
    if (t.expires_at < simdi()) return { suresi_doldu: true, test: ozet };
    const yetkili = yetkiliMi(c, t);
    const sorular = await c.db.all('SELECT * FROM questions WHERE test_id = $1 ORDER BY sira', [t.id]);
    const res = {
      test: ozet,
      ben_sahip: !!c.user && c.user.id === t.user_id,
      yetkili,
      sorular: sorular.map((q) => soruSatiri(q, yetkili)),
    };
    if (yetkili) res.dagilim = await anketDagilimi(c, t.id);
    if (c.user && !res.ben_sahip) {
      const onceki = await c.db.get('SELECT id FROM attempts WHERE test_id = $1 AND user_id = $2', [t.id, c.user.id]);
      if (onceki) res.onceki_deneme = onceki.id;
    }
    return res;
  }],

  ['DELETE', '/api/testler/:id', async (c) => {
    girisGerekli(c);
    const t = await testGetir(c, c.params.id);
    if (!yetkiliMi(c, t)) throw hata(403, 'Bu testi silemezsin');
    await testSil(c, t.id);
    return { ok: true };
  }],

  ['POST', '/api/testler/:id/coz', async (c) => {
    const t = await testGetir(c, c.params.id);
    if (t.expires_at < simdi()) throw hata(410, 'Bu testin süresi doldu');
    if (c.user && c.user.id === t.user_id) throw hata(400, 'Kendi testini çözemezsin');
    await sinirla(c, `coz:${c.ip}`, 30, 60 * 1000);
    const b = await c.body();
    const isim = metin(b.isim, SINIRLAR.isim, { alan: 'İsim' });
    if (c.user) {
      const onceki = await c.db.get('SELECT id, anahtar FROM attempts WHERE test_id = $1 AND user_id = $2', [t.id, c.user.id]);
      if (onceki) return { deneme_id: onceki.id, anahtar: onceki.anahtar, zaten: true };
    }
    const sorular = await c.db.all('SELECT id, tip, siklar_json, dogru_index FROM questions WHERE test_id = $1', [t.id]);
    const cevaplar = b.cevaplar || {};
    let puan = 0;
    let toplam = 0;
    const satirlar = [];
    for (const q of sorular) {
      const n = jsonOku(q.siklar_json, []).length;
      const secim = cevaplar[q.id];
      if (!Number.isInteger(secim) || secim < 0 || secim >= n) throw hata(400, 'Tüm soruları cevapla');
      if (q.tip !== 'anket') {
        toplam++;
        if (secim === q.dogru_index) puan++;
      }
      satirlar.push([q.id, secim]);
    }
    const anahtar = rastgele(24);
    const a = await c.db.get(
      `INSERT INTO attempts (test_id, user_id, gorunen_isim, puan, toplam, anahtar, olusturma)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [t.id, c.user ? c.user.id : null, isim, puan, toplam, anahtar, simdi()],
    );
    await c.db.batch(satirlar.map(([qid, s]) => ({
      sql: 'INSERT INTO attempt_answers (attempt_id, question_id, secilen_index) VALUES ($1, $2, $3)',
      params: [a.id, qid, s],
    })));
    // Genel sohbete bilgi satırı: "Mert, Kraliso'nun testini çözdü: 6/10"
    try {
      await sistemMesaji(c.db, GENEL, `${isim}, ${iyelik(t.sahip_ad)} testini çözdü${toplam ? `: ${puan}/${toplam}` : ''}`, `/test/${t.id}`);
    } catch (e) {
      console.error('sistem mesajı yazılamadı', e?.message);
    }
    return { deneme_id: a.id, anahtar };
  }],

  ['GET', '/api/testler/:id/sonuc/:denemeId', async (c) => {
    const { t, a } = await denemeYetkisi(c, c.params.id, c.params.denemeId, c.url.searchParams.get('anahtar'));
    return sonucOlustur(c, t, a);
  }],

  ['GET', '/api/testler/:id/skorlar', async (c) => {
    const t = await testGetir(c, c.params.id);
    const rows = await c.db.all(
      'SELECT id, gorunen_isim, puan, toplam, user_id, olusturma FROM attempts WHERE test_id = $1 ORDER BY puan DESC, olusturma ASC',
      [t.id],
    );
    const tepkiler = await c.db.all(
      `SELECT r.attempt_id, r.emoji, COUNT(*) AS n FROM attempt_reactions r
       JOIN attempts a ON a.id = r.attempt_id WHERE a.test_id = $1 GROUP BY r.attempt_id, r.emoji`,
      [t.id],
    );
    const benim = c.user
      ? await c.db.all(
        `SELECT r.attempt_id, r.emoji FROM attempt_reactions r JOIN attempts a ON a.id = r.attempt_id
         WHERE a.test_id = $1 AND r.user_id = $2`,
        [t.id, c.user.id],
      )
      : [];
    const tMap = {};
    for (const r of tepkiler) { (tMap[r.attempt_id] ||= {})[r.emoji] = Number(r.n); }
    const bMap = Object.fromEntries(benim.map((r) => [r.attempt_id, r.emoji]));
    let sira = 0;
    let onceki = null;
    return {
      yetkili: yetkiliMi(c, t),
      skorlar: rows.map((r, i) => {
        if (r.puan !== onceki) { sira = i + 1; onceki = r.puan; }
        return {
          id: r.id,
          isim: r.gorunen_isim,
          puan: r.puan,
          toplam: r.toplam,
          sira,
          ben: !!c.user && r.user_id === c.user.id,
          tepkiler: tMap[r.id] || {},
          benim_tepkim: bMap[r.id] || null,
        };
      }),
    };
  }],

  ['GET', '/api/testler/:id/cevaplar/:denemeId', async (c) => {
    girisGerekli(c);
    const t = await testGetir(c, c.params.id);
    if (!yetkiliMi(c, t)) throw hata(403, 'Cevapları sadece testi oluşturan görebilir');
    const a = await c.db.get('SELECT * FROM attempts WHERE id = $1 AND test_id = $2', [Number(c.params.denemeId) || 0, t.id]);
    if (!a) throw hata(404, 'Bulunamadı');
    return sonucOlustur(c, t, a);
  }],

  ['POST', '/api/testler/:id/tepki', async (c) => {
    const u = girisGerekli(c);
    const t = await testGetir(c, c.params.id);
    const b = await c.body();
    const a = await c.db.get('SELECT id FROM attempts WHERE id = $1 AND test_id = $2', [Number(b.deneme_id) || 0, t.id]);
    if (!a) throw hata(404, 'Sonuç bulunamadı');
    const emoji = b.emoji;
    if (emoji !== null && !TEPKILER.includes(emoji)) throw hata(400, 'Geçersiz tepki');
    const mevcut = await c.db.get('SELECT emoji FROM attempt_reactions WHERE attempt_id = $1 AND user_id = $2', [a.id, u.id]);
    if (!emoji || (mevcut && mevcut.emoji === emoji)) {
      await c.db.run('DELETE FROM attempt_reactions WHERE attempt_id = $1 AND user_id = $2', [a.id, u.id]);
    } else {
      await c.db.run(
        `INSERT INTO attempt_reactions (attempt_id, user_id, emoji) VALUES ($1, $2, $3)
         ON CONFLICT (attempt_id, user_id) DO UPDATE SET emoji = $3`,
        [a.id, u.id, emoji],
      );
    }
    return { ok: true };
  }],
];

export { testGetir, testOzeti, sonucOlustur, yetkiliMi, herkeseAcikKullanici };
