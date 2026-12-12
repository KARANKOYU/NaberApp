// Sohbet ekranı: mesajlar, yanıt, tepki, düzenleme, silme, anket, GIF, fotoğraf/dosya, tek gösterimlik, @bahis.
import { api } from '../api.js';
import { durum } from '../durum.js';
import {
  e, ikon, avatar, toast, modal, onay, premiumKart, saat, boyutYaz, resimSikistir, dosyaSec, kopyala,
  uygulamaIcindeMi, isimEtiketi, uzunBas, hakKart, acilirMenu, renkSec, temaAl, temaUygula, tarihSaatGirdi, planZamanYaz,
} from '../ui.js';
import { TEPKILER, SINIRLAR } from '../planlar.js';
import {
  sb, baslat, dinle, modAyarla, sohbetSenkron, eskiMesajlar, gonder, okunduBildir, tekrarDene, vazgec, hemenYokla,
} from '../naber/senkron.js';
import * as depo from '../naber/depo.js';
import { sohbetAvatar, durumYazisi, gunBasligi, metinHtml, mdHtml, mesajOzeti, sureYaz } from '../naber/gorunum.js';
import { sikayetModal } from './test.js';
import { kayitVar, mikrofonAc, kaydediciOlustur, titret } from '../kayit.js';

const GRUP_ARASI = 5 * 60 * 1000;
const DUZENLEME_MS = 15 * 60 * 1000;
const dokunmatik = matchMedia('(pointer: coarse)').matches;


export default async function (el, { param }) {
  const chatId = param[0];
  const ben = durum.ben;
  await baslat();
  modAyarla('sohbet', chatId);
  document.body.classList.add('sohbet-acik');

  let s = sb.sohbetler.get(chatId) || { id: chatId, tip: 'grup', ad: '' };
  let detay = null;
  let mesajlar = [];
  let yukluLimit = 80;
  let yanit = null;       // yanıtlanan mesaj
  let duzenlenen = null;  // düzenlenen mesaj
  let basaUlasildi = false;
  let eskiYukleniyor = false;
  let karsiDurum = s.karsi?.durum || null;
  let secimModu = false;
  const secili = new Set();       // "Seç" modunda seçilen mesaj id'leri
  const ceviriliyor = new Set();  // yazıya çevrilmekte olan sesli mesajlar
  const oynatici = { audio: null, mesaj: null, sure: 0 }; // aynı anda tek ses çalar
  let kayit = null;               // devam eden ses kaydı

  el.innerHTML = `
    <div class="sohbet-ekran">
      <header class="sohbet-ust">
        <a class="geri" href="/naberapp" aria-label="Geri">${ikon('geri', 24)}</a>
        <a class="sohbet-kimlik" href="/naberapp/s/${encodeURIComponent(chatId)}/bilgi" data-kimlik></a>
        <span data-ust-sag></span>
        <button class="ust-btn" data-sohbet-menu aria-label="Sohbet menüsü">${ikon('menu', 22)}</button>
        <div class="secim-cubuk" data-secim-cubuk>
          <button class="ikon-btn" data-secim-kapat aria-label="Seçimi kapat">${ikon('kapat', 22)}</button>
          <b class="esnek" data-secim-sayi>0 seçildi</b>
          <button class="ikon-btn" data-secim-kopyala aria-label="Seçilenleri kopyala">${ikon('kopyala', 22)}</button>
          <button class="ikon-btn" data-secim-sil aria-label="Seçilenleri sil">${ikon('cop', 22)}</button>
        </div>
      </header>
      <button class="sabit-cubuk gizli" data-sabit></button>
      <button class="planli-cubuk gizli" data-planli-ac></button>
      <div class="mesaj-alani" data-alan>
        <div class="ust-yukle" data-ust-yukle></div>
        <div class="mesajlar" data-mesajlar></div>
      </div>
      <button class="asagi-btn gizli" data-asagi aria-label="En alta in">${ikon('asagi', 22)}<span data-yeni-sayi></span></button>
      <footer class="yazma-alani" data-yazma></footer>
    </div>`;

  const alan = el.querySelector('[data-alan]');
  const liste = el.querySelector('[data-mesajlar]');
  const yazmaEl = el.querySelector('[data-yazma]');
  const asagiBtn = el.querySelector('[data-asagi]');

  // ------------------------------------------------------------ üst bilgi
  function kullaniciAdlari() {
    const set = new Set();
    for (const u of detay?.uyeler || []) set.add(u.kullanici_adi);
    return set;
  }
  function kisiBul(id) {
    return detay?.uyeler?.find((u) => u.id === id) || sb.kisiler[id] || null;
  }

  function ustCiz() {
    const k = el.querySelector('[data-kimlik]');
    let alt = '';
    if (s.tip === 'birebir') alt = durumYazisi(karsiDurum);
    else if (s.tip === 'kendime') alt = 'Kendime mesajlar';
    else if (detay?.uyeler) {
      const adlar = detay.uyeler.filter((u) => u.id !== ben.id).slice(0, 3).map((u) => u.ad);
      alt = `${detay.uyeler.length} üye${adlar.length ? ' · ' + adlar.join(', ') + (detay.uyeler.length > 4 ? '…' : '') : ''}`;
    }
    const ad = s.tip === 'genel' ? 'Genel sohbet' : s.tip === 'kendime' ? 'Ben' : (detay?.ad || s.ad || '');
    const sureli = (detay?.sureli_sn ?? s.sureli_sn) || 0;
    k.innerHTML = `${s.tip === 'kendime' ? `<span class="avatar-kap">${avatar(ben)}</span>` : sohbetAvatar({ ...s, karsi: s.karsi ? { ...s.karsi, durum: karsiDurum } : s.karsi })}
      <span class="metinler"><b class="tasma">${e(ad)}</b>
      <span class="tasma">${sureli ? `${ikon('saat', 13)} ${sureli === 86400 ? '24 saat' : '7 gün'} · ` : ''}${e(alt)}</span></span>`;
    el.querySelector('[data-ust-sag]').innerHTML = s.tip === 'kendime'
      ? `<a class="ust-btn" href="/naberapp/notlar" aria-label="Notlarım" title="Notlarım">${ikon('liste', 22)}</a>` : '';
    sabitCiz();
  }

  function sabitCiz() {
    const b = el.querySelector('[data-sabit]');
    const id = s.sabit_mesaj_id || detay?.sabit_mesaj_id;
    const m = id && (mesajlar.find((x) => x.id === id) || (detay?.sabit?.id === id ? detay.sabit : null));
    if (!m) { b.classList.add('gizli'); return; }
    b.classList.remove('gizli');
    b.dataset.git = m.id;
    b.innerHTML = `<span class="sabit-ikon">📌</span><span class="tasma">${e(mesajOzeti(m))}</span>`;
  }

  let planliYuklendi = false;
  async function detayYukle() {
    try {
      detay = await api(`/api/sohbetler/${encodeURIComponent(chatId)}`);
      s = { ...s, ...sb.sohbetler.get(chatId), tip: detay.tip, sabit_mesaj_id: detay.sabit_mesaj_id };
      if (detay.karsi) { s.karsi = detay.karsi; karsiDurum = detay.karsi.durum; }
      if (detay.okuma !== undefined) s.okuma = detay.okuma;
      ustCiz();
      yazmaCiz();
      ciz();
      if (!planliYuklendi) { planliYuklendi = true; planliYenile(); }
    } catch (err) {
      if (err.durum === 404) {
        el.innerHTML = `<div class="sayfa ic"><div class="bos-durum"><h2>Sohbet bulunamadı</h2><p>Bu sohbetten çıkarılmış olabilirsin.</p><a class="btn" href="/naberapp">NaberApp'e dön</a></div></div>`;
      }
    }
  }

  // ------------------------------------------------------------ mesaj HTML
  function tikHtml(m) {
    if (m.durum === 'bekliyor') return `<span class="tik bekliyor" title="Gönderiliyor">${ikon('saat', 13)}</span>`;
    if (m.durum === 'hata') return '<span class="tik hata" title="Gönderilemedi">!</span>';
    if (s.tip === 'birebir' && (s.okuma || 0) >= m.id) return `<span class="tik okundu" title="Okundu">${ikon('tik', 13, 2.5)}${ikon('tik', 13, 2.5)}</span>`;
    return `<span class="tik" title="Gönderildi">${ikon('tik', 13, 2.5)}</span>`;
  }

  // Eski önbellek kayıtları (sadece oylar listesi) ile yeni biçimi (benim/sayilar/kisi) birleştir
  function anketVeri(a) {
    if (a.sayilar !== undefined) return a;
    return {
      ...a,
      benim: a.oylar.filter((o) => o.u === ben.id).map((o) => o.i),
      sayilar: a.secenekler.map((_, i) => a.oylar.filter((o) => o.i === i).length),
      kisi: new Set(a.oylar.map((o) => o.u)).size,
    };
  }

  function anketHtml(m) {
    if (!m.anket) return `<div class="anket-bitti">${ikon('grafik', 18)} Anket sona erdi</div>`;
    const a = anketVeri(m.anket);
    const benim = new Set(a.benim);
    const bitti = a.bitis && a.bitis < Date.now();
    const gizli = a.sayilar === null;
    const enCok = gizli ? 1 : Math.max(1, ...a.sayilar);
    const etiketler = [a.coklu ? 'Birden fazla seçebilirsin' : 'Bir seçenek seç', a.anonim && 'gizli oy', a.sonuc_gizli && 'sonuçlar oy verince'].filter(Boolean).join(' · ');
    return `<div class="anket">
      <b class="anket-soru">${a.anonim ? `${ikon('kilit', 14)} ` : ''}${e(a.soru)}</b>
      <span class="soluk kucuk-yazi">${etiketler}</span>
      ${a.secenekler.map((sec, i) => {
    const n = gizli ? 0 : a.sayilar[i];
    return `<button class="anket-secenek ${benim.has(i) ? 'secili' : ''}" data-oy="${i}" ${bitti || typeof m.id !== 'number' ? 'disabled' : ''}>
          <span class="anket-isaret">${benim.has(i) ? ikon('tik', 14, 3) : ''}</span>
          <span class="esnek"><span class="satir arali"><span>${e(sec)}</span>${gizli ? '' : `<b>${n}</b>`}</span>
          ${gizli ? '' : `<span class="anket-cubuk"><span style="width:${(n / enCok) * 100}%"></span></span>`}</span>
        </button>`;
  }).join('')}
      ${gizli
    ? '<span class="anket-alt">Sonuçları görmek için oy ver</span>'
    : `<button class="anket-alt" data-oylar ${a.anonim ? 'disabled' : ''}>${a.kisi} kişi oy verdi${bitti ? ' · sona erdi' : ''}${a.anonim ? '' : ' · Oyları gör'}</button>`}
    </div>`;
  }

  const UZUN_MESAJ = 900;
  const KISA_HAL = 700;
  const acikMesajlar = new Set();
  function icerikHtml(m) {
    if (m.silindi) return `<span class="mesaj-metin silindi">${ikon('kapat', 14)} Bu mesaj silindi</span>`;
    // Uzun mesaj WhatsApp'taki gibi kısaltılır; "Devamını oku" ile açılır
    const uzun = m.metin && m.metin.length > UZUN_MESAJ && !acikMesajlar.has(m.id);
    const gosterilen = uzun ? `${m.metin.slice(0, KISA_HAL).replace(/\s+\S*$/, '')}…` : m.metin;
    const yazi = m.metin ? `<div class="mesaj-metin">${metinHtml(gosterilen, { kullanicilar: s.tip === 'birebir' ? new Set() : kullaniciAdlari(), benKadi: ben.kullanici_adi })}${uzun ? ` <button class="devami" data-devami="${m.id}">Devamını oku</button>` : ''}</div>` : '';
    switch (m.tip) {
      case 'metin': return yazi;
      case 'gif':
        return `<div class="gif-kutu"><img src="${e(m.url)}" alt="GIF" loading="lazy" draggable="false" data-gif><span class="gif-etiket">GIF</span></div>`;
      case 'gorsel':
        return `<div class="medya-kutu" data-medya="${e(m.dosya?.id || '')}" data-tur="gorsel"><div class="medya-yer">${ikon('resim', 28)}</div></div>${yazi}`;
      case 'dosya': {
        const d = m.dosya || {};
        if (d.mime?.startsWith('image/')) return `<div class="medya-kutu" data-medya="${e(d.id || '')}" data-tur="gorsel"><div class="medya-yer">${ikon('resim', 28)}</div></div>${yazi}`;
        if (d.mime?.startsWith('video/')) return `<div class="medya-kutu" data-medya="${e(d.id || '')}" data-tur="video"><div class="medya-yer">${ikon('resim', 28)}</div></div>${yazi}`;
        return `<button class="dosya-kart" data-indir="${e(d.id || '')}" data-ad="${e(d.ad || 'dosya')}">
          <span class="dosya-ikon">${ikon('dosya', 22)}</span>
          <span class="metinler"><b class="tasma">${e(d.ad || 'Dosya')}</b><span>${boyutYaz(d.boyut)}</span></span></button>${yazi}`;
      }
      case 'tek': {
        const benim = m.gonderen_id === ben.id;
        const sesMi = !!m.dosya?.mime?.startsWith('audio/');
        const acildi = sesMi ? 'Dinlendi' : 'Açıldı';
        const durumYazi = benim
          ? (m.tek?.acan_sayisi ? `${acildi}${s.tip !== 'birebir' ? ` (${m.tek.acan_sayisi})` : ''}` : (sesMi ? 'Henüz dinlenmedi' : 'Henüz açılmadı'))
          : (m.tek?.acildi ? acildi : (sesMi ? 'Dinlemek için dokun' : 'Açmak için dokun'));
        const baslik = sesMi ? `Tek dinlemelik${m.sure ? ` · ${sureYaz(m.sure)}` : ''}` : 'Tek gösterimlik';
        return `<button class="tek-kart" data-tek ${benim || m.tek?.acildi ? 'disabled' : ''}>
          <span class="tek-ikon">1</span><span class="metinler"><b>${sesMi ? `${ikon('mikrofon', 14)} ` : ''}${baslik}</b><span>${durumYazi}</span></span></button>`;
      }
      case 'kumru': return `<div class="mesaj-metin md">${mdHtml(m.metin)}</div>`;
      case 'ses': return sesHtml(m);
      case 'anket': return anketHtml(m);
      default: return yazi;
    }
  }

  // Sesli mesaj: oynat/durdur, sürüklenebilir ilerleme, süre; altında "Yazıya çevir" ya da kayıtlı metin.
  // Oynatma durumu HTML'e yazılmaz (sesCiz günceller), böylece balon yeniden çizilmez.
  function sesHtml(m) {
    const id = m.dosya?.id || '';
    let alt = '';
    if (m.ceviri) {
      alt = `<div class="ses-yazi">${e(m.ceviri)}</div>`;
    } else if (durum.ozellikler?.kumru && typeof m.id === 'number') {
      alt = ceviriliyor.has(m.id)
        ? '<span class="ses-cevir"><span class="donen kucuk"></span> Yazıya çevriliyor…</span>'
        : `<button class="ses-cevir" data-cevir data-uzun-haric>${ikon('yazi', 14)} Yazıya çevir</button>`;
    }
    return `<div class="ses-kutu">
        <button class="ses-oynat" data-oynat="${e(id)}" data-uzun-haric ${id ? '' : 'disabled'} aria-label="Oynat">${ikon('oynat', 18)}</button>
        <input type="range" class="ses-cubuk" data-ses-cubuk min="0" max="1000" step="1" value="0" ${id ? '' : 'disabled'} aria-label="Sesli mesajda konum">
        <span class="ses-sure" data-ses-sure>${sureYaz(m.sure || 0)}</span>
      </div>${alt}`;
  }

  function mesajHtml(m, onceki) {
    if (m.tip === 'sistem') {
      const ic = e(m.metin || '');
      return `<div class="sistem-mesaj" data-k="${m.id}" data-id="${m.id}">${m.url && m.url.startsWith('/') ? `<a href="${e(m.url)}">${ic}</a>` : `<span>${ic}</span>`}</div>`;
    }
    const benim = m.gonderen_id === ben.id;
    const kisi = kisiBul(m.gonderen_id);
    const grupMu = s.tip === 'grup' || s.tip === 'genel';
    const ilk = !onceki || onceki.tip === 'sistem' || onceki.gonderen_id !== m.gonderen_id || m.olusturma - onceki.olusturma > GRUP_ARASI;
    const balonsuz = (m.tip === 'gif' || m.tip === 'cikartma') && !m.silindi && !m.yanit;
    let yanitHtml = '';
    if (m.yanit) {
      const yk = kisiBul(m.yanit.gonderen_id);
      yanitHtml = `<button class="alinti" data-git="${m.yanit.id}"><b>${e(m.yanit.gonderen_id === ben.id ? 'Sen' : yk?.ad || 'Biri')}</b>
        <span class="tasma">${m.yanit.silindi ? 'Bu mesaj silindi' : e(m.yanit.metin || mesajOzeti(m.yanit) || '')}</span></button>`;
    }
    const tepkiler = {};
    for (const t of m.tepkiler || []) (tepkiler[t.e] ||= []).push(t.u);
    const tepkiHtml = Object.keys(tepkiler).length
      ? `<div class="mesaj-tepkiler">${Object.entries(tepkiler).map(([em, us]) => `<button class="tepki-cip2 ${us.includes(ben.id) ? 'benim' : ''}" data-tepki="${e(em)}">${em}${us.length > 1 ? ` ${us.length}` : ''}</button>`).join('')}</div>`
      : '';
    const kalan = m.bitis && m.tip !== 'anket' ? `<span title="Kaybolan mesaj">${ikon('saat', 11)}</span>` : '';
    const alt = `<span class="mesaj-alt">${kalan}${m.duzenlendi && !m.silindi ? 'düzenlendi · ' : ''}${saat(m.olusturma)}${benim ? tikHtml(m) : ''}</span>`;
    const stil = ` style="color:${e(kisi?.plan === 'kral' && kisi.isim_rengi ? kisi.isim_rengi : renkSec(kisi?.kullanici_adi || kisi?.ad || ''))}"`;
    const metinli = (m.tip === 'metin' && m.metin) || m.silindi;
    return `<div class="mesaj ${benim ? 'giden' : 'gelen'} ${ilk ? 'ilk' : ''} ${balonsuz ? 'balonsuz' : ''}" data-k="${m.id}" data-id="${m.id}">
      ${!benim && grupMu ? `<span class="mesaj-avatar">${ilk ? avatar(kisi || { ad: '?' }) : ''}</span>` : ''}
      <div class="mesaj-govde">
        <div class="balon2 ${m.silindi ? 'silik' : ''} ${m.tip === 'anket' && m.anket ? 'genis' : ''} ${metinli ? 'metinli' : ''} ${metinli && m.duzenlendi && !m.silindi ? 'duzenli' : ''}">${!benim && grupMu && ilk && !balonsuz ? `<span class="gonderen"${stil}>${e(kisi ? kisi.ad : 'Silinmiş hesap')}</span>` : ''}${yanitHtml}${icerikHtml(m)}${alt}</div>
        ${tepkiHtml}
        ${m.durum === 'hata' ? `<span class="gonderim-hata">${e(m.hata || 'Gönderilemedi')} · <button data-tekrar>Tekrar dene</button> · <button data-vazgec>Sil</button></span>` : ''}
      </div>
    </div>`;
  }

  // ------------------------------------------------------------ çizim (anahtarlı, değişmeyen düğümler korunur)
  function ciz({ altaIn = false, ustEklendi = false } = {}) {
    const now = Date.now();
    const suresiDolan = mesajlar.filter((m) => m.bitis && m.bitis < now).map((m) => m.id);
    if (suresiDolan.length) {
      mesajlar = mesajlar.filter((m) => !suresiDolan.includes(m.id));
      depo.mesajlariSil(suresiDolan).catch(() => {});
    }
    const alttaydi = alan.scrollHeight - alan.scrollTop - alan.clientHeight < 120;
    const eskiYukseklik = alan.scrollHeight;
    const eskiUst = alan.scrollTop;

    const ogeler = [];
    let gun = '';
    let onceki = null;
    for (const m of mesajlar) {
      const g = new Date(m.olusturma).toDateString();
      if (g !== gun) {
        gun = g;
        ogeler.push({ k: `gun-${g}`, html: `<div class="gun-ayrac" data-k="gun-${g}"><span>${gunBasligi(m.olusturma)}</span></div>` });
        onceki = null;
      }
      ogeler.push({ k: String(m.id), html: mesajHtml(m, onceki) });
      onceki = m;
    }
    const mevcut = new Map([...liste.children].map((n) => [n.dataset.k, n]));
    let ref = null;
    for (const o of ogeler) {
      let n = mevcut.get(o.k);
      if (n && n._html === o.html) {
        mevcut.delete(o.k);
      } else {
        const t = document.createElement('template');
        t.innerHTML = o.html.trim();
        const yeni = t.content.firstElementChild;
        yeni._html = o.html;
        if (n) { n.replaceWith(yeni); mevcut.delete(o.k); }
        n = yeni;
        medyaBagla(n);
      }
      const hedef = ref ? ref.nextSibling : liste.firstChild;
      if (hedef !== n) liste.insertBefore(n, hedef);
      ref = n;
    }
    for (const n of mevcut.values()) n.remove();
    if (!mesajlar.length) {
      liste.innerHTML = `<div class="bos-durum kucuk-yazi">${s.tip === 'kendime' ? 'Kendine not, link, fotoğraf gönder. Sadece sen (ve yönetici) görürsün.' : 'Henüz mesaj yok. İlk mesajı sen yaz!'}</div>`;
    }

    if (ustEklendi) alan.scrollTop = eskiUst + (alan.scrollHeight - eskiYukseklik);
    else if (altaIn || alttaydi) alan.scrollTop = alan.scrollHeight;
    asagiGuncelle();
    sabitCiz();
    secimCiz();
    sesCiz();
    okunduGonder();
  }

  function okunduGonder() {
    if (document.hidden) return;
    const sonId = [...mesajlar].reverse().find((m) => typeof m.id === 'number')?.id;
    if (sonId) okunduBildir(chatId, sonId);
  }

  function asagiGuncelle() {
    const uzak = alan.scrollHeight - alan.scrollTop - alan.clientHeight > 300;
    asagiBtn.classList.toggle('gizli', !uzak);
  }

  // Medya: önce bu cihazdan, yoksa sunucudan; sunucuda da yoksa yer tutucu
  async function medyaBagla(n) {
    for (const k of n.querySelectorAll('[data-medya]')) {
      const id = k.dataset.medya;
      if (!id) continue;
      try {
        const r = await depo.medyaGetir(id);
        if (!r) {
          k.innerHTML = `<div class="medya-yok">${ikon('resim', 20)} ${k.dataset.tur === 'video' ? 'Video' : 'Fotoğraf'} · artık bu cihazda yok</div>`;
          continue;
        }
        k.innerHTML = k.dataset.tur === 'video'
          ? `<video src="${r.url}" controls playsinline preload="metadata"></video>`
          : `<img src="${r.url}" alt="Fotoğraf" draggable="false" data-buyut>`;
      } catch {
        k.innerHTML = `<div class="medya-yok">${ikon('resim', 20)} Yüklenemedi (çevrimdışı)</div>`;
      }
    }
  }

  async function yenidenYukle(o = {}) {
    mesajlar = await depo.mesajlariAl(chatId, { limit: yukluLimit });
    ciz(o);
  }

  // ------------------------------------------------------------ yazma alanı
  function yazmaCiz() {
    const p = durum.limitler || {};
    let engel = '';
    if (s.tip === 'kendime' && !p.kendime) engel = `Kendine mesaj Premium özelliği. <button class="baglanti" data-premium>Neden?</button>`;
    if (s.tip === 'birebir' && (detay?.engel || s.karsi?.engel)) engel = 'Bu kişiyle aranızda engel var. Mesaj gönderilemez.';
    if (s.tip === 'birebir' && detay && !detay.karsi) engel = 'Bu hesap silinmiş.';
    if (engel) { yazmaEl.innerHTML = `<div class="yazma-engel">${engel}</div>`; return; }
    if (yazmaEl.querySelector('textarea')) { ekCubukCiz(); return; }
    yazmaEl.innerHTML = `
      <div class="ek-cubuk" data-ek-cubuk></div>
      <div class="bahis-oneri gizli" data-bahis></div>
      <form class="yazma-satir" data-form>
        <div class="yazma-kutu">
          <textarea class="yazma-girdi" rows="1" maxlength="${SINIRLAR.mesaj}" placeholder="Mesaj" aria-label="Mesaj" data-girdi enterkeyhint="${dokunmatik ? 'enter' : 'send'}"></textarea>
          <button class="yazma-ikon" type="button" data-ekler aria-label="Ekle: fotoğraf, dosya, anket${durum.ozellikler?.gif ? ', GIF' : ''}" title="Ekle">${ikon('atac', 22)}</button>
          <button class="yazma-ikon" type="button" data-cip="kamera" aria-label="Fotoğraf çek" title="Kamera">${ikon('kamera', 22)}</button>
          <span class="karakter-sayac gizli" data-sayac aria-live="polite" title="Kalan karakter"></span>
        </div>
        <button class="gonder-btn" type="submit" aria-label="Gönder" data-gonder>${ikon('gonder', 22)}</button>
        ${kayitVar ? `<button class="gonder-btn mikrofon-btn" type="button" aria-label="Sesli mesaj: basılı tut, konuş, bırak" data-mikrofon>${ikon('mikrofon', 24)}</button>` : ''}
        <div class="kayit-katman gizli" data-kayit aria-live="polite"></div>
      </form>`;
    const ta = yazmaEl.querySelector('[data-girdi]');
    const mik = yazmaEl.querySelector('[data-mikrofon]');
    if (mik) {
      mik.addEventListener('pointerdown', (ev) => { if (ev.button > 0) return; ev.preventDefault(); kayitBasla(ev, mik); });
      mik.addEventListener('pointermove', kayitKaydir);
      mik.addEventListener('pointerup', () => kayitDurdur(false));
      mik.addEventListener('pointercancel', () => kayitDurdur(true));
      mik.addEventListener('contextmenu', (ev) => ev.preventDefault());
      mik.addEventListener('click', (ev) => ev.preventDefault());
    }
    const taslak = sessionStorage.getItem(`taslak:${chatId}`);
    if (taslak) ta.value = taslak;
    boyutla(ta);
    const sayac = yazmaEl.querySelector('[data-sayac]');
    const sayacCiz = () => {
      const kalan = SINIRLAR.mesaj - ta.value.length;
      sayac.textContent = kalan;
      sayac.classList.toggle('gizli', kalan > 300);
      sayac.classList.toggle('az', kalan <= 50);
    };
    sayacCiz();
    ta.addEventListener('input', () => {
      sayacCiz();
      boyutla(ta);
      sessionStorage.setItem(`taslak:${chatId}`, ta.value);
      bahisKontrol(ta);
      gonderDugmesi();
    });
    ta.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && !ev.shiftKey && !dokunmatik && !ev.isComposing) {
        ev.preventDefault();
        yazmaEl.querySelector('[data-form]').requestSubmit();
      }
      if (ev.key === 'Escape') { yanit = null; duzenlenen = null; ekCubukCiz(); }
    });
    // Klavyeden (Gboard vb.) GIF/çıkartma yapıştırma, panodan görsel
    ta.addEventListener('paste', (ev) => {
      const f = [...(ev.clipboardData?.files || [])].find((x) => x.type.startsWith('image/'));
      if (f) { ev.preventDefault(); gorselGonder(f, { sor: !dokunmatik }); }
    });
    ta.addEventListener('beforeinput', (ev) => {
      const dt = ev.dataTransfer;
      const f = dt && [...(dt.files || [])].find((x) => x.type.startsWith('image/'));
      if (f) { ev.preventDefault(); gorselGonder(f, { sor: false }); }
    });
    ekCubukCiz();
  }

  function boyutla(ta) {
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(140, ta.scrollHeight)}px`;
    gonderDugmesi();
  }

  // Kutu boşken gönder yerine mikrofon (WhatsApp gibi)
  function gonderDugmesi() {
    const f = yazmaEl.querySelector('[data-form]');
    if (!f) return;
    const ta = f.querySelector('[data-girdi]');
    f.classList.toggle('bos', kayitVar && !ta.value.trim() && !duzenlenen);
  }

  // ------------------------------------------------------------ ataç menüsü (WhatsApp'taki gibi renkli daireler)
  function ekMenusu() {
    const p = durum.limitler || {};
    const ogeler = [
      ['foto', 'resim', 'Galeri', '#7f66ff'],
      ['kamera', 'kamera', 'Kamera', '#ff2e74'],
      ['dosya', 'dosya', `Belge${p.dosya ? '' : ' 🔒'}`, '#5157ae'],
      ['anket', 'grafik', 'Anket', '#02a698'],
      durum.ozellikler?.gif ? ['gif', null, 'GIF', '#ffbc38'] : null,
      s.tip !== 'genel' ? ['zamanla', 'saat', 'Tarihli mesaj', '#0795dc'] : null,
    ].filter(Boolean);
    const m = modal(`<div class="ek-izgara">${ogeler.map(([k, ik, ad, renk]) => `
      <button class="ek-oge" data-cip="${k}" data-kapat><span class="daire" style="background:${renk}">${ik ? ikon(ik, 26) : '<b class="gif-yazi" style="color:#fff">GIF</b>'}</span>${ad}</button>`).join('')}</div>`);
    m.el.addEventListener('click', async (ev) => {
      const b = ev.target.closest('[data-cip]');
      if (!b) return;
      const k = b.dataset.cip;
      if (k === 'foto') { const f = await dosyaSec('image/*'); if (f) gorselGonder(f); }
      if (k === 'kamera') { const f = await dosyaSec('image/*', 'environment'); if (f) gorselGonder(f); }
      if (k === 'gif') gifSecici();
      if (k === 'anket') anketOlustur();
      if (k === 'dosya') dosyaGonder();
      if (k === 'zamanla') zamanlaModal();
    });
  }

  // ------------------------------------------------------------ tarihli mesaj
  const DAKIKA = 60 * 1000;
  const PLAN_MAX = 7 * 24 * 60 * DAKIKA;
  let planliListe = [];
  let planliZaman = null;

  function hazirZamanlar() {
    const simdi = Date.now();
    const saatte = (gunEk, s) => { const d = new Date(); d.setDate(d.getDate() + gunEk); d.setHours(s, 0, 0, 0); return d.getTime(); };
    return [
      ['1 saat sonra', simdi + 60 * DAKIKA],
      ['Bu akşam 20:00', saatte(0, 20)],
      ['Yarın 09:00', saatte(1, 9)],
      ['Yarın 20:00', saatte(1, 20)],
    ].filter(([, ms]) => ms > simdi + 5 * DAKIKA);
  }

  function zamanlaModal() {
    const ta = yazmaEl.querySelector('[data-girdi]');
    const taslak = ta?.value.trim() || '';
    const simdi = Date.now();
    const m = modal(`
      <h2>Tarihli mesaj</h2>
      <form class="yigin" data-zf>
        <textarea class="girdi" name="metin" rows="3" maxlength="${SINIRLAR.mesaj}" placeholder="Mesajını yaz" required>${e(taslak)}</textarea>
        <div class="cipler" style="margin:0;padding:0">${hazirZamanlar().map(([ad, ms]) => `<button type="button" class="cip" data-z="${ms}">${ad}</button>`).join('')}</div>
        <label class="alan"><span>Ne zaman</span>
          <input class="girdi" type="datetime-local" name="zaman" required value="${tarihSaatGirdi(simdi + 60 * DAKIKA)}"
            min="${tarihSaatGirdi(simdi + DAKIKA)}" max="${tarihSaatGirdi(simdi + PLAN_MAX)}"></label>
        <p class="soluk kucuk-yazi" style="margin:0">O saatte senin adınla gönderilir. En erken 1 dakika, en geç 7 gün sonrası.</p>
        <div class="hata-kutu gizli" data-h role="alert"></div>
        <button class="btn tam">${ikon('saat', 20)} Zamanla</button>
      </form>`);
    const f = m.el.querySelector('[data-zf]');
    const cipIsaretle = () => f.querySelectorAll('[data-z]').forEach((b) => b.setAttribute('aria-pressed', String(tarihSaatGirdi(Number(b.dataset.z)) === f.zaman.value)));
    f.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-z]');
      if (!b) return;
      f.zaman.value = tarihSaatGirdi(Number(b.dataset.z));
      cipIsaretle();
    });
    f.zaman.addEventListener('input', cipIsaretle);
    cipIsaretle();
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const h = f.querySelector('[data-h]');
      h.classList.add('gizli');
      const metin = f.metin.value.trim();
      const zaman = new Date(f.zaman.value).getTime();
      const hataGoster = (x) => { h.textContent = x; h.classList.remove('gizli'); };
      if (!metin) return hataGoster('Mesaj boş olamaz');
      if (!zaman || zaman < Date.now() + 50 * 1000 || zaman > Date.now() + PLAN_MAX) return hataGoster('Zaman en erken 1 dakika, en geç 7 gün sonrası olabilir');
      const btn = f.querySelector('button:not([type=button])');
      btn.disabled = true;
      try {
        const r = await api(`/api/sohbetler/${encodeURIComponent(chatId)}/mesajlar`, { method: 'POST', body: { tip: 'metin', metin, zaman } });
        if (taslak && ta && ta.value.trim() === taslak) { ta.value = ''; ta.dispatchEvent(new Event('input', { bubbles: true })); }
        m.kapat();
        toast(`Zamanlandı: ${planZamanYaz(r.planli?.zaman || zaman)}`);
        planliYenile();
      } catch (err) {
        btn.disabled = false;
        hataGoster(err.message);
      }
    };
  }

  async function planliYenile() {
    clearTimeout(planliZaman);
    if (s.tip === 'genel') return;
    try {
      planliListe = (await api(`/api/sohbetler/${encodeURIComponent(chatId)}/planli`)).planli || [];
    } catch { return; }
    const b = el.querySelector('[data-planli-ac]');
    if (!b) return;
    b.classList.toggle('gizli', !planliListe.length);
    if (!planliListe.length) return;
    const ilk = planliListe[0];
    b.innerHTML = `${ikon('saat', 16)}<span class="esnek tasma"><b>${planliListe.length} tarihli mesaj</b> · ilki ${e(planZamanYaz(ilk.zaman))}</span>${ikon('ok', 16)}`;
    // İlk mesajın zamanı gelince listeyi yenile (gönderilen düşsün)
    const kalan = ilk.zaman - Date.now() + 4000;
    if (kalan < 2 ** 31 - 1) planliZaman = setTimeout(planliYenile, Math.max(kalan, 3000));
  }

  function planliListesi() {
    const m = modal(`<h2>Tarihli mesajlar</h2><div data-pl></div>`);
    const ciz2 = () => {
      m.el.querySelector('[data-pl]').innerHTML = planliListe.length ? planliListe.map((p) => `
        <div class="planli-oge">
          <span class="liste-ikon">${ikon('saat', 20)}</span>
          <span class="metinler esnek"><b>${e(planZamanYaz(p.zaman))}</b><span class="tasma">${e(p.ozet || '')}</span></span>
          <button class="btn kucuk tehlike" data-pl-sil="${p.id}">İptal</button>
        </div>`).join('') : '<p class="soluk">Bekleyen tarihli mesaj yok.</p>';
    };
    ciz2();
    m.el.addEventListener('click', async (ev) => {
      const b = ev.target.closest('[data-pl-sil]');
      if (!b) return;
      b.disabled = true;
      try {
        await api(`/api/planli/${b.dataset.plSil}`, { method: 'DELETE' });
        toast('Tarihli mesaj iptal edildi');
        await planliYenile();
        ciz2();
      } catch (err) { toast(err.message); b.disabled = false; }
    });
  }

  function sohbetMenusu(capa) {
    acilirMenu(capa, [
      { ad: s.tip === 'birebir' ? 'Kişiyi görüntüle' : s.tip === 'kendime' ? 'Bilgi' : 'Grup bilgisi', ikon: 'bilgi', href: `/naberapp/s/${encodeURIComponent(chatId)}/bilgi` },
      s.tip === 'kendime' ? { ad: 'Notlarım', ikon: 'liste', href: '/naberapp/notlar' } : null,
      { ad: 'Mesaj seç', ikon: 'sec', fn: () => { const son = [...mesajlar].reverse().find((x) => x.tip !== 'sistem' && x.id > 0); if (son) secimAc(son); else toast('Seçilecek mesaj yok'); } },
      { ad: temaAl() === 'koyu' ? 'Açık tema' : 'Karanlık tema', ikon: temaAl() === 'koyu' ? 'gunes' : 'ay', fn: () => temaUygula(temaAl() === 'koyu' ? 'acik' : 'koyu') },
    ]);
  }

  // ------------------------------------------------------------ ses kaydı (basılı tut: kaydet, bırak: gönder, sola kaydır: iptal, yukarı: tek dinlemelik)
  const sesSiniri = () => durum.limitler?.sesSure || 60;

  async function kayitBasla(ev, dugme) {
    if (kayit) return;
    sesDurdur();
    const k = { x: ev.clientX, y: ev.clientY, dx: 0, parcalar: [], birakildi: false, iptal: false, tek: false };
    kayit = k;
    try { dugme.setPointerCapture(ev.pointerId); } catch { /* */ }
    const akim = await mikrofonAc();
    if (!akim) {
      if (kayit === k) kayit = null;
      return;
    }
    // İzin penceresi çıktıysa parmak/fare çoktan kalkmış olabilir
    if (k.birakildi || kayit !== k) {
      akim.getTracks().forEach((t) => t.stop());
      if (kayit === k) kayit = null;
      return toast('Kaydetmek için mikrofona basılı tut');
    }
    const rec = kaydediciOlustur(akim);
    k.rec = rec;
    k.akim = akim;
    rec.ondataavailable = (e2) => { if (e2.data?.size) k.parcalar.push(e2.data); };
    rec.onstop = () => kayitBitti(k);
    rec.start(250);
    k.bas = Date.now();
    titret(15);
    k.zaman = setInterval(() => {
      if ((Date.now() - k.bas) / 1000 >= sesSiniri()) {
        toast(sesSiniri() < 120 ? "1 dakika doldu, gönderildi. Premium'da 2 dakika." : '2 dakika doldu, gönderildi.');
        kayitDurdur(false);
      } else {
        kayitCiz();
      }
    }, 250);
    kayitCiz();
  }

  function kayitKaydir(ev) {
    const k = kayit;
    if (!k) return;
    const dx = k.x - ev.clientX;
    const dy = k.y - ev.clientY;
    k.dx = Math.max(0, dx);
    if (dx > 90) {
      titret(30);
      kayitDurdur(true);
      toast('Sesli mesaj iptal edildi');
      return;
    }
    if (s.tip !== 'kendime') k.tek = dy > 70;
    kayitCiz();
  }

  function kayitDurdur(iptal) {
    const k = kayit;
    if (!k) return;
    k.birakildi = true;
    if (!k.rec) return; // izin bekleniyor; kayitBasla kendisi kapatır
    kayit = null;
    k.iptal = iptal;
    k.sure = (Date.now() - k.bas) / 1000;
    clearInterval(k.zaman);
    if (k.rec.state !== 'inactive') k.rec.stop();
    k.akim.getTracks().forEach((t) => t.stop());
    kayitCiz();
  }

  async function kayitBitti(k) {
    if (k.iptal) return;
    if (k.sure < 0.8) return toast('Çok kısa. Basılı tut, konuş, sonra bırak.');
    const blob = new Blob(k.parcalar, { type: (k.rec.mimeType || 'audio/webm').split(';')[0] });
    if (!blob.size) return toast('Ses kaydedilemedi');
    if (blob.size > SINIRLAR.dosyaBayt) return toast('Kayıt çok büyük');
    const sure = Math.max(1, Math.min(sesSiniri(), Math.round(k.sure)));
    const y = yanit;
    yanit = null;
    ekCubukCiz();
    await gonder(chatId, { tip: k.tek ? 'tek' : 'ses', sure, yanit_id: y?.id }, {
      blob, dosyaTip: k.tek ? 'tek' : 'ses', ses: k.tek, ad: 'Sesli mesaj',
      yanit: y ? { id: y.id, gonderen_id: y.gonderen_id, tip: y.tip, metin: mesajOzeti(y) } : null,
    });
  }

  function kayitCiz() {
    const f = yazmaEl.querySelector('[data-form]');
    if (!f) return;
    const kat = f.querySelector('[data-kayit]');
    const k = kayit;
    const acik = !!(k && k.rec);
    f.classList.toggle('kayitta', acik);
    if (!acik) { kat.classList.add('gizli'); kat.innerHTML = ''; return; }
    const sn = (Date.now() - k.bas) / 1000;
    const azKaldi = sesSiniri() - sn <= 10;
    kat.classList.remove('gizli');
    kat.innerHTML = `
      <span class="kayit-nokta"></span><b class="kayit-sure ${azKaldi ? 'uyari' : ''}">${sureYaz(sn)}</b>
      <span class="kayit-ipucu" style="transform:translateX(${-Math.min(90, k.dx)}px);opacity:${1 - Math.min(0.7, k.dx / 120)}">‹ İptal için sola kaydır</span>
      ${s.tip !== 'kendime' ? `<span class="kayit-tek ${k.tek ? 'acik' : ''}"><b>1</b> ${k.tek ? 'Tek dinlemelik' : '↑'}</span>` : ''}`;
  }

  // ------------------------------------------------------------ ses çalma (aynı anda tek ses)
  function sesKutusu(id) {
    return liste.querySelector(`.mesaj[data-id="${CSS.escape(String(id))}"] .ses-kutu`);
  }
  function sesCiz() {
    if (oynatici.mesaj == null) return;
    const k = sesKutusu(oynatici.mesaj);
    if (!k) return;
    const a = oynatici.audio;
    const caliyor = !!a && !a.paused;
    const t = a ? a.currentTime : 0;
    k.classList.toggle('caliyor', caliyor);
    const b = k.querySelector('[data-oynat]');
    const ik = caliyor ? 'duraklat' : 'oynat';
    if (b.dataset.ik !== ik) { b.dataset.ik = ik; b.innerHTML = ikon(ik, 18); b.setAttribute('aria-label', caliyor ? 'Durdur' : 'Oynat'); }
    if (!k._surukle) {
      k.querySelector('[data-ses-cubuk]').value = oynatici.sure ? Math.round(Math.min(1, t / oynatici.sure) * 1000) : 0;
      k.querySelector('[data-ses-sure]').textContent = sureYaz(caliyor || t > 0 ? t : oynatici.sure);
    }
  }
  function sesDurdur() {
    const id = oynatici.mesaj;
    if (oynatici.audio) { oynatici.audio.pause(); oynatici.audio = null; }
    oynatici.mesaj = null;
    const k = id != null && sesKutusu(id);
    if (!k) return;
    k.classList.remove('caliyor');
    const b = k.querySelector('[data-oynat]');
    b.dataset.ik = 'oynat';
    b.innerHTML = ikon('oynat', 18);
    k.querySelector('[data-ses-cubuk]').value = 0;
    k.querySelector('[data-ses-sure]').textContent = sureYaz(mesajlar.find((x) => x.id === id)?.sure || 0);
  }
  async function sesOynat(m, oran = null) {
    if (oynatici.mesaj === m.id && oynatici.audio) {
      const a = oynatici.audio;
      if (oran !== null) { a.currentTime = oran * oynatici.sure; sesCiz(); return; }
      if (a.paused) a.play().catch(() => {}); else a.pause();
      return;
    }
    sesDurdur();
    const id = m.dosya?.id;
    if (!id) return;
    oynatici.mesaj = m.id;
    oynatici.sure = m.sure || 0;
    let r;
    try {
      r = await depo.medyaGetir(id);
    } catch {
      if (oynatici.mesaj === m.id) sesDurdur();
      return toast('Ses yüklenemedi (çevrimdışı)');
    }
    if (oynatici.mesaj !== m.id) return; // bu arada başka ses seçildi
    if (!r) { sesDurdur(); return toast('Bu sesli mesaj artık bu cihazda ve sunucuda yok'); }
    const a = new Audio(r.url);
    oynatici.audio = a;
    a.addEventListener('loadedmetadata', () => { if (Number.isFinite(a.duration) && a.duration > 0) oynatici.sure = a.duration; });
    a.addEventListener('timeupdate', sesCiz);
    a.addEventListener('play', sesCiz);
    a.addEventListener('pause', sesCiz);
    a.addEventListener('ended', () => { if (oynatici.audio === a) sesDurdur(); });
    if (oran) { try { a.currentTime = oran * oynatici.sure; } catch { /* */ } }
    try { await a.play(); } catch { if (oynatici.audio === a) sesDurdur(); toast('Ses çalınamadı'); }
  }

  async function yaziyaCevir(m) {
    if (ceviriliyor.has(m.id)) return;
    ceviriliyor.add(m.id);
    ciz();
    try {
      const r = await api(`/api/mesajlar/${m.id}/yaziya`, { method: 'POST' });
      const guncel = (await depo.mesajAl(m.id)) || m;
      await depo.mesajlariYaz([{ ...guncel, ceviri: r.ceviri }]);
      if (typeof r.kalan === 'number' && r.kalan <= 2) toast(r.kalan ? `Bugün ${r.kalan} çeviri hakkın kaldı` : 'Bugünkü son çeviri hakkını kullandın');
    } catch (err) {
      if (err.veri?.hak) hakKart(err.veri);
      else toast(err.message);
    } finally {
      ceviriliyor.delete(m.id);
      await yenidenYukle();
    }
  }

  function ekCubukCiz() {
    const c = yazmaEl.querySelector('[data-ek-cubuk]');
    if (!c) return;
    if (duzenlenen) {
      c.innerHTML = `<div class="ek-satir"><span class="ek-ikon">${ikon('kalem', 18)}</span><span class="esnek"><b>Mesajı düzenle</b><span class="tasma">${e(duzenlenen.metin)}</span></span><button class="ikon-btn kucuk" data-ek-kapat aria-label="Vazgeç">${ikon('kapat', 18)}</button></div>`;
    } else if (yanit) {
      const k = kisiBul(yanit.gonderen_id);
      c.innerHTML = `<div class="ek-satir"><span class="ek-ikon">↩</span><span class="esnek"><b>${e(yanit.gonderen_id === ben.id ? 'Kendine' : k?.ad || 'Mesaja')} yanıt</b><span class="tasma">${e(mesajOzeti(yanit))}</span></span><button class="ikon-btn kucuk" data-ek-kapat aria-label="Yanıtı kaldır">${ikon('kapat', 18)}</button></div>`;
    } else {
      c.innerHTML = '';
    }
    gonderDugmesi();
  }

  function bahisKontrol(ta) {
    const kutu = yazmaEl.querySelector('[data-bahis]');
    if (s.tip === 'birebir' || s.tip === 'kendime' || !detay?.uyeler) return kutu.classList.add('gizli');
    const once = ta.value.slice(0, ta.selectionStart);
    const m = once.match(/(?:^|\s)@([a-z0-9_.]{0,20})$/i);
    if (!m) return kutu.classList.add('gizli');
    const q = m[1].toLocaleLowerCase('tr');
    const adaylar = detay.uyeler.filter((u) => u.id !== ben.id && (u.kullanici_adi.includes(q) || u.ad.toLocaleLowerCase('tr').startsWith(q))).slice(0, 6);
    if (!adaylar.length) return kutu.classList.add('gizli');
    kutu.classList.remove('gizli');
    kutu.innerHTML = adaylar.map((u) => `<button type="button" data-bahis-sec="${e(u.kullanici_adi)}">${avatar(u, 'mini')}<span><b>${e(u.ad)}</b> <span class="soluk">@${e(u.kullanici_adi)}</span></span></button>`).join('');
  }

  async function metinGonder() {
    const ta = yazmaEl.querySelector('[data-girdi]');
    const metin = ta.value.trim();
    if (!metin) return;
    if ([...metin].length > SINIRLAR.mesaj) return toast(`Mesaj en fazla ${SINIRLAR.mesaj} karakter`);
    if (duzenlenen) {
      const m = duzenlenen;
      try {
        await api(`/api/mesajlar/${m.id}`, { method: 'PUT', body: { metin } });
        await depo.mesajlariYaz([{ ...m, metin, duzenlendi: true }]);
        duzenlenen = null;
        ta.value = '';
        sessionStorage.removeItem(`taslak:${chatId}`);
        boyutla(ta);
        ekCubukCiz();
        await yenidenYukle();
        hemenYokla();
      } catch (err) { toast(err.message); }
      return;
    }
    const govde = { tip: 'metin', metin };
    const y = yanit;
    if (y) govde.yanit_id = y.id;
    ta.value = '';
    sessionStorage.removeItem(`taslak:${chatId}`);
    boyutla(ta);
    yanit = null;
    ekCubukCiz();
    yazmaEl.querySelector('[data-bahis]')?.classList.add('gizli');
    await gonder(chatId, govde, { yanit: y ? { id: y.id, gonderen_id: y.gonderen_id, tip: y.tip, metin: mesajOzeti(y) } : null });
    ta.focus();
  }

  // Fotoğraf: 1600 px, WebP 0.8; GIF olduğu gibi (animasyon bozulmasın)
  async function gorselHazirla(f) {
    if (f.type === 'image/gif') {
      if (f.size > SINIRLAR.dosyaBayt) throw new Error('GIF en fazla 2 MB olabilir');
      return f;
    }
    return resimSikistir(f, { maxKenar: 1600, kalite: 0.8, hedefBayt: SINIRLAR.dosyaBayt });
  }

  async function gorselGonder(f, { sor = true } = {}) {
    let tek = false;
    let aciklama = '';
    if (sor) {
      const url = URL.createObjectURL(f);
      const sonuc = await new Promise((coz) => {
        const m = modal(`
          <h2>Fotoğraf gönder</h2>
          <img src="${url}" alt="" class="onizleme-buyuk">
          <input class="girdi" data-aciklama maxlength="${SINIRLAR.mesaj}" placeholder="Açıklama ekle (isteğe bağlı)">
          ${s.tip !== 'kendime' ? `<label class="satir anahtar-satir"><input type="checkbox" data-tek> <span><b>Tek gösterimlik</b><br><span class="soluk kucuk-yazi">Karşı taraf bir kez açar; sadece Android uygulamasında açılır.</span></span></label>` : ''}
          <button class="btn tam" data-gonder>${ikon('gonder', 20)} Gönder</button>`);
        let ok = false;
        m.el.querySelector('[data-gonder]').onclick = () => {
          ok = true;
          tek = !!m.el.querySelector('[data-tek]')?.checked;
          aciklama = m.el.querySelector('[data-aciklama]').value.trim();
          m.kapat();
        };
        m.el.addEventListener('close', () => { URL.revokeObjectURL(url); coz(ok); });
      });
      if (!sonuc) return;
    }
    let blob;
    try {
      blob = await gorselHazirla(f);
    } catch (err) { return toast(err.message || 'Görsel hazırlanamadı'); }
    const ad = (f.name || 'foto').replace(/\.[^.]+$/, '') + (blob.type === 'image/gif' ? '.gif' : blob.type === 'image/webp' ? '.webp' : '.jpg');
    const y = yanit;
    yanit = null;
    ekCubukCiz();
    await gonder(chatId, { tip: tek ? 'tek' : 'gorsel', metin: aciklama || undefined, yanit_id: y?.id }, { blob, dosyaTip: tek ? 'tek' : 'mesaj', ad });
  }

  async function dosyaGonder() {
    if (!durum.limitler?.dosya) return premiumKart('Dosya göndermek');
    const f = await dosyaSec('*/*');
    if (!f) return;
    if (f.size > SINIRLAR.dosyaBayt) return toast('Dosya en fazla 2 MB olabilir');
    if (f.type.startsWith('image/') && f.type !== 'image/gif') return gorselGonder(f);
    await gonder(chatId, { tip: 'dosya' }, { blob: f, dosyaTip: 'mesaj', ad: f.name.slice(0, 100) });
  }

  async function anketOlustur() {
    const m = modal(`
      <h2>Anket</h2>
      <label class="alan"><span>Soru</span><input class="girdi" data-soru maxlength="${SINIRLAR.soru}" placeholder="Ne soruyorsun?"></label>
      <div class="yigin kucuk" data-secenekler></div>
      <button class="btn ikincil orta-boy" data-ekle>${ikon('arti', 18)} Seçenek ekle</button>
      <label class="satir anahtar-satir"><input type="checkbox" data-coklu> <span>Birden fazla seçilebilsin</span></label>
      <label class="satir anahtar-satir"><input type="checkbox" data-anonim> <span><b>Gizli oy</b><br><span class="soluk kucuk-yazi">Kimin neye oy verdiği kimseye görünmez, sadece sayılar.</span></span></label>
      <label class="satir anahtar-satir"><input type="checkbox" data-sonuc-gizli> <span><b>Sonuçlar oy verince görünsün</b><br><span class="soluk kucuk-yazi">Oy vermeyen sonuçları göremez, kimse etkilenmez.</span></span></label>
      <p class="soluk kucuk-yazi" style="margin:0">Anketler 30 gün sonra silinir.</p>
      <button class="btn tam" data-olustur>Gönder</button>`);
    const kap = m.el.querySelector('[data-secenekler]');
    const ekle = (v = '') => {
      if (kap.children.length >= 10) return toast('En fazla 10 seçenek');
      const d = document.createElement('div');
      d.className = 'satir';
      d.style.gap = '8px';
      d.innerHTML = `<input class="girdi" maxlength="${SINIRLAR.sik}" placeholder="Seçenek ${kap.children.length + 1}" value="${e(v)}"><button class="ikon-btn kucuk" aria-label="Sil">${ikon('kapat', 16)}</button>`;
      d.querySelector('button').onclick = () => { if (kap.children.length > 2) d.remove(); };
      kap.appendChild(d);
    };
    ekle(); ekle();
    m.el.querySelector('[data-ekle]').onclick = () => ekle();
    m.el.querySelector('[data-olustur]').onclick = async () => {
      const soru = m.el.querySelector('[data-soru]').value.trim();
      const secenekler = [...kap.querySelectorAll('input')].map((i) => i.value.trim()).filter(Boolean);
      if (!soru) return toast('Soruyu yaz');
      if (secenekler.length < 2) return toast('En az 2 seçenek yaz');
      if (new Set(secenekler.map((x) => x.toLocaleLowerCase('tr'))).size !== secenekler.length) return toast('Aynı seçenek iki kez yazılmış');
      m.kapat();
      const isaret = (x) => m.el.querySelector(x).checked;
      await gonder(chatId, { tip: 'anket', anket: { soru, secenekler, coklu: isaret('[data-coklu]'), anonim: isaret('[data-anonim]'), sonuc_gizli: isaret('[data-sonuc-gizli]') } });
    };
  }

  // ------------------------------------------------------------ GIF seçici
  async function gifSecici() {
    const m = modal(`
      <div class="satir arali"><h2>GIF</h2><span class="soluk kucuk-yazi">GIPHY</span></div>
      <div class="segment" data-gif-sekme><button aria-pressed="true" data-s="ara">Ara</button><button aria-pressed="false" data-s="kayitli">Kaydettiklerim</button></div>
      <label class="arama" data-gif-arama>${ikon('ara', 18)}<input type="search" placeholder="GIF ara" aria-label="GIF ara"></label>
      <div class="gif-izgara" data-gif-izgara>${'<div class="gif-yer"></div>'.repeat(6)}</div>
      <button class="btn ikincil orta-boy gizli" data-gif-daha>Daha fazla</button>`, { sinif: 'gif-modal' });
    const izgara = m.el.querySelector('[data-gif-izgara]');
    const daha = m.el.querySelector('[data-gif-daha]');
    let q = '';
    let offset = 0;
    let sekmeAd = 'ara';
    let zaman;
    let kayitli = new Set();
    try { kayitli = new Set((await api('/api/gif/kayitli')).gifler.map((g) => g.url)); } catch { /* */ }
    const kart = (g) => `<div class="gif-kart"><button class="gif-sec" data-url="${e(g.url)}"><img src="${e(g.onizleme || g.url)}" alt="${e(g.baslik || 'GIF')}" loading="lazy"></button>
      <button class="gif-yildiz ${kayitli.has(g.url) ? 'secili' : ''}" data-kaydet="${e(g.url)}" aria-label="Kaydet">${ikon('yildiz', 16)}</button></div>`;
    async function getir(ekle = false) {
      if (!ekle) { offset = 0; izgara.innerHTML = '<div class="gif-yer"></div>'.repeat(6); }
      try {
        if (sekmeAd === 'kayitli') {
          const r = await api('/api/gif/kayitli');
          kayitli = new Set(r.gifler.map((g) => g.url));
          izgara.innerHTML = r.gifler.length ? r.gifler.map((g) => kart({ url: g.url })).join('') : '<p class="soluk kucuk-yazi">Henüz GIF kaydetmedin. Bir GIF\'teki ☆ ile kaydet.</p>';
          daha.classList.add('gizli');
          return;
        }
        const r = await api(`/api/gif?q=${encodeURIComponent(q)}&offset=${offset}`);
        const html = r.gifler.map(kart).join('');
        if (ekle) izgara.insertAdjacentHTML('beforeend', html);
        else izgara.innerHTML = html || '<p class="soluk kucuk-yazi">Sonuç yok.</p>';
        offset = r.sonraki;
        daha.classList.toggle('gizli', !r.gifler.length || offset >= r.toplam);
      } catch (err) {
        izgara.innerHTML = `<p class="soluk kucuk-yazi">${e(err.message)}</p>`;
      }
    }
    m.el.querySelector('[data-gif-arama] input').addEventListener('input', (ev) => {
      clearTimeout(zaman);
      zaman = setTimeout(() => { q = ev.target.value.trim(); getir(); }, 350);
    });
    m.el.addEventListener('click', async (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      if (b.dataset.s) {
        sekmeAd = b.dataset.s;
        m.el.querySelectorAll('[data-gif-sekme] button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        m.el.querySelector('[data-gif-arama]').classList.toggle('gizli', sekmeAd === 'kayitli');
        getir();
      } else if (b.hasAttribute('data-gif-daha')) {
        getir(true);
      } else if (b.dataset.url) {
        m.kapat();
        const y = yanit;
        yanit = null;
        ekCubukCiz();
        await gonder(chatId, { tip: 'gif', url: b.dataset.url, yanit_id: y?.id });
      } else if (b.dataset.kaydet) {
        const url = b.dataset.kaydet;
        try {
          if (kayitli.has(url)) {
            await api(`/api/gif/kayitli?url=${encodeURIComponent(url)}`, { method: 'DELETE' });
            kayitli.delete(url);
            b.classList.remove('secili');
            if (sekmeAd === 'kayitli') b.closest('.gif-kart').remove();
          } else {
            await api('/api/gif/kayitli', { method: 'POST', body: { url } });
            kayitli.add(url);
            b.classList.add('secili');
            toast('GIF kaydedildi');
          }
        } catch (err) { toast(err.message); }
      }
    });
    getir();
  }

  // ------------------------------------------------------------ mesaj işlemleri
  function mesajMenu(m) {
    if (m.tip === 'sistem') return;
    const benim = m.gonderen_id === ben.id;
    const gecici = typeof m.id !== 'number';
    if (gecici) {
      const mm = modal(`<h2>Gönderilmedi</h2><div class="yigin">
        ${m.durum === 'hata' ? '<button class="btn tam" data-x="tekrar">Tekrar dene</button>' : '<p class="soluk">Bağlantı gelince otomatik gönderilecek.</p>'}
        <button class="btn tam tehlike" data-x="vazgec">Mesajı sil</button></div>`);
      mm.el.onclick = (ev) => {
        const x = ev.target.closest('[data-x]')?.dataset.x;
        if (x === 'tekrar') { mm.kapat(); tekrarDene(m); }
        if (x === 'vazgec') { mm.kapat(); vazgec(m); }
      };
      return;
    }
    const p = durum.limitler || {};
    const benimTepki = (m.tepkiler || []).find((t) => t.u === ben.id)?.e;
    const yonetici = detay && (detay.rol === 'baskan' || detay.rol === 'yardimci');
    const duzenlenebilir = benim && m.tip === 'metin' && !m.silindi && Date.now() - m.olusturma < DUZENLEME_MS;
    const sabitlenebilir = !m.silindi && (s.tip !== 'grup' || yonetici) && (s.tip !== 'genel' || ben.admin);
    const sabitMi = (s.sabit_mesaj_id || detay?.sabit_mesaj_id) === m.id;
    const kopyaMetni = m.metin || m.ceviri;
    const secenekler = [
      !m.silindi && ['yanitla', 'Yanıtla', '↩'],
      kopyaMetni && !m.silindi && ['kopyala', 'Kopyala', ikon('kopyala', 18)],
      duzenlenebilir && ['duzenle', 'Düzenle', ikon('kalem', 18)],
      m.tip === 'ses' && !m.silindi && !m.ceviri && durum.ozellikler?.kumru && ['cevir', 'Yazıya çevir', ikon('yazi', 18)],
      sabitlenebilir && ['sabitle', sabitMi ? 'Sabitlemeyi kaldır' : 'Sabitle', '📌', !p.sabitleme],
      m.tip === 'gif' && !m.silindi && durum.ozellikler?.gif && ['gifkaydet', "GIF'i kaydet", ikon('yildiz', 18)],
      m.tip === 'anket' && m.anket && !m.anket.anonim && m.anket.sayilar !== null && ['oylar', 'Oyları gör', ikon('grafik', 18)],
      ['sec', 'Seç', ikon('sec', 18)],
      ['sil', 'Sil', ikon('cop', 18)],
      !benim && !m.silindi && ['sikayet', 'Şikayet et', ikon('bayrak', 18)],
    ].filter(Boolean);
    void yonetici;
    const mm = modal(`
      ${!m.silindi ? `<div class="tepki-sec">${TEPKILER.map((t) => `<button class="${benimTepki === t ? 'secili' : ''}" data-t="${t}" aria-label="${t}">${t}</button>`).join('')}</div>` : ''}
      <div class="menu-liste">${secenekler.map(([k, ad, ik, prem]) => `<button class="menu-oge ${k === 'sil' ? 'tehlike-yazi' : ''}" data-x="${k}"><span class="menu-ikon">${ik}</span>${ad}${prem ? ' <span class="rozet kral">KRAL</span>' : ''}</button>`).join('')}</div>`);
    mm.el.addEventListener('click', async (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      if (b.dataset.t) {
        mm.kapat();
        return tepkiVer(m, benimTepki === b.dataset.t ? '' : b.dataset.t);
      }
      const x = b.dataset.x;
      if (!x) return;
      mm.kapat();
      try {
        if (x === 'yanitla') {
          yanit = m; duzenlenen = null; ekCubukCiz();
          yazmaEl.querySelector('[data-girdi]')?.focus();
        } else if (x === 'kopyala') {
          kopyala(kopyaMetni);
        } else if (x === 'cevir') {
          yaziyaCevir(m);
        } else if (x === 'sec') {
          secimAc(m);
        } else if (x === 'sil') {
          await silDialog([m]);
        } else if (x === 'duzenle') {
          duzenlenen = m; yanit = null;
          const ta = yazmaEl.querySelector('[data-girdi]');
          ta.value = m.metin; boyutla(ta); ta.focus();
          ekCubukCiz();
        } else if (x === 'sabitle') {
          if (!p.sabitleme) return premiumKart('Mesaj sabitleme (Kral)');
          await api(`/api/sohbetler/${encodeURIComponent(chatId)}/sabit`, { method: 'PUT', body: { mesaj_id: sabitMi ? null : m.id } });
          s.sabit_mesaj_id = sabitMi ? null : m.id;
          if (detay) detay.sabit_mesaj_id = s.sabit_mesaj_id;
          sabitCiz();
          hemenYokla();
        } else if (x === 'gifkaydet') {
          await api('/api/gif/kayitli', { method: 'POST', body: { url: m.url } });
          toast('GIF kaydedildi');
        } else if (x === 'oylar') {
          oylarModal(m);
        } else if (x === 'sikayet') {
          sikayetModal('mesaj', String(m.id));
        }
      } catch (err) {
        if (err.veri?.premium) premiumKart(err.message.replace(/ (Premium|Kral) özelliği$/, ''));
        else toast(err.message);
      }
    });
  }

  function herkestenSilinebilir(m) {
    const yonetici = detay && (detay.rol === 'baskan' || detay.rol === 'yardimci');
    return !m.silindi && typeof m.id === 'number'
      && (m.gonderen_id === ben.id || (s.tip === 'grup' && yonetici) || (s.tip === 'genel' && ben.admin));
  }

  // Sil: "Benden sil" / (izin varsa) "Herkesten sil". Tek mesaj ya da seçilenler.
  async function silDialog(ms) {
    ms = ms.filter((m) => typeof m.id === 'number');
    if (!ms.length) return false;
    const herkes = ms.every(herkestenSilinebilir);
    const secim = await new Promise((coz) => {
      const mm = modal(`<h2>${ms.length > 1 ? `${ms.length} mesaj silinsin mi?` : 'Mesaj silinsin mi?'}</h2>
        <div class="yigin">
          ${herkes ? '<button class="btn tam tehlike" data-s="herkes">Herkesten sil</button>' : ''}
          <button class="btn tam ${herkes ? 'ikincil' : 'tehlike'}" data-s="ben">Benden sil</button>
          <button class="btn tam hayalet" data-kapat>Vazgeç</button>
        </div>`);
      let v = null;
      mm.el.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-s]');
        if (b) { v = b.dataset.s; mm.kapat(); }
      });
      mm.el.addEventListener('close', () => coz(v));
    });
    if (!secim) return false;
    let sorun = null;
    for (const m of ms) {
      try {
        if (oynatici.mesaj === m.id) sesDurdur();
        if (secim === 'herkes') {
          await api(`/api/mesajlar/${m.id}?herkes=1`, { method: 'DELETE' });
          await depo.mesajlariYaz([{ ...m, silindi: true, metin: null, url: null, dosya: null, ceviri: null, tepkiler: [], anket: undefined }]);
        } else {
          await api(`/api/mesajlar/${m.id}`, { method: 'DELETE' });
          await depo.mesajlariSil([m.id]);
        }
        if (m.dosya?.id) depo.medyaSil(m.dosya.id).catch(() => {});
      } catch (err) { sorun = err; }
    }
    await yenidenYukle();
    hemenYokla();
    if (sorun) toast(sorun.message);
    return true;
  }

  // ------------------------------------------------------------ "Seç" modu
  const secilebilir = (m) => m && typeof m.id === 'number' && m.tip !== 'sistem';
  function secimAc(m) {
    secimModu = true;
    secili.clear();
    if (secilebilir(m)) secili.add(m.id);
    secimCiz();
  }
  function secimKapat() {
    secimModu = false;
    secili.clear();
    secimCiz();
  }
  function secimDegistir(m) {
    if (!secilebilir(m)) return;
    if (secili.has(m.id)) secili.delete(m.id); else secili.add(m.id);
    if (!secili.size) return secimKapat();
    secimCiz();
  }
  function secimCiz() {
    for (const id of [...secili]) if (!mesajlar.some((m) => m.id === id)) secili.delete(id);
    if (secimModu && !secili.size) secimModu = false;
    el.querySelector('.sohbet-ekran')?.classList.toggle('secim', secimModu);
    const say = el.querySelector('[data-secim-sayi]');
    if (say) say.textContent = `${secili.size} seçildi`;
    for (const n of liste.querySelectorAll('.mesaj')) n.classList.toggle('secili', secili.has(Number(n.dataset.id)));
  }
  function secimKopyala() {
    const ms = mesajlar.filter((m) => secili.has(m.id));
    if (!ms.length) return;
    const satirlar = ms.map((m) => {
      const yazi = m.metin || m.ceviri || mesajOzeti(m);
      if (ms.length === 1) return yazi;
      const ad = m.gonderen_id === ben.id ? ben.ad : (kisiBul(m.gonderen_id)?.ad || 'Biri');
      return `[${saat(m.olusturma)}] ${ad}: ${yazi}`;
    });
    kopyala(satirlar.join('\n'), ms.length > 1 ? `${ms.length} mesaj kopyalandı` : 'Kopyalandı');
    secimKapat();
  }
  async function secimSil() {
    const ms = mesajlar.filter((m) => secili.has(m.id));
    if (await silDialog(ms)) secimKapat();
  }

  async function tepkiVer(m, emoji) {
    const eski = m.tepkiler || [];
    const yeni = eski.filter((t) => t.u !== ben.id);
    if (emoji) yeni.push({ u: ben.id, e: emoji });
    await depo.mesajlariYaz([{ ...m, tepkiler: yeni }]);
    await yenidenYukle();
    try {
      await api(`/api/mesajlar/${m.id}/tepki`, { method: 'POST', body: { emoji } });
      hemenYokla();
    } catch (err) {
      toast(err.message);
      await depo.mesajlariYaz([m]);
      await yenidenYukle();
    }
  }

  async function oyVer(m, i) {
    const a = anketVeri(m.anket);
    let secim = new Set(a.benim);
    if (a.coklu) { if (secim.has(i)) secim.delete(i); else secim.add(i); } else secim = secim.has(i) ? new Set() : new Set([i]);
    // İyimser güncelleme: sayılar görünüyorsa kendi oyumu yansıt
    const sayilar = a.sayilar && a.sayilar.map((n, x) => n - (a.benim.includes(x) ? 1 : 0) + (secim.has(x) ? 1 : 0));
    const kisi = a.kisi === null ? null : a.kisi - (a.benim.length ? 1 : 0) + (secim.size ? 1 : 0);
    const oylar = a.oylar.filter((o) => o.u !== ben.id).concat(a.anonim ? [] : [...secim].map((x) => ({ u: ben.id, i: x })));
    await depo.mesajlariYaz([{ ...m, anket: { ...a, benim: [...secim], sayilar, kisi, oylar } }]);
    await yenidenYukle();
    try {
      const r = await api(`/api/mesajlar/${m.id}/oy`, { method: 'POST', body: { secimler: [...secim] } });
      if (r.mesaj) { await depo.kisileriYaz(r.kisiler || {}); await depo.mesajlariYaz([r.mesaj]); await yenidenYukle(); }
      hemenYokla();
    } catch (err) {
      toast(err.message);
      await depo.mesajlariYaz([m]);
      await yenidenYukle();
    }
  }

  function oylarModal(m) {
    const a = m.anket;
    modal(`<h2>${e(a.soru)}</h2>
      ${a.secenekler.map((sec, i) => {
    const kim = a.oylar.filter((o) => o.i === i).map((o) => kisiBul(o.u));
    return `<div class="yigin kucuk"><div class="satir arali"><b>${e(sec)}</b><span class="soluk">${kim.length} oy</span></div>
          ${kim.length ? kim.map((k) => `<div class="satir">${avatar(k || { ad: '?' }, 'mini')}<span>${k ? isimEtiketi(k) : 'Biri'}</span></div>`).join('') : '<span class="soluk kucuk-yazi">Oy yok</span>'}</div>`;
  }).join('')}
      <button class="btn tam ikincil" data-kapat>Kapat</button>`);
  }

  async function tekAc(m) {
    if (m.dosya?.mime?.startsWith('audio/')) return tekDinle(m);
    const android = uygulamaIcindeMi() && window.Capacitor?.getPlatform?.() === 'android';
    if (!android) {
      const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent);
      modal(`<div class="yigin premium-kart">
        <div class="tac" style="background:var(--mor)">${ikon('kilit', 30)}</div>
        <h2>Sadece Android uygulamasında</h2>
        <p class="soluk" style="margin:0">Tek gösterimlik fotoğraflar ekran görüntüsü alınamasın diye sadece NaberApp Android uygulamasında açılır.${iphone ? ' iPhone\'da açılamaz.' : ''}</p>
        ${!iphone && durum.ozellikler?.apk_url ? `<a class="btn tam" href="${e(durum.ozellikler.apk_url)}" download data-dis>${ikon('indir', 20)} Android uygulamasını indir</a>` : ''}
        <button class="btn tam ikincil" data-kapat>Tamam</button></div>`);
      return;
    }
    try {
      const res = await api(`/api/mesajlar/${m.id}/ac`, { method: 'POST', basliklar: { 'x-naber-uygulama': 'android' } });
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const video = blob.type.startsWith('video/');
      const mm = modal(`<div class="tek-izleyici">${video ? `<video src="${url}" autoplay playsinline controls></video>` : `<img src="${url}" alt="">`}</div>
        <button class="btn tam ikincil" data-kapat>Kapat</button>`, { sinif: 'tam-ekran' });
      mm.el.addEventListener('close', () => URL.revokeObjectURL(url));
      await depo.mesajlariYaz([{ ...m, tek: { ...(m.tek || {}), acildi: true } }]);
      await yenidenYukle();
    } catch (err) { toast(err.message); }
  }

  // Tek dinlemelik ses: bir kez çalınır, pencere kapanınca biter (ses ekran görüntüsüyle korunamaz; her yerde açılır)
  async function tekDinle(m) {
    if (!(await onay('Tek dinlemelik sesli mesaj. Bir kez dinleyebilirsin, kapatınca bir daha açılmaz.', { evet: 'Dinle' }))) return;
    try {
      sesDurdur();
      const res = await api(`/api/mesajlar/${m.id}/ac`, { method: 'POST' });
      const url = URL.createObjectURL(await res.blob());
      const mm = modal(`<h2>${ikon('mikrofon', 20)} Tek dinlemelik</h2>
        <audio src="${url}" autoplay controls controlslist="nodownload noplaybackrate" class="tek-ses"></audio>
        <button class="btn tam ikincil" data-kapat>Kapat</button>`);
      mm.el.addEventListener('close', () => { mm.el.querySelector('audio')?.pause(); URL.revokeObjectURL(url); });
      await depo.mesajlariYaz([{ ...m, tek: { ...(m.tek || {}), acildi: true } }]);
      await yenidenYukle();
    } catch (err) { toast(err.message); }
  }

  function buyut(src) {
    const mm = modal(`<div class="tek-izleyici"><img src="${src}" alt="Fotoğraf"></div>
      <div class="satir"><a class="btn ikincil esnek" href="${src}" download="naberapp-foto" data-dis>${ikon('indir', 18)} İndir</a><button class="btn esnek" data-kapat>Kapat</button></div>`, { sinif: 'tam-ekran' });
    return mm;
  }

  async function dosyaIndir(id, ad) {
    if (!id) return;
    try {
      const r = await depo.medyaGetir(id);
      if (!r) return toast('Dosya artık bu cihazda ve sunucuda yok');
      const a = document.createElement('a');
      a.href = r.url;
      a.download = ad || 'dosya';
      a.setAttribute('data-dis', '');
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch { toast('İndirilemedi'); }
  }

  function mesajaGit(id) {
    const n = liste.querySelector(`[data-id="${CSS.escape(String(id))}"]`);
    if (!n) return toast('Mesaj daha eskide; yukarı kaydır');
    n.scrollIntoView({ block: 'center', behavior: 'smooth' });
    n.classList.add('vurgula');
    setTimeout(() => n.classList.remove('vurgula'), 1500);
  }

  // ------------------------------------------------------------ olaylar
  const mesajBul = (n) => {
    const k = n?.closest('[data-id]')?.dataset.id;
    if (!k) return null;
    return mesajlar.find((m) => String(m.id) === k) || null;
  };

  // "Devamını oku": mesaj menüsü açılmadan önce yakala
  liste.addEventListener('click', (ev) => {
    const dv = ev.target.closest('[data-devami]');
    if (!dv || secimModu) return;
    ev.stopPropagation();
    ev.preventDefault();
    acikMesajlar.add(Number(dv.dataset.devami));
    ciz();
  }, true);

  el.addEventListener('click', async (ev) => {
    const t = ev.target;
    // Seç modu: dokunmak seçer, başka bir şey yapmaz
    if (t.closest('[data-secim-kapat]')) return secimKapat();
    if (t.closest('[data-secim-kopyala]')) return secimKopyala();
    if (t.closest('[data-secim-sil]')) return secimSil();
    if (secimModu && t.closest('.mesaj')) {
      ev.preventDefault();
      return secimDegistir(mesajBul(t));
    }
    if (t.closest('[data-git]')) {
      ev.preventDefault();
      return mesajaGit(Number(t.closest('[data-git]').dataset.git));
    }
    if (t.closest('[data-asagi]')) { alan.scrollTo({ top: alan.scrollHeight, behavior: 'smooth' }); return; }
    if (t.closest('[data-premium]')) return premiumKart('Kendine mesaj');
    if (t.closest('[data-ek-kapat]')) {
      if (duzenlenen) { const ta = yazmaEl.querySelector('[data-girdi]'); ta.value = ''; boyutla(ta); }
      yanit = null; duzenlenen = null; ekCubukCiz(); return;
    }
    const bahis = t.closest('[data-bahis-sec]');
    if (bahis) {
      const ta = yazmaEl.querySelector('[data-girdi]');
      const once = ta.value.slice(0, ta.selectionStart).replace(/@([a-z0-9_.]{0,20})$/i, `@${bahis.dataset.bahisSec} `);
      ta.value = once + ta.value.slice(ta.selectionStart);
      ta.focus();
      ta.selectionStart = ta.selectionEnd = once.length;
      yazmaEl.querySelector('[data-bahis]').classList.add('gizli');
      return;
    }
    if (t.closest('[data-ekler]')) return ekMenusu();
    if (t.closest('[data-planli-ac]')) return planliListesi();
    if (t.closest('[data-sohbet-menu]')) return sohbetMenusu(t.closest('[data-sohbet-menu]'));
    const cip = t.closest('[data-cip]');
    if (cip) {
      const k = cip.dataset.cip;
      if (k === 'foto') { const f = await dosyaSec('image/*'); if (f) gorselGonder(f); }
      if (k === 'kamera') { const f = await dosyaSec('image/*', 'environment'); if (f) gorselGonder(f); }
      if (k === 'gif') gifSecici();
      if (k === 'anket') anketOlustur();
      if (k === 'dosya') dosyaGonder();
      return;
    }
    const m = mesajBul(t);
    if (!m) return;
    if (t.closest('[data-tekrar]')) return tekrarDene(m);
    if (t.closest('[data-vazgec]')) return vazgec(m);
    const tep = t.closest('[data-tepki]');
    if (tep) {
      const mevcutBenim = (m.tepkiler || []).find((x) => x.u === ben.id)?.e;
      return tepkiVer(m, mevcutBenim === tep.dataset.tepki ? '' : tep.dataset.tepki);
    }
    const oy = t.closest('[data-oy]');
    if (oy) return oyVer(m, Number(oy.dataset.oy));
    if (t.closest('[data-oylar]')) return oylarModal(m);
    if (t.closest('[data-tek]')) return tekAc(m);
    if (t.closest('[data-oynat]')) return sesOynat(m);
    if (t.closest('[data-cevir]')) return yaziyaCevir(m);
    if (t.closest('input, [data-ses-cubuk]')) return;
    if (t.closest('[data-buyut]')) return buyut(t.closest('[data-buyut]').src);
    const ind = t.closest('[data-indir]');
    if (ind) return dosyaIndir(ind.dataset.indir, ind.dataset.ad);
    if (t.closest('a')) return;
    if (!dokunmatik && t.closest('.balon2')) mesajMenu(m);
  });

  // Uzun basma (telefonda ~400 ms) ve sağ tık: mesaj menüsü (Seç modunda seçer)
  uzunBas(liste, '.mesaj', (n) => {
    const m = mesajBul(n);
    if (!m) return;
    if (secimModu) secimDegistir(m); else mesajMenu(m);
  });

  // Sesli mesaj ilerleme çubuğu: sürüklerken süreyi göster, bırakınca o noktaya git
  liste.addEventListener('input', (ev) => {
    const c = ev.target.closest('[data-ses-cubuk]');
    if (!c) return;
    const k = c.closest('.ses-kutu');
    k._surukle = true;
    const m = mesajBul(c);
    const sure = oynatici.mesaj === m?.id ? oynatici.sure : (m?.sure || 0);
    k.querySelector('[data-ses-sure]').textContent = sureYaz((c.value / 1000) * sure);
  });
  liste.addEventListener('change', (ev) => {
    const c = ev.target.closest('[data-ses-cubuk]');
    if (!c) return;
    c.closest('.ses-kutu')._surukle = false;
    const m = mesajBul(c);
    if (m) sesOynat(m, c.value / 1000);
  });

  const tusla = (ev) => {
    if (ev.key === 'Escape' && secimModu) secimKapat();
  };
  document.addEventListener('keydown', tusla);

  el.addEventListener('submit', (ev) => {
    if (!ev.target.matches('[data-form]')) return;
    ev.preventDefault();
    metinGonder();
  });

  el.querySelector('[data-sabit]').addEventListener('click', (ev) => {
    const id = Number(ev.currentTarget.dataset.git);
    if (id) mesajaGit(id);
  });

  // Yukarı kaydırınca eski mesajlar
  alan.addEventListener('scroll', async () => {
    asagiGuncelle();
    if (alan.scrollTop > 200 || eskiYukleniyor || basaUlasildi) return;
    eskiYukleniyor = true;
    try {
      const enEski = mesajlar.find((m) => typeof m.id === 'number');
      const yerel = enEski ? await depo.mesajlariAl(chatId, { once: enEski.id, limit: 50 }) : [];
      if (yerel.length) {
        yukluLimit += yerel.length;
      } else if (enEski) {
        const r = await eskiMesajlar(chatId, enEski.id);
        if (r.bitti && !r.adet) basaUlasildi = true;
        yukluLimit += r.adet || 0;
      } else {
        basaUlasildi = true;
      }
      mesajlar = await depo.mesajlariAl(chatId, { limit: yukluLimit });
      ciz({ ustEklendi: true });
    } catch { /* çevrimdışı */ } finally {
      eskiYukleniyor = false;
    }
  }, { passive: true });

  const gorunurluk = () => { if (!document.hidden) okunduGonder(); };
  document.addEventListener('visibilitychange', gorunurluk);
  const sureliZaman = setInterval(() => { if (mesajlar.some((m) => m.bitis && m.bitis < Date.now())) ciz(); }, 30000);

  const kapat = [
    dinle('mesajlar', async (v) => {
      if (v.gizlenen) return yenidenYukle();
      if (v.chatId !== chatId) return;
      const benimYeni = v.mesajlar?.some((m) => m.gonderen_id === ben.id && (m.durum === 'bekliyor' || typeof m.id === 'string'));
      if (v.okuma !== undefined) s.okuma = v.okuma;
      if (v.sabit_mesaj_id !== undefined) s.sabit_mesaj_id = v.sabit_mesaj_id;
      if (v.sureli_sn !== undefined && v.sureli_sn !== s.sureli_sn) { s.sureli_sn = v.sureli_sn; if (detay) detay.sureli_sn = v.sureli_sn; ustCiz(); }
      // Üyelik değişikliği olabilir (sistem mesajı): detayı tazele
      if (v.mesajlar?.some((m) => m.tip === 'sistem')) detayYukle();
      await yenidenYukle({ altaIn: benimYeni });
    }),
    dinle('karsi_durum', (v) => {
      if (v.chatId !== chatId) return;
      karsiDurum = v.durum;
      ustCiz();
    }),
    dinle('liste', () => {
      const yeni = sb.sohbetler.get(chatId);
      if (yeni) {
        const okuma = s.okuma;
        s = { ...s, ...yeni, okuma: yeni.okuma ?? okuma };
      }
    }),
    dinle('hesap', () => {
      if (!sb.sohbetler.has(chatId)) detayYukle();
    }),
    dinle('gonderim_hatasi', (v) => {
      if (v.chatId !== chatId) return;
      if (v.premium) premiumKart(v.hata.message.replace(/ (Premium|Kral) özelliği$/, ''));
      else toast(v.hata.message);
    }),
  ];

  // İlk çizim: önce bu cihazdan (anında), sonra sunucuyla eşitle
  ustCiz();
  yazmaCiz();
  await yenidenYukle({ altaIn: true });
  basaUlasildi = !!(await depo.metaAl(`bas:${chatId}`));
  detayYukle();
  try {
    await sohbetSenkron(chatId);
    await yenidenYukle({ altaIn: true });
  } catch (err) {
    if (err.durum === 404) detayYukle();
    else if (!mesajlar.length) liste.innerHTML = `<div class="bos-durum kucuk-yazi">${e(err.message)}</div>`;
  }
  return () => {
    kapat.forEach((f) => f());
    clearInterval(sureliZaman);
    clearTimeout(planliZaman);
    sesDurdur();
    kayitDurdur(true);
    document.removeEventListener('visibilitychange', gorunurluk);
    document.removeEventListener('keydown', tusla);
    document.body.classList.remove('sohbet-acik');
    modAyarla('diger');
  };
}
