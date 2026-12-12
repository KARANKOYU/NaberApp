// Uygulama girişi: oturum durumu, yönlendirici (History API) ve alt menü.
import { api } from './api.js';
import { e, ikon, modal, toast, acilirMenu, temaAl, temaUygula, uygulamaIcindeMi } from './ui.js';
import { durum } from './durum.js';
import * as senkron from './naber/senkron.js';

const sayfalar = {
  giris: () => import('./sayfalar/giris.js'),
  girisLinki: () => import('./sayfalar/girisLinki.js'),
  kayitLinki: () => import('./sayfalar/kayitLinki.js'),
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
  [/^\/$/, 'yonlendir', true, null, { hedef: '/naberapp' }],
  [/^\/testler$/, 'ana', true, 'testler'],
  [/^\/giris$/, 'giris', false, null],
  [/^\/g\/([A-Za-z0-9]{32})$/, 'girisLinki', false, false],
  [/^\/k\/([A-Za-z0-9]{24})$/, 'kayitLinki', false, false],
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

// Bilgisayar (geniş ekran): WhatsApp Web gibi solda sohbet listesi, sağda açık sohbet
const masaustu = matchMedia('(min-width: 1000px)');
const IKI_PANEL = new Set(['naberapp', 'sohbet', 'sohbetBilgi', 'yeniGrup', 'notlar', 'kumru']);
let yan = null; // soldaki liste: { temizle }

async function yanAyarla(acik, sorgu) {
  const yanEl = document.getElementById('yan');
  document.body.classList.toggle('iki-panel', acik);
  if (!acik) {
    if (yan) {
      try { yan.temizle?.(); } catch { /* */ }
      yan = null;
      yanEl.innerHTML = '';
      delete yanEl.yanApi;
    }
    return;
  }
  if (yan) return;
  yan = { temizle: null };
  const mod = await sayfalar.naberapp();
  const t = await mod.default(yanEl, { sorgu, yan: true });
  if (yan) yan.temizle = typeof t === 'function' ? t : null;
  else if (typeof t === 'function') t();
}
masaustu.addEventListener('change', () => yukle());

const BOS_PANEL = `<div class="bos-panel"><div class="ikon-buyuk">${ikon('sohbet', 40)}</div>
  <h2>NaberApp</h2><p>Soldan bir sohbet seç ya da yeni sohbet başlat.</p></div>`;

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
    ['naberapp', '/naberapp', 'sohbet', 'Sohbetler'],
    ['testler', '/testler', 'testler', 'Testler'],
    ['cikartma', '/cikartma', 'cikartma', 'Çıkartma'],
  ];
  nav.innerHTML = `<div class="ic-menu">${ogeler.map(([k, href, ik, ad]) => `
    <a href="${href}" title="${ad}" ${aktif === k ? 'aria-current="page"' : ''}><span class="nav-ikon">${ikon(ik, 22)}</span><span class="nav-ad">${ad}</span>${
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
    history.replaceState({}, '', '/naberapp');
    return yukle();
  }
  if (eslesen.sayfa === 'yonlendir') {
    history.replaceState({}, '', eslesen.ek.hedef);
    return yukle();
  }
  const sorgu = new URLSearchParams(location.search);
  const ikiPanel = masaustu.matches && !!durum.ben && IKI_PANEL.has(eslesen.sayfa);
  durum.aktifMenu = ikiPanel ? 'naberapp' : eslesen.menu;
  menuCiz(eslesen.sayfa === 'giris' ? false : durum.aktifMenu);
  try {
    await yanAyarla(ikiPanel, sorgu);
  } catch (err) {
    console.error(err);
  }
  if (benimGecis !== gecis) return;
  if (ikiPanel) {
    senkron.modAyarla('liste'); // sohbet ekranı açılınca kendi modunu ayarlar
    const yanApi = document.getElementById('yan').yanApi;
    if (eslesen.sayfa === 'naberapp') {
      yanApi?.rota({ sekme: sorgu.get('sekme'), aktif: null });
      el.innerHTML = BOS_PANEL;
      return;
    }
    yanApi?.rota({ aktif: ['sohbet', 'sohbetBilgi'].includes(eslesen.sayfa) ? eslesen.param[0] : null });
  }
  const mod = await sayfalar[eslesen.sayfa]();
  if (benimGecis !== gecis) return;
  window.scrollTo(0, 0);
  try {
    const t = await mod.default(el, { param: eslesen.param, ...eslesen.ek, sorgu });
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

// Üst çubuktaki tema düğmesi ve ⋮ menüsü (her sayfada aynı)
document.addEventListener('click', (ev) => {
  if (ev.target.closest('[data-tema-degistir]')) {
    temaUygula(temaAl() === 'koyu' ? 'acik' : 'koyu');
    return;
  }
  const m = ev.target.closest('[data-genel-menu]');
  if (m) genelMenu(m);
});

export function genelMenu(capa, ek = []) {
  const u = durum.ben;
  if (!u) return;
  const oz = durum.ozellikler || {};
  acilirMenu(capa, [
    ...ek,
    { ad: 'Yeni grup', ikon: 'grup', href: '/naberapp/yeni-grup' },
    { ad: 'Arkadaş ekle', ikon: 'kisiEkle', href: '/naberapp?sekme=arkadaslar' },
    { ad: 'Yeni test oluştur', ikon: 'arti', href: '/test/yeni' },
    oz.kumru ? { ad: 'Kumru v2 AI', ikon: 'kumru', href: '/kumru' } : null,
    uygulamaIcindeMi() ? null : { ad: 'Android uygulaması', ikon: 'indir', href: oz.apk_url || '/indir/naberapp.apk', dis: true },
    u.admin ? { ad: 'Admin paneli', ikon: 'kalkan', href: '/admin' } : null,
    { ad: 'Ayarlar', ikon: 'ayarlar', href: '/ayarlar' },
  ]);
}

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
