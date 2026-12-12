// Test oluşturma: sorular ‹ › ile tek tek düzenlenir; altta soru numaraları (eksik olan işaretli).
import { api } from '../api.js';
import {
  e, ikon, toast, modal, premiumKart, kapakHtml, KAPAK_RENKLERI, resimSikistir, dosyaSec, onay, ustBar, rozet,
} from '../ui.js';
import { durum } from '../durum.js';
import { git } from '../app.js';
import { SINIRLAR, SORU_TIPLERI } from '../planlar.js';
import { kumruBaslik, KUMRU_UYARI } from './kumru.js';

const TASLAK = 'test-taslak';
const HARF = 'ABCD';
const TIP_AD = { coktan: 'Çoktan seçmeli', dogruyanlis: 'Doğru / Yanlış', anket: 'Anket' };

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

// Sorunun eksiği (yoksa boş): kaydetmeden önce ve numaralarda kırmızı nokta için
function eksik(s) {
  if (!s.soru.trim()) return 'Soru metni boş';
  if (s.tip !== 'dogruyanlis' && s.siklar.some((x, j) => !x.trim() && !s.sik_gorseller?.[j])) return 'Boş şık var (yazı ya da resim koy)';
  if (s.tip !== 'anket' && s.dogru_index === null) return 'Doğru cevabı işaretle';
  return '';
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
  let aktif = Math.min(t.aktif || 0, t.sorular.length - 1);
  const kaydet = () => { t.aktif = aktif; localStorage.setItem(TASLAK, JSON.stringify(t)); };

  el.innerHTML = `
  <div class="sayfa dar">
    ${ustBar({ baslik: 'Yeni test', geri: '/testler', menu: false, sag: '<button class="btn kucuk hayalet" id="sifirla">Temizle</button>' })}
    <label class="alan"><span>Test başlığı</span>
      <input class="girdi" id="baslik" maxlength="${SINIRLAR.baslik}" value="${e(t.baslik)}">
    </label>
    <details class="kart ince" id="ayarlar-kutu">
      <summary class="kalin" style="cursor:pointer">Kapak ve süre</summary>
      <div class="yigin" style="margin-top:12px">
        <section class="yigin kucuk" id="kapak-bolum"></section>
        <section id="sure-bolum"></section>
      </div>
    </details>
    <div class="satir arali" style="margin-top:4px"><h2 class="alt-baslik">Sorular</h2><span class="soluk kucuk-yazi" id="sayac"></span></div>
    <div class="soru-noktalar" id="noktalar" role="tablist" aria-label="Sorular"></div>
    <div id="editor"></div>
    <div class="satir sar" style="gap:8px">
      <button class="btn kucuk ikincil" id="hazir">${ikon('liste', 18)} Hazır sorulardan ekle</button>
      ${durum.ozellikler.kumru ? `<button class="btn kucuk ikincil" id="kumru" style="color:var(--mor)">${ikon('kumru', 18)} Kumru önersin</button>` : ''}
    </div>
    <div id="hata" class="hata-kutu gizli" role="alert"></div>
    <div class="kaydet-cubuk"><button class="btn tam buyuk" id="kaydet">${ikon('tik', 22, 2.5)} Testi kaydet</button></div>
  </div>`;

  const $ = (s) => el.querySelector(s);

  // ---------- Kapak ----------
  function kapakCiz() {
    $('#kapak-bolum').innerHTML = `
      <div class="satir" style="align-items:stretch">
        <div style="width:96px;flex:none">${kapakHtml({ kapak_id: t.kapak_id, renk: t.renk }, { sinif: 'orta-kapak' })}</div>
        <div class="yigin kucuk esnek">
          ${t.kapak_id ? '' : `<div class="renk-sec" role="group" aria-label="Kapak rengi">${KAPAK_RENKLERI.map((r, i) => `
            <button style="background:${r[0]}" aria-label="Renk ${i + 1}" aria-pressed="${t.renk === i}" data-renk="${i}"></button>`).join('')}</div>`}
          <div class="satir" style="gap:6px">
            <button class="btn kucuk ikincil" id="kapak-sec">${lim.kapak ? ikon('resim', 18) : ikon('kilit', 16)} ${t.kapak_id ? 'Değiştir' : 'Fotoğraf koy'}</button>
            ${t.kapak_id ? '<button class="btn kucuk tehlike" id="kapak-kaldir">Kaldır</button>' : ''}
          </div>
        </div>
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
      <label class="alan"><span>Test süresi ${rozet('kral')}</span>
        <select class="secim" id="sure">${secenek.map((g) => `<option value="${g}" ${Number(t.sure_gun) === g ? 'selected' : ''}>${g} gün</option>`).join('')}</select>
      </label>`;
    $('#sure').onchange = (ev) => { t.sure_gun = Number(ev.target.value); kaydet(); };
  } else {
    $('#sure-bolum').innerHTML = `<p class="soluk kucuk-yazi satir" style="margin:0;gap:6px">${ikon('saat', 16)} Test 30 gün açık kalır, sonra silinir.</p>`;
  }

  $('#baslik').oninput = (ev) => { t.baslik = ev.target.value; kaydet(); };

  // ---------- Soru numaraları ----------
  function noktalariCiz() {
    $('#noktalar').innerHTML = t.sorular.map((s, i) => `
      <button class="soru-nokta ${eksik(s) ? 'eksik' : ''}" role="tab" aria-current="${i === aktif}" aria-label="Soru ${i + 1}${eksik(s) ? ' (eksik)' : ''}" data-git="${i}">${i + 1}</button>`).join('')
      + (t.sorular.length < lim.soru ? `<button class="soru-nokta ekle" data-yeni aria-label="Yeni soru ekle">${ikon('arti', 16, 2.5)}</button>` : '');
    $('#sayac').textContent = `${t.sorular.length} / ${lim.soru}`;
    $('#noktalar').querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  // ---------- Tek soru editörü ----------
  function editorCiz() {
    const s = t.sorular[aktif];
    const n = t.sorular.length;
    if (!s) { $('#editor').innerHTML = ''; return; }
    const dy = s.tip === 'dogruyanlis';
    const anket = s.tip === 'anket';
    const sikResim = (j) => {
      const id = s.sik_gorseller?.[j];
      return `<button class="sik-resim ${id ? 'dolu' : ''}" data-act="sik-gorsel" data-j="${j}" aria-label="${id ? 'Şık resmini kaldır' : 'Şıkka resim ekle'}" title="${id ? 'Resmi kaldır' : 'Resim ekle'}">
        ${id ? `<img src="/api/dosya/${e(id)}" alt="">` : ikon('resim', 20)}${!id && !lim.gorsel ? `<span class="kilit">${ikon('kilit', 11, 2.5)}</span>` : ''}</button>`;
    };
    const ipucu = eksik(s);
    $('#editor').innerHTML = `
    <article class="soru-kart">
      <div class="soru-gezgin">
        <button class="ikon-btn" data-act="onceki" aria-label="Önceki soru" ${aktif === 0 ? 'disabled' : ''}>${ikon('geri', 22)}</button>
        <div class="baslik">Soru ${aktif + 1} / ${n}<small>${TIP_AD[s.tip]}</small></div>
        <button class="ikon-btn" data-act="sonraki" aria-label="Sonraki soru" ${aktif === n - 1 ? 'disabled' : ''}>${ikon('ok', 22)}</button>
      </div>
      <div class="segment" role="group" aria-label="Soru tipi">
        ${Object.keys(SORU_TIPLERI).map((k) => `<button aria-pressed="${s.tip === k}" data-act="tip" data-tip="${k}">${k === 'dogruyanlis' ? 'Doğru/Yanlış' : k === 'coktan' ? 'Çoktan seçmeli' : 'Anket'}</button>`).join('')}
      </div>
      <textarea class="girdi" data-alan="soru" maxlength="${SINIRLAR.soru}" placeholder="Sorunu yaz (ör. En sevdiğim yemek hangisi?)" rows="2">${e(s.soru)}</textarea>
      <div class="satir">
        ${s.gorsel_id
    ? `<span class="gorsel-onizleme"><img src="/api/dosya/${e(s.gorsel_id)}" alt=""><button data-act="gorsel-sil" aria-label="Görseli kaldır">×</button></span>`
    : `<button class="btn kucuk hayalet" data-act="gorsel" style="padding-left:4px">${lim.gorsel ? ikon('resim', 18) : ikon('kilit', 16)} Soruya resim ekle</button>`}
      </div>
      ${anket ? '<p class="soluk kucuk-yazi" style="margin:0">Anketin doğru cevabı yok, puanlanmaz. Sonuçta kim neyi seçmiş görürsün.</p>' : ''}
      ${dy ? `
        <span class="soluk kucuk-yazi">Doğrusu hangisi? Dokunarak seç.</span>
        <div class="satir">
          ${['Doğru', 'Yanlış'].map((ad, j) => `<button class="secenek esnek ${s.dogru_index === j ? 'secili' : ''}" data-act="dogru" data-j="${j}" style="justify-content:center">${s.dogru_index === j ? ikon('tik', 18, 3) : ''}${ad}</button>`).join('')}
        </div>`
    : `
        <span class="soluk kucuk-yazi">${anket ? 'Seçenekler' : 'Şıklar · doğru olanın solundaki daireye dokun'}</span>
        <div class="yigin kucuk">
          ${s.siklar.map((sik, j) => `
            <div class="sik-satir">
              ${anket ? `<span class="harf soluk kalin" style="width:30px;text-align:center;flex:none">${HARF[j]}</span>`
    : `<button class="dogru-sec" data-act="dogru" data-j="${j}" aria-pressed="${s.dogru_index === j}" aria-label="${HARF[j]} şıkkı doğru cevap">${ikon('tik', 16, 3)}</button>`}
              <input class="girdi esnek" data-alan="sik" data-j="${j}" maxlength="${SINIRLAR.sik}" placeholder="${HARF[j]} şıkkı${s.sik_gorseller?.[j] ? ' (isteğe bağlı)' : ''}" value="${e(sik)}">
              ${sikResim(j)}
              ${s.siklar.length > 2 ? `<button class="ikon-btn kucuk" data-act="sik-sil" data-j="${j}" aria-label="${HARF[j]} şıkkını sil" style="background:none">${ikon('kapat', 16)}</button>` : ''}
            </div>`).join('')}
          ${s.siklar.length < 4 ? `<button class="btn kucuk hayalet" data-act="sik-ekle" style="align-self:flex-start;padding-left:4px">${ikon('arti', 16)} Şık ekle</button>` : ''}
        </div>`}
      <span class="uyari-yazi" data-ipucu>${e(ipucu)}</span>
      <div class="satir arali" style="border-top:1px solid var(--cizgi);padding-top:10px">
        <button class="btn kucuk tehlike" data-act="sil" ${n === 1 && !s.soru ? 'disabled' : ''}>${ikon('cop', 16)} Soruyu sil</button>
        ${n < lim.soru ? `<button class="btn kucuk" data-act="yeni">${ikon('arti', 16, 2.5)} Yeni soru</button>` : `<span class="soluk kucuk-yazi">Soru sınırı doldu</span>`}
      </div>
    </article>`;
  }

  function ciz() {
    if (aktif > t.sorular.length - 1) aktif = Math.max(0, t.sorular.length - 1);
    noktalariCiz();
    editorCiz();
    kaydet();
  }

  function soruyaGit(i) {
    aktif = Math.max(0, Math.min(t.sorular.length - 1, i));
    ciz();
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
    const ilk = t.sorular.length;
    t.sorular.push(...eklenen);
    if (eklenen.length < liste.length) toast(`Sınır yüzünden ${eklenen.length} soru eklendi`);
    soruyaGit(ilk);
    return eklenen.length;
  }

  $('#noktalar').addEventListener('click', (ev) => {
    const g = ev.target.closest('[data-git]');
    if (g) return soruyaGit(Number(g.dataset.git));
    if (ev.target.closest('[data-yeni]')) {
      if (soruEkle([yeniSoru()])) setTimeout(() => $('#editor textarea')?.focus(), 30);
    }
  });

  $('#editor').addEventListener('input', (ev) => {
    const s = t.sorular[aktif];
    if (ev.target.dataset.alan === 'soru') s.soru = ev.target.value;
    if (ev.target.dataset.alan === 'sik') s.siklar[Number(ev.target.dataset.j)] = ev.target.value;
    kaydet();
    // Eksik işaretini yazarken güncelle (editörü yeniden çizmeden)
    const n = $(`#noktalar [data-git="${aktif}"]`);
    if (n) n.classList.toggle('eksik', !!eksik(s));
    const ip = $('#editor [data-ipucu]');
    if (ip) ip.textContent = eksik(s);
  });

  $('#editor').addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-act]');
    if (!b) return;
    const s = t.sorular[aktif];
    const j = Number(b.dataset.j);
    switch (b.dataset.act) {
      case 'onceki': return soruyaGit(aktif - 1);
      case 'sonraki': return soruyaGit(aktif + 1);
      case 'yeni':
        if (soruEkle([yeniSoru()])) setTimeout(() => $('#editor textarea')?.focus(), 30);
        return;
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
      case 'sil':
        if ((s.soru || s.siklar.some((x) => x && x !== 'Doğru' && x !== 'Yanlış')) && !(await onay(`${aktif + 1}. soru silinsin mi?`, { evet: 'Sil', tehlike: true }))) return;
        t.sorular.splice(aktif, 1);
        if (!t.sorular.length) t.sorular.push(yeniSoru());
        break;
      case 'gorsel':
      case 'sik-gorsel': {
        if (b.dataset.act === 'sik-gorsel' && s.sik_gorseller?.[j]) { s.sik_gorseller[j] = null; break; }
        if (!lim.gorsel) return premiumKart('Soru ve şıklara resim ekleme');
        try {
          const id = await gorselYukle('soru', { maxKenar: 1000, hedefBayt: 200 * 1024 });
          if (!id) return;
          if (b.dataset.act === 'gorsel') s.gorsel_id = id;
          else { s.sik_gorseller ||= []; s.sik_gorseller[j] = id; }
        } catch (err) { return toast(err.message); }
        break;
      }
      case 'gorsel-sil': s.gorsel_id = null; break;
      default: return;
    }
    ciz();
  });

  $('#sifirla').onclick = async () => {
    if (!(await onay('Taslak silinsin mi?', { evet: 'Temizle', tehlike: true }))) return;
    localStorage.removeItem(TASLAK);
    git('/test/yeni', { degistir: true });
  };

  // ---------- Hazır sorular (kategoriye göre) ----------
  $('#hazir').onclick = async () => {
    const m = modal(`<h2>Hazır sorular</h2><div id="hl"><div class="yukleniyor"><div class="donen"></div></div></div>`);
    try {
      const r = await api('/api/hazir-sorular');
      const hl = m.el.querySelector('#hl');
      if (!r.sorular.length) { hl.innerHTML = '<p class="soluk">Soru havuzu boş. Yönetici ekleyebilir.</p>'; return; }
      const kategoriler = [...new Set(r.sorular.map((s) => s.kategori || 'Genel'))];
      let secKat = 'Tümü';
      const mevcut = new Set(t.sorular.map((s) => s.soru.trim()));
      const secilen = new Set();
      const listeCiz = () => {
        hl.innerHTML = `
          <div class="cipler" style="margin:0 -16px 10px">${['Tümü', ...kategoriler].map((k) => `<button class="cip" aria-pressed="${secKat === k}" data-kat="${e(k)}">${e(k)}</button>`).join('')}</div>
          <div class="yigin kucuk">${r.sorular.map((s, k) => ((secKat === 'Tümü' || (s.kategori || 'Genel') === secKat) ? `
            <label class="duz-kart" style="cursor:pointer;align-items:flex-start;${mevcut.has(s.soru) ? 'opacity:.5' : ''}">
              <input type="checkbox" value="${k}" ${secilen.has(k) ? 'checked' : ''} ${mevcut.has(s.soru) ? 'disabled' : ''} style="width:22px;height:22px;accent-color:var(--vurgu);margin-top:2px;flex:none">
              <span class="metinler"><b>${e(s.soru)}</b><span>${e(TIP_AD[s.tip])} · ${s.siklar.map(e).join(' / ')}${mevcut.has(s.soru) ? ' · testte var' : ''}</span></span>
            </label>` : '')).join('')}</div>
          <p class="soluk kucuk-yazi" style="margin:4px 0 0">Ekledikten sonra şıkları kendine göre değiştirebilir, doğru cevabı işaretlersin.</p>
          <button class="btn tam" id="hazir-ekle" style="position:sticky;bottom:0">${secilen.size ? `${secilen.size} soruyu ekle` : 'Seçilenleri ekle'}</button>`;
      };
      listeCiz();
      hl.addEventListener('click', (ev) => {
        const k = ev.target.closest('[data-kat]');
        if (k) { secKat = k.dataset.kat; listeCiz(); return; }
        if (ev.target.closest('#hazir-ekle')) {
          if (!secilen.size) return toast('Soru seçmedin');
          const liste = [...secilen].map((x) => r.sorular[x]);
          const n = soruEkle(liste.map((s) => ({ ...yeniSoru(s.tip), soru: s.soru, siklar: [...s.siklar], dogru_index: s.tip === 'anket' ? null : s.dogru_index ?? null })));
          if (n) toast(`${n} soru eklendi. Kırmızı noktalı sorularda doğru cevabı işaretle.`);
          m.kapat();
        }
      });
      hl.addEventListener('change', (ev) => {
        if (ev.target.type !== 'checkbox') return;
        const k = Number(ev.target.value);
        if (ev.target.checked) secilen.add(k); else secilen.delete(k);
        hl.querySelector('#hazir-ekle').textContent = secilen.size ? `${secilen.size} soruyu ekle` : 'Seçilenleri ekle';
      });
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
              <input type="checkbox" value="${k}" checked style="width:22px;height:22px;accent-color:var(--vurgu);margin-top:2px;flex:none">
              <span class="metinler"><b>${e(s.soru)}</b><span>${e(TIP_AD[s.tip])} · ${s.siklar.map(e).join(' / ')}</span></span>
            </label>`).join('')}</div>
          <p class="soluk kucuk-yazi">Ekledikten sonra soruları düzenleyebilir, doğru cevabı kendin işaretlersin.</p>
          <button class="btn tam" id="oneri-ekle">Seçilenleri teste ekle</button>`;
        btn.textContent = 'Yeniden öner';
        kutu.querySelector('#oneri-ekle').onclick = () => {
          const secilen = [...kutu.querySelectorAll('input:checked')].map((x) => oneriler[Number(x.value)]);
          if (!secilen.length) return toast('Öneri seçmedin');
          const n = soruEkle(secilen.map((s) => ({ ...yeniSoru(s.tip), soru: s.soru, siklar: [...s.siklar] })));
          if (n) toast(`${n} soru eklendi. Kırmızı noktalı sorularda doğru cevabı işaretle.`);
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
    const goster = (m) => { hataEl.textContent = m; hataEl.classList.remove('gizli'); toast(m); };
    if (!t.sorular.length) return goster('En az bir soru ekle');
    if (!t.baslik.trim()) return goster('Test başlığını yaz');
    for (let i = 0; i < t.sorular.length; i++) {
      const sorun = eksik(t.sorular[i]);
      if (sorun) { soruyaGit(i); return goster(`${i + 1}. soru: ${sorun}`); }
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

  ciz();
}
