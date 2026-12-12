import { api } from '../api.js';
import { ikon } from '../ui.js';
import { cozulenSatiri, testSatiri } from './ana.js';

export default async function liste(el, { tur }) {
  const testlerim = tur === 'testlerim';
  el.innerHTML = `
  <div class="sayfa dar">
    <div class="ust-cubuk"><a class="geri" href="/testler" aria-label="Geri">${ikon('geri', 24)}</a><h1>${testlerim ? 'Testlerim' : 'Çözdüklerim'}</h1></div>
    <div id="liste"><div class="yukleniyor"><div class="donen"></div></div></div>
  </div>`;
  const r = await api(testlerim ? '/api/testlerim?tum=1' : '/api/cozduklerim?tum=1');
  const kutu = el.querySelector('#liste');
  if (!r.testler.length) {
    kutu.innerHTML = `<p class="soluk">${testlerim ? 'Aktif testin yok.' : 'Henüz test çözmedin.'}</p>`;
    return;
  }
  kutu.innerHTML = testlerim
    ? r.testler.map(testSatiri).join('')
    : r.testler.map(cozulenSatiri).join('');
}
