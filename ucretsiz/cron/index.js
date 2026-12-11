// Günlük temizlik Worker'ı (Cron Trigger). Pages Functions zamanlanmış görev desteklemediği için
// aynı D1 veritabanlarına bağlı bu küçük Worker ayrıca yayınlanır (ücretsiz planda var).
import { gunlukTemizlik } from '../../ortak/sunucu/temizlik.js';
import { ortamOlustur } from '../lib/ortam.js';

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(gunlukTemizlik(ortamOlustur(env)).then((r) => console.log('Günlük temizlik', JSON.stringify(r))));
  },
  async fetch() {
    return new Response('Bu Worker sadece zamanlanmış temizlik yapar.', { status: 404 });
  },
};
