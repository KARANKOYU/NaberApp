// Kayıt linki: arkadaşlar kendi hesabını açar, yönetici istediği an kapatır. API + arayüz (Playwright).
// node kayitlinki.cjs http://127.0.0.1:4000 <admin-şifresi>
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://127.0.0.1:4000';
const ADMIN = process.argv[3] || 'admin123';
const OUT = __dirname + '/cikti/kayitlinki';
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
const kisi = (ad, kadi, sifre = 'sifre123') => ({ ad, soyad: 'Test', kullanici_adi: kadi, sifre });

(async () => {
  const admin = new Ist();
  await admin.post('/api/giris', { kullanici_adi: 'admin', sifre: ADMIN });

  console.log('# API');
  let r = await admin.post('/api/admin/kayit-linki', { sinir: 2 });
  ok(r.durum === 200 && /^[A-Za-z0-9]{24}$/.test(r.v.link.token) && r.v.link.sinir === 2, 'yönetici kayıt linki açar (sınır 2)', r.v);
  const t = r.v.link.token;
  r = await admin.get('/api/admin/kayit-linki');
  ok(r.v.link?.token === t && r.v.link.kullanilan === 0, 'açık link panelde görünüyor', r.v);
  const yabanci = new Ist();
  r = await yabanci.post('/api/admin/kayit-linki', {});
  ok(r.durum === 401 || r.durum === 403, 'yönetici olmayan link açamaz', r.durum);
  r = await admin.post('/api/admin/kayit-linki', { sinir: 0 });
  ok(r.durum === 400, 'sınır 0 kabul edilmez', r.v);
  ok((await admin.get('/api/admin/kayit-linki')).v.link?.token === t, 'hatalı istek açık linki bozmadı');

  const m1 = new Ist();
  r = await m1.get(`/api/kayit-linki/${t}`);
  ok(r.durum === 200 && r.v.ben === null, 'linke bakınca form açılıyor', r.v);
  ok((await m1.get('/api/kayit-linki/' + 'B'.repeat(24))).durum === 404, 'uydurma link 404');
  r = await m1.post(`/api/kayit-linki/${t}`, kisi('Ayşe', 'Ayşe Y'));
  ok(r.durum === 400, 'Türkçe harf/boşluklu kullanıcı adı reddedildi', r.v);
  r = await m1.post(`/api/kayit-linki/${t}`, kisi('Ayşe', `ayse${ek}`, '123'));
  ok(r.durum === 400 && /Şifre/.test(r.v.hata), 'kısa şifre reddedildi', r.v);
  r = await m1.post(`/api/kayit-linki/${t}`, kisi('', `ayse${ek}`));
  ok(r.durum === 400, 'adsız kayıt reddedildi', r.v);
  r = await m1.post(`/api/kayit-linki/${t}`, kisi('Ayşe', 'admin'));
  ok(r.durum === 409, 'alınmış kullanıcı adı 409', r.v);
  ok((await admin.get('/api/admin/kayit-linki')).v.link.kullanilan === 0, 'hatalı denemeler yeri harcamadı');

  r = await m1.post(`/api/kayit-linki/${t}`, kisi('Ayşe', `ayse${ek}`));
  ok(r.durum === 200 && r.v.user.kullanici_adi === `ayse${ek}` && r.v.user.plan === 'normal', 'kayıt oldu, plan Normal', r.v);
  ok((await m1.get('/api/ben')).v.user?.kullanici_adi === `ayse${ek}`, 'kayıttan sonra giriş yapılmış');
  r = await new Ist().post('/api/giris', { kullanici_adi: `ayse${ek}`, sifre: 'sifre123' });
  ok(r.durum === 200, 'kendi şifresiyle giriş yapabiliyor', r.v);
  const sohbetler = (await m1.get('/api/sohbetler')).v;
  ok(JSON.stringify(sohbetler).includes('genel'), 'genel sohbete eklendi');

  // Aynı anda iki kayıt, tek yer kaldı: sadece biri açılmalı
  const [a1, a2] = await Promise.all([
    new Ist().post(`/api/kayit-linki/${t}`, kisi('Bora', `bora${ek}`)),
    new Ist().post(`/api/kayit-linki/${t}`, kisi('Cem', `cem${ek}`)),
  ]);
  ok([a1.durum, a2.durum].sort().join() === '200,404', 'son yere aynı anda iki kişi: sadece biri', [a1.durum, a2.durum, a1.v, a2.v]);
  r = await admin.get('/api/admin/kayit-linki');
  ok(r.v.link.kullanilan === 2, 'sayaç 2/2', r.v);
  r = await new Ist().post(`/api/kayit-linki/${t}`, kisi('Deniz', `deniz${ek}`));
  ok(r.durum === 404 && /dolu/.test(r.v.hata), 'dolan link çalışmıyor', r.v);
  ok((await new Ist().get(`/api/kayit-linki/${t}`)).durum === 404, 'dolan linke bakınca da kapalı');

  const liste = (await admin.get('/api/admin/kullanicilar')).v.kullanicilar;
  ok(liste.find((u) => u.kullanici_adi === `ayse${ek}`)?.linkle === true && liste.find((u) => u.kullanici_adi === 'admin')?.linkle === false, 'listede "linkle katıldı" bilgisi');

  // Yeni link eskisini kapatır; kapatınca çalışmaz
  r = await admin.post('/api/admin/kayit-linki', {});
  const t2 = r.v.link.token;
  ok(r.v.link.sinir === null && t2 !== t, 'sınırsız yeni link açıldı');
  r = await admin.post('/api/admin/kayit-linki', { sinir: '' });
  const t3 = r.v.link.token;
  ok((await new Ist().get(`/api/kayit-linki/${t2}`)).durum === 404 && (await new Ist().get(`/api/kayit-linki/${t3}`)).durum === 200, 'yeni link eskisini kapattı');
  r = await admin.istek('DELETE', '/api/admin/kayit-linki');
  ok(r.durum === 200 && (await admin.get('/api/admin/kayit-linki')).v.link === null, 'yönetici linki kapattı');
  r = await new Ist().post(`/api/kayit-linki/${t3}`, kisi('Ece', `ece${ek}`));
  ok(r.durum === 404 && /kapalı/.test(r.v.hata), 'kapalı linkle kayıt olunmuyor', r.v);

  console.log('# Arayüz');
  const b = await chromium.launch();
  const sayfaHatalari = [];
  const yeniSayfa = async (cerez) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 } });
    if (cerez) await c.addCookies([{ name: 'oturum', value: cerez.split('=')[1], url: BASE }]);
    const p = await c.newPage();
    p.on('pageerror', (e) => sayfaHatalari.push(e.message));
    p.on('dialog', (d) => d.accept());
    return p;
  };

  // Yönetici: kapalıyken "Kayıt linki aç", aç, kopyala/kapat düğmeleri
  let p = await yeniSayfa(admin.cerez);
  await p.goto(`${BASE}/admin`);
  await p.click('[data-kl-ac]');
  await p.fill('dialog[open] input[name=sinir]', '5');
  await p.screenshot({ path: `${OUT}/1-ac.png` });
  await p.click('dialog[open] button:has-text("Linki aç")');
  await p.waitForSelector('.kayit-linki-kart');
  const kartYazi = await p.textContent('.kayit-linki-kart');
  const m = kartYazi.match(/\/k\/([A-Za-z0-9]{24})/);
  ok(m && kartYazi.includes('0 kişi katıldı') && kartYazi.includes('sınır 5'), 'admin kartı: link, 0 kişi, sınır 5', kartYazi);
  await p.screenshot({ path: `${OUT}/2-admin-kart.png` });
  const t4 = m[1];

  // Arkadaş: linke basar, formu doldurur
  const q = await yeniSayfa();
  await q.goto(`${BASE}/k/${t4}`);
  await q.waitForSelector('#form');
  ok((await q.textContent('h1')).includes('Kendi hesabını aç'), 'kayıt ekranı açıldı');
  await q.screenshot({ path: `${OUT}/3-form.png` });
  await q.fill('[name=ad]', 'Fatma');
  await q.fill('[name=kullanici_adi]', 'Fatma Ö');
  await q.fill('[name=sifre]', 'sifre123');
  await q.click('#form button[type=submit]');
  await q.waitForSelector('#hata:not(.gizli)');
  ok((await q.textContent('#hata')).includes('Türkçe harf'), 'hatalı kullanıcı adında açıklayıcı uyarı');
  await q.screenshot({ path: `${OUT}/4-hata.png` });
  await q.fill('[name=kullanici_adi]', `fatma${ek}`);
  await q.click('#form button[type=submit]');
  await q.waitForURL((u) => !u.pathname.startsWith('/k/'));
  const ben = await q.evaluate(() => fetch('/api/ben', { headers: { 'x-naber': '1' } }).then((r) => r.json()));
  ok(ben.user?.kullanici_adi === `fatma${ek}`, 'arayüzden kayıt olup giriş yapıldı');
  await q.waitForTimeout(800);
  await q.screenshot({ path: `${OUT}/5-girildi.png` });

  // Yönetici sayfayı yenileyince sayaç 1, sonra kapatır
  await p.reload();
  await p.waitForSelector('.kayit-linki-kart');
  ok((await p.textContent('.kayit-linki-kart')).includes('1 kişi katıldı'), 'admin kartında 1 kişi');
  ok((await p.textContent('#liste')).includes(`@fatma${ek}`) && (await p.textContent('#liste')).includes('linkle katıldı'), 'listede yeni kişi "linkle katıldı"');
  await p.click('[data-kl-kapat]');
  await p.click('dialog[open] button:has-text("Kapat")');
  await p.waitForSelector('[data-kl-ac]');
  ok(true, 'admin linki kapattı, "Kayıt linki aç" geri geldi');

  const z = await yeniSayfa();
  await z.goto(`${BASE}/k/${t4}`);
  await z.waitForSelector('a[href="/giris"]');
  ok((await z.textContent('h1')).includes('Link çalışmıyor') && (await z.textContent('.sayfa')).includes('kapalı ya da dolu'), 'kapatılan link: "Link çalışmıyor"');
  await z.screenshot({ path: `${OUT}/6-kapali.png` });

  // Canlıda yaşanan hata: eski hesap başka sekmede açıkken kayıt olunca depo silme sonsuza kadar bekliyordu
  console.log('# Eski hesap başka sekmede açıkken kayıt');
  const eskiKadi = `eski${ek}`;
  const eskiId = (await admin.post('/api/admin/kullanicilar', { kullanici_adi: eskiKadi, ad: 'Eski', soyad: '', sifre: 'sifre123', plan: 'normal' })).v.id;
  const t5 = (await admin.post('/api/admin/kayit-linki', { sinir: 1 })).v.link.token;
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const sekme1 = await ctx.newPage();
  await sekme1.goto(`${BASE}/giris`);
  await sekme1.fill('input[name=kullanici_adi]', eskiKadi);
  await sekme1.fill('input[name=sifre]', 'sifre123');
  await sekme1.click('form button[type=submit]');
  await sekme1.waitForURL(/naberapp/);
  await sekme1.waitForFunction(() => indexedDB.databases().then((l) => l.length > 0));
  const sekme2 = await ctx.newPage();
  sekme2.on('pageerror', (e) => sayfaHatalari.push(e.message));
  await sekme2.goto(`${BASE}/k/${t5}`);
  await sekme2.waitForSelector('#form');
  ok((await sekme2.textContent('.hata-kutu:not(.gizli)')).includes(`@${eskiKadi} olarak girişlisin`), 'diğer sekmedeki hesap için uyarı var');
  await sekme2.fill('[name=ad]', 'Gül');
  await sekme2.fill('[name=kullanici_adi]', `gul${ek}`);
  await sekme2.fill('[name=sifre]', 'sifre123');
  const bas = Date.now();
  await sekme2.click('#form button[type=submit]');
  await sekme2.waitForURL((u) => !u.pathname.startsWith('/k/'), { timeout: 8000 }).catch(() => {});
  ok(!new URL(sekme2.url()).pathname.startsWith('/k/'), `kayıttan sonra uygulama açıldı (${Date.now() - bas} ms)`, sekme2.url());
  await sekme1.waitForLoadState('load');
  await sekme1.waitForTimeout(1500);
  const sekme1Ben = await sekme1.evaluate(() => fetch('/api/ben', { headers: { 'x-naber': '1' } }).then((r) => r.json()));
  ok(sekme1Ben.user?.kullanici_adi === `gul${ek}`, 'diğer sekme de yeni hesaba geçti');
  const depolar = (await sekme2.evaluate(() => indexedDB.databases())).map((d) => d.name);
  ok(!depolar.includes(`naberapp-${eskiId}`), 'eski hesabın bu cihazdaki deposu silindi', depolar);
  await ctx.close();

  ok(!sayfaHatalari.length, 'sayfa hatası yok', sayfaHatalari);
  await b.close();
  console.log(hata ? `\n${hata} HATA` : '\nHEPSİ GEÇTİ');
  process.exit(hata ? 1 : 0);
})().catch((e) => { console.error('TEST HATASI', e.message); process.exit(1); });
