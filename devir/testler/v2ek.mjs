// v2 ek testler: node v2api.mjs http://127.0.0.1:4000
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


console.log('# Kod yenileme');
const eskiKod = ali.u.arkadas_kodu;
r = await ali.post('/api/ben/kod-yenile');
ok(r.durum === 200 && /^[A-Z0-9]{3}-[A-Z0-9]{3}$/.test(r.v.arkadas_kodu) && r.v.arkadas_kodu !== eskiKod, 'kod yenilendi', r.v);
const yeniKod = r.v.arkadas_kodu;
r = await zeynep.post('/api/arkadaslar/istek', { kod: eskiKod });
ok(r.durum === 404, 'eski kod geçersiz', r.v);
r = await ali.get('/api/ben');
ok(r.v.user.arkadas_kodu === yeniKod, '/api/ben yeni kodu döndürüyor');

console.log('# Grup: kodla ekleme');
await mert.post('/api/arkadaslar/istek', { kod: ayse.u.arkadas_kodu });
await ayse.post('/api/arkadaslar/istek', { kod: mert.u.arkadas_kodu });
r = await mert.post('/api/gruplar', { ad: 'Kod Grubu', uyeler: [ayse.u.id], kodlar: ['ZZZ-ZZZ'] });
ok(r.durum === 404, 'olmayan kodla grup kurulmaz', r.v);
r = await mert.get('/api/sohbetler');
ok(!r.v.sohbetler.some((s) => s.ad === 'Kod Grubu'), 'yarım grup oluşmadı');
r = await mert.post('/api/gruplar', { ad: 'Kod Grubu', uyeler: [ayse.u.id], kodlar: [yeniKod.toLowerCase()] });
ok(r.durum === 200 && r.v.eklenen === 1 && r.v.davet === 1, 'arkadaş eklendi, kodla eklenen arkadaş olmayana davet', r.v);
const g = r.v.id;
r = await ali.get('/api/arkadaslar');
ok(r.v.davetler.length === 1, 'ali davet aldı', r.v.davetler);
r = await ali.post(`/api/davetler/${r.v.davetler[0].id}`, { islem: 'kabul' });
ok(r.durum === 200, 'ali daveti kabul etti', r.v);
r = await mert.post(`/api/sohbetler/${g}/uyeler`, { kodlar: [zeynep.u.arkadas_kodu] });
ok(r.durum === 200 && r.v.davet === 1, 'sonradan kodla ekleme → davet', r.v);

console.log('# Gruptan arkadaşlık isteği');
r = await ali.post('/api/arkadaslar/istek', { user_id: ayse.u.id });
ok(r.durum === 200 && r.v.gonderildi, 'ali aynı gruptaki ayşeye kodsuz istek attı', r.v);
r = await ali.post('/api/arkadaslar/istek', { user_id: zeynep.u.id });
ok(r.durum === 404, 'aynı grupta olmayana kodsuz istek yok', r.v);
r = await ayse.post('/api/arkadaslar/istek', { user_id: ali.u.id });
ok(r.v.arkadas === true, 'karşı istek → arkadaş', r.v);

console.log('# Anket sona erdi');
r = await mert.post(`/api/sohbetler/${g}/mesajlar`, { tip: 'anket', anket: { soru: 'Nereye?', secenekler: ['A', 'B'] } });
ok(r.durum === 200 && !r.v.mesaj.bitis && r.v.mesaj.anket.bitis > Date.now() + 29 * 86400000, 'anket mesajı bitişsiz, anket 30 gün', r.v.mesaj);
console.log('ANKET_ID', r.v.mesaj.id, 'GRUP', g);
console.log(hatalar ? `\n${hatalar} HATA` : '\nHEPSİ GEÇTİ');
process.exit(hatalar ? 1 : 0);
