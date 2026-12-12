import { ikon, ustBar } from '../ui.js';

const METIN = {
  naberapp: ['NaberApp', 'sohbet', 'Arkadaşlarınla mesajlaşma, gruplar, GIF ve çıkartmalar çok yakında burada.'],
  cikartma: ['Çıkartma', 'cikartma', 'WhatsApp çıkartma yapıcı çok yakında burada.'],
};

export default async function yakinda(el, { bolum }) {
  const [baslik, ik, aciklama] = METIN[bolum];
  el.innerHTML = `
  <div class="sayfa">
    ${ustBar({ baslik })}
    <div class="bos-durum">
      <div class="ikon-buyuk">${ikon(ik, 36)}</div>
      <b style="color:var(--yazi);font-size:18px">Yakında</b>
      <p style="margin:0">${aciklama}</p>
    </div>
  </div>`;
}
