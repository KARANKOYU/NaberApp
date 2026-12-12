// Günlük temizlik: vps'te node-cron, ucretsiz'de Cloudflare Cron Trigger çağırır.
import { simdi, GUN } from './yardimci.js';
import { testDosyalari, dosyalariSil, yerTutucular } from './rotalar/testler.js';
import { sohbetTemizligi, planliTeslim } from './rotalar/sohbet.js';

// Sık çalışan görev (vps: dakikada bir, Cloudflare: 5 dakikada bir): zamanı gelen zamanlanmış mesajlar
export async function sikGorev(env) {
  return { planli: await planliTeslim(env, Date.now(), { zorla: true }) };
}

export async function gunlukTemizlik(env) {
  const db = env.db;
  const fdb = env.dosyaDb;
  const now = simdi();
  const rapor = {};

  // 1) Süresi dolan testler (sorular, cevaplar ve tepkiler cascade ile silinir)
  let testSayisi = 0;
  for (;;) {
    const ids = (await db.all('SELECT id FROM tests WHERE expires_at < $1 LIMIT 50', [now])).map((r) => r.id);
    if (!ids.length) break;
    const dosyalar = await testDosyalari(db, ids);
    await db.run(`DELETE FROM tests WHERE id IN (${yerTutucular(ids.length)})`, ids);
    await dosyalariSil(fdb, dosyalar);
    testSayisi += ids.length;
  }
  rapor.test = testSayisi;

  // 2) Süresi dolan dosyalar (mesaj dosyaları 30 gün, yetim yüklemeler 1 gün)
  rapor.dosya = (await fdb.run('DELETE FROM files WHERE silinme_tarihi IS NOT NULL AND silinme_tarihi < $1', [now])).changes;

  // 3) Eski oturumlar ve sayaçlar
  await db.run('DELETE FROM sessions WHERE bitis < $1', [now]);
  await db.run('DELETE FROM giris_linkleri WHERE bitis < $1', [now]);
  await db.run('DELETE FROM istek_sinir WHERE bitis < $1', [now]);
  await db.run("DELETE FROM reports WHERE durum = 'kapali' AND olusturma < $1", [now - 90 * GUN]);

  // 4) NaberApp: kaybolan mesajlar, 30 günlük anketler, silinen mesaj içerikleri
  Object.assign(rapor, await sohbetTemizligi(env, now));

  // 5) Sonraki aşamaların temizlikleri
  for (const f of ekTemizlikler) Object.assign(rapor, await f(env, now));

  return rapor;
}

// v3 modülleri buraya kendi temizlik fonksiyonlarını ekler
export const ekTemizlikler = [];
