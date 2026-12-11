// v2.5 sunucu testleri: node v25.mjs <adres> <admin-şifresi>
const BASE = process.argv[2] || 'http://127.0.0.1:4000';
const ADMIN_SIFRE = process.argv[3] || 'admin123';
let hatalar = 0;
function ok(kosul, ad, ek) { if (kosul) console.log('  ✓', ad); else { hatalar++; console.log('  ✗', ad, ek !== undefined ? JSON.stringify(ek).slice(0, 300) : ''); } }
class Ist {
  constructor(ad) { this.ad = ad; this.cerez = ''; }
  async r(yol, { method = 'GET', body, ham, h = {} } = {}) {
    const hh = { 'x-naber': '1', cookie: this.cerez, ...h };
    if (body !== undefined) hh['content-type'] = 'application/json';
    const res = await fetch(BASE + yol, { method, headers: hh, body: ham ?? (body !== undefined ? JSON.stringify(body) : undefined) });
    const sc = res.headers.getSetCookie?.() || [];
    for (const c of sc) { const m = c.match(/^oturum=([^;]*)/); if (m) this.cerez = `oturum=${m[1]}`; }
    const t = res.headers.get('content-type') || '';
    const v = t.includes('json') ? await res.json() : await res.arrayBuffer();
    return { durum: res.status, v };
  }
  get = (y) => this.r(y);
  post = (y, b) => this.r(y, { method: 'POST', body: b ?? {} });
  put = (y, b) => this.r(y, { method: 'PUT', body: b ?? {} });
  del = (y) => this.r(y, { method: 'DELETE' });
}
const ek = Date.now().toString(36).slice(-4);
const admin = new Ist('admin');
let r = await admin.post('/api/giris', { kullanici_adi: 'admin', sifre: ADMIN_SIFRE });
ok(r.durum === 200, 'admin giriş', r.v);
async function kullanici(ad, plan) {
  const kadi = `${ad}${ek}`;
  const r = await admin.post('/api/admin/kullanicilar', { kullanici_adi: kadi, ad: ad[0].toUpperCase() + ad.slice(1), sifre: 'sifre123', plan });
  if (r.durum !== 200) throw new Error(JSON.stringify(r.v));
  const i = new Ist(ad); await i.post('/api/giris', { kullanici_adi: kadi, sifre: 'sifre123' });
  const b = await i.get('/api/ben'); i.u = b.v.user; return i;
}
const ali = await kullanici('ali', 'normal');
const ayse = await kullanici('ayse', 'premium');
const mert = await kullanici('mert', 'kral');
const zeynep = await kullanici('zeynep', 'normal');
console.log('kullanıcılar hazır', ali.u.arkadas_kodu, ayse.u.arkadas_kodu);



const bekle = (ms) => new Promise((z) => setTimeout(z, ms));
// arkadaşlık + grup
await ali.post('/api/arkadaslar/istek', { kod: ayse.u.arkadas_kodu });
await ayse.post('/api/arkadaslar/istek', { kod: ali.u.arkadas_kodu });
await mert.post('/api/arkadaslar/istek', { kod: ayse.u.arkadas_kodu });
await ayse.post('/api/arkadaslar/istek', { kod: mert.u.arkadas_kodu });
await mert.post('/api/arkadaslar/istek', { kod: ali.u.arkadas_kodu });
await ali.post('/api/arkadaslar/istek', { kod: mert.u.arkadas_kodu });
r = await ayse.post('/api/gruplar', { ad: 'Test 2.5', uyeler: [ali.u.id, mert.u.id] });
const g = r.v.id;
ok(r.durum === 200 && r.v.eklenen === 2, 'grup kuruldu', r.v);
const bb = (await ali.post('/api/sohbetler/birebir', { user_id: ayse.u.id })).v.id;





console.log('# Sabitle / arşiv');
r = await ali.put(`/api/sohbetler/${g}/kisisel`, { sabit: true });
ok(r.durum === 200, 'sabitlendi');
r = await ali.get('/api/sohbetler');
ok(r.v.sohbetler.find((s) => s.id === g).sabit > 0, 'listede sabit', r.v.sohbetler.find((s) => s.id === g));
await ali.put(`/api/sohbetler/${bb}/kisisel`, { sabit: true });
await ali.put(`/api/sohbetler/genel/kisisel`, { sabit: true });
const kb = (await ali.post('/api/sohbetler/birebir', { user_id: mert.u.id })).v.id;
r = await ali.put(`/api/sohbetler/${kb}/kisisel`, { sabit: true });
ok(r.durum === 400, '4. sabitleme reddedildi', r.v);
r = await ali.put(`/api/sohbetler/${g}/kisisel`, { arsiv: true });
r = await ali.get('/api/sohbetler');
const ga = r.v.sohbetler.find((s) => s.id === g);
ok(ga.arsiv === true && ga.sabit === 0, 'arşivlenince sabit kalkar', ga);
ok(!(await ayse.get('/api/sohbetler')).v.sohbetler.find((s) => s.id === g).arsiv, 'arşiv kişiye özel');

console.log('# Profil');
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Array(100).fill(0)]);
r = await ali.r('/api/dosya?tip=avatar', { method: 'POST', ham: png, h: { 'content-type': 'application/octet-stream' } });
const av = r.v.id;
r = await ali.put('/api/ben/profil', { foto_id: av, hakkinda: 'Kahve > çay' });
ok(r.durum === 200, 'profil güncellendi', r.v);
r = await ali.get('/api/ben');
ok(r.v.user.foto_id === av && r.v.user.hakkinda === 'Kahve > çay', '/api/ben profil', r.v.user);
r = await ayse.get(`/api/kisiler/${ali.u.id}`);
ok(r.durum === 200 && r.v.foto_id === av && r.v.hakkinda === 'Kahve > çay' && r.v.ortak_gruplar.length === 1, 'ayşe ali profilini görüyor', r.v);
r = await zeynep.get(`/api/kisiler/${ali.u.id}`);
ok(r.durum === 404, 'ilgisi olmayan göremez');
r = await ayse.get(`/api/sohbetler/${g}/mesajlar`);
r = await ayse.get(`/api/sohbetler/${bb}`);
ok(r.v.karsi.foto_id === av && r.v.karsi.hakkinda === 'Kahve > çay', 'birebir bilgisinde foto+hakkında', r.v.karsi);
r = await zeynep.put('/api/ben/profil', { foto_id: av });
ok(r.durum === 400, 'başkasının fotoğrafı kullanılamaz');

console.log('# Grup açıklaması + davet linki');
r = await ayse.put(`/api/sohbetler/${g}`, { aciklama: 'Hafta sonu planları' });
ok(r.durum === 200, 'açıklama');
r = await mert.put(`/api/sohbetler/${g}`, { aciklama: 'x' });
ok(r.durum === 403, 'üye açıklama değiştiremez');
r = await ayse.post(`/api/sohbetler/${g}/davet-linki`, {});
const dk = r.v.davet_kodu;
ok(r.durum === 200 && dk, 'davet linki', r.v);
r = await ayse.get(`/api/sohbetler/${g}`);
ok(r.v.aciklama === 'Hafta sonu planları' && r.v.davet_kodu === dk, 'detayda açıklama + kod');
ok(!(await mert.get(`/api/sohbetler/${g}`)).v.davet_kodu, 'üye kodu görmez');
r = await zeynep.get(`/api/davet/${dk}`);
ok(r.durum === 200 && r.v.ad === 'Test 2.5' && r.v.uye_sayisi === 3 && !r.v.uyeyim, 'davet önizleme', r.v);
r = await zeynep.post(`/api/davet/${dk}`);
ok(r.durum === 200 && r.v.id === g, 'zeynep linkle katıldı', r.v);
ok((await zeynep.get(`/api/sohbetler/${g}`)).durum === 200, 'zeynep üye');
r = await ayse.post(`/api/sohbetler/${g}/davet-linki`, { kapat: true });
ok((await mert.get(`/api/davet/${dk}`)).durum === 404, 'kapatılan link geçersiz');

console.log('# Medya galerisi');
await ali.post(`/api/sohbetler/${g}/mesajlar`, { tip: 'metin', metin: 'bak https://ornek.com' });
await ali.post(`/api/sohbetler/${g}/mesajlar`, { tip: 'gif', url: 'https://media1.giphy.com/media/abc/giphy.gif' });
r = await mert.get(`/api/sohbetler/${g}/medya?tur=link`);
ok(r.v.mesajlar.length === 1, 'linkler', r.v);
r = await mert.get(`/api/sohbetler/${g}/medya?tur=medya`);
ok(r.v.mesajlar.length === 1 && r.v.mesajlar[0].tip === 'gif', 'medya', r.v);
r = await zeynep.get(`/api/sohbetler/${g}/medya?tur=link`);
ok(r.v.mesajlar.length === 1, 'katıldıktan sonraki linkleri görür', r);

console.log('# Durum');
r = await ali.post('/api/durumlar', { tip: 'metin', metin: 'Bugün harika', renk: '#FF6B6B' });
const d1 = r.v.id;
ok(r.durum === 200 && d1, 'metin durumu', r.v);
r = await ayse.get('/api/guncellemeler?son=1');
ok(r.v.bekleyen?.durum === 1, 'ayşe yeni durum sayısı', r.v.bekleyen);
r = await ayse.get('/api/durumlar');
ok(r.v.arkadaslar.length === 1 && r.v.arkadaslar[0].kisi.id === ali.u.id && !r.v.arkadaslar[0].hepsi_goruldu, 'ayşe ali durumunu görüyor', r.v);
r = await zeynep.get('/api/durumlar');
ok(r.v.arkadaslar.length === 0, 'arkadaş olmayan görmez');
r = await zeynep.post(`/api/durumlar/${d1}/gor`);
ok(r.durum === 404, 'arkadaş olmayan görüntüleyemez');
await ayse.post(`/api/durumlar/${d1}/gor`);
r = await ayse.get('/api/durumlar');
ok(r.v.arkadaslar[0].hepsi_goruldu, 'görüldü');
r = await ali.get('/api/durumlar');
ok(r.v.benim.length === 1 && r.v.benim[0].goren_sayisi === 1, 'ali görenleri sayıyor', r.v.benim);
r = await ali.get(`/api/durumlar/${d1}/gorenler`);
ok(r.v.gorenler.length === 1 && r.v.gorenler[0].id === ayse.u.id, 'görenler listesi');
r = await ayse.get(`/api/durumlar/${d1}/gorenler`);
ok(r.durum === 404, 'başkasının görenleri gizli');
r = await ali.r('/api/dosya?tip=durum', { method: 'POST', ham: png, h: { 'content-type': 'application/octet-stream' } });
r = await ali.post('/api/durumlar', { tip: 'gorsel', dosya_id: r.v.id, metin: 'manzara' });
ok(r.durum === 200, 'fotoğraf durumu');
r = await ali.del(`/api/durumlar/${d1}`);
ok((await ali.get('/api/durumlar')).v.benim.length === 1, 'durum silindi');

console.log(hatalar ? `\n${hatalar} HATA` : '\nHEPSİ GEÇTİ');
process.exit(hatalar ? 1 : 0);
