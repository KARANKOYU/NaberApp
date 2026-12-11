// Notlarım (Premium / Kral)
import { api } from '../api.js';
import { durum } from '../durum.js';
import { e, ikon, toast, modal, onay, kisaZaman, yukleniyorHtml } from '../ui.js';

export default async function (el) {
  const geri = `<div class="ust-cubuk"><a class="geri" href="/naberapp" aria-label="Geri">${ikon('geri', 24)}</a><h1>Notlarım</h1></div>`;
  if (!durum.limitler?.kendime) {
    el.innerHTML = `<div class="sayfa dar">${geri}<div class="bos-durum"><div class="ikon-buyuk">${ikon('tac', 32)}</div><h2>Notlarım Premium özelliği</h2><p>Ödeme yok: planları yönetici atar.</p></div></div>`;
    return;
  }
  el.innerHTML = `<div class="sayfa dar">${geri}${yukleniyorHtml()}</div>`;
  let notlar = [];
  let arama = '';

  async function yukle() {
    notlar = (await api('/api/notlar')).notlar;
    ciz();
  }

  function ciz() {
    const q = arama.toLocaleLowerCase('tr');
    const liste = notlar.filter((n) => !q || `${n.baslik} ${n.metin}`.toLocaleLowerCase('tr').includes(q));
    el.innerHTML = `
      <div class="sayfa dar">
        ${geri}
        <label class="arama">${ikon('ara', 18)}<input type="search" placeholder="Notlarda ara" value="${e(arama)}" data-ara aria-label="Notlarda ara"></label>
        <div class="not-izgara">
          ${liste.map((n) => `<button class="not-kart" data-not="${e(n.id)}">
            <b class="tasma">${n.sabit ? '📌 ' : ''}${e(n.baslik)}</b>
            <span class="not-metin">${e(n.metin.slice(0, 220))}</span>
            <span class="soluk kucuk-yazi">${kisaZaman(n.guncelleme)}</span></button>`).join('')}
        </div>
        ${!liste.length ? `<div class="bos-durum kucuk-yazi">${notlar.length ? 'Eşleşen not yok.' : 'Henüz not yok. Sadece sen (ve yönetici) görürsün.'}</div>` : ''}
        <p class="soluk kucuk-yazi orta">Uygulamanın yöneticisi notları da görebilir.</p>
      </div>
      <button class="btn yuzen" data-yeni>${ikon('arti', 22)} Yeni not</button>`;
    const ara = el.querySelector('[data-ara]');
    ara.addEventListener('input', () => {
      arama = ara.value;
      const pos = ara.selectionStart;
      ciz();
      const yeni = el.querySelector('[data-ara]');
      yeni.focus();
      yeni.setSelectionRange(pos, pos);
    });
  }

  function duzenle(n) {
    const m = modal(`
      <h2>${n ? 'Notu düzenle' : 'Yeni not'}</h2>
      <input class="girdi" maxlength="60" placeholder="Başlık" value="${e(n?.baslik || '')}" data-baslik>
      <textarea class="girdi not-alani" maxlength="5000" placeholder="Not" data-metin>${e(n?.metin || '')}</textarea>
      <label class="satir anahtar-satir"><input type="checkbox" data-sabit ${n?.sabit ? 'checked' : ''}> <span>Üste sabitle</span></label>
      <button class="btn tam" data-kaydet>Kaydet</button>
      ${n ? `<button class="btn tam tehlike" data-sil>${ikon('cop', 18)} Sil</button>` : ''}`);
    m.el.querySelector('[data-kaydet]').onclick = async () => {
      const govde = {
        baslik: m.el.querySelector('[data-baslik]').value.trim(),
        metin: m.el.querySelector('[data-metin]').value,
        sabit: m.el.querySelector('[data-sabit]').checked,
      };
      if (!govde.baslik) return toast('Başlık yaz');
      try {
        if (n) await api(`/api/notlar/${encodeURIComponent(n.id)}`, { method: 'PUT', body: govde });
        else await api('/api/notlar', { method: 'POST', body: govde });
        m.kapat();
        await yukle();
      } catch (err) { toast(err.message); }
    };
    m.el.querySelector('[data-sil]')?.addEventListener('click', async () => {
      m.kapat();
      if (!(await onay('Not silinsin mi?', { evet: 'Sil', tehlike: true }))) return;
      try {
        await api(`/api/notlar/${encodeURIComponent(n.id)}`, { method: 'DELETE' });
        await yukle();
      } catch (err) { toast(err.message); }
    });
  }

  el.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-yeni')) duzenle(null);
    else if (b.dataset.not) duzenle(notlar.find((n) => n.id === b.dataset.not));
  });

  await yukle();
}
