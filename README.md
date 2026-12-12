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

- **Geliştirici / yeni oturum:** önce [`devir/README.md`](devir/README.md) (mimari, durum, testler, kurallar).
- **VPS:** [`vps/README.md`](vps/README.md) — PostgreSQL kurulumu, `.env`, `pm2 start`, `ufw allow 4000`.
- **Ücretsiz (Cloudflare):** [`ucretsiz/README.md`](ucretsiz/README.md) — wrangler, D1 migration, secret'lar, Cron Trigger.

## Ayar değişkenleri (iki versiyonda aynı)

`ADMIN_USERNAME`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `GIPHY_API_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY` (vps'te ek olarak `PORT`, `DATABASE_URL`).

- İlk admin hesabı `ADMIN_USERNAME` / `ADMIN_PASSWORD` ile otomatik oluşur.
- Bir anahtar boşsa o özellik sessizce gizlenir (ör. `GIPHY_API_KEY` yoksa GIF butonu görünmez).
- Anahtarlar sadece sunucuda kullanılır, tarayıcıya hiç gitmez.

## Kumru v2 AI

Uygulamanın yapay zeka asistanı. Esprili ve ironik konuşur, uygulamanın özelliklerini bilir, altyapısını (hangi servis/model) asla söylemez. Her Kumru ekranının altında "Kumru beyinsizdir ve hata yapabilir." yazar.

- **Test oluştururken soru önerir** (kişiye özel soru ve şıklar; kullanıcı seçer, düzenler, doğru cevabı kendisi işaretler).
- **Sonuç ekranında puanı yorumlar.** "Dinle" butonu yorumu telefonun kendi sesiyle okur (sunucuya istek atmaz).
- **"Kumru v2 AI'a sor"** ekranında uygulamayla ilgili soruları cevaplar. Cevapların altındaki hoparlör telefonun sesiyle okur. Cevaplarda kalın, liste, tablo, kod düzgün görünür. Ataç/kamera ile fotoğraf gönderilirse fotoğrafa bakıp anlatır.
- **Onay kartlı işler:** tarihli mesaj hazırlama, tema ve yazı boyutu, sayfa açma, sohbeti sessize alma, alarm (tarayıcıda takvim dosyası, Android uygulamasında gerçek alarm), telefon ayar ekranı (sadece Android), seçenekli soru. Kullanıcı onaylamadan hiçbir şey olmaz.
- **Sesli sohbet:** büyük mikrofona basılı tut, konuş, bırak (telsiz gibi). Soru yazıya çevrilir, cevap kısa olur ve sesli okunur. Kumru konuşurken mikrofona basınca susar.
- **Sesli mesajı yazıya çevirir** (NaberApp'te "Yazıya çevir"). Bir mesaj bir kez çevrilir, sohbetteki herkes görür.
- Kullanıcı başına dakikada 10 istek sınırı vardır. Yazıya çevirme önce Groq Whisper'la (`whisper-large-v3-turbo`, Türkçe), hata ya da günlük kota dolarsa Gemini'yle yapılır. Admin İstatistik'te günlük Whisper kullanımı (istek ve saniye) görünür, %80'de uyarı çıkar.

### Plan sınırları (sunucuda kontrol edilir)

| Özellik | Normal | Premium | Kral |
|---|---|---|---|
| Sesli mesaj süresi | 1 dk | 2 dk | 2 dk |
| Yazıya çevir | günde 5 | günde 30 | günde 100 |
| Kumru sesli sohbet | günde 10 soru | günde 50 soru | günde 150 soru |

Daha önce çevrilmiş bir mesajın metnini görmek hak harcamaz. Günler Türkiye saatiyle 00:00'da yenilenir.

## Aşamalar

1. **v1:** Hesaplar (sonradan: yöneticinin gönderdiği tek kullanımlık giriş linki ve arkadaşların kendi hesabını açtığı, yöneticinin kapatabildiği kayıt linki), admin paneli, test oluşturma/çözme, skor tablosu, paylaşma, test kapağı, karanlık/açık tema, Kumru v2 AI.
2. **v2:** NaberApp: arkadaş kodu ile ekleme, birebir sohbet, gruplar (Başkan/Yardımcı/Üye), Genel sohbet, kendine mesaj ve notlar, GIF ve kaydedilen GIF'ler, tepkiler, yanıtlama, düzenleme, herkesten silme, anket, dosya, tek gösterimlik fotoğraf, kaybolan mesajlar, sabitleme, sessize alma, @bahsetme, okundu bilgisi ve son görülme (gizlenebilir), engelleme, şikayet, çevrimdışı mesaj kuyruğu, telefonda mesaj/medya önbelleği.
3. **v2.5 (WhatsApp eksikleri + ses):** sesli mesaj (basılı tut/bırak/sola kaydır iptal, yukarı kaydır tek dinlemelik), yazıya çevirme, uzun basma ve sağ tık menüsü (Yanıtla, tepki, Kopyala, Düzenle, Sil, Şikayet et, Yazıya çevir, Seç), çoklu seçim (toplu kopyala/sil), sohbet sabitleme/arşivleme/sessize alma menüsü, gizli oy ve "sonuçlar oy verince" anketleri, tarihli mesaj (ataç → Tarihli mesaj), WhatsApp biçimleri (*kalın* _italik_ ~çizik~ `kod`), mesaj yazı boyutu ayarı, uzun mesajda "Devamını oku". Sunucuda hazır olanlar (arayüzü sırada): ilet, yıldızlı mesajlar, okuyanlar, @kumru, okunmamışları özetle, durum, profil fotoğrafı, grup davet linki, medya galerisi.
4. **v3:** Çıkartma yapıcı, PWA, Android APK (Capacitor, `android/`), Web Push bildirimleri.
