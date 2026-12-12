// Arayüz yardımcıları. Kullanıcıdan gelen HER metin ekrana e() ile kaçışlanarak basılır.

export function e(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export const $ = (sec, kok = document) => kok.querySelector(sec);
export const $$ = (sec, kok = document) => [...kok.querySelectorAll(sec)];

// İnce çizgi ikonlar (tasarımdaki setten)
const P = {
  ok: '<path d="M9 5l7 7-7 7"/>',
  geri: '<path d="M15 5l-7 7 7 7"/>',
  arti: '<path d="M12 5v14M5 12h14"/>',
  indir: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  paylas: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 10.5l6.8-4M8.6 13.5l6.8 4"/>',
  testler: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  sohbet: '<path d="M4 5h16v11H9l-5 4z"/>',
  cikartma: '<path d="M4 4h16v10l-6 6H4z"/><path d="M14 20v-6h6"/>',
  ara: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  ayarlar: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  cop: '<path d="M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3"/>',
  kalem: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>',
  kapat: '<path d="M6 6l12 12M18 6L6 18"/>',
  tik: '<path d="M5 12l5 5 9-10"/>',
  yukari: '<path d="M6 15l6-6 6 6"/>',
  asagi: '<path d="M6 9l6 6 6-6"/>',
  resim: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
  kopyala: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  kilit: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  tac: '<path d="M3 8l4 4 5-7 5 7 4-4-2 11H5z"/>',
  bayrak: '<path d="M5 21V4h11l-2 4 2 4H5"/>',
  cikis: '<path d="M15 4h4v16h-4M10 17l5-5-5-5M15 12H3"/>',
  kalkan: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  ay: '<path d="M20 15A8 8 0 1 1 9 4a7 7 0 0 0 11 11z"/>',
  gunes: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  yildiz: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  kumru: '<path d="M4 14c0-4 3-7 8-7 2 0 3 1 4 2l4-1-2 3c1 4-2 8-7 8-4 0-7-2-7-5z"/><circle cx="14" cy="11" r="1" fill="currentColor"/><path d="M8 19l-2 2M11 20l-1 2"/>',
  ses: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"/>',
  durdur: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  gonder: '<path d="M4 12l16-8-6 16-2-6z"/>',
  kullanici: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  grup: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 19c0-3 3-5 6-5s6 2 6 5M15 14c3 0 6 1.5 6 4.5"/>',
  saat: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  grafik: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  liste: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  surpriz: '<path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
  gulen: '<circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/>',
  mikrofon: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  oynat: '<path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/>',
  duraklat: '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/>',
  yazi: '<path d="M4 6h16M4 10h16M4 14h10M4 18h7"/>',
  sec: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
  menu: '<circle cx="12" cy="5" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="1.6" fill="currentColor" stroke="none"/>',
  atac: '<path d="M20 11.5l-8.2 8.2a5 5 0 0 1-7.1-7.1l8.6-8.6a3.4 3.4 0 0 1 4.8 4.8l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4l7.9-7.9"/>',
  kamera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  yeniSohbet: '<path d="M4 5h16v11H9l-5 4z"/><path d="M12 8v5M9.5 10.5h5"/>',
  kisiEkle: '<circle cx="10" cy="8" r="4"/><path d="M3 21c0-4 3-6 7-6 1.5 0 3 .3 4 1M18 14v6M15 17h6"/>',
  dosya: '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5"/>',
  konum: '<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  durum: '<circle cx="12" cy="12" r="9" stroke-dasharray="4 2.6"/><circle cx="12" cy="12" r="4"/>',
  arsiv: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v11h14V9M10 13h4"/>',
  bilgi: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  dil: '<path d="M4 6h16M4 12h10M4 18h7"/>',
};

export function ikon(ad, boyut = 22, kalinlik = 2) {
  return `<svg width="${boyut}" height="${boyut}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${kalinlik}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[ad] || ''}</svg>`;
}

export const okIkon = () => `<span class="ok">${ikon('ok', 20)}</span>`;

// ----- Üst çubuk (WhatsApp gibi): başlık, geri, sağda tema düğmesi ve ⋮ menüsü -----
// Mesaj yazı boyutu (WhatsApp'taki gibi): kucuk | orta | buyuk
export const YAZI_BOYUTLARI = { kucuk: 'Küçük', orta: 'Orta', buyuk: 'Büyük' };
export function yaziBoyutuAl() {
  const b = localStorage.getItem('yazi-boyutu');
  return YAZI_BOYUTLARI[b] ? b : 'orta';
}
export function yaziBoyutuUygula(b) {
  if (!YAZI_BOYUTLARI[b]) return;
  document.documentElement.dataset.yazi = b;
  localStorage.setItem('yazi-boyutu', b);
}

export function temaAl() {
  return document.documentElement.dataset.tema === 'acik' ? 'acik' : 'koyu';
}
export function temaDugmesi() {
  const koyu = temaAl() === 'koyu';
  return `<button class="ust-btn" data-tema-degistir aria-label="${koyu ? 'Açık temaya geç' : 'Karanlık temaya geç'}" title="${koyu ? 'Açık tema' : 'Karanlık tema'}">${ikon(koyu ? 'gunes' : 'ay', 22)}</button>`;
}
export function temaUygula(tema) {
  document.documentElement.dataset.tema = tema;
  try { localStorage.setItem('tema', tema); } catch { /* özel mod */ }
  const renk = getComputedStyle(document.documentElement).getPropertyValue('--ust').trim();
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', renk || (tema === 'acik' ? '#ffffff' : '#0b141a'));
  document.querySelectorAll('[data-tema-degistir]').forEach((b) => { b.outerHTML = temaDugmesi(); });
}

/**
 * @param {{baslik:string, marka?:boolean, geri?:string|null, sag?:string, tema?:boolean, menu?:boolean, ekSinif?:string}} o
 */
export function ustBar({ baslik, marka = false, geri = null, sag = '', tema = true, menu = true, ekSinif = '' }) {
  return `<header class="ust-bar ${geri ? 'geri-li' : ''} ${ekSinif}">
    ${geri ? `<a class="ust-btn" href="${e(geri)}" aria-label="Geri">${ikon('geri', 24)}</a>` : ''}
    <h1 class="tasma ${marka ? 'marka' : ''}">${e(baslik)}</h1>
    ${sag}
    ${tema ? temaDugmesi() : ''}
    ${menu ? `<button class="ust-btn" data-genel-menu aria-label="Menü">${ikon('menu', 22)}</button>` : ''}
  </header>`;
}

// ⋮ açılır menü: ogeler = [{ad, ikon?, href?, fn?, tehlike?}]
export function acilirMenu(capa, ogeler, { yukari = false } = {}) {
  document.querySelectorAll('.acilir, .acilir-perde').forEach((x) => x.remove());
  const perde = document.createElement('div');
  perde.className = 'acilir-perde';
  const m = document.createElement('div');
  m.className = 'acilir';
  m.setAttribute('role', 'menu');
  const ikonHtml = (o) => (o.ikon || o.ikonHtml
    ? `<span class="menu-ikon" ${o.renk ? `style="color:${e(o.renk)}"` : ''}>${o.ikonHtml || ikon(o.ikon, 20)}</span>` : '');
  m.innerHTML = ogeler.filter(Boolean).map((o, i) => (o.not ? `<p class="acilir-not">${e(o.not)}</p>` : o.href
    ? `<a role="menuitem" href="${e(o.href)}" data-i="${i}" ${o.dis ? 'data-dis download' : ''} class="${o.tehlike ? 'tehlike-yazi' : ''}">${ikonHtml(o)}${e(o.ad)}</a>`
    : `<button role="menuitem" data-i="${i}" class="${o.tehlike ? 'tehlike-yazi' : ''}">${ikonHtml(o)}${e(o.ad)}</button>`)).join('');
  const liste = ogeler.filter(Boolean);
  document.body.append(perde, m);
  const r = capa.getBoundingClientRect();
  if (yukari) {
    // Düğmenin üstünde açılır (WhatsApp'taki ataç menüsü gibi); ekrandan taşmaz
    m.classList.add('yukari');
    m.style.bottom = `${Math.max(8, window.innerHeight - r.top + 10)}px`;
    m.style.left = `${Math.max(8, Math.min(r.left - 8, window.innerWidth - m.offsetWidth - 8))}px`;
  } else {
    m.style.top = `${Math.max(8, r.top + 4)}px`;
    m.style.right = `${Math.max(8, window.innerWidth - r.right + 4)}px`;
  }
  const kapat = () => { m.remove(); perde.remove(); document.removeEventListener('keydown', tus); };
  const tus = (ev) => { if (ev.key === 'Escape') kapat(); };
  document.addEventListener('keydown', tus);
  perde.addEventListener('click', kapat);
  m.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-i]');
    if (!b) return;
    const o = liste[Number(b.dataset.i)];
    kapat();
    if (o.fn) { ev.preventDefault(); o.fn(); }
  });
  m.querySelector('[data-i]')?.focus();
  return kapat;
}

// ----- Bildirim -----
let toastZaman;
export function toast(mesaj, sure = 2600) {
  const t = document.getElementById('toast');
  t.textContent = mesaj;
  t.classList.add('acik');
  clearTimeout(toastZaman);
  toastZaman = setTimeout(() => t.classList.remove('acik'), sure);
}

// ----- Modal (alt sayfa) -----
export function modal(icerikHtml, { kapatilabilir = true, sinif = '' } = {}) {
  const d = document.createElement('dialog');
  d.className = `modal ${sinif}`;
  d.innerHTML = `<div class="modal-ic"><div class="tutamac"></div>${icerikHtml}</div>`;
  document.body.appendChild(d);
  const kapat = () => { if (d.open) d.close(); };
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (ev) => {
    if (kapatilabilir && ev.target === d) kapat();
    if (ev.target.closest('[data-kapat]')) kapat();
  });
  if (!kapatilabilir) d.addEventListener('cancel', (ev) => ev.preventDefault());
  d.showModal();
  return { el: d, kapat, ic: d.querySelector('.modal-ic') };
}

export function onay(mesaj, { evet = 'Evet', hayir = 'Vazgeç', tehlike = false } = {}) {
  return new Promise((coz) => {
    const m = modal(`
      <h2>${e(mesaj)}</h2>
      <div class="yigin">
        <button class="btn tam ${tehlike ? 'tehlike' : ''}" data-evet>${e(evet)}</button>
        <button class="btn tam ikincil" data-kapat>${e(hayir)}</button>
      </div>`);
    let sonuc = false;
    m.el.querySelector('[data-evet]').onclick = () => { sonuc = true; m.kapat(); };
    m.el.addEventListener('close', () => coz(sonuc));
  });
}

export function premiumKart(ozellik = 'Bu özellik') {
  modal(`
    <div class="yigin premium-kart">
      <div class="tac">${ikon('tac', 32)}</div>
      <h2>Bu özellik Premium</h2>
      <p class="soluk" style="margin:0">${e(ozellik)} Premium ve Kral planlarında var. Ödeme yok: planları yönetici atar. İstiyorsan yöneticiye yaz.</p>
      <button class="btn tam" data-kapat>Tamam</button>
    </div>`);
}

// Günlük plan hakkı bitti (sunucu 429 + { hak: true, tur })
const HAK_AD = { ceviri: 'Yazıya çevir', kumruSes: 'Kumru sesli sohbet' };
const HAK_FAZLA = {
  ceviri: { normal: "<b>Premium'da daha fazla:</b> günde 30 çeviri (Kral'da 100).", premium: "<b>Kral'da daha fazla:</b> günde 100 çeviri." },
  kumruSes: { normal: "<b>Premium'da daha fazla:</b> günde 50 sesli soru (Kral'da 150).", premium: "<b>Kral'da daha fazla:</b> günde 150 sesli soru." },
};
export function hakKart(veri = {}) {
  const fazla = HAK_FAZLA[veri.tur]?.[veri.plan] || '';
  modal(`
    <div class="yigin premium-kart">
      <div class="tac">${ikon('saat', 32)}</div>
      <h2>Bugünkü hakkın doldu</h2>
      <p class="soluk" style="margin:0">${e(HAK_AD[veri.tur] || 'Bu özellik')} için bugünkü ${Number(veri.sinir) || 0} hakkını kullandın. Haklar gece 00:00'da yenilenir.
      ${fazla ? `<br>${fazla} Ödeme yok: planı yönetici atar.` : ''}</p>
      <button class="btn tam" data-kapat>Tamam</button>
    </div>`);
}

// Uzun basma menüyü açtıktan sonra parmak kalkınca gelen tıklama (açılan menünün arka planına düşüp
// onu kapatmasın diye) yutulur
let tiklamaYutBitis = 0;
if (typeof window !== 'undefined') {
  window.addEventListener('click', (ev) => {
    if (Date.now() < tiklamaYutBitis) { tiklamaYutBitis = 0; ev.preventDefault(); ev.stopPropagation(); }
  }, true);
}

export function uzunBas(kok, secici, fn, { haric = 'input, textarea, select, [contenteditable], [data-uzun-haric]', sure = 400 } = {}) {
  let zaman = null;
  let bas = null;
  let son = 0; // son dokunmatik uzun basmanın zamanı
  const iptal = () => { clearTimeout(zaman); zaman = null; bas = null; };
  const hedefBul = (ev) => {
    if (ev.target.closest?.(haric)) return null;
    const h = ev.target.closest?.(secici);
    return h && kok.contains(h) ? h : null;
  };
  kok.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType === 'mouse' || ev.button > 0) return; // farede sağ tık
    const h = hedefBul(ev);
    if (!h) return;
    iptal();
    bas = [ev.clientX, ev.clientY];
    zaman = setTimeout(() => {
      zaman = null;
      bas = null;
      son = Date.now();
      if (navigator.vibrate) try { navigator.vibrate(15); } catch { /* izin yok */ }
      const birak = (e2) => {
        window.removeEventListener('pointerup', birak, true);
        window.removeEventListener('pointercancel', birak, true);
        if (e2.type === 'pointerup') tiklamaYutBitis = Date.now() + 500;
      };
      window.addEventListener('pointerup', birak, true);
      window.addEventListener('pointercancel', birak, true);
      fn(h, ev);
    }, sure);
  });
  kok.addEventListener('pointermove', (ev) => {
    if (bas && Math.hypot(ev.clientX - bas[0], ev.clientY - bas[1]) > 10) iptal();
  });
  kok.addEventListener('pointerup', iptal);
  kok.addEventListener('pointercancel', iptal);
  kok.addEventListener('contextmenu', (ev) => {
    const h = hedefBul(ev);
    if (!h) return;
    ev.preventDefault();
    if (Date.now() - son < 800) return; // Android uzun basmada contextmenu da gönderir: bir kez aç
    iptal();
    fn(h, ev);
  });
}

// ----- Görsel yardımcılar -----
const AVATAR_RENK = ['#A5B4FC', '#FDBA74', '#7DD3FC', '#F9A8D4', '#FDE68A', '#86EFAC', '#5EEAD4', '#FCA5A5', '#C4B5FD', '#BEF264'];
export function renkSec(metin) {
  let h = 0;
  for (const ch of String(metin || '')) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return AVATAR_RENK[h % AVATAR_RENK.length];
}
export function basHarfler(ad, soyad) {
  const a = [...String(ad || '').trim()][0] || '';
  const b = [...String(soyad || '').trim()][0] || [...String(ad || '').trim()][1] || '';
  return (a + b).toLocaleUpperCase('tr');
}
export function avatar(u, sinif = '') {
  return `<span class="avatar ${sinif}" style="background:${renkSec(u?.kullanici_adi || u?.ad)}" aria-hidden="true">${e(basHarfler(u?.ad, u?.soyad))}</span>`;
}
export function rozet(plan) {
  if (plan === 'premium') return '<span class="rozet premium">PREMIUM</span>';
  if (plan === 'kral') return '<span class="rozet kral">KRAL</span>';
  return '';
}
// İsim + rozet (+ Kral özel isim rengi)
export function isimEtiketi(u, { soyadli = false } = {}) {
  const ad = soyadli && u.soyad ? `${u.ad} ${u.soyad}` : u.ad;
  const stil = u.plan === 'kral' && u.isim_rengi ? ` style="color:${e(u.isim_rengi)}"` : '';
  return `<span${stil}>${e(ad)}</span> ${rozet(u.plan)}`;
}

export const KAPAK_RENKLERI = [
  ['#FFB86B', '#FF8A3D', '#FFD3A1'],
  ['#6BD6FF', '#3FA9F5', '#A8E8FF'],
  ['#9B8CFF', '#7A66FF', '#C4BAFF'],
  ['#FF6BB5', '#E8459A', '#FFB0D8'],
  ['#FFE14D', '#FFC21A', '#FFF0A0'],
  ['#C6F432', '#9BD10A', '#E2FF8A'],
  ['#6BFFB8', '#2ED897', '#B5FFDB'],
  ['#FF8F6B', '#FF5E3A', '#FFC2AD'],
];
function kapakStil(renk) {
  const r = KAPAK_RENKLERI[renk % KAPAK_RENKLERI.length] || KAPAK_RENKLERI[0];
  return `--k1:${r[0]};--k2:${r[1]};--k3:${r[2]}`;
}
export function kapakHtml(t, { etiket = '', sinif = '' } = {}) {
  const ic = t.kapak_id
    ? `<img src="/api/dosya/${e(t.kapak_id)}" alt="" loading="lazy">`
    : '<div class="sekil1"></div><div class="sekil2"></div>';
  return `<div class="kapak ${sinif}" role="img" aria-label="Test kapağı" style="${kapakStil(t.renk || 0)}">${ic}${etiket}</div>`;
}
export function miniKapak(t) {
  const ic = t.kapak_id ? `<img src="/api/dosya/${e(t.kapak_id)}" alt="" loading="lazy">` : '<div class="sekil1"></div>';
  return `<div class="mini-kapak" role="img" aria-label="Test kapağı" style="${kapakStil(t.renk || 0)}">${ic}</div>`;
}

// ----- Tarih / metin -----
export function kalanGun(ms) {
  return Math.max(0, Math.ceil((ms - Date.now()) / 86400000));
}
// datetime-local girdisi için yerel saatle "YYYY-MM-DDTHH:MM"
export function tarihSaatGirdi(ms) {
  const d = new Date(ms);
  const iki = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${iki(d.getMonth() + 1)}-${iki(d.getDate())}T${iki(d.getHours())}:${iki(d.getMinutes())}`;
}

// Tarihli mesaj zamanı: "Bugün 20:00", "Yarın 09:00", "15 Ara Salı 09:00"
export function planZamanYaz(ms) {
  const d = new Date(ms);
  const s = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  const gun = (x) => new Date(x).toDateString();
  if (gun(ms) === gun(Date.now())) return `Bugün ${s}`;
  if (gun(ms) === gun(Date.now() + 86400000)) return `Yarın ${s}`;
  return `${d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', weekday: 'long' })} ${s}`;
}

export function tarih(ms) {
  return new Date(ms).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' });
}
export function saat(ms) {
  return new Date(ms).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
}
export function kisaZaman(ms) {
  const d = new Date(ms);
  const bugun = new Date();
  if (d.toDateString() === bugun.toDateString()) return saat(ms);
  const dun = new Date(bugun.getTime() - 86400000);
  if (d.toDateString() === dun.toDateString()) return 'Dün';
  if (bugun - d < 6 * 86400000) return d.toLocaleDateString('tr-TR', { weekday: 'short' });
  return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
}
export function boyutYaz(b) {
  if (b == null) return '—';
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  if (b < 1024 ** 3) return `${(b / 1024 / 1024).toFixed(1)} MB`;
  return `${(b / 1024 ** 3).toFixed(1)} GB`;
}

const UNLULER = 'aeıioöuüAEIİOÖUÜ';
function sonUnlu(s) {
  for (let i = s.length - 1; i >= 0; i--) if (UNLULER.includes(s[i])) return s[i].toLocaleLowerCase('tr');
  return 'e';
}
const unluyleBiter = (s) => UNLULER.includes(s[s.length - 1]);
// Mert → Mert'in, Kraliso → Kraliso'nun
export function iyelik(isim) {
  isim = String(isim || '').trim();
  const ek = { a: 'ın', ı: 'ın', e: 'in', i: 'in', o: 'un', u: 'un', ö: 'ün', ü: 'ün' }[sonUnlu(isim)];
  return `${isim}'${unluyleBiter(isim) ? 'n' : ''}${ek}`;
}
// Mert → Mert'i, Kraliso → Kraliso'yu
export function belirtme(isim) {
  isim = String(isim || '').trim();
  const ek = { a: 'ı', ı: 'ı', e: 'i', i: 'i', o: 'u', u: 'u', ö: 'ü', ü: 'ü' }[sonUnlu(isim)];
  return `${isim}'${unluyleBiter(isim) ? 'y' : ''}${ek}`;
}

// ----- Pano / paylaşım -----
export async function kopyala(metin, mesaj = 'Kopyalandı') {
  try {
    await navigator.clipboard.writeText(metin);
  } catch {
    const t = document.createElement('textarea');
    t.value = metin;
    document.body.appendChild(t);
    t.select();
    document.execCommand('copy');
    t.remove();
  }
  toast(mesaj);
}
export async function paylas({ metin, url, baslik }) {
  if (navigator.share) {
    try {
      await navigator.share({ title: baslik, text: metin, url });
      return;
    } catch (err) {
      if (err.name === 'AbortError') return;
    }
  }
  const tam = url ? `${metin} ${url}` : metin;
  const m = modal(`
    <h2>Paylaş</h2>
    <p class="soluk" style="margin:0">${e(tam)}</p>
    <div class="yigin">
      <a class="btn tam" href="https://wa.me/?text=${encodeURIComponent(tam)}" target="_blank" rel="noopener" data-dis>WhatsApp'ta paylaş</a>
      <button class="btn tam ikincil" data-kopyala>Metni kopyala</button>
    </div>`);
  m.el.querySelector('[data-kopyala]').onclick = () => { kopyala(tam); m.kapat(); };
}

// ----- Görsel sıkıştırma (tarayıcıda) -----
let webpDestek;
function webpVarMi() {
  if (webpDestek === undefined) {
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    webpDestek = c.toDataURL('image/webp').startsWith('data:image/webp');
  }
  return webpDestek;
}
const blobAl = (canvas, tur, kalite) => new Promise((coz) => canvas.toBlob(coz, tur, kalite));

/**
 * Görseli küçült ve WebP'ye çevir.
 * @param {Blob} dosya
 * @param {{maxGenislik?:number, maxKenar?:number, kalite?:number, hedefBayt?:number}} o
 */
export async function resimSikistir(dosya, { maxGenislik, maxKenar, kalite = 0.8, hedefBayt } = {}) {
  let kaynak;
  try {
    kaynak = await createImageBitmap(dosya, { imageOrientation: 'from-image' });
  } catch {
    kaynak = await new Promise((coz, red) => {
      const img = new Image();
      img.onload = () => coz(img);
      img.onerror = () => red(new Error('Görsel açılamadı'));
      img.src = URL.createObjectURL(dosya);
    });
  }
  let w = kaynak.width;
  let h = kaynak.height;
  let olcek = 1;
  if (maxGenislik && w > maxGenislik) olcek = maxGenislik / w;
  if (maxKenar && Math.max(w, h) * olcek > maxKenar) olcek = maxKenar / Math.max(w, h);
  const tur = webpVarMi() ? 'image/webp' : 'image/jpeg';
  let q = kalite;
  for (let deneme = 0; deneme < 8; deneme++) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * olcek));
    c.height = Math.max(1, Math.round(h * olcek));
    const ctx = c.getContext('2d');
    if (tur === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
    ctx.drawImage(kaynak, 0, 0, c.width, c.height);
    const blob = await blobAl(c, tur, q);
    if (!hedefBayt || blob.size <= hedefBayt) return blob;
    if (q > 0.45) q -= 0.12;
    else olcek *= 0.8;
  }
  throw new Error('Görsel yeterince küçültülemedi');
}

export function dosyaSec(accept = 'image/*', capture = null) {
  return new Promise((coz) => {
    const i = document.createElement('input');
    i.type = 'file';
    i.accept = accept;
    if (capture) i.setAttribute('capture', capture);
    i.onchange = () => coz(i.files[0] || null);
    i.click();
  });
}

export function yukleniyorHtml() {
  return '<div class="yukleniyor"><div class="donen" role="progressbar" aria-label="Yükleniyor"></div></div>';
}

export function uygulamaIcindeMi() {
  return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
}
