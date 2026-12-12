// Kumru v2 AI sohbet ekranı + diğer ekranların kullandığı Kumru parçaları
import { api } from '../api.js';
import {
  e, ikon, toast, hakKart, modal, acilirMenu, temaAl, temaUygula, dosyaSec, resimSikistir, tarihSaatGirdi, planZamanYaz,
  yaziBoyutuUygula, YAZI_BOYUTLARI, uygulamaIcindeMi,
} from '../ui.js';
import { git } from '../app.js';
import { durum } from '../durum.js';
import { konus, sustur, konusuyorMu, konusmaVar } from '../konusma.js';
import { kayitVar, mikrofonAc, kaydediciOlustur, titret } from '../kayit.js';
import { mdHtml, duzMetin } from '../naber/gorunum.js';
import { SINIRLAR } from '../planlar.js';

export const KUMRU_UYARI = 'Kumru beyinsizdir ve hata yapabilir.';
const GECMIS = 'kumru-gecmis';
const DAKIKA = 60 * 1000;
const PLAN_MAX = 7 * 24 * 60 * DAKIKA;

export function kumruBaslik(alt = 'Uygulamanın yapay zekası') {
  return `
  <div class="kumru-ust">
    <span class="kumru-logo">${ikon('kumru', 22)}</span>
    <div class="yigin" style="gap:0"><span class="kumru-ad">Kumru v2 AI</span><span class="soluk kucuk-yazi">${e(alt)}</span></div>
  </div>`;
}

const ORNEKLER = [
  'Neler yapabilirsin?',
  'Nasıl test oluştururum?',
  'Yarın sabah birine mesaj zamanla',
  'Bana bir test sorusu öner',
];

function gecmisOku() {
  try { return JSON.parse(localStorage.getItem(`${GECMIS}:${durum.ben.id}`)) || []; } catch { return []; }
}
// Büyük fotoğrafı sadece en son fotoğraflı mesajda tut (Kumru'ya tekrar gidebilsin); eskilerde küçüğü kalır
function gecmisYaz(g) {
  const son = g.slice(-40);
  let fotoGordu = false;
  for (let i = son.length - 1; i >= 0; i--) {
    if (!son[i].gorsel) continue;
    if (fotoGordu) delete son[i].gorsel;
    fotoGordu = true;
  }
  try {
    localStorage.setItem(`${GECMIS}:${durum.ben.id}`, JSON.stringify(son));
  } catch {
    son.forEach((m) => delete m.gorsel); // yer kalmadıysa büyük fotoğrafları bırak
    try { localStorage.setItem(`${GECMIS}:${durum.ben.id}`, JSON.stringify(son)); } catch { /* */ }
  }
}

const blobUrl = (blob) => new Promise((coz, red) => {
  const r = new FileReader();
  r.onload = () => coz(r.result);
  r.onerror = red;
  r.readAsDataURL(blob);
});

export default async function kumru(el) {
  if (!durum.ozellikler.kumru) {
    el.innerHTML = `<div class="sayfa ic"><div class="bos-durum"><div class="ikon-buyuk">${ikon('kumru', 36)}</div><b>Kumru şu an kapalı</b><p style="margin:0">Yönetici yapay zeka anahtarını girmemiş.</p><a class="btn" href="/naberapp">Geri dön</a></div></div>`;
    return;
  }
  let gecmis = gecmisOku();
  let mod = kayitVar && localStorage.getItem('kumru-mod') === 'sesli' ? 'sesli' : 'yazili';
  let foto = null; // gönderilmeyi bekleyen fotoğraf { gorsel, kucuk }
  el.innerHTML = `
  <div class="sayfa dar kumru-sayfa" style="min-height:calc(100dvh - 90px)">
    <header class="ust-bar geri-li">
      <a class="ust-btn" href="/naberapp" aria-label="Geri">${ikon('geri', 24)}</a>
      <span class="avatar kumru-avatar" style="width:40px;height:40px;flex:none">${ikon('kumru', 22)}</span>
      <div class="esnek yigin" style="gap:0;min-width:0"><b class="tasma" style="font-size:16.5px">Kumru v2 AI</b><span class="soluk kucuk-yazi tasma" id="kumru-alt">Uygulamanın yapay zekası</span></div>
      <button class="ust-btn" id="kumru-menu" aria-label="Kumru menüsü">${ikon('menu', 22)}</button>
    </header>
    ${kayitVar ? `<div class="segment" role="group" aria-label="Sohbet modu" style="margin-top:8px">
      <button data-mod="yazili">${ikon('sohbet', 18)} Yazılı</button>
      <button data-mod="sesli">${ikon('mikrofon', 18)} Sesli sohbet</button>
    </div>` : ''}
    <div class="balonlar esnek" id="balonlar"></div>
    <div class="yazma-cubugu">
      <div class="satir sar" id="ornekler"></div>
      <div class="foto-onizleme gizli" id="foto-onizleme"></div>
      <form class="yazma-satir" id="form">
        <div class="yazma-kutu">
          <label class="ekran-okuyucu" for="soru">Kumru'ya yaz</label>
          <textarea class="yazma-girdi" id="soru" rows="1" maxlength="1000" placeholder="Kumru'ya yaz"></textarea>
          <button class="yazma-ikon" type="button" id="atac" aria-label="Fotoğraf ekle" title="Fotoğraf ekle">${ikon('atac', 22)}</button>
          <button class="yazma-ikon" type="button" id="kamera" aria-label="Fotoğraf çek" title="Kamera">${ikon('kamera', 22)}</button>
        </div>
        <button class="gonder-btn" aria-label="Gönder">${ikon('gonder', 22)}</button>
      </form>
      <div class="yigin orta gizli" id="telsiz" style="gap:10px;padding:8px 0">
        <p class="soluk kucuk-yazi orta" id="telsiz-durum" aria-live="polite">Basılı tut, konuş, bırakınca gider</p>
        <button class="telsiz-btn" id="telsiz-btn" type="button" aria-label="Basılı tut ve konuş">${ikon('mikrofon', 40)}</button>
      </div>
      <p class="kumru-uyari">${KUMRU_UYARI}</p>
    </div>
  </div>`;
  const balonlar = el.querySelector('#balonlar');
  const girdi = el.querySelector('#soru');
  const fotoEl = el.querySelector('#foto-onizleme');
  const telsizDurum = el.querySelector('#telsiz-durum');
  const telsizBtn = el.querySelector('#telsiz-btn');
  let okunan = -1; // sesli okunan cevabın sırası

  function modCiz() {
    el.querySelectorAll('[data-mod]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mod === mod)));
    el.querySelector('#form').classList.toggle('gizli', mod === 'sesli');
    el.querySelector('#telsiz').classList.toggle('gizli', mod !== 'sesli');
    el.querySelector('#ornekler').classList.toggle('gizli', mod === 'sesli');
    fotoEl.classList.toggle('gizli', mod === 'sesli' || !foto);
  }

  // ---------- Eylem kartları: Kumru hazırlar, kullanıcı onaylar ----------
  // Android uygulamasının yerel köprüsü (yoksa tarayıcıdayız)
  const yerel = () => window.Capacitor?.Plugins?.NaberYerel || null;
  const eylemListesi = (m) => m.eylemler || (m.eylem ? [m.eylem] : []);
  const SESSIZ = { '8s': '8 saat', '1h': '1 hafta', hep: 'Her zaman', kapat: 'Sesi aç' };
  const butonlar = (k, onay) => `<div class="satir">
      <button type="button" class="btn ikincil esnek" data-e-iptal="${k}">Vazgeç</button>
      <button class="btn esnek" ${onay.tip === 'button' ? `type="button" data-e-onay="${k}"` : ''}>${onay.yazi}</button></div>`;
  const sohbetSec = (a) => `<label class="alan"><span>${a.tur === 'sessiz' ? 'Sohbet' : 'Kime'}</span>
      <select class="secim" name="sohbet" required><option value="">Seç…</option>
      ${(a.secenekler || []).map((s) => `<option value="${e(s.id)}" ${s.id === a.sohbet_id ? 'selected' : ''}>${e(s.ad)}</option>`).join('')}
      </select></label>`;

  function eylemKart(a, k, eski) {
    // Seçenekli soru: cevaplanınca ya da yeni mesaj gelince düğmeler kilitlenir, soru görünür kalır
    if (a.tur === 'soru') {
      const kapali = !!a.durum || eski;
      return `<div class="eylem-kart soru-kart" data-eylem="${k}"><b>${e(a.soru)}</b>
        <div class="soru-secenekler">${(a.secenekler || []).map((s, j) => `<button type="button" class="btn ${a.secilen === j ? '' : 'ikincil'}"
          data-e-secenek="${k}" data-j="${j}" ${kapali ? 'disabled' : ''}>${e(s)}</button>`).join('')}</div>
        ${kapali ? '' : '<span class="soluk kucuk-yazi">Ya da kendin yaz.</span>'}</div>`;
    }
    if (a.durum === 'tamam') {
      return `<div class="eylem-kart tamam">${ikon('tik', 18, 2.5)}<span>${e(a.sonuc?.yazi || 'Tamam')}</span>
        ${a.sonuc?.link ? `<a href="${e(a.sonuc.link)}">${e(a.sonuc.linkYazi || 'Aç')}</a>` : ''}</div>`;
    }
    if (a.durum === 'iptal') return `<div class="eylem-kart iptal">${ikon('kapat', 16)} Vazgeçildi</div>`;
    const simdi = Date.now();
    if (a.tur === 'zamanla') {
      return `<form class="eylem-kart" data-eylem="${k}">
        <b class="satir" style="gap:6px">${ikon('saat', 18)} Tarihli mesaj</b>
        ${sohbetSec(a)}
        <label class="alan"><span>Ne zaman</span>
          <input class="girdi" type="datetime-local" name="zaman" required value="${a.zaman ? tarihSaatGirdi(a.zaman) : ''}"
            min="${tarihSaatGirdi(simdi + DAKIKA)}" max="${tarihSaatGirdi(simdi + PLAN_MAX)}"></label>
        <label class="alan"><span>Mesaj</span>
          <textarea class="girdi" name="metin" rows="2" maxlength="${SINIRLAR.mesaj}" required>${e(a.metin || '')}</textarea></label>
        ${butonlar(k, { yazi: `${ikon('saat', 18)} Zamanla` })}
      </form>`;
    }
    if (a.tur === 'sessiz') {
      return `<form class="eylem-kart" data-eylem="${k}">
        <b class="satir" style="gap:6px">${ikon('ses', 18)} Bildirimler</b>
        ${sohbetSec(a)}
        <label class="alan"><span>Süre</span><select class="secim" name="sure">
          ${Object.entries(SESSIZ).map(([s, ad]) => `<option value="${s}" ${s === a.sure ? 'selected' : ''}>${ad}</option>`).join('')}
        </select></label>
        ${butonlar(k, { yazi: a.sure === 'kapat' ? 'Sesi aç' : 'Sessize al' })}
      </form>`;
    }
    if (a.tur === 'ayar') {
      return `<div class="eylem-kart" data-eylem="${k}">
        ${a.tema ? `<b class="satir" style="gap:6px">${ikon(a.tema === 'acik' ? 'gunes' : 'ay', 18)} Tema: ${a.tema === 'acik' ? 'Açık' : 'Karanlık'}</b>` : ''}
        ${a.yazi_boyutu ? `<b class="satir" style="gap:6px">${ikon('yazi', 18)} Yazı boyutu: ${e(YAZI_BOYUTLARI[a.yazi_boyutu] || '')}</b>` : ''}
        ${butonlar(k, { tip: 'button', yazi: 'Uygula' })}</div>`;
    }
    if (a.tur === 'sayfa') {
      return `<div class="eylem-kart" data-eylem="${k}"><b class="satir" style="gap:6px">${ikon('ok', 18)} ${e(a.ad)}</b>
        ${butonlar(k, { tip: 'button', yazi: 'Aç' })}</div>`;
    }
    if (a.tur === 'alarm') {
      const telefonda = !!yerel();
      return `<div class="eylem-kart" data-eylem="${k}"><b class="satir" style="gap:6px">${ikon('saat', 18)} ${e(a.etiket)} · ${e(planZamanYaz(a.zaman))}</b>
        ${telefonda ? '' : '<span class="soluk kucuk-yazi">Tarayıcı telefona alarm kuramaz. Hatırlatmalı takvim etkinliği olarak eklenir; Android uygulamasında gerçek alarm kurulur.</span>'}
        ${butonlar(k, { tip: 'button', yazi: telefonda ? 'Alarmı kur' : 'Takvime ekle' })}</div>`;
    }
    if (a.tur === 'telefon_ayari') {
      if (!yerel()) {
        return `<div class="eylem-kart iptal" data-eylem="${k}">${ikon('bilgi', 16)}<span>${e(a.ad)} ayarını sadece Android uygulaması açabilir.${uygulamaIcindeMi() ? '' : ` <a href="${e(durum.ozellikler.apk_url || '/indir/naberapp.apk')}" data-dis download>Uygulamayı indir</a>`}</span></div>`;
      }
      return `<div class="eylem-kart" data-eylem="${k}"><b class="satir" style="gap:6px">${ikon('ayarlar', 18)} Telefon: ${e(a.ad)}</b>
        ${butonlar(k, { tip: 'button', yazi: 'Ayarı aç' })}</div>`;
    }
    return '';
  }
  const eylemHtml = (m, i) => eylemListesi(m).map((a, j) => eylemKart(a, `${i}:${j}`, i < gecmis.length - 1)).join('');
  // Kumru'ya geçmiş giderken kartlar da kısaca yazılır (seçenekli soruyu ve kartın durumunu bilsin)
  const KART_AD = { zamanla: 'Tarihli mesaj', sessiz: 'Sessize alma', ayar: 'Ayar', sayfa: 'Sayfa', alarm: 'Alarm', telefon_ayari: 'Telefon ayarı' };
  const DURUM = { tamam: 'onayladı', iptal: 'vazgeçti' };
  const eylemOzeti = (m) => eylemListesi(m).map((a) => (a.tur === 'soru'
    ? `Sorum: ${a.soru} Seçenekler: ${(a.secenekler || []).join(' / ')}`
    : `(${KART_AD[a.tur] || 'İşlem'} kartı çıkardım; kullanıcı ${DURUM[a.durum] || 'henüz onaylamadı'}.)`)).join('\n');
  const eylemBul = (k) => {
    const [i, j] = String(k).split(':').map(Number);
    return { m: gecmis[i], a: eylemListesi(gecmis[i] || {})[j] };
  };
  function bitti(a, yazi, link = null, linkYazi = null) {
    a.durum = 'tamam';
    a.sonuc = { yazi, link, linkYazi };
    gecmisYaz(gecmis);
    ciz();
  }

  // Takvim etkinliği (.ics), 1 dakika önce ve tam zamanında hatırlatmalı
  function icsIndir(zaman, baslik) {
    const z = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const kac = (s) => String(s).replace(/[\;,]/g, (x) => `\\${x}`).replace(/\n/g, '\\n');
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//NaberApp//Kumru//TR', 'BEGIN:VEVENT',
      `UID:${Date.now()}-${Math.random().toString(36).slice(2)}@naberapp`, `DTSTAMP:${z(Date.now())}`,
      `DTSTART:${z(zaman)}`, `DTEND:${z(zaman + 15 * DAKIKA)}`, `SUMMARY:${kac(baslik)}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${kac(baslik)}`, 'TRIGGER:PT0M', 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    a.download = `${baslik.replace(/[^\p{L}\p{N} ]/gu, '').trim() || 'alarm'}.ics`;
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }

  // Düğmeli kartlar (ayar, sayfa, alarm, telefon ayarı)
  async function eylemCalistir(k, btn) {
    const { a } = eylemBul(k);
    if (!a) return;
    btn.disabled = true;
    try {
      if (a.tur === 'ayar') {
        if (a.tema) temaUygula(a.tema);
        if (a.yazi_boyutu) yaziBoyutuUygula(a.yazi_boyutu);
        return bitti(a, [a.tema && `Tema ${a.tema === 'acik' ? 'açık' : 'karanlık'}`, a.yazi_boyutu && `yazı ${YAZI_BOYUTLARI[a.yazi_boyutu]?.toLocaleLowerCase('tr')}`]
          .filter(Boolean).join(', ').replace(/^./, (h) => h.toLocaleUpperCase('tr')) + ' oldu');
      }
      if (a.tur === 'sayfa') {
        bitti(a, `${a.ad} açıldı`, a.yol, 'Tekrar aç');
        return git(a.yol);
      }
      if (a.tur === 'alarm') {
        const y = yerel();
        if (y && a.zaman - Date.now() < 24 * 60 * DAKIKA) {
          const d = new Date(a.zaman);
          await y.alarmKur({ saat: d.getHours(), dakika: d.getMinutes(), etiket: a.etiket });
          return bitti(a, `Alarm kuruldu: ${planZamanYaz(a.zaman)}`);
        }
        if (y) {
          await y.takvimEkle({ baslangic: a.zaman, baslik: a.etiket });
          return bitti(a, `Takvime eklendi: ${planZamanYaz(a.zaman)}`);
        }
        icsIndir(a.zaman, a.etiket);
        return bitti(a, `Takvim dosyası indirildi: ${planZamanYaz(a.zaman)}. Açınca takvimine eklenir.`);
      }
      if (a.tur === 'telefon_ayari') {
        await yerel()?.ayarAc({ ayar: a.ayar });
        return bitti(a, `${a.ad} ayarı açıldı`);
      }
    } catch (err) {
      toast(err?.message || 'Olmadı');
    }
    btn.disabled = false;
  }

  function ciz(yaziyor = false) {
    const ilk = `<div class="balon o md"><p>Selam ${e(durum.ben.ad)}! Ben Kumru v2. Uygulamanın her köşesini bilirim (çoğunu). Soru sor, fotoğraf at ya da "yarın 9'da Ali'ye mesaj at" de.${kayitVar ? ' İstersen sesli de konuşabiliriz.' : ''}</p></div>`;
    balonlar.innerHTML = ilk + gecmis.map((m, i) => (m.rol === 'ben'
      ? `<div class="balon ben">${m.gorsel || m.kucuk ? `<img class="kumru-foto" src="${e(m.kucuk || m.gorsel)}" alt="Gönderdiğin fotoğraf">` : ''}${m.ses ? `${ikon('mikrofon', 14)} ` : ''}${e(m.metin)}</div>`
      : `<div class="balon o md kumru-cevap">${mdHtml(m.metin)}${eylemHtml(m, i)}${konusmaVar() ? `<button class="hoparlor ${okunan === i ? 'acik' : ''}" data-oku="${i}" aria-label="${okunan === i ? 'Okumayı durdur' : 'Sesli oku'}">${ikon(okunan === i ? 'durdur' : 'ses', 16)}</button>` : ''}</div>`)).join('')
      + (yaziyor ? '<div class="balon o yaziyor" aria-label="Kumru yazıyor"><span></span><span></span><span></span></div>' : '');
    el.querySelector('#ornekler').innerHTML = gecmis.length ? '' : ORNEKLER.map((o) => `<button class="cip" type="button">${e(o)}</button>`).join('');
    el.querySelector('#kumru-alt').textContent = yaziyor ? 'yazıyor…' : 'Uygulamanın yapay zekası';
    window.scrollTo(0, document.body.scrollHeight);
  }

  function oku(i) {
    if (okunan === i && konusuyorMu()) { sustur(); return; }
    okunan = i;
    ciz();
    const sorular = eylemListesi(gecmis[i]).filter((a) => a.tur === 'soru').map((a) => `${a.soru} ${a.secenekler.join(', ')}`);
    konus([duzMetin(gecmis[i].metin), ...sorular].filter(Boolean).join('. '), { bitince: () => { if (okunan === i) { okunan = -1; ciz(); } telsizHazir(); } });
  }

  // ---------- Fotoğraf ----------
  function fotoCiz() {
    fotoEl.innerHTML = foto ? `<img src="${e(foto.kucuk)}" alt="Seçilen fotoğraf"><span class="esnek soluk kucuk-yazi">Fotoğraf hazır. İstersen bir soru yaz, sonra gönder.</span>
      <button class="ikon-btn" type="button" id="foto-sil" aria-label="Fotoğrafı kaldır">${ikon('kapat', 18)}</button>` : '';
    fotoEl.classList.toggle('gizli', !foto || mod === 'sesli');
  }
  async function fotoSec(kamera = false) {
    const dosya = await dosyaSec('image/*', kamera ? 'environment' : null);
    if (!dosya) return;
    try {
      const [buyuk, kucuk] = await Promise.all([
        resimSikistir(dosya, { maxKenar: 1280, hedefBayt: 350 * 1024 }),
        resimSikistir(dosya, { maxKenar: 360, hedefBayt: 30 * 1024 }),
      ]);
      foto = { gorsel: await blobUrl(buyuk), kucuk: await blobUrl(kucuk) };
      fotoCiz();
      girdi.focus();
    } catch {
      toast('Fotoğraf açılamadı');
    }
  }
  function ekMenusu() {
    const m = modal(`<div class="ek-izgara">
      <button class="ek-oge" data-k="galeri" data-kapat><span class="daire" style="background:#7f66ff">${ikon('resim', 26)}</span>Galeri</button>
      <button class="ek-oge" data-k="kamera" data-kapat><span class="daire" style="background:#ff2e74">${ikon('kamera', 26)}</span>Kamera</button>
    </div>
    <p class="soluk kucuk-yazi orta" style="margin:4px 0 0">Kumru fotoğrafa bakıp cevap verir. Kişileri tanımaz.</p>`);
    m.el.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-k]');
      if (b) fotoSec(b.dataset.k === 'kamera');
    });
  }

  let bekliyor = false;
  async function sor(metin, { sesli = false } = {}) {
    metin = metin.trim();
    const ekFoto = sesli ? null : foto;
    if ((!metin && !ekFoto) || bekliyor) return;
    bekliyor = true;
    gecmis.push({ rol: 'ben', metin, ses: sesli || undefined, ...(ekFoto ? { gorsel: ekFoto.gorsel, kucuk: ekFoto.kucuk } : {}) });
    if (!sesli) { girdi.value = ''; girdi.style.height = ''; foto = null; fotoCiz(); }
    ciz(true);
    try {
      const r = await api('/api/ai/sohbet', {
        method: 'POST',
        body: {
          mesajlar: gecmis.slice(-12).map((m) => ({ rol: m.rol, metin: [m.metin, eylemOzeti(m)].filter(Boolean).join('\n'), gorsel: m.gorsel })),
          mod: sesli ? 'sesli' : undefined,
        },
      });
      gecmis.push({ rol: 'kumru', metin: r.cevap, ...(r.eylemler?.length ? { eylemler: r.eylemler } : {}) });
      gecmisYaz(gecmis);
      bekliyor = false;
      ciz();
      if (sesli) oku(gecmis.length - 1); // sesli modda cevap kendiliğinden okunur
      return;
    } catch (err) {
      const geri = gecmis.pop();
      if (!sesli) {
        girdi.value = metin;
        if (geri?.gorsel) { foto = { gorsel: geri.gorsel, kucuk: geri.kucuk }; fotoCiz(); }
      }
      toast(err.message);
    }
    gecmisYaz(gecmis);
    bekliyor = false;
    ciz();
  }

  // Kart düzenlenirken yazılanlar kaybolmasın (yeniden çizimde geri gelir)
  balonlar.addEventListener('input', (ev) => {
    const f = ev.target.closest('[data-eylem]');
    if (!f) return;
    const { a } = eylemBul(f.dataset.eylem);
    if (!a) return;
    if (ev.target.name === 'metin') a.metin = ev.target.value;
    if (ev.target.name === 'zaman') a.zaman = new Date(ev.target.value).getTime() || null;
    if (ev.target.name === 'sohbet') a.sohbet_id = ev.target.value || null;
    if (ev.target.name === 'sure') a.sure = ev.target.value;
    gecmisYaz(gecmis);
  });
  // Formlu kartlar: tarihli mesaj, sessize alma
  balonlar.addEventListener('submit', async (ev) => {
    const f = ev.target.closest('[data-eylem]');
    if (!f) return;
    ev.preventDefault();
    const { a } = eylemBul(f.dataset.eylem);
    if (!a) return;
    const sohbetId = f.sohbet.value;
    if (!sohbetId) return toast(a.tur === 'sessiz' ? 'Sohbeti seç' : 'Kime gideceğini seç');
    const sohbetAd = (a.secenekler || []).find((s) => s.id === sohbetId)?.ad || '';
    const link = `/naberapp/s/${encodeURIComponent(sohbetId)}`;
    const btn = f.querySelector('button:not([type=button])');
    if (a.tur === 'sessiz') {
      btn.disabled = true;
      try {
        await api(`/api/sohbetler/${encodeURIComponent(sohbetId)}/sessiz`, { method: 'PUT', body: { sure: f.sure.value } });
        Object.assign(a, { sohbet_id: sohbetId, sure: f.sure.value });
        return bitti(a, f.sure.value === 'kapat' ? `${sohbetAd}: ses açıldı` : `${sohbetAd}: sessize alındı (${SESSIZ[f.sure.value]})`, link, 'Sohbete git');
      } catch (err) { btn.disabled = false; return toast(err.message); }
    }
    const zaman = new Date(f.zaman.value).getTime();
    const metin = f.metin.value.trim();
    if (!metin) return toast('Mesaj boş olamaz');
    if (!zaman || zaman < Date.now() + 50 * 1000 || zaman > Date.now() + PLAN_MAX) return toast('Zaman en erken 1 dakika, en geç 7 gün sonrası olabilir');
    btn.disabled = true;
    try {
      const r = await api(`/api/sohbetler/${encodeURIComponent(sohbetId)}/mesajlar`, { method: 'POST', body: { tip: 'metin', metin, zaman } });
      Object.assign(a, { sohbet_id: sohbetId, zaman: r.planli?.zaman || zaman, metin });
      bitti(a, `${sohbetAd} · ${planZamanYaz(a.zaman)}`, link, 'Sohbete git');
      toast(`Zamanlandı: ${planZamanYaz(a.zaman)}`);
    } catch (err) {
      btn.disabled = false;
      toast(err.message);
    }
  });

  // ---------- Sesli sohbet: telsiz gibi basılı tut, konuş, bırak ----------
  let kayit = null;
  function telsizHazir(yazi = 'Basılı tut, konuş, bırakınca gider') {
    if (kayit || bekliyor) return;
    telsizBtn.classList.remove('kayitta');
    telsizDurum.textContent = konusuyorMu() ? 'Kumru konuşuyor… Susturmak için mikrofona bas' : yazi;
  }
  async function telsizBasla(ev) {
    sustur(); // Kumru konuşuyorsa hemen sussun
    if (okunan >= 0) { okunan = -1; ciz(); }
    if (kayit || bekliyor) return;
    const k = { parcalar: [], birakildi: false };
    kayit = k;
    try { telsizBtn.setPointerCapture(ev.pointerId); } catch { /* */ }
    const akim = await mikrofonAc();
    if (!akim) { kayit = null; return telsizHazir(); }
    if (k.birakildi) { akim.getTracks().forEach((t) => t.stop()); kayit = null; return telsizHazir('Konuşmak için mikrofona basılı tut'); }
    k.akim = akim;
    k.rec = kaydediciOlustur(akim);
    k.rec.ondataavailable = (e2) => { if (e2.data?.size) k.parcalar.push(e2.data); };
    k.rec.onstop = () => telsizGonder(k);
    k.rec.start(250);
    k.bas = Date.now();
    titret(15);
    telsizBtn.classList.add('kayitta');
    const sinir = durum.limitler?.sesSure || 60;
    k.zaman = setInterval(() => {
      const sn = (Date.now() - k.bas) / 1000;
      telsizDurum.textContent = `Dinliyorum… ${Math.floor(sn / 60)}:${String(Math.floor(sn % 60)).padStart(2, '0')}`;
      if (sn >= sinir) telsizBirak();
    }, 250);
    telsizDurum.textContent = 'Dinliyorum…';
  }
  function telsizBirak() {
    const k = kayit;
    if (!k) return;
    k.birakildi = true;
    if (!k.rec) return;
    kayit = null;
    k.sure = (Date.now() - k.bas) / 1000;
    clearInterval(k.zaman);
    if (k.rec.state !== 'inactive') k.rec.stop();
    k.akim.getTracks().forEach((t) => t.stop());
    telsizBtn.classList.remove('kayitta');
  }
  async function telsizGonder(k) {
    if (k.iptal) return telsizHazir();
    if (k.sure < 0.7) return telsizHazir('Çok kısa. Basılı tut, konuş, sonra bırak.');
    const blob = new Blob(k.parcalar, { type: (k.rec.mimeType || 'audio/webm').split(';')[0] });
    bekliyor = true;
    telsizDurum.textContent = 'Anlamaya çalışıyorum…';
    let metin;
    try {
      const r = await api(`/api/ai/sesli?sure=${Math.max(1, Math.round(k.sure))}`, { method: 'POST', ham: blob, basliklar: { 'content-type': blob.type || 'audio/webm' } });
      metin = r.metin;
      if (typeof r.kalan === 'number' && r.kalan <= 3) toast(r.kalan ? `Bugün ${r.kalan} sesli soru hakkın kaldı` : 'Bugünkü son sesli sorunu sordun');
    } catch (err) {
      bekliyor = false;
      if (err.veri?.hak) hakKart(err.veri); else toast(err.message);
      return telsizHazir();
    }
    bekliyor = false;
    telsizDurum.textContent = 'Kumru düşünüyor…';
    await sor(metin, { sesli: true });
    telsizHazir();
  }
  telsizBtn.addEventListener('pointerdown', (ev) => { if (ev.button > 0) return; ev.preventDefault(); telsizBasla(ev); });
  telsizBtn.addEventListener('pointerup', telsizBirak);
  telsizBtn.addEventListener('pointercancel', () => { if (kayit) kayit.iptal = true; telsizBirak(); });
  telsizBtn.addEventListener('contextmenu', (ev) => ev.preventDefault());

  // ---------- Olaylar ----------
  function temizle() { sustur(); okunan = -1; gecmis = []; gecmisYaz(gecmis); ciz(); }
  el.querySelectorAll('[data-mod]').forEach((b) => b.addEventListener('click', () => {
    mod = b.dataset.mod;
    localStorage.setItem('kumru-mod', mod);
    modCiz();
  }));
  el.querySelector('#form').onsubmit = (ev) => { ev.preventDefault(); sor(girdi.value); };
  girdi.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing && !matchMedia('(pointer: coarse)').matches) { ev.preventDefault(); sor(girdi.value); }
  });
  girdi.addEventListener('input', () => { girdi.style.height = ''; girdi.style.height = `${Math.min(girdi.scrollHeight, 140)}px`; });
  el.querySelector('#atac').onclick = ekMenusu;
  el.querySelector('#kamera').onclick = () => fotoSec(true);
  fotoEl.addEventListener('click', (ev) => { if (ev.target.closest('#foto-sil')) { foto = null; fotoCiz(); } });
  el.querySelector('#ornekler').addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (b) sor(b.textContent);
  });
  balonlar.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-oku]');
    if (b) return oku(Number(b.dataset.oku));
    const iptal = ev.target.closest('[data-e-iptal]');
    if (iptal) {
      const { a } = eylemBul(iptal.dataset.eIptal);
      if (a) { a.durum = 'iptal'; gecmisYaz(gecmis); ciz(); }
      return;
    }
    const secenekBtn = ev.target.closest('[data-e-secenek]');
    if (secenekBtn) {
      const { a } = eylemBul(secenekBtn.dataset.eSecenek);
      if (!a || a.durum || bekliyor) return;
      a.secilen = Number(secenekBtn.dataset.j);
      a.durum = 'tamam';
      gecmisYaz(gecmis);
      sor(a.secenekler[a.secilen]);
      return;
    }
    const onayBtn = ev.target.closest('[data-e-onay]');
    if (onayBtn) eylemCalistir(onayBtn.dataset.eOnay, onayBtn);
  });
  el.querySelector('#kumru-menu').onclick = (ev) => acilirMenu(ev.currentTarget, [
    { ad: 'Sohbeti temizle', ikon: 'cop', fn: temizle },
    { ad: temaAl() === 'koyu' ? 'Açık tema' : 'Karanlık tema', ikon: temaAl() === 'koyu' ? 'gunes' : 'ay', fn: () => temaUygula(temaAl() === 'koyu' ? 'acik' : 'koyu') },
  ]);
  modCiz();
  ciz();
  return () => {
    sustur();
    if (kayit) { kayit.iptal = true; telsizBirak(); }
  };
}
