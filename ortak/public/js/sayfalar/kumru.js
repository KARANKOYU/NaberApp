// Kumru v2 AI sohbet ekranı + diğer ekranların kullandığı Kumru parçaları
import { api } from '../api.js';
import { e, ikon, toast, hakKart } from '../ui.js';
import { durum } from '../durum.js';
import { konus, sustur, konusuyorMu, konusmaVar } from '../konusma.js';
import { kayitVar, mikrofonAc, kaydediciOlustur, titret } from '../kayit.js';

export const KUMRU_UYARI = 'Kumru beyinsizdir ve hata yapabilir.';
const GECMIS = 'kumru-gecmis';

export function kumruBaslik(alt = 'Uygulamanın yapay zekası') {
  return `
  <div class="kumru-ust">
    <span class="kumru-logo">${ikon('kumru', 22)}</span>
    <div class="yigin" style="gap:0"><span class="kumru-ad">Kumru v2 AI</span><span class="soluk kucuk-yazi">${e(alt)}</span></div>
  </div>`;
}

const ORNEKLER = [
  'Neler yapabilirim burada?',
  'Nasıl test oluştururum?',
  'Premium ne işe yarar?',
  'Bana bir test sorusu öner',
];

function gecmisOku() {
  try { return JSON.parse(localStorage.getItem(`${GECMIS}:${durum.ben.id}`)) || []; } catch { return []; }
}
function gecmisYaz(g) {
  localStorage.setItem(`${GECMIS}:${durum.ben.id}`, JSON.stringify(g.slice(-40)));
}

export default async function kumru(el) {
  if (!durum.ozellikler.kumru) {
    el.innerHTML = `<div class="sayfa ic"><div class="bos-durum"><div class="ikon-buyuk">${ikon('kumru', 36)}</div><b>Kumru şu an kapalı</b><p style="margin:0">Yönetici yapay zeka anahtarını girmemiş.</p><a class="btn" href="/">Geri dön</a></div></div>`;
    return;
  }
  let gecmis = gecmisOku();
  let mod = kayitVar && localStorage.getItem('kumru-mod') === 'sesli' ? 'sesli' : 'yazili';
  el.innerHTML = `
  <div class="sayfa dar kumru-sayfa" style="min-height:calc(100dvh - 90px)">
    <div class="ust-cubuk">
      <a class="geri" href="/" aria-label="Geri">${ikon('geri', 24)}</a>
      <div class="esnek">${kumruBaslik()}</div>
      <button class="btn kucuk hayalet" id="temizle">Temizle</button>
    </div>
    ${kayitVar ? `<div class="segment" role="group" aria-label="Sohbet modu">
      <button data-mod="yazili">${ikon('sohbet', 18)} Yazılı</button>
      <button data-mod="sesli">${ikon('mikrofon', 18)} Sesli sohbet</button>
    </div>` : ''}
    <div class="balonlar esnek" id="balonlar"></div>
    <div class="yazma-cubugu">
      <div class="satir sar" id="ornekler"></div>
      <form class="satir" id="form">
        <label class="ekran-okuyucu" for="soru">Kumru'ya yaz</label>
        <textarea class="girdi esnek" id="soru" rows="1" maxlength="1000" placeholder="Kumru'ya bir şey sor…"></textarea>
        <button class="ikon-btn" style="width:48px;height:48px;background:var(--vurgu);color:var(--vurgu-uzeri)" aria-label="Gönder">${ikon('gonder', 22)}</button>
      </form>
      <div class="kumru-telsiz gizli" id="telsiz">
        <p class="soluk kucuk-yazi orta" id="telsiz-durum" aria-live="polite">Basılı tut, konuş, bırakınca gider</p>
        <button class="telsiz-btn" id="telsiz-btn" type="button" aria-label="Basılı tut ve konuş">${ikon('mikrofon', 40)}</button>
      </div>
      <p class="kumru-uyari">${KUMRU_UYARI}</p>
    </div>
  </div>`;
  const balonlar = el.querySelector('#balonlar');
  const girdi = el.querySelector('#soru');
  const telsizDurum = el.querySelector('#telsiz-durum');
  const telsizBtn = el.querySelector('#telsiz-btn');
  let okunan = -1; // sesli okunan cevabın sırası

  function modCiz() {
    el.querySelectorAll('[data-mod]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mod === mod)));
    el.querySelector('#form').classList.toggle('gizli', mod === 'sesli');
    el.querySelector('#telsiz').classList.toggle('gizli', mod !== 'sesli');
    el.querySelector('#ornekler').classList.toggle('gizli', mod === 'sesli');
  }

  function ciz(yaziyor = false) {
    const ilk = `<div class="balon o">Selam ${e(durum.ben.ad)}! Ben Kumru v2. Bu uygulamanın her köşesini bilirim (çoğunu). Ne soracaksan sor${kayitVar ? ', istersen sesli' : ''}.</div>`;
    balonlar.innerHTML = ilk + gecmis.map((m, i) => (m.rol === 'ben'
      ? `<div class="balon ben">${m.ses ? `${ikon('mikrofon', 14)} ` : ''}${e(m.metin)}</div>`
      : `<div class="balon o kumru-cevap">${e(m.metin)}${konusmaVar() ? `<button class="hoparlor ${okunan === i ? 'acik' : ''}" data-oku="${i}" aria-label="${okunan === i ? 'Okumayı durdur' : 'Sesli oku'}">${ikon(okunan === i ? 'durdur' : 'ses', 16)}</button>` : ''}</div>`)).join('')
      + (yaziyor ? '<div class="balon o yaziyor" aria-label="Kumru yazıyor"><span></span><span></span><span></span></div>' : '');
    el.querySelector('#ornekler').innerHTML = gecmis.length ? '' : ORNEKLER.map((o) => `<button class="cip" type="button">${e(o)}</button>`).join('');
    window.scrollTo(0, document.body.scrollHeight);
  }

  function oku(i) {
    if (okunan === i && konusuyorMu()) { sustur(); return; }
    okunan = i;
    ciz();
    konus(gecmis[i].metin, { bitince: () => { if (okunan === i) { okunan = -1; ciz(); } telsizHazir(); } });
  }

  let bekliyor = false;
  async function sor(metin, { sesli = false } = {}) {
    metin = metin.trim();
    if (!metin || bekliyor) return;
    bekliyor = true;
    gecmis.push({ rol: 'ben', metin, ses: sesli || undefined });
    if (!sesli) girdi.value = '';
    ciz(true);
    try {
      const r = await api('/api/ai/sohbet', { method: 'POST', body: { mesajlar: gecmis.slice(-12), mod: sesli ? 'sesli' : undefined } });
      gecmis.push({ rol: 'kumru', metin: r.cevap });
      gecmisYaz(gecmis);
      bekliyor = false;
      ciz();
      if (sesli) oku(gecmis.length - 1); // sesli modda cevap kendiliğinden okunur
      return;
    } catch (err) {
      gecmis.pop();
      if (!sesli) girdi.value = metin;
      toast(err.message);
    }
    gecmisYaz(gecmis);
    bekliyor = false;
    ciz();
  }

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

  el.querySelectorAll('[data-mod]').forEach((b) => b.addEventListener('click', () => {
    mod = b.dataset.mod;
    localStorage.setItem('kumru-mod', mod);
    modCiz();
  }));
  el.querySelector('#form').onsubmit = (ev) => { ev.preventDefault(); sor(girdi.value); };
  girdi.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); sor(girdi.value); }
  });
  el.querySelector('#ornekler').addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (b) sor(b.textContent);
  });
  balonlar.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-oku]');
    if (b) oku(Number(b.dataset.oku));
  });
  el.querySelector('#temizle').onclick = () => { sustur(); okunan = -1; gecmis = []; gecmisYaz(gecmis); ciz(); };
  modCiz();
  ciz();
  return () => {
    sustur();
    if (kayit) { kayit.iptal = true; telsizBirak(); }
  };
}
