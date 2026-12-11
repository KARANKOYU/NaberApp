// /test/<id>: index.html + Open Graph etiketleri (WhatsApp önizlemesi için)
import { ogSayfasi } from '../../../ortak/sunucu/index.js';
import { ortamOlustur, istekSay, kotaYaz } from '../../lib/ortam.js';

export async function onRequestGet(context) {
  const { request, env, params } = context;
  istekSay();
  const html = await (await env.ASSETS.fetch(new URL('/', request.url))).text();
  let sayfa = html;
  try {
    sayfa = await ogSayfasi(ortamOlustur(env), params.id, html, new URL(request.url).origin);
  } catch (e) {
    console.error('OG hatası', e);
  }
  context.waitUntil(kotaYaz(env.DB));
  return new Response(sayfa, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' } });
}
