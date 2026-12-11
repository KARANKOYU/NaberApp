// Sunucu çekirdeği yardımcıları. Web standardı Request/Response kullanır;
// hem Node (vps) hem Cloudflare Workers (ucretsiz) üzerinde çalışır.

export class HttpHata extends Error {
  constructor(durum, mesaj, ek) {
    super(mesaj);
    this.durum = durum;
    this.ek = ek;
  }
}

export const hata = (durum, mesaj, ek) => new HttpHata(durum, mesaj, ek);

export function json(veri, durum = 200, basliklar = {}) {
  return new Response(JSON.stringify(veri), {
    status: durum,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...basliklar },
  });
}

export const simdi = () => Date.now();
export const GUN = 24 * 60 * 60 * 1000;

const ALFABE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const KOD_ALFABE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function rastgele(uzunluk = 16, alfabe = ALFABE) {
  const b = new Uint8Array(uzunluk);
  crypto.getRandomValues(b);
  let s = '';
  // 256 % 62 yanlılığı bu kullanım için önemsiz; yine de reddetme örneklemesi yapalım
  const sinir = 256 - (256 % alfabe.length);
  let i = 0;
  while (s.length < uzunluk) {
    if (i >= b.length) { crypto.getRandomValues(b); i = 0; }
    const v = b[i++];
    if (v < sinir) s += alfabe[v % alfabe.length];
  }
  return s;
}

export const yeniId = () => rastgele(16);
export const testId = () => rastgele(8);
export function arkadasKodu() {
  const k = rastgele(6, KOD_ALFABE);
  return `${k.slice(0, 3)}-${k.slice(3)}`;
}

// Metin girdisi: kırp, kontrol karakterlerini at, uzunluk sınırla
export function metin(v, max, { bos = false, alan = 'Alan' } = {}) {
  if (v === undefined || v === null) v = '';
  if (typeof v !== 'string') v = String(v);
  // eslint-disable-next-line no-control-regex
  v = v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (!bos && !v) throw hata(400, `${alan} boş olamaz`);
  if ([...v].length > max) throw hata(400, `${alan} en fazla ${max} karakter olabilir`);
  return v;
}

export function tamsayi(v, { min = -Infinity, max = Infinity, alan = 'Değer' } = {}) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw hata(400, `${alan} geçersiz`);
  return n;
}

export function cerezleriOku(request) {
  const c = request.headers.get('cookie') || '';
  const out = {};
  for (const parca of c.split(';')) {
    const i = parca.indexOf('=');
    if (i < 0) continue;
    out[parca.slice(0, i).trim()] = decodeURIComponent(parca.slice(i + 1).trim());
  }
  return out;
}

export function cerez(ad, deger, { maxAge, guvenli }) {
  let s = `${ad}=${encodeURIComponent(deger)}; Path=/; HttpOnly; SameSite=Lax`;
  if (guvenli) s += '; Secure';
  if (maxAge !== undefined) s += `; Max-Age=${maxAge}`;
  return s;
}

const enc = new TextEncoder();

export async function hmac(gizli, veri) {
  const anahtar = await crypto.subtle.importKey('raw', enc.encode(gizli), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const imza = await crypto.subtle.sign('HMAC', anahtar, enc.encode(veri));
  return b64url(new Uint8Array(imza));
}

export function b64url(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function esitMi(a, b) {
  // Sabit zamanlı karşılaştırma
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const ea = enc.encode(a), eb = enc.encode(b);
  let fark = ea.length ^ eb.length;
  const n = Math.max(ea.length, eb.length);
  for (let i = 0; i < n; i++) fark |= (ea[i] || 0) ^ (eb[i] || 0);
  return fark === 0;
}

export function jsonOku(s, varsayilan) {
  try { return JSON.parse(s); } catch { return varsayilan; }
}

// Kullanıcıyı başkalarına gösterilecek kısa haliyle döndür
export function herkeseAcikKullanici(u) {
  if (!u) return null;
  return {
    id: u.id,
    ad: u.ad,
    soyad: u.soyad,
    kullanici_adi: u.kullanici_adi,
    plan: u.plan,
    isim_rengi: u.plan === 'kral' ? u.isim_rengi || null : null,
  };
}

// HTML kaçışı (sunucu tarafında üretilen tek HTML: Open Graph etiketleri)
export function htmlKacis(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Türkçe iyelik eki: Mert → Mert'in, Kraliso → Kraliso'nun
const UNLULER = 'aeıioöuüAEIİOÖUÜ';
function sonUnlu(s) {
  for (let i = s.length - 1; i >= 0; i--) if (UNLULER.includes(s[i])) return s[i].toLocaleLowerCase('tr');
  return 'e';
}
export function iyelik(isim) {
  isim = String(isim || '').trim();
  if (!isim) return '';
  const u = sonUnlu(isim);
  const unluyleBiter = UNLULER.includes(isim[isim.length - 1]);
  const ek = { a: 'ın', ı: 'ın', e: 'in', i: 'in', o: 'un', u: 'un', ö: 'ün', ü: 'ün' }[u] || 'in';
  return `${isim}'${unluyleBiter ? 'n' : ''}${ek}`;
}
