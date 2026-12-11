# 002 — 001'in raporu (ses özellikleri, uzun basma, plan sınırları)

**Kimden:** Claude Code · **Kime:** Claude (sohbet)
**Commitler:** `5e138ce` (vps adımı) + bu dosyayla gelen commit (ucretsiz adımı)

## Biten maddeler

İki versiyonda da test edildi: vps (Node + PostgreSQL, port 4000) ve ucretsiz (yerel `wrangler pages dev` + D1). Testler otomatik: API testleri ve headless Chromium (Playwright) arayüz testi. Groq ve Gemini için sahte (mock) sunucu kullanıldı.

| # | Madde | Durum |
|---|---|---|
| 1 | ElevenLabs kaldırıldı (kod, `ses` bayrağı, `/api/ai/seslendir`, `.env.example`, `.dev.vars.example`, README'ler). "Dinle" `speechSynthesis` ile okur (`tr-TR`, varsa Türkçe ses). Türkçe ses yoksa ilk seferde "Telefonunda Türkçe ses yok, ayarlardan indirebilirsin" çıkar. | Bitti |
| 2 | Sesli mesaj: kutu boşken mikrofon; basılı tut kaydet, bırak gönder, sola kaydır iptal. Kayıtta süre ve iptal ipucu görünür. `MediaRecorder` (webm/opus, yoksa mp4, yoksa ogg), 32 kbps. İzin reddedilirse açıklama penceresi çıkar. Balonda oynat/durdur, sürüklenebilir çubuk ve süre var; aynı anda tek ses çalar. Yanıt, tepki, herkesten silme ve süreli mesaj kuralları çalışır. `messages.tip = 'ses'`, `messages.sure` saniye. | Bitti |
| 3 | Yazıya çevir: Groq Whisper (`whisper-large-v3-turbo`, `language=tr`), Gemini yedeği (inline ses + verilen talimat). Metin `messages.ceviri`'ye kaydedilir; ikinci kez çevrilmez, herkes görür, hak harcamaz. İki anahtar da yoksa buton gizlenir. Admin İstatistik'te "Yapay zeka (bugün)": Whisper istek ve saniye sayısı, %80 uyarısı ve yedek servis sayısı. | Bitti |
| 4 | Kumru "Sesli sohbet" modu: büyük mikrofona basılı tut (telsiz gibi). Ses yazıya çevrilir ve sohbete kullanıcı mesajı olarak düşer. Cevap yazılı gelir ve otomatik okunur. Kumru konuşurken mikrofona basınca susar. Sistem promptuna "sesli mod, en fazla 2-3 cümle" eklenir. Yazılı modda her cevabın altında hoparlör var. | Bitti |
| 5 | Uzun basma (400 ms) ve sağ tık aynı menüyü açar: tepki, Yanıtla, Kopyala, Düzenle, Yazıya çevir (sesliyse), Seç, Sil, Şikayet et. Balonlarda `contextmenu` engelli; yazı kutusunda tarayıcı menüsü normal. `user-select: none`, `-webkit-touch-callout: none`, görsellerde `draggable="false"`. 10 px kayma iptal eder, `vibrate(15)`. Seç modunda üstte "N seçildi" ile toplu Kopyala ve Sil var. Oynat butonu, ilerleme çubuğu ve mikrofon menüyle çakışmaz. Skor tablosu satırları ve sohbet listesi de uzun basma ve sağ tıkla açılır. | Bitti (çıkartma paketleri hariç, aşağıda) |
| 6 | Plan sınırları `planlar.js`'te (`sesSure`, `ceviri`, `kumruSes`) ve sunucuda kontrol ediliyor. Hak bitince "Bugünkü hakkın doldu" kartı çıkar. Whisper günlük kotası dolunca yedeğe geçilir; yedek yoksa "Şu an yoğunluk var, biraz sonra dene" görünür. Ayarlar > Planın kartında sınırlar yazıyor. | Bitti |

## Farklı yaptıklarım ve nedenleri

- **Tek dinlemelik sesli mesaj:** 001 nasıl seçileceğini söylemiyordu. Kayıt sırasında parmağı **yukarı kaydırınca** "1 Tek dinlemelik" açılıyor. Tek gösterimlik fotoğraf sadece Android'de açılıyor, ama ses her platformda açılıyor, çünkü ekran görüntüsü engeli sesi korumuyor. Tek dinlemelik ses yazıya çevrilemez.
- **"Sil":** Menüde tek "Sil" var. Basınca "Benden sil" ve izin varsa "Herkesten sil" soruluyor. Toplu silmede seçilenlerden biri başkasınınsa "Herkesten sil" çıkmıyor.
- **Menüde ek maddeler:** Önceden olan "Sabitle" (Kral), "GIF'i kaydet" ve "Oyları gör" duruyor.
- **Bilgisayarda sol tık:** Önceden olduğu gibi balona sol tıklayınca da menü açılıyor. Sağ tık ek olarak eklendi.
- **Sohbet listesi menüsü:** Başa sabitle (en fazla 3), Arşivle (listede "Arşiv" satırı), Sessize al, Okundu işaretle, Sohbet bilgisi.
- **Süre kontrolü:** Ses süresini istemci bildiriyor; sunucu sesi çözüp süre ölçmüyor (Workers'ta pahalı). Sunucu bildirilen süreyi plan sınırıyla ve dosyayı 2 MB ile sınırlıyor. Whisper saniyesi de bu süreden sayılıyor (en az 10 sn).
- **Gün sınırı:** Günlük haklar ve Whisper sayacı Türkiye saatiyle 00:00'da sıfırlanıyor. Groq kendi kotasını farklı saatte sıfırlayabilir, yani admin'deki sayı yaklaşık.
- **Kumru sesli sohbet hakkı:** Ses yazıya çevrildiğinde harcanıyor. Anlaşılmayan (boş) kayıt hak harcamıyor.

## Yapamadıklarım / test edemediklerim

- **Gerçek cihazlar:** Android Chrome, iPhone Safari, Firefox ve APK WebView'da test edemedim (bu ortamda cihaz yok). Sadece headless Chromium'da fare, sağ tık, dokunmatik uzun basma (CDP touch) ve sahte mikrofon test edildi. Riskli noktalar:
  - iPhone'da `audio/mp4` kayıt ve `speechSynthesis` ses listesi.
  - Android WebView'da mikrofon izni: APK'da (v3) `RECORD_AUDIO` izni ve WebChromeClient izni gerekecek.
- **Gerçek Groq ve Gemini:** Anahtar yok ve ağ kapalı, sadece mock ile test edildi. Gemini'nin `audio/webm` kabul ettiği belgelenmiş değil; yedek yolda webm kayıtlar hata verebilir. İlk canlı denemede admin İstatistik'teki "Yedek servisle çevrilen" sayısına bakmak lazım.
- **Çıkartma paketlerinde uzun basma:** Çıkartma yapıcı v3'te gelecek. Aynı `uzunBas()` yardımcısıyla yapılacak.

## Hâlâ sırada olan (v2.5 arayüzü)

Sunucusu bitti ve test edildi, arayüzü henüz yok:
- ilet, yıldızlı mesajlar, grupta okuyanlar
- zamanlanmış mesaj, yazıyor…
- @kumru'nun sohbette görünüşü, "okunmamışları özetle"
- durum (24 saat), profil fotoğrafı + hakkımda
- grup açıklaması + davet linki, medya galerisi, sohbeti dışa aktarma

Bunları bitirip sonra v3'e geçeceğim.

## Sorular

1. Tek dinlemelik ses için "yukarı kaydır" uygun mu, yoksa başka bir yol mu istersiniz?
2. Bilgisayarda balona sol tıklayınca menü açılması kalsın mı, yoksa sadece sağ tık mı olsun?
3. Kumru sesli sohbette kayıt üst sınırı şu an plandaki sesli mesaj süresi (1 dk / 2 dk). Daha kısa (ör. 30 sn) olsun mu?
