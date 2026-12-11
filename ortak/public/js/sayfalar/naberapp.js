// NaberApp ana ekranı: Sohbetler / Arkadaşlar / İstekler sekmeleri.
import { api } from '../api.js';
import { durum } from '../durum.js';
import {
  e, ikon, avatar, rozet, toast, kopyala, paylas, kisaZaman, premiumKart, yukleniyorHtml, onay,
} from '../ui.js';
import { sb, baslat, dinle, modAyarla, listeYenile } from '../naber/senkron.js';
import { kaliciDepolamaIste } from '../naber/depo.js';
import { kisiAvatar, sohbetAvatar, onizlemeMetni, durumYazisi } from '../naber/gorunum.js';

export default async function (el, { sorgu }) {
  let sekme = ['sohbetler', 'arkadaslar', 'istekler'].includes(sorgu.get('sekme')) ? sorgu.get('sekme') : 'sohbetler';
  let arama = '';
  let arkadasVeri = null;
  const ben = durum.ben;

  el.innerHTML = `
    <div class="sayfa naber-liste">
      <div class="ic yigin">
        <div class="satir arali">
          <h1 class="naber-baslik">NaberApp</h1>
          <div class="satir" style="gap:8px">
            <button class="ikon-btn" data-kod aria-label="Arkadaş kodum">${ikon('kullanici', 20)}</button>
            <a class="ikon-btn" href="/ayarlar#gizlilik" aria-label="Gizlilik ayarları">${ikon('ayarlar', 20)}</a>
          </div>
        </div>
        <label class="arama">${ikon('ara', 20)}<input type="search" placeholder="Sohbet veya kişi ara" aria-label="Ara" data-ara></label>
      </div>
      <div class="sekmeler" role="tablist" data-sekmeler></div>
      <div class="ic" data-icerik>${yukleniyorHtml()}</div>
    </div>
    <button class="btn yuzen" data-yeni-grup>${ikon('grup', 22)} Yeni grup${durum.limitler?.grup ? '' : ' <span class="rozet premium">PREMIUM</span>'}</button>`;

  const icerik = el.querySelector('[data-icerik]');
  const sekmelerEl = el.querySelector('[data-sekmeler]');

  function sekmeleriCiz() {
    const n = (sb.bekleyen.istek || 0) + (sb.bekleyen.davet || 0);
    const s = [['sohbetler', 'Sohbetler'], ['arkadaslar', 'Arkadaşlar'], ['istekler', 'İstekler']];
    sekmelerEl.innerHTML = s.map(([k, ad]) => `<button class="sekme" role="tab" aria-selected="${sekme === k}" data-sekme="${k}">${ad}${
      k === 'istekler' && n ? ` <span class="sayac-rozet">${n}</span>` : ''}</button>`).join('');
  }

  function cizSohbetler() {
    const q = arama.toLocaleLowerCase('tr');
    const now = Date.now();
    const liste = [...sb.sohbetler.values()]
      .filter((s) => s.tip !== 'kendime' && s.tip !== 'genel')
      .filter((s) => !q || (s.ad || '').toLocaleLowerCase('tr').includes(q))
      .sort((a, b) => (b.son_mesaj?.olusturma || b.olusturma || 0) - (a.son_mesaj?.olusturma || a.olusturma || 0));
    const genel = sb.sohbetler.get('genel');
    const kendime = [...sb.sohbetler.values()].find((s) => s.tip === 'kendime');
    const satir = (s) => {
      const sessiz = (s.sessiz_bitis || 0) > now;
      const okunmamis = s.okunmamis || 0;
      return `<a class="sohbet-satir ${okunmamis ? 'okunmamis' : ''}" href="/naberapp/s/${encodeURIComponent(s.id)}">
        ${sohbetAvatar(s)}
        <span class="metinler">
          <span class="ust"><b class="tasma">${e(s.ad || 'Sohbet')}</b>${s.tip === 'birebir' && s.karsi ? rozet(s.karsi.plan) : ''}
            ${sessiz ? `<span class="soluk" title="Sessizde">${ikon('ses', 14)}</span>` : ''}
            <span class="zaman">${s.son_mesaj ? kisaZaman(s.son_mesaj.olusturma) : ''}</span></span>
          <span class="alt"><span class="tasma">${e(onizlemeMetni(s, ben))}</span>
            ${s.bahsedildi ? '<span class="bahis-rozet">@</span>' : ''}
            ${okunmamis ? `<span class="okunmamis-rozet ${sessiz ? 'sessiz' : ''}">${okunmamis > 99 ? '99+' : okunmamis}</span>` : ''}</span>
        </span></a>`;
    };
    const kendimeSatir = !q || 'ben kendime notlarım'.includes(q) ? `
      <button class="sohbet-satir" data-kendime>
        ${kisiAvatar(ben)}
        <span class="metinler">
          <span class="ust"><b>Ben</b>${durum.limitler?.kendime ? '' : '<span class="rozet premium">PREMIUM</span>'}
            <span class="zaman">${kendime?.son_mesaj ? kisaZaman(kendime.son_mesaj.olusturma) : ''}</span></span>
          <span class="alt"><span class="tasma">Kendime mesajlar · Notlarım</span></span>
        </span></button>` : '';
    icerik.innerHTML = `
      <div class="sohbet-listesi">
        ${kendimeSatir}
        ${genel && (!q || 'genel sohbet'.includes(q)) ? satir({ ...genel, ad: 'Genel sohbet' }) : ''}
        ${liste.map(satir).join('')}
      </div>
      ${!liste.length ? `<div class="bos-durum kucuk-yazi">Henüz özel sohbetin yok. Arkadaşlar sekmesinden kodla arkadaş ekle, sonra ona yaz.</div>` : ''}`;
  }

  async function cizArkadaslar(tazele = false) {
    if (!arkadasVeri || tazele) {
      if (!arkadasVeri) icerik.innerHTML = yukleniyorHtml();
      arkadasVeri = await api('/api/arkadaslar');
    }
    if (sekme !== 'arkadaslar' && sekme !== 'istekler') return;
    if (sekme === 'istekler') return cizIstekler();
    const q = arama.toLocaleLowerCase('tr');
    const liste = arkadasVeri.arkadaslar.filter((a) => !q || `${a.ad} ${a.soyad} ${a.kullanici_adi}`.toLocaleLowerCase('tr').includes(q));
    icerik.innerHTML = `
      <div class="yigin buyuk">
        <div class="kart ince yigin">
          <div class="satir arali">
            <div><div class="soluk kucuk-yazi">Arkadaş kodun</div><div class="kod-buyuk">${e(arkadasVeri.kod)}</div></div>
            <div class="satir" style="gap:8px">
              <button class="ikon-btn" data-kod-kopyala aria-label="Kodu kopyala">${ikon('kopyala', 20)}</button>
              <button class="ikon-btn" data-kod-paylas aria-label="Kodu paylaş">${ikon('paylas', 20)}</button>
            </div>
          </div>
          <form class="satir" data-kod-ekle style="gap:8px">
            <input class="girdi" name="kod" placeholder="Arkadaşının kodu (ABC-123)" maxlength="7" autocomplete="off" autocapitalize="characters" aria-label="Arkadaş kodu">
            <button class="btn orta-boy" type="submit">Ekle</button>
          </form>
        </div>
        <div class="yigin kucuk">
          <h2 class="alt-baslik">Arkadaşlar <span class="soluk">${arkadasVeri.arkadaslar.length}</span></h2>
          ${liste.length ? liste.map((a) => `
            <button class="sohbet-satir" data-arkadas="${e(a.id)}">
              ${kisiAvatar(a, a.durum?.cevrimici)}
              <span class="metinler">
                <span class="ust"><b class="tasma">${e(a.ad)} ${e(a.soyad || '')}</b>${rozet(a.plan)}</span>
                <span class="alt"><span class="tasma">${e(durumYazisi(a.durum) || '@' + a.kullanici_adi)}</span></span>
              </span>
              <span class="ok">${ikon('sohbet', 20)}</span>
            </button>`).join('') : '<div class="bos-durum kucuk-yazi">Henüz arkadaşın yok. Kodunu paylaş ya da arkadaşının kodunu yaz.</div>'}
        </div>
      </div>`;
  }

  function cizIstekler() {
    const v = arkadasVeri;
    const kisiSatir = (k, sag) => `
      <div class="sohbet-satir">
        ${kisiAvatar(k)}
        <span class="metinler"><span class="ust"><b class="tasma">${e(k.ad)} ${e(k.soyad || '')}</b>${rozet(k.plan)}</span>
          <span class="alt"><span class="tasma">@${e(k.kullanici_adi)}</span></span></span>
        <span class="satir" style="gap:6px">${sag}</span>
      </div>`;
    icerik.innerHTML = `
      <div class="yigin buyuk">
        <div class="yigin kucuk">
          <h2 class="alt-baslik">Gelen istekler</h2>
          ${v.gelen.length ? v.gelen.map((r) => kisiSatir(r.kisi, `
            <button class="btn kucuk" data-istek="${r.id}" data-islem="kabul">Kabul</button>
            <button class="btn kucuk ikincil" data-istek="${r.id}" data-islem="red">Reddet</button>`)).join('') : '<p class="soluk kucuk-yazi">Bekleyen istek yok.</p>'}
        </div>
        <div class="yigin kucuk">
          <h2 class="alt-baslik">Grup davetleri</h2>
          ${v.davetler.length ? v.davetler.map((d) => `
            <div class="sohbet-satir">
              ${sohbetAvatar({ tip: 'grup', ad: d.sohbet.ad, foto_id: d.sohbet.foto_id })}
              <span class="metinler"><span class="ust"><b class="tasma">${e(d.sohbet.ad)}</b></span>
                <span class="alt"><span class="tasma">${e(d.davet_eden.ad)} seni davet etti</span></span></span>
              <span class="satir" style="gap:6px">
                <button class="btn kucuk" data-davet="${d.id}" data-islem="kabul">Katıl</button>
                <button class="btn kucuk ikincil" data-davet="${d.id}" data-islem="red">Reddet</button>
              </span>
            </div>`).join('') : '<p class="soluk kucuk-yazi">Bekleyen davet yok.</p>'}
        </div>
        <div class="yigin kucuk">
          <h2 class="alt-baslik">Gönderdiğin istekler</h2>
          ${v.giden.length ? v.giden.map((r) => kisiSatir(r.kisi, `<button class="btn kucuk ikincil" data-istek="${r.id}" data-islem="iptal">Geri al</button>`)).join('') : '<p class="soluk kucuk-yazi">Bekleyen yok.</p>'}
        </div>
      </div>`;
  }

  async function ciz() {
    sekmeleriCiz();
    if (sekme === 'sohbetler') cizSohbetler();
    else await cizArkadaslar();
  }

  function kodGoster() {
    const kod = ben.arkadas_kodu;
    paylasKod(kod);
  }
  function paylasKod(kod) {
    paylas({ baslik: 'NaberApp', metin: `NaberApp'te beni ekle! Arkadaş kodum: ${kod}`, url: location.origin });
  }

  el.addEventListener('click', async (ev) => {
    const t = ev.target.closest('button, a');
    if (!t) return;
    if (t.dataset.sekme) {
      sekme = t.dataset.sekme;
      history.replaceState({}, '', sekme === 'sohbetler' ? '/naberapp' : `/naberapp?sekme=${sekme}`);
      ciz();
    } else if (t.hasAttribute('data-kod')) {
      kodGoster();
    } else if (t.hasAttribute('data-kod-kopyala')) {
      kopyala(arkadasVeri.kod, 'Kod kopyalandı');
    } else if (t.hasAttribute('data-kod-paylas')) {
      paylasKod(arkadasVeri.kod);
    } else if (t.hasAttribute('data-kendime')) {
      if (!durum.limitler?.kendime) return premiumKart('Kendine mesaj ve Notlarım');
      try {
        const r = await api('/api/sohbetler/kendime', { method: 'POST' });
        window.git(`/naberapp/s/${r.id}`);
      } catch (err) { toast(err.message); }
    } else if (t.dataset.arkadas) {
      t.disabled = true;
      try {
        const r = await api('/api/sohbetler/birebir', { method: 'POST', body: { user_id: t.dataset.arkadas } });
        window.git(`/naberapp/s/${r.id}`);
      } catch (err) { toast(err.message); t.disabled = false; }
    } else if (t.dataset.istek) {
      t.disabled = true;
      try {
        await api(`/api/arkadaslar/istek/${t.dataset.istek}`, { method: 'POST', body: { islem: t.dataset.islem } });
        toast(t.dataset.islem === 'kabul' ? 'Artık arkadaşsınız' : 'Tamam');
        await listeYenile().catch(() => {});
        await cizArkadaslar(true);
        sekmeleriCiz();
      } catch (err) { toast(err.message); t.disabled = false; }
    } else if (t.dataset.davet) {
      t.disabled = true;
      try {
        const r = await api(`/api/davetler/${t.dataset.davet}`, { method: 'POST', body: { islem: t.dataset.islem } });
        await listeYenile().catch(() => {});
        if (r.id) return window.git(`/naberapp/s/${r.id}`);
        await cizArkadaslar(true);
        sekmeleriCiz();
      } catch (err) { toast(err.message); t.disabled = false; }
    } else if (t.hasAttribute('data-yeni-grup')) {
      if (!durum.limitler?.grup) return premiumKart('Grup kurmak');
      window.git('/naberapp/yeni-grup');
    }
  });

  el.addEventListener('submit', async (ev) => {
    if (!ev.target.matches('[data-kod-ekle]')) return;
    ev.preventDefault();
    const f = ev.target;
    const kod = f.kod.value.trim();
    if (!kod) return;
    const b = f.querySelector('button');
    b.disabled = true;
    try {
      const r = await api('/api/arkadaslar/istek', { method: 'POST', body: { kod } });
      toast(r.arkadas ? `${r.ad} ile artık arkadaşsınız` : `${r.ad} kişisine istek gönderildi`);
      f.reset();
      await cizArkadaslar(true);
    } catch (err) {
      toast(err.message);
    } finally {
      b.disabled = false;
    }
  });

  el.querySelector('[data-ara]').addEventListener('input', (ev) => {
    arama = ev.target.value.trim();
    if (sekme === 'sohbetler') cizSohbetler();
    else if (sekme === 'arkadaslar') cizArkadaslar();
  });

  const kapat = [
    dinle('liste', () => { sekmeleriCiz(); if (sekme === 'sohbetler') cizSohbetler(); }),
    dinle('hesap', () => { if (sekme !== 'sohbetler') cizArkadaslar(true).then(sekmeleriCiz); else sekmeleriCiz(); }),
  ];

  modAyarla('liste');
  await baslat();
  kaliciDepolamaIste();
  await ciz();
  if (sekme === 'sohbetler' && !sb.sohbetler.size) await listeYenile().then(ciz).catch(() => {});

  return () => {
    kapat.forEach((f) => f());
    modAyarla('diger');
  };
}

export async function arkadasCikar(k) {
  if (!(await onay(`${k.ad} arkadaşlıktan çıkarılsın mı?`, { evet: 'Çıkar', tehlike: true }))) return false;
  await api(`/api/arkadaslar/${encodeURIComponent(k.id)}`, { method: 'DELETE' });
  return true;
}
