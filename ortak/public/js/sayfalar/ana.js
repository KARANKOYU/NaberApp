// Testler sekmesi: yeni test, kendi testlerin, çözdüğün testler (WhatsApp listesi gibi)
import { api } from '../api.js';
import { e, ikon, okIkon, miniKapak, kalanGun, iyelik, ustBar, yukleniyorHtml } from '../ui.js';

export function testSatiri(t) {
  const gun = kalanGun(t.expires_at);
  return `
  <a class="liste-satir" href="/test/${e(t.id)}">
    ${miniKapak(t)}
    <div class="metinler"><b class="tasma">${e(t.baslik)}</b>
      <span>${t.cozen ? `${t.cozen} kişi çözdü` : 'Henüz çözen yok'} · <span style="${gun <= 3 ? 'color:var(--kirmizi)' : ''}">${gun} gün kaldı</span></span></div>
    ${okIkon()}
  </a>`;
}

export function cozulenSatiri(t) {
  return `
  <a class="liste-satir" href="/test/${e(t.id)}">
    ${miniKapak(t)}
    <div class="metinler"><b class="tasma">${e(iyelik(t.sahip_ad))} testi</b><span>${t.toplam ? `Puanın ${t.puan}/${t.toplam}` : 'Anket'} · ${t.sira}. sıradasın</span></div>
    ${okIkon()}
  </a>`;
}

export default async function ana(el) {
  el.innerHTML = `
  <div class="sayfa">
    ${ustBar({ baslik: 'Testler' })}
    <div class="ic yigin kucuk">
      <a class="btn tam buyuk" href="/test/yeni">${ikon('arti', 22, 2.5)} Yeni test oluştur</a>
      <p class="soluk kucuk-yazi orta" style="margin:0">Kendin hakkında sorular yaz, linki arkadaşlarına gönder. Kim seni daha iyi tanıyor, skor tablosunda gör.</p>
    </div>
    <section id="testlerim">
      <div class="ic bolum-baslik"><h2>Testlerim</h2></div>
      ${yukleniyorHtml()}
    </section>
    <section id="cozduklerim">
      <div class="ic bolum-baslik"><h2>Çözdüklerim</h2></div>
      ${yukleniyorHtml()}
    </section>
  </div>`;

  const [benim, cozdugum] = await Promise.all([api('/api/testlerim'), api('/api/cozduklerim')]);
  const tum = (href, n) => (n > 5 ? `<a class="tumu" href="${href}">Tümü (${n})${ikon('ok', 16, 2.2)}</a>` : '');

  el.querySelector('#testlerim').innerHTML = `
    <div class="ic bolum-baslik"><h2>Testlerim</h2>${tum('/testlerim', benim.toplam)}</div>
    ${benim.testler.length
    ? `<div class="tam-liste">${benim.testler.map(testSatiri).join('')}</div>`
    : '<p class="ic soluk" style="margin:4px 0 0">Henüz testin yok. Yukarıdaki düğmeyle ilk testini oluştur.</p>'}`;

  el.querySelector('#cozduklerim').innerHTML = `
    <div class="ic bolum-baslik"><h2>Çözdüklerim</h2>${tum('/cozduklerim', cozdugum.toplam)}</div>
    ${cozdugum.testler.length
    ? `<div class="tam-liste">${cozdugum.testler.map(cozulenSatiri).join('')}</div>`
    : '<p class="ic soluk" style="margin:4px 0 0">Henüz test çözmedin. Bir arkadaşın test linki gönderince açman yeter; çözdüklerin burada durur.</p>'}`;
}
