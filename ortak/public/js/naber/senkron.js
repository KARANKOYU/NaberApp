// NaberApp senkronu: tek uç nokta (/api/guncellemeler) üzerinden yoklama, çevrimdışı gönderim kuyruğu,
// yerel depo ile birleştirme. Sayfalar olaylara abone olur.
//
// Yoklama aralığı: açık sohbet 4 sn, NaberApp listesi 15 sn, diğer sayfalar 60 sn. Sekme gizliyken durur.
import { api } from '../api.js';
import { durum } from '../durum.js';
import * as depo from './depo.js';

const ARALIK = { sohbet: 4000, liste: 15000, diger: 60000 };

export const sb = {
  hazir: false,
  ben: null,
  son: 0,
  sohbetler: new Map(),
  kisiler: {},
  bekleyen: { istek: 0, davet: 0 },
  acik: null,       // açık sohbet id
  mod: 'diger',     // 'sohbet' | 'liste' | 'diger'
  cevrimici: navigator.onLine,
};

const dinleyiciler = new Map();
export function dinle(olay, f) {
  if (!dinleyiciler.has(olay)) dinleyiciler.set(olay, new Set());
  dinleyiciler.get(olay).add(f);
  return () => dinleyiciler.get(olay)?.delete(f);
}
function yay(olay, veri) {
  for (const f of dinleyiciler.get(olay) || []) {
    try { f(veri); } catch (e) { console.error(e); }
  }
}

let zamanlayici = null;
let calisiyor = false;
let bekleyenOkundu = null;
let durumSayac = 0;
let menuYenile = () => {};

export function menuBagla(f) { menuYenile = f; }

// ---------------------------------------------------------------- başlat / durdur

let baslatma = null;
export function baslat() {
  if (!durum.ben) return Promise.resolve();
  if (sb.hazir && sb.ben === durum.ben.id) return Promise.resolve();
  if (baslatma) return baslatma;
  baslatma = (async () => {
    sb.ben = durum.ben.id;
    try {
      await depo.depoAc(sb.ben);
      const yerel = await depo.sohbetleriAl();
      for (const s of yerel) sb.sohbetler.set(s.id, s);
      sb.kisiler = await depo.kisileriAl();
      sb.son = await depo.metaAl('son', 0);
    } catch (e) {
      console.warn('Yerel depo kullanılamıyor', e);
    }
    sb.hazir = true;
    rozetGuncelle();
    yay('liste');
    await listeYenile().catch(() => {});
    kuyruguGonder();
    planla(0);
  })().finally(() => { baslatma = null; });
  return baslatma;
}

export function durdur() {
  clearTimeout(zamanlayici);
  zamanlayici = null;
  sb.hazir = false;
  sb.sohbetler.clear();
  sb.kisiler = {};
  sb.son = 0;
  sb.acik = null;
  durum.rozetler.naberapp = 0;
}

export function modAyarla(mod, acik = null) {
  const degisti = sb.mod !== mod || sb.acik !== acik;
  sb.mod = mod;
  sb.acik = acik;
  if (degisti && sb.hazir) planla(mod === 'sohbet' ? 0 : 300);
}

function planla(ms) {
  clearTimeout(zamanlayici);
  if (!sb.hazir || document.hidden) return;
  zamanlayici = setTimeout(yokla, ms ?? ARALIK[sb.mod] ?? ARALIK.diger);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearTimeout(zamanlayici);
  else planla(0);
});
window.addEventListener('online', () => { sb.cevrimici = true; yay('baglanti', true); kuyruguGonder(); planla(0); });
window.addEventListener('offline', () => { sb.cevrimici = false; yay('baglanti', false); });

// ---------------------------------------------------------------- yoklama

export function okunduBildir(chatId, mesajId) {
  if (typeof mesajId !== 'number') return;
  const s = sb.sohbetler.get(chatId);
  if (s && (s.son_okunan_id || 0) >= mesajId && !s.okunmamis) return;
  bekleyenOkundu = `${chatId}:${mesajId}`;
  if (s) {
    s.son_okunan_id = Math.max(s.son_okunan_id || 0, mesajId);
    s.okunmamis = 0;
    s.bahsedildi = false;
    depo.sohbetleriYaz([s]).catch(() => {});
    rozetGuncelle();
    yay('liste');
  }
}

export async function yokla() {
  if (calisiyor || !sb.hazir) return;
  calisiyor = true;
  try {
    const p = new URLSearchParams({ son: String(sb.son || 0) });
    if (sb.mod === 'sohbet' && sb.acik) {
      p.set('acik', sb.acik);
      if (durumSayac++ % 8 === 0) p.set('durum', '1');
    }
    const okundu = bekleyenOkundu;
    if (okundu) p.set('okundu', okundu);
    const r = await api(`/api/guncellemeler?${p}`);
    if (okundu === bekleyenOkundu) bekleyenOkundu = null;
    sb.cevrimici = true;
    await yanitIsle(r);
  } catch (e) {
    if (e.durum === 401) { durdur(); return; }
    if (e.durum === 0) sb.cevrimici = false;
  } finally {
    calisiyor = false;
    planla();
  }
}

async function yanitIsle(r) {
  if (r.hesap) {
    if (r.gizlenen?.length) {
      await depo.mesajlariSil(r.gizlenen);
      yay('mesajlar', { gizlenen: r.gizlenen });
    }
    await listeYenile();
    yay('hesap');
  }
  if (r.bekleyen) sb.bekleyen = r.bekleyen;
  if (r.sohbetler?.length) {
    for (const s of r.sohbetler) sb.sohbetler.set(s.id, s);
    await depo.sohbetleriYaz(r.sohbetler).catch(() => {});
    yay('liste');
  }
  if (r.silinen?.length) {
    const etkilenen = new Set();
    for (const x of r.silinen) {
      const m = await depo.mesajAl(x.id).catch(() => null);
      if (m) {
        if (m.dosya?.id) depo.medyaSil(m.dosya.id).catch(() => {});
        await depo.mesajlariYaz([{ ...m, silindi: true, metin: null, url: null, dosya: null, tepkiler: [], anket: undefined }]);
        etkilenen.add(x.chat_id);
      }
    }
    for (const id of etkilenen) yay('mesajlar', { chatId: id });
  }
  if (r.acik) {
    await mesajlariIsle(r.acik.id, r.acik);
    if (r.acik.devam) await sohbetSenkron(r.acik.id);
    else await depo.metaYaz(`senkron:${r.acik.id}`, { g: r.son, id: 0 });
  } else if (sb.mod === 'sohbet' && sb.acik && !r.sohbetler?.some((s) => s.id === sb.acik)) {
    // Açık sohbette değişiklik yok: imleç ilerleyebilir
    const im = await depo.metaAl(`senkron:${sb.acik}`);
    if (im) await depo.metaYaz(`senkron:${sb.acik}`, { g: r.son, id: 0 });
  }
  if (r.karsi_durum !== undefined) yay('karsi_durum', { chatId: sb.acik, durum: r.karsi_durum });
  sb.son = r.son;
  await depo.metaYaz('son', r.son).catch(() => {});
  rozetGuncelle();
}

async function mesajlariIsle(chatId, v) {
  if (v.kisiler) {
    Object.assign(sb.kisiler, v.kisiler);
    depo.kisileriYaz(v.kisiler).catch(() => {});
  }
  const mesajlar = v.mesajlar || [];
  for (const m of mesajlar) {
    if (m.silindi) {
      const eski = await depo.mesajAl(m.id).catch(() => null);
      if (eski?.dosya?.id) depo.medyaSil(eski.dosya.id).catch(() => {});
    }
  }
  await depo.mesajlariYaz(mesajlar).catch(() => {});
  const s = sb.sohbetler.get(chatId);
  if (s) {
    let degisti = false;
    if (v.okuma !== undefined && s.okuma !== v.okuma) { s.okuma = v.okuma; degisti = true; }
    if (v.sabit_mesaj_id !== undefined && s.sabit_mesaj_id !== v.sabit_mesaj_id) { s.sabit_mesaj_id = v.sabit_mesaj_id; degisti = true; }
    if (v.sureli_sn !== undefined && s.sureli_sn !== v.sureli_sn) { s.sureli_sn = v.sureli_sn; degisti = true; }
    if (degisti) depo.sohbetleriYaz([s]).catch(() => {});
  }
  yay('mesajlar', { chatId, mesajlar, okuma: v.okuma, sabit_mesaj_id: v.sabit_mesaj_id, sureli_sn: v.sureli_sn });
}

// Tam liste (ilk açılış, hesap değişikliği): artık üyesi olmadığım sohbetleri yerelden de sil
export async function listeYenile() {
  const r = await api('/api/sohbetler');
  const yeni = new Set(r.sohbetler.map((s) => s.id));
  for (const id of [...sb.sohbetler.keys()]) {
    if (!yeni.has(id)) {
      sb.sohbetler.delete(id);
      depo.sohbetSilYerel(id).catch(() => {});
    }
  }
  for (const s of r.sohbetler) {
    const eski = sb.sohbetler.get(s.id);
    sb.sohbetler.set(s.id, { ...s, okuma: eski?.okuma });
  }
  sb.bekleyen = r.bekleyen || sb.bekleyen;
  await depo.sohbetleriYaz([...sb.sohbetler.values()], { tamListe: true }).catch(() => {});
  if (!sb.son) {
    sb.son = r.son;
    depo.metaYaz('son', r.son).catch(() => {});
  }
  rozetGuncelle();
  yay('liste');
  return r;
}

// Bir sohbeti yerel depo ile eşitle (açılışta)
export async function sohbetSenkron(chatId) {
  let im = await depo.metaAl(`senkron:${chatId}`);
  if (!im) {
    const r = await api(`/api/sohbetler/${encodeURIComponent(chatId)}/mesajlar`);
    await mesajlariIsle(chatId, r);
    await depo.metaYaz(`senkron:${chatId}`, { g: r.son, id: 0 });
    if (!r.devam) await depo.metaYaz(`bas:${chatId}`, true);
    return;
  }
  for (let i = 0; i < 50; i++) {
    const r = await api(`/api/sohbetler/${encodeURIComponent(chatId)}/mesajlar?sonra=${im.g}&sonra_id=${im.id}`);
    await mesajlariIsle(chatId, r);
    if (r.devam && r.mesajlar.length) {
      const son = r.mesajlar[r.mesajlar.length - 1];
      im = { g: son.guncelleme, id: son.id };
    } else {
      im = { g: r.son, id: 0 };
      await depo.metaYaz(`senkron:${chatId}`, im);
      return;
    }
  }
  await depo.metaYaz(`senkron:${chatId}`, im);
}

// Daha eski mesajlar (yukarı kaydırınca)
export async function eskiMesajlar(chatId, enEskiId) {
  if (await depo.metaAl(`bas:${chatId}`)) return { bitti: true };
  const r = await api(`/api/sohbetler/${encodeURIComponent(chatId)}/mesajlar?once=${enEskiId}`);
  await mesajlariIsle(chatId, r);
  if (!r.devam) await depo.metaYaz(`bas:${chatId}`, true);
  return { bitti: !r.devam, adet: r.mesajlar.length };
}

// ---------------------------------------------------------------- rozet

function rozetGuncelle() {
  let n = 0;
  const now = Date.now();
  for (const s of sb.sohbetler.values()) {
    if ((s.sessiz_bitis || 0) > now && !s.bahsedildi) continue;
    n += s.okunmamis || 0;
  }
  n += (sb.bekleyen.istek || 0) + (sb.bekleyen.davet || 0);
  const yeni = n > 99 ? '99+' : n;
  if (durum.rozetler.naberapp !== yeni) {
    durum.rozetler.naberapp = yeni;
    menuYenile();
  }
}

// ---------------------------------------------------------------- gönderim (çevrimdışı kuyruk)

export function istemciId() {
  const b = crypto.getRandomValues(new Uint8Array(12));
  return [...b].map((x) => x.toString(36).padStart(2, '0')).join('').slice(0, 20);
}

/**
 * Mesajı kuyruğa koy ve göndermeyi dene. Arayüz geçici mesajı hemen gösterir.
 * @param {string} chatId
 * @param {object} govde  { tip, metin?, url?, anket?, yanit_id? }
 * @param {{blob?:Blob, dosyaTip?:string, ad?:string}} ek  yüklenecek dosya (görsel, dosya, tek gösterimlik)
 */
export async function gonder(chatId, govde, ek = {}) {
  const id = istemciId();
  const simdi = Date.now();
  const gecici = {
    id: `g-${id}`,
    istemci_id: id,
    chat_id: chatId,
    gonderen_id: sb.ben,
    tip: govde.tip,
    metin: govde.metin || (govde.anket ? govde.anket.soru : null),
    url: govde.url || null,
    dosya: ek.blob ? { id: null, ad: ek.ad || null, boyut: ek.blob.size, mime: ek.blob.type, yerel: true } : null,
    yanit_id: govde.yanit_id || null,
    yanit: ek.yanit || null,
    anket: govde.anket ? { ...govde.anket, oylar: [], bitis: simdi + 30 * 864e5 } : undefined,
    sure: govde.sure || undefined,
    tepkiler: [],
    olusturma: simdi,
    guncelleme: simdi,
    durum: 'bekliyor',
  };
  await depo.mesajlariYaz([gecici]);
  await depo.kuyrugaEkle({ istemci_id: id, chat_id: chatId, govde, blob: ek.blob || null, dosyaTip: ek.dosyaTip || null, ad: ek.ad || null, ses: !!ek.ses, zaman: simdi, deneme: 0 });
  yay('mesajlar', { chatId, mesajlar: [gecici] });
  kuyruguGonder();
  return gecici;
}

let kuyrukCalisiyor = false;
export async function kuyruguGonder() {
  if (kuyrukCalisiyor || !sb.hazir) return;
  kuyrukCalisiyor = true;
  try {
    const isler = await depo.kuyrukAl();
    for (const is of isler) {
      const tamam = await isGonder(is);
      if (!tamam) break; // bağlantı yok: sırayı bozma, sonra tekrar dene
    }
  } finally {
    kuyrukCalisiyor = false;
  }
}

async function isGonder(is) {
  const geciciId = `g-${is.istemci_id}`;
  try {
    const govde = { ...is.govde, istemci_id: is.istemci_id, istemci_zaman: is.zaman };
    if (is.blob && !is.dosyaId) {
      const q = new URLSearchParams({ tip: is.dosyaTip || 'mesaj' });
      if (is.ad) q.set('ad', is.ad);
      if (is.ses) q.set('ses', '1'); // tek dinlemelik ses
      const up = await api(`/api/dosya?${q}`, { method: 'POST', ham: is.blob, basliklar: { 'content-type': is.blob.type || 'application/octet-stream' } });
      is.dosyaId = up.id;
      await depo.kuyrugaEkle(is);
      // Kendi gönderdiğim dosya bu cihazda hazır olsun (tek gösterimlik hariç)
      if (is.dosyaTip !== 'tek') depo.medyaKoy(up.id, is.blob).catch(() => {});
    }
    if (is.dosyaId) govde.dosya_id = is.dosyaId;
    const r = await api(`/api/sohbetler/${encodeURIComponent(is.chat_id)}/mesajlar`, { method: 'POST', body: govde });
    await depo.kuyruktanSil(is.istemci_id);
    await depo.mesajlariSil([geciciId]);
    await depo.mesajlariYaz([r.mesaj]);
    yay('mesajlar', { chatId: is.chat_id, mesajlar: [r.mesaj], silinen: [geciciId] });
    const s = sb.sohbetler.get(is.chat_id);
    if (s) {
      s.son_mesaj = { id: r.mesaj.id, tip: r.mesaj.tip, metin: (r.mesaj.metin || r.mesaj.dosya?.ad || '').slice(0, 100), gonderen_id: sb.ben, olusturma: r.mesaj.olusturma };
      s.guncelleme = r.mesaj.guncelleme;
      s.son_okunan_id = r.mesaj.id;
      depo.sohbetleriYaz([s]).catch(() => {});
      yay('liste');
    }
    return true;
  } catch (e) {
    if (e.durum === 0 || e.durum >= 500 || e.durum === 429) {
      // Geçici sorun: kuyrukta kalsın
      const m = await depo.mesajAl(geciciId);
      if (m && m.durum !== 'bekliyor') { m.durum = 'bekliyor'; await depo.mesajlariYaz([m]); yay('mesajlar', { chatId: is.chat_id, mesajlar: [m] }); }
      if (e.durum === 429) setTimeout(kuyruguGonder, 15000);
      return false;
    }
    // Kalıcı hata (izin yok, geçersiz): kuyruktan çıkar, mesajı "gönderilemedi" işaretle
    await depo.kuyruktanSil(is.istemci_id);
    const m = await depo.mesajAl(geciciId);
    if (m) {
      m.durum = 'hata';
      m.hata = e.message;
      await depo.mesajlariYaz([m]);
      yay('mesajlar', { chatId: is.chat_id, mesajlar: [m] });
    }
    yay('gonderim_hatasi', { chatId: is.chat_id, hata: e, premium: e.veri?.premium });
    return true;
  }
}

// Gönderilemeyen mesajı tekrar dene ya da vazgeç
export async function tekrarDene(m) {
  await depo.mesajlariSil([m.id]);
  const govde = { tip: m.tip, metin: m.metin || undefined, url: m.url || undefined, yanit_id: m.yanit_id || undefined };
  if (m.anket) govde.anket = { soru: m.anket.soru, secenekler: m.anket.secenekler, coklu: m.anket.coklu };
  yay('mesajlar', { chatId: m.chat_id, silinen: [m.id] });
  return gonder(m.chat_id, govde);
}
export async function vazgec(m) {
  await depo.mesajlariSil([m.id]);
  await depo.kuyruktanSil(m.istemci_id).catch(() => {});
  yay('mesajlar', { chatId: m.chat_id, silinen: [m.id] });
}

// Yerel bir değişikliği hemen göster (tepki, oy, düzenleme sonrası sunucudan tazele)
export function hemenYokla() { planla(0); }
