// 001 ses özellikleri testleri: node v001.mjs <adres> <admin-şifresi> (mockllm.cjs çalışıyor olmalı)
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

const fs = await import('node:fs');
const yol = new URL('.', import.meta.url).pathname;
const bekle = (ms) => new Promise((z) => setTimeout(z, ms));
for (const [a, b] of [[ali, ayse], [ali, mert]]) { await a.post('/api/arkadaslar/istek', { kod: b.u.arkadas_kodu }); await b.post('/api/arkadaslar/istek', { kod: a.u.arkadas_kodu }); }
const bb = (await ali.post('/api/sohbetler/birebir', { user_id: ayse.u.id })).v.id;
const webm = new Uint8Array(3000); webm.set([0x1a, 0x45, 0xdf, 0xa3]); for (let i = 4; i < webm.length; i++) webm[i] = (i * 7) & 255;
const yukle = async (k, tip = 'ses') => (await k.r(`/api/dosya?tip=${tip}`, { method: 'POST', ham: webm, h: { 'content-type': 'application/octet-stream' } })).v;

console.log('# Özellikler / ElevenLabs');
r = await ali.get('/api/ben');
ok(r.v.ozellikler && !('ses' in r.v.ozellikler) && r.v.ozellikler.kumru, 'ozellikler.ses yok, kumru açık', r.v.ozellikler);
r = await ali.post('/api/ai/seslendir', {});
ok(r.durum === 404, 'eski seslendir rotası yok', r.durum);

console.log('# Plan süresi');
let d = await yukle(ali);
r = await ali.post(`/api/sohbetler/${bb}/mesajlar`, { tip: 'ses', dosya_id: d.id, sure: 75 });
ok(r.durum === 400 && r.v.premium, 'normal: 75 sn reddedilir (Premium)', r.v);
r = await ali.post(`/api/sohbetler/${bb}/mesajlar`, { tip: 'ses', dosya_id: d.id, sure: 58 });
ok(r.durum === 200 && r.v.mesaj.sure === 58, 'normal: 58 sn gider', r.v);
const s1 = r.v.mesaj;
d = await yukle(ayse);
r = await ayse.post(`/api/sohbetler/${bb}/mesajlar`, { tip: 'ses', dosya_id: d.id, sure: 119 });
ok(r.durum === 200 && r.v.mesaj.sure === 119, 'premium: 119 sn gider', r.v);
d = await yukle(ayse);
r = await ayse.post(`/api/sohbetler/${bb}/mesajlar`, { tip: 'ses', dosya_id: d.id, sure: 130 });
ok(r.durum === 400 && !r.v.premium, 'premium: 130 sn reddedilir', r.v);

console.log('# Yazıya çevir');
r = await mert.post(`/api/mesajlar/${s1.id}/yaziya`);
ok(r.durum === 404, 'üye olmayan çeviremez', r.v);
r = await ayse.post(`/api/mesajlar/${s1.id}/yaziya`);
ok(r.durum === 200 && r.v.ceviri === 'Selam, bu bir deneme sesli mesajı.' && r.v.kalan === 29, 'premium çevirdi (kalan 29)', r.v);
r = await ali.post(`/api/mesajlar/${s1.id}/yaziya`);
ok(r.durum === 200 && r.v.ceviri && r.v.kalan === undefined, 'zaten çevrilmiş: hak harcamaz', r.v);
r = await ali.get(`/api/sohbetler/${bb}/mesajlar`);
ok(r.v.mesajlar.find((m) => m.id === s1.id)?.ceviri === 'Selam, bu bir deneme sesli mesajı.', 'karşı taraf kayıtlı metni görür');
r = await ali.post(`/api/sohbetler/${bb}/mesajlar`, { tip: 'metin', metin: 'yazı' });
r = await ali.post(`/api/mesajlar/${r.v.mesaj.id}/yaziya`);
ok(r.durum === 404, 'metin mesajı çevrilmez');
const sesler = [];
for (let i = 0; i < 6; i++) { d = await yukle(ayse); sesler.push((await ayse.post(`/api/sohbetler/${bb}/mesajlar`, { tip: 'ses', dosya_id: d.id, sure: 5 })).v.mesaj.id); }
for (let i = 0; i < 5; i++) { r = await ali.post(`/api/mesajlar/${sesler[i]}/yaziya`); if (r.durum !== 200) break; }
ok(r.durum === 200 && r.v.kalan === 0, 'normal: 5 çeviri', r.v);
r = await ali.post(`/api/mesajlar/${sesler[5]}/yaziya`);
ok(r.durum === 429 && r.v.hak && r.v.tur === 'ceviri', 'normal: 6. çeviri hak bitti', r.v);
r = await ali.post(`/api/mesajlar/${sesler[0]}/yaziya`);
ok(r.durum === 200 && r.v.ceviri, 'hak bitse de çevrilmişi görür', r.v);

console.log('# Herkesten sil');
r = await ayse.r(`/api/mesajlar/${sesler[0]}?herkes=1`, { method: 'DELETE' });
r = await ali.get(`/api/sohbetler/${bb}/mesajlar`);
const sil = r.v.mesajlar.find((m) => m.id === sesler[0]);
ok(sil.silindi && !sil.ceviri && !sil.dosya, 'silinen sesli mesajın yazısı da gider', sil);

console.log('# Tek dinlemelik');
r = await ayse.r('/api/dosya?tip=tek&ses=1', { method: 'POST', ham: webm, h: { 'content-type': 'application/octet-stream' } });
ok(r.durum === 200 && r.v.mime === 'audio/webm', 'tek ses yüklendi audio/webm', r.v);
r = await ayse.post(`/api/sohbetler/${bb}/mesajlar`, { tip: 'tek', dosya_id: r.v.id, sure: 9 });
ok(r.durum === 200 && r.v.mesaj.sure === 9 && r.v.mesaj.dosya.mime === 'audio/webm', 'tek dinlemelik gönderildi', r.v);
const tk = r.v.mesaj.id;
r = await ali.post(`/api/mesajlar/${tk}/yaziya`);
ok(r.durum === 404, 'tek dinlemelik yazıya çevrilmez');
r = await ali.r(`/api/mesajlar/${tk}/ac`, { method: 'POST' });
ok(r.durum === 200 && r.v.byteLength === 3000, 'web/iPhone da açar (ses)', r.durum);
r = await ali.r(`/api/mesajlar/${tk}/ac`, { method: 'POST' });
ok(r.durum === 410, 'ikinci kez açılmaz', r.durum);

console.log('# Kumru sesli');
r = await ali.r('/api/ai/sesli?sure=4', { method: 'POST', ham: webm, h: { 'content-type': 'audio/webm' } });
ok(r.durum === 200 && r.v.metin === 'Selam, bu bir deneme sesli mesajı.' && r.v.kalan === 9, 'sesli soru yazıya döndü (kalan 9)', r.v);
r = await ali.r('/api/ai/sesli', { method: 'POST', ham: new Uint8Array([1, 2, 3, 4, 5]), h: { 'content-type': 'audio/webm' } });
ok(r.durum === 400, 'ses olmayan veri reddedilir', r.v);
r = await ali.post('/api/ai/sohbet', { mesajlar: [{ rol: 'ben', metin: 'Nasılsın?' }], mod: 'sesli' });
ok(r.durum === 200 && r.v.cevap.startsWith('Kısa cevap'), 'sesli modda kısa cevap', r.v);
for (let i = 0; i < 9; i++) { r = await ali.r('/api/ai/sesli?sure=4', { method: 'POST', ham: webm, h: { 'content-type': 'audio/webm' } }); if (r.durum === 429 && !r.v.hak) { await bekle(61000); i--; } }
r = await ali.r('/api/ai/sesli?sure=4', { method: 'POST', ham: webm, h: { 'content-type': 'audio/webm' } });
ok(r.durum === 429 && r.v.hak && r.v.tur === 'kumruSes', 'normal: 11. sesli soru hak bitti', r.v);

console.log('# Yedek servis + istatistik');
fs.writeFileSync(yol + 'whisper429', '1');
d = await yukle(ayse);
const s2 = (await ayse.post(`/api/sohbetler/${bb}/mesajlar`, { tip: 'ses', dosya_id: d.id, sure: 5 })).v.mesaj.id;
r = await mert.r(`/api/mesajlar/${s2}/yaziya`, { method: 'POST' });
ok(r.durum === 404, 'mert üye değil');
r = await ayse.post(`/api/mesajlar/${s2}/yaziya`);
ok(r.durum === 200 && r.v.ceviri === 'Yedekten çevrildi.', 'Whisper 429 → yedek servis', r.v);
fs.unlinkSync(yol + 'whisper429');
r = await admin.get('/api/admin/istatistik');
const ai = r.v.ai || [];
ok(ai.length === 3 && ai[0].kullanilan >= 7 && ai[1].kullanilan >= 70 && ai[1].sinir === 28800 && ai[2].kullanilan >= 1, 'istatistikte Whisper kullanımı', ai);

console.log(hatalar ? `\n${hatalar} HATA` : '\nHEPSİ GEÇTİ');
process.exit(hatalar ? 1 : 0);
