// Kumru v2 AI sohbet ekranı + diğer ekranların kullandığı Kumru parçaları
import { api } from '../api.js';
import {
  e, ikon, toast, hakKart, modal, acilirMenu, temaAl, temaUygula, dosyaSec, resimSikistir, tarihSaatGirdi, planZamanYaz,
} from '../ui.js';
import { durum } from '../durum.js';
import { konus, sustur, konusuyorMu, konusmaVar } from '../konusma.js';
import { kayitVar, mikrofonAc, kaydediciOlustur, titret } from '../kayit.js';
import { mdHtml, duzMetin } from '../naber/gorunum.js';
import { SINIRLAR } from '../planlar.js';

export const KUMRU_UYARI = 'Kumru beyinsizdir ve hata yapabilir.';
const GECMIS = 'kumru-gecmis';
const DAKIKA = 60 * 1000;
const PLAN_MAX = 7 * 24 * 60 * DAKIKA;

export function kumruBaslik(alt = 'Uygulamanın yapay zekası') {
  return `
  <div class="kumru-ust">
    <span class="kumru-logo">${ikon('kumru', 22)}</span>
    <div class="yigin" style="gap:0"><span class="kumru-ad">Kumru v2 AI</span><span class="soluk kucuk-yazi">${e(alt)}</span></div>
  </div>`;
}

const ORNEKLER = [
  'Neler yapabilirsin?',
  'Nasıl test oluştururum?',
  'Yarın sabah birine mesaj zamanla',
  'Bana bir test sorusu öner',
];

function gecmisOku() {
  try { return JSON.parse(localStorage.getItem(`${GECMIS}:${durum.ben.id}`)) || []; } catch { return []; }
}
// Büyük fotoğrafı sadece en son fotoğraflı mesajda tut (Kumru'ya tekrar gidebilsin); eskilerde küçüğü kalır
function gecmisYaz(g) {
  const son = g.slice(-40);
  let fotoGordu = false;
  for (let i = son.length - 1; i >= 0; i--) {
    if (!son[i].gorsel) continue;
    if (fotoGordu) delete son[i].gorsel;
    fotoGordu = true;
  }
  try {
    localStorage.setItem(`${GECMIS}:${durum.ben.id}`, JSON.stringify(son));
  } catch {
    son.forEach((m) => delete m.gorsel); // yer kalmadıysa büyük fotoğrafları bırak
    try { localStorage.setItem(`${GECMIS}:${durum.ben.id}`, JSON.stringify(son)); } catch { /* */ }
  }
}

const blobUrl = (blob) => new Promise((coz, red) => {
  const r = new FileReader();
  r.onload = () => coz(r.result);
  r.onerror = red;
  r.readAsDataURL(blob);
});

export default async function kumru(el) {
  if (!durum.ozellikler.kumru) {
    el.innerHTML = `<div class="sayfa ic"><div class="bos-durum"><div class="ikon-buyuk">${ikon('kumru', 36)}</div><b>Kumru şu an kapalı</b><p style="margin:0">Yönetici yapay zeka anahtarını girmemiş.</p><a class="btn" href="/naberapp">Geri dön</a></div></div>`;
    return;
  }
  let gecmis = gecmisOku();
  let mod = kayitVar && localStorage.getItem('kumru-mod') === 'sesli' ? 'sesli' : 'yazili';
  let foto = null; // gönderilmeyi bekleyen fotoğraf { gorsel, kucuk }
  el.innerHTML = `
  <div class="sayfa dar kumru-sayfa" style="min-height:calc(100dvh - 90px)">
    <header class="ust-bar geri-li">
      <a class="ust-btn" href="/naberapp" aria-label="Geri">${ikon('geri', 24)}</a>
      <span class="avatar kumru-avatar" style="width:40px;height:40px;flex:none">${ikon('kumru', 22)}</span>
      <div class="esnek yigin" style="gap:0;min-width:0"><b class="tasma" style="font-size:16.5px">Kumru v2 AI</b><span class="soluk kucuk-yazi tasma" id="kumru-alt">Uygulamanın yapay zekası</span></div>
      <button class="ust-btn" id="kumru-menu" aria-label="Kumru menüsü">${ikon('menu', 22)}</button>
    </header>
    ${kayitVar ? `<div class="segment" role="group" aria-label="Sohbet modu" style="margin-top:8px">
      <button data-mod="yazili">${ikon('sohbet', 18)} Yazılı</button>
      <button data-mod="sesli">${ikon('mikrofon', 18)} Sesli sohbet</button>
    </div>` : ''}
    <div class="balonlar esnek" id="balonlar"></div>
    <div class="yazma-cubugu">
      <div class="satir sar" id="ornekler"></div>
      <div class="foto-onizleme gizli" id="foto-onizleme"></div>
      <form class="yazma-satir" id="form">
        <div class="yazma-kutu">
          <label class="ekran-okuyucu" for="soru">Kumru'ya yaz</label>
          <textarea class="yazma-girdi" id="soru" rows="1" maxlength="1000" placeholder="Kumru'ya yaz"></textarea>
          <button class="yazma-ikon" type="button" id="atac" aria-label="Fotoğraf ekle" title="Fotoğraf ekle">${ikon('atac', 22)}</button>
          <button class="yazma-ikon" type="button" id="kamera" aria-label="Fotoğraf çek" title="Kamera">${ikon('kamera', 22)}</button>
        </div>
        <button class="gonder-btn" aria-label="Gönder">${ikon('gonder', 22)}</button>
      </form>
      <div class="yigin orta gizli" id="telsiz" style="gap:10px;padding:8px 0">
        <p class="soluk kucuk-yazi orta" id="telsiz-durum" aria-live="polite">Basılı tut, konuş, bırakınca gider</p>
        <button class="telsiz-btn" id="telsiz-btn" type="button" aria-label="Basılı tut ve konuş">${ikon('mikrofon', 40)}</button>
      </div>
      <p class="kumru-uyari">${KUMRU_UYARI}</p>
    </div>
  </div>`;
  const balonlar = el.querySelector('#balonlar');
  const girdi = el.querySelector('#soru');
  const fotoEl = el.querySelector('#foto-onizleme');
  const telsizDurum = el.querySelector('#telsiz-durum');
  const telsizBtn = el.querySelector('#telsiz-btn');
  let okunan = -1; // sesli okunan cevabın sırası

  function modCiz() {
    el.querySelectorAll('[data-mod]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mod === mod)));
    el.querySelector('#form').classList.toggle('gizli', mod === 'sesli');
    el.querySelector('#telsiz').classList.toggle('gizli', mod !== 'sesli');
    el.querySelector('#ornekler').classList.toggle('gizli', mod === 'sesli');
    fotoEl.classList.toggle('gizli', mod === 'sesli' || !foto);
  }

  // ---------- Tarihli mesaj kartı (Kumru taslağı hazırlar, kullanıcı onaylar) ----------
  function eylemHtml(m, i) {
    const a = m.eylem;
    if (!a || a.tur !== 'zamanla') return '';
    if (a.durum === 'tamam') {
      return `<div class="eylem-kart tamam">${ikon('tik', 18, 2.5)}<span>${e(a.sonuc?.ad || '')} · ${e(planZamanYaz(a.zaman))}</span>
        <a href="/naberapp/s/${encodeURIComponent(a.sohbet_id)}">Sohbete git</a></div>`;
    }
    if (a.durum === 'iptal') return `<div class="eylem-kart iptal">${ikon('kapat', 16)} Vazgeçildi</div>`;
    const simdi = Date.now();
    return `
      <form class="eylem-kart" data-eylem="${i}">
        <b class="satir" style="gap:6px">${ikon('saat', 18)} Tarihli mesaj</b>
        <label class="alan"><span>Kime</span>
          <select class="secim" name="sohbet" required>
            <option value="">Seç…</option>
            ${(a.secenekler || []).map((s) => `<option value="${e(s.id)}" ${s.id === a.sohbet_id ? 'selected' : ''}>${e(s.ad)}</option>`).join('')}
          </select></label>
        <label class="alan"><span>Ne zaman</span>
          <input class="girdi" type="datetime-local" name="zaman" required value="${a.zaman ? tarihSaatGirdi(a.zaman) : ''}"
            min="${tarihSaatGirdi(simdi + DAKIKA)}" max="${tarihSaatGirdi(simdi + PLAN_MAX)}"></label>
        <label class="alan"><span>Mesaj</span>
          <textarea class="girdi" name="metin" rows="2" maxlength="${SINIRLAR.mesaj}" required>${e(a.metin || '')}</textarea></label>
        <div class="satir">
          <button type="button" class="btn ikincil esnek" data-eylem-iptal="${i}">Vazgeç</button>
          <button class="btn esnek">${ikon('saat', 18)} Zamanla</button>
        </div>
      </form>`;
  }

  function ciz(yaziyor = false) {
    const ilk = `<div class="balon o md"><p>Selam ${e(durum.ben.ad)}! Ben Kumru v2. Uygulamanın her köşesini bilirim (çoğunu). Soru sor, fotoğraf at ya da "yarın 9'da Ali'ye mesaj at" de.${kayitVar ? ' İstersen sesli de konuşabiliriz.' : ''}</p></div>`;
    balonlar.innerHTML = ilk + gecmis.map((m, i) => (m.rol === 'ben'
      ? `<div class="balon ben">${m.gorsel || m.kucuk ? `<img class="kumru-foto" src="${e(m.kucuk || m.gorsel)}" alt="Gönderdiğin fotoğraf">` : ''}${m.ses ? `${ikon('mikrofon', 14)} ` : ''}${e(m.metin)}</div>`
      : `<div class="balon o md kumru-cevap">${mdHtml(m.metin)}${eylemHtml(m, i)}${konusmaVar() ? `<button class="hoparlor ${okunan === i ? 'acik' : ''}" data-oku="${i}" aria-label="${okunan === i ? 'Okumayı durdur' : 'Sesli oku'}">${ikon(okunan === i ? 'durdur' : 'ses', 16)}</button>` : ''}</div>`)).join('')
      + (yaziyor ? '<div class="balon o yaziyor" aria-label="Kumru yazıyor"><span></span><span></span><span></span></div>' : '');
    el.querySelector('#ornekler').innerHTML = gecmis.length ? '' : ORNEKLER.map((o) => `<button class="cip" type="button">${e(o)}</button>`).join('');
    el.querySelector('#kumru-alt').textContent = yaziyor ? 'yazıyor…' : 'Uygulamanın yapay zekası';
    window.scrollTo(0, document.body.scrollHeight);
  }

  function oku(i) {
    if (okunan === i && konusuyorMu()) { sustur(); return; }
    okunan = i;
    ciz();
    konus(duzMetin(gecmis[i].metin), { bitince: () => { if (okunan === i) { okunan = -1; ciz(); } telsizHazir(); } });
  }

  // ---------- Fotoğraf ----------
  function fotoCiz() {
    fotoEl.innerHTML = foto ? `<img src="${e(foto.kucuk)}" alt="Seçilen fotoğraf"><span class="esnek soluk kucuk-yazi">Fotoğraf hazır. İstersen bir soru yaz, sonra gönder.</span>
      <button class="ikon-btn" type="button" id="foto-sil" aria-label="Fotoğrafı kaldır">${ikon('kapat', 18)}</button>` : '';
    fotoEl.classList.toggle('gizli', !foto || mod === 'sesli');
  }
  async function fotoSec(kamera = false) {
    const dosya = await dosyaSec('image/*', kamera ? 'environment' : null);
    if (!dosya) return;
    try {
      const [buyuk, kucuk] = await Promise.all([
        resimSikistir(dosya, { maxKenar: 1280, hedefBayt: 350 * 1024 }),
        resimSikistir(dosya, { maxKenar: 360, hedefBayt: 30 * 1024 }),
      ]);
      foto = { gorsel: await blobUrl(buyuk), kucuk: await blobUrl(kucuk) };
      fotoCiz();
      girdi.focus();
    } catch {
      toast('Fotoğraf açılamadı');
    }
  }
  function ekMenusu() {
    const m = modal(`<div class="ek-izgara">
      <button class="ek-oge" data-k="galeri" data-kapat><span class="daire" style="background:#7f66ff">${ikon('resim', 26)}</span>Galeri</button>
      <button class="ek-oge" data-k="kamera" data-kapat><span class="daire" style="background:#ff2e74">${ikon('kamera', 26)}</span>Kamera</button>
    </div>
    <p class="soluk kucuk-yazi orta" style="margin:4px 0 0">Kumru fotoğrafa bakıp cevap verir. Kişileri tanımaz.</p>`);
    m.el.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-k]');
      if (b) fotoSec(b.dataset.k === 'kamera');
    });
  }

  let bekliyor = false;
  async function sor(metin, { sesli = false } = {}) {
    metin = metin.trim();
    const ekFoto = sesli ? null : foto;
    if ((!metin && !ekFoto) || bekliyor) return;
    bekliyor = true;
    gecmis.push({ rol: 'ben', metin, ses: sesli || undefined, ...(ekFoto ? { gorsel: ekFoto.gorsel, kucuk: ekFoto.kucuk } : {}) });
    if (!sesli) { girdi.value = ''; girdi.style.height = ''; foto = null; fotoCiz(); }
    ciz(true);
    try {
      const r = await api('/api/ai/sohbet', {
        method: 'POST',
        body: { mesajlar: gecmis.slice(-12).map((m) => ({ rol: m.rol, metin: m.metin, gorsel: m.gorsel })), mod: sesli ? 'sesli' : undefined },
      });
      gecmis.push({ rol: 'kumru', metin: r.cevap, ...(r.eylem ? { eylem: r.eylem } : {}) });
      gecmisYaz(gecmis);
      bekliyor = false;
      ciz();
      if (sesli) oku(gecmis.length - 1); // sesli modda cevap kendiliğinden okunur
      return;
    } catch (err) {
      const geri = gecmis.pop();
      if (!sesli) {
        girdi.value = metin;
        if (geri?.gorsel) { foto = { gorsel: geri.gorsel, kucuk: geri.kucuk }; fotoCiz(); }
      }
      toast(err.message);
    }
    gecmisYaz(gecmis);
    bekliyor = false;
    ciz();
  }

  // Kart düzenlenirken yazılanlar kaybolmasın (yeniden çizimde geri gelir)
  balonlar.addEventListener('input', (ev) => {
    const f = ev.target.closest('[data-eylem]');
    if (!f) return;
    const a = gecmis[Number(f.dataset.eylem)]?.eylem;
    if (!a) return;
    if (ev.target.name === 'metin') a.metin = ev.target.value;
    if (ev.target.name === 'zaman') a.zaman = new Date(ev.target.value).getTime() || null;
    if (ev.target.name === 'sohbet') a.sohbet_id = ev.target.value || null;
    gecmisYaz(gecmis);
  });
  balonlar.addEventListener('submit', async (ev) => {
    const f = ev.target.closest('[data-eylem]');
    if (!f) return;
    ev.preventDefault();
    const m = gecmis[Number(f.dataset.eylem)];
    const a = m?.eylem;
    if (!a) return;
    const sohbetId = f.sohbet.value;
    const zaman = new Date(f.zaman.value).getTime();
    const metin = f.metin.value.trim();
    if (!sohbetId) return toast('Kime gideceğini seç');
    if (!metin) return toast('Mesaj boş olamaz');
    if (!zaman || zaman < Date.now() + 50 * 1000 || zaman > Date.now() + PLAN_MAX) return toast('Zaman en erken 1 dakika, en geç 7 gün sonrası olabilir');
    const btn = f.querySelector('button:not([type=button])');
    btn.disabled = true;
    try {
      const r = await api(`/api/sohbetler/${encodeURIComponent(sohbetId)}/mesajlar`, { method: 'POST', body: { tip: 'metin', metin, zaman } });
      Object.assign(a, {
        durum: 'tamam', sohbet_id: sohbetId, zaman: r.planli?.zaman || zaman, metin,
        sonuc: { ad: (a.secenekler || []).find((s) => s.id === sohbetId)?.ad || '' },
      });
      gecmisYaz(gecmis);
      ciz();
      toast(`Zamanlandı: ${planZamanYaz(a.zaman)}`);
    } catch (err) {
      btn.disabled = false;
      toast(err.message);
    }
  });

  // ---------- Sesli sohbet: telsiz gibi basılı tut, konuş, bırak ----------
  let kayit = null;
  function telsizHazir(yazi = 'Basılı tut, konuş, bırakınca gider') {
    if (kayit || bekliyor) return;
    telsizBtn.classList.remove('kayitta');
    telsizDurum.textContent = konusuyorMu() ? 'Kumru konuşuyor… Susturmak için mikrofona bas' : yazi;
  }
  async function telsizBasla(ev) {
    sustur(); // Kumru konuşuyorsa hemen sussun
    if (okunan >= 0) { okunan = -1; ciz(); }
    if (kayit || bekliyor) return;
    const k = { parcalar: [], birakildi: false };
    kayit = k;
    try { telsizBtn.setPointerCapture(ev.pointerId); } catch { /* */ }
    const akim = await mikrofonAc();
    if (!akim) { kayit = null; return telsizHazir(); }
    if (k.birakildi) { akim.getTracks().forEach((t) => t.stop()); kayit = null; return telsizHazir('Konuşmak için mikrofona basılı tut'); }
    k.akim = akim;
    k.rec = kaydediciOlustur(akim);
    k.rec.ondataavailable = (e2) => { if (e2.data?.size) k.parcalar.push(e2.data); };
    k.rec.onstop = () => telsizGonder(k);
    k.rec.start(250);
    k.bas = Date.now();
    titret(15);
    telsizBtn.classList.add('kayitta');
    const sinir = durum.limitler?.sesSure || 60;
    k.zaman = setInterval(() => {
      const sn = (Date.now() - k.bas) / 1000;
      telsizDurum.textContent = `Dinliyorum… ${Math.floor(sn / 60)}:${String(Math.floor(sn % 60)).padStart(2, '0')}`;
      if (sn >= sinir) telsizBirak();
    }, 250);
    telsizDurum.textContent = 'Dinliyorum…';
  }
  function telsizBirak() {
    const k = kayit;
    if (!k) return;
    k.birakildi = true;
    if (!k.rec) return;
    kayit = null;
    k.sure = (Date.now() - k.bas) / 1000;
    clearInterval(k.zaman);
    if (k.rec.state !== 'inactive') k.rec.stop();
    k.akim.getTracks().forEach((t) => t.stop());
    telsizBtn.classList.remove('kayitta');
  }
  async function telsizGonder(k) {
    if (k.iptal) return telsizHazir();
    if (k.sure < 0.7) return telsizHazir('Çok kısa. Basılı tut, konuş, sonra bırak.');
    const blob = new Blob(k.parcalar, { type: (k.rec.mimeType || 'audio/webm').split(';')[0] });
    bekliyor = true;
    telsizDurum.textContent = 'Anlamaya çalışıyorum…';
    let metin;
    try {
      const r = await api(`/api/ai/sesli?sure=${Math.max(1, Math.round(k.sure))}`, { method: 'POST', ham: blob, basliklar: { 'content-type': blob.type || 'audio/webm' } });
      metin = r.metin;
      if (typeof r.kalan === 'number' && r.kalan <= 3) toast(r.kalan ? `Bugün ${r.kalan} sesli soru hakkın kaldı` : 'Bugünkü son sesli sorunu sordun');
    } catch (err) {
      bekliyor = false;
      if (err.veri?.hak) hakKart(err.veri); else toast(err.message);
      return telsizHazir();
    }
    bekliyor = false;
    telsizDurum.textContent = 'Kumru düşünüyor…';
    await sor(metin, { sesli: true });
    telsizHazir();
  }
  telsizBtn.addEventListener('pointerdown', (ev) => { if (ev.button > 0) return; ev.preventDefault(); telsizBasla(ev); });
  telsizBtn.addEventListener('pointerup', telsizBirak);
  telsizBtn.addEventListener('pointercancel', () => { if (kayit) kayit.iptal = true; telsizBirak(); });
  telsizBtn.addEventListener('contextmenu', (ev) => ev.preventDefault());

  // ---------- Olaylar ----------
  function temizle() { sustur(); okunan = -1; gecmis = []; gecmisYaz(gecmis); ciz(); }
  el.querySelectorAll('[data-mod]').forEach((b) => b.addEventListener('click', () => {
    mod = b.dataset.mod;
    localStorage.setItem('kumru-mod', mod);
    modCiz();
  }));
  el.querySelector('#form').onsubmit = (ev) => { ev.preventDefault(); sor(girdi.value); };
  girdi.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing && !matchMedia('(pointer: coarse)').matches) { ev.preventDefault(); sor(girdi.value); }
  });
  girdi.addEventListener('input', () => { girdi.style.height = ''; girdi.style.height = `${Math.min(girdi.scrollHeight, 140)}px`; });
  el.querySelector('#atac').onclick = ekMenusu;
  el.querySelector('#kamera').onclick = () => fotoSec(true);
  fotoEl.addEventListener('click', (ev) => { if (ev.target.closest('#foto-sil')) { foto = null; fotoCiz(); } });
  el.querySelector('#ornekler').addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (b) sor(b.textContent);
  });
  balonlar.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-oku]');
    if (b) return oku(Number(b.dataset.oku));
    const iptal = ev.target.closest('[data-eylem-iptal]');
    if (iptal) {
      const a = gecmis[Number(iptal.dataset.eylemIptal)]?.eylem;
      if (a) { a.durum = 'iptal'; gecmisYaz(gecmis); ciz(); }
    }
  });
  el.querySelector('#kumru-menu').onclick = (ev) => acilirMenu(ev.currentTarget, [
    { ad: 'Sohbeti temizle', ikon: 'cop', fn: temizle },
    { ad: temaAl() === 'koyu' ? 'Açık tema' : 'Karanlık tema', ikon: temaAl() === 'koyu' ? 'gunes' : 'ay', fn: () => temaUygula(temaAl() === 'koyu' ? 'acik' : 'koyu') },
  ]);
  modCiz();
  ciz();
  return () => {
    sustur();
    if (kayit) { kayit.iptal = true; telsizBirak(); }
  };
}
