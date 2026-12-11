import { hata, simdi, GUN, yeniId } from '../yardimci.js';
import { girisGerekli } from '../oturum.js';
import { planBilgi, SINIRLAR } from '../../public/js/planlar.js';
import { sinirla } from '../sinir.js';

// Dosyanın ilk baytlarından gerçek türünü bul (içerik türü sahteciliğine karşı)
export function turBul(b) {
  const s = (i, n) => String.fromCharCode(...b.slice(i, i + n));
  if (b.length >= 12 && s(0, 4) === 'RIFF' && s(8, 4) === 'WEBP') return 'image/webp';
  if (b.length >= 8 && b[0] === 0x89 && s(1, 3) === 'PNG') return 'image/png';
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 6 && s(0, 4) === 'GIF8') return 'image/gif';
  if (b.length >= 12 && s(4, 4) === 'ftyp') return 'video/mp4';
  if (b.length >= 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'video/webm';
  if (b.length >= 4 && s(0, 4) === '%PDF') return 'application/pdf';
  if (b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04) return 'application/zip';
  if (b.length >= 3 && (s(0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0))) return 'audio/mpeg';
  if (b.length >= 4 && s(0, 4) === 'OggS') return 'audio/ogg';
  return 'application/octet-stream';
}

const GORSEL = ['image/webp', 'image/png', 'image/jpeg', 'image/gif'];

// tip → kurallar
const TIPLER = {
  kapak: { izin: GORSEL, plan: 'kapak', omur: 1 * GUN },   // test kaydedilince test süresine bağlanır
  soru: { izin: GORSEL, plan: 'gorsel', omur: 1 * GUN },
  mesaj: { izin: null, plan: null, omur: 30 * GUN },         // v2 (dosya: Premium; görsel/klavye GIF'i: herkes)
  tek: { izin: [...GORSEL, 'video/mp4', 'video/webm', 'audio/ogg', 'audio/mpeg'], plan: null, omur: 7 * GUN }, // tek gösterimlik (foto/video/ses)
  cikartma: { izin: [...GORSEL, 'image/webp'], plan: null, omur: null },             // v3
  grup: { izin: GORSEL, plan: 'grup', omur: null },                                   // v2 grup fotoğrafı
  profil: { izin: GORSEL, plan: null, omur: null },                                   // Kral profil kapağı
  avatar: { izin: GORSEL, plan: null, omur: 1 * GUN },                                 // profil fotoğrafı (kaydedilince kalıcı)
  ses: { izin: ['video/webm', 'video/mp4', 'audio/ogg', 'audio/mpeg'], plan: null, omur: 30 * GUN }, // sesli mesaj (herkes)
  durum: { izin: GORSEL, plan: null, omur: 2 * GUN },                                  // 24 saatlik durum
};

export async function dosyaKaydet(c, { tip, veri, mime, ad, omur }) {
  const id = yeniId() + yeniId().slice(0, 8);
  await c.fdb.run(
    `INSERT INTO files (id, sahip_id, tip, mime, ad, boyut, veri, olusturma, silinme_tarihi)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [id, c.user.id, tip, mime, ad || null, veri.length, veri, simdi(), omur ? simdi() + omur : null],
  );
  return id;
}

export const rotalar = [
  ['POST', '/api/dosya', async (c) => {
    const u = girisGerekli(c);
    const tip = c.url.searchParams.get('tip') || '';
    const kural = TIPLER[tip];
    if (!kural) throw hata(400, 'Geçersiz dosya tipi');
    const p = planBilgi(u.plan);
    if (kural.plan && !p[kural.plan]) throw hata(403, 'Bu özellik Premium', { premium: true });
    if (tip === 'profil' && u.plan !== 'kral') throw hata(403, 'Profil kapağı Kral özelliği', { premium: true });
    const uzunluk = Number(c.req.headers.get('content-length') || 0);
    if (uzunluk > SINIRLAR.dosyaBayt) throw hata(413, 'Dosya en fazla 2 MB olabilir');
    await sinirla(c, `yukle:${u.id}`, 30, 60 * 1000, 'Çok fazla dosya yükledin, biraz bekle');
    const veri = new Uint8Array(await c.req.arrayBuffer());
    if (!veri.length) throw hata(400, 'Dosya boş');
    if (veri.length > SINIRLAR.dosyaBayt) throw hata(413, 'Dosya en fazla 2 MB olabilir');
    const mime = turBul(veri);
    const gorselMi = GORSEL.includes(mime);
    if (kural.izin && !kural.izin.includes(mime)) throw hata(400, 'Bu dosya türü desteklenmiyor');
    if (tip === 'mesaj' && !gorselMi && !p.dosya) {
      throw hata(403, 'Dosya gönderme Premium özelliği', { premium: true });
    }
    const ad = (c.url.searchParams.get('ad') || '').slice(0, 100) || null;
    // Sesli mesaj kapsayıcıları (webm/mp4) ses olarak sunulsun (tek dinlemelik ses: ?ses=1)
    const sesMi = tip === 'ses' || (tip === 'tek' && c.url.searchParams.get('ses') === '1');
    const kayitMime = sesMi ? mime.replace(/^video\//, 'audio/') : mime;
    const id = await dosyaKaydet(c, { tip, veri, mime: kayitMime, ad, omur: kural.omur });
    return { id, mime: kayitMime, boyut: veri.length };
  }],

  ['GET', '/api/dosya/:id', async (c) => {
    const id = c.params.id;
    if (!/^[A-Za-z0-9]{8,40}$/.test(id)) throw hata(404, 'Dosya bulunamadı');
    const f = await c.fdb.get('SELECT mime, ad, veri, tip FROM files WHERE id = $1', [id]);
    if (!f || f.tip === 'tek') throw hata(404, 'Dosya bulunamadı');
    const veri = c.env.ikili(f.veri);
    const gorselMi = GORSEL.includes(f.mime) || f.mime.startsWith('video/') || f.mime.startsWith('audio/');
    const h = {
      'content-type': f.mime,
      'cache-control': 'public, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; sandbox",
      'content-length': String(veri.length),
    };
    // Kalıcı/herkese açık görseller CDN önbelleğine alınabilir (mesaj dosyaları alınmaz)
    if (['kapak', 'soru', 'cikartma', 'grup', 'profil', 'avatar'].includes(f.tip)) h['x-onbellek'] = '1';
    if (!gorselMi) {
      const ad = (f.ad || 'dosya').replace(/[^\w.\-]+/g, '_');
      h['content-disposition'] = `attachment; filename="${ad}"`;
    }
    return new Response(veri, { status: 200, headers: h });
  }],
];
