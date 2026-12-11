// Ortak API çekirdeği. Her iki versiyon da (vps: Express, ucretsiz: Pages Functions)
// gelen isteği Web standardı Request olarak buraya verir, buradan Response alır.
//
// env sözleşmesi (adaptörler sağlar):
//   env.platform      'vps' | 'cloudflare'
//   env.ayar          ortam değişkenleri (ADMIN_USERNAME, ADMIN_PASSWORD, SESSION_SECRET, ...)
//   env.db            ana veritabanı  { all(sql, params), get(sql, params), run(sql, params), batch([{sql, params}]) }
//   env.dosyaDb       dosya veritabanı (aynı arayüz; D1'de ayrı veritabanı, PG'de aynı veritabanı)
//   env.sifre         { hashle(sifre), dogrula(sifre, hash) }
//   env.istatistik()  platforma özel depolama/kota bilgisi
//   env.ikili(v)      veritabanından gelen BLOB değerini Uint8Array'e çevirir
// SQL'ler $1, $2 ... parametreleriyle yazılır (D1 adaptörü bunları ?1, ?2'ye çevirir).

import { HttpHata, json, hata } from './yardimci.js';
import { kullaniciGetir, adminHazirla } from './oturum.js';
import { rotalar as hesapRotalari } from './rotalar/hesap.js';
import { rotalar as testRotalari } from './rotalar/testler.js';
import { rotalar as dosyaRotalari } from './rotalar/dosya.js';
import { rotalar as adminRotalari } from './rotalar/admin.js';
import { rotalar as aiRotalari } from './rotalar/ai.js';
import { rotalar as sohbetRotalari } from './rotalar/sohbet.js';

export { gunlukTemizlik, sikGorev } from './temizlik.js';
export { ogSayfasi } from './og.js';
export { adminHazirla };

const TUM_ROTALAR = [
  ...hesapRotalari,
  ...testRotalari,
  ...dosyaRotalari,
  ...adminRotalari,
  ...aiRotalari,
  ...sohbetRotalari,
].map(([yontem, yol, isleyici]) => {
  const adlar = [];
  const desen = new RegExp(
    '^' + yol.replace(/:([a-zA-Z_]+)/g, (_, ad) => { adlar.push(ad); return '([^/]+)'; }) + '/?$',
  );
  return { yontem, desen, adlar, isleyici };
});

export async function handle(request, env, ctx = {}) {
  const url = new URL(request.url);
  const c = {
    req: request,
    env,
    db: env.db,
    fdb: env.dosyaDb,
    url,
    params: {},
    user: null,
    ip: request.headers.get('cf-connecting-ip') || ctx.ip || '0.0.0.0',
    guvenli: url.protocol === 'https:',
    cerezler: [],
    ctx,
    async body() {
      try { return await request.json(); } catch { throw hata(400, 'Geçersiz istek gövdesi'); }
    },
  };

  try {
    // CSRF koruması: durum değiştiren isteklerde özel başlık zorunlu
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method) && request.headers.get('x-naber') !== '1') {
      throw hata(403, 'Geçersiz istek');
    }
    let eslesen = null;
    let yolVar = false;
    const yontem = request.method === 'HEAD' ? 'GET' : request.method;
    for (const r of TUM_ROTALAR) {
      const m = url.pathname.match(r.desen);
      if (!m) continue;
      yolVar = true;
      if (r.yontem !== yontem) continue;
      eslesen = r;
      r.adlar.forEach((ad, i) => { c.params[ad] = decodeURIComponent(m[i + 1]); });
      break;
    }
    if (!eslesen) throw hata(yolVar ? 405 : 404, 'Bulunamadı');

    await adminHazirla(env);
    c.user = await kullaniciGetir(c);

    let sonuc = await eslesen.isleyici(c);
    if (!(sonuc instanceof Response)) sonuc = json(sonuc ?? { ok: true });
    if (request.method === 'HEAD') sonuc = new Response(null, { status: sonuc.status, headers: sonuc.headers });
    return cerezEkle(sonuc, c.cerezler);
  } catch (e) {
    if (e instanceof HttpHata) {
      return cerezEkle(json({ hata: e.message, ...(e.ek || {}) }, e.durum), c.cerezler);
    }
    console.error('API hatası', e);
    return json({ hata: 'Sunucu hatası' }, 500);
  }
}

function cerezEkle(res, cerezler) {
  if (!cerezler.length) return res;
  const h = new Headers(res.headers);
  for (const c of cerezler) h.append('set-cookie', c);
  return new Response(res.body, { status: res.status, headers: h });
}
