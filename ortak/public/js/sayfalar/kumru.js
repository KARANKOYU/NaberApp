// Kumru v2 AI sohbet ekranı + diğer ekranların kullandığı Kumru parçaları
import { api } from '../api.js';
import { e, ikon, toast } from '../ui.js';
import { durum } from '../durum.js';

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
  el.innerHTML = `
  <div class="sayfa dar" style="min-height:calc(100dvh - 90px)">
    <div class="ust-cubuk">
      <a class="geri" href="/" aria-label="Geri">${ikon('geri', 24)}</a>
      <div class="esnek">${kumruBaslik()}</div>
      <button class="btn kucuk hayalet" id="temizle">Temizle</button>
    </div>
    <div class="balonlar esnek" id="balonlar"></div>
    <div class="yazma-cubugu">
      <div class="satir sar" id="ornekler"></div>
      <form class="satir" id="form">
        <label class="ekran-okuyucu" for="soru">Kumru'ya yaz</label>
        <textarea class="girdi esnek" id="soru" rows="1" maxlength="1000" placeholder="Kumru'ya bir şey sor…"></textarea>
        <button class="ikon-btn" style="width:48px;height:48px;background:var(--vurgu);color:var(--vurgu-uzeri)" aria-label="Gönder">${ikon('gonder', 22)}</button>
      </form>
      <p class="kumru-uyari">${KUMRU_UYARI}</p>
    </div>
  </div>`;
  const balonlar = el.querySelector('#balonlar');
  const girdi = el.querySelector('#soru');

  function ciz(yaziyor = false) {
    const ilk = `<div class="balon o">Selam ${e(durum.ben.ad)}! Ben Kumru v2. Bu uygulamanın her köşesini bilirim (çoğunu). Ne soracaksan sor.</div>`;
    balonlar.innerHTML = ilk + gecmis.map((m) => `<div class="balon ${m.rol === 'ben' ? 'ben' : 'o'}">${e(m.metin)}</div>`).join('')
      + (yaziyor ? '<div class="balon o yaziyor" aria-label="Kumru yazıyor"><span></span><span></span><span></span></div>' : '');
    el.querySelector('#ornekler').innerHTML = gecmis.length ? '' : ORNEKLER.map((o) => `<button class="cip" type="button">${e(o)}</button>`).join('');
    window.scrollTo(0, document.body.scrollHeight);
  }

  let bekliyor = false;
  async function sor(metin) {
    metin = metin.trim();
    if (!metin || bekliyor) return;
    bekliyor = true;
    gecmis.push({ rol: 'ben', metin });
    girdi.value = '';
    ciz(true);
    try {
      const r = await api('/api/ai/sohbet', { method: 'POST', body: { mesajlar: gecmis.slice(-12) } });
      gecmis.push({ rol: 'kumru', metin: r.cevap });
    } catch (err) {
      gecmis.pop();
      girdi.value = metin;
      toast(err.message);
    }
    gecmisYaz(gecmis);
    bekliyor = false;
    ciz();
  }

  el.querySelector('#form').onsubmit = (ev) => { ev.preventDefault(); sor(girdi.value); };
  girdi.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); sor(girdi.value); }
  });
  el.querySelector('#ornekler').addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (b) sor(b.textContent);
  });
  el.querySelector('#temizle').onclick = () => { gecmis = []; gecmisYaz(gecmis); ciz(); };
  ciz();
}
