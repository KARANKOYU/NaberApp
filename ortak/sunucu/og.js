// /test/<id> sayfası için Open Graph etiketleri (WhatsApp vb. önizleme JS çalıştırmaz)
import { htmlKacis, iyelik } from './yardimci.js';

export async function ogSayfasi(env, id, html, koken) {
  let baslik = 'Beni Ne Kadar Tanıyorsun?';
  let aciklama = 'Arkadaşını ne kadar tanıyorsun? Testi çöz, skor tablosuna gir.';
  let resim = `${koken}/img/og.png`;
  if (/^[A-Za-z0-9]{8}$/.test(id)) {
    const t = await env.db.get(
      'SELECT t.baslik, t.kapak_id, u.ad FROM tests t JOIN users u ON u.id = t.user_id WHERE t.id = $1',
      [id],
    );
    if (t) {
      baslik = `${iyelik(t.ad)} testi — çözebilir misin?`;
      aciklama = `${t.baslik} · ${t.ad} hakkında ne kadar bilgilisin? Hemen çöz.`;
      if (t.kapak_id) resim = `${koken}/api/dosya/${t.kapak_id}`;
    }
  }
  const etiketler = [
    `<meta property="og:type" content="website">`,
    `<meta property="og:title" content="${htmlKacis(baslik)}">`,
    `<meta property="og:description" content="${htmlKacis(aciklama)}">`,
    `<meta property="og:image" content="${htmlKacis(resim)}">`,
    `<meta property="og:url" content="${htmlKacis(`${koken}/test/${id}`)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
  ].join('\n');
  return html
    .replace(/<title>[^<]*<\/title>/, `<title>${htmlKacis(baslik)}</title>`)
    .replace('<!--OG-->', etiketler);
}
