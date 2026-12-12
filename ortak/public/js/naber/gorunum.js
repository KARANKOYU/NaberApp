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
  if (m.tip === 'sistem') return m.metin || '';
  if (m.tip === 'metin') return duzMetin(m.metin);
  if (m.tip === 'anket') return m.anket ? `📊 ${m.anket.soru}` : '📊 Anket sona erdi';
  if (m.tip === 'dosya') return `📎 ${m.metin || m.dosya?.ad || m.dosya_ad || 'Dosya'}`;
  if (m.tip === 'gorsel' && m.metin) return `📷 ${m.metin}`;
  if (m.tip === 'ses' && m.sure) return `🎤 Sesli mesaj (${sureYaz(m.sure)})`;
  if (m.tip === 'tek' && m.dosya?.mime?.startsWith('audio/')) return '🎤 Tek dinlemelik';
  if (m.tip === 'kumru') return `Kumru: ${duzMetin(m.metin)}`;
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
// Biçimlendirme sırasında link, kod ve bahsetmeleri korumak için yer tutucular (\u0000N\u0000).
// Sunucu kontrol karakterlerini sildiği için mesaj metninde \u0000 bulunmaz.
function korunanlar() {
  const liste = [];
  return {
    koy: (html) => `\u0000${liste.push(html) - 1}\u0000`,
    ac: (s) => s.replace(/\u0000(\d+)\u0000/g, (_, n) => liste[Number(n)] ?? ''),
  };
}

function linkHtml(u) {
  const ham = u.replace(/&amp;/g, '&');
  let gecerli = false;
  try { gecerli = ['http:', 'https:'].includes(new URL(ham).protocol); } catch { /* */ }
  return gecerli ? `<a href="${e(ham)}" target="_blank" rel="noopener noreferrer nofollow" data-dis>${u}</a>` : u;
}

// WhatsApp biçimi: *kalın* _italik_ ~üstü çizili~ (işaret kelimenin başında ve sonunda olmalı)
const WA = [
  [/(^|[^\p{L}\p{N}*])\*(?=\S)([^\n*]*?\S)\*(?![\p{L}\p{N}])/gu, 'b'],
  [/(^|[^\p{L}\p{N}_])_(?=\S)([^\n_]*?\S)_(?![\p{L}\p{N}])/gu, 'i'],
  [/(^|[^\p{L}\p{N}~])~(?=\S)([^\n~]*?\S)~(?![\p{L}\p{N}])/gu, 's'],
];

// Mesaj metni: kaçış, link, @bahsetme ve WhatsApp biçimleri (```kod```, `kod`, > alıntı, - liste)
export function metinHtml(metin, { kullanicilar = null, benKadi = '' } = {}) {
  const { koy, ac } = korunanlar();
  let s = String(metin || '');
  s = s.replace(/```([\s\S]+?)```/g, (_, k) => koy(`<code class="kod-blok">${e(k.replace(/^\n|\n$/g, ''))}</code>`));
  s = s.replace(/`([^`\n]+)`/g, (_, k) => koy(`<code>${e(k)}</code>`));
  let html = e(s);
  // Kaçış sonrası &amp; gibi varlıklar URL'nin içinde kalabilir; href için geri çevrilir
  html = html.replace(URL_RE, (u) => koy(linkHtml(u)));
  html = html.replace(/(^|[\s(])@([a-z0-9_.]{3,20})/g, (tam, on, kadi) => {
    if (kullanicilar && !kullanicilar.has(kadi)) return tam;
    return `${on}${koy(`<span class="bahis ${kadi === benKadi ? 'ben' : ''}">@${kadi}</span>`)}`;
  });
  for (const [re, etiket] of WA) html = html.replace(re, (_, on, ic) => `${on}<${etiket}>${ic}</${etiket}>`);
  html = html.split('\n').map((satir) => {
    let m = satir.match(/^&gt; ?(.*)$/);
    if (m) return `<span class="wa-alinti">${m[1] || '&nbsp;'}</span>`;
    m = satir.match(/^\s*[-*] (.*)$/);
    if (m) return `• ${m[1]}`;
    return satir;
  }).join('\n');
  return ac(html);
}

// Satır içi markdown (kaçışı yapılmış metin üzerinde)
function mdSatir(s, koy) {
  s = s.replace(/\[([^\]\n]{1,200})\]\((https?:\/\/[^\s)]+)\)/g, (tam, yazi, url) => {
    const h = linkHtml(url);
    return h === url ? tam : koy(h.replace(`>${url}</a>`, `>${yazi}</a>`));
  });
  s = s.replace(URL_RE, (u) => koy(linkHtml(u)));
  s = s.replace(/\*\*(?=\S)([^\n]*?\S)\*\*/g, '<b>$1</b>');
  s = s.replace(/(^|[^\p{L}\p{N}_])__(?=\S)([^\n]*?\S)__(?![\p{L}\p{N}])/gu, '$1<b>$2</b>');
  s = s.replace(/~~(?=\S)([^\n]*?\S)~~/g, '<s>$1</s>');
  s = s.replace(/(^|[^\p{L}\p{N}*])\*(?=\S)([^\n*]*?\S)\*(?![\p{L}\p{N}*])/gu, '$1<i>$2</i>');
  s = s.replace(/(^|[^\p{L}\p{N}_])_(?=\S)([^\n_]*?\S)_(?![\p{L}\p{N}_])/gu, '$1<i>$2</i>');
  return s;
}

// Kumru cevapları için güvenli markdown: başlık, liste, alıntı, tablo, kod, kalın/italik, link
export function mdHtml(metin) {
  const { koy, ac } = korunanlar();
  let s = String(metin || '').replace(/\r\n?/g, '\n');
  s = s.replace(/```[^\n`]*\n?([\s\S]*?)```/g, (_, k) => `\n${koy(`<pre class="md-kod"><code>${e(k.replace(/\n$/, ''))}</code></pre>`)}\n`);
  s = s.replace(/`([^`\n]+)`/g, (_, k) => koy(`<code>${e(k)}</code>`));
  const satirlar = e(s).split('\n');
  const out = [];
  let paragraf = [];
  const bitir = () => {
    if (paragraf.length) out.push(`<p>${paragraf.map((x) => mdSatir(x.trim(), koy)).join('<br>')}</p>`);
    paragraf = [];
  };
  const LISTE = /^(\s*)([-*+•]|\d{1,3}[.)])\s+(.*)$/;
  const TABLO = /^\s*\|.*\|\s*$/;
  let i = 0;
  while (i < satirlar.length) {
    const t = satirlar[i];
    let m;
    if (!t.trim()) { bitir(); i++; continue; }
    if (/^\u0000\d+\u0000$/.test(t.trim())) { bitir(); out.push(t.trim()); i++; continue; }
    if ((m = t.match(/^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/))) { bitir(); out.push(`<p class="md-baslik">${mdSatir(m[1], koy)}</p>`); i++; continue; }
    if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(t)) { bitir(); out.push('<hr>'); i++; continue; }
    if (TABLO.test(t) && /^\s*\|?\s*:?-{2,}/.test(satirlar[i + 1] || '')) {
      bitir();
      const hucre = (r) => r.trim().replace(/^\||\|$/g, '').split('|').map((x) => mdSatir(x.trim(), koy));
      const bas = hucre(t);
      i += 2;
      const govde = [];
      while (i < satirlar.length && TABLO.test(satirlar[i])) govde.push(hucre(satirlar[i++]));
      out.push(`<div class="md-tablo"><table><thead><tr>${bas.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${govde.map((r) => `<tr>${r.map((h) => `<td>${h}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    if (/^\s*&gt;/.test(t)) {
      bitir();
      const ic = [];
      while (i < satirlar.length && /^\s*&gt;/.test(satirlar[i])) ic.push(mdSatir(satirlar[i++].replace(/^\s*&gt;\s?/, ''), koy));
      out.push(`<blockquote>${ic.join('<br>')}</blockquote>`);
      continue;
    }
    if ((m = t.match(LISTE))) {
      bitir();
      const sirali = /\d/.test(m[2]);
      const ogeler = [];
      while (i < satirlar.length) {
        const x = satirlar[i].match(LISTE);
        if (x && /\d/.test(x[2]) === sirali) { ogeler.push(mdSatir(x[3], koy)); i++; continue; }
        if (x || !satirlar[i].trim() || !/^\s{2,}/.test(satirlar[i])) break;
        ogeler[ogeler.length - 1] += `<br>${mdSatir(satirlar[i].trim(), koy)}`; // girintili devam satırı
        i++;
      }
      const bas = sirali ? Number.parseInt(m[2], 10) : 1;
      out.push(sirali ? `<ol${bas > 1 ? ` start="${bas}"` : ''}>${ogeler.map((o) => `<li>${o}</li>`).join('')}</ol>` : `<ul>${ogeler.map((o) => `<li>${o}</li>`).join('')}</ul>`);
      continue;
    }
    paragraf.push(t);
    i++;
  }
  bitir();
  return ac(out.join(''));
}

// Sesli okuma ve önizleme için markdown/WhatsApp işaretlerini temizle
export function duzMetin(metin) {
  return String(metin || '')
    .replace(/```[^\n`]*\n?([\s\S]*?)```/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*\|?\s*:?-{2,}.*$/gm, '')
    .replace(/\|/g, ' ')
    .replace(/^\s*[-*+•]\s+/gm, '')
    .replace(/(\*\*|__|~~)(.+?)\1/g, '$2')
    .replace(/(^|\s)[*_~](\S[^*_~\n]*?)[*_~](?=\s|$|[.,!?:;)])/g, '$1$2')
    .replace(/^\s*>\s?/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
