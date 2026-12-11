import { api } from '../api.js';
import { e, ikon, okIkon, avatar, kapakHtml, miniKapak, kalanGun, iyelik, uygulamaIcindeMi } from '../ui.js';
import { durum } from '../durum.js';

export function testKarti(t) {
  const gun = kalanGun(t.expires_at);
  const etiket = `<span class="etiket ${gun <= 3 ? 'az' : ''}">${gun} gün kaldı</span>`;
  return `
  <a class="test-kart" href="/test/${e(t.id)}">
    ${kapakHtml(t, { etiket })}
    <div class="alt">
      <div class="metinler"><b class="tasma">${e(t.baslik)}</b><span>${t.cozen} kişi çözdü</span></div>
      <span class="ok-yuvarlak">${ikon('ok', 18, 2.2)}</span>
    </div>
  </a>`;
}

export function cozulenSatiri(t) {
  return `
  <a class="liste-satir" href="/test/${e(t.id)}">
    ${miniKapak(t)}
    <div class="metinler"><b class="tasma">${e(iyelik(t.sahip_ad))} testi</b><span>${t.toplam ? `${t.puan}/${t.toplam}` : 'Anket'} · ${t.sira}. sıradasın</span></div>
    ${okIkon()}
  </a>`;
}

export default async function ana(el) {
  const u = durum.ben;
  const oz = durum.ozellikler || {};
  el.innerHTML = `
  <div class="sayfa">
    <header class="ic satir arali">
      <div class="selam"><p>Merhaba,</p><h1>${e(u.ad)}</h1></div>
      <a href="/ayarlar" aria-label="Profil ve ayarlar" style="text-decoration:none">${avatar(u)}</a>
    </header>

    ${uygulamaIcindeMi() ? '' : `
    <div class="ic">
      <a class="duz-kart" href="${e(oz.apk_url || '/indir/naberapp.apk')}" data-dis download>
        <span class="ikon-kutu">${ikon('indir', 22, 2.2)}</span>
        <span class="metinler"><b>Android uygulamasını indir</b><span>APK · çıkartmaları direkt WhatsApp'a ekler</span></span>
        ${okIkon()}
      </a>
    </div>`}

    <div class="ic yigin">
      <a class="btn tam buyuk" href="/test/yeni">${ikon('arti', 22, 2.5)} Yeni test oluştur</a>
      ${oz.kumru ? `
      <a class="duz-kart" href="/kumru">
        <span class="ikon-kutu" style="background:var(--mor);color:#0f1115">${ikon('kumru', 22)}</span>
        <span class="metinler"><b>Kumru v2 AI'a sor</b><span>Uygulamayla ilgili her şeyi bilir (iddiası bu)</span></span>
        ${okIkon()}
      </a>` : ''}
    </div>

    <section class="yigin" style="gap:16px" id="testlerim">
      <div class="ic bolum-baslik"><h2>Testlerim</h2></div>
      <div class="yukleniyor"><div class="donen"></div></div>
    </section>

    <section class="ic yigin kucuk" id="cozduklerim">
      <div class="bolum-baslik"><h2>Çözdüklerim</h2></div>
      <div class="yukleniyor"><div class="donen"></div></div>
    </section>
  </div>`;

  const [benim, cozdugum] = await Promise.all([api('/api/testlerim'), api('/api/cozduklerim')]);

  const tum = (href, n) => (n > 5 ? `<a class="tumu" href="${href}">Tümünü gör${ikon('ok', 18, 2.2)}</a>` : '');

  const s1 = el.querySelector('#testlerim');
  s1.innerHTML = `
    <div class="ic bolum-baslik"><h2>Testlerim</h2>${tum('/testlerim', benim.toplam)}</div>
    ${benim.testler.length
    ? `<div class="yatay">${benim.testler.map(testKarti).join('')}</div>`
    : `<div class="ic"><div class="kart ince soluk">Henüz testin yok. İlk testini oluştur, linki arkadaşlarına at.</div></div>`}`;

  const s2 = el.querySelector('#cozduklerim');
  s2.innerHTML = `
    <div class="bolum-baslik"><h2>Çözdüklerim</h2>${tum('/cozduklerim', cozdugum.toplam)}</div>
    ${cozdugum.testler.length
    ? cozdugum.testler.map(cozulenSatiri).join('')
    : '<p class="soluk" style="margin:0">Henüz test çözmedin. Arkadaşlarından link iste.</p>'}`;
}
