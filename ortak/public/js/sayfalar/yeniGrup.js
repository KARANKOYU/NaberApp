// Yeni grup (Premium / Kral) ve arkadaş seçici
import { api } from '../api.js';
import { durum } from '../durum.js';
import {
  e, ikon, avatar, rozet, toast, modal, premiumKart, resimSikistir, dosyaSec, yukleniyorHtml,
} from '../ui.js';
import { listeYenile, baslat } from '../naber/senkron.js';

// Arkadaş listesinden çoklu seçim (modal). Seçilen id'leri döndürür.
export async function arkadasSecici({ haric = new Set(), baslik = 'Kişi seç' } = {}) {
  const r = await api('/api/arkadaslar');
  const adaylar = r.arkadaslar.filter((a) => !haric.has(a.id));
  return new Promise((coz) => {
    const secili = new Set();
    const m = modal(`
      <h2>${e(baslik)}</h2>
      ${adaylar.length ? `<label class="arama">${ikon('ara', 18)}<input type="search" placeholder="Ara" data-ara aria-label="Ara"></label>
      <div class="yigin kucuk secici-liste" data-liste>
        ${adaylar.map((a) => `<label class="sohbet-satir secilebilir" data-ad="${e(`${a.ad} ${a.soyad} ${a.kullanici_adi}`.toLocaleLowerCase('tr'))}">
          ${avatar(a)}<span class="metinler"><span class="ust"><b>${e(a.ad)} ${e(a.soyad || '')}</b>${rozet(a.plan)}</span><span class="alt soluk">@${e(a.kullanici_adi)}</span></span>
          <input type="checkbox" value="${e(a.id)}" class="secim-kutu"></label>`).join('')}
      </div>
      <p class="soluk kucuk-yazi" style="margin:0">"Beni gruba kim ekleyebilir: Hiç kimse" seçen kişilere davet gider.</p>
      <button class="btn tam" data-tamam disabled>Seç</button>` : '<p class="soluk">Eklenecek arkadaşın yok. Önce NaberApp &gt; Arkadaşlar\'dan kodla arkadaş ekle.</p><button class="btn tam ikincil" data-kapat>Kapat</button>'}`);
    let sonuc = null;
    const btn = m.el.querySelector('[data-tamam]');
    m.el.addEventListener('change', (ev) => {
      if (!ev.target.matches('.secim-kutu')) return;
      if (ev.target.checked) secili.add(ev.target.value); else secili.delete(ev.target.value);
      btn.disabled = !secili.size;
      btn.textContent = secili.size ? `${secili.size} kişi seç` : 'Seç';
    });
    m.el.querySelector('[data-ara]')?.addEventListener('input', (ev) => {
      const q = ev.target.value.trim().toLocaleLowerCase('tr');
      m.el.querySelectorAll('[data-liste] > label').forEach((l) => l.classList.toggle('gizli', !!q && !l.dataset.ad.includes(q)));
    });
    btn?.addEventListener('click', () => { sonuc = [...secili]; m.kapat(); });
    m.el.addEventListener('close', () => coz(sonuc));
  });
}

export default async function (el) {
  await baslat();
  if (!durum.limitler?.grup) {
    el.innerHTML = `<div class="sayfa dar"><div class="ust-cubuk"><a class="geri" href="/naberapp" aria-label="Geri">${ikon('geri', 24)}</a><h1>Yeni grup</h1></div>
      <div class="bos-durum"><div class="ikon-buyuk">${ikon('tac', 32)}</div><h2>Grup kurmak Premium özelliği</h2><p>Ödeme yok: planları yönetici atar.</p></div></div>`;
    return;
  }
  el.innerHTML = `<div class="sayfa dar">${yukleniyorHtml()}</div>`;
  const r = await api('/api/arkadaslar');
  const secili = new Set();
  let fotoBlob = null;
  let fotoUrl = null;
  el.innerHTML = `
    <div class="sayfa dar">
      <div class="ust-cubuk"><a class="geri" href="/naberapp" aria-label="Geri">${ikon('geri', 24)}</a><h1>Yeni grup</h1></div>
      <div class="satir">
        <button class="grup-foto-sec" data-foto aria-label="Grup fotoğrafı seç">${ikon('resim', 26)}</button>
        <label class="alan esnek"><span>Grup adı</span><input class="girdi" maxlength="60" placeholder="Örn. Kankalar" data-ad></label>
      </div>
      <div class="yigin kucuk">
        <div class="satir arali"><h2 class="alt-baslik">Üyeler</h2><span class="soluk" data-sayi>0 seçili</span></div>
        ${r.arkadaslar.length ? `<label class="arama">${ikon('ara', 18)}<input type="search" placeholder="Arkadaş ara" data-ara aria-label="Ara"></label>
        ${r.arkadaslar.map((a) => `<label class="sohbet-satir secilebilir" data-kisi="${e(`${a.ad} ${a.soyad} ${a.kullanici_adi}`.toLocaleLowerCase('tr'))}">
          ${avatar(a)}<span class="metinler"><span class="ust"><b>${e(a.ad)} ${e(a.soyad || '')}</b>${rozet(a.plan)}</span><span class="alt soluk">@${e(a.kullanici_adi)}</span></span>
          <input type="checkbox" value="${e(a.id)}" class="secim-kutu"></label>`).join('')}` : '<p class="soluk">Henüz arkadaşın yok. Grubu kendin kurup sonra üye ekleyebilirsin.</p>'}
      </div>
      <p class="soluk kucuk-yazi" style="margin:0">"Beni gruba kim ekleyebilir: Hiç kimse" seçen kişilere davet gider; kabul edince gruba katılırlar.</p>
      <button class="btn tam" data-olustur>${ikon('grup', 20)} Grubu kur</button>
    </div>`;

  el.addEventListener('change', (ev) => {
    if (!ev.target.matches('.secim-kutu')) return;
    if (ev.target.checked) secili.add(ev.target.value); else secili.delete(ev.target.value);
    el.querySelector('[data-sayi]').textContent = `${secili.size} seçili`;
  });
  el.querySelector('[data-ara]')?.addEventListener('input', (ev) => {
    const q = ev.target.value.trim().toLocaleLowerCase('tr');
    el.querySelectorAll('[data-kisi]').forEach((l) => l.classList.toggle('gizli', !!q && !l.dataset.kisi.includes(q)));
  });
  el.querySelector('[data-foto]').addEventListener('click', async (ev) => {
    const f = await dosyaSec('image/*');
    if (!f) return;
    try {
      fotoBlob = await resimSikistir(f, { maxKenar: 512, kalite: 0.8, hedefBayt: 150 * 1024 });
      if (fotoUrl) URL.revokeObjectURL(fotoUrl);
      fotoUrl = URL.createObjectURL(fotoBlob);
      ev.currentTarget.innerHTML = `<img src="${fotoUrl}" alt="">`;
    } catch (err) { toast(err.message); }
  });
  el.querySelector('[data-olustur]').addEventListener('click', async (ev) => {
    const ad = el.querySelector('[data-ad]').value.trim();
    if (!ad) return toast('Grup adını yaz');
    const b = ev.currentTarget;
    b.disabled = true;
    try {
      let foto_id = null;
      if (fotoBlob) foto_id = (await api('/api/dosya?tip=grup', { method: 'POST', ham: fotoBlob })).id;
      const g = await api('/api/gruplar', { method: 'POST', body: { ad, uyeler: [...secili], foto_id } });
      if (g.davet) toast(`${g.davet} kişiye davet gönderildi`);
      await listeYenile().catch(() => {});
      window.git(`/naberapp/s/${g.id}`, { degistir: true });
    } catch (err) {
      if (err.veri?.premium) premiumKart('Grup kurmak');
      else toast(err.message);
      b.disabled = false;
    }
  });
  return () => { if (fotoUrl) URL.revokeObjectURL(fotoUrl); };
}
