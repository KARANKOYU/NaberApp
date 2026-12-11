// Sohbet ekranı: mesajlar, yanıt, tepki, düzenleme, silme, anket, GIF, fotoğraf/dosya, tek gösterimlik, @bahis.
import { api } from '../api.js';
import { durum } from '../durum.js';
import {
  e, ikon, avatar, toast, modal, onay, premiumKart, saat, boyutYaz, resimSikistir, dosyaSec, kopyala,
  uygulamaIcindeMi, isimEtiketi,
} from '../ui.js';
import { TEPKILER, SINIRLAR } from '../planlar.js';
import {
  sb, baslat, dinle, modAyarla, sohbetSenkron, eskiMesajlar, gonder, okunduBildir, tekrarDene, vazgec, hemenYokla,
} from '../naber/senkron.js';
import * as depo from '../naber/depo.js';
import { sohbetAvatar, durumYazisi, gunBasligi, metinHtml, mesajOzeti } from '../naber/gorunum.js';
import { sikayetModal } from './test.js';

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

  el.innerHTML = `
    <div class="sohbet-ekran">
      <header class="sohbet-ust">
        <a class="geri" href="/naberapp" aria-label="Geri">${ikon('geri', 24)}</a>
        <a class="sohbet-kimlik" href="/naberapp/s/${encodeURIComponent(chatId)}/bilgi" data-kimlik></a>
        <span data-ust-sag></span>
      </header>
      <button class="sabit-cubuk gizli" data-sabit></button>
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
      ? `<a class="btn kucuk ikincil" href="/naberapp/notlar">${ikon('liste', 18)} Notlarım</a>` : '';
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

  async function detayYukle() {
    try {
      detay = await api(`/api/sohbetler/${encodeURIComponent(chatId)}`);
      s = { ...s, ...sb.sohbetler.get(chatId), tip: detay.tip, sabit_mesaj_id: detay.sabit_mesaj_id };
      if (detay.karsi) { s.karsi = detay.karsi; karsiDurum = detay.karsi.durum; }
      if (detay.okuma !== undefined) s.okuma = detay.okuma;
      ustCiz();
      yazmaCiz();
      ciz();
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

  function anketHtml(m) {
    const a = m.anket;
    if (!a) return `<div class="anket-bitti">${ikon('grafik', 18)} Anket sona erdi</div>`;
    const toplamKisi = new Set(a.oylar.map((o) => o.u)).size;
    const benim = new Set(a.oylar.filter((o) => o.u === ben.id).map((o) => o.i));
    const bitti = a.bitis && a.bitis < Date.now();
    const enCok = Math.max(1, ...a.secenekler.map((_, i) => a.oylar.filter((o) => o.i === i).length));
    return `<div class="anket">
      <b class="anket-soru">${e(a.soru)}</b>
      <span class="soluk kucuk-yazi">${a.coklu ? 'Birden fazla seçebilirsin' : 'Bir seçenek seç'}</span>
      ${a.secenekler.map((sec, i) => {
    const n = a.oylar.filter((o) => o.i === i).length;
    return `<button class="anket-secenek ${benim.has(i) ? 'secili' : ''}" data-oy="${i}" ${bitti || typeof m.id !== 'number' ? 'disabled' : ''}>
          <span class="anket-isaret">${benim.has(i) ? ikon('tik', 14, 3) : ''}</span>
          <span class="esnek"><span class="satir arali"><span>${e(sec)}</span><b>${n}</b></span>
          <span class="anket-cubuk"><span style="width:${(n / enCok) * 100}%"></span></span></span>
        </button>`;
  }).join('')}
      <button class="anket-alt" data-oylar>${toplamKisi} kişi oy verdi${bitti ? ' · sona erdi' : ''} · Oyları gör</button>
    </div>`;
  }

  function icerikHtml(m) {
    if (m.silindi) return `<span class="silindi">${ikon('kapat', 14)} Bu mesaj silindi</span>`;
    const yazi = m.metin ? `<div class="mesaj-metin">${metinHtml(m.metin, { kullanicilar: s.tip === 'birebir' ? new Set() : kullaniciAdlari(), benKadi: ben.kullanici_adi })}</div>` : '';
    switch (m.tip) {
      case 'metin': return yazi;
      case 'gif':
        return `<div class="gif-kutu"><img src="${e(m.url)}" alt="GIF" loading="lazy" data-gif><span class="gif-etiket">GIF</span></div>`;
      case 'gorsel':
        return `<div class="medya-kutu" data-medya="${e(m.dosya?.id || '')}" data-tur="gorsel"><div class="medya-yer">${ikon('resim', 28)}</div></div>${yazi}`;
      case 'dosya': {
        const d = m.dosya || {};
        if (d.mime?.startsWith('image/')) return `<div class="medya-kutu" data-medya="${e(d.id || '')}" data-tur="gorsel"><div class="medya-yer">${ikon('resim', 28)}</div></div>${yazi}`;
        if (d.mime?.startsWith('video/')) return `<div class="medya-kutu" data-medya="${e(d.id || '')}" data-tur="video"><div class="medya-yer">${ikon('resim', 28)}</div></div>${yazi}`;
        return `<button class="dosya-kart" data-indir="${e(d.id || '')}" data-ad="${e(d.ad || 'dosya')}">
          <span class="dosya-ikon">${ikon('indir', 22)}</span>
          <span class="metinler"><b class="tasma">${e(d.ad || 'Dosya')}</b><span>${boyutYaz(d.boyut)}</span></span></button>${yazi}`;
      }
      case 'tek': {
        const benim = m.gonderen_id === ben.id;
        const durumYazi = benim
          ? (m.tek?.acan_sayisi ? `Açıldı${s.tip !== 'birebir' ? ` (${m.tek.acan_sayisi})` : ''}` : 'Henüz açılmadı')
          : (m.tek?.acildi ? 'Açıldı' : 'Açmak için dokun');
        return `<button class="tek-kart" data-tek ${benim || m.tek?.acildi ? 'disabled' : ''}>
          <span class="tek-ikon">1</span><span class="metinler"><b>Tek gösterimlik</b><span>${durumYazi}</span></span></button>`;
      }
      case 'anket': return anketHtml(m);
      default: return yazi;
    }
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
    const stil = kisi?.plan === 'kral' && kisi.isim_rengi ? ` style="color:${e(kisi.isim_rengi)}"` : '';
    return `<div class="mesaj ${benim ? 'giden' : 'gelen'} ${ilk ? 'ilk' : ''} ${balonsuz ? 'balonsuz' : ''}" data-k="${m.id}" data-id="${m.id}">
      ${!benim && grupMu ? `<span class="mesaj-avatar">${ilk ? avatar(kisi || { ad: '?' }) : ''}</span>` : ''}
      <div class="mesaj-govde">
        ${!benim && grupMu && ilk ? `<span class="gonderen"${stil}>${e(kisi ? kisi.ad : 'Silinmiş hesap')}</span>` : ''}
        <div class="balon2 ${m.silindi ? 'silik' : ''} ${m.tip === 'anket' && m.anket ? 'genis' : ''}">${yanitHtml}${icerikHtml(m)}${alt}</div>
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
          : `<img src="${r.url}" alt="Fotoğraf" data-buyut>`;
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
      <div class="hizli-cipler">
        <button class="hizli-cip" data-cip="foto">${ikon('resim', 18)} Fotoğraf</button>
        ${durum.ozellikler?.gif ? `<button class="hizli-cip" data-cip="gif"><b class="gif-yazi">GIF</b></button>` : ''}
        <button class="hizli-cip" data-cip="anket">${ikon('grafik', 18)} Anket</button>
        <button class="hizli-cip" data-cip="dosya">${ikon('indir', 18)} Dosya${p.dosya ? '' : ' <span class="rozet premium">PREMIUM</span>'}</button>
      </div>
      <div class="bahis-oneri gizli" data-bahis></div>
      <form class="yazma-satir" data-form>
        <textarea class="yazma-girdi" rows="1" maxlength="${SINIRLAR.mesaj}" placeholder="Mesaj yaz…" aria-label="Mesaj" data-girdi enterkeyhint="${dokunmatik ? 'enter' : 'send'}"></textarea>
        <button class="gonder-btn" type="submit" aria-label="Gönder">${ikon('gonder', 22)}</button>
      </form>`;
    const ta = yazmaEl.querySelector('[data-girdi]');
    const taslak = sessionStorage.getItem(`taslak:${chatId}`);
    if (taslak) ta.value = taslak;
    boyutla(ta);
    ta.addEventListener('input', () => {
      boyutla(ta);
      sessionStorage.setItem(`taslak:${chatId}`, ta.value);
      bahisKontrol(ta);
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
      await gonder(chatId, { tip: 'anket', anket: { soru, secenekler, coklu: m.el.querySelector('[data-coklu]').checked } });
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
    const herkestenSilebilir = !m.silindi && (benim || (s.tip === 'grup' && yonetici) || (s.tip === 'genel' && ben.admin));
    const duzenlenebilir = benim && m.tip === 'metin' && !m.silindi && Date.now() - m.olusturma < DUZENLEME_MS;
    const sabitlenebilir = !m.silindi && (s.tip !== 'grup' || yonetici) && (s.tip !== 'genel' || ben.admin);
    const sabitMi = (s.sabit_mesaj_id || detay?.sabit_mesaj_id) === m.id;
    const secenekler = [
      !m.silindi && ['yanitla', 'Yanıtla', '↩'],
      m.metin && !m.silindi && ['kopyala', 'Kopyala', ikon('kopyala', 18)],
      duzenlenebilir && ['duzenle', 'Düzenle', ikon('kalem', 18)],
      sabitlenebilir && ['sabitle', sabitMi ? 'Sabitlemeyi kaldır' : 'Sabitle', '📌', !p.sabitleme],
      m.tip === 'gif' && !m.silindi && durum.ozellikler?.gif && ['gifkaydet', "GIF'i kaydet", ikon('yildiz', 18)],
      m.tip === 'anket' && m.anket && ['oylar', 'Oyları gör', ikon('grafik', 18)],
      ['bendensil', 'Benden sil', ikon('cop', 18)],
      herkestenSilebilir && ['herkessil', 'Herkesten sil', ikon('cop', 18)],
      !benim && !m.silindi && ['sikayet', 'Şikayet et', ikon('bayrak', 18)],
    ].filter(Boolean);
    const mm = modal(`
      ${!m.silindi ? `<div class="tepki-sec">${TEPKILER.map((t) => `<button class="${benimTepki === t ? 'secili' : ''}" data-t="${t}" aria-label="${t}">${t}</button>`).join('')}</div>` : ''}
      <div class="menu-liste">${secenekler.map(([k, ad, ik, prem]) => `<button class="menu-oge ${k.endsWith('sil') ? 'tehlike-yazi' : ''}" data-x="${k}"><span class="menu-ikon">${ik}</span>${ad}${prem ? ' <span class="rozet kral">KRAL</span>' : ''}</button>`).join('')}</div>`);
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
          kopyala(m.metin);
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
        } else if (x === 'bendensil') {
          if (!(await onay('Mesaj senden silinsin mi?', { evet: 'Benden sil', tehlike: true }))) return;
          await api(`/api/mesajlar/${m.id}`, { method: 'DELETE' });
          if (m.dosya?.id) depo.medyaSil(m.dosya.id).catch(() => {});
          await depo.mesajlariSil([m.id]);
          await yenidenYukle();
        } else if (x === 'herkessil') {
          if (!(await onay('Mesaj herkesten silinsin mi?', { evet: 'Herkesten sil', tehlike: true }))) return;
          await api(`/api/mesajlar/${m.id}?herkes=1`, { method: 'DELETE' });
          if (m.dosya?.id) depo.medyaSil(m.dosya.id).catch(() => {});
          await depo.mesajlariYaz([{ ...m, silindi: true, metin: null, url: null, dosya: null, tepkiler: [], anket: undefined }]);
          await yenidenYukle();
          hemenYokla();
        } else if (x === 'sikayet') {
          sikayetModal('mesaj', String(m.id));
        }
      } catch (err) {
        if (err.veri?.premium) premiumKart(err.message.replace(/ (Premium|Kral) özelliği$/, ''));
        else toast(err.message);
      }
    });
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
    const a = m.anket;
    let secim = new Set(a.oylar.filter((o) => o.u === ben.id).map((o) => o.i));
    if (a.coklu) { if (secim.has(i)) secim.delete(i); else secim.add(i); } else secim = secim.has(i) ? new Set() : new Set([i]);
    const oylar = a.oylar.filter((o) => o.u !== ben.id).concat([...secim].map((x) => ({ u: ben.id, i: x })));
    await depo.mesajlariYaz([{ ...m, anket: { ...a, oylar } }]);
    await yenidenYukle();
    try {
      await api(`/api/mesajlar/${m.id}/oy`, { method: 'POST', body: { secimler: [...secim] } });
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
  let basmaZaman = null;
  let basmaKonum = null;
  let menuAcildi = 0;
  const mesajBul = (n) => {
    const k = n?.closest('[data-id]')?.dataset.id;
    if (!k) return null;
    return mesajlar.find((m) => String(m.id) === k) || null;
  };

  el.addEventListener('click', async (ev) => {
    const t = ev.target;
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
    const cip = t.closest('[data-cip]');
    if (cip) {
      const k = cip.dataset.cip;
      if (k === 'foto') { const f = await dosyaSec('image/*'); if (f) gorselGonder(f); }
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
    if (t.closest('[data-buyut]')) return buyut(t.closest('[data-buyut]').src);
    const ind = t.closest('[data-indir]');
    if (ind) return dosyaIndir(ind.dataset.indir, ind.dataset.ad);
    if (t.closest('a')) return;
    if (Date.now() - menuAcildi < 800) return; // uzun basmayla zaten açıldı
    if (!dokunmatik && t.closest('.balon2')) mesajMenu(m);
  });

  // Uzun basma (dokunmatik) ve sağ tık
  liste.addEventListener('pointerdown', (ev) => {
    const m = mesajBul(ev.target);
    if (!m || ev.button > 0) return;
    basmaKonum = [ev.clientX, ev.clientY];
    clearTimeout(basmaZaman);
    basmaZaman = setTimeout(() => {
      menuAcildi = Date.now();
      if (navigator.vibrate) navigator.vibrate(15);
      mesajMenu(m);
    }, 480);
  });
  const iptal = () => clearTimeout(basmaZaman);
  liste.addEventListener('pointerup', iptal);
  liste.addEventListener('pointercancel', iptal);
  liste.addEventListener('pointermove', (ev) => {
    if (basmaKonum && Math.hypot(ev.clientX - basmaKonum[0], ev.clientY - basmaKonum[1]) > 10) iptal();
  });
  liste.addEventListener('contextmenu', (ev) => {
    const m = mesajBul(ev.target);
    if (!m) return;
    ev.preventDefault();
    if (Date.now() - menuAcildi < 800) return;
    iptal();
    mesajMenu(m);
  });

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
    document.removeEventListener('visibilitychange', gorunurluk);
    document.body.classList.remove('sohbet-acik');
    modAyarla('diger');
  };
}
