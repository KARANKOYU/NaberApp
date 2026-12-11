import { hata, simdi } from './yardimci.js';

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
