// VPS versiyonu: Node.js + Express + PostgreSQL.
// İş mantığı ortak çekirdekte (../ortak/sunucu); bu dosya sadece Express sarmalayıcısı.
import 'dotenv/config';
import express from 'express';
import bcrypt from 'bcrypt';
import cron from 'node-cron';
import fs from 'node:fs';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { db, pool, gocUygula } from './db.js';
import { handle, gunlukTemizlik, sikGorev, ogSayfasi, adminHazirla } from '../ortak/sunucu/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.resolve(__dirname, '../ortak/public');
const PORT = Number(process.env.PORT || 4000);
const HOST = process.env.HOST || '0.0.0.0';
const MAX_GOVDE = 3 * 1024 * 1024;

if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 16) {
  console.warn('UYARI: SESSION_SECRET boş veya kısa. .env dosyasına uzun rastgele bir değer yaz.');
}

const env = {
  platform: 'vps',
  ayar: process.env,
  db,
  dosyaDb: db, // VPS'te dosyalar aynı veritabanında ayrı "files" tablosunda (BYTEA)
  sifre: {
    hashle: (s) => bcrypt.hash(s, 10),
    dogrula: async (s, h) => (typeof h === 'string' && h.startsWith('$2') ? bcrypt.compare(s, h) : false),
  },
  ikili: (v) => v, // pg BYTEA → Buffer (Uint8Array)
  async istatistik() {
    const out = [];
    try {
      const st = fs.statfsSync(__dirname);
      const toplam = st.blocks * st.bsize;
      const bos = st.bavail * st.bsize;
      out.push({ ad: 'Disk', kullanilan: toplam - bos, sinir: toplam, birim: 'bayt' });
    } catch { /* statfs desteklenmiyorsa atla */ }
    const v = await db.get('SELECT pg_database_size(current_database()) AS n');
    out.push({ ad: 'Veritabanı boyutu', kullanilan: Number(v.n), sinir: null, birim: 'bayt' });
    const f = await db.get("SELECT pg_total_relation_size('files') AS n");
    out.push({ ad: 'Dosyalar tablosu', kullanilan: Number(f.n), sinir: null, birim: 'bayt' });
    return out;
  },
};

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', process.env.TRUST_PROXY === '1' ? true : 'loopback');

// Express isteğini Web standardı Request'e çevir
function webIstek(req) {
  const url = `${req.protocol}://${req.get('host') || 'localhost'}${req.originalUrl}`;
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (Array.isArray(v)) v.forEach((x) => headers.append(k, x));
    else if (v !== undefined) headers.set(k, v);
  }
  const init = { method: req.method, headers };
  if (!['GET', 'HEAD'].includes(req.method)) {
    let n = 0;
    const sinir = new Transform({
      transform(parca, _enc, cb) {
        n += parca.length;
        if (n > MAX_GOVDE) cb(new Error('Gövde çok büyük'));
        else cb(null, parca);
      },
    });
    init.body = Readable.toWeb(req.pipe(sinir));
    init.duplex = 'half';
  }
  return new Request(url, init);
}

async function webYanit(res, r) {
  res.status(r.status);
  r.headers.forEach((v, k) => { if (k !== 'set-cookie') res.setHeader(k, v); });
  const cerezler = r.headers.getSetCookie();
  if (cerezler.length) res.setHeader('set-cookie', cerezler);
  if (!r.body) return res.end();
  Readable.fromWeb(r.body).on('error', () => res.end()).pipe(res);
}

// Güvenlik başlıkları
app.use((req, res, next) => {
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('referrer-policy', 'strict-origin-when-cross-origin');
  res.setHeader('x-frame-options', 'SAMEORIGIN');
  next();
});

app.use('/api', async (req, res) => {
  try {
    if (Number(req.headers['content-length'] || 0) > MAX_GOVDE) {
      return res.status(413).json({ hata: 'İstek çok büyük' });
    }
    const r = await handle(webIstek(req), env, { ip: req.ip });
    await webYanit(res, r);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) res.status(500).json({ hata: 'Sunucu hatası' });
  }
});

const indexHtml = () => fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8');

// Test linkleri: Open Graph etiketleriyle (WhatsApp önizlemesi)
app.get('/test/:id', async (req, res) => {
  try {
    const koken = `${req.protocol}://${req.get('host')}`;
    res.type('html').setHeader('cache-control', 'no-cache');
    res.send(await ogSayfasi(env, req.params.id, indexHtml(), koken));
  } catch (e) {
    console.error(e);
    res.type('html').send(indexHtml());
  }
});

app.use(express.static(PUBLIC, {
  index: false,
  setHeaders(res, p) {
    // JS/CSS her açılışta sorulur (değişmediyse 304): güncellemeden sonra eski ve yeni modüller karışmasın
    if (/(\.html|\.webmanifest|\.js|\.css)$/.test(p)) res.setHeader('cache-control', 'no-cache');
    else res.setHeader('cache-control', 'public, max-age=3600');
  },
}));

// Tek sayfa uygulama: diğer tüm GET istekleri index.html
app.use((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(404).end();
  res.type('html').setHeader('cache-control', 'no-cache');
  res.send(indexHtml());
});

async function temizlikCalistir() {
  try {
    const r = await gunlukTemizlik(env);
    console.log('Günlük temizlik:', JSON.stringify(r));
  } catch (e) {
    console.error('Temizlik hatası', e);
  }
}

async function basla() {
  await gocUygula();
  await adminHazirla(env);
  if (process.argv.includes('--temizlik')) {
    await temizlikCalistir();
    await pool.end();
    return;
  }
  // Her gün 03:00'te (sunucu saati) temizlik; başlangıçta da bir kez
  cron.schedule('0 3 * * *', temizlikCalistir);
  // Dakikada bir: zamanı gelen zamanlanmış mesajlar
  cron.schedule('* * * * *', () => sikGorev(env).catch((e) => console.error('Sık görev hatası', e?.message)));
  setTimeout(temizlikCalistir, 10_000);
  app.listen(PORT, HOST, () => console.log(`Sunucu hazır: http://${HOST}:${PORT}`));
}

basla().catch((e) => {
  console.error('Başlatılamadı:', e);
  process.exit(1);
});
