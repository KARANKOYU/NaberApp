import { api } from '../api.js';
import {
  e, ikon, toast, avatar, rozet, okIkon, onay, boyutYaz, kopyala, temaUygula, YAZI_BOYUTLARI, yaziBoyutuAl, yaziBoyutuUygula,
} from '../ui.js';
import { durum } from '../durum.js';
import { git, oturumYenile } from '../app.js';
import { durdur } from '../naber/senkron.js';
import * as depo from '../naber/depo.js';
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
      <div class="kart ince satir arali" id="arkadas-kodu">
        <div><div class="soluk kucuk-yazi">Arkadaş kodun</div><div class="kod-buyuk" data-kod>${e(u.arkadas_kodu || '')}</div></div>
        <div class="satir" style="gap:8px">
          <button class="ikon-btn" data-kod-kopyala aria-label="Kodu kopyala">${ikon('kopyala', 20)}</button>
          <button class="btn kucuk ikincil" data-kod-yenile>Yenile</button>
        </div>
      </div>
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
      <div class="segment" role="group" aria-label="Tema" id="tema-sec">
        <button aria-pressed="${tema === 'koyu'}" data-tema="koyu">${ikon('ay', 18)} Karanlık</button>
        <button aria-pressed="${tema === 'acik'}" data-tema="acik">${ikon('gunes', 18)} Açık</button>
      </div>
      <span class="soluk kucuk-yazi">Mesaj yazı boyutu</span>
      <div class="segment" role="group" aria-label="Mesaj yazı boyutu" id="yazi-sec">
        ${Object.entries(YAZI_BOYUTLARI).map(([k, ad]) => `<button aria-pressed="${yaziBoyutuAl() === k}" data-yazi="${k}">${ad}</button>`).join('')}
      </div>
      <div class="yazi-onizleme"><div class="balon o">Naber? Yazılar bu boyutta görünecek.</div><div class="balon ben">İyi, sen? 👍</div></div>
    </section>

    <section class="yigin">
      <h2 style="margin:0;font-size:18px">Planın: ${e(p.ad)}</h2>
      <div class="kart ince yigin kucuk kucuk-yazi">
        <span>Testte en fazla <b>${p.soru}</b> soru · aynı anda <b>${p.aktifTest}</b> aktif test · test süresi <b>${p.maxGun === 30 ? '30 gün' : `${p.maxGun} güne kadar`}</b></span>
        <span>Görsel ekleme: <b>${p.gorsel ? 'var' : 'yok'}</b> · Kendi kapağın: <b>${p.kapak ? 'var' : 'yok'}</b></span>
        <span>Sesli mesaj <b>${p.sesSure / 60} dakikaya</b> kadar · Yazıya çevir günde <b>${p.ceviri}</b> · Kumru sesli sohbet günde <b>${p.kumruSes}</b> soru</span>
        <span class="soluk">Ödeme sistemi yok; planı yönetici atar.</span>
      </div>
    </section>

    <section class="yigin" id="gizlilik">
      <h2 style="margin:0;font-size:18px">Gizlilik</h2>
      <div class="bilgi-kutu"><b>Bu uygulamanın yöneticisi tüm mesajları görebilir.</b> Birebir sohbetler, kendine mesajlar ve notlar dahil.</div>
      <label class="anahtar-kart">
        <span class="esnek"><b>Son görülme ve çevrimiçi</b><br><span class="soluk kucuk-yazi">Kapatırsan sen de başkalarınınkini göremezsin.</span></span>
        <input type="checkbox" class="anahtar" data-gizlilik="son_gorulme_gizli" ${u.son_gorulme_gizli ? '' : 'checked'}>
      </label>
      <label class="anahtar-kart">
        <span class="esnek"><b>Okundu bilgisi</b><br><span class="soluk kucuk-yazi">Kapatırsan sen de başkalarının okuduğunu göremezsin.</span></span>
        <input type="checkbox" class="anahtar" data-gizlilik="okundu_kapali" ${u.okundu_kapali ? '' : 'checked'}>
      </label>
      <div class="kart ince yigin kucuk">
        <b>Beni gruba kim ekleyebilir?</b>
        <div class="segment" data-gruba>
          <button aria-pressed="${u.gruba_ekleme !== 'kimse'}" data-v="arkadaslar">Arkadaşlarım</button>
          <button aria-pressed="${u.gruba_ekleme === 'kimse'}" data-v="kimse">Hiç kimse</button>
        </div>
        <span class="soluk kucuk-yazi">"Hiç kimse" seçersen gruplara davet gelir; kabul edersen katılırsın.</span>
      </div>
      <div class="kart ince yigin kucuk" data-engellenenler><b>Engellenenler</b><span class="soluk kucuk-yazi">Yükleniyor…</span></div>
    </section>

    <section class="yigin" id="depolama">
      <h2 style="margin:0;font-size:18px">Bu cihazdaki depolama</h2>
      <div class="kart ince yigin kucuk">
        <div class="satir arali"><b>NaberApp medyası</b><span data-medya-kullanim class="soluk">…</span></div>
        <div class="kota-cubuk"><div data-medya-cubuk style="width:0"></div></div>
        <span class="soluk kucuk-yazi">Fotoğraf ve dosyalar sunucuda 30 gün tutulur; sonra sadece bu cihazda kalır. Sınır dolunca en eski açılanlar bu cihazdan silinir.</span>
        <div class="segment" data-medya-sinir>${depo.MEDYA_SINIRLARI.map((mb) => `<button aria-pressed="false" data-mb="${mb}">${mb >= 1024 ? '1 GB' : `${mb} MB`}</button>`).join('')}</div>
        <span class="soluk kucuk-yazi" data-kalici></span>
        <button class="btn kucuk ikincil" data-medya-temizle>${ikon('cop', 16)} Bu cihazdaki medyayı temizle</button>
      </div>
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
  el.querySelector('#tema-sec').onclick = (ev) => {
    const b = ev.target.closest('[data-tema]');
    if (!b) return;
    temaUygula(b.dataset.tema);
    el.querySelectorAll('[data-tema]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  };
  el.querySelector('#yazi-sec').onclick = (ev) => {
    const b = ev.target.closest('[data-yazi]');
    if (!b) return;
    yaziBoyutuUygula(b.dataset.yazi);
    el.querySelectorAll('[data-yazi]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  };
  el.querySelector('#arkadas-kodu').onclick = async (ev) => {
    if (ev.target.closest('[data-kod-kopyala]')) return kopyala(durum.ben.arkadas_kodu, 'Kod kopyalandı');
    if (!ev.target.closest('[data-kod-yenile]')) return;
    if (!(await onay('Kodun yenilensin mi? Eski kod artık çalışmaz; mevcut arkadaşların etkilenmez.', { evet: 'Yenile' }))) return;
    try {
      const r = await api('/api/ben/kod-yenile', { method: 'POST' });
      durum.ben.arkadas_kodu = r.arkadas_kodu;
      el.querySelector('[data-kod]').textContent = r.arkadas_kodu;
      toast('Yeni kodun hazır');
    } catch (err) { toast(err.message); }
  };
  el.querySelector('#cikis').onclick = async () => {
    if (!(await onay('Çıkış yapılsın mı? Bu cihazdaki NaberApp mesajları ve medyası da silinir.', { evet: 'Çıkış yap' }))) return;
    await api('/api/cikis', { method: 'POST' }).catch(() => {});
    durdur();
    await depo.depoSil(u.id);
    durum.ben = null;
    git('/giris', { degistir: true });
  };

  // ----- Gizlilik -----
  el.querySelectorAll('[data-gizlilik]').forEach((g) => {
    g.onchange = async () => {
      const alan = g.dataset.gizlilik;
      const deger = !g.checked; // anahtar "açık" = gizli değil
      try {
        await api('/api/ben/gizlilik', { method: 'PUT', body: { [alan]: deger } });
        u[alan] = deger;
        toast('Kaydedildi');
      } catch (err) { g.checked = !g.checked; toast(err.message); }
    };
  });
  el.querySelector('[data-gruba]').onclick = async (ev) => {
    const b = ev.target.closest('[data-v]');
    if (!b) return;
    try {
      await api('/api/ben/gizlilik', { method: 'PUT', body: { gruba_ekleme: b.dataset.v } });
      u.gruba_ekleme = b.dataset.v;
      el.querySelectorAll('[data-gruba] button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      toast('Kaydedildi');
    } catch (err) { toast(err.message); }
  };
  const engelCiz = async () => {
    const kutu = el.querySelector('[data-engellenenler]');
    try {
      const r = await api('/api/arkadaslar');
      kutu.innerHTML = `<b>Engellenenler</b>${r.engellenenler.length ? r.engellenenler.map((k) => `
        <div class="satir arali"><span class="satir">${avatar(k, 'mini')} ${e(k.ad)} ${e(k.soyad || '')}</span>
        <button class="btn kucuk ikincil" data-engel-kaldir="${e(k.id)}">Kaldır</button></div>`).join('') : '<span class="soluk kucuk-yazi">Kimseyi engellemedin.</span>'}`;
    } catch { kutu.innerHTML = '<b>Engellenenler</b><span class="soluk kucuk-yazi">Yüklenemedi.</span>'; }
  };
  el.querySelector('[data-engellenenler]').onclick = async (ev) => {
    const b = ev.target.closest('[data-engel-kaldir]');
    if (!b) return;
    try {
      await api(`/api/engel/${encodeURIComponent(b.dataset.engelKaldir)}`, { method: 'DELETE' });
      toast('Engel kaldırıldı');
      engelCiz();
    } catch (err) { toast(err.message); }
  };
  engelCiz();

  // ----- Depolama -----
  const depoCiz = async () => {
    try { await depo.depoAc(u.id); } catch { /* */ }
    const k = await depo.medyaKullanim().catch(() => ({ bayt: 0, adet: 0 }));
    const sinir = depo.medyaSiniri();
    el.querySelector('[data-medya-kullanim]').textContent = `${boyutYaz(k.bayt)} / ${boyutYaz(sinir)} · ${k.adet} dosya`;
    el.querySelector('[data-medya-cubuk]').style.width = `${Math.min(100, (k.bayt / sinir) * 100)}%`;
    el.querySelectorAll('[data-mb]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.mb) * 1024 * 1024 === sinir)));
    el.querySelector('[data-kalici]').textContent = (await depo.kaliciMi())
      ? 'Kalıcı depolama açık: tarayıcı bu verileri kendiliğinden silmez.'
      : 'Kalıcı depolama izni yok: tarayıcı yer açmak için bu verileri silebilir.';
  };
  el.querySelector('[data-medya-sinir]').onclick = async (ev) => {
    const b = ev.target.closest('[data-mb]');
    if (!b) return;
    await depo.medyaSiniriAyarla(Number(b.dataset.mb));
    depoCiz();
  };
  el.querySelector('[data-medya-temizle]').onclick = async () => {
    if (!(await onay('Bu cihazdaki NaberApp medyası silinsin mi? 30 günden eski fotoğraflar tekrar indirilemez.', { evet: 'Temizle', tehlike: true }))) return;
    await depo.medyaTemizle({ hepsi: true });
    toast('Temizlendi');
    depoCiz();
  };
  depoCiz();
  if (location.hash) el.querySelector(location.hash)?.scrollIntoView();
}
