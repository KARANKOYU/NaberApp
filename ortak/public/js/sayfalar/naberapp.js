// NaberApp ana ekranı (WhatsApp düzeni): sohbet listesi; "Yeni sohbet" (arkadaşlar) ve istekler ekranları.
import { api } from '../api.js';
import { durum } from '../durum.js';
import {
  e, ikon, avatar, rozet, toast, kopyala, paylas, kisaZaman, premiumKart, yukleniyorHtml, onay, modal, uzunBas, ustBar,
} from '../ui.js';
import { sb, baslat, dinle, modAyarla, listeYenile } from '../naber/senkron.js';
import { kaliciDepolamaIste } from '../naber/depo.js';
import { kisiAvatar, sohbetAvatar, onizlemeMetni, durumYazisi } from '../naber/gorunum.js';

// yan: bilgisayarda soldaki panel olarak çalışır (sağda sohbet açıkken de kalır)
export default async function (el, { sorgu, yan = false }) {
  const SEKMELER = ['sohbetler', 'arkadaslar', 'istekler'];
  let sekme = SEKMELER.includes(sorgu.get('sekme')) ? sorgu.get('sekme') : 'sohbetler';
  let aktifId = null; // sağda açık olan sohbet (sadece panel modunda)
  let arama = '';
  let arkadasVeri = null;
  let arsivAcik = false;
  let filtre = 'tumu';
  const ben = durum.ben;

  el.innerHTML = `
    <div class="sayfa naber-liste">
      <div data-ust></div>
      <div class="ic"><label class="arama">${ikon('ara', 20)}<input type="search" placeholder="Ara" aria-label="Ara" data-ara></label></div>
      <div class="cipler" role="group" aria-label="Filtre" data-filtreler></div>
      <div data-icerik>${yukleniyorHtml()}</div>
    </div>
    ${durum.ozellikler?.kumru ? `<a class="yuzen-kumru" href="/kumru" data-yuzen aria-label="Kumru v2 AI'a sor" title="Kumru v2 AI">${ikon('kumru', 24)}</a>` : ''}
    <button class="btn yuzen" data-yeni-sohbet data-yuzen aria-label="Yeni sohbet" title="Yeni sohbet">${ikon('yeniSohbet', 24)}</button>`;

  const icerik = el.querySelector('[data-icerik]');
  const ustEl = el.querySelector('[data-ust]');
  const filtreEl = el.querySelector('[data-filtreler]');
  const bekleyenSayi = () => (sb.bekleyen.istek || 0) + (sb.bekleyen.davet || 0);

  // Üst çubuk + filtreler moda göre değişir (data-sekme: testler bu adlarla gezer)
  let cizilenUst = null;
  function sekmeleriCiz() {
    if (cizilenUst !== sekme) {
      cizilenUst = sekme;
      ustEl.innerHTML = sekme === 'sohbetler'
        ? ustBar({ baslik: 'NaberApp', marka: true })
        : ustBar({ baslik: sekme === 'istekler' ? 'İstekler ve davetler' : 'Yeni sohbet', geri: '/naberapp', menu: false });
      // Panel modunda geri, sağdaki sohbeti kapatmadan sadece listeye döner
      if (yan) ustEl.querySelector('a.ust-btn[href="/naberapp"]')?.setAttribute('data-sekme', 'sohbetler');
    }
    if (sekme === 'sohbetler') {
      filtreEl.classList.remove('gizli');
      filtreEl.innerHTML = [['tumu', 'Tümü'], ['okunmamis', 'Okunmamış'], ['gruplar', 'Gruplar']]
        .map(([k, ad]) => `<button class="cip" aria-pressed="${filtre === k}" data-filtre="${k}">${ad}</button>`).join('');
    } else {
      filtreEl.classList.add('gizli');
    }
    el.querySelectorAll('[data-yuzen]').forEach((b) => b.classList.toggle('gizli', sekme !== 'sohbetler'));
    el.querySelector('[data-ara]').closest('.ic').classList.toggle('gizli', sekme === 'istekler');
  }

  function cizSohbetler() {
    const q = arama.toLocaleLowerCase('tr');
    const now = Date.now();
    const sirala = (a, b) => (b.sabit || 0) - (a.sabit || 0)
      || (b.son_mesaj?.olusturma || b.olusturma || 0) - (a.son_mesaj?.olusturma || a.olusturma || 0);
    const gorunenAd = (s) => (s.tip === 'genel' ? 'Genel sohbet' : s.tip === 'kendime' ? `${ben.ad} (Sen)` : s.ad || 'Sohbet');
    const tum = [...sb.sohbetler.values()]
      .filter((s) => s.tip !== 'kendime' || s.son_mesaj)
      .map((s) => ({ ...s, ad: gorunenAd(s) }))
      .filter((s) => !q || s.ad.toLocaleLowerCase('tr').includes(q))
      .filter((s) => filtre !== 'okunmamis' || s.okunmamis)
      .filter((s) => filtre !== 'gruplar' || s.tip === 'grup' || s.tip === 'genel');
    const arsivli = tum.filter((s) => s.arsiv).sort(sirala);
    const liste = (arsivAcik ? arsivli : tum.filter((s) => !s.arsiv)).sort(sirala);
    const satir = (s) => {
      const sessiz = (s.sessiz_bitis || 0) > now;
      const okunmamis = s.okunmamis || 0;
      return `<a class="sohbet-satir ${okunmamis ? 'okunmamis' : ''}" href="/naberapp/s/${encodeURIComponent(s.id)}" data-sohbet="${e(s.id)}" ${s.id === aktifId ? 'aria-current="true"' : ''}>
        ${s.tip === 'kendime' ? kisiAvatar(ben) : sohbetAvatar(s)}
        <span class="metinler">
          <span class="ust"><b class="tasma">${e(s.ad || 'Sohbet')}</b>${s.tip === 'birebir' && s.karsi ? rozet(s.karsi.plan) : ''}
            ${sessiz ? `<span class="soluk" title="Sessizde">${ikon('ses', 14)}</span>` : ''}
            ${s.sabit && !arsivAcik ? '<span class="soluk" title="Sabitlendi" aria-label="Sabitlendi">📌</span>' : ''}
            <span class="zaman">${s.son_mesaj ? kisaZaman(s.son_mesaj.olusturma) : ''}</span></span>
          <span class="alt"><span class="tasma">${e(onizlemeMetni(s, ben))}</span>
            ${s.bahsedildi ? '<span class="bahis-rozet">@</span>' : ''}
            ${okunmamis ? `<span class="okunmamis-rozet ${sessiz ? 'sessiz' : ''}">${okunmamis > 99 ? '99+' : okunmamis}</span>` : ''}</span>
        </span></a>`;
    };
    if (arsivAcik) {
      icerik.innerHTML = `
        <div class="sohbet-listesi">
          <button class="sohbet-satir arsiv-satir" data-arsiv-kapat><span class="arsiv-ikon">${ikon('geri', 22)}</span><b>Arşivlenmiş sohbetler</b></button>
          ${liste.map(satir).join('')}
        </div>
        ${!liste.length ? '<div class="bos-durum kucuk-yazi">Arşivde sohbet yok.</div>' : ''}`;
      return;
    }
    const arsivOkunmamis = arsivli.reduce((n, s) => n + (s.okunmamis ? 1 : 0), 0);
    const bekleyen = bekleyenSayi();
    const bos = filtre === 'okunmamis' ? 'Okunmamış sohbet yok.' : filtre === 'gruplar' ? 'Henüz bir grupta değilsin.'
      : 'Henüz sohbetin yok. Sağ alttaki düğmeye bas, arkadaşını kodla ekle ve yaz.';
    icerik.innerHTML = `
      <div class="sohbet-listesi">
        ${bekleyen && !q ? `<a class="sohbet-satir arsiv-satir" href="/naberapp?sekme=istekler" data-sekme="istekler"><span class="arsiv-ikon">${ikon('kisiEkle', 22)}</span><b class="esnek">Arkadaşlık istekleri ve davetler</b><span class="okunmamis-rozet">${bekleyen}</span></a>` : ''}
        ${arsivli.length ? `<button class="sohbet-satir arsiv-satir" data-arsiv-ac><span class="arsiv-ikon">${ikon('arsiv', 22)}</span><b class="esnek">Arşivlenmiş</b><span class="${arsivOkunmamis ? 'okunmamis-rozet' : 'soluk'}">${arsivOkunmamis || arsivli.length}</span></button>` : ''}
        ${liste.map(satir).join('')}
      </div>
      ${!liste.length ? `<div class="bos-durum kucuk-yazi">${bos}</div>` : ''}`;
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
    const bekleyen = bekleyenSayi();
    const p = durum.limitler || {};
    icerik.innerHTML = `
      <div class="sohbet-listesi">
        <button class="sohbet-satir" data-yeni-grup>
          <span class="liste-ikon">${ikon('grup', 24)}</span>
          <span class="metinler"><span class="ust"><b>Yeni grup</b>${p.grup ? '' : rozet('premium')}</span></span>
        </button>
        <button class="sohbet-satir" data-kendime>
          ${kisiAvatar(ben)}
          <span class="metinler"><span class="ust"><b>${e(ben.ad)} (Sen)</b>${p.kendime ? '' : rozet('premium')}</span>
            <span class="alt"><span class="tasma">Kendine mesaj gönder · Notlarım</span></span></span>
        </button>
        ${bekleyen ? `<a class="sohbet-satir" href="/naberapp?sekme=istekler" data-sekme="istekler">
          <span class="liste-ikon gri">${ikon('kisiEkle', 24)}</span>
          <span class="metinler"><span class="ust"><b>İstekler ve davetler</b></span></span><span class="okunmamis-rozet">${bekleyen}</span>
        </a>` : ''}
      </div>
      <div class="ic yigin" style="padding-top:8px;padding-bottom:8px">
        <div class="kart ince yigin">
          <b>Arkadaş ekle</b>
          <form class="satir" data-kod-ekle style="gap:8px">
            <input class="girdi" name="kod" placeholder="Arkadaşının kodu (ABC-123)" maxlength="7" autocomplete="off" autocapitalize="characters" aria-label="Arkadaş kodu">
            <button class="btn orta-boy" type="submit">Ekle</button>
          </form>
          <div class="satir arali">
            <span class="soluk kucuk-yazi">Senin kodun <b class="kod-buyuk" style="font-size:16px;color:var(--yazi)">${e(arkadasVeri.kod)}</b></span>
            <span class="satir" style="gap:4px">
              <button class="ust-btn" data-kod-kopyala aria-label="Kodu kopyala">${ikon('kopyala', 20)}</button>
              <button class="ust-btn" data-kod-paylas aria-label="Kodu paylaş">${ikon('paylas', 20)}</button>
            </span>
          </div>
        </div>
      </div>
      <h2 class="bolum-ad">Arkadaşların · ${arkadasVeri.arkadaslar.length}</h2>
      <div class="sohbet-listesi">
        ${liste.length ? liste.map((a) => `
          <button class="sohbet-satir" data-arkadas="${e(a.id)}">
            ${kisiAvatar(a, a.durum?.cevrimici)}
            <span class="metinler">
              <span class="ust"><b class="tasma">${e(a.ad)} ${e(a.soyad || '')}</b>${rozet(a.plan)}</span>
              <span class="alt"><span class="tasma">${e(durumYazisi(a.durum) || '@' + a.kullanici_adi)}</span></span>
            </span>
          </button>`).join('') : '<div class="bos-durum kucuk-yazi">Henüz arkadaşın yok. Kodunu paylaş ya da arkadaşının kodunu yaz.</div>'}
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
      <div class="ic yigin buyuk" style="padding-top:8px">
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

  // Yeni sohbet / istekler ekranı: geri tuşu listeye dönsün diye geçmişe eklenir
  function sekmeyeGec(yeni) {
    if (yeni === sekme) return;
    sekme = yeni;
    if (!yan) history.pushState({}, '', sekme === 'sohbetler' ? '/naberapp' : `/naberapp?sekme=${sekme}`);
    el.querySelector('[data-ara]').value = '';
    arama = '';
    if (yan) el.scrollTop = 0;
    else window.scrollTo(0, 0);
    ciz();
  }

  // Panel modunda yönlendirici açık sohbeti ve istenen sekmeyi bildirir
  if (yan) {
    el.yanApi = {
      rota({ sekme: istenen, aktif }) {
        if (aktif !== undefined && aktif !== aktifId) {
          aktifId = aktif;
          if (aktif && sekme !== 'sohbetler') sekmeyeGec('sohbetler'); // sohbet açılınca liste sohbetlere döner
          else if (sekme === 'sohbetler') cizSohbetler();
        }
        if (istenen !== undefined) sekmeyeGec(SEKMELER.includes(istenen) ? istenen : 'sohbetler');
      },
    };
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

  // Sohbete uzun bas / sağ tık: sabitle, arşivle, sessize al, okundu işaretle
  async function sohbetMenu(id) {
    const s = sb.sohbetler.get(id);
    if (!s) return;
    const sessiz = (s.sessiz_bitis || 0) > Date.now();
    const ad = s.tip === 'genel' ? 'Genel sohbet' : s.ad || 'Sohbet';
    const m = modal(`
      <h2 class="tasma">${e(ad)}</h2>
      <div class="menu-liste">
        ${s.arsiv ? '' : `<button class="menu-oge" data-x="sabit"><span class="menu-ikon">📌</span>${s.sabit ? 'Sabitlemeyi kaldır' : 'Başa sabitle'}</button>`}
        <button class="menu-oge" data-x="arsiv"><span class="menu-ikon">${ikon('indir', 18)}</span>${s.arsiv ? 'Arşivden çıkar' : 'Arşivle'}</button>
        <button class="menu-oge" data-x="sessiz"><span class="menu-ikon">${ikon('ses', 18)}</span>${sessiz ? 'Sesi aç' : 'Sessize al'}</button>
        ${s.okunmamis && s.son_mesaj?.id ? `<button class="menu-oge" data-x="okundu"><span class="menu-ikon">${ikon('tik', 18)}</span>Okundu işaretle</button>` : ''}
        <a class="menu-oge" href="/naberapp/s/${encodeURIComponent(id)}/bilgi" data-kapat><span class="menu-ikon">${ikon('kullanici', 18)}</span>Sohbet bilgisi</a>
      </div>`);
    m.el.addEventListener('click', async (ev) => {
      const x = ev.target.closest('[data-x]')?.dataset.x;
      if (!x) return;
      m.kapat();
      const yol = `/api/sohbetler/${encodeURIComponent(id)}`;
      try {
        if (x === 'sabit') await api(`${yol}/kisisel`, { method: 'PUT', body: { sabit: !s.sabit } });
        if (x === 'arsiv') { await api(`${yol}/kisisel`, { method: 'PUT', body: { arsiv: !s.arsiv } }); toast(s.arsiv ? 'Arşivden çıkarıldı' : 'Arşivlendi'); }
        if (x === 'okundu') await api(`${yol}/okundu`, { method: 'POST', body: { id: s.son_mesaj.id } });
        if (x === 'sessiz') {
          let sure = 'kapat';
          if (!sessiz) {
            sure = await new Promise((coz) => {
              const mm = modal(`<h2>Sessize al</h2><div class="menu-liste">
                <button class="menu-oge" data-s="8s">8 saat</button><button class="menu-oge" data-s="1h">1 hafta</button><button class="menu-oge" data-s="hep">Her zaman</button></div>`);
              let v = null;
              mm.el.addEventListener('click', (e2) => { const b = e2.target.closest('[data-s]'); if (b) { v = b.dataset.s; mm.kapat(); } });
              mm.el.addEventListener('close', () => coz(v));
            });
            if (!sure) return;
          }
          await api(`${yol}/sessiz`, { method: 'PUT', body: { sure } });
        }
        await listeYenile().catch(() => {});
        cizSohbetler();
      } catch (err) { toast(err.message); }
    });
  }
  uzunBas(icerik, '[data-sohbet]', (n) => sohbetMenu(n.dataset.sohbet));

  el.addEventListener('click', async (ev) => {
    const t = ev.target.closest('button, a');
    if (!t) return;
    if (t.hasAttribute('data-arsiv-ac') || t.hasAttribute('data-arsiv-kapat')) {
      arsivAcik = t.hasAttribute('data-arsiv-ac');
      cizSohbetler();
      return;
    }
    if (t.dataset.filtre) {
      filtre = t.dataset.filtre;
      sekmeleriCiz();
      cizSohbetler();
    } else if (t.dataset.sekme) {
      ev.preventDefault();
      sekmeyeGec(t.dataset.sekme);
    } else if (t.hasAttribute('data-yeni-sohbet')) {
      sekmeyeGec('arkadaslar');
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
