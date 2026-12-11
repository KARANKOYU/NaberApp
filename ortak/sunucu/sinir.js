import { hata, simdi, GUN } from './yardimci.js';

// Basit sabit pencereli istek sınırı (veritabanında tutulur; iki platformda aynı çalışır)
export async function sinirla(c, anahtar, limit, pencereMs, mesaj = 'Çok fazla istek. Biraz bekle.') {
  const p = Math.floor(simdi() / pencereMs);
  const k = `${anahtar}:${p}`;
  const r = await c.db.get(
    `INSERT INTO istek_sinir (anahtar, sayi, bitis) VALUES ($1, 1, $2)
     ON CONFLICT (anahtar) DO UPDATE SET sayi = istek_sinir.sayi + 1
     RETURNING sayi`,
    [k, (p + 1) * pencereMs],
  );
  if (r && r.sayi > limit) throw hata(429, mesaj);
}

// Sadece kontrol et, sayma (başarısız giriş denemeleri için)
export async function sinirAsildiMi(c, anahtar, limit, pencereMs) {
  const p = Math.floor(simdi() / pencereMs);
  const r = await c.db.get('SELECT sayi FROM istek_sinir WHERE anahtar = $1', [`${anahtar}:${p}`]);
  return !!r && r.sayi >= limit;
}

export async function say(c, anahtar, pencereMs) {
  const p = Math.floor(simdi() / pencereMs);
  await c.db.run(
    `INSERT INTO istek_sinir (anahtar, sayi, bitis) VALUES ($1, 1, $2)
     ON CONFLICT (anahtar) DO UPDATE SET sayi = istek_sinir.sayi + 1`,
    [`${anahtar}:${p}`, (p + 1) * pencereMs],
  );
}

// Günlük sayaçlar (Türkiye günü, 00:00'da sıfırlanır): plan hakları ve servis kullanımı
const TR_FARK = 3 * 60 * 60 * 1000;
const gunNo = (t = simdi()) => Math.floor((t + TR_FARK) / GUN);

export async function gunlukOku(c, ad) {
  const r = await c.db.get('SELECT sayi FROM istek_sinir WHERE anahtar = $1', [`gun:${ad}:${gunNo()}`]);
  return r ? Number(r.sayi) : 0;
}

export async function gunlukEkle(c, ad, n = 1) {
  const g = gunNo();
  await c.db.run(
    `INSERT INTO istek_sinir (anahtar, sayi, bitis) VALUES ($1, $2, $3)
     ON CONFLICT (anahtar) DO UPDATE SET sayi = istek_sinir.sayi + $2`,
    [`gun:${ad}:${g}`, n, (g + 1) * GUN - TR_FARK],
  );
}
