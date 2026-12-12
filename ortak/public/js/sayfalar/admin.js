// Admin paneli
import { api } from '../api.js';
import {
  e, ikon, toast, modal, onay, avatar, rozet, tarih, kalanGun, boyutYaz, kopyala, yukleniyorHtml,
} from '../ui.js';
import { durum } from '../durum.js';
import { git } from '../app.js';
import { PLANLAR, SORU_TIPLERI, SINIRLAR } from '../planlar.js';
import { cevaplarHtml } from './test.js';

const BOLUMLER = [
  ['kullanicilar', 'Kullanıcılar'],
  ['testler', 'Testler'],
  ['hazir', 'Hazır sorular'],
  ['sikayetler', 'Şikayetler'],
  ['sohbetler', 'Sohbetler'],
  ['istatistik', 'İstatistik'],
];

function rastgeleSifre() {
  const a = 'abcdefghjkmnpqrstuvwxyz23456789';
  const b = crypto.getRandomValues(new Uint8Array(8));
  return [...b].map((x) => a[x % a.length]).join('');
}

const planSecici = (secili, ad = 'plan') => `
  <select class="secim" name="${ad}">${Object.entries(PLANLAR).map(([k, p]) => `<option value="${k}" ${k === secili ? 'selected' : ''}>${p.ad}</option>`).join('')}</select>`;

export default async function admin(el, { sorgu }) {
  if (!durum.ben.admin) { el.innerHTML = '<div class="sayfa ic"><div class="hata-kutu">Bu sayfa sadece yönetici için.</div></div>'; return; }
  const bolum = BOLUMLER.some((b) => b[0] === sorgu.get('b')) ? sorgu.get('b') : 'kullanicilar';
  el.innerHTML = `
  <div class="sayfa dar">
    <div class="ust-cubuk"><a class="geri" href="/ayarlar" aria-label="Geri">${ikon('geri', 24)}</a><h1>Admin paneli</h1></div>
    <div class="sekmeler" role="tablist">
      ${BOLUMLER.map(([k, ad]) => `<a class="sekme" role="tab" aria-selected="${k === bolum}" href="/admin?b=${k}" style="text-decoration:none">${ad}</a>`).join('')}
    </div>
    <div id="icerik">${yukleniyorHtml()}</div>
  </div>`;
  const kutu = el.querySelector('#icerik');
  el.querySelector('.sekme[aria-selected="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  const f = { kullanicilar, testler, hazir, sikayetler, sohbetler, istatistik }[bolum];
  await f(kutu);
}

// ================= Kullanıcılar =================
async function kullanicilar(kutu) {
  const r = await api('/api/admin/kullanicilar');
  kutu.innerHTML = `
    <div class="yigin">
      <button class="btn tam" id="yeni">${ikon('arti', 20)} Yeni hesap oluştur</button>
      <div id="kayit-linki"></div>
      <label class="arama">${ikon('ara', 20)}<input id="ara" placeholder="Ad veya kullanıcı adı ara" aria-label="Kullanıcı ara"></label>
      <div id="liste"></div>
    </div>`;
  const ciz = (filtre = '') => {
    const q = filtre.toLocaleLowerCase('tr');
    const liste = r.kullanicilar.filter((u) => !q || `${u.ad} ${u.soyad} ${u.kullanici_adi}`.toLocaleLowerCase('tr').includes(q));
    kutu.querySelector('#liste').innerHTML = `<p class="soluk kucuk-yazi">${liste.length} kullanıcı</p>` + liste.map((u) => `
      <button class="liste-satir" data-id="${e(u.id)}">
        ${avatar(u)}
        <span class="metinler"><b>${e(u.ad)} ${e(u.soyad)} ${rozet(u.plan)} ${u.admin ? '<span class="rozet admin">ADMİN</span>' : ''} ${u.askida ? '<span class="rozet askida">ASKIDA</span>' : ''}</b>
        <span>@${e(u.kullanici_adi)} · ${u.test_sayisi} test · kod ${e(u.arkadas_kodu)}${u.linkle ? ' · linkle katıldı' : ''}</span></span>
        <span class="ok">${ikon('ok', 20)}</span>
      </button>`).join('');
  };
  ciz();
  kutu.querySelector('#ara').oninput = (ev) => ciz(ev.target.value);
  kutu.querySelector('#yeni').onclick = () => yeniKullanici(kutu);
  kayitLinkiCiz(kutu.querySelector('#kayit-linki'));
  kutu.querySelector('#liste').onclick = (ev) => {
    const b = ev.target.closest('[data-id]');
    if (b) kullaniciDuzenle(kutu, r.kullanicilar.find((u) => u.id === b.dataset.id));
  };
}

function bilgileriGoster(baslik, kadi, sifre, kisi = null) {
  const metin = `Kullanıcı adı: ${kadi}\nŞifre: ${sifre}\nGiriş: ${location.origin}/giris`;
  const m = modal(`
    <h2>${e(baslik)}</h2>
    <div class="kart ince" style="white-space:pre-wrap;font-family:monospace">${e(metin)}</div>
    <p class="soluk kucuk-yazi" style="margin:0">Bu bilgileri kişiye kendin ilet. Şifre tekrar gösterilmez.</p>
    <button class="btn tam" data-kopya>${ikon('kopyala', 20)} Bilgileri kopyala</button>
    ${kisi ? `<button class="btn tam ikincil" data-glink>${ikon('kilit', 20)} Giriş linki oluştur</button>` : ''}
    <button class="btn tam ikincil" data-kapat>Tamam</button>`);
  m.el.querySelector('[data-kopya]').onclick = () => kopyala(metin);
  m.el.querySelector('[data-glink]')?.addEventListener('click', () => { m.kapat(); girisLinkiVer(kisi); });
  return m;
}

// Kayıt linki: arkadaşlar kendi hesabını açar; yönetici istediği an kapatır
async function kayitLinkiCiz(yer) {
  let r;
  try { r = await api('/api/admin/kayit-linki'); } catch (err) { yer.innerHTML = `<p class="soluk">${e(err.message)}</p>`; return; }
  const l = r.link;
  if (!l) {
    yer.innerHTML = `<button class="btn tam ikincil" data-kl-ac>${ikon('kisiEkle', 20)} Kayıt linki aç</button>`;
    yer.querySelector('[data-kl-ac]').onclick = () => kayitLinkiAc(yer);
    return;
  }
  const link = `${location.origin}/k/${l.token}`;
  const yazi = `Uygulamaya katıl! Bu linke bas, kendi hesabını aç: ${link}`;
  const doldu = l.sinir !== null && l.kullanilan >= l.sinir;
  yer.innerHTML = `
    <div class="kart yigin kucuk kayit-linki-kart">
      <b>${doldu ? 'Kayıt linki doldu' : 'Kayıt linki açık'}</b>
      <span class="soluk kucuk-yazi">${l.kullanilan} kişi katıldı${l.sinir !== null ? ` · sınır ${l.sinir}` : ' · sınır yok'}. Linke basan herkes hesap açabilir; işin bitince kapat.</span>
      <div class="kart ince" style="word-break:break-all;font-family:monospace">${e(link)}</div>
      <div class="satir" style="gap:8px;flex-wrap:wrap">
        ${navigator.share ? `<button class="btn esnek" data-kl-paylas>${ikon('paylas', 18)} Paylaş</button>` : ''}
        <button class="btn esnek ${navigator.share ? 'ikincil' : ''}" data-kl-kopya>${ikon('kopyala', 18)} Kopyala</button>
        <button class="btn esnek tehlike" data-kl-kapat>Kapat</button>
      </div>
    </div>`;
  yer.querySelector('[data-kl-kopya]').onclick = () => kopyala(yazi, 'Link kopyalandı');
  yer.querySelector('[data-kl-paylas]')?.addEventListener('click', () => navigator.share({ text: yazi }).catch(() => {}));
  yer.querySelector('[data-kl-kapat]').onclick = async () => {
    if (!(await onay('Kayıt linki kapatılsın mı? Linkle artık kimse hesap açamaz; açılmış hesaplar kalır.', { evet: 'Kapat', tehlike: true }))) return;
    try { await api('/api/admin/kayit-linki', { method: 'DELETE' }); toast('Kayıt linki kapatıldı'); kayitLinkiCiz(yer); } catch (err) { toast(err.message); }
  };
}

function kayitLinkiAc(yer) {
  const m = modal(`
    <h2>Kayıt linki aç</h2>
    <p class="soluk" style="margin:0">Linke basan kişi kendi adını, kullanıcı adını ve şifresini yazıp hesap açar (Normal plan). İstediğin an kapatırsın.</p>
    <form class="yigin" id="f">
      <label class="alan"><span>En fazla kaç kişi? (boş bırakırsan sınır yok)</span>
        <input class="girdi" name="sinir" type="number" min="1" max="100" value="10" inputmode="numeric"></label>
      <div class="hata-kutu gizli" id="h"></div>
      <button class="btn tam">Linki aç</button>
    </form>`);
  m.el.querySelector('#f').onsubmit = async (ev) => {
    ev.preventDefault();
    const s = ev.target.sinir.value.trim();
    try {
      await api('/api/admin/kayit-linki', { method: 'POST', body: { sinir: s ? Number(s) : null } });
      m.kapat();
      kayitLinkiCiz(yer);
    } catch (err) {
      const h = m.el.querySelector('#h'); h.textContent = err.message; h.classList.remove('gizli');
    }
  };
}

// Tek kullanımlık giriş linki: kişi basınca kendi cihazında "giriş yapılsın mı?" sorulur
async function girisLinkiVer(u) {
  let r;
  try { r = await api(`/api/admin/kullanicilar/${u.id}/giris-linki`, { method: 'POST' }); } catch (err) { toast(err.message); return; }
  const link = `${location.origin}/g/${r.token}`;
  const yazi = `Merhaba ${u.ad}! Bu linke bas, açılan ekranda "Evet, giriş yap" de: ${link}`;
  const m = modal(`
    <h2>${e(u.ad)} için giriş linki</h2>
    <div class="kart ince" style="word-break:break-all;font-family:monospace">${e(link)}</div>
    <p class="soluk kucuk-yazi" style="margin:0">Tek kullanımlık, 3 gün geçerli. Kişi linke basınca "${e(u.ad)} olarak giriş yapılsın mı?" diye sorulur; onaylayınca o cihazda giriş yapılır. Linke kim basarsa o hesaba girer, sadece ${e(u.ad)}'e gönder. Yeni link oluşturursan eskisi çalışmaz.</p>
    ${navigator.share ? `<button class="btn tam" data-paylas>${ikon('paylas', 20)} Paylaş</button>` : ''}
    <button class="btn tam ${navigator.share ? 'ikincil' : ''}" data-kopya>${ikon('kopyala', 20)} Linki kopyala</button>
    <button class="btn tam ikincil" data-kapat>Tamam</button>`);
  m.el.querySelector('[data-kopya]').onclick = () => kopyala(yazi, 'Link kopyalandı');
  m.el.querySelector('[data-paylas]')?.addEventListener('click', () => navigator.share({ text: yazi }).catch(() => {}));
}

function yeniKullanici(kutu) {
  const sifre = rastgeleSifre();
  const m = modal(`
    <h2>Yeni hesap</h2>
    <form class="yigin" id="f">
      <label class="alan"><span>Ad</span><input class="girdi" name="ad" maxlength="${SINIRLAR.isim}" required></label>
      <label class="alan"><span>Soyad</span><input class="girdi" name="soyad" maxlength="${SINIRLAR.isim}"></label>
      <label class="alan"><span>Kullanıcı adı (a-z, 0-9, _ .)</span><input class="girdi" name="kullanici_adi" autocapitalize="none" spellcheck="false" required pattern="[a-zA-Z0-9_.]{3,20}"></label>
      <label class="alan"><span>Şifre</span><input class="girdi" name="sifre" value="${sifre}" required minlength="6"></label>
      <label class="alan"><span>Plan</span>${planSecici('normal')}</label>
      <div class="hata-kutu gizli" id="h"></div>
      <button class="btn tam">Oluştur</button>
    </form>`);
  m.el.querySelector('#f').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target));
    try {
      const yeni = await api('/api/admin/kullanicilar', { method: 'POST', body: f });
      m.kapat();
      bilgileriGoster('Hesap oluşturuldu', f.kullanici_adi.toLowerCase(), f.sifre, { id: yeni.id, ad: f.ad });
      kullanicilar(kutu);
    } catch (err) {
      const h = m.el.querySelector('#h');
      h.textContent = err.message;
      h.classList.remove('gizli');
    }
  };
}

function kullaniciDuzenle(kutu, u) {
  const m = modal(`
    <div class="satir">${avatar(u, 'orta')}<div class="yigin" style="gap:2px"><h2>${e(u.ad)} ${e(u.soyad)}</h2><span class="soluk">@${e(u.kullanici_adi)} · ${tarih(u.olusturma)}</span></div></div>
    <form class="yigin" id="f">
      <label class="alan"><span>Ad</span><input class="girdi" name="ad" value="${e(u.ad)}" maxlength="${SINIRLAR.isim}" required></label>
      <label class="alan"><span>Soyad</span><input class="girdi" name="soyad" value="${e(u.soyad)}" maxlength="${SINIRLAR.isim}"></label>
      <label class="alan"><span>Kullanıcı adı</span><input class="girdi" name="kullanici_adi" value="${e(u.kullanici_adi)}" ${u.admin ? 'readonly' : ''} autocapitalize="none"></label>
      <label class="alan"><span>Plan</span>${planSecici(u.plan)}</label>
      <label class="alan"><span>Özel isim rengi (sadece Kral)</span><input class="girdi" name="isim_rengi" type="color" value="${e(u.isim_rengi || '#c6f432')}" style="height:52px;padding:4px"></label>
      ${u.admin ? '' : `<label class="satir" style="cursor:pointer"><input type="checkbox" name="askida" ${u.askida ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--kirmizi)"> Hesabı askıya al</label>`}
      <div class="hata-kutu gizli" id="h"></div>
      <button class="btn tam">Kaydet</button>
    </form>
    <div class="yigin kucuk">
      ${u.admin || u.askida ? '' : `<button class="btn tam ikincil" id="glink">${ikon('kilit', 18)} Giriş linki oluştur</button>`}
      <button class="btn tam ikincil" id="sifre">Şifreyi sıfırla</button>
      <button class="btn tam ikincil" id="kod">Arkadaş kodunu sıfırla (${e(u.arkadas_kodu)})</button>
      ${u.admin ? '' : '<button class="btn tam tehlike" id="sil">Hesabı sil</button>'}
    </div>`);
  const yenile = () => { m.kapat(); kullanicilar(kutu); };
  m.el.querySelector('#f').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    const body = {
      ad: f.get('ad'), soyad: f.get('soyad'), kullanici_adi: f.get('kullanici_adi'), plan: f.get('plan'),
      isim_rengi: f.get('plan') === 'kral' ? f.get('isim_rengi') : (u.isim_rengi || null),
    };
    if (!u.admin) body.askida = f.get('askida') === 'on';
    try { await api(`/api/admin/kullanicilar/${u.id}`, { method: 'PUT', body }); toast('Kaydedildi'); yenile(); } catch (err) {
      const h = m.el.querySelector('#h'); h.textContent = err.message; h.classList.remove('gizli');
    }
  };
  m.el.querySelector('#glink')?.addEventListener('click', () => { m.kapat(); girisLinkiVer(u); });
  m.el.querySelector('#sifre').onclick = async () => {
    const sifre = rastgeleSifre();
    if (!(await onay(`${u.ad} için yeni şifre oluşturulsun mu?`, { evet: 'Sıfırla' }))) return;
    try {
      await api(`/api/admin/kullanicilar/${u.id}/sifre`, { method: 'POST', body: { sifre } });
      m.kapat();
      bilgileriGoster('Şifre sıfırlandı', u.kullanici_adi, sifre);
    } catch (err) { toast(err.message); }
  };
  m.el.querySelector('#kod').onclick = async () => {
    try {
      const r = await api(`/api/admin/kullanicilar/${u.id}/kod-sifirla`, { method: 'POST' });
      toast(`Yeni kod: ${r.arkadas_kodu}`);
      yenile();
    } catch (err) { toast(err.message); }
  };
  m.el.querySelector('#sil')?.addEventListener('click', async () => {
    if (!(await onay(`${u.ad} ve tüm verileri silinsin mi? Geri alınamaz.`, { evet: 'Sil', tehlike: true }))) return;
    try { await api(`/api/admin/kullanicilar/${u.id}`, { method: 'DELETE' }); toast('Silindi'); yenile(); } catch (err) { toast(err.message); }
  });
}

// ================= Testler =================
async function testler(kutu) {
  const r = await api('/api/admin/testler');
  if (!r.testler.length) { kutu.innerHTML = '<p class="soluk">Hiç test yok.</p>'; return; }
  kutu.innerHTML = r.testler.map((t) => `
    <button class="liste-satir" data-id="${e(t.id)}">
      <span class="metinler"><b class="tasma">${e(t.baslik)}</b>
      <span>${e(t.ad)} (@${e(t.kullanici_adi)}) · ${t.soru_sayisi} soru · ${t.cozen} çözüm · ${t.expires_at < Date.now() ? 'süresi doldu' : `${kalanGun(t.expires_at)} gün`}</span></span>
      <span class="ok">${ikon('ok', 20)}</span>
    </button>`).join('');
  kutu.onclick = (ev) => {
    const b = ev.target.closest('[data-id]');
    if (b) testDetay(kutu, b.dataset.id);
  };
}

async function testDetay(kutu, id) {
  kutu.onclick = null;
  kutu.innerHTML = yukleniyorHtml();
  const r = await api(`/api/admin/testler/${id}`);
  const t = r.test;
  kutu.innerHTML = `
    <div class="yigin buyuk">
      <button class="btn kucuk hayalet" id="geri" style="align-self:flex-start">${ikon('geri', 16)} Tüm testler</button>
      <div class="yigin kucuk">
        <h2 style="margin:0">${e(t.baslik)}</h2>
        <span class="soluk">${e(t.sahip.ad)} ${e(t.sahip.soyad)} · ${tarih(t.olusturma)} · bitiş ${tarih(t.expires_at)} (${kalanGun(t.expires_at)} gün)</span>
        <a href="/test/${e(t.id)}">/test/${e(t.id)}</a>
      </div>
      <div class="kart ince yigin">
        <b>Süre</b>
        <div class="satir sar">
          ${[-7, -1, 1, 7, 30].map((g) => `<button class="cip" data-uzat="${g}">${g > 0 ? '+' : ''}${g} gün</button>`).join('')}
        </div>
      </div>
      <form class="kart ince yigin" id="duzen">
        <b>Testi düzenle</b>
        <label class="alan"><span>Başlık</span><input class="girdi" name="baslik" value="${e(t.baslik)}" maxlength="${SINIRLAR.baslik}"></label>
        ${r.sorular.map((q, i) => `
          <fieldset class="yigin kucuk" data-q="${q.id}" style="border:1px solid var(--cizgi);border-radius:14px;padding:12px">
            <legend class="soluk kucuk-yazi">${i + 1}. ${e(SORU_TIPLERI[q.tip])}</legend>
            <input class="girdi" data-soru value="${e(q.soru)}" maxlength="${SINIRLAR.soru}">
            ${q.siklar.map((s, j) => `
              <div class="sik-satir">
                ${q.tip !== 'anket' ? `<input type="radio" name="d${q.id}" value="${j}" ${q.dogru_index === j ? 'checked' : ''} aria-label="Doğru cevap" style="width:22px;height:22px;accent-color:var(--vurgu)">` : ''}
                <input class="girdi esnek" data-sik="${j}" value="${e(s)}" maxlength="${SINIRLAR.sik}" ${q.tip === 'dogruyanlis' ? 'readonly' : ''}>
              </div>`).join('')}
          </fieldset>`).join('')}
        <button class="btn tam">Değişiklikleri kaydet</button>
        <p class="soluk kucuk-yazi" style="margin:0">Doğru cevap değişirse tüm puanlar yeniden hesaplanır.</p>
      </form>
      <section class="yigin kucuk">
        <b>Katılımcılar (${r.denemeler.length})</b>
        ${r.denemeler.map((a) => `
          <div class="kart ince yigin kucuk" data-a="${a.id}">
            <div class="satir arali"><b>${e(a.isim)}</b><b>${a.puan}/${a.toplam}</b></div>
            <span class="soluk kucuk-yazi">${tarih(a.olusturma)} ${a.user_id ? '· hesaplı' : '· misafir'}</span>
            <div class="satir sar" style="gap:8px">
              <button class="cip" data-act="cevaplar">Cevaplar</button>
              <button class="cip" data-act="isim">İsmi değiştir</button>
              <button class="cip" data-act="puan">Puanı değiştir</button>
              <button class="cip" data-act="sil" style="color:var(--kirmizi)">Sil</button>
            </div>
          </div>`).join('') || '<p class="soluk">Henüz çözen yok.</p>'}
      </section>
      <button class="btn tam tehlike" id="sil">Testi sil</button>
    </div>`;
  const yenile = () => testDetay(kutu, id);
  kutu.querySelector('#geri').onclick = () => testler(kutu);
  kutu.querySelectorAll('[data-uzat]').forEach((b) => {
    b.onclick = async () => {
      try { await api(`/api/admin/testler/${id}`, { method: 'PUT', body: { uzat_gun: Number(b.dataset.uzat) } }); toast('Süre güncellendi'); yenile(); } catch (err) { toast(err.message); }
    };
  });
  kutu.querySelector('#duzen').onsubmit = async (ev) => {
    ev.preventDefault();
    const form = ev.target;
    const sorular = [...form.querySelectorAll('[data-q]')].map((fs) => {
      const q = r.sorular.find((x) => x.id === Number(fs.dataset.q));
      const d = fs.querySelector('input[type=radio]:checked');
      return {
        id: q.id,
        soru: fs.querySelector('[data-soru]').value,
        siklar: [...fs.querySelectorAll('[data-sik]')].map((x) => x.value),
        dogru_index: d ? Number(d.value) : undefined,
      };
    });
    try {
      await api(`/api/admin/testler/${id}`, { method: 'PUT', body: { baslik: form.baslik.value, sorular } });
      toast('Kaydedildi');
      yenile();
    } catch (err) { toast(err.message); }
  };
  kutu.querySelectorAll('[data-a]').forEach((k) => {
    k.onclick = async (ev) => {
      const b = ev.target.closest('[data-act]');
      if (!b) return;
      const a = r.denemeler.find((x) => x.id === Number(k.dataset.a));
      const act = b.dataset.act;
      try {
        if (act === 'cevaplar') return denemeCevaplari(a.id, yenile);
        if (act === 'isim') {
          const yeni = prompt('Yeni görünen isim', a.isim);
          if (yeni === null) return;
          await api(`/api/admin/denemeler/${a.id}`, { method: 'PUT', body: { isim: yeni } });
        } else if (act === 'puan') {
          const yeni = prompt(`Yeni puan (toplam ${a.toplam})`, a.puan);
          if (yeni === null) return;
          await api(`/api/admin/denemeler/${a.id}`, { method: 'PUT', body: { puan: Number(yeni) } });
        } else if (act === 'sil') {
          if (!(await onay(`${a.isim} adlı katılımcının sonucu silinsin mi?`, { evet: 'Sil', tehlike: true }))) return;
          await api(`/api/admin/denemeler/${a.id}`, { method: 'DELETE' });
        }
        toast('Tamam');
        yenile();
      } catch (err) { toast(err.message); }
    };
  });
  kutu.querySelector('#sil').onclick = async () => {
    if (!(await onay('Test silinsin mi?', { evet: 'Sil', tehlike: true }))) return;
    try { await api(`/api/admin/testler/${id}`, { method: 'DELETE' }); toast('Silindi'); testler(kutu); } catch (err) { toast(err.message); }
  };
}

async function denemeCevaplari(denemeId, yenile) {
  const m = modal(`<div id="c">${yukleniyorHtml()}</div>`);
  const s = await api(`/api/admin/denemeler/${denemeId}`);
  m.el.querySelector('#c').innerHTML = `
    <div class="yigin">
      <h2>${e(s.deneme.isim)} · ${s.deneme.puan}/${s.deneme.toplam}</h2>
      ${cevaplarHtml(s.sorular)}
      <b>Tek tek cevap sil</b>
      ${s.sorular.filter((q) => q.secilen !== null).map((q) => `
        <div class="satir arali"><span class="tasma esnek kucuk-yazi">${e(q.soru)}: ${e(q.siklar[q.secilen])}</span>
        <button class="cip" data-q="${q.id}" style="color:var(--kirmizi)">Sil</button></div>`).join('')}
      <button class="btn tam ikincil" data-kapat>Kapat</button>
    </div>`;
  m.el.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-q]');
    if (!b) return;
    try {
      await api(`/api/admin/denemeler/${denemeId}/cevap/${b.dataset.q}`, { method: 'DELETE' });
      b.closest('.satir').remove();
      toast('Cevap silindi');
      yenile();
    } catch (err) { toast(err.message); }
  });
}

// ================= Hazır sorular =================
async function hazir(kutu) {
  const r = await api('/api/admin/hazir-sorular');
  kutu.innerHTML = `
    <div class="yigin">
      <button class="btn tam" id="yeni">${ikon('arti', 20)} Soru ekle</button>
      ${r.sorular.map((s) => `
        <button class="liste-satir" data-id="${s.id}">
          <span class="metinler"><b>${e(s.soru)}</b><span>${e(s.kategori)} · ${e(SORU_TIPLERI[s.tip])} · ${s.siklar.map(e).join(' / ')}</span></span>
          <span class="ok">${ikon('kalem', 18)}</span>
        </button>`).join('') || '<p class="soluk">Havuz boş.</p>'}
    </div>`;
  kutu.querySelector('#yeni').onclick = () => hazirForm(kutu, null);
  kutu.onclick = (ev) => {
    const b = ev.target.closest('[data-id]');
    if (b) hazirForm(kutu, r.sorular.find((s) => s.id === Number(b.dataset.id)));
  };
}

function hazirForm(kutu, s) {
  const v = s || { kategori: 'Genel', tip: 'coktan', soru: '', siklar: ['', '', ''], dogru_index: null };
  const m = modal(`
    <h2>${s ? 'Soruyu düzenle' : 'Yeni hazır soru'}</h2>
    <form class="yigin" id="f">
      <label class="alan"><span>Tip</span>
        <select class="secim" name="tip">${Object.entries(SORU_TIPLERI).map(([k, ad]) => `<option value="${k}" ${v.tip === k ? 'selected' : ''}>${ad}</option>`).join('')}</select></label>
      <label class="alan"><span>Kategori</span><input class="girdi" name="kategori" value="${e(v.kategori)}" maxlength="30" placeholder="Yemek, Hobiler, Kişilik…"></label>
      <label class="alan"><span>Soru</span><input class="girdi" name="soru" value="${e(v.soru)}" maxlength="${SINIRLAR.soru}" required></label>
      <label class="alan"><span>Şıklar (her satıra bir tane, 2-4; Doğru/Yanlış için boş bırak)</span>
        <textarea class="girdi" name="siklar" rows="4">${e(v.tip === 'dogruyanlis' ? '' : v.siklar.join('\n'))}</textarea></label>
      <label class="alan"><span>Varsayılan doğru şık numarası (isteğe bağlı, 1-4)</span>
        <input class="girdi" name="dogru" inputmode="numeric" value="${v.dogru_index === null ? '' : v.dogru_index + 1}"></label>
      <div class="hata-kutu gizli" id="h"></div>
      <button class="btn tam">Kaydet</button>
      ${s ? '<button type="button" class="btn tam tehlike" id="sil">Sil</button>' : ''}
    </form>`);
  m.el.querySelector('#f').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    const body = {
      kategori: f.get('kategori'),
      tip: f.get('tip'),
      soru: f.get('soru'),
      siklar: String(f.get('siklar')).split('\n').map((x) => x.trim()).filter(Boolean),
      dogru_index: f.get('dogru') ? Number(f.get('dogru')) - 1 : null,
    };
    try {
      await api(s ? `/api/admin/hazir-sorular/${s.id}` : '/api/admin/hazir-sorular', { method: s ? 'PUT' : 'POST', body });
      m.kapat();
      hazir(kutu);
    } catch (err) {
      const h = m.el.querySelector('#h'); h.textContent = err.message; h.classList.remove('gizli');
    }
  };
  m.el.querySelector('#sil')?.addEventListener('click', async () => {
    try { await api(`/api/admin/hazir-sorular/${s.id}`, { method: 'DELETE' }); m.kapat(); hazir(kutu); } catch (err) { toast(err.message); }
  });
}

// ================= Şikayetler =================
async function sikayetler(kutu, durumF = 'acik') {
  const r = await api(`/api/admin/sikayetler?durum=${durumF}`);
  const TIP = { mesaj: 'Mesaj', test: 'Test', paket: 'Çıkartma paketi', kullanici: 'Kullanıcı' };
  kutu.innerHTML = `
    <div class="yigin">
      <div class="segment">
        <button aria-pressed="${durumF === 'acik'}" data-d="acik">Açık</button>
        <button aria-pressed="${durumF === 'kapali'}" data-d="kapali">Kapalı</button>
      </div>
      ${r.sikayetler.map((s) => `
        <div class="kart ince yigin kucuk" data-id="${s.id}">
          <div class="satir arali"><b>${TIP[s.hedef_tipi] || e(s.hedef_tipi)}</b><span class="soluk kucuk-yazi">${tarih(s.olusturma)}</span></div>
          <div class="kart ince" style="background:var(--yuzey2)">${s.icerik ? `${e(s.icerik.baslik)}${s.icerik.link ? ` · <a href="${e(s.icerik.link)}">aç</a>` : ''}${s.icerik.chat_id ? ` · <button class="baglanti" data-sohbet-ac="${e(s.icerik.chat_id)}">sohbeti aç</button>` : ''}` : '<span class="soluk">İçerik silinmiş</span>'}</div>
          <span class="kucuk-yazi">İçerik sahibi: <b>${e(s.hedef_ad || '—')}</b> ${s.hedef_kadi ? `@${e(s.hedef_kadi)}` : ''} ${s.hedef_askida ? '<span class="rozet askida">ASKIDA</span>' : ''}</span>
          <span class="kucuk-yazi">Şikayet eden: ${e(s.sikayetci_ad || '—')} ${s.sikayetci_kadi ? `@${e(s.sikayetci_kadi)}` : ''}</span>
          <span class="kucuk-yazi">Sebep: <b>${e(s.sebep)}</b>${s.aciklama ? ` — ${e(s.aciklama)}` : ''}</span>
          ${s.sonuc ? `<span class="soluk kucuk-yazi">Sonuç: ${e(s.sonuc)}</span>` : ''}
          ${s.durum === 'acik' ? `
          <div class="satir sar" style="gap:8px">
            ${s.hedef_tipi !== 'kullanici' ? '<button class="cip" data-islem="sil" style="color:var(--kirmizi)">Sil</button>' : ''}
            <button class="cip" data-islem="uyar">Uyar</button>
            <button class="cip" data-islem="askiya">Askıya al</button>
            <button class="cip" data-islem="kapat">Kapat</button>
          </div>` : ''}
        </div>`).join('') || `<p class="soluk">${durumF === 'acik' ? 'Açık şikayet yok.' : 'Kapalı şikayet yok.'}</p>`}
    </div>`;
  kutu.onclick = async (ev) => {
    const d = ev.target.closest('[data-d]');
    if (d) return sikayetler(kutu, d.dataset.d);
    const sa = ev.target.closest('[data-sohbet-ac]');
    if (sa) return sohbetGoruntule(sa.dataset.sohbetAc);
    const b = ev.target.closest('[data-islem]');
    if (!b) return;
    const id = b.closest('[data-id]').dataset.id;
    const islem = b.dataset.islem;
    let mesaj;
    if (islem === 'uyar') {
      mesaj = prompt('Kullanıcıya gösterilecek uyarı', 'Şikayet üzerine uyarıldın. Lütfen kurallara uy.');
      if (mesaj === null) return;
    } else if (islem !== 'kapat' && !(await onay({ sil: 'İçerik silinsin mi?', askiya: 'Kullanıcı askıya alınsın mı?' }[islem], { evet: 'Evet', tehlike: true }))) return;
    try {
      await api(`/api/admin/sikayetler/${id}/islem`, { method: 'POST', body: { islem, mesaj } });
      toast('Tamam');
      sikayetler(kutu, durumF);
    } catch (err) { toast(err.message); }
  };
}

// ================= Sohbetler (yönetici tüm mesajları görür) =================
const SOHBET_TIP = { genel: 'Genel', grup: 'Grup', birebir: 'Birebir', kendime: 'Kendine' };
async function sohbetler(kutu) {
  const [r, k] = await Promise.all([api('/api/admin/sohbetler'), api('/api/admin/kullanicilar')]);
  const kisiler = Object.fromEntries(k.kullanicilar.map((u) => [u.id, u]));
  let filtre = 'hepsi';
  const ciz = () => {
    const liste = r.sohbetler.filter((s) => filtre === 'hepsi' || s.tip === filtre);
    kutu.innerHTML = `
      <div class="yigin">
        <p class="soluk kucuk-yazi" style="margin:0">Herkesten silinen mesajları 1 gün (şikayet edildiyse 30 gün) içerikleriyle görürsün. Kullanıcılara bu durum Ayarlar'da ve ilk girişte söylenir.</p>
        <div class="satir sar" style="gap:8px">${['hepsi', 'genel', 'grup', 'birebir', 'kendime'].map((t) => `<button class="cip ${filtre === t ? 'secili' : ''}" data-filtre="${t}">${t === 'hepsi' ? 'Hepsi' : SOHBET_TIP[t]}</button>`).join('')}</div>
        ${liste.map((s) => {
    const ad = s.tip === 'genel' ? 'Genel sohbet' : s.tip === 'grup' ? s.ad : (s.uyeler || []).map((u) => u.ad).join(' · ') || 'Silinmiş hesaplar';
    return `<button class="admin-satir duz" data-sohbet="${e(s.id)}" style="width:100%;background:none;border:0;border-bottom:1px solid var(--cizgi);color:inherit;text-align:left">
            <span class="cip">${SOHBET_TIP[s.tip] || s.tip}</span>
            <span class="esnek yigin" style="gap:2px;min-width:0"><b class="tasma">${e(ad)}</b>
              <span class="soluk kucuk-yazi">${s.uye_sayisi} üye · ${s.mesaj_sayisi} mesaj · ${tarih(s.guncelleme)}${s.sureli_sn ? ' · kaybolan' : ''}</span></span>
            ${ikon('ok', 18)}</button>`;
  }).join('') || '<p class="soluk">Sohbet yok.</p>'}
        <h3 style="margin:12px 0 0">Notlar</h3>
        ${r.notlar.length ? r.notlar.map((n) => `<button class="admin-satir" data-notlar="${e(n.user_id)}" style="width:100%;background:none;border:0;border-bottom:1px solid var(--cizgi);color:inherit;text-align:left">
            ${avatar(kisiler[n.user_id] || { ad: '?' })}<span class="esnek"><b>${e(kisiler[n.user_id]?.ad || 'Silinmiş')}</b> <span class="soluk">${n.n} not</span></span>${ikon('ok', 18)}</button>`).join('') : '<p class="soluk kucuk-yazi">Not yok.</p>'}
      </div>`;
  };
  kutu.onclick = async (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.filtre) { filtre = b.dataset.filtre; ciz(); }
    if (b.dataset.sohbet) sohbetGoruntule(b.dataset.sohbet);
    if (b.dataset.notlar) {
      const n = await api(`/api/admin/notlar/${encodeURIComponent(b.dataset.notlar)}`);
      modal(`<h2>${e(kisiler[b.dataset.notlar]?.ad || '')} · Notlar</h2>
        ${n.notlar.map((x) => `<div class="kart ince yigin kucuk"><b>${x.sabit ? '📌 ' : ''}${e(x.baslik)}</b><span style="white-space:pre-wrap">${e(x.metin)}</span><span class="soluk kucuk-yazi">${tarih(x.guncelleme)}</span></div>`).join('')}
        <button class="btn tam ikincil" data-kapat>Kapat</button>`);
    }
  };
  ciz();
}

// Bir sohbetin tüm mesajları (silinenler dahil), salt okunur
async function sohbetGoruntule(id) {
  const m = modal(`<div data-ic>${yukleniyorHtml()}</div>`, { sinif: 'genis-modal' });
  const ic = m.el.querySelector('[data-ic]');
  let mesajlar = [];
  let v;
  const yukle = async (once) => {
    v = await api(`/api/admin/sohbetler/${encodeURIComponent(id)}/mesajlar${once ? `?once=${once}` : ''}`);
    mesajlar = [...v.mesajlar, ...mesajlar];
    ciz();
  };
  const kisi = (uid) => v.kisiler[uid] || v.uyeler.find((u) => u.id === uid);
  const icerik = (x) => {
    if (x.tip === 'gif') return `<img src="${e(x.url)}" alt="GIF" style="max-width:180px;border-radius:12px">`;
    if (x.dosya?.id) {
      const url = `/api/admin/dosya/${e(x.dosya.id)}`;
      const ad = `${e(x.dosya.ad || x.tip)} · ${boyutYaz(x.dosya.boyut)}`;
      return x.dosya.mime?.startsWith('image/') ? `<a href="${url}" target="_blank" rel="noopener" data-dis><img src="${url}" alt="" style="max-width:180px;border-radius:12px"></a><span class="soluk kucuk-yazi">${ad}${x.tip === 'tek' ? ' · tek gösterimlik' : ''}</span>${x.metin ? `<span>${e(x.metin)}</span>` : ''}`
        : `<a href="${url}" target="_blank" rel="noopener" data-dis>📎 ${ad}</a>`;
    }
    if (x.anket) return `<b>📊 ${e(x.anket.soru)}</b>${x.anket.secenekler.map((s, i) => `<span class="kucuk-yazi">${e(s)} — ${x.anket.oylar.filter((o) => o.i === i).length} oy</span>`).join('')}`;
    if (x.tip === 'tek' || x.tip === 'gorsel' || x.tip === 'dosya') return '<span class="soluk">Dosya sunucudan silinmiş (30 gün)</span>';
    return x.metin ? `<span style="white-space:pre-wrap">${e(x.metin)}</span>` : '<span class="soluk">(içerik temizlendi)</span>';
  };
  function ciz() {
    const ad = v.sohbet.tip === 'genel' ? 'Genel sohbet' : v.sohbet.tip === 'grup' ? v.sohbet.ad : v.uyeler.map((u) => u.ad).join(' · ');
    ic.innerHTML = `
      <div class="yigin">
        <h2>${e(ad)}</h2>
        <span class="soluk kucuk-yazi">${v.uyeler.map((u) => `${e(u.ad)}${u.rol !== 'uye' ? ` (${u.rol === 'baskan' ? 'başkan' : 'yardımcı'})` : ''}`).join(', ')}</span>
        ${v.devam ? '<button class="btn kucuk ikincil" data-daha>Daha eski mesajlar</button>' : ''}
        ${mesajlar.map((x) => {
    if (x.tip === 'sistem') return `<div class="sistem-mesaj"><span>${e(x.metin)}</span></div>`;
    const k = kisi(x.gonderen_id);
    return `<div class="kart ince yigin kucuk" style="${x.silindi ? 'border-color:var(--kirmizi)' : ''}">
            <div class="satir arali kucuk-yazi"><b>${e(k?.ad || 'Silinmiş hesap')}</b><span class="soluk">${tarih(x.olusturma)} ${new Date(x.olusturma).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</span></div>
            ${x.silindi ? `<span class="kucuk-yazi" style="color:var(--kirmizi)">Herkesten silindi${x.silindi_tarihi ? ` · ${tarih(x.silindi_tarihi)}` : ''}</span>` : ''}
            ${x.sikayetli ? '<span class="kucuk-yazi" style="color:var(--turuncu)">Şikayetli (30 gün saklanır)</span>' : ''}
            ${icerik(x)}
            ${x.duzenlendi ? '<span class="soluk kucuk-yazi">düzenlendi</span>' : ''}
            ${!x.silindi || x.metin || x.dosya ? `<button class="btn kucuk tehlike" data-sil="${x.id}">${ikon('cop', 16)} Kalıcı sil</button>` : ''}
          </div>`;
  }).join('') || '<p class="soluk">Mesaj yok.</p>'}
        <button class="btn tam ikincil" data-kapat>Kapat</button>
      </div>`;
  }
  ic.onclick = async (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-daha')) {
      const enEski = mesajlar[0]?.id;
      if (enEski) await yukle(enEski);
    } else if (b.dataset.sil) {
      if (!(await onay('Mesaj ve dosyası kalıcı olarak silinsin mi?', { evet: 'Sil', tehlike: true }))) return;
      try {
        await api(`/api/admin/mesajlar/${b.dataset.sil}`, { method: 'DELETE' });
        mesajlar = [];
        await yukle();
        toast('Silindi');
      } catch (err) { toast(err.message); }
    }
  };
  try { await yukle(); } catch (err) { ic.innerHTML = `<div class="hata-kutu">${e(err.message)}</div>`; }
}

// ================= İstatistik =================
async function istatistik(kutu) {
  const r = await api('/api/admin/istatistik');
  const s = r.sayilar;
  const kutucuk = (ad, n) => `<div class="kart"><span class="soluk kucuk-yazi">${ad}</span><b>${n}</b></div>`;
  const satirlar = (liste) => liste.map((k) => {
    const oran = k.sinir ? k.kullanilan / k.sinir : null;
    const yaz = (v) => (k.birim === 'bayt' ? boyutYaz(v) : Number(v).toLocaleString('tr-TR'));
    return `
      <div class="yigin kucuk">
        <div class="satir arali kucuk-yazi"><b>${e(k.ad)}</b><span>${yaz(k.kullanilan)}${k.sinir ? ` / ${yaz(k.sinir)} (%${Math.round(oran * 100)})` : ''}</span></div>
        ${k.sinir ? `<div class="kota-cubuk ${oran >= 0.8 ? 'uyari' : ''}"><div style="width:${Math.min(100, oran * 100)}%"></div></div>` : ''}
        ${oran >= 0.8 ? `<span class="kucuk-yazi" style="color:var(--kirmizi)">Uyarı: %80 sınırı aşıldı!</span>` : ''}
        ${k.not ? `<span class="soluk kucuk-yazi">${e(k.not)}</span>` : ''}
      </div>`;
  }).join('');
  const kullanim = satirlar(r.kullanim);
  const ai = r.ai || [];
  const uyariVar = [...r.kullanim, ...ai].some((k) => k.sinir && k.kullanilan / k.sinir >= 0.8);
  kutu.innerHTML = `
    <div class="yigin buyuk">
      ${uyariVar ? '<div class="hata-kutu"><b>Dikkat:</b> Kullanım sınırlarından biri %80\'i geçti.</div>' : ''}
      <div class="istatistik-izgara">
        ${kutucuk('Kullanıcı', s.kullanici)}
        ${kutucuk('Aktif test', s.test)}
        ${kutucuk('Çözüm', s.cozum)}
        ${s.mesaj !== undefined ? kutucuk('Mesaj', s.mesaj) : ''}
        ${kutucuk('Açık şikayet', s.sikayet)}
        ${kutucuk('Dosya', `${s.dosya} · ${boyutYaz(s.dosya_bayt)}`)}
      </div>
      <section class="kart yigin">
        <b>${r.platform === 'cloudflare' ? 'Cloudflare ücretsiz kota (bugün)' : 'Sunucu kullanımı'}</b>
        ${kullanim}
      </section>
      ${ai.length ? `<section class="kart yigin"><b>Yapay zeka (bugün)</b>${satirlar(ai)}</section>` : ''}
    </div>`;
}

void git;
