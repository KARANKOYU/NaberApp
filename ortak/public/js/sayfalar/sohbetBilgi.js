// Sohbet bilgisi: üyeler, roller, sessize alma, kaybolan mesajlar, grup ayarları, engelleme.
import { api } from '../api.js';
import { durum } from '../durum.js';
import {
  e, ikon, avatar, rozet, toast, modal, onay, premiumKart, resimSikistir, dosyaSec, yukleniyorHtml,
} from '../ui.js';
import { baslat, listeYenile, sb } from '../naber/senkron.js';
import { sohbetAvatar, durumYazisi, mesajOzeti } from '../naber/gorunum.js';
import { sikayetModal } from './test.js';
import { arkadasSecici } from './yeniGrup.js';
import { sohbetSilYerel } from '../naber/depo.js';

const ROL_AD = { baskan: 'Başkan', yardimci: 'Yardımcı', uye: '' };

export default async function (el, { param }) {
  const chatId = param[0];
  const ben = durum.ben;
  await baslat();
  el.innerHTML = `<div class="sayfa dar">${yukleniyorHtml()}</div>`;
  let d;

  async function yukle() {
    d = await api(`/api/sohbetler/${encodeURIComponent(chatId)}`);
    ciz();
  }

  function ciz() {
    const p = durum.limitler || {};
    const yonetici = d.rol === 'baskan' || d.rol === 'yardimci';
    const ayarYetkisi = d.tip === 'genel' ? ben.admin : d.tip === 'grup' ? yonetici : true;
    const now = Date.now();
    const sessiz = d.sessiz_bitis > now;
    const sessizSecim = !sessiz ? 'kapat' : d.sessiz_bitis > now + 400 * 864e5 ? 'hep' : d.sessiz_bitis - now > 864e5 ? '1h' : '8s';
    const ad = d.tip === 'genel' ? 'Genel sohbet' : d.ad;
    const k = d.karsi;
    el.innerHTML = `
      <div class="sayfa dar">
        <div class="ust-cubuk"><a class="geri" href="/naberapp/s/${encodeURIComponent(chatId)}" aria-label="Geri">${ikon('geri', 24)}</a><h1>Bilgi</h1></div>
        <div class="bilgi-bas">
          ${d.tip === 'kendime' ? avatar(ben, 'buyuk') : sohbetAvatar({ ...d, karsi: k }, 'buyuk')}
          <h2>${e(ad)} ${k ? rozet(k.plan) : ''}</h2>
          <span class="soluk">${k ? e(durumYazisi(k.durum) || '@' + k.kullanici_adi) : d.tip === 'kendime' ? 'Kendime mesajlar' : `${d.uyeler.length} üye`}</span>
          ${d.tip === 'grup' && yonetici ? `<div class="satir"><button class="btn kucuk ikincil" data-x="ad">${ikon('kalem', 16)} Adı değiştir</button>
            <button class="btn kucuk ikincil" data-x="foto">${ikon('resim', 16)} Fotoğraf${p.grup ? '' : ' <span class="rozet premium">PREMIUM</span>'}</button></div>` : ''}
        </div>

        ${d.tip !== 'kendime' ? `
        <div class="kart ince yigin">
          <b>${ikon('ses', 18)} Sessize al</b>
          <div class="segment" data-sessiz>
            ${[['kapat', 'Kapalı'], ['8s', '8 saat'], ['1h', '1 hafta'], ['hep', 'Her zaman']].map(([v, a]) => `<button aria-pressed="${sessizSecim === v}" data-v="${v}">${a}</button>`).join('')}
          </div>
          ${sessiz && sessizSecim !== 'hep' ? `<span class="soluk kucuk-yazi">${new Date(d.sessiz_bitis).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} tarihine kadar</span>` : ''}
        </div>` : ''}

        <div class="kart ince yigin">
          <b>${ikon('saat', 18)} Kaybolan mesajlar</b>
          <span class="soluk kucuk-yazi">Açıkken yeni mesajlar seçilen süre sonunda herkesten silinir.${d.tip === 'grup' && !yonetici ? ' Sadece başkan ve yardımcılar değiştirebilir.' : ''}</span>
          <div class="segment" data-sureli>
            ${[[0, 'Kapalı'], [86400, '24 saat'], [604800, '7 gün']].map(([v, a]) => `<button aria-pressed="${d.sureli_sn === v}" data-v="${v}" ${ayarYetkisi ? '' : 'disabled'}>${a}</button>`).join('')}
          </div>
        </div>

        ${d.sabit ? `<div class="kart ince yigin"><b>📌 Sabit mesaj</b><span class="tasma">${e(mesajOzeti(d.sabit))}</span>
          ${ayarYetkisi && p.sabitleme ? '<button class="btn kucuk ikincil" data-x="sabit-kaldir">Sabitlemeyi kaldır</button>' : ''}</div>` : ''}

        ${d.tip === 'grup' || d.tip === 'genel' ? `
        <div class="yigin kucuk">
          <div class="satir arali"><h2 class="alt-baslik">Üyeler <span class="soluk">${d.uyeler.length}</span></h2>
            ${d.tip === 'grup' && yonetici ? `<button class="btn kucuk" data-x="ekle">${ikon('arti', 16)} Ekle</button>` : ''}</div>
          ${d.uyeler.map((u) => `
            <button class="sohbet-satir" data-uye="${e(u.id)}">
              <span class="avatar-kap">${avatar(u)}${u.durum?.cevrimici ? '<span class="cevrimici-nokta"></span>' : ''}</span>
              <span class="metinler"><span class="ust"><b class="tasma">${u.id === ben.id ? 'Sen' : e(`${u.ad} ${u.soyad || ''}`)}</b>${rozet(u.plan)}
                ${ROL_AD[u.rol] ? `<span class="rol-rozet ${u.rol}">${ROL_AD[u.rol]}</span>` : ''}</span>
                <span class="alt"><span class="tasma">${e(durumYazisi(u.durum) || '@' + u.kullanici_adi)}</span></span></span>
            </button>`).join('')}
          ${d.davetliler?.length ? `<h2 class="alt-baslik" style="margin-top:12px">Davet bekleyenler</h2>
            ${d.davetliler.map((u) => `<div class="sohbet-satir">${avatar(u)}<span class="metinler"><span class="ust"><b>${e(u.ad)}</b></span><span class="alt soluk">Daveti kabul etmesi bekleniyor</span></span></div>`).join('')}` : ''}
        </div>` : ''}

        <div class="yigin">
          ${k ? `
            <button class="btn tam ikincil" data-x="engel">${k.engelli ? 'Engeli kaldır' : `${ikon('kilit', 18)} Engelle`}</button>
            ${k.arkadas ? `<button class="btn tam ikincil" data-x="arkadas-cikar">Arkadaşlıktan çıkar</button>` : ''}
            <button class="btn tam tehlike" data-x="sikayet-kisi">${ikon('bayrak', 18)} Şikayet et</button>` : ''}
          ${d.tip === 'grup' ? `<button class="btn tam tehlike" data-x="ayril">${ikon('cikis', 18)} Gruptan ayrıl</button>` : ''}
          ${d.tip === 'grup' && d.rol === 'baskan' ? `<button class="btn tam tehlike" data-x="grup-sil">${ikon('cop', 18)} Grubu sil</button>` : ''}
        </div>
        <p class="soluk kucuk-yazi orta">Uygulamanın yöneticisi tüm mesajları görebilir.</p>
      </div>`;
  }

  async function islem(f, basari) {
    try {
      await f();
      if (basari) toast(basari);
      await yukle();
      listeYenile().catch(() => {});
    } catch (err) {
      if (err.veri?.premium) premiumKart(err.message.replace(/ (Premium|Kral) özelliği$/, ''));
      else toast(err.message);
    }
  }

  function uyeMenu(u) {
    if (u.id === ben.id) return;
    const benimRol = d.rol;
    const p = durum.limitler || {};
    const sec = [];
    if (u.arkadas) sec.push(['mesaj', 'Mesaj gönder', ikon('sohbet', 18)]);
    else if (d.tip === 'grup' && !u.engelli) sec.push(['istek', 'Arkadaşlık isteği gönder', ikon('arti', 18)]);
    if (d.tip === 'grup' && benimRol === 'baskan') {
      if (u.rol !== 'yardimci') sec.push(['yardimci', 'Yardımcı yap', ikon('yildiz', 18), !p.yardimci]);
      if (u.rol === 'yardimci') sec.push(['uye', 'Yardımcılıktan al', ikon('kullanici', 18)]);
      sec.push(['baskan', 'Başkanlığı devret', ikon('tac', 18)]);
    }
    if (d.tip === 'grup' && (benimRol === 'baskan' || (benimRol === 'yardimci' && u.rol === 'uye'))) sec.push(['cikar', 'Gruptan çıkar', ikon('cikis', 18)]);
    sec.push(['sikayet', 'Şikayet et', ikon('bayrak', 18)]);
    const m = modal(`
      <div class="satir">${avatar(u, 'orta')}<div><b>${e(u.ad)} ${e(u.soyad || '')}</b> ${rozet(u.plan)}<br><span class="soluk">@${e(u.kullanici_adi)}</span></div></div>
      <div class="menu-liste">${sec.map(([k, ad, ik, prem]) => `<button class="menu-oge ${k === 'cikar' ? 'tehlike-yazi' : ''}" data-x="${k}"><span class="menu-ikon">${ik}</span>${ad}${prem ? ' <span class="rozet kral">KRAL</span>' : ''}</button>`).join('')}</div>`);
    m.el.addEventListener('click', async (ev) => {
      const x = ev.target.closest('[data-x]')?.dataset.x;
      if (!x) return;
      m.kapat();
      if (x === 'mesaj') {
        try {
          const r = await api('/api/sohbetler/birebir', { method: 'POST', body: { user_id: u.id } });
          window.git(`/naberapp/s/${r.id}`);
        } catch (err) { toast(err.message); }
      } else if (x === 'istek') {
        try {
          const r = await api('/api/arkadaslar/istek', { method: 'POST', body: { user_id: u.id } });
          toast(r.arkadas ? `${r.ad} ile artık arkadaşsınız` : `${r.ad} kişisine istek gönderildi`);
          if (r.arkadas) await yukle();
        } catch (err) { toast(err.message); }
      } else if (x === 'yardimci' || x === 'uye') {
        if (x === 'yardimci' && !p.yardimci) return premiumKart('Yardımcı atamak (Kral)');
        islem(() => api(`/api/sohbetler/${encodeURIComponent(chatId)}/uyeler/${encodeURIComponent(u.id)}`, { method: 'PUT', body: { rol: x } }));
      } else if (x === 'baskan') {
        if (!(await onay(`Başkanlık ${u.ad} kişisine devredilsin mi? Sen üye olursun.`, { evet: 'Devret' }))) return;
        islem(() => api(`/api/sohbetler/${encodeURIComponent(chatId)}/uyeler/${encodeURIComponent(u.id)}`, { method: 'PUT', body: { rol: 'baskan' } }), 'Başkanlık devredildi');
      } else if (x === 'cikar') {
        if (!(await onay(`${u.ad} gruptan çıkarılsın mı?`, { evet: 'Çıkar', tehlike: true }))) return;
        islem(() => api(`/api/sohbetler/${encodeURIComponent(chatId)}/uyeler/${encodeURIComponent(u.id)}`, { method: 'DELETE' }), 'Çıkarıldı');
      } else if (x === 'sikayet') {
        sikayetModal('kullanici', u.id);
      }
    });
  }

  el.addEventListener('click', async (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    const yol = `/api/sohbetler/${encodeURIComponent(chatId)}`;
    if (b.closest('[data-sessiz]') && b.dataset.v) {
      return islem(() => api(`${yol}/sessiz`, { method: 'PUT', body: { sure: b.dataset.v } }), b.dataset.v === 'kapat' ? 'Bildirimler açık' : 'Sessize alındı');
    }
    if (b.closest('[data-sureli]') && b.dataset.v !== undefined) {
      return islem(() => api(yol, { method: 'PUT', body: { sureli_sn: Number(b.dataset.v) } }), 'Kaydedildi');
    }
    if (b.dataset.uye) return uyeMenu(d.uyeler.find((u) => u.id === b.dataset.uye));
    const x = b.dataset.x;
    if (x === 'ad') {
      const m = modal(`<h2>Grup adı</h2><input class="girdi" maxlength="60" value="${e(d.ad)}" data-ad><button class="btn tam" data-kaydet>Kaydet</button>`);
      m.el.querySelector('[data-kaydet]').onclick = () => {
        const ad = m.el.querySelector('[data-ad]').value.trim();
        if (!ad) return;
        m.kapat();
        islem(() => api(yol, { method: 'PUT', body: { ad } }), 'Kaydedildi');
      };
    } else if (x === 'foto') {
      if (!durum.limitler?.grup) return premiumKart('Grup fotoğrafı');
      const f = await dosyaSec('image/*');
      if (!f) return;
      try {
        const blob = await resimSikistir(f, { maxKenar: 512, kalite: 0.8, hedefBayt: 150 * 1024 });
        const up = await api('/api/dosya?tip=grup', { method: 'POST', ham: blob });
        islem(() => api(yol, { method: 'PUT', body: { foto_id: up.id } }), 'Fotoğraf değişti');
      } catch (err) { toast(err.message); }
    } else if (x === 'ekle') {
      const secilen = await arkadasSecici({ haric: new Set(d.uyeler.map((u) => u.id)), baslik: 'Üye ekle' });
      if (!secilen || (!secilen.ids.length && !secilen.kodlar.length)) return;
      try {
        const r = await api(`${yol}/uyeler`, { method: 'POST', body: { user_ids: secilen.ids, kodlar: secilen.kodlar } });
        toast(`${r.eklenen} kişi eklendi${r.davet ? `, ${r.davet} kişiye davet gitti` : ''}`);
        await yukle();
      } catch (err) { toast(err.message); }
    } else if (x === 'sabit-kaldir') {
      islem(() => api(`${yol}/sabit`, { method: 'PUT', body: { mesaj_id: null } }), 'Kaldırıldı');
    } else if (x === 'engel') {
      const k = d.karsi;
      if (k.engelli) {
        islem(() => api(`/api/engel/${encodeURIComponent(k.id)}`, { method: 'DELETE' }), 'Engel kaldırıldı');
      } else {
        if (!(await onay(`${k.ad} engellensin mi? Sana mesaj ve istek gönderemez, son görülmeni göremez.`, { evet: 'Engelle', tehlike: true }))) return;
        islem(() => api('/api/engel', { method: 'POST', body: { user_id: k.id } }), 'Engellendi');
      }
    } else if (x === 'arkadas-cikar') {
      const k = d.karsi;
      if (!(await onay(`${k.ad} arkadaşlıktan çıkarılsın mı?`, { evet: 'Çıkar', tehlike: true }))) return;
      islem(() => api(`/api/arkadaslar/${encodeURIComponent(k.id)}`, { method: 'DELETE' }), 'Arkadaşlıktan çıkarıldı');
    } else if (x === 'sikayet-kisi') {
      sikayetModal('kullanici', d.karsi.id);
    } else if (x === 'ayril') {
      if (!(await onay('Gruptan ayrılmak istiyor musun?', { evet: 'Ayrıl', tehlike: true }))) return;
      try {
        await api(`${yol}/uyeler/${encodeURIComponent(ben.id)}`, { method: 'DELETE' });
        sb.sohbetler.delete(chatId);
        await sohbetSilYerel(chatId).catch(() => {});
        listeYenile().catch(() => {});
        window.git('/naberapp', { degistir: true });
      } catch (err) { toast(err.message); }
    } else if (x === 'grup-sil') {
      if (!(await onay('Grup herkes için silinsin mi? Bu geri alınamaz.', { evet: 'Grubu sil', tehlike: true }))) return;
      try {
        await api(yol, { method: 'DELETE' });
        sb.sohbetler.delete(chatId);
        await sohbetSilYerel(chatId).catch(() => {});
        listeYenile().catch(() => {});
        window.git('/naberapp', { degistir: true });
      } catch (err) { toast(err.message); }
    }
  });

  try {
    await yukle();
  } catch (err) {
    el.innerHTML = `<div class="sayfa ic"><div class="bos-durum"><h2>Sohbet bulunamadı</h2><a class="btn" href="/naberapp">NaberApp'e dön</a></div></div>`;
  }
}
