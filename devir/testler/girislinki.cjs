// Tek kullanımlık giriş linki: API + arayüz (Playwright).
// node girislinki.cjs http://127.0.0.1:4000 <admin-şifresi>
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://127.0.0.1:4000';
const ADMIN = process.argv[3] || 'admin123';
const OUT = __dirname + '/cikti/girislinki';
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
  const admin = new Ist();
  await admin.post('/api/giris', { kullanici_adi: 'admin', sifre: ADMIN });
  const kullanici = async (ad, plan) => {
    const kadi = `${ad.toLowerCase()}${ek}`;
    const r = await admin.post('/api/admin/kullanicilar', { kullanici_adi: kadi, ad, soyad: 'Test', sifre: 'sifre123', plan });
    if (r.durum !== 200) throw new Error(JSON.stringify(r.v));
    return { id: r.v.id, kadi, ad };
  };
  const elif = await kullanici('Elif', 'normal');
  const can = await kullanici('Can', 'premium');
  const linkAl = async (u) => (await admin.post(`/api/admin/kullanicilar/${u.id}/giris-linki`)).v.token;

  console.log('# API');
  let r = await admin.post(`/api/admin/kullanicilar/${elif.id}/giris-linki`);
  ok(r.durum === 200 && /^[A-Za-z0-9]{32}$/.test(r.v.token) && r.v.bitis > Date.now() + 2.9 * 86400000, 'yönetici link oluşturur (3 gün)', r.v);
  const t1 = r.v.token;
  const yabanci = new Ist();
  await yabanci.post('/api/giris', { kullanici_adi: can.kadi, sifre: 'sifre123' });
  r = await yabanci.post(`/api/admin/kullanicilar/${elif.id}/giris-linki`);
  ok(r.durum === 403, 'yönetici olmayan link oluşturamaz', r);
  const adminId = (await admin.get('/api/ben')).v.user.id;
  r = await admin.post(`/api/admin/kullanicilar/${adminId}/giris-linki`);
  ok(r.durum === 400, 'yönetici hesabına link yok', r.v);

  const misafir = new Ist();
  r = await misafir.get(`/api/giris-linki/${t1}`);
  ok(r.durum === 200 && r.v.kisi.kullanici_adi === elif.kadi && r.v.ben === null, 'link kime ait gösteriliyor (harcanmadan)', r.v);
  r = await misafir.get(`/api/giris-linki/${t1}`);
  ok(r.durum === 200, 'bakmak linki harcamıyor');
  ok((await misafir.get('/api/ben')).v.user === null, 'bakınca giriş yapılmıyor');
  r = await misafir.get('/api/giris-linki/' + 'A'.repeat(32));
  ok(r.durum === 404, 'uydurma link 404');
  r = await misafir.get('/api/giris-linki/kisa');
  ok(r.durum === 404, 'biçimi bozuk link 404');

  r = await misafir.post(`/api/giris-linki/${t1}`);
  ok(r.durum === 200 && r.v.user.kullanici_adi === elif.kadi, 'onaylayınca giriş yapıldı', r.v);
  ok((await misafir.get('/api/ben')).v.user?.kullanici_adi === elif.kadi, 'oturum çerezi çalışıyor');
  r = await new Ist().post(`/api/giris-linki/${t1}`);
  ok(r.durum === 404, 'link ikinci kez çalışmıyor', r.v);
  r = await new Ist().get(`/api/giris-linki/${t1}`);
  ok(r.durum === 404, 'kullanılmış linke bakınca da 404');

  const eski = await linkAl(elif);
  const yeni = await linkAl(elif);
  ok((await misafir.get(`/api/giris-linki/${eski}`)).durum === 404 && (await misafir.get(`/api/giris-linki/${yeni}`)).durum === 200, 'yeni link eskisini geçersiz kılıyor');

  // Aynı anda iki kullanım: sadece biri başarılı
  const ayni = await linkAl(can);
  const [a1, a2] = await Promise.all([new Ist().post(`/api/giris-linki/${ayni}`), new Ist().post(`/api/giris-linki/${ayni}`)]);
  ok([a1.durum, a2.durum].sort().join() === '200,404', 'aynı anda iki kullanımda sadece biri giriyor', [a1.durum, a2.durum]);

  // Askıdaki hesap
  const askiLink = await linkAl(can);
  await admin.istek('PUT', `/api/admin/kullanicilar/${can.id}`, { ad: 'Can', soyad: 'Test', kullanici_adi: can.kadi, plan: 'premium', askida: true });
  ok((await misafir.get(`/api/giris-linki/${askiLink}`)).durum === 404, 'askıdaki hesabın linki çalışmıyor');
  r = await admin.post(`/api/admin/kullanicilar/${can.id}/giris-linki`);
  ok(r.durum === 400, 'askıdaki hesaba link oluşturulmuyor', r.v);
  await admin.istek('PUT', `/api/admin/kullanicilar/${can.id}`, { ad: 'Can', soyad: 'Test', kullanici_adi: can.kadi, plan: 'premium', askida: false });

  console.log('# Arayüz');
  const b = await chromium.launch();
  const sayfaHatalari = [];
  const yeniSayfa = async (cerez) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 } });
    if (cerez) await c.addCookies([{ name: 'oturum', value: cerez.split('=')[1], url: BASE }]);
    const p = await c.newPage();
    p.on('pageerror', (e) => sayfaHatalari.push(e.message));
    return p;
  };
  // Giriş yapmamış cihaz: önce Vazgeç, sonra Evet
  let p = await yeniSayfa();
  const t2 = await linkAl(elif);
  await p.goto(`${BASE}/g/${t2}`);
  await p.waitForSelector('[data-evet]');
  ok((await p.textContent('h1')).includes('Elif olarak giriş yapılsın mı'), 'onay ekranı: "Elif olarak giriş yapılsın mı?"');
  await p.screenshot({ path: `${OUT}/1-onay.png` });
  await p.click('[data-vazgec]');
  await p.waitForURL(/\/giris$/);
  ok((await misafir.get(`/api/giris-linki/${t2}`)).durum === 200, 'Vazgeç linki harcamadı');
  await p.goto(`${BASE}/g/${t2}`);
  await p.click('[data-evet]');
  await p.waitForURL((u) => !u.pathname.startsWith('/g/') && !u.pathname.startsWith('/giris'));
  ok((await p.evaluate(() => fetch('/api/ben', { headers: { 'x-naber': '1' } }).then((r) => r.json()))).user?.kullanici_adi === elif.kadi, 'Evet → bu cihazda Elif olarak girildi');
  await p.screenshot({ path: `${OUT}/2-girildi.png` });
  await p.goto(`${BASE}/g/${t2}`);
  await p.waitForSelector('a[href="/giris"]');
  ok((await p.textContent('h1')).includes('Link çalışmıyor'), 'kullanılmış link: "Link çalışmıyor"');
  await p.screenshot({ path: `${OUT}/3-calismiyor.png` });

  // Başka hesapla girişli cihaz: uyarı + hesap değişimi
  const canIst = new Ist();
  await canIst.post('/api/giris', { kullanici_adi: can.kadi, sifre: 'sifre123' });
  p = await yeniSayfa(canIst.cerez);
  const t3 = await linkAl(elif);
  await p.goto(`${BASE}/g/${t3}`);
  await p.waitForSelector('[data-evet]');
  ok((await p.textContent('.hata-kutu:not(.gizli)')).includes(`@${can.kadi} olarak girişlisin`), 'başka hesap açıkken uyarı var');
  await p.screenshot({ path: `${OUT}/4-baska-hesap.png` });
  await p.click('[data-evet]');
  await p.waitForURL((u) => !u.pathname.startsWith('/g/'));
  ok((await p.evaluate(() => fetch('/api/ben', { headers: { 'x-naber': '1' } }).then((r) => r.json()))).user?.kullanici_adi === elif.kadi, 'hesap Elif\'e geçti');
  ok((await canIst.get('/api/ben')).v.user === null, 'Can\'ın o cihazdaki oturumu kapandı');

  // Admin ekranı: düğme ve link penceresi
  p = await yeniSayfa(admin.cerez);
  await p.goto(`${BASE}/admin`);
  await p.click(`text=@${elif.kadi}`).catch(async () => { await p.click(`text=${elif.kadi}`); });
  await p.click('#glink');
  await p.waitForSelector('[data-kopya]');
  const link = await p.textContent('dialog[open] .kart');
  ok(/\/g\/[A-Za-z0-9]{32}$/.test(link.trim()), 'admin ekranı link gösteriyor', link);
  await p.screenshot({ path: `${OUT}/5-admin.png` });

  ok(!sayfaHatalari.length, 'sayfa hatası yok', sayfaHatalari);
  await b.close();
  console.log(hata ? `\n${hata} HATA` : '\nHEPSİ GEÇTİ');
  process.exit(hata ? 1 : 0);
})().catch((e) => { console.error('TEST HATASI', e.message); process.exit(1); });
