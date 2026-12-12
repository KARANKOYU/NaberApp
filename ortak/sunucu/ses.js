// Sesi yazıya çevirme (sesli mesaj "Yazıya çevir" ve Kumru sesli sohbet).
// Önce Groq Whisper; günlük kotası dolduysa ya da hata verirse Gemini yedeği.
import { hata } from './yardimci.js';
import { gunlukOku, gunlukEkle } from './sinir.js';
import { turBul } from './rotalar/dosya.js';
import { SINIRLAR, planBilgi } from '../public/js/planlar.js';

// Groq ücretsiz plan: günde 2.000 istek, 28.800 ses saniyesi; her istek en az 10 sn sayılır
export const WHISPER_GUNLUK = { istek: 2000, saniye: 28800 };
const EN_AZ_SN = 10;

export const SES_MIME = ['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/mpeg'];
const UZANTI = { 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3' };

export const ceviriAcik = (env) => !!(env.ayar.GROQ_API_KEY || env.ayar.GEMINI_API_KEY);

function base64(veri) {
  let s = '';
  for (let i = 0; i < veri.length; i += 0x8000) s += String.fromCharCode(...veri.subarray(i, i + 0x8000));
  return btoa(s);
}

export async function sesKullanim(c) {
  return {
    istek: await gunlukOku(c, 'whisper:istek'),
    saniye: await gunlukOku(c, 'whisper:saniye'),
    yedek: await gunlukOku(c, 'whisper:yedek'),
  };
}

// Planın günlük hakkı bitti mi? Bittiyse 429 + kart bilgisi
export async function hakKontrol(c, tur) {
  const u = c.user;
  const sinir = planBilgi(u.plan)[tur];
  const kullanilan = await gunlukOku(c, `${tur}:${u.id}`);
  if (kullanilan >= sinir) {
    throw hata(429, 'Bugünkü hakkın doldu', { hak: true, tur, sinir, plan: u.plan });
  }
  return { kalan: sinir - kullanilan };
}
export async function hakHarca(c, tur) {
  await gunlukEkle(c, `${tur}:${c.user.id}`);
}

// İstek gövdesindeki ham ses kaydını oku ve doğrula
export async function sesOku(c) {
  const uzunluk = Number(c.req.headers.get('content-length') || 0);
  if (uzunluk > SINIRLAR.dosyaBayt) throw hata(413, 'Ses kaydı çok uzun');
  const veri = new Uint8Array(await c.req.arrayBuffer());
  if (!veri.length) throw hata(400, 'Ses kaydı boş');
  if (veri.length > SINIRLAR.dosyaBayt) throw hata(413, 'Ses kaydı çok uzun');
  const mime = turBul(veri).replace(/^video\//, 'audio/');
  if (!SES_MIME.includes(mime)) throw hata(400, 'Bu ses biçimi desteklenmiyor');
  return { veri, mime };
}

async function groq(a, veri, mime) {
  const form = new FormData();
  form.append('file', new Blob([veri], { type: mime }), `ses.${UZANTI[mime] || 'webm'}`);
  form.append('model', a.GROQ_WHISPER_MODEL || 'whisper-large-v3-turbo');
  form.append('language', 'tr');
  form.append('response_format', 'json');
  form.append('temperature', '0');
  return fetch(a.GROQ_WHISPER_URL || 'https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: { authorization: `Bearer ${a.GROQ_API_KEY}` },
    body: form,
    signal: AbortSignal.timeout(30000),
  });
}

async function gemini(a, veri, mime) {
  const model = a.GEMINI_MODEL || 'gemini-flash-latest';
  const taban = a.GEMINI_API_BASE || 'https://generativelanguage.googleapis.com';
  const res = await fetch(`${taban}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': a.GEMINI_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({
      contents: [{
        role: 'user',
        parts: [
          { inline_data: { mime_type: mime, data: base64(veri) } },
          { text: 'Bu ses kaydını Türkçe olarak, olduğu gibi yazıya dök. Sadece söyleneni yaz; açıklama, başlık ya da tırnak ekleme. Konuşma yoksa hiçbir şey yazma.' },
        ],
      }],
      generationConfig: { temperature: 0, thinkingConfig: { thinkingBudget: 0 } },
    }),
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) {
    console.error('Ses yedek servis hatası', res.status, (await res.text().catch(() => '')).slice(0, 300));
    return null;
  }
  const d = await res.json();
  const parcalar = d?.candidates?.[0]?.content?.parts || [];
  return parcalar.map((p) => p.text || '').join('').trim();
}

// Ses → metin. Boş konuşmada '' döner.
export async function yaziyaCevir(c, { veri, mime, sure }) {
  const a = c.env.ayar;
  if (!ceviriAcik(c.env)) throw hata(404, 'Yazıya çevirme kapalı');
  const sn = Math.max(EN_AZ_SN, Math.ceil(Number(sure) || 0));
  let yogun = false;
  if (a.GROQ_API_KEY) {
    const k = await sesKullanim(c);
    if (k.istek + 1 > WHISPER_GUNLUK.istek || k.saniye + sn > WHISPER_GUNLUK.saniye) {
      yogun = true;
    } else {
      try {
        const res = await groq(a, veri, mime);
        if (res.ok) {
          const d = await res.json();
          await gunlukEkle(c, 'whisper:istek');
          await gunlukEkle(c, 'whisper:saniye', sn);
          return String(d?.text || '').trim();
        }
        if (res.status === 429) yogun = true;
        console.error('Ses servis hatası', res.status, (await res.text().catch(() => '')).slice(0, 300));
      } catch (e) {
        console.error('Ses servis hatası', e?.message);
      }
    }
  }
  if (a.GEMINI_API_KEY) {
    try {
      const t = await gemini(a, veri, mime);
      if (t !== null) {
        await gunlukEkle(c, 'whisper:yedek');
        return t;
      }
    } catch (e) {
      console.error('Ses yedek servis hatası', e?.message);
    }
  }
  throw hata(503, yogun ? 'Şu an yoğunluk var, biraz sonra dene' : 'Ses yazıya çevrilemedi. Biraz sonra tekrar dene.');
}
