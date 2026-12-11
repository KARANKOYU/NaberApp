# Beni Ne Kadar Tanıyorsun + NaberApp

Arkadaş grubu için kapalı test, mesajlaşma ve çıkartma uygulaması (en fazla ~30 kullanıcı). Arayüz Türkçe, telefona göre tasarlandı. Yapay zeka asistanı: **Kumru v2 AI**.

## İki versiyon

```
ortak/      İki versiyonun paylaştığı her şey
  public/   Arayüz (HTML/CSS/JS, derleme adımı yok)
  sunucu/   API iş mantığı (Web standardı Request/Response; Node ve Workers'ta aynı kod)
vps/        Node.js + Express + PostgreSQL (Ubuntu 24.04 VPS, port 4000)
ucretsiz/   Cloudflare Pages + Pages Functions + D1 + Cron Trigger (tamamen ücretsiz)
```

İki versiyon aynı arayüzü ve aynı API'yi kullanır. Farklı olan sadece "altyapı" kısmı: veritabanı bağlantısı, şifre hash'leme, zamanlanmış görev ve istatistik. Bu yüzden bir özellik iki versiyonda da birebir aynı davranır.

| | `ucretsiz/` | `vps/` |
|---|---|---|
| Maliyet | 0 TL (kart gerekmez) | VPS ücreti |
| Sunucu | Pages Functions | Express |
| Veritabanı | D1 (SQLite) | PostgreSQL |
| Dosyalar | Ayrı D1 veritabanı (`dosyalar`) | `files` tablosu |
| Zamanlanmış görev | Cron Trigger | node-cron |
| Şifre | PBKDF2 (WebCrypto) | bcrypt |
| Ayarlar | Cloudflare secret | `.env` |
| Sınırlar | Ücretsiz kota (günde 100.000 istek, D1 5M okuma / 100k yazma) | Sunucu gücü kadar |

## Nasıl çalıştırılır?

- **VPS:** [`vps/README.md`](vps/README.md) — PostgreSQL kurulumu, `.env`, `pm2 start`, `ufw allow 4000`.
- **Ücretsiz (Cloudflare):** [`ucretsiz/README.md`](ucretsiz/README.md) — wrangler, D1 migration, secret'lar, Cron Trigger.

## Ayar değişkenleri (iki versiyonda aynı)

`ADMIN_USERNAME`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `GIPHY_API_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`, `ELEVENLABS_API_KEY` (vps'te ek olarak `PORT`, `DATABASE_URL`).

- İlk admin hesabı `ADMIN_USERNAME` / `ADMIN_PASSWORD` ile otomatik oluşur.
- Bir anahtar boşsa o özellik sessizce gizlenir (ör. `ELEVENLABS_API_KEY` yoksa "Dinle" butonu görünmez).
- Anahtarlar sadece sunucuda kullanılır, tarayıcıya hiç gitmez.

## Kumru v2 AI

Uygulamanın yapay zeka asistanı. Esprili ve ironik konuşur, uygulamanın özelliklerini bilir, altyapısını (hangi servis/model) asla söylemez. Her Kumru ekranının altında "Kumru beyinsizdir ve hata yapabilir." yazar.

- **Test oluştururken soru önerir** (kişiye özel soru ve şıklar; kullanıcı seçer, düzenler, doğru cevabı kendisi işaretler).
- **Sonuç ekranında puanı yorumlar.** "Dinle" butonu yorumu sesli okur (sadece basınca istek atar).
- **"Kumru v2 AI'a sor"** ekranında uygulamayla ilgili soruları cevaplar.
- Kullanıcı başına dakikada 10 istek sınırı vardır.

## Aşamalar

1. **v1:** Hesaplar, admin paneli, test oluşturma/çözme, skor tablosu, paylaşma, test kapağı, karanlık/açık tema, Kumru v2 AI.
2. **v2:** NaberApp: arkadaş kodu ile ekleme, birebir sohbet, gruplar (Başkan/Yardımcı/Üye), Genel sohbet, kendine mesaj ve notlar, GIF ve kaydedilen GIF'ler, tepkiler, yanıtlama, düzenleme, herkesten silme, anket, dosya, tek gösterimlik fotoğraf, kaybolan mesajlar, sabitleme, sessize alma, @bahsetme, okundu bilgisi ve son görülme (gizlenebilir), engelleme, şikayet, çevrimdışı mesaj kuyruğu, telefonda mesaj/medya önbelleği.
3. **v3:** Çıkartma yapıcı, PWA, Android APK (Capacitor, `android/`), Web Push bildirimleri.
