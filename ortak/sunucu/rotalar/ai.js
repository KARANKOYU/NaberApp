import { hata, metin, jsonOku } from '../yardimci.js';
import { girisGerekli } from '../oturum.js';
import { sinirla } from '../sinir.js';
import { kumruSistem, kimlikTemizle } from '../kumru.js';
import { denemeYetkisi } from './testler.js';
import { SINIRLAR } from '../../public/js/planlar.js';

const DAKIKA = 60 * 1000;

export function ozellikler(env) {
  const a = env.ayar;
  return {
    kumru: !!(a.GROQ_API_KEY || a.GEMINI_API_KEY),
    ses: !!a.ELEVENLABS_API_KEY,
    gif: !!a.GIPHY_API_KEY,
    apk_url: a.APK_URL || '/indir/naberapp.apk',
  };
}

// Kullanıcı başına dakikada 10 Kumru isteği
async function kumruSiniri(c) {
  const anahtar = c.user ? `ai:${c.user.id}` : `aiip:${c.ip}`;
  await sinirla(c, anahtar, 10, DAKIKA, 'Kumru biraz yoruldu. Bir dakika sonra tekrar dene.');
}

// OpenAI uyumlu sohbet uç noktası; önce birincil servis, hata olursa yedek servis
export async function llm(env, mesajlar, { json = false, maxToken = 900, sicaklik = 0.9 } = {}) {
  const a = env.ayar;
  const servisler = [];
  if (a.GROQ_API_KEY) {
    servisler.push({
      url: a.GROQ_API_URL || 'https://api.groq.com/openai/v1/chat/completions',
      anahtar: a.GROQ_API_KEY,
      model: a.GROQ_MODEL || 'llama-3.3-70b-versatile',
      maxToken,
    });
  }
  if (a.GEMINI_API_KEY) {
    servisler.push({
      url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
      anahtar: a.GEMINI_API_KEY,
      model: a.GEMINI_MODEL || 'gemini-2.5-flash',
      maxToken: Math.max(maxToken, 4096), // düşünme jetonları da bu sınıra sayılır
    });
  }
  if (!servisler.length) throw hata(404, 'Kumru kapalı');
  for (const s of servisler) {
    try {
      const res = await fetch(s.url, {
        method: 'POST',
        headers: { authorization: `Bearer ${s.anahtar}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          model: s.model,
          messages: mesajlar,
          temperature: sicaklik,
          max_tokens: s.maxToken,
          ...(json ? { response_format: { type: 'json_object' } } : {}),
        }),
        signal: AbortSignal.timeout(25000),
      });
      if (!res.ok) {
        console.error('Kumru servis hatası', res.status, (await res.text().catch(() => '')).slice(0, 300));
        continue;
      }
      const d = await res.json();
      const t = d?.choices?.[0]?.message?.content;
      if (t && t.trim()) return t.trim();
    } catch (e) {
      console.error('Kumru servis hatası', e?.message);
    }
  }
  throw hata(503, 'Kumru şu an kafa dinliyor. Biraz sonra tekrar dene.');
}

function jsonCikar(t) {
  const direkt = jsonOku(t, null);
  if (direkt) return direkt;
  const m = String(t).match(/\{[\s\S]*\}/);
  return m ? jsonOku(m[0], null) : null;
}

const kes = (s, n) => [...String(s ?? '').trim()].slice(0, n).join('');

export const rotalar = [
  ['POST', '/api/ai/soru-oner', async (c) => {
    const u = girisGerekli(c);
    await kumruSiniri(c);
    const b = await c.body();
    const ipucu = metin(b.ipucu, 400, { bos: true, alan: 'İpucu' });
    const adet = Math.min(10, Math.max(1, Number(b.adet) || 5));
    const mevcut = (Array.isArray(b.mevcut) ? b.mevcut : []).slice(0, 30).map((s) => kes(s, 200));
    const istek = `Bir "Beni ne kadar tanıyorsun?" testi hazırlıyorum. Testi oluşturan kişi: ${u.ad}${u.soyad ? ' ' + u.soyad : ''}.
Arkadaşları bu soruları ${u.ad} hakkında cevaplayacak.
${ipucu ? `Kendimle ilgili ipuçları: ${ipucu}` : 'İpucu vermedim; herkese uyabilecek ama kişisel sorular sor (zevkler, alışkanlıklar, anılar, tercihler).'}
${mevcut.length ? `Testte zaten olan sorular (bunları tekrar etme): ${mevcut.join(' | ')}` : ''}
${adet} soru öner. Çoğu "coktan" (3-4 şık), birkaç "dogruyanlis", en fazla bir "anket" olsun.
Sorular ikinci tekil şahısla değil, ${u.ad} hakkında sorulsun (örn. "${u.ad}'in en sevdiği yemek hangisi?").
Soru en fazla 120, şık en fazla 40 karakter. Esprili ve eğlenceli olsun.
Sadece şu JSON'u döndür: {"sorular":[{"tip":"coktan","soru":"...","siklar":["...","...","..."]},{"tip":"dogruyanlis","soru":"..."},{"tip":"anket","soru":"...","siklar":["...","..."]}]}`;
    const cevap = await llm(c.env, [
      { role: 'system', content: kumruSistem(u) },
      { role: 'user', content: istek },
    ], { json: true, maxToken: 1500 });
    const veri = jsonCikar(cevap);
    const liste = Array.isArray(veri?.sorular) ? veri.sorular : [];
    const sorular = [];
    for (const s of liste) {
      const tip = ['coktan', 'dogruyanlis', 'anket'].includes(s?.tip) ? s.tip : 'coktan';
      const soru = kes(kimlikTemizle(s?.soru), SINIRLAR.soru);
      if (!soru) continue;
      if (tip === 'dogruyanlis') {
        sorular.push({ tip, soru, siklar: ['Doğru', 'Yanlış'], dogru_index: null });
        continue;
      }
      const siklar = (Array.isArray(s.siklar) ? s.siklar : []).map((x) => kes(kimlikTemizle(x), SINIRLAR.sik)).filter(Boolean).slice(0, 4);
      if (siklar.length < 2) continue;
      sorular.push({ tip, soru, siklar, dogru_index: null });
    }
    if (!sorular.length) throw hata(503, 'Kumru bu sefer saçmaladı. Bir daha dene.');
    return { sorular: sorular.slice(0, adet) };
  }],

  ['POST', '/api/ai/yorum', async (c) => {
    const b = await c.body();
    const { t, a } = await denemeYetkisi(c, b.test_id, b.deneme_id, b.anahtar);
    if (a.ai_yorum) return { yorum: a.ai_yorum };
    await kumruSiniri(c);
    const oran = a.toplam ? Math.round((a.puan / a.toplam) * 100) : null;
    const istek = oran === null
      ? `${a.gorunen_isim}, ${t.sahip_ad} adlı kişinin anket testini doldurdu (puanlanan soru yok). Buna 1-2 cümlelik esprili, ironik bir yorum yaz.`
      : `${a.gorunen_isim}, ${t.sahip_ad} adlı kişiyi ne kadar tanıdığını ölçen testte ${a.puan}/${a.toplam} yaptı (%${oran}).
Bu puana göre ${a.gorunen_isim}'e hitaben 1-2 cümlelik, kısa, esprili ve ironik bir yorum yaz. Düşük puana tatlı laf sok, yüksek puanı abartılı öv. Emoji en fazla bir tane. Tırnak işareti kullanma.`;
    const yorum = kes(kimlikTemizle(await llm(c.env, [
      { role: 'system', content: kumruSistem(c.user) },
      { role: 'user', content: istek },
    ], { maxToken: 200 })), 400);
    await c.db.run('UPDATE attempts SET ai_yorum = $1 WHERE id = $2', [yorum, a.id]);
    return { yorum };
  }],

  ['POST', '/api/ai/seslendir', async (c) => {
    const b = await c.body();
    const anahtar = c.env.ayar.ELEVENLABS_API_KEY;
    if (!anahtar) throw hata(404, 'Sesli okuma kapalı');
    const { a } = await denemeYetkisi(c, b.test_id, b.deneme_id, b.anahtar);
    if (!a.ai_yorum) throw hata(400, 'Önce Kumru yorum yazsın');
    await kumruSiniri(c);
    const ses = c.env.ayar.ELEVENLABS_VOICE_ID || '21m00Tcm4TlvDq8ikWAM';
    try {
      const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(ses)}?output_format=mp3_44100_64`, {
        method: 'POST',
        headers: { 'xi-api-key': anahtar, 'content-type': 'application/json', accept: 'audio/mpeg' },
        body: JSON.stringify({ text: a.ai_yorum, model_id: c.env.ayar.ELEVENLABS_MODEL || 'eleven_flash_v2_5' }),
        signal: AbortSignal.timeout(25000),
      });
      if (!res.ok) {
        console.error('Ses servisi hatası', res.status, (await res.text().catch(() => '')).slice(0, 300));
        throw new Error('ses');
      }
      return new Response(res.body, { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'private, max-age=86400' } });
    } catch {
      throw hata(503, 'Kumru şu an sesini kaybetti. Sonra tekrar dene.');
    }
  }],

  ['POST', '/api/ai/sohbet', async (c) => {
    const u = girisGerekli(c);
    await kumruSiniri(c);
    const b = await c.body();
    const gecmis = (Array.isArray(b.mesajlar) ? b.mesajlar : []).slice(-12);
    if (!gecmis.length) throw hata(400, 'Bir şey yaz');
    const mesajlar = [{ role: 'system', content: kumruSistem(u) }];
    for (const m of gecmis) {
      const icerik = kes(m?.metin, 1000);
      if (!icerik) continue;
      mesajlar.push({ role: m.rol === 'kumru' ? 'assistant' : 'user', content: icerik });
    }
    if (mesajlar[mesajlar.length - 1].role !== 'user') throw hata(400, 'Bir şey yaz');
    const cevap = kimlikTemizle(await llm(c.env, mesajlar, { maxToken: 700, sicaklik: 0.8 }));
    return { cevap: kes(cevap, 3000) };
  }],
];
