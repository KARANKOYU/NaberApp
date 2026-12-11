import { api } from '../api.js';
import {
  e, ikon, toast, modal, premiumKart, kapakHtml, KAPAK_RENKLERI, resimSikistir, dosyaSec, onay,
} from '../ui.js';
import { durum } from '../durum.js';
import { git } from '../app.js';
import { SINIRLAR, SORU_TIPLERI } from '../planlar.js';
import { kumruBaslik, KUMRU_UYARI } from './kumru.js';

const TASLAK = 'test-taslak';
const HARF = 'ABCD';

function yeniSoru(tip = 'coktan') {
  return {
    tip,
    soru: '',
    siklar: tip === 'dogruyanlis' ? ['Doğru', 'Yanlış'] : ['', '', ''],
    dogru_index: null,
    gorsel_id: null,
    sik_gorseller: [],
  };
}

function taslakYukle() {
  try {
    const t = JSON.parse(localStorage.getItem(TASLAK));
    if (t && Array.isArray(t.sorular)) return t;
  } catch { /* */ }
  return {
    baslik: 'Beni ne kadar tanıyorsun?',
    kapak_id: null,
    renk: Math.floor(Math.random() * KAPAK_RENKLERI.length),
    sure_gun: 30,
    sorular: [yeniSoru()],
  };
}

export async function gorselYukle(tip, secenekler) {
  const dosya = await dosyaSec('image/*');
  if (!dosya) return null;
  toast('Görsel hazırlanıyor…');
  const blob = await resimSikistir(dosya, secenekler);
  const r = await api(`/api/dosya?tip=${tip}`, { method: 'POST', ham: blob, basliklar: { 'content-type': blob.type } });
  return r.id;
}

export default async function testOlustur(el) {
  const lim = durum.limitler;
  const t = taslakYukle();
  const kaydet = () => localStorage.setItem(TASLAK, JSON.stringify(t));

  el.innerHTML = `
  <div class="sayfa dar">
    <div class="ust-cubuk">
      <a class="geri" href="/" aria-label="Geri">${ikon('geri', 24)}</a>
      <h1>Yeni test</h1>
      <button class="btn kucuk hayalet" id="sifirla">Temizle</button>
    </div>
    <label class="alan"><span>Test başlığı</span>
      <input class="girdi" id="baslik" maxlength="${SINIRLAR.baslik}" value="${e(t.baslik)}">
    </label>
    <section class="yigin" id="kapak-bolum"></section>
    <section id="sure-bolum"></section>
    <div class="satir arali"><h2 style="margin:0;font-size:20px">Sorular</h2><span class="soluk" id="sayac"></span></div>
    <div class="yigin buyuk" id="sorular"></div>
    <div class="yigin">
      <button class="btn tam ikincil" id="ekle">${ikon('arti', 20)} Soru ekle</button>
      <button class="btn tam ikincil" id="hazir">${ikon('liste', 20)} Hazır sorulardan seç</button>
      ${durum.ozellikler.kumru ? `<button class="btn tam mor" id="kumru">${ikon('kumru', 20)} Kumru ile soru öner</button>` : ''}
    </div>
    <div id="hata" class="hata-kutu gizli" role="alert"></div>
    <button class="btn tam buyuk" id="kaydet">${ikon('tik', 22, 2.5)} Testi kaydet</button>
  </div>`;

  const $ = (s) => el.querySelector(s);

  // ---------- Kapak ----------
  function kapakCiz() {
    const k = $('#kapak-bolum');
    k.innerHTML = `
      <span class="soluk kalin kucuk-yazi">Kapak</span>
      ${kapakHtml({ kapak_id: t.kapak_id, renk: t.renk }, { sinif: 'buyuk' })}
      ${t.kapak_id ? '' : `<div class="renk-sec" role="group" aria-label="Kapak rengi">${KAPAK_RENKLERI.map((r, i) => `
        <button style="background:${r[0]}" aria-label="Renk ${i + 1}" aria-pressed="${t.renk === i}" data-renk="${i}"></button>`).join('')}</div>`}
      <div class="satir">
        <button class="btn orta-boy ikincil esnek" id="kapak-sec">${lim.kapak ? ikon('resim', 20) : ikon('kilit', 20)} ${t.kapak_id ? 'Fotoğrafı değiştir' : 'Kendi fotoğrafın'}</button>
        ${t.kapak_id ? '<button class="btn orta-boy tehlike" id="kapak-kaldir">Kaldır</button>' : ''}
      </div>`;
  }
  $('#kapak-bolum').addEventListener('click', async (ev) => {
    const r = ev.target.closest('[data-renk]');
    if (r) { t.renk = Number(r.dataset.renk); kaydet(); kapakCiz(); return; }
    if (ev.target.closest('#kapak-kaldir')) { t.kapak_id = null; kaydet(); kapakCiz(); return; }
    if (ev.target.closest('#kapak-sec')) {
      if (!lim.kapak) return premiumKart('Kendi test kapağı');
      try {
        const id = await gorselYukle('kapak', { maxGenislik: 800, hedefBayt: 100 * 1024 });
        if (id) { t.kapak_id = id; kaydet(); kapakCiz(); }
      } catch (err) { toast(err.message); }
    }
  });
  kapakCiz();

  // ---------- Süre ----------
  if (lim.maxGun > 30) {
    const secenek = [7, 14, 30, 45, 60].filter((g) => g <= lim.maxGun);
    $('#sure-bolum').innerHTML = `
      <label class="alan"><span>Test süresi <span class="rozet kral">KRAL</span></span>
        <select class="secim" id="sure">${secenek.map((g) => `<option value="${g}" ${Number(t.sure_gun) === g ? 'selected' : ''}>${g} gün</option>`).join('')}</select>
      </label>`;
    $('#sure').onchange = (ev) => { t.sure_gun = Number(ev.target.value); kaydet(); };
  } else {
    $('#sure-bolum').innerHTML = `<p class="soluk kucuk-yazi" style="margin:0">${ikon('saat', 16)} Test 30 gün açık kalır, sonra silinir.</p>`;
  }

  $('#baslik').oninput = (ev) => { t.baslik = ev.target.value; kaydet(); };

  // ---------- Sorular ----------
  function soruHtml(s, i) {
    const dy = s.tip === 'dogruyanlis';
    const anket = s.tip === 'anket';
    const sikGorsel = (j) => {
      const id = s.sik_gorseller?.[j];
      if (id) return `<span class="gorsel-onizleme"><img src="/api/dosya/${e(id)}" alt=""><button data-act="sik-gorsel-sil" data-j="${j}" aria-label="Görseli kaldır">×</button></span>`;
      return `<button class="ikon-btn" data-act="sik-gorsel" data-j="${j}" aria-label="Şıkka görsel ekle">${lim.gorsel ? ikon('resim', 20) : ikon('kilit', 18)}</button>`;
    };
    return `
    <article class="soru-kart" data-i="${i}">
      <div class="ust">
        <span class="no">${i + 1}.</span>
        <div class="segment esnek" role="group" aria-label="Soru tipi">
          ${Object.entries(SORU_TIPLERI).map(([k, ad]) => `<button aria-pressed="${s.tip === k}" data-act="tip" data-tip="${k}">${k === 'dogruyanlis' ? 'D / Y' : ad.split(' ')[0]}</button>`).join('')}
        </div>
      </div>
      <textarea class="girdi" data-alan="soru" maxlength="${SINIRLAR.soru}" placeholder="Sorunu yaz (ör. En sevdiğim yemek ne?)" rows="2">${e(s.soru)}</textarea>
      <div class="satir">
        ${s.gorsel_id
    ? `<span class="gorsel-onizleme"><img src="/api/dosya/${e(s.gorsel_id)}" alt=""><button data-act="gorsel-sil" aria-label="Görseli kaldır">×</button></span>`
    : `<button class="btn kucuk hayalet" data-act="gorsel">${lim.gorsel ? ikon('resim', 18) : ikon('kilit', 16)} Soruya görsel</button>`}
      </div>
      ${anket ? '<p class="soluk kucuk-yazi" style="margin:0">Anket: doğru cevabı yok, puanlanmaz. Sonuçta kim neyi seçmiş görünür.</p>' : ''}
      ${dy ? `
        <span class="soluk kucuk-yazi">Doğru cevap hangisi?</span>
        <div class="satir">
          ${['Doğru', 'Yanlış'].map((ad, j) => `<button class="secenek esnek ${s.dogru_index === j ? 'secili' : ''}" data-act="dogru" data-j="${j}" style="justify-content:center">${ad}</button>`).join('')}
        </div>`
    : `
        <div class="yigin kucuk">
          ${s.siklar.map((sik, j) => `
            <div class="sik-satir">
              ${anket ? `<span class="harf soluk kalin" style="width:24px;text-align:center">${HARF[j]}</span>`
    : `<button class="dogru-sec" data-act="dogru" data-j="${j}" aria-pressed="${s.dogru_index === j}" aria-label="${j + 1}. şık doğru cevap">${ikon('tik', 20, 3)}</button>`}
              <input class="girdi esnek" data-alan="sik" data-j="${j}" maxlength="${SINIRLAR.sik}" placeholder="${j + 1}. şık" value="${e(sik)}">
              ${sikGorsel(j)}
              ${s.siklar.length > 2 ? `<button class="ikon-btn kucuk" data-act="sik-sil" data-j="${j}" aria-label="Şıkkı sil">${ikon('kapat', 16)}</button>` : ''}
            </div>`).join('')}
          ${s.siklar.length < 4 ? `<button class="btn kucuk hayalet" data-act="sik-ekle" style="align-self:flex-start">${ikon('arti', 16)} Şık ekle</button>` : ''}
        </div>`}
      ${!anket && s.dogru_index === null ? '<span class="uyari-yazi">Doğru cevabı işaretle</span>' : ''}
      <div class="satir" style="justify-content:flex-end;gap:6px">
        <button class="ikon-btn kucuk" data-act="yukari" aria-label="Yukarı taşı" ${i === 0 ? 'disabled' : ''}>${ikon('yukari', 18)}</button>
        <button class="ikon-btn kucuk" data-act="asagi" aria-label="Aşağı taşı" ${i === t.sorular.length - 1 ? 'disabled' : ''}>${ikon('asagi', 18)}</button>
        <button class="ikon-btn kucuk" data-act="sil" aria-label="Soruyu sil" style="color:var(--kirmizi)">${ikon('cop', 18)}</button>
      </div>
    </article>`;
  }

  function sorulariCiz() {
    $('#sorular').innerHTML = t.sorular.map(soruHtml).join('') || '<p class="soluk">Henüz soru yok.</p>';
    $('#sayac').textContent = `${t.sorular.length} / ${lim.soru}`;
    kaydet();
  }

  function soruEkle(liste) {
    const bos = lim.soru - t.sorular.length;
    if (bos <= 0) {
      if (durum.ben.plan === 'normal') premiumKart(`${lim.soru} sorudan fazlası`);
      else toast(`En fazla ${lim.soru} soru ekleyebilirsin`);
      return 0;
    }
    // Hiç doldurulmamış tek boş soru varsa onun yerine koy
    if (t.sorular.length === 1 && !t.sorular[0].soru && t.sorular[0].siklar.every((x) => !x || x === 'Doğru' || x === 'Yanlış')) t.sorular = [];
    const eklenen = liste.slice(0, lim.soru - t.sorular.length);
    t.sorular.push(...eklenen);
    if (eklenen.length < liste.length) toast(`Sınır yüzünden ${eklenen.length} soru eklendi`);
    sorulariCiz();
    return eklenen.length;
  }

  $('#sorular').addEventListener('input', (ev) => {
    const kart = ev.target.closest('[data-i]');
    if (!kart) return;
    const s = t.sorular[Number(kart.dataset.i)];
    if (ev.target.dataset.alan === 'soru') s.soru = ev.target.value;
    if (ev.target.dataset.alan === 'sik') s.siklar[Number(ev.target.dataset.j)] = ev.target.value;
    kaydet();
  });

  $('#sorular').addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-act]');
    if (!b) return;
    const i = Number(b.closest('[data-i]').dataset.i);
    const s = t.sorular[i];
    const j = Number(b.dataset.j);
    switch (b.dataset.act) {
      case 'tip': {
        const tip = b.dataset.tip;
        if (tip === s.tip) return;
        if (tip === 'dogruyanlis') { s.siklar = ['Doğru', 'Yanlış']; s.sik_gorseller = []; } else if (s.tip === 'dogruyanlis') s.siklar = ['', '', ''];
        s.tip = tip;
        s.dogru_index = null;
        break;
      }
      case 'dogru': s.dogru_index = j; break;
      case 'sik-ekle': if (s.siklar.length < 4) s.siklar.push(''); break;
      case 'sik-sil':
        s.siklar.splice(j, 1);
        s.sik_gorseller?.splice(j, 1);
        if (s.dogru_index === j) s.dogru_index = null;
        else if (s.dogru_index > j) s.dogru_index--;
        break;
      case 'yukari': if (i > 0) [t.sorular[i - 1], t.sorular[i]] = [t.sorular[i], t.sorular[i - 1]]; break;
      case 'asagi': if (i < t.sorular.length - 1) [t.sorular[i + 1], t.sorular[i]] = [t.sorular[i], t.sorular[i + 1]]; break;
      case 'sil': t.sorular.splice(i, 1); break;
      case 'gorsel':
      case 'sik-gorsel': {
        if (!lim.gorsel) return premiumKart('Soru ve şıklara görsel ekleme');
        try {
          const id = await gorselYukle('soru', { maxKenar: 1000, hedefBayt: 200 * 1024 });
          if (!id) return;
          if (b.dataset.act === 'gorsel') s.gorsel_id = id;
          else { s.sik_gorseller ||= []; s.sik_gorseller[j] = id; }
        } catch (err) { return toast(err.message); }
        break;
      }
      case 'gorsel-sil': s.gorsel_id = null; break;
      case 'sik-gorsel-sil': s.sik_gorseller[j] = null; break;
      default: return;
    }
    sorulariCiz();
  });

  $('#ekle').onclick = () => {
    if (soruEkle([yeniSoru()])) setTimeout(() => el.querySelector('.soru-kart:last-child textarea')?.focus(), 50);
  };
  $('#sifirla').onclick = async () => {
    if (!(await onay('Taslak silinsin mi?', { evet: 'Temizle', tehlike: true }))) return;
    localStorage.removeItem(TASLAK);
    git('/test/yeni', { degistir: true });
  };

  // ---------- Hazır sorular ----------
  $('#hazir').onclick = async () => {
    const m = modal(`<h2>Hazır sorular</h2><div id="hl"><div class="yukleniyor"><div class="donen"></div></div></div>`);
    try {
      const r = await api('/api/hazir-sorular');
      const hl = m.el.querySelector('#hl');
      if (!r.sorular.length) { hl.innerHTML = '<p class="soluk">Soru havuzu boş. Yönetici ekleyebilir.</p>'; return; }
      hl.innerHTML = `
        <div class="yigin kucuk">${r.sorular.map((s, k) => `
          <label class="duz-kart" style="cursor:pointer">
            <input type="checkbox" value="${k}" style="width:22px;height:22px;accent-color:var(--vurgu)">
            <span class="metinler"><b>${e(s.soru)}</b><span>${e(SORU_TIPLERI[s.tip])} · ${s.siklar.map(e).join(' / ')}</span></span>
          </label>`).join('')}</div>
        <button class="btn tam" id="hazir-ekle" style="position:sticky;bottom:0">Seçilenleri ekle</button>`;
      hl.querySelector('#hazir-ekle').onclick = () => {
        const secilen = [...hl.querySelectorAll('input:checked')].map((x) => r.sorular[Number(x.value)]);
        if (!secilen.length) return toast('Soru seçmedin');
        const n = soruEkle(secilen.map((s) => ({ ...yeniSoru(s.tip), soru: s.soru, siklar: [...s.siklar], dogru_index: s.tip === 'anket' ? null : s.dogru_index })));
        if (n) toast(`${n} soru eklendi. Doğru cevapları kendine göre işaretle.`);
        m.kapat();
      };
    } catch (err) { m.el.querySelector('#hl').innerHTML = `<div class="hata-kutu">${e(err.message)}</div>`; }
  };

  // ---------- Kumru ile öner ----------
  $('#kumru')?.addEventListener('click', () => kumruOner());
  function kumruOner() {
    const m = modal(`
      ${kumruBaslik('Soru önersin')}
      <label class="alan"><span>Kendinden biraz bahset (isteğe bağlı)</span>
        <textarea class="girdi" id="ipucu" maxlength="400" placeholder="Ör. futbol severim, kahve bağımlısıyım, en sevdiğim dizi..."></textarea>
      </label>
      <label class="alan"><span>Kaç soru?</span>
        <select class="secim" id="adet"><option>3</option><option selected>5</option><option>8</option><option>10</option></select>
      </label>
      <button class="btn tam mor" id="oner">${ikon('kumru', 20)} Öner</button>
      <div id="oneriler"></div>
      <p class="kumru-uyari">${KUMRU_UYARI}</p>`);
    const ic = m.el;
    let oneriler = [];
    ic.querySelector('#oner').onclick = async () => {
      const btn = ic.querySelector('#oner');
      const kutu = ic.querySelector('#oneriler');
      btn.disabled = true;
      kutu.innerHTML = '<div class="satir soluk"><div class="donen kucuk"></div> Kumru düşünüyor (öyle diyor)…</div>';
      try {
        const r = await api('/api/ai/soru-oner', {
          method: 'POST',
          body: { ipucu: ic.querySelector('#ipucu').value, adet: Number(ic.querySelector('#adet').value), mevcut: t.sorular.map((s) => s.soru).filter(Boolean) },
        });
        oneriler = r.sorular;
        kutu.innerHTML = `
          <div class="yigin kucuk">${oneriler.map((s, k) => `
            <label class="duz-kart" style="cursor:pointer;align-items:flex-start">
              <input type="checkbox" value="${k}" checked style="width:22px;height:22px;accent-color:var(--vurgu);margin-top:2px">
              <span class="metinler"><b>${e(s.soru)}</b><span>${e(SORU_TIPLERI[s.tip])} · ${s.siklar.map(e).join(' / ')}</span></span>
            </label>`).join('')}</div>
          <p class="soluk kucuk-yazi">Ekledikten sonra soruları düzenleyebilir, doğru cevabı kendin işaretlersin.</p>
          <button class="btn tam" id="oneri-ekle">Seçilenleri teste ekle</button>`;
        btn.textContent = 'Yeniden öner';
        kutu.querySelector('#oneri-ekle').onclick = () => {
          const secilen = [...kutu.querySelectorAll('input:checked')].map((x) => oneriler[Number(x.value)]);
          if (!secilen.length) return toast('Öneri seçmedin');
          const n = soruEkle(secilen.map((s) => ({ ...yeniSoru(s.tip), soru: s.soru, siklar: [...s.siklar] })));
          if (n) toast(`${n} soru eklendi. Doğru cevapları işaretlemeyi unutma.`);
          m.kapat();
        };
      } catch (err) {
        kutu.innerHTML = `<div class="hata-kutu">${e(err.message)}</div>`;
      }
      btn.disabled = false;
    };
  }

  // ---------- Kaydet ----------
  $('#kaydet').onclick = async () => {
    const hataEl = $('#hata');
    hataEl.classList.add('gizli');
    const goster = (m) => { hataEl.textContent = m; hataEl.classList.remove('gizli'); };
    if (!t.sorular.length) return goster('En az bir soru ekle');
    for (let i = 0; i < t.sorular.length; i++) {
      const s = t.sorular[i];
      if (!s.soru.trim()) return goster(`${i + 1}. sorunun metni boş`);
      if (s.tip !== 'dogruyanlis' && s.siklar.some((x) => !x.trim())) return goster(`${i + 1}. sorunun boş şıkkı var`);
      if (s.tip !== 'anket' && s.dogru_index === null) return goster(`${i + 1}. sorunun doğru cevabını işaretle`);
    }
    const btn = $('#kaydet');
    btn.disabled = true;
    try {
      const r = await api('/api/testler', {
        method: 'POST',
        body: {
          baslik: t.baslik,
          kapak_id: t.kapak_id,
          renk: t.renk,
          sure_gun: lim.maxGun > 30 ? t.sure_gun : undefined,
          sorular: t.sorular.map((s) => ({
            tip: s.tip, soru: s.soru, siklar: s.siklar, dogru_index: s.dogru_index,
            gorsel_id: s.gorsel_id, sik_gorseller: s.sik_gorseller,
          })),
        },
      });
      localStorage.removeItem(TASLAK);
      git(`/test/${r.id}?yeni=1`);
    } catch (err) {
      if (err.veri?.premium) premiumKart('Daha fazlası');
      goster(err.message);
      btn.disabled = false;
    }
  };

  sorulariCiz();
}
