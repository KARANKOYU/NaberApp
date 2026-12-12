import { hata, metin, jsonOku } from '../yardimci.js';
import { girisGerekli } from '../oturum.js';
import { sinirla } from '../sinir.js';
import { kumruSistem, kimlikTemizle } from '../kumru.js';
import { denemeYetkisi } from './testler.js';
import { SINIRLAR, planBilgi } from '../../public/js/planlar.js';
import { yaziyaCevir, sesOku, hakKontrol, hakHarca } from '../ses.js';

const DAKIKA = 60 * 1000;

export function ozellikler(env) {
  const a = env.ayar;
  return {
    kumru: !!(a.GROQ_API_KEY || a.GEMINI_API_KEY), // sohbet + sesli mesajı yazıya çevirme
    gif: !!a.GIPHY_API_KEY,
    apk_url: a.APK_URL || '/indir/naberapp.apk',
  };
}

// Kullanıcı başına dakikada 10 Kumru isteği
export async function kumruSiniri(c) {
  const anahtar = c.user ? `ai:${c.user.id}` : `aiip:${c.ip}`;
  await sinirla(c, anahtar, 10, DAKIKA, 'Kumru biraz yoruldu. Bir dakika sonra tekrar dene.');
}

// OpenAI uyumlu sohbet uç noktası; önce birincil servis, hata olursa yedek servis.
// gorsel: mesajlarda fotoğraf var, sadece fotoğraf görebilen modeller kullanılır.
// araclar: modele verilen araçlar; model bir araç çağırırsa { arac: { ad, arg } } döner.
export async function llmIstek(env, mesajlar, { json = false, maxToken = 900, sicaklik = 0.9, araclar = null, gorsel = false } = {}) {
  const a = env.ayar;
  const servisler = [];
  if (a.GROQ_API_KEY) {
    servisler.push({
      url: a.GROQ_API_URL || 'https://api.groq.com/openai/v1/chat/completions',
      anahtar: a.GROQ_API_KEY,
      model: gorsel ? (a.GROQ_GORSEL_MODEL || 'qwen/qwen3.8-27b') : (a.GROQ_MODEL || 'openai/gpt-oss-120b'),
      maxToken,
    });
  }
  if (a.GEMINI_API_KEY) {
    servisler.push({
      url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
      anahtar: a.GEMINI_API_KEY,
      // Lite hızlı (1-2 sn); normal flash ücretsiz katmanda 30 sn sürebiliyor
      model: a.GEMINI_MODEL || 'gemini-flash-lite-latest',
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
          // Düşünen modeller: düşünmeyi kısa tut, cevap hızlı gelsin
          ...(/gpt-oss/.test(s.model) ? { reasoning_effort: 'low' } : {}),
          ...(/qwen3/.test(s.model) ? { reasoning_effort: 'none' } : {}),
          ...(json ? { response_format: { type: 'json_object' } } : {}),
          ...(araclar ? { tools: araclar, tool_choice: 'auto' } : {}),
        }),
        signal: AbortSignal.timeout(25000),
      });
      if (!res.ok) {
        console.error('Kumru servis hatası', res.status, (await res.text().catch(() => '')).slice(0, 300));
        continue;
      }
      const d = await res.json();
      const m = d?.choices?.[0]?.message || {};
      const metin = String(m.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
      const f = Array.isArray(m.tool_calls) ? m.tool_calls[0]?.function : null;
      if (f?.name) return { metin, arac: { ad: f.name, arg: jsonOku(f.arguments, null) || {} } };
      if (metin) return { metin, arac: null };
    } catch (e) {
      console.error('Kumru servis hatası', e?.message);
    }
  }
  throw hata(503, 'Kumru şu an kafa dinliyor. Biraz sonra tekrar dene.');
}

export async function llm(env, mesajlar, secenek = {}) {
  return (await llmIstek(env, mesajlar, secenek)).metin;
}

function jsonCikar(t) {
  const direkt = jsonOku(t, null);
  if (direkt) return direkt;
  const m = String(t).match(/\{[\s\S]*\}/);
  return m ? jsonOku(m[0], null) : null;
}

const kes = (s, n) => [...String(s ?? '').trim()].slice(0, n).join('');

// Kumru'nun kullanabildiği araç: tarihli mesaj taslağı (kullanıcı onaylamadan hiçbir şey gönderilmez)
const ARACLAR = [{
  type: 'function',
  function: {
    name: 'mesaj_zamanla',
    description: 'Kullanıcı birine, bir gruba ya da kendine ileri bir tarihte/saatte mesaj gönderilmesini isteyince çağır. Mesaj hemen gitmez; kullanıcıya düzenleyip onaylayacağı bir kart gösterilir.',
    parameters: {
      type: 'object',
      properties: {
        kime: { type: 'string', description: 'Kişinin adı, kullanıcı adı ya da grup adı (kullanıcının söylediği gibi, ek almadan: "Ali\'ye" değil "Ali")' },
        zaman: { type: 'string', description: 'Türkiye saatiyle "YYYY-MM-DD HH:MM". En erken 1 dakika, en geç 7 gün sonrası.' },
        metin: { type: 'string', description: 'Gönderilecek mesaj. Kullanıcı ne yazılacağını söylediyse aynen; söylemediyse kısa ve doğal bir mesaj yaz.' },
      },
      required: ['kime', 'zaman', 'metin'],
    },
  },
}];

// "2026-12-13 09:00" (Türkiye saati, UTC+3, yaz saati yok) → ms
function trZaman(s) {
  const m = String(s || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})/);
  if (!m) return null;
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]) - 3, Number(m[5]));
  return Number.isFinite(ms) ? ms : null;
}

const sade = (s) => String(s || '').toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/['’](y?[ae]|n?[iı]n|n?[ae])\b/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

// Kullanıcının yazabileceği sohbetler (Kumru kartındaki "Kime" listesi)
async function sohbetSecenekleri(c, u) {
  const rows = await c.db.all(
    `SELECT ch.id, ch.tip, ch.ad, ou.ad AS k_ad, ou.soyad AS k_soyad, ou.kullanici_adi AS k_kadi
       FROM chat_members m JOIN chats ch ON ch.id = m.chat_id
       LEFT JOIN chat_members om ON ch.tip = 'birebir' AND om.chat_id = ch.id AND om.user_id <> m.user_id
       LEFT JOIN users ou ON ou.id = om.user_id
      WHERE m.user_id = $1
      LIMIT 300`,
    [u.id],
  );
  const sira = { birebir: 0, grup: 1, kendime: 2, genel: 3 };
  return rows
    .map((r) => {
      if (r.tip === 'birebir') return r.k_ad ? { id: r.id, tip: r.tip, ad: `${r.k_ad}${r.k_soyad ? ` ${r.k_soyad}` : ''}`, kadi: r.k_kadi } : null;
      if (r.tip === 'kendime') return { id: r.id, tip: r.tip, ad: `${u.ad} (Sen)` };
      if (r.tip === 'genel') return { id: r.id, tip: r.tip, ad: 'Genel sohbet' };
      return { id: r.id, tip: r.tip, ad: r.ad || 'Grup' };
    })
    .filter(Boolean)
    .sort((x, y) => (sira[x.tip] ?? 9) - (sira[y.tip] ?? 9) || x.ad.localeCompare(y.ad, 'tr'));
}

function enIyiSohbet(kime, liste) {
  const k = sade(kime);
  if (!k) return null;
  if (/^(ben|bana|kendim|kendime|kendi)$/.test(k)) return liste.find((s) => s.tip === 'kendime') || null;
  if (/^genel( sohbet)?$/.test(k)) return liste.find((s) => s.tip === 'genel') || null;
  let en = null;
  let enPuan = 0;
  for (const s of liste) {
    const ad = sade(s.ad);
    const ilk = ad.split(' ')[0];
    let p = 0;
    if (ad === k) p = 100;
    else if (s.kadi && sade(s.kadi) === k) p = 95;
    else if (ilk === k) p = 80;
    else if (ad.startsWith(k) || k.startsWith(ad)) p = 60;
    else if (ad.includes(k) || (ilk.length >= 3 && k.includes(ilk))) p = 40;
    if (p > enPuan) { en = s; enPuan = p; }
  }
  return en;
}

async function zamanlaTaslagi(c, u, arg) {
  const liste = await sohbetSecenekleri(c, u);
  const kime = kes(arg.kime, 60);
  const sec = enIyiSohbet(kime, liste);
  return {
    tur: 'zamanla',
    kime,
    sohbet_id: sec?.id || null,
    zaman: trZaman(arg.zaman),
    metin: kes(arg.metin, SINIRLAR.mesaj),
    secenekler: liste.map(({ id, ad }) => ({ id, ad })),
  };
}

// Fotoğraf: data URL (jpeg/png/webp), en fazla ~1 MB
const GORSEL_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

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

  ['POST', '/api/ai/sohbet', async (c) => {
    const u = girisGerekli(c);
    await kumruSiniri(c);
    const b = await c.body();
    const gecmis = (Array.isArray(b.mesajlar) ? b.mesajlar : []).slice(-12);
    if (!gecmis.length) throw hata(400, 'Bir şey yaz');
    const sesli = b.mod === 'sesli';
    // Fotoğraf: sadece son 4 mesajdaki en yeni fotoğraf modele gider, eskiler "[fotoğraf]" olur
    let gorselSira = -1;
    for (let i = gecmis.length - 1; i >= Math.max(0, gecmis.length - 4); i--) {
      const g = gecmis[i]?.gorsel;
      if (gecmis[i]?.rol !== 'kumru' && typeof g === 'string' && g) {
        if (g.length > 1400000 || !GORSEL_RE.test(g)) throw hata(400, 'Fotoğraf okunamadı, başka bir fotoğraf dene');
        gorselSira = i;
        break;
      }
    }
    const gorsel = gorselSira >= 0;
    const sistem = kumruSistem(u) + (sesli
      ? '\n\nŞU AN SESLİ SOHBET MODUNDASIN: Cevabın sesli okunacak. En fazla 2-3 kısa cümle kur. Liste, madde işareti, emoji, link, kod ve markdown kullanma.'
      : '') + (gorsel ? '\n\nKullanıcı sana bir fotoğraf gönderdi. Fotoğrafta gördüğünü dürüstçe anlat; emin olmadığın şeyi uydurma. Fotoğraftaki kişileri tanımlamaya çalışma (kim olduklarını söyleme).' : '')
      + (gorsel ? '' : `\n\nARAÇ: Kullanıcı birine, bir gruba ya da kendine ileri bir zamanda mesaj gönderilmesini isterse "mesaj_zamanla" aracını çağır. Kime ve ne zaman belli değilse önce sor. Zamanı yukarıdaki "şu an" bilgisine göre hesapla ("yarın", "cuma akşamı" gibi). En erken 1 dakika, en geç 7 gün sonrası olabilir; daha ilerisi istenirse olmadığını söyle. Hemen (şimdi) gönderme yok, kullanıcıya sohbetten kendisinin yazmasını söyle. Araç mesajı göndermez; kullanıcı kartı kontrol edip onaylar.`);
    const mesajlar = [{ role: 'system', content: sistem }];
    gecmis.forEach((m, i) => {
      let icerik = kes(m?.metin, 1000);
      const fotolu = m?.rol !== 'kumru' && typeof m?.gorsel === 'string' && m.gorsel;
      if (i === gorselSira) {
        mesajlar.push({ role: 'user', content: [{ type: 'text', text: icerik || 'Bu fotoğrafa bak.' }, { type: 'image_url', image_url: { url: m.gorsel } }] });
        return;
      }
      if (fotolu) icerik = `[fotoğraf gönderdi] ${icerik}`.trim();
      if (!icerik) return;
      mesajlar.push({ role: m.rol === 'kumru' ? 'assistant' : 'user', content: icerik });
    });
    if (mesajlar[mesajlar.length - 1].role !== 'user') throw hata(400, 'Bir şey yaz');
    const r = await llmIstek(c.env, mesajlar, {
      maxToken: sesli ? 220 : 900, sicaklik: 0.8, gorsel, araclar: gorsel ? null : ARACLAR,
    });
    if (r.arac?.ad === 'mesaj_zamanla') {
      const eylem = await zamanlaTaslagi(c, u, r.arac.arg);
      const yazi = kimlikTemizle(r.metin) || (eylem.sohbet_id
        ? 'Taslağı hazırladım. Kontrol et, uygunsa "Zamanla"ya bas.'
        : 'Kime gideceğini bulamadım; listeden seç, sonra "Zamanla"ya bas.');
      return { cevap: kes(yazi, 600), eylem };
    }
    return { cevap: kes(kimlikTemizle(r.metin), sesli ? 600 : 4000) };
  }],

  // Kumru sesli sohbet: basılı tutup konuşulan soruyu yazıya çevir (cevabı /api/ai/sohbet mod=sesli verir)
  ['POST', '/api/ai/sesli', async (c) => {
    const u = girisGerekli(c);
    if (!ozellikler(c.env).kumru) throw hata(404, 'Kumru kapalı');
    const { kalan } = await hakKontrol(c, 'kumruSes');
    await kumruSiniri(c);
    const { veri, mime } = await sesOku(c);
    const sure = Math.min(planBilgi(u.plan).sesSure, Math.max(1, Number(c.url.searchParams.get('sure')) || 1));
    const yazi = kes(await yaziyaCevir(c, { veri, mime, sure }), 1000);
    if (!yazi) throw hata(422, 'Seni duyamadım. Biraz daha yakından, tekrar konuş.');
    await hakHarca(c, 'kumruSes');
    return { metin: yazi, kalan: kalan - 1 };
  }],
];
