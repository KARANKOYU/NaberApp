// Zamanlanmış görev Worker'ı (Cron Trigger): günlük temizlik + 5 dakikada bir zamanlanmış mesajlar. Pages Functions zamanlanmış görev desteklemediği için
// aynı D1 veritabanlarına bağlı bu küçük Worker ayrıca yayınlanır (ücretsiz planda var).
import { gunlukTemizlik, sikGorev } from '../../ortak/sunucu/temizlik.js';
import { ortamOlustur } from '../lib/ortam.js';

export default {
  async scheduled(event, env, ctx) {
    const ortam = ortamOlustur(env);
    // "*/5 * * * *": zamanlanmış mesajlar; "0 3 * * *": günlük temizlik
    if (event.cron === '0 3 * * *') {
      ctx.waitUntil(gunlukTemizlik(ortam).then((r) => console.log('Günlük temizlik', JSON.stringify(r))));
    } else {
      ctx.waitUntil(sikGorev(ortam).then((r) => r.planli && console.log('Zamanlanmış mesaj', r.planli)));
    }
  },
  async fetch() {
    return new Response('Bu Worker sadece zamanlanmış temizlik yapar.', { status: 404 });
  },
};
