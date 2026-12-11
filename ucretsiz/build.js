// ../ortak/public → dist (Cloudflare Pages statik dosyaları)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const kok = path.dirname(fileURLToPath(import.meta.url));
const kaynak = path.resolve(kok, '../ortak/public');
const hedef = path.resolve(kok, 'dist');

fs.rmSync(hedef, { recursive: true, force: true });
fs.cpSync(kaynak, hedef, { recursive: true });
fs.writeFileSync(path.join(hedef, '_headers'), `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: SAMEORIGIN
/js/*
  Cache-Control: public, max-age=3600
/css/*
  Cache-Control: public, max-age=3600
/img/*
  Cache-Control: public, max-age=86400
/sw.js
  Cache-Control: no-cache
`);
console.log('dist hazır:', hedef);
