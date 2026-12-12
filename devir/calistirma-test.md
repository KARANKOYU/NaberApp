# Yerelde çalıştırma ve test

Canlıya kurulum adımları [`../vps/README.md`](../vps/README.md) ve [`../ucretsiz/README.md`](../ucretsiz/README.md) içinde. Burada geliştirme ve test için gerekenler var.

## Gerekenler

- Node 20+.
- PostgreSQL 16 (vps için).
- Playwright ve Chromium (arayüz testleri için). Claude Code bulut ortamında hazır kurulu; `require('playwright')` her klasörden çalışır. Tekrar kurma.
- Bağımlılıklar:
  ```
  cd vps && npm install
  cd ../ucretsiz && npm install
  ```

## vps'i yerelde aç

1. **Veritabanı.** Yerelde kullanıcı, şifre ve veritabanı adı `tanima`:
   ```bash
   service postgresql start
   sudo -u postgres psql -c "CREATE USER tanima WITH PASSWORD 'tanima';" -c "CREATE DATABASE tanima OWNER tanima;"
   ```
2. **`vps/.env`:**
   ```bash
   cp vps/.env.example vps/.env
   ```
   Doldur:
   - `DATABASE_URL=postgres://tanima:tanima@127.0.0.1:5432/tanima`
   - `ADMIN_PASSWORD=...` (yerelde ne istersen; testlere argüman olarak verilir)
   - `SESSION_SECRET=` uzun rastgele metin

   `.env` gitignore'da; asla commit etme.
3. **Sahte servisler.** Gerçek anahtar yokken AI ve GIF'i denemek için:
   ```bash
   cd devir/testler
   node mockllm.cjs &     # 4999: Groq sohbet, Whisper, Gemini generateContent taklidi
   node mockgiphy.cjs &   # 4998: GIPHY taklidi
   ```
4. **Sunucu.** Sahte servislere bağlanacak şekilde başlat:
   ```bash
   cd vps
   GROQ_API_KEY=test GROQ_API_URL=http://127.0.0.1:4999/v1/chat/completions \
   GROQ_WHISPER_URL=http://127.0.0.1:4999/v1/audio/transcriptions \
   GEMINI_API_KEY=testg GEMINI_API_BASE=http://127.0.0.1:4999 \
   GIPHY_API_KEY=test GIPHY_API_URL=http://127.0.0.1:4998/ \
   node server.js
   ```
   - Adres: http://127.0.0.1:4000
   - Migration'lar başlangıçta kendiliğinden uygulanır.
   - `*_URL` / `*_BASE` değişkenleri sadece test içindir. Canlıda boş kalır, gerçek adresler kullanılır.

## ucretsiz'i yerelde aç

1. **`ucretsiz/.dev.vars`:**
   ```bash
   cp ucretsiz/.dev.vars.example ucretsiz/.dev.vars
   ```
   - `ADMIN_PASSWORD` ve `SESSION_SECRET`'ı doldur.
   - Test için yukarıdaki sahte servis değişkenlerini de ekle: `GROQ_API_KEY`, `GROQ_API_URL`, `GROQ_WHISPER_URL`, `GEMINI_API_KEY`, `GEMINI_API_BASE`, `GIPHY_API_KEY`, `GIPHY_API_URL`.
2. **Başlat:**
   ```bash
   cd ucretsiz
   npm run db:yerel     # yerel D1'e migration'lar (yeni migration eklenince tekrar)
   npm run dev          # build + wrangler pages dev → http://127.0.0.1:8788
   ```
   - `ortak/` değişince wrangler'ı yeniden başlat; `build.js` dosyaları `dist/`'e kopyalar.
   - Logdaki "Request was cancelled" hataları wrangler'ın engellenen `Request.cf` isteği. Zararsız.
3. **Cron Worker'ı dene** (zamanlanmış mesajlar ve temizlik):
   ```bash
   npx wrangler dev -c cron/wrangler.toml --test-scheduled --port 8799 --persist-to .wrangler/state
   curl "http://127.0.0.1:8799/__scheduled?cron=*/5+*+*+*+*"   # zamanlanmış mesajlar
   curl "http://127.0.0.1:8799/__scheduled?cron=0+3+*+*+*"     # günlük temizlik
   ```
   `testler/cronhazir.mjs` 2 dk sonrasına zamanlanmış bir mesaj hazırlar.

## Testler (`devir/testler/`)

- **Argümanlar:** `<adres> <admin-şifresi>`. Adres vps için `http://127.0.0.1:4000`, ucretsiz için `http://127.0.0.1:8788`. Admin şifresi `.env` ya da `.dev.vars` içindeki `ADMIN_PASSWORD`.
- **Veri:** her test kendi rastgele son ekli kullanıcılarını oluşturur, tekrar tekrar koşulabilir.
- **Başarı:** sonunda `HEPSİ GEÇTİ` yazar.

| Dosya | Ne test eder |
|---|---|
| `v2api.mjs` | v2 NaberApp API'si uçtan uca: arkadaşlık, sohbet, grup, anket, tepki, silme, yoklama, gizlilik... (~105 kontrol) |
| `v2ek.mjs` | Gruba kodla ekleme, gruptan arkadaşlık isteği, kod yenileme, anket bitişi |
| `v25.mjs`, `v25b.mjs` | v2.5 sunucu tarafı: ilet, yıldız, okuyanlar, zamanlanmış mesaj, yazıyor, @kumru, özet, konum, durum, profil, davet linki, medya, gizli oy... |
| `v001.mjs` | 001 ses özellikleri: sesli mesaj süre sınırları, yazıya çevirme, Whisper→Gemini yedeği (429 bayrağıyla), günlük haklar, Kumru sesli, admin istatistik |
| `ui001hazir.mjs` + `ui001.cjs` | 001 arayüzü (Playwright, sahte mikrofon): kayıt, kaydır-iptal, tek dinlemelik, oynatıcı, çevir, uzun basma/sağ tık menüsü, Seç, liste menüsü, Kumru sesli sohbet, hak kartı, admin |
| `ui2.cjs` | v2 arayüzü, iki kullanıcıyla. Ekran görüntüleri `cikti/ui2/` |
| `masaustu.cjs` | Bilgisayar düzeni (1366×768): solda liste + sağda sohbet, liste yeniden çizilmiyor, açık sohbet vurgulu, yeni sohbet ekranı solda açılıyor, Kumru sağda, testler ortada; ataç menüsü düğmenin üstünde (bilgisayar ve telefon). Ekran görüntüleri `cikti/masaustu/` |
| `kayitlinki.cjs` | Kayıt linki: açma/kapatma yetkisi, form doğrulaması, kişi sınırı, son yere aynı anda iki kişi, yeni link eskisini kapatır, "linkle katıldı"; arayüzde admin kartı, kayıt formu, kapalı link. Her çalıştırma 4 hesap açar; aynı IP'den saatte 20 yeni hesap sınırı var. Ekran görüntüleri `cikti/kayitlinki/` |
| `girislinki.cjs` | Tek kullanımlık giriş linki: oluşturma yetkisi, bakmak harcamıyor, bir kez çalışma, aynı anda iki kullanım, yeni link eskisini siler, askıdaki hesap; onay ekranı, Vazgeç, başka hesaptan geçiş, admin penceresi. Ekran görüntüleri `cikti/girislinki/` |
| `kumru2.cjs` | Kumru araçları ve kartları (tarihli mesaj, tema/yazı boyutu, sayfa, sessize alma, alarm `.ics`, telefon ayarı, seçenekli soru), fotoğraf, markdown, sahte Android köprüsü, kılavuz bölüm seçimi, yedek modelde araç yok; sohbette tarihli mesaj, WhatsApp biçimleri, uzun mesaj, karakter sayacı. Kumru'nun dakika sınırı yüzünden 1 dk bekler (~3 dk sürer). Ekran görüntüleri `cikti/kumru2/` |
| `dokun.cjs` | Hata ayıklama: dokunmatik uzun basmada olay sırasını yazar. Geçti/kaldı vermez. |
| `cronhazir.mjs` | Cron denemesi için zamanlanmış mesaj hazırlar |
| `mockllm.cjs`, `mockgiphy.cjs` | Sahte servisler (yukarıda) |

Hepsini koşmak için:

```bash
cd devir/testler
export AS='<admin-şifresi>'; B=http://127.0.0.1:4000
for t in v2api v2ek v25 v25b v001; do node $t.mjs $B "$AS" | tail -n 1; done
node ui001hazir.mjs $B "$AS" > ui001.json && node ui001.cjs $B    # ui001 şifreyi AS'den okur
node ui2.cjs $B "$AS"
node kumru2.cjs $B "$AS"
node girislinki.cjs $B "$AS"
node kayitlinki.cjs $B "$AS"
node masaustu.cjs $B "$AS"
```

### Notlar

- `v001.mjs` Whisper 429'u denemek için bu klasöre geçici bir `whisper429` dosyası yazar. `mockllm.cjs` bu dosya varken 429 döner. Mock bu klasörden çalışmalı.
- `v2api.mjs` içindeki "boş yoklama kısa döner" kontrolü zamanlamaya duyarlı. Nadiren kalırsa tekrar koş.
- Çıktılar (`ui001.json`, `cikti/`, `whisper429`) `.gitignore`'da.
- **Son durum (531ca3f üstüne):** vps'te ve ucretsiz'de tüm testler geçti. Devir sırasında vps'te yeniden koşuldu; hepsi yine geçti.
- **Hiç denenmedi:**
  - Gerçek cihazlar: Android Chrome, iPhone Safari, Firefox, APK WebView.
  - Gerçek Groq ve Gemini anahtarları.
