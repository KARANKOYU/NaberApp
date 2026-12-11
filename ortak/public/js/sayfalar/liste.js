import { api } from '../api.js';
import { e, ikon, okIkon, miniKapak, kalanGun } from '../ui.js';
import { cozulenSatiri } from './ana.js';

export default async function liste(el, { tur }) {
  const testlerim = tur === 'testlerim';
  el.innerHTML = `
  <div class="sayfa dar">
    <div class="ust-cubuk"><a class="geri" href="/" aria-label="Geri">${ikon('geri', 24)}</a><h1>${testlerim ? 'Testlerim' : 'Çözdüklerim'}</h1></div>
    <div id="liste"><div class="yukleniyor"><div class="donen"></div></div></div>
  </div>`;
  const r = await api(testlerim ? '/api/testlerim?tum=1' : '/api/cozduklerim?tum=1');
  const kutu = el.querySelector('#liste');
  if (!r.testler.length) {
    kutu.innerHTML = `<p class="soluk">${testlerim ? 'Aktif testin yok.' : 'Henüz test çözmedin.'}</p>`;
    return;
  }
  kutu.innerHTML = testlerim
    ? r.testler.map((t) => `
      <a class="liste-satir" href="/test/${e(t.id)}">
        ${miniKapak(t)}
        <div class="metinler"><b class="tasma">${e(t.baslik)}</b><span>${t.cozen} kişi çözdü · ${kalanGun(t.expires_at)} gün kaldı</span></div>
        ${okIkon()}
      </a>`).join('')
    : r.testler.map(cozulenSatiri).join('');
}
