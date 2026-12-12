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

// Fotoğraflı mesajları düz yazıya çevir (fotoğraf göremeyen model için)
const metinHali = (ms) => ms.map((m) => (Array.isArray(m.content)
  ? { ...m, content: m.content.map((p) => (p.type === 'text' ? p.text : '[fotoğraf gönderdi]')).join('\n') }
  : m));

// OpenAI uyumlu sohbet uç noktası; önce birincil servis, hata olursa yedek servis.
// araclar: modele verilen araçlar; model araç çağırırsa { araclar: [{ ad, arg }], arac: ilki } döner.
// gorsel: false = sadece yazı; true = son mesajda fotoğraf var (görsel model, araç yok);
// 'arac' = önceki bir mesajda fotoğraf var ve araçlar açık: önce fotoğrafı görüp araç da çağırabilen Gemini,
// olmazsa fotoğrafsız metin modeli.
// aracsizSistem: araç verilmeyen servislerde kullanılacak sistem metni ("işlem yapamazsın").
// atla / sadeceAracli: cevap tekrar istenirken sıradaki (araçlı) servisten başlamak için.
export async function llmIstek(env, mesajlar, {
  json = false, maxToken = 900, sicaklik = 0.9, araclar = null, gorsel = false, aracsizSistem = null, atla = 0, sadeceAracli = false,
} = {}) {
  const a = env.ayar;
  const groq = (model, ms) => a.GROQ_API_KEY && {
    url: a.GROQ_API_URL || 'https://api.groq.com/openai/v1/chat/completions', anahtar: a.GROQ_API_KEY, model, maxToken, mesajlar: ms,
  };
  const gemini = (ms) => a.GEMINI_API_KEY && {
    url: `${a.GEMINI_API_BASE || 'https://generativelanguage.googleapis.com'}/v1beta/openai/chat/completions`,
    anahtar: a.GEMINI_API_KEY,
    // Lite hızlı (1-2 sn); normal flash ücretsiz katmanda 30 sn sürebiliyor
    model: a.GEMINI_MODEL || 'gemini-flash-lite-latest',
    maxToken: Math.max(maxToken, 4096), // düşünme jetonları da bu sınıra sayılır
    mesajlar: ms,
  };
  // Groq'ta her modelin ayrı dakika sınırı var (ücretsiz: 8000 token/dk); biri dolunca sıradakine geçilir.
  const metinModeli = a.GROQ_MODEL || 'openai/gpt-oss-120b';
  const yedekModel = a.GROQ_YEDEK_MODEL || 'openai/gpt-oss-20b';
  const gorselModel = a.GROQ_GORSEL_MODEL || 'qwen/qwen3.8-27b';
  const duz = metinHali(mesajlar);
  // Araçları sadece gpt-oss modelleri güvenilir çağırıyor. Görsel model aracı düz yazı olarak döküyor,
  // Gemini (ücretsiz) bazen aracı çağırmadan "yapıyorum" diyor: bu ikisine araç verilmez.
  const aracsiz = (s) => s && {
    ...s, aracYok: true, mesajlar: araclar && aracsizSistem ? s.mesajlar.map((m, i) => (i === 0 ? { ...m, content: aracsizSistem } : m)) : s.mesajlar,
  };
  const servisler = (gorsel === true ? [groq(gorselModel, mesajlar), gemini(mesajlar)]
    : gorsel === 'arac' ? [groq(metinModeli, duz), groq(yedekModel, duz), aracsiz(groq(gorselModel, mesajlar)), aracsiz(gemini(mesajlar))]
      : [groq(metinModeli, mesajlar), groq(yedekModel, mesajlar), aracsiz(gemini(mesajlar)), aracsiz(groq(gorselModel, mesajlar))]
  ).filter(Boolean).map((s, sira) => ({ ...s, sira })).slice(atla).filter((s) => !sadeceAracli || (araclar && !s.aracYok));
  if (!servisler.length) throw hata(404, 'Kumru kapalı');
  for (const s of servisler) {
    try {
      const res = await fetch(s.url, {
        method: 'POST',
        headers: { authorization: `Bearer ${s.anahtar}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          model: s.model,
          messages: s.mesajlar,
          temperature: sicaklik,
          max_tokens: s.maxToken,
          // Düşünen modeller: düşünmeyi kısa tut, cevap hızlı gelsin
          ...(/gpt-oss/.test(s.model) ? { reasoning_effort: 'low' } : {}),
          ...(/qwen3/.test(s.model) ? { reasoning_effort: 'none' } : {}),
          ...(json ? { response_format: { type: 'json_object' } } : {}),
          ...(araclar && !s.aracYok ? { tools: araclar, tool_choice: 'auto' } : {}),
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
      const cagrilar = (Array.isArray(m.tool_calls) ? m.tool_calls : [])
        .map((x) => x?.function).filter((f) => f?.name)
        .map((f) => ({ ad: f.name, arg: (typeof f.arguments === 'object' ? f.arguments : jsonOku(f.arguments, null)) || {} }));
      const bilgi = { sira: s.sira, aracli: !!araclar && !s.aracYok };
      if (cagrilar.length) return { metin, arac: cagrilar[0], araclar: cagrilar, ...bilgi };
      if (metin) return { metin, arac: null, araclar: [], ...bilgi };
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

// Kumru'nun açabildiği sayfalar
const SAYFALAR = {
  sohbetler: ['/naberapp', 'Sohbetler'],
  yeni_sohbet: ['/naberapp?sekme=arkadaslar', 'Yeni sohbet / Arkadaş ekle'],
  istekler: ['/naberapp?sekme=istekler', 'İstekler ve davetler'],
  yeni_grup: ['/naberapp/yeni-grup', 'Yeni grup'],
  notlarim: ['/naberapp/notlar', 'Notlarım'],
  testler: ['/testler', 'Testler'],
  yeni_test: ['/test/yeni', 'Yeni test'],
  testlerim: ['/testlerim', 'Testlerim'],
  cozduklerim: ['/cozduklerim', 'Çözdüklerim'],
  ayarlar: ['/ayarlar', 'Ayarlar'],
  gizlilik: ['/ayarlar#gizlilik', 'Gizlilik ayarları'],
  depolama: ['/ayarlar#depolama', 'Depolama'],
  cikartma: ['/cikartma', 'Çıkartma'],
};
// Telefon ayar ekranları (Android uygulaması açar)
const TELEFON_AYARLARI = {
  wifi: 'Wi-Fi', bluetooth: 'Bluetooth', ses: 'Ses', ekran: 'Ekran ve parlaklık', bildirim: 'Bildirimler',
  konum: 'Konum', pil: 'Pil', mobil_veri: 'Mobil veri', uygulama: 'Uygulama ayarları', genel: 'Ayarlar',
};
const SESSIZ_AD = { '8s': '8 saat', '1h': '1 hafta', hep: 'Her zaman', kapat: 'Sesi aç' };

export const ARAC_TALIMATI = `

ARAÇLAR: Sadece kullanıcı isteyince çağır. Hiçbiri kendiliğinden çalışmaz: ekrana onay kartı çıkar, kullanıcı onaylar.
- Bir iş için MUTLAKA aracı çağır; aracı çağırmadan "açtım", "kuruyorum" gibi şeyler söyleme. Kısa bir cümleyle ne hazırladığını söyle.
- Zamanı yukarıdaki "şu an"a göre hesapla. Kime, ne zaman gibi bilgi eksikse sor: hazır seçenek verebiliyorsan soru_sor ile (soruyu ayrıca metin olarak yazma), veremiyorsan düz yazıyla. Kullanıcıya YYYY-MM-DD gibi teknik biçim gösterme.
- alarm_kur: Android uygulamasında telefona alarm, tarayıcıda takvim dosyası. telefon_ayari_ac sadece Android uygulamasında çalışır.
- Yapamadıkların: telefonla arama, başka uygulama açmak, mesajı hemen göndermek, internette arama. Dürüstçe söyle.`;

// Araç verilmeyen yedek servisler için (bkz. llmIstek)
export const ARACSIZ_NOT = `

Şu an onay kartı çıkaramıyorsun (işlem araçların geçici olarak kapalı). Kullanıcı bir iş isterse (mesaj zamanlama, tema, alarm, ayar açma vb.) yaptığını ASLA söyleme: "Şu an bunu yapamıyorum, birazdan tekrar dene" de; istersen elle nasıl yapılacağını kısaca anlat.`;

// Kumru'nun kullanabildiği araçlar. Açıklamalar kısa tutulur: her istekte gönderiliyorlar.
const arac = (name, description, properties, required = []) => ({
  type: 'function', function: { name, description, parameters: { type: 'object', properties, required } },
});
const yazi = (description) => ({ type: 'string', description });
const secim = (degerler, description) => ({ type: 'string', enum: degerler, ...(description ? { description } : {}) });
const ZAMAN = 'YYYY-MM-DD HH:MM (Türkiye saati)';
export const ARACLAR = [
  arac('mesaj_zamanla', 'İleri bir zamanda birine, gruba ya da kendine mesaj (en erken 1 dk, en geç 7 gün sonra).', {
    kime: yazi('Kişi/grup adı, eksiz ("Ali\'ye" değil "Ali"); kendine ise "kendime"'),
    zaman: yazi(ZAMAN),
    metin: yazi('Mesaj; söylenmediyse kısa ve doğal yaz'),
  }, ['kime', 'zaman', 'metin']),
  arac('uygulama_ayari', 'Tema ve/veya mesaj yazı boyutu; ikisi istenirse tek çağrıda.', {
    tema: secim(['acik', 'koyu']), yazi_boyutu: secim(['kucuk', 'orta', 'buyuk']),
  }),
  arac('sayfa_ac', 'Uygulamada bir sayfaya götür.', { sayfa: secim(Object.keys(SAYFALAR)) }, ['sayfa']),
  arac('sessize_al', 'Sohbeti sessize al ya da sesini aç.', {
    kime: yazi('Kişi/grup adı'), sure: secim(['8s', '1h', 'hep', 'kapat'], '8s=8 saat, 1h=1 hafta, hep=her zaman, kapat=sesi aç'),
  }, ['kime', 'sure']),
  arac('alarm_kur', 'Alarm ya da hatırlatıcı.', { zaman: yazi(ZAMAN), etiket: yazi('Kısa ad, ör. "Dişçi"') }, ['zaman']),
  arac('telefon_ayari_ac', 'Telefonun ayar ekranını aç.', { ayar: secim(Object.keys(TELEFON_AYARLARI)) }, ['ayar']),
  arac('soru_sor', 'Kullanıcıya düğmeli soru sor (2-4 hazır seçenek). Hazır seçenek veremiyorsan bu aracı kullanma, düz yazıyla sor.', {
    soru: yazi('Kısa soru; teknik biçim (YYYY-MM-DD gibi) yazma'),
    secenekler: { type: 'array', items: { type: 'string' }, description: '2-4 kısa seçenek, ör. "Bu akşam 20:00", "Yarın 09:00"' },
  }, ['soru', 'secenekler']),
];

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

// Aracı çağırmadan iş yapıyormuş gibi konuşma ("Wi-Fi ayarını açıyorum", "onay kartını gönderiyorum")
const SAHTE_EYLEM = /(açıyorum|kuruyorum|ayarlıyorum|hazırlıyorum|susturuyorum|zamanlıyorum|ekliyorum|değiştiriyorum|güncelliyorum|onay kartı|kartı (gönder|hazırla|bırak|çıkar))/i;

// Araç çağrılarını onay kartlarına çevir (geçersiz olanlar atlanır)
async function eylemler(c, u, araclar) {
  const out = [];
  let liste = null;
  const sohbetler = async () => (liste ||= await sohbetSecenekleri(c, u));
  for (const { ad, arg } of araclar.slice(0, 4)) {
    if (ad === 'mesaj_zamanla') out.push(await zamanlaTaslagi(c, u, arg, await sohbetler()));
    else if (ad === 'uygulama_ayari') {
      const tema = ['acik', 'koyu'].includes(arg.tema) ? arg.tema : null;
      const yazi = ['kucuk', 'orta', 'buyuk'].includes(arg.yazi_boyutu) ? arg.yazi_boyutu : null;
      const onceki = out.find((x) => x.tur === 'ayar'); // model iki ayrı çağrı yaptıysa tek kartta birleştir
      if (onceki) { onceki.tema ||= tema; onceki.yazi_boyutu ||= yazi; } else if (tema || yazi) out.push({ tur: 'ayar', tema, yazi_boyutu: yazi });
    } else if (ad === 'sayfa_ac' && SAYFALAR[arg.sayfa]) {
      out.push({ tur: 'sayfa', sayfa: arg.sayfa, yol: SAYFALAR[arg.sayfa][0], ad: SAYFALAR[arg.sayfa][1] });
    } else if (ad === 'sessize_al' && SESSIZ_AD[arg.sure]) {
      const l = await sohbetler();
      const sec = enIyiSohbet(kes(arg.kime, 60), l);
      out.push({ tur: 'sessiz', kime: kes(arg.kime, 60), sohbet_id: sec?.id || null, sure: arg.sure, secenekler: l.map(({ id, ad: a }) => ({ id, ad: a })) });
    } else if (ad === 'alarm_kur') {
      const zaman = trZaman(arg.zaman);
      if (zaman && zaman > Date.now() && zaman < Date.now() + 366 * 86400000) out.push({ tur: 'alarm', zaman, etiket: kes(arg.etiket, 40) || 'Alarm' });
    } else if (ad === 'soru_sor') {
      const soru = kes(kimlikTemizle(arg.soru), 200);
      const secenekler = [...new Set((Array.isArray(arg.secenekler) ? arg.secenekler : []).map((x) => kes(kimlikTemizle(x), 60)).filter(Boolean))].slice(0, 4);
      if (soru && secenekler.length >= 2) out.push({ tur: 'soru', soru, secenekler });
    } else if (ad === 'telefon_ayari_ac' && TELEFON_AYARLARI[arg.ayar]) {
      out.push({ tur: 'telefon_ayari', ayar: arg.ayar, ad: TELEFON_AYARLARI[arg.ayar] });
    }
  }
  return out;
}

async function zamanlaTaslagi(c, u, arg, hazirListe = null) {
  const liste = hazirListe || await sohbetSecenekleri(c, u);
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
    // Fotoğraf son mesajdaysa soru fotoğrafla ilgili: görsel model, araç yok.
    // Daha önceki bir mesajdaysa araçlar da açık kalır (ör. fotoğraftan sonra "temayı aç").
    const sonKullanici = gecmis.findLastIndex((m) => m?.rol !== 'kumru');
    const gorsel = gorselSira < 0 ? false : gorselSira === sonKullanici ? true : 'arac';
    // Kılavuz bölümleri son iki kullanıcı mesajına göre seçilir (devam soruları için bir öncekine de bakılır)
    const soru = gecmis.filter((m) => m?.rol !== 'kumru').slice(-2).map((m) => kes(m?.metin, 300)).join(' ');
    const temel = kumruSistem(u, { soru }) + (sesli
      ? '\n\nŞU AN SESLİ SOHBET MODUNDASIN: Cevabın sesli okunacak. En fazla 2-3 kısa cümle kur. Liste, madde işareti, emoji, link, kod ve markdown kullanma.'
      : '');
    const FOTO_NOT = '\n\nKullanıcı sana bir fotoğraf gönderdi. Fotoğrafta gördüğünü dürüstçe anlat; emin olmadığın şeyi uydurma. Fotoğraftaki kişileri tanımlamaya çalışma (kim olduklarını söyleme).';
    const ESKI_FOTO_NOT = '\n\nKullanıcı daha önce bir fotoğraf gönderdi ama şu an fotoğrafı göremiyorsun; sadece konuşmayı biliyorsun. Fotoğrafla ilgili yeni bir ayrıntı sorulursa uydurma, fotoğrafı tekrar göndermesini iste.';
    const sistem = gorsel === true ? temel + FOTO_NOT : temel + (gorsel ? ESKI_FOTO_NOT : '') + ARAC_TALIMATI;
    const aracsizSistem = temel + (gorsel ? FOTO_NOT : '') + ARACSIZ_NOT;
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
    const secenek = { maxToken: sesli ? 220 : 900, sicaklik: 0.8, gorsel, araclar: gorsel === true ? null : ARACLAR, aracsizSistem };
    let r = await llmIstek(c.env, mesajlar, secenek);
    // Model aracı çağırmadan "açıyorum/kuruyorum" dediyse sıradaki araçlı modele bir kez daha sor
    if (r.aracli && !r.araclar.length && SAHTE_EYLEM.test(r.metin)) {
      const r2 = await llmIstek(c.env, mesajlar, { ...secenek, atla: r.sira + 1, sadeceAracli: true }).catch(() => null);
      if (r2?.araclar?.length) r = r2;
    }
    if (r.araclar?.length) {
      const liste = await eylemler(c, u, r.araclar);
      // Seçeneksiz soru_sor: soruyu düz yazı olarak ver (boş cevap kalmasın)
      const yazili = r.araclar.find((x) => x.ad === 'soru_sor' && x.arg?.soru);
      if (!liste.length && yazili && !r.metin) r.metin = String(yazili.arg.soru).replace(/\s*\(?YYYY[^)]*\)?/g, '').trim();
      if (liste.length) {
        const bulunamadi = liste.some((x) => (x.tur === 'zamanla' || x.tur === 'sessiz') && !x.sohbet_id);
        const sadeceSoru = liste.every((x) => x.tur === 'soru');
        const yazi = kimlikTemizle(r.metin) || (sadeceSoru ? '' : bulunamadi
          ? 'Kimi kastettiğini bulamadım; listeden seç, sonra onayla.'
          : 'Hazırladım. Kontrol et, uygunsa onayla.');
        return { cevap: kes(yazi, 600), eylemler: liste, ...(liste.length === 1 && liste[0].tur === 'zamanla' ? { eylem: liste[0] } : {}) };
      }
    }
    return { cevap: kes(kimlikTemizle(r.metin), sesli ? 600 : 4000) || 'Buna bir cevap bulamadım, başka türlü sorar mısın?' };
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
