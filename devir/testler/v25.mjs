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

console.log('# Gizli oy + sonuçlar oy verince');
r = await ayse.post(`/api/sohbetler/${g}/mesajlar`, { tip: 'anket', anket: { soru: 'Gizli?', secenekler: ['A', 'B'], anonim: true, sonuc_gizli: true } });
const an = r.v.mesaj;
ok(r.durum === 200 && an.anket.anonim && an.anket.sonuc_gizli && Array.isArray(an.anket.sayilar), 'gizli anket (sahibi sonuçları görür)', an.anket);
let am = (await ali.get(`/api/sohbetler/${g}/mesajlar`)).v.mesajlar.find((m) => m.id === an.id);
ok(am.anket.sayilar === null && am.anket.kisi === null && am.anket.oylar.length === 0, 'oy vermeyen sonuç göremez', am.anket);
r = await mert.post(`/api/mesajlar/${an.id}/oy`, { secimler: [1] });
ok(r.durum === 200 && r.v.mesaj.anket.sayilar[1] === 1 && r.v.mesaj.anket.oylar.length === 0 && r.v.mesaj.anket.benim[0] === 1, 'mert oy verdi: sayıları görür, kimin verdiği yok', r.v.mesaj?.anket);
am = (await ali.get(`/api/sohbetler/${g}/mesajlar`)).v.mesajlar.find((m) => m.id === an.id);
ok(am.anket.sayilar === null, 'ali hâlâ göremiyor');
r = await ayse.get(`/api/sohbetler/${g}/mesajlar`);
const aa = r.v.mesajlar.find((m) => m.id === an.id).anket;
ok(aa.sayilar[1] === 1 && aa.oylar.length === 0, 'sahibi de kimin oy verdiğini görmez (gizli oy)', aa);
r = await admin.get(`/api/admin/sohbetler/${g}/mesajlar`);
const ad = r.v.mesajlar.find((m) => m.id === an.id).anket;
ok(ad.oylar.length === 1, 'admin oyları görür', ad);
r = await ayse.post(`/api/sohbetler/${g}/mesajlar`, { tip: 'anket', anket: { soru: 'Açık?', secenekler: ['X', 'Y'] } });
r = await ali.post(`/api/mesajlar/${r.v.mesaj.id}/oy`, { secimler: [0] });
ok(r.v.mesaj.anket.oylar.length === 1 && r.v.mesaj.anket.oylar[0].u === ali.u.id, 'normal ankette oylar görünür');

console.log('# İlet + yıldız + bilgi');
r = await ali.post(`/api/sohbetler/${g}/mesajlar`, { tip: 'metin', metin: 'İletilecek mesaj' });
const im = r.v.mesaj;
r = await ali.post(`/api/mesajlar/${im.id}/ilet`, { sohbetler: [bb, 'yokboyle'] });
ok(r.durum === 404, 'üyesi olmadığı sohbete iletilemez', r.v);
r = await ali.post(`/api/mesajlar/${im.id}/ilet`, { sohbetler: [bb] });
ok(r.durum === 200 && r.v.iletilen === 1, 'birebire iletildi', r.v);
r = await ayse.get(`/api/sohbetler/${bb}/mesajlar`);
const il = r.v.mesajlar.find((m) => m.metin === 'İletilecek mesaj');
ok(il && il.iletildi === true && il.gonderen_id === ali.u.id, 'ayşe iletilmiş mesajı görüyor', il);
r = await zeynep.post(`/api/mesajlar/${im.id}/ilet`, { sohbetler: ['genel'] });
ok(r.durum === 404, 'grupta olmayan iletemez');
r = await ali.post(`/api/mesajlar/${an.id}/ilet`, { sohbetler: [bb] });
ok(r.durum === 400, 'anket iletilemez');
r = await ayse.post(`/api/mesajlar/${im.id}/yildiz`, { yildiz: true });
ok(r.durum === 200, 'yıldızlandı');
r = await ayse.get('/api/yildizli');
ok(r.v.mesajlar.length === 1 && r.v.mesajlar[0].id === im.id && r.v.mesajlar[0].yildiz, 'yıldızlı listede', r.v);
r = await ayse.get(`/api/sohbetler/${g}/mesajlar`);
ok(r.v.mesajlar.find((m) => m.id === im.id).yildiz === true, 'mesajda yıldız işareti');
ok(!(await ali.get(`/api/sohbetler/${g}/mesajlar`)).v.mesajlar.find((m) => m.id === im.id).yildiz, 'yıldız kişiye özel');
await ayse.post(`/api/mesajlar/${im.id}/yildiz`, { yildiz: false });
ok((await ayse.get('/api/yildizli')).v.mesajlar.length === 0, 'yıldız kaldırıldı');
await ayse.post(`/api/sohbetler/${g}/okundu`, { id: im.id });
r = await ali.get(`/api/mesajlar/${im.id}/bilgi`);
ok(r.durum === 200 && r.v.okuyan.length === 1 && r.v.okuyan[0].id === ayse.u.id && r.v.kalan === 1, 'mesaj bilgisi: ayşe okudu, mert okumadı', r.v);
r = await ayse.get(`/api/mesajlar/${im.id}/bilgi`);
ok(r.durum === 404, 'başkasının mesaj bilgisi yok');

console.log('# Yazıyor');
r = await ayse.post(`/api/sohbetler/${g}/yaziyor`);
r = await ali.get(`/api/guncellemeler?son=${Date.now()}&acik=${g}`);
ok(Array.isArray(r.v.yaziyor) && r.v.yaziyor.includes(ayse.u.id), 'ali ayşenin yazdığını görüyor', r.v);
r = await zeynep.get(`/api/guncellemeler?son=${Date.now()}&acik=${g}`);
ok(r.v.yaziyor.length === 0, 'üye olmayan göremez');
await ayse.post(`/api/sohbetler/${g}/mesajlar`, { tip: 'metin', metin: 'yazdım' });
r = await ali.get(`/api/guncellemeler?son=${Date.now()}&acik=${g}`);
ok(r.v.yaziyor.length === 0, 'mesaj gidince yazıyor biter');

console.log('# Sesli mesaj + konum');
const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, ...new Array(200).fill(1)]);
r = await zeynep.r('/api/dosya?tip=ses', { method: 'POST', ham: webm, h: { 'content-type': 'application/octet-stream' } });
ok(r.durum === 200 && r.v.mime === 'audio/webm', 'normal kullanıcı ses yükledi', r.v);
const sesId = r.v.id;
await ayse.post('/api/arkadaslar/istek', { kod: zeynep.u.arkadas_kodu });
await zeynep.post('/api/arkadaslar/istek', { kod: ayse.u.arkadas_kodu });
const zb = (await zeynep.post('/api/sohbetler/birebir', { user_id: ayse.u.id })).v.id;
r = await zeynep.post(`/api/sohbetler/${zb}/mesajlar`, { tip: 'ses', dosya_id: sesId, sure: 7 });
ok(r.durum === 200 && r.v.mesaj.tip === 'ses' && r.v.mesaj.sure === 7 && r.v.mesaj.dosya.mime === 'audio/webm', 'sesli mesaj gönderildi', r.v);
r = await zeynep.post(`/api/sohbetler/${zb}/mesajlar`, { tip: 'dosya', dosya_id: sesId });
ok(r.durum === 400, 'ses dosyası "dosya" olarak gönderilemez');
r = await zeynep.post(`/api/sohbetler/${zb}/mesajlar`, { tip: 'konum', konum: { lat: 41.0082, lon: 28.9784, ad: 'Sultanahmet' } });
ok(r.durum === 200 && r.v.mesaj.url === '41.008200,28.978400' && r.v.mesaj.metin === 'Sultanahmet', 'konum gönderildi', r.v);
r = await zeynep.post(`/api/sohbetler/${zb}/mesajlar`, { tip: 'konum', konum: { lat: 200, lon: 0 } });
ok(r.durum === 400, 'geçersiz konum reddedildi');

console.log('# Zamanlanmış mesaj');
r = await ali.post(`/api/sohbetler/${bb}/mesajlar`, { tip: 'metin', metin: 'Gelecekten selam', zaman: Date.now() + 5000 });
ok(r.durum === 400, 'çok yakın zaman reddedildi');
r = await ali.post(`/api/sohbetler/${bb}/mesajlar`, { tip: 'metin', metin: 'Gelecekten selam', zaman: Date.now() + 120000 });
ok(r.durum === 200 && r.v.planli?.id, 'zamanlandı', r.v);
const pid = r.v.planli.id;
r = await ali.get(`/api/sohbetler/${bb}/planli`);
ok(r.v.planli.length === 1 && r.v.planli[0].ozet === 'Gelecekten selam', 'zamanlanmışlar listesi', r.v);
ok(!(await ayse.get(`/api/sohbetler/${bb}/mesajlar`)).v.mesajlar.some((m) => m.metin === 'Gelecekten selam'), 'henüz gelmedi');
console.log('PLANLI_ID', pid, 'BB', bb, 'G', g);

console.log('# @kumru');
r = await ali.post(`/api/sohbetler/${g}/mesajlar`, { tip: 'metin', metin: '@kumru bu akşam ne yapalım?' });
let kumruMesaj = null;
for (let i = 0; i < 20 && !kumruMesaj; i++) {
  await bekle(300);
  kumruMesaj = (await ayse.get(`/api/sohbetler/${g}/mesajlar`)).v.mesajlar.find((m) => m.tip === 'kumru');
}
ok(kumruMesaj && kumruMesaj.gonderen_id === null && kumruMesaj.yanit_id === r.v.mesaj.id && !/llama|groq/i.test(kumruMesaj.metin), 'Kumru cevap verdi (altyapı adı yok)', kumruMesaj);
r = await ali.post(`/api/sohbetler/${g}/mesajlar`, { tip: 'metin', metin: 'mail@kumru.com yazdım' });
await bekle(1500);
ok((await ayse.get(`/api/sohbetler/${g}/mesajlar`)).v.mesajlar.filter((m) => m.tip === 'kumru').length === 1, 'e-postadaki @kumru tetiklemez');

console.log('# Özet');
for (let i = 0; i < 4; i++) await ayse.post(`/api/sohbetler/${g}/mesajlar`, { tip: 'metin', metin: `mesaj ${i}` });
r = await mert.post(`/api/sohbetler/${g}/ozet`);
ok(r.durum === 200 && r.v.ozet && r.v.adet >= 3, 'okunmamış özeti', r.v);

console.log(hatalar ? `\n${hatalar} HATA` : '\nHEPSİ GEÇTİ');
process.exit(hatalar ? 1 : 0);
