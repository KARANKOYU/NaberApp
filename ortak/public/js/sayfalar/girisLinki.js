// /g/<token>: yöneticinin gönderdiği tek kullanımlık giriş linki.
// Link açılınca harcanmaz; kişi "Giriş yap"a basınca harcanır (önizleme botları linki yakmasın diye).
import { api } from '../api.js';
import { e, ikon, avatar, yukleniyorHtml } from '../ui.js';
import { durum } from '../durum.js';
import { durdur } from '../naber/senkron.js';
import * as depo from '../naber/depo.js';

export default async function girisLinki(el, { param }) {
  const token = param[0];
  const kabuk = (ic) => `<div class="sayfa ic" style="min-height:90dvh;justify-content:center"><div class="yigin buyuk glink">${ic}</div></div>`;
  el.innerHTML = kabuk(yukleniyorHtml());

  let r;
  try {
    r = await api(`/api/giris-linki/${encodeURIComponent(token)}`);
  } catch (err) {
    el.innerHTML = kabuk(`
      <h1 style="margin:0;font-size:24px">Link çalışmıyor</h1>
      <p class="soluk" style="margin:0">${e(err.message)}. Yöneticiden yeni bir link iste ya da kullanıcı adı ve şifrenle gir.</p>
      <a class="btn tam" href="/giris">Giriş ekranına git</a>`);
    return;
  }

  const k = r.kisi;
  const adSoyad = `${k.ad}${k.soyad ? ` ${k.soyad}` : ''}`;
  const baskaHesap = r.ben && r.ben.kullanici_adi !== k.kullanici_adi;
  el.innerHTML = kabuk(`
    <div class="satir" style="gap:14px">${avatar(k, 'buyuk')}<div class="yigin" style="gap:2px"><b style="font-size:20px">${e(adSoyad)}</b><span class="soluk">@${e(k.kullanici_adi)}</span></div></div>
    <h1 style="margin:0;font-size:24px">Bu cihazda ${e(k.ad)} olarak giriş yapılsın mı?</h1>
    <p class="soluk" style="margin:0">Bu link tek kullanımlık. Giriş yapınca bir daha çalışmaz.</p>
    ${baskaHesap ? `<div class="hata-kutu">Şu an bu cihazda @${e(r.ben.kullanici_adi)} olarak girişlisin. Devam edersen o hesaptan çıkılır.</div>` : ''}
    <div id="hata" class="hata-kutu gizli" role="alert"></div>
    <button class="btn tam buyuk" data-evet>Evet, giriş yap ${ikon('ok', 20)}</button>
    <a class="btn tam ikincil" href="${r.ben ? '/' : '/giris'}" data-vazgec>Vazgeç</a>`);

  el.querySelector('[data-evet]').onclick = async (ev) => {
    const btn = ev.currentTarget;
    btn.disabled = true;
    try {
      const s = await api(`/api/giris-linki/${encodeURIComponent(token)}`, { method: 'POST' });
      // Başka hesaptan geçildiyse eski hesabın bu cihazdaki mesajları silinir (Çıkış yap'taki gibi)
      if (durum.ben && durum.ben.id !== s.user.id) {
        durdur();
        await depo.depoSil(durum.ben.id).catch(() => {});
      }
      // Tam yenileme: başka hesabın önbelleği ve bağlantıları kalmasın, link de adres çubuğundan gitsin
      location.replace('/');
    } catch (err) {
      const h = el.querySelector('#hata');
      h.textContent = err.message;
      h.classList.remove('gizli');
      btn.disabled = false;
    }
  };
}
