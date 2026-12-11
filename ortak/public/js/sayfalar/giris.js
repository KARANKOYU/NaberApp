import { api } from '../api.js';
import { e, ikon } from '../ui.js';
import { oturumYenile, git, bilgilendirmeler, naberBaslat } from '../app.js';

export default async function giris(el) {
  el.innerHTML = `
  <div class="sayfa ic" style="min-height:90dvh;justify-content:center">
    <div class="yigin buyuk">
      <div class="yigin kucuk">
        <img src="/img/ikon.svg" alt="" width="64" height="64" style="border-radius:18px">
        <h1 style="margin:8px 0 0;font-size:32px">Beni Ne Kadar Tanıyorsun?</h1>
        <p class="soluk" style="margin:0">Testler, NaberApp ve çıkartmalar. Hesabını yöneticiden al.</p>
      </div>
      <form class="yigin" id="form" novalidate>
        <label class="alan"><span>Kullanıcı adı</span>
          <input class="girdi" name="kullanici_adi" autocomplete="username" autocapitalize="none" spellcheck="false" required>
        </label>
        <label class="alan"><span>Şifre</span>
          <input class="girdi" name="sifre" type="password" autocomplete="current-password" required>
        </label>
        <div id="hata" class="hata-kutu gizli" role="alert"></div>
        <button class="btn tam buyuk" type="submit">Giriş yap ${ikon('ok', 20)}</button>
      </form>
      <p class="soluk kucuk-yazi orta" style="margin:0">Kayıt yok. Hesap bilgilerini sadece yönetici verir.</p>
    </div>
  </div>`;
  const form = el.querySelector('#form');
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const hataEl = el.querySelector('#hata');
    hataEl.classList.add('gizli');
    const btn = form.querySelector('button');
    btn.disabled = true;
    try {
      const f = new FormData(form);
      await api('/api/giris', { method: 'POST', body: { kullanici_adi: f.get('kullanici_adi'), sifre: f.get('sifre') } });
      await oturumYenile();
      const donus = sessionStorage.getItem('donus') || '/';
      sessionStorage.removeItem('donus');
      await git(donus, { degistir: true });
      bilgilendirmeler();
      naberBaslat();
    } catch (err) {
      hataEl.textContent = err.message;
      hataEl.classList.remove('gizli');
      btn.disabled = false;
    }
  };
  setTimeout(() => form.querySelector('input').focus(), 50);
  void e;
}
