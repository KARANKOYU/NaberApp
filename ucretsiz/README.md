# Ücretsiz versiyon (Cloudflare Pages + Pages Functions + D1 + Cron Trigger)

Tamamen ücretsiz, kart gerektirmez. Arayüz ve iş mantığı `../ortak/` klasöründen gelir. Bu klasörde Cloudflare'e özel parçalar var:

```
wrangler.toml            Pages projesi + iki D1 veritabanı bağlantısı
functions/api/[[yol]].js /api/* → ortak çekirdek
functions/test/[id].js   /test/<id> → Open Graph etiketli sayfa
lib/ortam.js             D1 adaptörü, PBKDF2 şifre, kota sayacı
migrations/              Ana D1 veritabanı (kullanıcılar, testler, mesajlar…)
migrations-dosyalar/     Dosyalar D1 veritabanı (BLOB)
cron/                    Günlük temizlik Worker'ı (Cron Trigger)
build.js                 ../ortak/public → dist kopyalar
```

## Gerekenler
- Node.js 20+
- Ücretsiz bir Cloudflare hesabı

```bash
git clone https://github.com/KARANKOYU/NaberApp.git
cd NaberApp/ucretsiz
npm install
npx wrangler login
```

> Depoyu bütün olarak klonla: `ucretsiz/`, `../ortak/` klasörünü kullanır.

## Yerelde çalıştırma (`wrangler pages dev`)

```bash
cp .dev.vars.example .dev.vars    # ADMIN_USERNAME, ADMIN_PASSWORD, SESSION_SECRET... doldur
npm run db:yerel                   # D1 migration'ları yerel veritabanına uygula
npm run dev                        # http://127.0.0.1:8788
```

Yerelde `wrangler.toml` içindeki örnek `database_id` değerleriyle de çalışır.

Cron'u yerelde denemek için:
```bash
npx wrangler dev -c cron/wrangler.toml --test-scheduled --port 8799 --persist-to .wrangler/state
curl "http://127.0.0.1:8799/__scheduled?cron=0+3+*+*+*"
```

## Cloudflare'e yayınlama

### 1) D1 veritabanlarını oluştur
```bash
npx wrangler d1 create tanima-ana
npx wrangler d1 create tanima-dosyalar
```
Çıktıdaki `database_id` değerlerini **hem** `wrangler.toml` **hem** `cron/wrangler.toml` içine yaz.

### 2) Migration'ları uygula
```bash
npm run db:uzak
```

### 3) Pages projesini oluştur ve yayınla
```bash
npx wrangler pages project create tanima-testi --production-branch main
npm run deploy
```
`npm run deploy` önce `build.js` ile `../ortak/public` klasörünü `dist/` içine kopyalar, sonra `wrangler pages deploy` çalıştırır. Functions (`functions/`) ve D1 bağlantıları `wrangler.toml`'dan otomatik alınır.

### 4) Secret'ları gir
Her biri için komut değeri sorar:
```bash
npx wrangler pages secret put ADMIN_USERNAME
npx wrangler pages secret put ADMIN_PASSWORD
npx wrangler pages secret put SESSION_SECRET      # openssl rand -hex 32
npx wrangler pages secret put GROQ_API_KEY        # Kumru v2 AI + sesli mesajı yazıya çevirme (isteğe bağlı)
npx wrangler pages secret put GEMINI_API_KEY      # Kumru ve yazıya çevirme yedeği (isteğe bağlı)
npx wrangler pages secret put GIPHY_API_KEY       # GIF (v2, isteğe bağlı)
```
Secret ekledikten sonra yeniden yayınla: `npm run deploy`. İlk admin hesabı ilk istekte otomatik oluşur. Admin şifresi her zaman `ADMIN_PASSWORD` secret'ından kontrol edilir.

Boş bırakılan anahtarın özelliği sessizce gizlenir.

### 5) Cron Trigger (günlük temizlik + zamanlanmış mesajlar)
Pages Functions zamanlanmış görev çalıştıramadığı için temizlik, aynı D1 veritabanlarına bağlı küçük bir Worker'dır:
```bash
npm run cron:deploy
```
`cron/wrangler.toml` içinde `crons = ["0 3 * * *", "*/5 * * * *"]`. Cloudflare panelinde Workers & Pages → `tanima-testi-cron` → Settings → Triggers altında görünür.

**5 dakikada bir:** vakti gelen zamanlanmış mesajları gönderir. Biri uygulamayı açıksa mesaj zaten ilk yoklamada (en geç ~15 sn) gider; cron, kimse bakmıyorken de gitmesi içindir (vps'te bu iş dakikada bir çalışır). Ücretsiz planda günde 288 çalışma, boşsa 1 satır okur.

**Her gün 03:00 UTC (Türkiye 06:00):**
- Süresi dolan testleri ve cevaplarını siler.
- 30 günü dolan mesaj dosyalarını ve yetim yüklemeleri dosya veritabanından siler.
- Süresi dolan kaybolan mesajları ve anketleri (30 gün) siler.
- Herkesten silinen mesajların içeriğini 1 gün sonra kalıcı siler (şikayet edildiyse 30 gün).
- Üyesi kalmayan sohbetleri, 30 günden eski arkadaşlık isteklerini ve grup davetlerini siler.
- Eski oturumları ve sayaçları temizler.

### Git ile otomatik yayın (isteğe bağlı)
Cloudflare panelinde Pages projesini GitHub'a bağlayabilirsin: Root directory `ucretsiz`, Build command `npm run build`, Output `dist`. D1 bağlantılarını ve secret'ları panelden de eklemen gerekir (Settings → Bindings / Variables and Secrets).

## Ücretsiz kota ve alınan kararlar

| Sınır (ücretsiz) | Karar |
|---|---|
| Functions: günde 100.000 istek | Statik dosyalar (HTML/CSS/JS/görseller) Functions'a gitmez, ücretsizdir. Sadece `/api/*` ve `/test/*` sayılır. NaberApp tek bir `/api/guncellemeler` uç noktasıyla sorgular: açık sohbet 4 sn, sohbet listesi 15 sn, diğer sayfalar 60 sn; sekme arka plandayken hiç istek atmaz. 30 kişi günde ortalama 1 saat sohbet ekranında kalsa ≈ 27.000 istek eder. |
| İstek başına 10 ms CPU | Şifreler PBKDF2-SHA256 **25.000 tur** ile hash'lenir (Node'da ölçüm: 20k tur ≈ 2,8 ms, 50k ≈ 6,9 ms; yani ≈ 3,5 ms). Hash formatı tur sayısını içerir (`pbkdf2$25000$...`); ileride artırılabilir. Görsel sıkıştırma tarayıcıda yapılır. |
| D1: günde 5M satır okuma / 100k yazma | Sorgular indeksli; sayaçlar 30 sn'de bir toplu yazılır. Mesajlaşmada tek satırlık genel bir değişim sayacı (`sayac`) var: hiçbir şey değişmemişse bir sorgulama ≈ 3 satır okur. Sohbet başına `guncelleme` zamanı sadece değişen sohbetlerin okunmasını sağlar. Okundu bilgisi sadece birebir sohbetlerde yayılır, "son görülme" en fazla dakikada bir yazılır. Mesajlar ve medya telefonda saklanır; aynı mesaj ikinci kez indirilmez. |
| D1: veritabanı başına 500 MB, satır başına 2 MB | Dosyalar ayrı `tanima-dosyalar` veritabanında; dosya başına en fazla ~2 MB (1.990.000 bayt). Görseller yüklenmeden önce tarayıcıda WebP'ye sıkıştırılır. |
| Workers KV: günde 1.000 yazma | KV hiç kullanılmıyor. |
| D1: sorgu başına 100 parametre | Uzun `IN (...)` listeleri parçalara bölünür. |
| Sesli mesaj | Ses tarayıcıda Opus 32 kbps kaydedilir (2 dakika ≈ 480 KB), diğer dosyalar gibi `tanima-dosyalar`'a gider ve 30 gün sonra silinir. |
| Groq Whisper (yazıya çevirme): günde 2.000 istek / 28.800 ses saniyesi | Her mesaj bir kez çevrilir ve metin veritabanında saklanır. Plan başına günlük hak (Normal 5, Premium 30, Kral 100; Kumru sesli sohbet 10/50/150). Kota dolunca Gemini yedeği kullanılır; o da yoksa kullanıcı "Şu an yoğunluk var" görür. Admin İstatistik'te "Yapay zeka (bugün)" bölümü %80'de uyarır. |
| Sesli okuma | ElevenLabs kullanılmıyor. "Dinle" ve Kumru'nun hoparlörü telefonun kendi sesini (`speechSynthesis`) kullanır; sunucuya istek gitmez. |

Admin → İstatistik bölümü bugünkü istek / okuma / yazma sayılarını ve iki veritabanının boyutunu gösterir; %80'i geçen sınır kırmızı uyarı verir. Bu sayılar yaklaşıktır (her sunucu örneği kendi sayacını 30 saniyede bir yazar); kesin rakam Cloudflare panelindedir.

### Dosyalar veritabanı dolarsa
500 MB'a yaklaşınca ikinci bir veritabanı (`npx wrangler d1 create tanima-dosyalar2`) oluşturulup `wrangler.toml`'a eklenebilir. Mesaj dosyaları 30 günde silindiği için normal kullanımda bu sınıra ulaşılması beklenmez.

## Dosya sunumu
Dosyalar `/api/dosya/<id>` ile `Cache-Control: public, max-age=31536000, immutable` başlığıyla sunulur; tarayıcı aynı dosyayı tekrar indirmez. Test kapakları, soru görselleri ve çıkartmalar ayrıca Cloudflare önbelleğine (Cache API) alınır, aynı dosya D1'den tekrar tekrar okunmaz.
