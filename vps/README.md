# VPS versiyonu (Node.js + Express + PostgreSQL)

Ubuntu 24.04 üzerinde, **4000** portunda (`0.0.0.0`) çalışır. Arayüz ve iş mantığı `../ortak/` klasöründen gelir; bu klasörde sadece Express sarmalayıcısı, PostgreSQL bağlantısı ve migration dosyaları var.

## Gerekenler
- Node.js LTS (20 veya üstü), PostgreSQL, git (sunucuda zaten kurulu)
- `pm2` (yoksa: `sudo npm install -g pm2`)

## 1) PostgreSQL veritabanı ve kullanıcısı

```bash
sudo -u postgres psql
```
```sql
CREATE USER tanima WITH PASSWORD 'GUCLU_BIR_SIFRE';
CREATE DATABASE tanima OWNER tanima;
\q
```

## 2) Kodu indir ve bağımlılıkları kur

```bash
git clone https://github.com/KARANKOYU/NaberApp.git
cd NaberApp/vps
npm install
```

> Önemli: `vps/` klasörü `../ortak/` klasörünü kullanır. Depoyu bütün olarak klonla, `vps/` klasörünü tek başına kopyalama.

## 3) `.env` dosyasını doldur

```bash
cp .env.example .env
nano .env
```

| Değişken | Açıklama |
|---|---|
| `PORT` | `4000` (3000 başka projeye ait) |
| `DATABASE_URL` | `postgres://tanima:GUCLU_BIR_SIFRE@127.0.0.1:5432/tanima` |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | İlk admin hesabı otomatik oluşur. Admin şifresi her zaman buradan kontrol edilir. |
| `SESSION_SECRET` | Uzun rastgele metin: `openssl rand -hex 32` |
| `GROQ_API_KEY` | Kumru v2 AI (birincil) ve sesli mesajı yazıya çevirme (Whisper). Boşsa Kumru gizlenir. |
| `GEMINI_API_KEY` | Kumru v2 AI ve yazıya çevirme yedeği (birincil hata verirse ya da Whisper günlük kotası dolarsa). |
| `GIPHY_API_KEY` | NaberApp GIF arama ve kaydetme. Boşsa GIF butonu gizlenir. |
| `TRUST_PROXY` | Caddy/nginx arkasındaysan `1`. |

Hiçbir anahtar koda yazılmaz; `.env` dosyası `.gitignore`'da.

## 4) Başlat (pm2)

```bash
pm2 start server.js --name tanima-testi
pm2 save
pm2 startup   # sunucu yeniden başlayınca otomatik açılsın (çıkan komutu çalıştır)
```

Migration'lar (`migrations/*.sql`) uygulama başlarken otomatik uygulanır. Elle çalıştırmak için: `npm run migrate`.

## 5) Güvenlik duvarı

```bash
sudo ufw allow 4000
```

Uygulama: `http://SUNUCU_IP:4000`

## Güncelleme

```bash
cd NaberApp && git pull
cd vps && npm install
pm2 restart tanima-testi
```

## Zamanlanmış görevler

`node-cron` ile uygulamanın içinde her gün 03:00'te (sunucu saati) çalışır:
- Süresi dolan testleri ve cevaplarını siler.
- 30 günü dolan mesaj dosyalarını, yetim yüklemeleri siler.
- Süresi dolan kaybolan mesajları ve anketleri (30 gün) siler.
- Herkesten silinen mesajların içeriğini 1 gün sonra kalıcı siler (şikayet edildiyse 30 gün).
- Üyesi kalmayan sohbetleri, 30 günden eski arkadaşlık isteklerini ve grup davetlerini siler.
- Eski oturumları ve sayaçları temizler.

Elle çalıştırmak için: `npm run temizlik`.

## NaberApp (v2) notları

- Mesajlar anlık soket yerine kısa aralıklı sorgulama ile gelir: açık sohbet 4 sn, sohbet listesi 15 sn, diğer sayfalar 60 sn; sekme arka plandayken durur. Tek uç nokta: `/api/guncellemeler`.
- Mesajlar ve medya telefonda IndexedDB + Cache API'de tutulur; çevrimdışı yazılan mesajlar bağlantı gelince gönderilir. Medya sınırı Ayarlar → Depolama'dan seçilir.
- **Tek gösterimlik fotoğraf** web'de gönderilebilir ama sadece Android uygulamasında açılır (sunucu `x-naber-uygulama: android` başlığını ister, uygulama ekran görüntüsünü engeller). Bu başlık bir güvenlik garantisi değil, kolaylık sınırıdır: kararlı biri tarayıcıdan da taklit edebilir. Fotoğraf herkes açınca sunucudan silinir.
- Uygulamanın yöneticisi tüm sohbetleri, silinen mesajları (1 gün, şikayetliyse 30 gün) ve notları görebilir; kullanıcılara bu Ayarlar → Gizlilik'te açıkça yazılır.

## HTTPS (önerilir)

Oturum çerezi HTTPS'te `Secure` olarak gönderilir. Düz `http://IP:4000` ile de çalışır ama PWA, bildirimler, paylaşım ve kopyalama gibi tarayıcı özellikleri HTTPS ister. Bir alan adın varsa en kolayı Caddy:

```
# /etc/caddy/Caddyfile
ornek.com {
    reverse_proxy 127.0.0.1:4000
}
```

Caddy kullanıyorsan `.env` içinde `TRUST_PROXY=1` yap.

## Ücretsiz versiyondan farkları

| | ucretsiz (Cloudflare) | vps |
|---|---|---|
| Sunucu | Pages Functions | Express |
| Veritabanı | D1 (SQLite) | PostgreSQL |
| Dosyalar | Ayrı `dosyalar` D1 veritabanı (BLOB) | Aynı veritabanında `files` tablosu (BYTEA) |
| Zamanlanmış görev | Cron Trigger (ayrı küçük Worker) | `node-cron` |
| Şifre hash | PBKDF2 (WebCrypto) | bcrypt |
| Ayarlar | Cloudflare secret / `.dev.vars` | `.env` |
| Admin İstatistik | Cloudflare kota kullanımı | Disk ve veritabanı boyutu |

Kullanıcıya görünen bütün kurallar (dosya başına 2 MB, 30 günlük silmeler, plan sınırları, süreli mesajlar…) iki versiyonda aynıdır.
