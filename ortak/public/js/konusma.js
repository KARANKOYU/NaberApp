// Telefonun/tarayıcının kendi sesiyle okuma (speechSynthesis). Sunucuya istek atmaz.
import { toast } from './ui.js';

export const konusmaVar = () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';

if (konusmaVar()) speechSynthesis.getVoices(); // ses listesini önceden yükle

let aktif = null;

export function sustur() {
  if (!konusmaVar()) return;
  const a = aktif;
  aktif = null;
  speechSynthesis.cancel();
  a?._bitti?.();
}

export const konusuyorMu = () => !!aktif;

// Türkçe ses varsa onu seç; yoksa varsayılan sesle oku ve bir kez bilgi ver
export function konus(metin, { bitince } = {}) {
  if (!konusmaVar()) {
    toast('Bu tarayıcı sesli okumayı desteklemiyor');
    bitince?.();
    return;
  }
  sustur();
  const sesler = speechSynthesis.getVoices();
  const tr = sesler.find((v) => /^tr([-_]|$)/i.test(v.lang));
  if (sesler.length && !tr && !localStorage.getItem('tr-ses-uyari')) {
    localStorage.setItem('tr-ses-uyari', '1');
    toast('Telefonunda Türkçe ses yok, ayarlardan indirebilirsin', 5000);
  }
  const u = new SpeechSynthesisUtterance(String(metin || ''));
  u.lang = 'tr-TR';
  if (tr) u.voice = tr;
  let bitti = false;
  u._bitti = () => { if (!bitti) { bitti = true; bitince?.(); } };
  u.onend = () => { if (aktif === u) aktif = null; u._bitti(); };
  u.onerror = u.onend;
  aktif = u;
  speechSynthesis.speak(u);
}
