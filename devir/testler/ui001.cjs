const { chromium } = require('playwright');
const fs = require('fs');
const BASE = process.argv[2] || 'http://127.0.0.1:4000';
const V = JSON.parse(fs.readFileSync(__dirname + '/ui001.json', 'utf8'));
const OUT = process.env.OUT || __dirname + '/cikti/ui001';
fs.mkdirSync(OUT, { recursive: true });
let hata = 0;
const ok = (k, ad, ek) => { if (k) console.log('  ✓', ad); else { hata++; console.log('  ✗', ad, ek ?? ''); } };
async function giris(b, kadi, o = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone', 'clipboard-read', 'clipboard-write'], ...o });
  const p = await ctx.newPage();
  await p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, body: '' }));
  p.hatalar = [];
  p.on('pageerror', (e) => p.hatalar.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error' && !/ERR_INTERNET|favicon|404|429/.test(m.text())) p.hatalar.push('console: ' + m.text()); });
  await p.goto(BASE + '/giris');
  await p.fill('input[name=kullanici_adi]', kadi);
  await p.fill('input[name=sifre]', kadi === 'admin' ? (process.env.AS || 'admin123') : 'sifre123');
  await p.click('button[type=submit]');
  await p.waitForURL((u) => !u.pathname.startsWith('/giris'));
  await p.waitForTimeout(800);
  for (let i = 0; i < 3; i++) {
    const bilgi = p.locator('dialog[open] [data-kapat]').first();
    if (await bilgi.isVisible().catch(() => false)) { await bilgi.click(); await p.waitForTimeout(300); }
  }
  return p;
}
const menuKapat = async (p) => { await p.keyboard.press('Escape'); await p.waitForTimeout(250); };
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });

  console.log('# Masaüstü (fare): ayse');
  const p = await giris(b, V.ayse);
  await p.goto(`${BASE}/naberapp/s/${V.bb}`);
  await p.waitForSelector('.mesaj');
  await p.waitForTimeout(800);
  ok(await p.locator('[data-mikrofon]').isVisible() && !(await p.locator('[data-gonder]').isVisible()), 'kutu boş: mikrofon görünür, gönder gizli');
  await p.fill('[data-girdi]', 'x');
  ok(await p.locator('[data-gonder]').isVisible() && !(await p.locator('[data-mikrofon]').isVisible()), 'yazınca gönder görünür');
  await p.fill('[data-girdi]', '');
  await p.dispatchEvent('[data-girdi]', 'input');

  // Kayıt: basılı tut → bırak
  const mik = await p.locator('[data-mikrofon]').boundingBox();
  const mx = mik.x + mik.width / 2, my = mik.y + mik.height / 2;
  const sesSayi = async () => p.locator('.mesaj .ses-kutu').count();
  const once = await sesSayi();
  await p.mouse.move(mx, my); await p.mouse.down();
  await p.waitForTimeout(1200);
  ok(await p.locator('[data-kayit]:not(.gizli) .kayit-nokta').isVisible(), 'kayıt sırasında süre ve iptal ipucu görünür');
  await p.screenshot({ path: `${OUT}/1-kayit.png` });
  await p.waitForTimeout(1300);
  await p.mouse.up();
  await p.waitForFunction((n) => document.querySelectorAll('.mesaj .ses-kutu').length > n, once, { timeout: 8000 });
  await p.waitForFunction(() => { const k = [...document.querySelectorAll('.mesaj.giden .ses-kutu')].pop(); return k && !k.querySelector('[data-oynat]').disabled; }, null, { timeout: 10000 });
  const sonSure = await p.locator('.mesaj.giden .ses-kutu [data-ses-sure]').last().textContent();
  ok(/0:0[23]/.test(sonSure), 'sesli mesaj gönderildi, süre ' + sonSure);
  await p.screenshot({ path: `${OUT}/2-gonderildi.png` });

  // Oynat
  await p.locator('.mesaj.giden [data-oynat]').last().click();
  await p.waitForTimeout(1200);
  const calan = await p.locator('.ses-kutu.caliyor').count();
  const deger = await p.locator('.mesaj.giden [data-ses-cubuk]').last().inputValue();
  ok(calan === 1 && Number(deger) > 0, 'oynat: çalıyor ve çubuk ilerliyor', `${calan} ${deger}`);
  // ikinci ses başlayınca ilki durur
  const gelenOynat = p.locator('.mesaj.gelen [data-oynat]').first();
  await gelenOynat.click();
  await p.waitForTimeout(800);
  ok(await p.locator('.ses-kutu.caliyor').count() <= 1, 'aynı anda tek ses çalar');
  await p.locator('.ses-kutu.caliyor [data-oynat]').first().click().catch(() => {});

  // Sola kaydır: iptal
  const sayi2 = await sesSayi();
  await p.mouse.move(mx, my); await p.mouse.down();
  await p.waitForTimeout(1200);
  for (let i = 1; i <= 6; i++) { await p.mouse.move(mx - i * 20, my); await p.waitForTimeout(40); }
  await p.mouse.up();
  await p.waitForTimeout(1500);
  ok(await sesSayi() === sayi2, 'sola kaydırınca iptal (mesaj gitmedi)');

  // Yukarı kaydır: tek dinlemelik
  const tekOnce = await p.locator('.tek-kart').count();
  await p.mouse.move(mx, my); await p.mouse.down();
  await p.waitForTimeout(800);
  for (let i = 1; i <= 5; i++) { await p.mouse.move(mx, my - i * 20); await p.waitForTimeout(40); }
  await p.waitForTimeout(700);
  ok(await p.locator('.kayit-tek.acik').isVisible(), 'yukarı kaydırınca "Tek dinlemelik" açılır');
  await p.screenshot({ path: `${OUT}/3-tek.png` });
  await p.mouse.up();
  await p.waitForFunction((n) => document.querySelectorAll('.tek-kart').length > n, tekOnce, { timeout: 8000 });
  ok((await p.locator('.tek-kart').last().textContent()).includes('Tek dinlemelik'), 'tek dinlemelik sesli mesaj gitti');

  // Yazıya çevir (ali'nin sesi)
  const cevirBtn = p.locator('.mesaj.gelen [data-cevir]').first();
  await cevirBtn.click();
  await p.waitForSelector('.mesaj.gelen .ses-yazi', { timeout: 8000 });
  ok((await p.locator('.mesaj.gelen .ses-yazi').first().textContent()).includes('deneme sesli mesajı'), 'Yazıya çevir: metin balonun altında');
  await p.screenshot({ path: `${OUT}/4-cevir.png` });

  // Sağ tık menüsü
  const metinMesaj = p.locator('.mesaj', { hasText: 'İkinci mesaj' });
  const engellendi = await metinMesaj.locator('.balon2').evaluate((n) => { const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 }); n.dispatchEvent(ev); return ev.defaultPrevented; });
  await p.waitForSelector('dialog[open] .menu-liste');
  const menu = await p.locator('dialog[open] .menu-liste').innerText();
  ok(engellendi && ['Yanıtla', 'Kopyala', 'Düzenle', 'Seç', 'Sil'].every((x) => menu.includes(x)) && !menu.includes('Şikayet') && (await p.locator('dialog[open] .tepki-sec').isVisible()), 'sağ tık (kendi mesajı): tarayıcı menüsü engellendi, menü açıldı', menu);
  await p.screenshot({ path: `${OUT}/5-menu.png` });
  await menuKapat(p);
  const girdiEngel = await p.locator('[data-girdi]').evaluate((n) => { const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 }); n.dispatchEvent(ev); return ev.defaultPrevented; });
  ok(!girdiEngel && !(await p.locator('dialog[open]').count()), 'mesaj kutusunda tarayıcı menüsü normal');
  // Ses balonunda menüde "Yazıya çevir"
  await p.locator(`.mesaj[data-id="${V.son}"] [data-ses-sure]`).click({ button: 'right' });
  await p.waitForSelector('dialog[open] .menu-liste');
  ok((await p.locator('dialog[open] .menu-liste').innerText()).includes('Yazıya çevir'), 'sesli mesaj menüsünde "Yazıya çevir"');
  await menuKapat(p);
  await p.locator('.mesaj.gelen [data-ses-sure]').first().click({ button: 'right' });
  await p.waitForSelector('dialog[open] .menu-liste');
  const gm = await p.locator('dialog[open] .menu-liste').innerText();
  ok(gm.includes('Şikayet et') && gm.includes('Kopyala') && !gm.includes('Yazıya çevir') && !gm.includes('Düzenle'), 'gelen (çevrilmiş) ses menüsü: Şikayet, Kopyala (metni), Düzenle yok', gm);
  await menuKapat(p);
  ok(await p.locator('.mesaj img').evaluateAll((l) => l.every((i) => i.getAttribute('draggable') === 'false')), 'mesaj görselleri draggable=false');

  // Seç modu
  await metinMesaj.locator('.balon2').click({ button: 'right' });
  await p.click('dialog[open] [data-x="sec"]');
  await p.waitForTimeout(300);
  ok(await p.locator('[data-secim-sayi]').isVisible() && (await p.textContent('[data-secim-sayi]')) === '1 seçildi', 'Seç: seçim çubuğu "1 seçildi"');
  await p.locator('.mesaj', { hasText: 'Merhaba Ali' }).click();
  ok((await p.textContent('[data-secim-sayi]')) === '2 seçildi', 'dokunarak ikinci mesaj seçildi');
  await p.screenshot({ path: `${OUT}/6-sec.png` });
  await p.click('[data-secim-kopyala]');
  await p.waitForTimeout(300);
  const pano = await p.evaluate(() => navigator.clipboard.readText());
  ok(pano.includes('Merhaba Ali') && pano.includes('İkinci mesaj') && pano.split('\n').length === 2, 'toplu Kopyala', pano);
  ok(!(await p.locator('.sohbet-ekran.secim').count()), 'kopyalayınca seçim kapandı');
  await p.locator('.mesaj', { hasText: 'Son mesaj' }).locator('.balon2').click({ button: 'right' });
  await p.click('dialog[open] [data-x="sec"]');
  await p.locator('.mesaj.gelen .ses-kutu [data-ses-sure]').first().click();
  ok((await p.textContent('[data-secim-sayi]')) === '2 seçildi', 'gelen sesli mesaj da seçildi');
  await p.click('[data-secim-sil]');
  await p.waitForSelector('dialog[open] [data-s="ben"]');
  ok(!(await p.locator('dialog[open] [data-s="herkes"]').count()), 'seçimde başkasının mesajı varsa "Herkesten sil" yok');
  await p.click('dialog[open] [data-s="ben"]');
  await p.waitForTimeout(800);
  ok(!(await p.locator('.mesaj', { hasText: 'Son mesaj' }).count()) && !(await p.locator('.mesaj.gelen .ses-kutu').count()), 'toplu Sil (benden) çalıştı');

  // Sohbet listesi: sağ tık → sabitle
  await p.goto(`${BASE}/naberapp`);
  await p.waitForSelector(`[data-sohbet="${V.bb}"]`);
  await p.click(`[data-sohbet="${V.bb}"]`, { button: 'right' });
  await p.waitForSelector('dialog[open] [data-x="sabit"]');
  ok(p.url().endsWith('/naberapp'), 'sağ tık sohbeti açmadı, menü açtı');
  await p.click('dialog[open] [data-x="sabit"]');
  await p.waitForFunction((id) => document.querySelector(`[data-sohbet="${id}"]`)?.textContent.includes('📌'), V.bb, { timeout: 5000 });
  ok(true, 'sohbet başa sabitlendi');
  await p.click(`[data-sohbet="${V.bb}"]`, { button: 'right' });
  await p.click('dialog[open] [data-x="arsiv"]');
  await p.waitForSelector('[data-arsiv-ac]', { timeout: 5000 });
  ok(!(await p.locator(`[data-sohbet="${V.bb}"]`).count()), 'arşivlenen sohbet listeden kalktı, Arşiv satırı çıktı');
  await p.click('[data-arsiv-ac]');
  await p.click(`[data-sohbet="${V.bb}"]`, { button: 'right' });
  await p.click('dialog[open] [data-x="arsiv"]');
  await p.waitForTimeout(800);
  await p.screenshot({ path: `${OUT}/7-liste.png` });

  // Kumru sesli sohbet
  await p.goto(`${BASE}/kumru`);
  await p.waitForSelector('[data-mod="sesli"]');
  await p.click('[data-mod="sesli"]');
  const tb = await p.locator('#telsiz-btn').boundingBox();
  await p.mouse.move(tb.x + 40, tb.y + 40); await p.mouse.down();
  await p.waitForTimeout(1800);
  await p.mouse.up();
  await p.waitForSelector('.balon.ben', { timeout: 8000 });
  await p.waitForSelector('.kumru-cevap', { timeout: 8000 });
  const kc = await p.locator('.kumru-cevap').last().textContent();
  ok((await p.locator('.balon.ben').last().textContent()).includes('deneme sesli mesajı') && kc.includes('Kısa cevap'), 'Kumru sesli: soru yazıya döndü, kısa cevap geldi', kc);
  ok(await p.locator('.kumru-cevap .hoparlor').count() >= 1, 'Kumru cevabında hoparlör butonu');
  await p.screenshot({ path: `${OUT}/8-kumru.png` });

  // Admin değil; istatistik ayrı test
  console.log('  sayfa hataları:', p.hatalar);
  ok(!p.hatalar.length, 'ayse: sayfa hatası yok');

  console.log('# Dokunmatik: ali (hak bitti + uzun basma)');
  const t = await giris(b, V.ali, { isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });
  await t.goto(`${BASE}/naberapp/s/${V.bb}`);
  await t.waitForSelector('.mesaj');
  await t.waitForTimeout(1000);
  const cdp = await t.context().newCDPSession(t);
  const dokun = async (x, y, ms, kay = 0) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    if (kay) { await t.waitForTimeout(100); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - kay }] }); }
    await t.waitForTimeout(ms);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const hedef = t.locator('.mesaj', { hasText: 'Merhaba Ali' }).locator('.balon2');
  await hedef.scrollIntoViewIfNeeded();
  let kutu = await hedef.boundingBox();
  await dokun(kutu.x + 20, kutu.y + 15, 250);
  await t.waitForTimeout(300);
  ok(!(await t.locator('dialog[open]').count()), 'kısa dokunma menü açmaz');
  await dokun(kutu.x + 20, kutu.y + 15, 300, 30);
  await t.waitForTimeout(400);
  ok(!(await t.locator('dialog[open]').count()), 'kayarak basma (>10px) menü açmaz');
  kutu = await hedef.boundingBox();
  await dokun(kutu.x + 20, kutu.y + 15, 600);
  await t.waitForSelector('dialog[open] .menu-liste', { timeout: 3000 }).catch(() => {});
  ok(await t.locator('dialog[open] .menu-liste').count() === 1, 'uzun basma (≥400 ms) menüyü açar');
  await t.screenshot({ path: `${OUT}/9-uzun.png` });
  await menuKapat(t);
  // Hak bitti kartı
  const son = t.locator(`.mesaj[data-id="${V.son}"] [data-cevir]`);
  await son.scrollIntoViewIfNeeded();
  await son.click();
  await t.waitForSelector('dialog[open] .premium-kart', { timeout: 5000 });
  const kart = await t.locator('dialog[open] .premium-kart').innerText();
  ok(kart.includes('Bugünkü hakkın doldu') && kart.includes("Premium'da daha fazla") && !kart.includes("Premium'da günde"), 'hak bitince kart', kart);
  await t.screenshot({ path: `${OUT}/10-hak.png` });
  await menuKapat(t);
  ok(await t.locator('.mesaj.gelen .ses-yazi').count() >= 5, 'önceden çevrilmiş metinler görünür (hak harcamadan)');
  // Ayarlar: plan satırı
  await t.goto(`${BASE}/ayarlar`);
  ok((await t.locator('text=Yazıya çevir günde').first().innerText()).includes('5'), 'Ayarlar: plan sınırları satırı');
  console.log('  sayfa hataları:', t.hatalar);
  ok(!t.hatalar.length, 'ali: sayfa hatası yok');

  console.log('# Admin istatistik');
  const a = await giris(b, 'admin');
  await a.goto(`${BASE}/admin?b=istatistik`);
  await a.waitForTimeout(1500);
  const ist = await a.locator('body').innerText();
  ok(ist.includes('Yapay zeka (bugün)') && ist.includes('Ses → yazı saniyesi'), 'admin: Whisper kullanımı');
  await a.screenshot({ path: `${OUT}/11-admin.png`, fullPage: true });

  await b.close();
  console.log(hata ? `\n${hata} HATA` : '\nHEPSİ GEÇTİ');
  process.exit(hata ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
