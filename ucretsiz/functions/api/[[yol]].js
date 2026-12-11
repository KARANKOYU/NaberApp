// Tüm /api/* istekleri ortak çekirdeğe gider
import { handle } from '../../../ortak/sunucu/index.js';
import { ortamOlustur, istekSay, kotaYaz } from '../../lib/ortam.js';

export async function onRequest(context) {
  const { request, env } = context;
  istekSay();
  const url = new URL(request.url);
  // Değişmeyen dosyalar (test kapakları, soru görselleri, çıkartmalar) Cloudflare önbelleğinden
  const onbellekli = request.method === 'GET' && url.pathname.startsWith('/api/dosya/');
  let cache = null;
  if (onbellekli) {
    try {
      cache = caches.default;
      const r = await cache.match(request);
      if (r) return r;
    } catch { cache = null; }
  }
  const yanit = await handle(request, ortamOlustur(env), { waitUntil: (p) => context.waitUntil(p) });
  if (cache && yanit.status === 200 && yanit.headers.get('x-onbellek') === '1') {
    context.waitUntil(cache.put(request, yanit.clone()).catch(() => {}));
  }
  context.waitUntil(kotaYaz(env.DB));
  return yanit;
}
