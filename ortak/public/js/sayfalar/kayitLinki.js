// /k/<token>: yöneticinin paylaştığı kayıt linki. Linke basan kişi kendi hesabını açar.
import { api } from '../api.js';
import { e, ikon, yukleniyorHtml } from '../ui.js';
import { durum } from '../durum.js';
import { durdur } from '../naber/senkron.js';
import * as depo from '../naber/depo.js';
import { SINIRLAR } from '../planlar.js';

export default async function kayitLinki(el, { param }) {
  const token = param[0];
  const kabuk = (ic) => `<div class="sayfa ic" style="min-height:90dvh;justify-content:center"><div class="yigin buyuk">${ic}</div></div>`;
  el.innerHTML = kabuk(yukleniyorHtml());

  let r;
  try {
    r = await api(`/api/kayit-linki/${encodeURIComponent(token)}`);
  } catch (err) {
    el.innerHTML = kabuk(`
      <h1 style="margin:0;font-size:24px">Link çalışmıyor</h1>
      <p class="soluk" style="margin:0">${e(err.message)}.</p>
      <a class="btn tam ikincil" href="/giris">Hesabın varsa giriş yap</a>`);
    return;
  }

  el.innerHTML = kabuk(`
    <div class="yigin kucuk">
      <img src="/img/ikon.svg" alt="" width="64" height="64" style="border-radius:18px">
      <h1 style="margin:8px 0 0;font-size:28px">Kendi hesabını aç</h1>
      <p class="soluk" style="margin:0">Arkadaş grubuna davet edildin. Kullanıcı adın ve şifren sende kalır.</p>
    </div>
    ${r.ben ? `<div class="hata-kutu">Şu an bu cihazda @${e(r.ben.kullanici_adi)} olarak girişlisin. Yeni hesap açarsan bu cihazda yeni hesaba geçilir.</div>` : ''}
    <form class="yigin" id="form" novalidate>
      <label class="alan"><span>Ad</span>
        <input class="girdi" name="ad" maxlength="${SINIRLAR.isim}" autocomplete="given-name" required></label>
      <label class="alan"><span>Soyad (isteğe bağlı)</span>
        <input class="girdi" name="soyad" maxlength="${SINIRLAR.isim}" autocomplete="family-name"></label>
      <label class="alan"><span>Kullanıcı adı (3-20 harf: a-z, 0-9, _ .)</span>
        <input class="girdi" name="kullanici_adi" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20" required></label>
      <label class="alan"><span>Şifre (en az 6 karakter)</span>
        <input class="girdi" name="sifre" type="password" autocomplete="new-password" minlength="6" required></label>
      <div id="hata" class="hata-kutu gizli" role="alert"></div>
      <button class="btn tam buyuk" type="submit">Hesabımı aç ${ikon('ok', 20)}</button>
    </form>
    <a class="soluk" href="/giris" style="text-align:center">Hesabın var mı? Giriş yap</a>`);

  const form = el.querySelector('#form');
  // Kullanıcı adını yazarken küçük harfe çevir, Türkçe harfleri uyar
  form.kullanici_adi.addEventListener('input', (ev) => {
    const t = ev.target;
    const yeni = t.value.toLocaleLowerCase('tr').replace(/\s/g, '');
    if (yeni !== t.value) t.value = yeni;
  });
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const hataEl = el.querySelector('#hata');
    hataEl.classList.add('gizli');
    const f = new FormData(form);
    const goster = (m) => { hataEl.textContent = m; hataEl.classList.remove('gizli'); };
    if (!String(f.get('ad')).trim()) return goster('Adını yaz');
    if (!/^[a-z0-9_.]{3,20}$/.test(f.get('kullanici_adi'))) return goster('Kullanıcı adı 3-20 karakter olmalı; sadece a-z, 0-9, _ ve . (Türkçe harf ve boşluk olmaz)');
    if (String(f.get('sifre')).length < 6) return goster('Şifre en az 6 karakter olmalı');
    const btn = form.querySelector('button');
    btn.disabled = true;
    try {
      const s = await api(`/api/kayit-linki/${encodeURIComponent(token)}`, {
        method: 'POST',
        body: { ad: f.get('ad'), soyad: f.get('soyad'), kullanici_adi: f.get('kullanici_adi'), sifre: f.get('sifre') },
      });
      // Başka hesaptan geçildiyse eski hesabın bu cihazdaki mesajları silinir (Çıkış yap'taki gibi)
      if (durum.ben && durum.ben.id !== s.user.id) {
        durdur();
        await depo.depoSil(durum.ben.id).catch(() => {});
      }
      location.replace('/');
    } catch (err) {
      goster(err.message);
      btn.disabled = false;
    }
  };
}
