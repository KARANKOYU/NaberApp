// NaberApp görünüm yardımcıları (liste ve sohbet ekranı ortak kullanır)
import { e, ikon, avatar, saat, kisaZaman } from '../ui.js';

export function kisiAvatar(u, cevrimici = false, sinif = '') {
  return `<span class="avatar-kap">${avatar(u, sinif)}${cevrimici ? '<span class="cevrimici-nokta" title="Çevrimiçi"></span>' : ''}</span>`;
}

export function sohbetAvatar(s, sinif = '') {
  if (s.tip === 'genel') return `<span class="avatar-kap"><span class="avatar genel-avatar ${sinif}" aria-hidden="true">${ikon('grup', 26)}</span></span>`;
  if (s.tip === 'birebir') return kisiAvatar(s.karsi || { ad: '?' }, !!s.karsi?.durum?.cevrimici, sinif);
  if (s.foto_id) return `<span class="avatar-kap"><img class="avatar ${sinif}" src="/api/dosya/${e(s.foto_id)}" alt="" loading="lazy"></span>`;
  return `<span class="avatar-kap">${avatar({ ad: s.ad || 'Grup', kullanici_adi: s.id }, sinif)}</span>`;
}

const TIP_ONIZLEME = {
  gif: 'GIF',
  gorsel: '📷 Fotoğraf',
  tek: '📷 Tek gösterimlik',
  cikartma: 'Çıkartma',
  ses: '🎤 Sesli mesaj',
  konum: '📍 Konum',
};

export function sureYaz(sn) {
  const t = Math.max(0, Math.round(Number(sn) || 0));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

export function mesajOzeti(m) {
  if (!m) return '';
  if (m.silindi) return 'Bu mesaj silindi';
  if (m.tip === 'metin' || m.tip === 'sistem') return m.metin || '';
  if (m.tip === 'anket') return m.anket ? `📊 ${m.anket.soru}` : '📊 Anket sona erdi';
  if (m.tip === 'dosya') return `📎 ${m.metin || m.dosya?.ad || m.dosya_ad || 'Dosya'}`;
  if (m.tip === 'gorsel' && m.metin) return `📷 ${m.metin}`;
  if (m.tip === 'ses' && m.sure) return `🎤 Sesli mesaj (${sureYaz(m.sure)})`;
  if (m.tip === 'tek' && m.dosya?.mime?.startsWith('audio/')) return '🎤 Tek dinlemelik';
  if (m.tip === 'kumru') return `Kumru: ${m.metin || ''}`;
  return TIP_ONIZLEME[m.tip] || '';
}

export function onizlemeMetni(s, ben) {
  const m = s.son_mesaj;
  if (!m) return s.tip === 'grup' ? 'Grup kuruldu' : 'Henüz mesaj yok';
  const ozet = mesajOzeti(m);
  if (m.tip === 'sistem') return ozet;
  if (m.gonderen_id === ben.id) return `Sen: ${ozet}`;
  if (s.tip !== 'birebir' && m.gonderen_ad) return `${m.gonderen_ad}: ${ozet}`;
  return ozet;
}

export function durumYazisi(d) {
  if (!d) return '';
  if (d.cevrimici) return 'çevrimiçi';
  if (!d.son_gorulme) return '';
  const g = new Date(d.son_gorulme);
  const bugun = new Date();
  if (g.toDateString() === bugun.toDateString()) return `son görülme bugün ${saat(d.son_gorulme)}`;
  const dun = new Date(Date.now() - 864e5);
  if (g.toDateString() === dun.toDateString()) return `son görülme dün ${saat(d.son_gorulme)}`;
  return `son görülme ${kisaZaman(d.son_gorulme)}`;
}

export function gunBasligi(ms) {
  const d = new Date(ms);
  const bugun = new Date();
  if (d.toDateString() === bugun.toDateString()) return 'Bugün';
  if (d.toDateString() === new Date(Date.now() - 864e5).toDateString()) return 'Dün';
  const ayniYil = d.getFullYear() === bugun.getFullYear();
  return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', ...(ayniYil ? {} : { year: 'numeric' }), weekday: ayniYil ? 'long' : undefined });
}

// Metni güvenle HTML'e çevir: kaçış + bağlantılar + @bahisler
const URL_RE = /\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)"'\]]/g;
export function metinHtml(metin, { kullanicilar = null, benKadi = '' } = {}) {
  const kacisli = e(metin || '');
  // Kaçış sonrası &amp; gibi varlıklar URL'nin içinde kalabilir; href için geri çevir
  let html = kacisli.replace(URL_RE, (u) => {
    const ham = u.replace(/&amp;/g, '&');
    let gecerli = false;
    try { gecerli = ['http:', 'https:'].includes(new URL(ham).protocol); } catch { /* */ }
    if (!gecerli) return u;
    return `<a href="${e(ham)}" target="_blank" rel="noopener noreferrer nofollow" data-dis>${u}</a>`;
  });
  html = html.replace(/(^|[\s(])@([a-z0-9_.]{3,20})/g, (tam, on, kadi) => {
    if (kullanicilar && !kullanicilar.has(kadi)) return tam;
    return `${on}<span class="bahis ${kadi === benKadi ? 'ben' : ''}">@${kadi}</span>`;
  });
  return html;
}
