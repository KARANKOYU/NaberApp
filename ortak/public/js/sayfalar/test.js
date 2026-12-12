import { api } from '../api.js';
import {
  e, ikon, toast, modal, onay, kapakHtml, kalanGun, iyelik, belirtme, paylas, kopyala, yukleniyorHtml, uzunBas, ustBar,
} from '../ui.js';
import { durum } from '../durum.js';
import { git } from '../app.js';
import { SINIRLAR, TEPKILER } from '../planlar.js';
import { kumruBaslik, KUMRU_UYARI } from './kumru.js';
import { konus, sustur, konusuyorMu, konusmaVar } from '../konusma.js';

const HARF = 'ABCD';
// Sadece resimli şıkların yazısı boş olabilir
const sikAd = (q, j) => (q.siklar[j] ? q.siklar[j] : `${HARF[j]} şıkkı (resim)`);
const COZULENLER = 'cozulenler';

function cozulenler() {
  try { return JSON.parse(localStorage.getItem(COZULENLER)) || {}; } catch { return {}; }
}
function cozulenKaydet(id, kayit) {
  const c = cozulenler();
  c[id] = kayit;
  localStorage.setItem(COZULENLER, JSON.stringify(c));
}

const ustCubuk = (baslik, sag = '') => ustBar({ baslik, geri: durum.ben ? '/testler' : null, menu: false, sag });

export default async function testSayfasi(el, { param, sorgu }) {
  const id = param[0];
  el.innerHTML = `<div class="sayfa dar">${yukleniyorHtml()}</div>`;
  let veri;
  try {
    veri = await api(`/api/testler/${id}`);
  } catch (err) {
    el.innerHTML = `
      <div class="sayfa dar">
        <div class="bos-durum"><div class="ikon-buyuk">${ikon('testler', 36)}</div>
          <b style="color:var(--yazi);font-size:18px">${e(err.message)}</b>
          ${durum.ben ? '<a class="btn" href="/testler">Testlere dön</a>' : '<a class="btn" href="/giris">Giriş yap</a>'}
        </div>
      </div>`;
    return;
  }
  const t = veri.test;
  const testAdi = `${iyelik(t.sahip.ad)} testi`;

  if (veri.suresi_doldu) {
    el.innerHTML = `
      <div class="sayfa dar">${ustCubuk(testAdi)}
        <div class="bos-durum"><div class="ikon-buyuk">${ikon('saat', 36)}</div>
          <b style="color:var(--yazi);font-size:18px">Bu testin süresi doldu</b>
          <p style="margin:0">${e(t.sahip.ad)} yeni bir test yaparsa onu çözebilirsin.</p>
        </div>
      </div>`;
    return;
  }

  if (veri.ben_sahip) return sahipGorunumu(el, veri, sorgu.get('yeni') === '1');

  const kayit = cozulenler()[id];
  if (kayit) return sonucGoster(el, veri, kayit.deneme_id, kayit.anahtar, true);
  if (veri.onceki_deneme) return sonucGoster(el, veri, veri.onceki_deneme, null, true);
  return cozmeGiris(el, veri, testAdi);
}

// ---------------- Çözme ----------------
function cozmeGiris(el, veri, testAdi) {
  const t = veri.test;
  const u = durum.ben;
  const secenekler = u ? [
    ['adsoyad', `${u.ad}${u.soyad ? ' ' + u.soyad : ''}`],
    ['kadi', u.kullanici_adi],
    ['ozel', 'Başka bir isim'],
  ] : [];
  el.innerHTML = `
  <div class="sayfa dar">
    ${ustCubuk(testAdi)}
    ${kapakHtml(t, { sinif: 'buyuk' })}
    <div class="yigin kucuk">
      <h2 class="soru-metni" style="margin:0">${e(t.baslik)}</h2>
      <p class="soluk" style="margin:0">${veri.sorular.length} soru. ${e(t.sahip.ad)} hakkında ne kadar bilgilisin? Her soruda bir şık seç; son soruda sonucunu görürsün.</p>
    </div>
    <form class="yigin" id="form">
      ${u ? `
        <span class="soluk kalin kucuk-yazi">Skor tablosunda görünecek ismin</span>
        <div class="yigin kucuk" role="radiogroup">
          ${secenekler.map(([k, ad], i) => `
            <label class="secenek ${i === 0 ? 'secili' : ''}" style="cursor:pointer">
              <input type="radio" name="isim_tipi" value="${k}" ${i === 0 ? 'checked' : ''} class="ekran-okuyucu">
              <span class="harf">${ikon(k === 'ozel' ? 'kalem' : 'kullanici', 16)}</span>${e(ad)}
            </label>`).join('')}
        </div>
        <input class="girdi gizli" id="ozel-isim" maxlength="${SINIRLAR.isim}" placeholder="İstediğin ismi yaz">`
    : `
        <label class="alan"><span>İsmin</span>
          <input class="girdi" id="isim" maxlength="${SINIRLAR.isim}" placeholder="Skor tablosunda görünecek isim" required autocomplete="nickname">
        </label>`}
      <div id="hata" class="hata-kutu gizli" role="alert"></div>
      <button class="btn tam buyuk">Başla ${ikon('ok', 20)}</button>
    </form>
    ${!u ? '<p class="soluk kucuk-yazi orta" style="margin:0">Hesap gerekmez. Bu cihazdan testi bir kez çözebilirsin.</p>' : ''}
  </div>`;
  const form = el.querySelector('#form');
  form.addEventListener('change', (ev) => {
    if (ev.target.name !== 'isim_tipi') return;
    form.querySelectorAll('label.secenek').forEach((l) => l.classList.toggle('secili', l.querySelector('input').checked));
    const ozel = el.querySelector('#ozel-isim');
    ozel.classList.toggle('gizli', ev.target.value !== 'ozel');
    if (ev.target.value === 'ozel') ozel.focus();
  });
  form.onsubmit = (ev) => {
    ev.preventDefault();
    let isim;
    if (u) {
      const tip = form.querySelector('input[name=isim_tipi]:checked').value;
      isim = tip === 'ozel' ? el.querySelector('#ozel-isim').value : secenekler.find((s) => s[0] === tip)[1];
    } else {
      isim = el.querySelector('#isim').value;
    }
    isim = isim.trim();
    if (!isim) {
      const h = el.querySelector('#hata');
      h.textContent = 'İsim yaz';
      h.classList.remove('gizli');
      return;
    }
    sorular(el, veri, isim.slice(0, SINIRLAR.isim));
  };
}

function sorular(el, veri, isim) {
  const t = veri.test;
  const cevaplar = {};
  let i = 0;
  const n = veri.sorular.length;

  function ciz() {
    const s = veri.sorular[i];
    const secili = cevaplar[s.id];
    const resimli = s.sik_gorseller?.some(Boolean);
    el.innerHTML = `
    <div class="sayfa dar">
      <div class="ust-cubuk">
        <button class="geri" id="geri" aria-label="Önceki soru" ${i === 0 ? 'style="visibility:hidden"' : ''}>${ikon('geri', 24)}</button>
        <div class="esnek yigin kucuk" style="padding-right:12px">
          <span class="kucuk-yazi"><b>Soru ${i + 1}</b><span class="soluk"> / ${n}</span>${s.tip === 'anket' ? ' · <span class="etiket-mor">Anket, puanlanmaz</span>' : ''}</span>
          <div class="ilerleme" role="progressbar" aria-valuenow="${i + 1}" aria-valuemax="${n}"><div style="width:${((i + 1) / n) * 100}%"></div></div>
        </div>
      </div>
      <h2 class="soru-metni">${e(s.soru)}</h2>
      ${s.gorsel_id ? `<img class="soru-gorsel" src="/api/dosya/${e(s.gorsel_id)}" alt="">` : ''}
      <div class="${resimli ? 'secenek-izgara' : 'yigin'}" role="radiogroup" aria-label="Şıklar">
        ${s.siklar.map((sik, j) => (resimli ? `
          <button class="secenek resimli ${secili === j ? 'secili' : ''}" data-j="${j}" role="radio" aria-checked="${secili === j}">
            ${s.sik_gorseller?.[j] ? `<img src="/api/dosya/${e(s.sik_gorseller[j])}" alt="${e(sik || `${HARF[j]} şıkkı`)}">` : ''}
            <span class="satir"><span class="harf">${HARF[j]}</span><span class="esnek">${e(sik)}</span></span>
          </button>` : `
          <button class="secenek ${secili === j ? 'secili' : ''}" data-j="${j}" role="radio" aria-checked="${secili === j}">
            <span class="harf">${HARF[j]}</span>
            <span class="esnek">${e(sik)}</span>
          </button>`)).join('')}
      </div>
      ${i < n - 1 && secili !== undefined ? `<button class="btn tam ikincil" id="ileri">Sonraki soru ${ikon('ok', 18)}</button>` : ''}
      ${i === n - 1 ? `<button class="btn tam buyuk" id="bitir" ${secili === undefined ? 'disabled' : ''}>Bitir ve sonucu gör</button>` : ''}
      <div id="hata" class="hata-kutu gizli" role="alert"></div>
    </div>`;
    el.querySelector('#geri').onclick = () => { if (i > 0) { i--; ciz(); } };
    el.querySelectorAll('.secenek').forEach((b) => {
      b.onclick = () => {
        cevaplar[s.id] = Number(b.dataset.j);
        if (i < n - 1) {
          el.querySelectorAll('.secenek').forEach((x) => x.classList.toggle('secili', x === b));
          setTimeout(() => { i++; ciz(); }, 220);
        } else {
          ciz();
        }
      };
    });
    el.querySelector('#bitir')?.addEventListener('click', bitir);
    el.querySelector('#ileri')?.addEventListener('click', () => { i++; ciz(); });
  }

  async function bitir() {
    const btn = el.querySelector('#bitir');
    btn.disabled = true;
    try {
      const r = await api(`/api/testler/${t.id}/coz`, { method: 'POST', body: { isim, cevaplar } });
      cozulenKaydet(t.id, { deneme_id: r.deneme_id, anahtar: r.anahtar });
      await sonucGoster(el, veri, r.deneme_id, r.anahtar, !!r.zaten);
    } catch (err) {
      const h = el.querySelector('#hata');
      h.textContent = err.message;
      h.classList.remove('gizli');
      btn.disabled = false;
    }
  }
  ciz();
}

// ---------------- Sonuç ----------------
async function sonucGoster(el, veri, denemeId, anahtar, tekrar) {
  const t = veri.test;
  el.innerHTML = `<div class="sayfa dar">${yukleniyorHtml()}</div>`;
  let s;
  try {
    s = await api(`/api/testler/${t.id}/sonuc/${denemeId}${anahtar ? `?anahtar=${encodeURIComponent(anahtar)}` : ''}`);
  } catch (err) {
    // Kayıt bozuksa (ör. admin sildi) yeniden çözmeye izin verme; sadece bilgi ver
    el.innerHTML = `<div class="sayfa dar">${ustCubuk(`${iyelik(t.sahip.ad)} testi`)}<div class="hata-kutu">${e(err.message)}</div></div>`;
    return;
  }
  const d = s.deneme;
  const yuzde = d.toplam ? Math.round((d.puan / d.toplam) * 100) : null;
  const link = `${location.origin}/test/${t.id}`;
  const oz = durum.ozellikler || {};

  el.innerHTML = `
  <div class="sayfa dar">
    ${ustCubuk(`${iyelik(t.sahip.ad)} testi`)}
    <section class="kart yigin" style="align-items:center;gap:12px;padding:24px 20px">
      <div class="puan-halka" style="--yuzde:${yuzde ?? 100}"><span>${d.toplam ? `${d.puan}/${d.toplam}` : ikon('tik', 48, 3)}</span></div>
      <p style="margin:0;font-size:17px;font-weight:600;text-align:center">${yuzde !== null ? `${e(belirtme(t.sahip.ad))} %${yuzde} tanıyorsun` : 'Anketi doldurdun, teşekkürler!'}</p>
      <p class="soluk kucuk-yazi orta" style="margin:0">${tekrar ? 'Bu testi bu cihazdan zaten çözdün, sonucun burada.' : `${s.katilimci} kişi arasında ${s.sira}. sıradasın.`}</p>
      <button class="btn tam" id="paylas">${ikon('paylas', 20, 2.2)} Sonucu paylaş</button>
    </section>

    ${oz.kumru ? `
    <section class="kumru-kart" id="kumru">
      ${kumruBaslik('Sonucunu yorumluyor')}
      <p id="yorum" style="margin:0;font-size:15px">${d.ai_yorum ? e(d.ai_yorum) : '<span class="satir soluk"><span class="donen kucuk"></span> Kumru düşünüyor…</span>'}</p>
      ${konusmaVar() ? `<button class="btn orta-boy ikincil" id="dinle" ${d.ai_yorum ? '' : 'disabled'}>${ikon('ses', 20)} Dinle</button>` : ''}
      <p class="kumru-uyari">${KUMRU_UYARI}</p>
    </section>` : ''}

    <section class="kart yigin kucuk">
      <h2 class="alt-baslik">Skor tablosu</h2>
      <div id="skorlar">${yukleniyorHtml()}</div>
      <p class="soluk kucuk-yazi" style="margin:0">Cevapları tek tek sadece testi oluşturan görebilir.</p>
    </section>

    ${anketlerHtml(s.sorular)}

    <details class="kart ince">
      <summary class="kalin" style="cursor:pointer">Cevapların</summary>
      <div class="yigin" style="margin-top:12px">${cevaplarHtml(s.sorular)}</div>
    </details>

    ${!durum.ben ? `
    <div class="kart yigin" style="text-align:center">
      <b>Sen de kendi testini yap</b>
      <p class="soluk" style="margin:0">Hesabını yöneticiden al, giriş yap ve arkadaşlarını test et.</p>
      <a class="btn tam" href="/giris">Giriş yap</a>
    </div>` : `
    <button class="btn kucuk hayalet" id="sikayet" style="align-self:center">${ikon('bayrak', 16)} Testi şikayet et</button>`}
  </div>`;

  el.querySelector('#paylas').onclick = () => paylas({
    baslik: `${iyelik(t.sahip.ad)} testi`,
    metin: d.toplam ? `${belirtme(t.sahip.ad)} ${d.puan}/${d.toplam} tanıyorum, sen kaç yaparsın?` : `${iyelik(t.sahip.ad)} testini çözdüm, sen de çöz!`,
    url: link,
  });
  el.querySelector('#sikayet')?.addEventListener('click', () => sikayetModal('test', t.id));

  skorTablosu(el.querySelector('#skorlar'), t.id, { benimDeneme: d.id, sahip: false });

  if (oz.kumru) kumruYorum(el, t, d, anahtar);
}

async function kumruYorum(el, t, d, anahtar) {
  const yorumEl = el.querySelector('#yorum');
  const dinle = el.querySelector('#dinle');
  if (!d.ai_yorum) {
    try {
      const r = await api('/api/ai/yorum', { method: 'POST', body: { test_id: t.id, deneme_id: d.id, anahtar } });
      d.ai_yorum = r.yorum;
      yorumEl.textContent = r.yorum;
      if (dinle) dinle.disabled = false;
    } catch (err) {
      yorumEl.innerHTML = `<span class="soluk">${e(err.message)}</span>`;
      return;
    }
  }
  if (!dinle) return;
  // Telefonun kendi sesiyle okur (sunucuya istek yok)
  const dugme = (calisiyor) => { dinle.innerHTML = calisiyor ? `${ikon('durdur', 20)} Durdur` : `${ikon('ses', 20)} Dinle`; };
  dinle.onclick = () => {
    if (konusuyorMu()) { sustur(); dugme(false); return; }
    dugme(true);
    konus(d.ai_yorum, { bitince: () => dugme(false) });
  };
}

function anketlerHtml(sorular, dagilimHaritasi) {
  const anketler = sorular.filter((q) => q.tip === 'anket');
  if (!anketler.length) return '';
  return anketler.map((q) => {
    const dg = dagilimHaritasi ? dagilimHaritasi[q.id] || {} : q.dagilim || {};
    const toplam = Object.values(dg).reduce((a, b) => a + b, 0) || 1;
    return `
    <section class="kart ince yigin" style="gap:10px">
      <span class="etiket-mor">ANKET</span>
      <h2 style="margin:0;font-size:15px;font-weight:600">${e(q.soru)}</h2>
      ${q.siklar.map((sik, j) => {
    const n = dg[j] || 0;
    return `<div class="yigin" style="gap:4px">
          <div class="satir arali kucuk-yazi"><span>${e(sik || sikAd(q, j))}${q.secilen === j ? ' <b>(sen)</b>' : ''}</span><span>${n} kişi</span></div>
          <div class="cubuk"><div style="width:${Math.round((n / toplam) * 100)}%"></div></div>
        </div>`;
  }).join('')}
    </section>`;
  }).join('');
}

export function cevaplarHtml(sorular) {
  return sorular.filter((q) => q.tip !== 'anket').map((q, i) => {
    const dogru = q.secilen === q.dogru_index;
    return `
    <div class="cevap-satir">
      <span class="isaret ${dogru ? 'dogru-isaret' : 'yanlis-isaret'}">${dogru ? '✓' : '✗'}</span>
      <div class="yigin" style="gap:2px">
        <b>${i + 1}. ${e(q.soru)}</b>
        <span class="soluk">Cevap: ${q.secilen === null ? '—' : e(sikAd(q, q.secilen))}${dogru ? '' : ` · Doğrusu: <b style="color:var(--vurgu-metin)">${e(sikAd(q, q.dogru_index))}</b>`}</span>
      </div>
    </div>`;
  }).join('') || '<p class="soluk" style="margin:0">Bu testte puanlanan soru yok.</p>';
}

// ---------------- Skor tablosu ----------------
async function skorTablosu(kutu, testId, { benimDeneme, sahip }) {
  let r;
  try {
    r = await api(`/api/testler/${testId}/skorlar`);
    const oz = document.getElementById('cozen-sayi');
    if (oz && sahip) oz.textContent = r.skorlar.length;
  } catch (err) {
    kutu.innerHTML = `<div class="hata-kutu">${e(err.message)}</div>`;
    return;
  }
  if (!r.skorlar.length) {
    kutu.innerHTML = '<p class="soluk" style="margin:0">Henüz kimse çözmedi. Yukarıdaki "Paylaş" ile linki arkadaşlarına gönder.</p>';
    return;
  }
  const yetkili = r.yetkili;
  kutu.innerHTML = `<div class="tablo">${r.skorlar.map((s) => {
    const ben = s.ben || s.id === benimDeneme;
    const tepki = Object.entries(s.tepkiler).map(([em, n]) => `<span class="tepki-cip">${em}${n > 1 ? ` ${n}` : ''}</span>`).join('');
    return `
    <div class="tablo-satir ${ben ? 'ben' : ''}" data-id="${s.id}">
      <span class="no ${s.sira <= 3 ? 'ilk' : ''}">${s.sira}</span>
      ${yetkili
    ? `<button class="esnek tasma" data-cevap="${s.id}" style="background:none;border:0;text-align:left;padding:8px 0;font-weight:600">${e(s.isim)}${ben ? ' (sen)' : ''} <span class="ok">›</span></button>`
    : `<span class="esnek tasma">${e(s.isim)}${ben ? ' (sen)' : ''}</span>`}
      <span class="tepkiler">${tepki}</span>
      <b>${s.toplam ? `${s.puan}/${s.toplam}` : '—'}</b>
      ${durum.ben ? `<button class="ikon-btn kucuk" data-tepki="${s.id}" aria-label="Tepki ver" style="${s.benim_tepkim ? 'background:var(--vurgu-zemin)' : ''}">${s.benim_tepkim || ikon('gulen', 18)}</button>` : ''}
    </div>`;
  }).join('')}</div>`;

  function tepkiModal(did) {
    const mevcut = r.skorlar.find((x) => x.id === did)?.benim_tepkim;
    const m = modal(`
      <h2>Tepki ver</h2>
      <div class="tepki-sec">${TEPKILER.map((em) => `<button class="${mevcut === em ? 'secili' : ''}" data-em="${em}" aria-label="${em}">${em}</button>`).join('')}</div>
      ${mevcut ? '<button class="btn tam ikincil" data-em="">Tepkiyi kaldır</button>' : ''}`);
    m.el.addEventListener('click', async (e2) => {
      const b = e2.target.closest('[data-em]');
      if (!b) return;
      m.kapat();
      try {
        await api(`/api/testler/${testId}/tepki`, { method: 'POST', body: { deneme_id: did, emoji: b.dataset.em || null } });
        skorTablosu(kutu, testId, { benimDeneme, sahip });
      } catch (err) { toast(err.message); }
    });
  }

  // Satıra uzun bas / sağ tık: o satırın menüsü
  function satirMenu(did) {
    const sk = r.skorlar.find((x) => x.id === did);
    if (!sk) return;
    const m = modal(`
      <h2>${e(sk.isim)} · ${sk.toplam ? `${sk.puan}/${sk.toplam}` : 'Anket'}</h2>
      <div class="menu-liste">
        ${durum.ben ? `<button class="menu-oge" data-x="tepki"><span class="menu-ikon">${ikon('gulen', 18)}</span>Tepki ver</button>` : ''}
        ${yetkili ? `<button class="menu-oge" data-x="cevap"><span class="menu-ikon">${ikon('liste', 18)}</span>Cevapları gör</button>` : ''}
        <button class="menu-oge" data-x="kopyala"><span class="menu-ikon">${ikon('kopyala', 18)}</span>Kopyala</button>
      </div>`);
    m.el.addEventListener('click', (e2) => {
      const x = e2.target.closest('[data-x]')?.dataset.x;
      if (!x) return;
      m.kapat();
      if (x === 'tepki') tepkiModal(did);
      if (x === 'cevap') cevapModal(testId, did);
      if (x === 'kopyala') kopyala(`${sk.sira}. ${sk.isim}: ${sk.toplam ? `${sk.puan}/${sk.toplam}` : 'anket'}`);
    });
  }
  kutu._satirMenu = satirMenu;
  if (!kutu._uzun) {
    kutu._uzun = true;
    uzunBas(kutu, '.tablo-satir', (satir) => kutu._satirMenu?.(Number(satir.dataset.id)));
  }

  kutu.onclick = async (ev) => {
    const c = ev.target.closest('[data-cevap]');
    if (c) return cevapModal(testId, Number(c.dataset.cevap));
    const tp = ev.target.closest('[data-tepki]');
    if (tp) tepkiModal(Number(tp.dataset.tepki));
  };
}

async function cevapModal(testId, denemeId) {
  const m = modal(`<div id="cm">${yukleniyorHtml()}</div>`);
  try {
    const s = await api(`/api/testler/${testId}/cevaplar/${denemeId}`);
    m.el.querySelector('#cm').innerHTML = `
      <div class="yigin">
        <h2>${e(s.deneme.isim)} · ${s.deneme.toplam ? `${s.deneme.puan}/${s.deneme.toplam}` : 'Anket'}</h2>
        ${cevaplarHtml(s.sorular)}
        ${s.sorular.filter((q) => q.tip === 'anket').map((q) => `
          <div class="cevap-satir"><span class="isaret" style="background:var(--mor)">?</span>
            <div class="yigin" style="gap:2px"><b>${e(q.soru)}</b><span class="soluk">Seçimi: ${q.secilen === null ? '—' : e(sikAd(q, q.secilen))}</span></div>
          </div>`).join('')}
        <button class="btn tam ikincil" data-kapat>Kapat</button>
      </div>`;
  } catch (err) {
    m.el.querySelector('#cm').innerHTML = `<div class="hata-kutu">${e(err.message)}</div>`;
  }
}

export function sikayetModal(tip, hedefId) {
  const SEBEPLER = ['Uygunsuz içerik', 'Hakaret / zorbalık', 'Spam', 'Diğer'];
  const m = modal(`
    <h2>Şikayet et</h2>
    <div class="yigin kucuk" role="radiogroup">
      ${SEBEPLER.map((s, i) => `<label class="secenek ${i === 0 ? 'secili' : ''}" style="cursor:pointer"><input type="radio" name="sebep" value="${e(s)}" ${i === 0 ? 'checked' : ''} class="ekran-okuyucu">${e(s)}</label>`).join('')}
    </div>
    <textarea class="girdi" id="aciklama" maxlength="300" placeholder="Açıklama (isteğe bağlı)"></textarea>
    <button class="btn tam" id="gonder">Şikayeti gönder</button>
    <button class="btn tam ikincil" data-kapat>Vazgeç</button>`);
  m.el.addEventListener('change', () => m.el.querySelectorAll('label.secenek').forEach((l) => l.classList.toggle('secili', l.querySelector('input').checked)));
  m.el.querySelector('#gonder').onclick = async () => {
    try {
      await api('/api/sikayet', {
        method: 'POST',
        body: { hedef_tipi: tip, hedef_id: String(hedefId), sebep: m.el.querySelector('input[name=sebep]:checked').value, aciklama: m.el.querySelector('#aciklama').value },
      });
      m.kapat();
      toast('Şikayetin yöneticiye iletildi');
    } catch (err) { toast(err.message); }
  };
}

// ---------------- Sahip görünümü ----------------
async function sahipGorunumu(el, veri, yeni) {
  const t = veri.test;
  const link = `${location.origin}/test/${t.id}`;
  const gun = kalanGun(t.expires_at);
  el.innerHTML = `
  <div class="sayfa dar">
    ${ustCubuk(t.baslik, `<button class="ust-btn" id="ust-paylas" aria-label="Testi paylaş">${ikon('paylas', 22)}</button>`)}
    ${yeni ? `<div class="bilgi-kutu"><b>Testin hazır!</b> Aşağıdaki "Paylaş" ile linki arkadaşlarına gönder. Çözenler skor tablosunda görünür.</div>` : ''}
    ${kapakHtml(t, { sinif: 'orta-kapak' })}
    <div class="test-istatistik">
      <div><b>${veri.sorular.length}</b><span>soru</span></div>
      <div><b id="cozen-sayi">…</b><span>kişi çözdü</span></div>
      <div><b style="${gun <= 3 ? 'color:var(--kirmizi)' : ''}">${gun}</b><span>gün kaldı</span></div>
    </div>
    <div class="satir">
      <button class="btn esnek" id="paylas">${ikon('paylas', 20, 2.2)} Paylaş</button>
      <button class="btn esnek ikincil" id="kopyala">${ikon('kopyala', 20)} Linki kopyala</button>
    </div>
    <section class="kart yigin kucuk">
      <div class="satir arali"><h2 class="alt-baslik">Skor tablosu</h2><span class="soluk kucuk-yazi">İsme dokun: cevapları gör</span></div>
      <div id="skorlar">${yukleniyorHtml()}</div>
    </section>
    ${anketlerHtml(veri.sorular, veri.dagilim)}
    <details class="kart ince">
      <summary class="kalin" style="cursor:pointer">Sorular ve doğru cevaplar (${veri.sorular.length})</summary>
      <div class="yigin" style="margin-top:12px">${veri.sorular.map((q, i) => `
        <div class="yigin" style="gap:4px">
          <b>${i + 1}. ${e(q.soru)} ${q.tip === 'anket' ? '<span class="etiket-mor">ANKET</span>' : ''}</b>
          <span class="soluk kucuk-yazi">${q.siklar.map((x, j) => (j === q.dogru_index ? `<b style="color:var(--vurgu-metin)">✓ ${e(sikAd(q, j))}</b>` : e(sikAd(q, j)))).join(' · ')}</span>
        </div>`).join('')}</div>
    </details>
    <button class="btn tehlike tam" id="sil">${ikon('cop', 20)} Testi sil</button>
  </div>`;
  el.querySelector('#paylas').onclick = () => paylas({
    baslik: t.baslik,
    metin: `${t.baslik} Beni ne kadar tanıyorsun? Çöz bakalım:`,
    url: link,
  });
  el.querySelector('#ust-paylas').onclick = () => el.querySelector('#paylas').click();
  el.querySelector('#kopyala').onclick = () => kopyala(link, 'Link kopyalandı');
  el.querySelector('#sil').onclick = async () => {
    if (!(await onay('Test ve tüm sonuçları silinsin mi?', { evet: 'Sil', tehlike: true }))) return;
    try {
      await api(`/api/testler/${t.id}`, { method: 'DELETE' });
      toast('Test silindi');
      git('/testler', { degistir: true });
    } catch (err) { toast(err.message); }
  };
  skorTablosu(el.querySelector('#skorlar'), t.id, { sahip: true });
}
