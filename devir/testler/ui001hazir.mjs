// UI testi için veri hazırlar (ui001.json yazar): node ui001hazir.mjs <adres> <admin-şifresi>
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

for (const [a, b] of [[ali, ayse]]) { await a.post('/api/arkadaslar/istek', { kod: b.u.arkadas_kodu }); await b.post('/api/arkadaslar/istek', { kod: a.u.arkadas_kodu }); }
const bb = (await ali.post('/api/sohbetler/birebir', { user_id: ayse.u.id })).v.id;
const webm = new Uint8Array(3000); webm.set([0x1a, 0x45, 0xdf, 0xa3]);
const yukle = async (k) => (await k.r('/api/dosya?tip=ses', { method: 'POST', ham: webm, h: { 'content-type': 'application/octet-stream' } })).v;
await ayse.post(`/api/sohbetler/${bb}/mesajlar`, { tip: 'metin', metin: 'Merhaba Ali' });
await ayse.post(`/api/sohbetler/${bb}/mesajlar`, { tip: 'metin', metin: 'İkinci mesaj' });
await ali.post(`/api/sohbetler/${bb}/mesajlar`, { tip: 'ses', dosya_id: (await yukle(ali)).id, sure: 4 });
const ids = [];
for (let i = 0; i < 6; i++) ids.push((await ayse.post(`/api/sohbetler/${bb}/mesajlar`, { tip: 'ses', dosya_id: (await yukle(ayse)).id, sure: 3 })).v.mesaj.id);
for (let i = 0; i < 5; i++) await ali.post(`/api/mesajlar/${ids[i]}/yaziya`);
await ayse.post(`/api/sohbetler/${bb}/mesajlar`, { tip: 'metin', metin: 'Son mesaj' });
console.log(JSON.stringify({ ali: ali.u.kullanici_adi, ayse: ayse.u.kullanici_adi, bb, son: ids[5] }));
