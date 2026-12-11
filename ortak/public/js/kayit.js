// Mikrofon kaydı ortak parçaları (sohbet sesli mesajı ve Kumru sesli sohbet)
import { modal, ikon, toast } from './ui.js';

export const kayitVar = typeof window !== 'undefined' && !!(window.MediaRecorder && navigator.mediaDevices?.getUserMedia);

// Tarayıcının kaydedebildiği ilk ses biçimi (Chrome/Firefox: webm/opus, Safari: mp4)
export function sesBicimi() {
  for (const t of ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm']) {
    try { if (MediaRecorder.isTypeSupported(t)) return t; } catch { /* eski tarayıcı */ }
  }
  return '';
}

export function mikrofonIzni() {
  modal(`<div class="yigin premium-kart">
    <div class="tac" style="background:var(--mor)">${ikon('mikrofon', 30)}</div>
    <h2>Mikrofon izni yok</h2>
    <p class="soluk" style="margin:0">Ses kaydı için mikrofon izni gerekiyor. Tarayıcıda adres çubuğundaki kilit simgesinden, uygulamada telefonun Ayarlar &gt; Uygulamalar &gt; NaberApp &gt; İzinler kısmından mikrofonu aç.</p>
    <button class="btn tam" data-kapat>Tamam</button></div>`);
}

// Mikrofonu aç; olmazsa kullanıcıya anlaşılır mesaj göster ve null dön
export async function mikrofonAc() {
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  } catch (err) {
    if (err?.name === 'NotAllowedError' || err?.name === 'SecurityError') mikrofonIzni();
    else if (err?.name === 'NotFoundError') toast('Bu cihazda mikrofon bulunamadı');
    else toast('Mikrofon açılamadı');
    return null;
  }
}

export function kaydediciOlustur(akim) {
  const tur = sesBicimi();
  try { return new MediaRecorder(akim, { ...(tur ? { mimeType: tur } : {}), audioBitsPerSecond: 32000 }); } catch { return new MediaRecorder(akim); }
}

export const titret = (ms) => { if (navigator.vibrate) try { navigator.vibrate(ms); } catch { /* izin yok */ } };
