import { api } from '../api.js';
import { e, ikon, toast, avatar, rozet, okIkon, onay } from '../ui.js';
import { durum } from '../durum.js';
import { git, oturumYenile } from '../app.js';
import { SINIRLAR, planBilgi } from '../planlar.js';

export default async function ayarlar(el) {
  const u = durum.ben;
  const p = planBilgi(u.plan);
  const tema = document.documentElement.dataset.tema || 'koyu';
  el.innerHTML = `
  <div class="sayfa dar">
    <div class="ust-cubuk"><a class="geri" href="/" aria-label="Geri">${ikon('geri', 24)}</a><h1>Ayarlar</h1></div>

    <section class="kart satir" style="gap:16px">
      ${avatar(u, 'buyuk')}
      <div class="yigin" style="gap:4px;min-width:0">
        <b style="font-size:20px">${e(u.ad)} ${e(u.soyad)}</b>
        <span class="soluk">@${e(u.kullanici_adi)}</span>
        <span>${rozet(u.plan) || '<span class="soluk kucuk-yazi">Normal plan</span>'} ${u.admin ? '<span class="rozet admin">YÖNETİCİ</span>' : ''}</span>
      </div>
    </section>

    ${u.admin ? `<a class="duz-kart" href="/admin"><span class="ikon-kutu">${ikon('kalkan', 22)}</span><span class="metinler"><b>Admin paneli</b><span>Kullanıcılar, testler, şikayetler, istatistik</span></span>${okIkon()}</a>` : ''}

    <section class="yigin">
      <h2 style="margin:0;font-size:18px">Profil</h2>
      <form class="yigin" id="profil">
        <label class="alan"><span>Ad</span><input class="girdi" name="ad" maxlength="${SINIRLAR.isim}" value="${e(u.ad)}" required></label>
        <label class="alan"><span>Soyad</span><input class="girdi" name="soyad" maxlength="${SINIRLAR.isim}" value="${e(u.soyad)}"></label>
        <p class="soluk kucuk-yazi" style="margin:0">Kullanıcı adını sadece yönetici değiştirebilir.</p>
        <button class="btn orta-boy">Kaydet</button>
      </form>
    </section>

    <section class="yigin">
      <h2 style="margin:0;font-size:18px">Şifre</h2>
      <form class="yigin" id="sifre">
        <label class="alan"><span>Mevcut şifre</span><input class="girdi" name="eski" type="password" autocomplete="current-password" required></label>
        <label class="alan"><span>Yeni şifre (en az 6 karakter)</span><input class="girdi" name="yeni" type="password" autocomplete="new-password" minlength="6" required></label>
        <button class="btn orta-boy ikincil">Şifreyi değiştir</button>
      </form>
    </section>

    <section class="yigin">
      <h2 style="margin:0;font-size:18px">Görünüm</h2>
      <div class="segment" role="group" aria-label="Tema">
        <button aria-pressed="${tema === 'koyu'}" data-tema="koyu">${ikon('ay', 18)} Karanlık</button>
        <button aria-pressed="${tema === 'acik'}" data-tema="acik">${ikon('gunes', 18)} Açık</button>
      </div>
    </section>

    <section class="yigin">
      <h2 style="margin:0;font-size:18px">Planın: ${e(p.ad)}</h2>
      <div class="kart ince yigin kucuk kucuk-yazi">
        <span>Testte en fazla <b>${p.soru}</b> soru · aynı anda <b>${p.aktifTest}</b> aktif test · test süresi <b>${p.maxGun === 30 ? '30 gün' : `${p.maxGun} güne kadar`}</b></span>
        <span>Görsel ekleme: <b>${p.gorsel ? 'var' : 'yok'}</b> · Kendi kapağın: <b>${p.kapak ? 'var' : 'yok'}</b></span>
        <span class="soluk">Ödeme sistemi yok; planı yönetici atar.</span>
      </div>
    </section>

    <section class="yigin">
      <h2 style="margin:0;font-size:18px">Gizlilik</h2>
      <div class="bilgi-kutu"><b>Bu uygulamanın yöneticisi tüm mesajları görebilir.</b> Birebir sohbetler, kendine mesajlar ve notlar dahil.</div>
    </section>

    <button class="btn tam tehlike" id="cikis">${ikon('cikis', 20)} Çıkış yap</button>
  </div>`;

  el.querySelector('#profil').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    try {
      await api('/api/ben', { method: 'PUT', body: { ad: f.get('ad'), soyad: f.get('soyad') } });
      await oturumYenile();
      toast('Kaydedildi');
    } catch (err) { toast(err.message); }
  };
  el.querySelector('#sifre').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    try {
      await api('/api/ben/sifre', { method: 'PUT', body: { eski: f.get('eski'), yeni: f.get('yeni') } });
      ev.target.reset();
      toast('Şifre değişti. Diğer cihazlardan çıkış yapıldı.');
    } catch (err) { toast(err.message); }
  };
  el.querySelector('.segment').onclick = (ev) => {
    const b = ev.target.closest('[data-tema]');
    if (!b) return;
    document.documentElement.dataset.tema = b.dataset.tema;
    localStorage.setItem('tema', b.dataset.tema);
    el.querySelectorAll('[data-tema]').forEach((x) => x.setAttribute('aria-pressed', x === b));
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', b.dataset.tema === 'acik' ? '#F4F5F7' : '#0F1115');
  };
  el.querySelector('#cikis').onclick = async () => {
    if (!(await onay('Çıkış yapılsın mı?', { evet: 'Çıkış yap' }))) return;
    await api('/api/cikis', { method: 'POST' }).catch(() => {});
    durum.ben = null;
    git('/giris', { degistir: true });
  };
}
