// Kumru 2: tarihli mesaj aracı, fotoğraf, markdown; sohbette tarihli mesaj ve WhatsApp biçimleri.
// node kumru2.cjs <adres> <admin-şifresi>   (mockllm.cjs çalışırken; ekran görüntüleri cikti/kumru2)
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://127.0.0.1:4000';
const ADMIN = process.argv[3] || 'admin123';
const OUT = __dirname + '/cikti/kumru2';
require('fs').mkdirSync(OUT, { recursive: true });
const ek = Date.now().toString(36).slice(-4);
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFWEXHbQSACj/P8Fu7N9hAAAAAElFTkSuQmCC';
let hata = 0;
const ok = (k, ad, v) => { if (k) console.log('  ✓', ad); else { hata++; console.log('  ✗', ad, v !== undefined ? JSON.stringify(v).slice(0, 300) : ''); } };

class Ist {
  constructor() { this.cerez = ''; }
  async r(yol, method = 'GET', body) {
    const res = await fetch(BASE + yol, { method, headers: { 'x-naber': '1', cookie: this.cerez, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    for (const c of res.headers.getSetCookie?.() || []) { const m = c.match(/^oturum=([^;]*)/); if (m) this.cerez = `oturum=${m[1]}`; }
    return { durum: res.status, v: await res.json().catch(() => ({})) };
  }
  get(y) { return this.r(y); }
  post(y, b) { return this.r(y, 'POST', b || {}); }
}

(async () => {
  const admin = new Ist();
  await admin.post('/api/giris', { kullanici_adi: 'admin', sifre: ADMIN });
  const kullanici = async (ad, plan) => {
    const kadi = `${ad.toLowerCase()}${ek}`;
    const r = await admin.post('/api/admin/kullanicilar', { kullanici_adi: kadi, ad, sifre: 'sifre123', plan });
    if (r.durum !== 200) throw new Error(JSON.stringify(r.v));
    const i = new Ist(); i.kadi = kadi;
    await i.post('/api/giris', { kullanici_adi: kadi, sifre: 'sifre123' });
    i.u = (await i.get('/api/ben')).v.user;
    return i;
  };
  const deniz = await kullanici('Deniz', 'kral');
  const ali = await kullanici('Ali', 'normal');
  await deniz.post('/api/arkadaslar/istek', { kod: ali.u.arkadas_kodu });
  await ali.post('/api/arkadaslar/istek', { kod: deniz.u.arkadas_kodu });
  const sohbet = (await deniz.post('/api/sohbetler/birebir', { user_id: ali.u.id })).v.id;

  console.log('# API: Kumru tarihli mesaj taslağı');
  let r = await deniz.post('/api/ai/sohbet', { mesajlar: [{ rol: 'ben', metin: "Ali'ye yarın 9'da zamanla" }] });
  const a = r.v.eylem || {};
  ok(r.durum === 200 && a.tur === 'zamanla', 'araç çağrısı eyleme döndü', r.v);
  ok(a.sohbet_id === sohbet, '"Ali" doğru sohbete eşlendi', a);
  ok(a.zaman > Date.now() + 60000 && a.zaman < Date.now() + 2 * 86400000, 'zaman yarın', a.zaman);
  ok(new Date(a.zaman).getUTCHours() === 6, 'Türkiye 09:00 = UTC 06:00', new Date(a.zaman).toISOString());
  ok(a.metin === 'İyi ki doğdun! 🎂' && r.v.cevap, 'mesaj metni ve cevap var', r.v);
  ok(a.secenekler?.some((s) => s.id === sohbet && s.ad === 'Ali'), 'seçeneklerde sohbet var', a.secenekler);
  r = await deniz.get(`/api/sohbetler/${sohbet}/planli`);
  ok(r.v.planli.length === 0, 'onaysız hiçbir şey zamanlanmadı', r.v);
  r = await deniz.post('/api/ai/sohbet', { mesajlar: [{ rol: 'ben', metin: 'zamanla kime:Olmayankisi' }] });
  ok(r.v.eylem && r.v.eylem.sohbet_id === null, 'bulunamayan kişi: sohbet seçilmedi', r.v.eylem);

  console.log('# API: fotoğraf ve markdown');
  r = await deniz.post('/api/ai/sohbet', { mesajlar: [{ rol: 'ben', metin: 'bu ne', gorsel: `data:image/png;base64,${PNG}` }] });
  ok(r.durum === 200 && /kırmızı/.test(r.v.cevap), 'fotoğraf modele gitti', r.v);
  ok(/qwen/.test(r.v.cevap), 'fotoğrafta görsel model seçildi', r.v.cevap);
  r = await deniz.post('/api/ai/sohbet', { mesajlar: [{ rol: 'ben', metin: 'bu ne', gorsel: 'data:image/gif;base64,AAAA' }] });
  ok(r.durum === 400, 'geçersiz fotoğraf reddedildi', r);
  r = await deniz.post('/api/ai/sohbet', { mesajlar: [{ rol: 'ben', metin: 'liste ver' }] });
  ok(/\*\*Normal\*\*/.test(r.v.cevap), 'markdown cevap olduğu gibi geldi', r.v);

  console.log('# Arayüz');
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await c.route(/fonts\.(googleapis|gstatic)\.com/, (x) => x.fulfill({ contentType: 'text/css', body: '' }));
  await c.addCookies([{ name: 'oturum', value: deniz.cerez.split('=')[1], url: BASE }]);
  const p = await c.newPage();
  const sayfaHatalari = [];
  p.on('pageerror', (e) => sayfaHatalari.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') sayfaHatalari.push(m.text()); });

  await p.goto(BASE + '/kumru');
  await p.fill('#soru', "Ali'ye yarın 9'da zamanla");
  await p.keyboard.press('Enter');
  await p.waitForSelector('form.eylem-kart');
  ok(await p.$eval('form.eylem-kart select', (x) => x.value) === sohbet, 'kartta sohbet seçili');
  ok(await p.$eval('form.eylem-kart textarea', (x) => x.value) === 'İyi ki doğdun! 🎂', 'kartta mesaj dolu');
  ok(/T09:00$/.test(await p.$eval('form.eylem-kart input[name=zaman]', (x) => x.value)), 'kartta saat 09:00');
  await p.screenshot({ path: `${OUT}/1-kart.png` });
  await p.click('form.eylem-kart button:not([type=button])');
  await p.waitForSelector('.eylem-kart.tamam');
  r = await deniz.get(`/api/sohbetler/${sohbet}/planli`);
  ok(r.v.planli.length === 1 && r.v.planli[0].ozet.includes('İyi ki doğdun'), 'onaylayınca zamanlandı', r.v);

  await p.fill('#soru', 'liste ver');
  await p.keyboard.press('Enter');
  await p.waitForSelector('.kumru-cevap .md-tablo');
  ok(await p.locator('.kumru-cevap').last().locator('ul li').count() === 2, 'markdown listesi çizildi');
  ok(await p.locator('.kumru-cevap').last().locator('b', { hasText: 'Normal' }).count() === 1, 'kalın yazı çizildi');
  ok(!(await p.locator('.kumru-cevap').last().textContent()).includes('**'), 'yıldızlar görünmüyor');

  const [fc] = await Promise.all([p.waitForEvent('filechooser'), (async () => { await p.click('#atac'); await p.click('dialog [data-k=galeri]'); })()]);
  await fc.setFiles({ name: 'f.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') });
  await p.waitForSelector('#foto-onizleme:not(.gizli) img');
  await p.fill('#soru', 'bu ne');
  await p.keyboard.press('Enter');
  await p.waitForSelector('.balon.ben img.kumru-foto');
  await p.waitForFunction(() => /kırmızı/.test([...document.querySelectorAll('.kumru-cevap')].pop()?.textContent || ''));
  ok(true, 'fotoğraf gönderildi, Kumru cevapladı');
  await p.screenshot({ path: `${OUT}/2-kumru.png`, fullPage: true });
  await p.reload();
  await p.waitForSelector('.balon.ben img.kumru-foto');
  ok(await p.locator('.eylem-kart.tamam').count() === 1, 'yenileyince kart ve fotoğraf duruyor');

  console.log('# Sohbet: tarihli mesaj ve biçimler');
  await p.goto(`${BASE}/naberapp/s/${sohbet}`);
  await p.waitForSelector('[data-planli-ac]:not(.gizli)');
  ok((await p.textContent('[data-planli-ac]')).includes('1 tarihli mesaj'), 'çubukta 1 tarihli mesaj');
  await p.click('[data-ekler]');
  await p.click('dialog .ek-oge[data-cip=zamanla]');
  await p.fill('dialog [name=metin]', 'Unutma: maç 20:00');
  await p.click('dialog [data-z] >> nth=0');
  await p.screenshot({ path: `${OUT}/3-zamanla.png` });
  await p.click('dialog form button:not([type=button])');
  await p.waitForFunction(() => document.querySelector('[data-planli-ac]')?.textContent.includes('2 tarihli mesaj'));
  ok(true, 'ataçtan zamanlandı, çubuk 2');
  await p.click('[data-planli-ac]');
  await p.waitForSelector('dialog [data-pl-sil]');
  ok(await p.locator('dialog .planli-oge').count() === 2, 'listede 2 mesaj');
  await p.screenshot({ path: `${OUT}/4-liste.png` });
  await p.click('dialog [data-pl-sil] >> nth=0');
  await p.waitForFunction(() => document.querySelectorAll('dialog .planli-oge').length === 1);
  ok((await p.textContent('[data-planli-ac]')).includes('1 tarihli mesaj'), 'iptal edince çubuk 1');
  await p.keyboard.press('Escape');

  await p.fill('[data-girdi]', '*kalın* _italik_ ~çizik~ `kod` dosya_adi_bu.txt');
  await p.keyboard.press('Enter');
  await p.waitForSelector('.mesaj.giden .mesaj-metin b');
  const html = await p.locator('.mesaj.giden .mesaj-metin').last().innerHTML();
  ok(/<b>kalın<\/b>/.test(html) && /<i>italik<\/i>/.test(html) && /<s>çizik<\/s>/.test(html) && /<code>kod<\/code>/.test(html), 'WhatsApp biçimleri', html);
  ok(html.includes('dosya_adi_bu.txt'), 'kelime içindeki alt çizgi bozulmadı', html);
  await p.screenshot({ path: `${OUT}/5-sohbet.png` });

  ok(!sayfaHatalari.length, 'sayfa hatası yok', sayfaHatalari);
  await b.close();
  console.log(hata ? `\n${hata} HATA` : '\nHEPSİ GEÇTİ');
  process.exit(hata ? 1 : 0);
})().catch((e) => { console.error('TEST HATASI', e.message); process.exit(1); });
