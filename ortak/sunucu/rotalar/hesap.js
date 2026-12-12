import { hata, metin, simdi } from '../yardimci.js';
import {
  oturumAc, oturumKapat, girisGerekli, kullaniciAdiDogrula, sifreDogrula, adminSifresiMi, girisLinkiGecerliMi, girisLinkiId,
} from '../oturum.js';
import { sinirAsildiMi, say } from '../sinir.js';
import { hesapOlustur } from './admin.js';
import { planBilgi, SINIRLAR } from '../../public/js/planlar.js';
import { ozellikler } from './ai.js';

const DAKIKA = 60 * 1000;

export function benBilgisi(u) {
  return {
    id: u.id,
    ad: u.ad,
    soyad: u.soyad,
    kullanici_adi: u.kullanici_adi,
    plan: u.plan,
    admin: !!u.admin,
    arkadas_kodu: u.arkadas_kodu,
    son_gorulme_gizli: !!u.son_gorulme_gizli,
    okundu_kapali: !!u.okundu_kapali,
    gruba_ekleme: u.gruba_ekleme,
    isim_rengi: u.isim_rengi,
    profil_kapak_id: u.profil_kapak_id,
    foto_id: u.foto_id || null,
    hakkinda: u.hakkinda || '',
    bilgi_goruldu: !!u.bilgi_goruldu,
    uyari: u.uyari || null,
  };
}

// Giriş linki deneme sınırı: sadece geçersiz link denemeleri sayılır (aynı Wi-Fi'deki arkadaşlar etkilenmesin)
const linkSiniri = async (c) => {
  if (await sinirAsildiMi(c, `glink:${c.ip}`, 30, 15 * DAKIKA)) throw hata(429, 'Çok fazla deneme. 15 dakika sonra tekrar dene.');
};
const linkHatasi = async (c, mesaj = 'Bu link geçersiz, süresi dolmuş ya da kullanılmış') => {
  await say(c, `glink:${c.ip}`, 15 * DAKIKA);
  throw hata(404, mesaj);
};

// Kayıt linki: açık ve dolmamışsa kişi kendi hesabını açar (Normal plan)
const KAYIT_KAPALI = 'Bu kayıt linki kapalı ya da dolu. Seni davet edene yeni link sor';
const kayitLinkiBul = async (c, t) => {
  if (typeof t !== 'string' || !/^[A-Za-z0-9]{24}$/.test(t)) return null;
  const l = await c.db.get('SELECT id, sinir, kullanilan FROM kayit_linkleri WHERE token = $1 AND acik = 1', [t]);
  return l && (l.sinir === null || Number(l.kullanilan) < Number(l.sinir)) ? l : null;
};

export const rotalar = [
  ['GET', '/api/ben', async (c) => {
    const oz = ozellikler(c.env);
    if (!c.user) return { user: null, ozellikler: oz };
    if (c.user.askida) return { user: null, askida: true, ozellikler: oz };
    return { user: benBilgisi(c.user), limitler: planBilgi(c.user.plan), ozellikler: oz, platform: c.env.platform };
  }],

  ['POST', '/api/giris', async (c) => {
    const b = await c.body();
    let ad;
    try { ad = kullaniciAdiDogrula(b.kullanici_adi); } catch { throw hata(400, 'Kullanıcı adı veya şifre yanlış'); }
    const sifre = String(b.sifre || '');
    // Kaba kuvvet koruması: kullanıcı adı başına 15 dakikada 10, IP başına 30 hatalı deneme
    if (await sinirAsildiMi(c, `giris:${ad}`, 10, 15 * DAKIKA) || await sinirAsildiMi(c, `girisip:${c.ip}`, 30, 15 * DAKIKA)) {
      throw hata(429, 'Çok fazla hatalı deneme. 15 dakika sonra tekrar dene.');
    }
    const u = await c.db.get('SELECT id, sifre_hash, askida FROM users WHERE kullanici_adi = $1', [ad]);
    let dogru = false;
    if (u) {
      dogru = adminSifresiMi(c.env, ad, sifre) || await c.env.sifre.dogrula(sifre, u.sifre_hash);
    }
    if (!dogru) {
      await say(c, `giris:${ad}`, 15 * DAKIKA);
      await say(c, `girisip:${c.ip}`, 15 * DAKIKA);
      throw hata(401, 'Kullanıcı adı veya şifre yanlış');
    }
    if (u.askida) throw hata(403, 'Hesabın askıya alındı. Yöneticiyle konuş.');
    await oturumAc(c, u.id);
    const tam = await c.db.get('SELECT * FROM users WHERE id = $1', [u.id]);
    return { user: benBilgisi(tam), limitler: planBilgi(tam.plan) };
  }],

  // Giriş linki: önce kime ait olduğuna bakılır (link harcanmaz), kişi "Evet" deyince POST ile kullanılır.
  // WhatsApp gibi uygulamaların link önizlemesi sadece sayfayı açar, linki harcamaz.
  ['GET', '/api/giris-linki/:token', async (c) => {
    await linkSiniri(c);
    const t = c.params.token;
    const r = girisLinkiGecerliMi(t) && await c.db.get(
      `SELECT u.ad, u.soyad, u.kullanici_adi, u.foto_id, u.askida FROM giris_linkleri g JOIN users u ON u.id = g.user_id
        WHERE g.id = $1 AND g.bitis > $2`,
      [await girisLinkiId(c.env, t), simdi()],
    );
    if (!r || r.askida) await linkHatasi(c);
    return {
      kisi: { ad: r.ad, soyad: r.soyad, kullanici_adi: r.kullanici_adi, foto_id: r.foto_id || null },
      ben: c.user ? { ad: c.user.ad, kullanici_adi: c.user.kullanici_adi } : null,
    };
  }],

  ['POST', '/api/giris-linki/:token', async (c) => {
    await linkSiniri(c);
    const t = c.params.token;
    // Silerek kullan: aynı link iki kez (aynı anda bile) çalışmaz
    const g = girisLinkiGecerliMi(t) && await c.db.get(
      'DELETE FROM giris_linkleri WHERE id = $1 AND bitis > $2 RETURNING user_id',
      [await girisLinkiId(c.env, t), simdi()],
    );
    if (!g) await linkHatasi(c);
    const u = await c.db.get('SELECT * FROM users WHERE id = $1', [g.user_id]);
    if (!u || u.askida) throw hata(403, 'Hesabın askıya alındı. Yöneticiyle konuş.');
    // Bu cihazda başka bir hesap açıksa onun oturumu kapanır
    if (c.user?.oturum_id) await c.db.run('DELETE FROM sessions WHERE id = $1', [c.user.oturum_id]);
    await oturumAc(c, u.id);
    return { user: benBilgisi(u), limitler: planBilgi(u.plan) };
  }],

  ['GET', '/api/kayit-linki/:token', async (c) => {
    await linkSiniri(c);
    if (!(await kayitLinkiBul(c, c.params.token))) await linkHatasi(c, KAYIT_KAPALI);
    return { ben: c.user ? { ad: c.user.ad, kullanici_adi: c.user.kullanici_adi } : null };
  }],

  ['POST', '/api/kayit-linki/:token', async (c) => {
    await linkSiniri(c);
    // Aynı ağdan (ör. okul Wi-Fi'si) saatte en fazla 20 yeni hesap; yanlış yazılan denemeler sayılmaz
    if (await sinirAsildiMi(c, `kayit:${c.ip}`, 20, 60 * DAKIKA)) throw hata(429, 'Bu ağdan bir saatte çok fazla hesap açıldı. Biraz sonra tekrar dene.');
    const t = c.params.token;
    if (!(await kayitLinkiBul(c, t))) await linkHatasi(c, KAYIT_KAPALI);
    const b = await c.body();
    const ad = metin(b.ad, SINIRLAR.isim, { alan: 'Ad' });
    const soyad = metin(b.soyad, SINIRLAR.isim, { bos: true, alan: 'Soyad' });
    const kadi = kullaniciAdiDogrula(b.kullanici_adi);
    const sifre = sifreDogrula(b.sifre);
    if (await c.db.get('SELECT 1 AS x FROM users WHERE kullanici_adi = $1', [kadi])) throw hata(409, 'Bu kullanıcı adı alınmış, başka bir tane dene');
    // Yer ayır (atomik): bu arada kapandıysa ya da dolduysa hesap açılmaz
    const l = await c.db.get(
      `UPDATE kayit_linkleri SET kullanilan = kullanilan + 1
        WHERE token = $1 AND acik = 1 AND (sinir IS NULL OR kullanilan < sinir) RETURNING id`,
      [t],
    );
    if (!l) await linkHatasi(c, KAYIT_KAPALI);
    let id;
    try {
      id = await hesapOlustur(c, { ad, soyad, kadi, sifre, plan: 'normal', kayitLinkId: l.id });
    } catch (err) {
      await c.db.run('UPDATE kayit_linkleri SET kullanilan = kullanilan - 1 WHERE id = $1', [l.id]);
      throw err;
    }
    await say(c, `kayit:${c.ip}`, 60 * DAKIKA);
    if (c.user?.oturum_id) await c.db.run('DELETE FROM sessions WHERE id = $1', [c.user.oturum_id]);
    await oturumAc(c, id);
    const u = await c.db.get('SELECT * FROM users WHERE id = $1', [id]);
    return { user: benBilgisi(u), limitler: planBilgi(u.plan) };
  }],

  ['POST', '/api/cikis', async (c) => {
    await oturumKapat(c);
    return { ok: true };
  }],

  ['PUT', '/api/ben', async (c) => {
    const u = girisGerekli(c);
    const b = await c.body();
    const ad = metin(b.ad, SINIRLAR.isim, { alan: 'Ad' });
    const soyad = metin(b.soyad, SINIRLAR.isim, { bos: true, alan: 'Soyad' });
    await c.db.run('UPDATE users SET ad = $1, soyad = $2 WHERE id = $3', [ad, soyad, u.id]);
    return { ok: true };
  }],

  ['PUT', '/api/ben/sifre', async (c) => {
    const u = girisGerekli(c);
    const b = await c.body();
    const eski = String(b.eski || '');
    const yeni = sifreDogrula(b.yeni);
    const dogru = adminSifresiMi(c.env, u.kullanici_adi, eski) || await c.env.sifre.dogrula(eski, u.sifre_hash);
    if (!dogru) throw hata(400, 'Mevcut şifre yanlış');
    if (u.admin && c.env.ayar.ADMIN_USERNAME) {
      throw hata(400, 'Yönetici şifresi ortam değişkeninden (ADMIN_PASSWORD) değiştirilir');
    }
    await c.db.run('UPDATE users SET sifre_hash = $1 WHERE id = $2', [await c.env.sifre.hashle(yeni), u.id]);
    // Diğer oturumları kapat
    await c.db.run('DELETE FROM sessions WHERE user_id = $1 AND id <> $2', [u.id, u.oturum_id]);
    return { ok: true };
  }],

  ['POST', '/api/ben/bilgi-goruldu', async (c) => {
    const u = girisGerekli(c);
    await c.db.run('UPDATE users SET bilgi_goruldu = 1 WHERE id = $1', [u.id]);
    return { ok: true };
  }],

  ['POST', '/api/ben/uyari-okundu', async (c) => {
    const u = girisGerekli(c);
    await c.db.run('UPDATE users SET uyari = NULL WHERE id = $1', [u.id]);
    return { ok: true };
  }],

  ['POST', '/api/sikayet', async (c) => {
    const u = girisGerekli(c);
    const b = await c.body();
    const tip = String(b.hedef_tipi || '');
    if (!['mesaj', 'test', 'paket', 'kullanici'].includes(tip)) throw hata(400, 'Geçersiz şikayet');
    const hedefId = metin(b.hedef_id, 64, { alan: 'Hedef' });
    const sebep = metin(b.sebep, 60, { alan: 'Sebep' });
    const aciklama = metin(b.aciklama, 300, { bos: true, alan: 'Açıklama' });
    // Hedefin sahibini bul (admin işlemleri için)
    let hedefUser = null;
    if (tip === 'test') hedefUser = (await c.db.get('SELECT user_id FROM tests WHERE id = $1', [hedefId]))?.user_id;
    else if (tip === 'kullanici') hedefUser = (await c.db.get('SELECT id FROM users WHERE id = $1', [hedefId]))?.id;
    else if (tip === 'mesaj') {
      hedefUser = (await c.db.get(
        `SELECT m.gonderen_id FROM messages m JOIN chat_members cm ON cm.chat_id = m.chat_id AND cm.user_id = $2
         WHERE m.id = $1 AND m.silindi_tarihi IS NULL`,
        [Number(hedefId) || 0, u.id],
      ))?.gonderen_id;
    }
    else if (tip === 'paket') hedefUser = (await c.db.get('SELECT user_id FROM sticker_packs WHERE id = $1', [hedefId]))?.user_id;
    if (!hedefUser) throw hata(404, 'Şikayet edilen içerik bulunamadı');
    const ayni = await c.db.get(
      `SELECT id FROM reports WHERE sikayet_eden_id = $1 AND hedef_tipi = $2 AND hedef_id = $3 AND durum = 'acik'`,
      [u.id, tip, hedefId],
    );
    if (ayni) return { ok: true };
    await c.db.run(
      `INSERT INTO reports (sikayet_eden_id, hedef_tipi, hedef_id, hedef_user_id, sebep, aciklama, durum, olusturma)
       VALUES ($1, $2, $3, $4, $5, $6, 'acik', $7)`,
      [u.id, tip, hedefId, hedefUser, sebep, aciklama, simdi()],
    );
    if (tip === 'mesaj') {
      // Şikayet edilen mesaj 30 gün saklanır
      await c.db.run('UPDATE messages SET sikayetli = 1 WHERE id = $1', [Number(hedefId)]);
    }
    return { ok: true };
  }],
];
