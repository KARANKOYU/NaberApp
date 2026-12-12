// v2 NaberApp arayüz testi (iki kullanıcı, ekran görüntüleri cikti/ui2'ye): node ui2.cjs <adres> <admin-şifresi>
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://127.0.0.1:4000';
const ADMIN = process.argv[3] || 'admin123';
const OUT = process.argv[4] || __dirname + '/cikti/ui2';
require('fs').mkdirSync(OUT, { recursive: true });
const ek = Date.now().toString(36).slice(-4);
(async () => {
  const b = await chromium.launch();
  const hatalar = []; global.__hatalar = hatalar;
  async function ctx(ad) {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    await c.route(/giphy\.com/, (r) => r.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFWEXHbQSACj/P8Fu7N9hAAAAAElFTkSuQmCC', 'base64') }));
    await c.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ contentType: 'text/css', body: '' }));
    const p = await c.newPage();
    p.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('ERR_INTERNET_DISCONNECTED')) hatalar.push(`${ad}: ${m.text()}`); });
    p.on('pageerror', (e) => hatalar.push(`${ad} pageerror: ${e.message}`));
    return p;
  }
  // API ile kullanıcıları hazırla
  const api = async (cerez, yol, body, method = 'POST') => {
    const r = await fetch(BASE + yol, { method, headers: { 'x-naber': '1', 'content-type': 'application/json', cookie: cerez }, body: body ? JSON.stringify(body) : undefined });
    const sc = r.headers.getSetCookie().find((x) => x.startsWith('oturum='));
    return { v: await r.json(), cerez: sc ? sc.split(';')[0] : cerez };
  };
  let adm = (await api('', '/api/giris', { kullanici_adi: 'admin', sifre: ADMIN })).cerez;
  const kadi = { ali: `ali${ek}`, ayse: `ayse${ek}` };
  await api(adm, '/api/admin/kullanicilar', { kullanici_adi: kadi.ali, ad: 'Ali', soyad: 'Kaya', sifre: 'sifre123', plan: 'normal' });
  await api(adm, '/api/admin/kullanicilar', { kullanici_adi: kadi.ayse, ad: 'Ayşe', soyad: 'Yıldız', sifre: 'sifre123', plan: 'kral' });
  const giris = async (p, k) => {
    await p.goto(BASE + '/giris');
    await p.fill('input[name=kullanici_adi]', k);
    await p.fill('input[name=sifre]', 'sifre123');
    await p.click('button[type=submit]');
    // Girişte karşılama penceresi yok; uygulama Sohbetler'de açılır
    await p.waitForSelector('.sohbet-listesi');
  };
  // Ataç menüsünden bir ek seç (Galeri/Belge/Anket/GIF)
  // Ataç menüsü düğmenin üstünde açılır (.acilir.yukari)
  const EK_AD = { foto: 'Fotoğraf', kamera: 'Kamera', dosya: 'Belge', anket: 'Anket', gif: 'GIF', zamanla: 'Tarihli mesaj' };
  const ekSec = async (p, k) => { await p.click('[data-ekler]'); await p.click(`.acilir.yukari [role=menuitem]:has-text("${EK_AD[k]}")`); };
  const pa = await ctx('ali');
  const pb = await ctx('ayse');
  global.__sayfalar = [pa, pb];
  await giris(pa, kadi.ali);
  await giris(pb, kadi.ayse);

  // Ali: NaberApp → Arkadaşlar → Ayşe'nin kodunu ekle
  const ayseKod = (await (await pb.request.get(BASE + '/api/ben')).json()).user.arkadas_kodu;
  await pa.click('#altmenu a[href="/naberapp"]');
  await pa.waitForSelector('.sohbet-listesi');
  await pa.screenshot({ path: `${OUT}/n1-liste.png` });
  await pa.click('[data-yeni-sohbet]');
  await pa.waitForSelector('[data-kod-ekle]');
  await pa.fill('[data-kod-ekle] input', ayseKod);
  await pa.click('[data-kod-ekle] button');
  await pa.waitForTimeout(500);
  await pa.screenshot({ path: `${OUT}/n2-arkadaslar.png` });

  // Ayşe: istek rozetini görsün (yoklama), kabul etsin
  await pb.goto(BASE + '/naberapp?sekme=istekler');
  await pb.waitForSelector('[data-islem=kabul]');
  await pb.screenshot({ path: `${OUT}/n3-istekler.png` });
  await pb.click('[data-islem=kabul]');
  await pb.waitForTimeout(400);

  // Ali: arkadaşlar → Ayşe'ye tıkla → sohbet
  await pa.goto(BASE + '/naberapp?sekme=arkadaslar');
  await pa.waitForSelector('[data-arkadas]');
  await pa.click('[data-arkadas]');
  await pa.waitForSelector('.sohbet-ekran [data-girdi]');
  await pa.fill('[data-girdi]', 'Selam Ayşe! Naber? https://ornek.com');
  await pa.keyboard.press('Enter');
  await pa.waitForSelector('.mesaj.giden .tik:not(.bekliyor)');
  const sohbetUrl = pa.url();

  // Ayşe: listede okunmamış görsün (15 sn yoklama yerine sayfayı aç)
  await pb.goto(BASE + '/naberapp');
  await pb.waitForSelector('.sohbet-satir.okunmamis:not([href$="/genel"])', { timeout: 20000 });
  await pb.screenshot({ path: `${OUT}/n4-ayse-liste.png` });
  await pb.click('.sohbet-satir.okunmamis:not([href$="/genel"])');
  await pb.waitForSelector('.mesaj.gelen');
  // Ayşe tepki ve yanıt
  await pb.click('.mesaj.gelen .mesaj-alt');
  await pb.waitForSelector('dialog.modal .tepki-sec');
  await pb.screenshot({ path: `${OUT}/n5-menu.png` });
  await pb.click('dialog.modal .tepki-sec button >> nth=1');
  await pb.waitForSelector('.tepki-cip2');
  await pb.click('.mesaj.gelen .mesaj-alt');
  await pb.click('dialog.modal [data-x=yanitla]');
  await pb.fill('[data-girdi]', 'İyiyim, sen nasılsın?');
  await pb.keyboard.press('Enter');
  await pb.waitForSelector('.mesaj.giden .alinti');
  // Ayşe anket
  await ekSec(pb, 'anket');
  await pb.fill('dialog [data-soru]', 'Akşam ne yapalım?');
  const sec = await pb.$$('dialog [data-secenekler] input');
  await sec[0].fill('Sinema'); await sec[1].fill('Yürüyüş');
  await pb.click('dialog [data-olustur]');
  await pb.waitForSelector('.mesaj.giden .anket');

  // Ali: 4 sn içinde yanıt, tepki ve anket gelsin, okundu işaretlensin
  await pa.waitForSelector('.mesaj.gelen .alinti', { timeout: 12000 });
  await pa.waitForSelector('.tepki-cip2', { timeout: 12000 });
  await pa.waitForSelector('.mesaj.gelen .anket', { timeout: 12000 });
  await pa.click('.mesaj.gelen .anket [data-oy="0"]');
  await pa.waitForSelector('.mesaj.gelen .anket-secenek.secili');
  await pa.waitForSelector('.tik.okundu', { timeout: 12000 });
  // Ali GIF gönder
  await ekSec(pa, 'gif');
  await pa.waitForSelector('dialog .gif-sec');
  await pa.screenshot({ path: `${OUT}/n6-gif.png` });
  await pa.click('dialog .gif-sec >> nth=0');
  await pa.waitForSelector('.mesaj.giden .gif-kutu');
  // Ali fotoğraf gönder (yapıştırma yolu yerine dosya seçimi)
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFWEXHbQSACj/P8Fu7N9hAAAAAElFTkSuQmCC', 'base64');
  const [fc] = await Promise.all([pa.waitForEvent('filechooser'), ekSec(pa, 'foto')]);
  await fc.setFiles({ name: 'foto.png', mimeType: 'image/png', buffer: png });
  await pa.waitForSelector('dialog [data-gonder]');
  await pa.fill('dialog [data-aciklama]', 'Bak buna');
  await pa.click('dialog [data-gonder]');
  await pa.waitForSelector('.mesaj.giden .medya-kutu img', { timeout: 10000 });
  // Normal kullanıcı dosya: Premium kartı
  await ekSec(pa, 'dosya');
  await pa.waitForSelector('dialog .premium-kart');
  await pa.click('dialog [data-kapat]');
  await pa.waitForTimeout(300);
  await pa.screenshot({ path: `${OUT}/n7-ali-sohbet.png` });

  // Ayşe: fotoğrafı ve GIF'i görsün; tek gösterimlik gönder
  await pb.waitForSelector('.mesaj.gelen .medya-kutu img', { timeout: 12000 });
  await pb.waitForSelector('.mesaj.gelen .gif-kutu', { timeout: 12000 });
  const [fc2] = await Promise.all([pb.waitForEvent('filechooser'), ekSec(pb, 'foto')]);
  await fc2.setFiles({ name: 'gizli.png', mimeType: 'image/png', buffer: png });
  await pb.check('dialog [data-tek]');
  await pb.click('dialog [data-gonder]');
  await pb.waitForSelector('.mesaj.giden .tek-kart');
  await pb.screenshot({ path: `${OUT}/n8-ayse-sohbet.png` });
  // Ali tek gösterimliği açmaya çalışsın: web'de APK uyarısı
  await pa.waitForSelector('.mesaj.gelen .tek-kart', { timeout: 12000 });
  await pa.click('.mesaj.gelen .tek-kart');
  await pa.waitForSelector('dialog .premium-kart');
  await pa.screenshot({ path: `${OUT}/n9-tek-web.png` });
  await pa.click('dialog [data-kapat]');

  // Ali: mesajını düzenle, sonra herkesten sil
  const ilk = pa.locator('.mesaj.giden').first();
  await ilk.locator('.mesaj-alt').click();
  await pa.click('dialog [data-x=duzenle]');
  await pa.fill('[data-girdi]', 'Selam Ayşe! (düzenledim)');
  await pa.keyboard.press('Enter');
  await pa.waitForSelector('text=düzenlendi');
  await pb.waitForSelector('text=(düzenledim)', { timeout: 12000 });
  const gifMesaj = pa.locator('.mesaj.giden.balonsuz').first();
  await gifMesaj.locator('.mesaj-alt').click();
  await pa.click('dialog [data-x=sil]');
  await pa.click('dialog [data-s=herkes]');
  await pa.waitForSelector('.mesaj.giden .silindi');
  await pb.waitForSelector('.mesaj.gelen .silindi', { timeout: 12000 });

  // Ayşe: grup kur (Kral) — üye seçimi ile
  await pb.goto(BASE + '/naberapp/yeni-grup');
  await pb.fill('[data-ad]', 'Test Grubu');
  await pb.check('.secim-kutu');
  await pb.click('[data-olustur]');
  await pb.waitForSelector('.sohbet-ekran');
  await pb.fill('[data-girdi]', `@${kadi.ali} gruba hoş geldin`);
  await pb.keyboard.press('Enter');
  await pb.waitForSelector('.mesaj.giden .bahis');
  await pb.click('[data-kimlik]');
  await pb.waitForSelector('.bilgi-bas');
  await pb.screenshot({ path: `${OUT}/n10-grup-bilgi.png`, fullPage: true });

  // Ali listede grubu ve @ rozetini görsün
  await pa.goto(BASE + '/naberapp');
  await pa.waitForSelector('.bahis-rozet', { timeout: 20000 });
  await pa.screenshot({ path: `${OUT}/n11-ali-liste.png` });
  // Ali "Yeni sohbet" → "Ali (Sen)" (normal plan) → Premium
  await pa.click('[data-yeni-sohbet]');
  await pa.click('[data-kendime]');
  await pa.waitForSelector('dialog .premium-kart');
  await pa.click('dialog [data-kapat]');
  // Ayşe: Yeni sohbet → kendime + notlar
  await pb.goto(BASE + '/naberapp?sekme=arkadaslar');
  await pb.click('[data-kendime]');
  await pb.waitForSelector('.sohbet-ekran');
  await pb.fill('[data-girdi]', 'süt al');
  await pb.keyboard.press('Enter');
  await pb.click('a[href="/naberapp/notlar"]');
  await pb.click('[data-yeni]');
  await pb.fill('dialog [data-baslik]', 'Alışveriş');
  await pb.fill('dialog [data-metin]', 'ekmek\nsüt\nyumurta');
  await pb.click('dialog [data-kaydet]');
  await pb.waitForSelector('.not-kart');
  await pb.screenshot({ path: `${OUT}/n12-notlar.png` });
  // Ayarlar gizlilik + depolama
  await pa.goto(BASE + '/ayarlar#gizlilik');
  await pa.waitForSelector('[data-medya-kullanim]:not(:text("…"))');
  await pa.waitForTimeout(500);
  await pa.screenshot({ path: `${OUT}/n13-ayarlar.png`, fullPage: true });
  // Çevrimdışı kuyruk: Ali çevrimdışıyken mesaj yazar, bağlanınca gider
  await pa.goto(sohbetUrl);
  await pa.waitForSelector('[data-girdi]');
  await pa.context().setOffline(true);
  await pa.fill('[data-girdi]', 'çevrimdışı yazdım');
  await pa.keyboard.press('Enter');
  await pa.waitForSelector('.tik.bekliyor');
  await pa.context().setOffline(false);
  await pa.evaluate(() => window.dispatchEvent(new Event('online')));
  await pa.waitForSelector('.tik.bekliyor', { state: 'detached', timeout: 10000 });
  await pb.goto(sohbetUrl);
  await pb.waitForSelector('text=çevrimdışı yazdım', { timeout: 10000 });
  // Admin: sohbetler sekmesi
  const pc = await ctx('admin');
  await pc.goto(BASE + '/giris');
  await pc.fill('input[name=kullanici_adi]', 'admin');
  await pc.fill('input[name=sifre]', ADMIN);
  await pc.click('button[type=submit]');
  await pc.waitForTimeout(800);
  if (await pc.$('dialog.modal [data-kapat]')) await pc.click('dialog.modal [data-kapat]');
  await pc.goto(BASE + '/admin?b=sohbetler');
  await pc.waitForSelector('[data-sohbet]');
  await pc.click('[data-filtre=birebir]');
  await pc.click('[data-sohbet] >> nth=0');
  await pc.waitForSelector('dialog [data-sil]');
  await pc.screenshot({ path: `${OUT}/n14-admin-sohbet.png` });
  console.log('HATALAR:', hatalar.length ? hatalar : 'yok');
  await b.close();
})().catch(async (e) => {
  console.error('TEST HATASI', e.message);
  for (const [i, p] of (global.__sayfalar || []).entries()) {
    try { await p.screenshot({ path: `${OUT}/hata-${i}.png` }); console.log(i, p.url()); console.log((await p.content()).slice(0, 3000).replace(/<style[\s\S]*?<\/style>/g, '')); } catch {}
  }
  console.log('HATALAR:', JSON.stringify(global.__hatalar || []));
  process.exit(1);
});
