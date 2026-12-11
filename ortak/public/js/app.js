// Uygulama girişi: oturum durumu, yönlendirici (History API) ve alt menü.
import { api } from './api.js';
import { e, ikon, modal, toast } from './ui.js';
import { durum } from './durum.js';
import * as senkron from './naber/senkron.js';

const sayfalar = {
  giris: () => import('./sayfalar/giris.js'),
  ana: () => import('./sayfalar/ana.js'),
  testOlustur: () => import('./sayfalar/testOlustur.js'),
  test: () => import('./sayfalar/test.js'),
  liste: () => import('./sayfalar/liste.js'),
  ayarlar: () => import('./sayfalar/ayarlar.js'),
  admin: () => import('./sayfalar/admin.js'),
  kumru: () => import('./sayfalar/kumru.js'),
  yakinda: () => import('./sayfalar/yakinda.js'),
  naberapp: () => import('./sayfalar/naberapp.js'),
  sohbet: () => import('./sayfalar/sohbet.js'),
  sohbetBilgi: () => import('./sayfalar/sohbetBilgi.js'),
  yeniGrup: () => import('./sayfalar/yeniGrup.js'),
  notlar: () => import('./sayfalar/notlar.js'),
};

// [desen, sayfa, girişGerekli, menüSekmesi]
const ROTALAR = [
  [/^\/$/, 'ana', true, 'testler'],
  [/^\/giris$/, 'giris', false, null],
  [/^\/test\/yeni$/, 'testOlustur', true, 'testler'],
  [/^\/test\/([A-Za-z0-9]{8})$/, 'test', false, 'testler'],
  [/^\/testlerim$/, 'liste', true, 'testler', { tur: 'testlerim' }],
  [/^\/cozduklerim$/, 'liste', true, 'testler', { tur: 'cozduklerim' }],
  [/^\/ayarlar$/, 'ayarlar', true, null],
  [/^\/admin$/, 'admin', true, null],
  [/^\/kumru$/, 'kumru', true, null],
  [/^\/naberapp$/, 'naberapp', true, 'naberapp'],
  [/^\/naberapp\/yeni-grup$/, 'yeniGrup', true, 'naberapp'],
  [/^\/naberapp\/notlar$/, 'notlar', true, 'naberapp'],
  [/^\/naberapp\/s\/([A-Za-z0-9_-]{1,40})$/, 'sohbet', true, false],
  [/^\/naberapp\/s\/([A-Za-z0-9_-]{1,40})\/bilgi$/, 'sohbetBilgi', true, 'naberapp'],
  [/^\/cikartma(\/.*)?$/, 'yakinda', true, 'cikartma', { bolum: 'cikartma' }],
];

let temizle = null;
let gecis = 0;

export async function oturumYenile() {
  const r = await api('/api/ben');
  durum.ben = r.user;
  durum.limitler = r.limitler || null;
  durum.ozellikler = r.ozellikler || {};
  durum.platform = r.platform || null;
  return r;
}

export function git(yol, { degistir = false } = {}) {
  if (yol === location.pathname + location.search) return yukle();
  history[degistir ? 'replaceState' : 'pushState']({}, '', yol);
  return yukle();
}
window.git = git;

function menuCiz(aktif) {
  const nav = document.getElementById('altmenu');
  const gorunur = !!durum.ben && aktif !== false;
  nav.classList.toggle('gizli', !gorunur);
  document.body.classList.toggle('menusuz', !gorunur);
  if (!gorunur) return;
  const ogeler = [
    ['testler', '/', 'testler', 'Testler'],
    ['naberapp', '/naberapp', 'sohbet', 'NaberApp'],
    ['cikartma', '/cikartma', 'cikartma', 'Çıkartma'],
  ];
  nav.innerHTML = `<div class="ic-menu">${ogeler.map(([k, href, ik, ad]) => `
    <a href="${href}" ${aktif === k ? 'aria-current="page"' : ''}>${ikon(ik, 24)}${ad}${
  k === 'naberapp' && durum.rozetler?.naberapp ? `<span class="sayac-rozet">${durum.rozetler.naberapp}</span>` : ''}</a>`).join('')}</div>`;
}
export function menuYenile() { menuCiz(durum.aktifMenu); }

async function yukle() {
  const benimGecis = ++gecis;
  if (temizle) { try { temizle(); } catch { /* */ } temizle = null; }
  const yol = location.pathname.replace(/\/+$/, '') || '/';
  let eslesen = null;
  for (const r of ROTALAR) {
    const m = yol.match(r[0]);
    if (m) { eslesen = { sayfa: r[1], giris: r[2], menu: r[3], ek: r[4] || {}, param: m.slice(1) }; break; }
  }
  const el = document.getElementById('app');
  if (!eslesen) {
    menuCiz(durum.ben ? null : false);
    el.innerHTML = `<div class="sayfa ic"><div class="bos-durum"><h1>Sayfa bulunamadı</h1><a class="btn" href="/">Ana sayfa</a></div></div>`;
    return;
  }
  if (eslesen.giris && !durum.ben) {
    sessionStorage.setItem('donus', location.pathname + location.search);
    history.replaceState({}, '', '/giris');
    return yukle();
  }
  if (eslesen.sayfa === 'giris' && durum.ben) {
    history.replaceState({}, '', '/');
    return yukle();
  }
  durum.aktifMenu = eslesen.menu;
  menuCiz(eslesen.sayfa === 'giris' ? false : eslesen.menu);
  const mod = await sayfalar[eslesen.sayfa]();
  if (benimGecis !== gecis) return;
  window.scrollTo(0, 0);
  try {
    const t = await mod.default(el, { param: eslesen.param, ...eslesen.ek, sorgu: new URLSearchParams(location.search) });
    if (benimGecis === gecis) temizle = typeof t === 'function' ? t : null;
    else if (typeof t === 'function') t();
  } catch (err) {
    console.error(err);
    if (err.durum === 401) { durum.ben = null; return git('/giris', { degistir: true }); }
    el.innerHTML = `<div class="sayfa ic"><div class="hata-kutu">${e(err.message || 'Bir şeyler ters gitti')}</div><a class="btn ikincil" href="/">Ana sayfaya dön</a></div>`;
  }
}

// Bağlantı tıklamalarını yakala (tek sayfa uygulama)
document.addEventListener('click', (ev) => {
  const a = ev.target.closest('a[href]');
  if (!a || a.hasAttribute('data-dis') || a.target === '_blank' || a.hasAttribute('download')) return;
  if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin || url.pathname.startsWith('/api/') || /\.\w{2,5}$/.test(url.pathname)) return;
  ev.preventDefault();
  git(url.pathname + url.search);
});
window.addEventListener('popstate', yukle);

// Giriş sonrası tek seferlik bilgilendirmeler
export async function bilgilendirmeler() {
  const u = durum.ben;
  if (!u) return;
  if (u.uyari) {
    const m = modal(`
      <h2>Yönetici uyarısı</h2>
      <div class="hata-kutu">${e(u.uyari)}</div>
      <button class="btn tam" data-kapat>Anladım</button>`, { kapatilabilir: false });
    await new Promise((coz) => m.el.addEventListener('close', coz));
    await api('/api/ben/uyari-okundu', { method: 'POST' }).catch(() => {});
    u.uyari = null;
  }
  if (!u.bilgi_goruldu) {
    const m = modal(`
      <div class="yigin premium-kart">
        <div class="tac" style="background:var(--mor)">${ikon('kalkan', 32)}</div>
        <h2>Hoş geldin ${e(u.ad)}!</h2>
        <p style="margin:0">Bilmen gereken bir şey var:</p>
        <div class="bilgi-kutu"><b>Bu uygulamanın yöneticisi tüm mesajları görebilir.</b><br>Kendine mesajlar ve notlar dahil. Bunu her zaman Ayarlar &gt; Gizlilik'te de görebilirsin.</div>
        <button class="btn tam" data-kapat>Anladım</button>
      </div>`, { kapatilabilir: false });
    await new Promise((coz) => m.el.addEventListener('close', coz));
    await api('/api/ben/bilgi-goruldu', { method: 'POST' }).catch(() => {});
    u.bilgi_goruldu = true;
  }
}

// NaberApp yoklaması her sayfada (rozet için) çalışır; sohbet ekranında hızlanır
export function naberBaslat() {
  if (durum.ben) senkron.baslat().catch(() => {});
}
senkron.menuBagla(() => menuYenile());

async function basla() {
  try {
    const r = await oturumYenile();
    if (r.askida) toast('Hesabın askıya alındı. Yöneticiyle konuş.', 5000);
  } catch {
    durum.ben = null;
    durum.ozellikler = {};
  }
  await yukle();
  bilgilendirmeler();
  naberBaslat();
}

basla();
