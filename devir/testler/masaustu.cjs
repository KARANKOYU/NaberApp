// Bilgisayar düzeni (WhatsApp Web gibi iki panel) ve yukarı açılan ataç menüsü.
// node masaustu.cjs http://127.0.0.1:4000 <admin-şifresi>
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://127.0.0.1:4000';
const ADMIN = process.argv[3] || 'admin123';
const OUT = __dirname + '/cikti/masaustu';
require('fs').mkdirSync(OUT, { recursive: true });
const ek = Date.now().toString(36).slice(-4);
let hata = 0;
const ok = (k, ad, v) => { if (k) console.log('  ✓', ad); else { hata++; console.log('  ✗', ad, v !== undefined ? JSON.stringify(v).slice(0, 300) : ''); } };

class Ist {
  constructor() { this.cerez = ''; }
  async istek(method, yol, body) {
    const res = await fetch(BASE + yol, { method, headers: { 'x-naber': '1', cookie: this.cerez, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    for (const c of res.headers.getSetCookie?.() || []) { const m = c.match(/^oturum=([^;]*)/); if (m) this.cerez = `oturum=${m[1]}`; }
    return { durum: res.status, v: await res.json().catch(() => ({})) };
  }
  get(y) { return this.istek('GET', y); }
  post(y, b) { return this.istek('POST', y, b); }
}

(async () => {
  // Hazırlık: iki arkadaş ve aralarında bir sohbet
  const admin = new Ist();
  await admin.post('/api/giris', { kullanici_adi: 'admin', sifre: ADMIN });
  const kisi = async (ad) => {
    const kadi = `${ad.toLowerCase()}${ek}`;
    const r = await admin.post('/api/admin/kullanicilar', { kullanici_adi: kadi, ad, soyad: 'Test', sifre: 'sifre123', plan: 'premium' });
    const i = new Ist();
    await i.post('/api/giris', { kullanici_adi: kadi, sifre: 'sifre123' });
    return { id: r.v.id, kadi, ad, i, kod: (await i.get('/api/ben')).v.user.arkadas_kodu };
  };
  const a = await kisi('Deniz');
  const b = await kisi('Ece');
  await a.i.post('/api/arkadaslar/istek', { kod: b.kod });
  const gelen = (await b.i.get('/api/arkadaslar')).v.gelen[0];
  await b.i.post(`/api/arkadaslar/istek/${gelen.id}`, { islem: 'kabul' });
  const sohbet = (await a.i.post('/api/sohbetler/birebir', { user_id: b.id })).v.id;
  const m = await b.i.post(`/api/sohbetler/${sohbet}/mesajlar`, { tip: 'metin', metin: 'Selam Deniz, bilgisayardan bakıyorum' });
  ok(sohbet && m.durum === 200, 'hazırlık: iki arkadaş ve bir sohbet', m.v);

  const tarayici = await chromium.launch();
  const sayfaHatalari = [];
  const baglam = await tarayici.newContext({ viewport: { width: 1366, height: 768 } });
  await baglam.addCookies([{ name: 'oturum', value: a.i.cerez.split('=')[1], url: BASE }]);
  const p = await baglam.newPage();
  p.on('pageerror', (e) => sayfaHatalari.push(e.message));
  const kutu = (s) => p.locator(s).first().boundingBox();

  console.log('# Bilgisayar: iki panel');
  await p.goto(`${BASE}/naberapp`);
  await p.waitForSelector('#yan .sohbet-satir');
  ok(await p.isVisible('#yan') && await p.isVisible('#app .bos-panel'), 'solda liste, sağda "bir sohbet seç" paneli');
  const ray = await kutu('#altmenu');
  ok(ray && ray.x === 0 && ray.width < 100 && ray.height > 700, 'menü sol kenarda dikey', ray);
  await p.screenshot({ path: `${OUT}/1-liste.png` });

  await p.evaluate(() => { document.querySelector('#yan .naber-liste').dataset.isaret = 'ilk'; });
  await p.click(`#yan [data-sohbet="${sohbet}"]`);
  await p.waitForSelector('#app .sohbet-ekran .balon2');
  ok(new URL(p.url()).pathname === `/naberapp/s/${sohbet}`, 'sohbete basınca adres değişti');
  ok(await p.isVisible('#yan .sohbet-satir') && await p.getAttribute(`#yan [data-sohbet="${sohbet}"]`, 'aria-current') === 'true', 'liste yerinde, açık sohbet vurgulu');
  ok(await p.evaluate(() => document.querySelector('#yan .naber-liste')?.dataset.isaret === 'ilk'), 'liste yeniden çizilmedi (aynı panel)');
  ok(!(await p.isVisible('.sohbet-ust > .geri')), 'sohbet başlığında geri oku yok');
  const liste = await kutu('#yan');
  const sohbetKutu = await kutu('#app .sohbet-ekran');
  ok(sohbetKutu.x >= liste.x + liste.width - 1 && sohbetKutu.width > 600, 'sohbet listenin sağında, geniş', { liste, sohbetKutu });
  await p.screenshot({ path: `${OUT}/2-sohbet.png` });

  // Ataç: düğmenin üstünde açılan menü
  await p.click('[data-ekler]');
  await p.waitForSelector('.acilir.yukari');
  const atac = await kutu('[data-ekler]');
  const menu = await kutu('.acilir.yukari');
  ok(menu.y + menu.height <= atac.y && menu.x >= 0 && menu.x + menu.width <= 1366, 'ataç menüsü düğmenin üstünde açıldı', { atac, menu });
  ok((await p.textContent('.acilir.yukari')).includes('Anket'), 'menüde Anket var');
  await p.screenshot({ path: `${OUT}/3-atac.png` });
  await p.keyboard.press('Escape');
  ok(!(await p.isVisible('.acilir')), 'Escape menüyü kapattı');

  // Yeni sohbet ekranı sol panelde açılır, sağdaki sohbet kapanmaz
  await p.click('#yan [data-yeni-sohbet]');
  await p.waitForSelector('#yan [data-kod-ekle]');
  ok(new URL(p.url()).pathname === `/naberapp/s/${sohbet}` && await p.isVisible('#app .sohbet-ekran'), 'yeni sohbet ekranı solda, sağdaki sohbet açık');
  await p.click('#yan .ust-bar a.ust-btn');
  await p.waitForSelector('#yan [data-filtreler]:not(.gizli)');
  ok(await p.isVisible('#app .sohbet-ekran'), 'geri: liste döndü, sohbet hâlâ açık');

  // Kumru sağ panelde
  await p.goto(`${BASE}/kumru`);
  await p.waitForSelector('#yan .sohbet-satir');
  ok(await p.isVisible('#yan') && (await kutu('#app')).x > 400, 'Kumru sağ panelde, liste solda');
  await p.screenshot({ path: `${OUT}/4-kumru.png` });

  // Testler: tek panel, ortada okunur genişlikte
  await p.click('#altmenu a[href="/testler"]');
  await p.waitForURL(/\/testler$/);
  await p.waitForTimeout(500);
  ok(!(await p.isVisible('#yan')), 'testlerde sol liste yok');
  const ic = await kutu('#app > *');
  ok(ic.width <= 761 && ic.x > 64, 'testler ortada, en fazla 760 px', ic);
  await p.screenshot({ path: `${OUT}/5-testler.png` });

  // Telefona küçülünce eski düzen
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto(`${BASE}/naberapp/s/${sohbet}`);
  await p.waitForSelector('.sohbet-ekran .balon2');
  ok(!(await p.isVisible('#yan')) && await p.isVisible('.sohbet-ust > .geri') && !(await p.isVisible('#altmenu')), 'telefonda sohbet tam ekran, geri oku var');
  await p.click('[data-ekler]');
  await p.waitForSelector('.acilir.yukari');
  const atac2 = await kutu('[data-ekler]');
  const menu2 = await kutu('.acilir.yukari');
  ok(menu2.y + menu2.height <= atac2.y && menu2.x >= 0 && menu2.x + menu2.width <= 390, 'telefonda ataç menüsü yukarı açıldı, ekrandan taşmadı', { atac2, menu2 });
  await p.screenshot({ path: `${OUT}/6-telefon-atac.png` });
  await p.keyboard.press('Escape');
  await p.goto(`${BASE}/naberapp`);
  await p.waitForSelector('.sohbet-satir');
  await p.screenshot({ path: `${OUT}/7-telefon-liste.png` });

  ok(!sayfaHatalari.length, 'sayfa hatası yok', sayfaHatalari);
  await tarayici.close();
  console.log(hata ? `\n${hata} HATA` : '\nHEPSİ GEÇTİ');
  process.exit(hata ? 1 : 0);
})().catch((e) => { console.error('TEST HATASI', e.message); process.exit(1); });
