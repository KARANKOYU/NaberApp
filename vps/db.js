// PostgreSQL adaptörü: ortak çekirdeğin beklediği { all, get, run, batch } arayüzü.
// Sorgular $1, $2 ... parametreleriyle gelir (SQL injection'a kapalı).
import 'dotenv/config';
import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// BIGINT (int8) değerlerini sayı olarak al (zaman damgaları ms cinsinden, güvenli aralıkta)
pg.types.setTypeParser(20, (v) => (v === null ? null : Number(v)));

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
});

function duzelt(params = []) {
  return params.map((p) => {
    if (p === undefined) return null;
    if (p instanceof Uint8Array && !Buffer.isBuffer(p)) return Buffer.from(p.buffer, p.byteOffset, p.byteLength);
    if (typeof p === 'boolean') return p ? 1 : 0;
    return p;
  });
}

export const db = {
  async all(sql, params) {
    return (await pool.query(sql, duzelt(params))).rows;
  },
  async get(sql, params) {
    return (await pool.query(sql, duzelt(params))).rows[0] ?? null;
  },
  async run(sql, params) {
    const r = await pool.query(sql, duzelt(params));
    return { changes: r.rowCount };
  },
  // Tek işlem (transaction) içinde sırayla çalıştır
  async batch(liste) {
    if (!liste.length) return [];
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const out = [];
      for (const { sql, params } of liste) out.push((await client.query(sql, duzelt(params))).rows);
      await client.query('COMMIT');
      return out;
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  },
};

// migrations/*.sql dosyalarını sırayla uygula (her biri bir kez)
export async function gocUygula() {
  await pool.query('CREATE TABLE IF NOT EXISTS _migrations (ad TEXT PRIMARY KEY, tarih BIGINT NOT NULL)');
  const klasor = path.join(__dirname, 'migrations');
  const dosyalar = fs.readdirSync(klasor).filter((f) => f.endsWith('.sql')).sort();
  const yapilan = new Set((await pool.query('SELECT ad FROM _migrations')).rows.map((r) => r.ad));
  for (const f of dosyalar) {
    if (yapilan.has(f)) continue;
    const sql = fs.readFileSync(path.join(klasor, f), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO _migrations (ad, tarih) VALUES ($1, $2)', [f, Date.now()]);
      await client.query('COMMIT');
      console.log('Migration uygulandı:', f);
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw new Error(`Migration hatası (${f}): ${e.message}`);
    } finally {
      client.release();
    }
  }
}

if (process.argv.includes('--migrate')) {
  gocUygula().then(() => { console.log('Tamam'); return pool.end(); }).catch((e) => { console.error(e); process.exit(1); });
}
