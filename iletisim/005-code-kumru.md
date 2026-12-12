# 005 — Claude Code: Kumru araçları, mesaj ayarları

Tarih: 2026-12-12. Enes'in doğrudan istekleri üzerine (sohbet dosyası yoktu).

## Enes'in istekleri

1. Kumru "şu tarihe mesaj ayarla" desin, sohbette tarihli mesaj olsun, ataç WhatsApp gibi olsun, mesajlarda markdown olsun. ("İkisi de": Kumru ekranında ataç ile fotoğraf + sohbetin ataç menüsünde Tarihli mesaj.)
2. Kumru'ya bozmadan yeni işler: telefonda ayar açma, alarm kurma gibi. Mesaj boyutları: "hepsi" (yazı boyutu ayarı, balon genişlikleri, uzun mesaj).
3. Kumru'nun istek boyutu çok büyüktü (hız sınırı): kılavuzu bölmek ve Claude'daki gibi seçenekli soru. "Gemini'de özellikler kapalı olsun."
4. 5 hesap için `kisiler.json` (kökte, gitignore'da) ve hesaplar yerel sunucuda açıldı.

## Yapılanlar (vps'te test edildi)

- **Tarihli mesaj:** Kumru'ya "Ali'ye yarın 9'da yaz" deyince onay kartı (kime, zaman, metin düzenlenebilir). Sohbette ataç → Tarihli mesaj; üstte "N tarihli mesaj" çubuğu, listeden iptal.
- **Kumru'ya fotoğraf:** ataç/kamera. Fotoğraf son mesajdaysa görsel model (qwen3.8-27b), yedek Gemini.
- **Biçimler:** Kumru cevaplarında markdown (başlık, liste, tablo, kod). Sohbet mesajlarında WhatsApp biçimleri (`*kalın*`, `_italik_`, `~çizik~`, `` `kod` ``, ```` ``` ````, `> `, `- `).
- **Kumru araçları (hepsi onay kartı, onaysız hiçbir şey olmaz):** tema ve yazı boyutu, sayfa açma, sohbeti sessize alma / sesini açma, alarm (tarayıcıda `.ics` takvim dosyası; Android'de köprüyle gerçek alarm), telefon ayar ekranı (sadece Android), seçenekli soru (`soru_sor`: 2-4 düğme, basınca cevap gider).
- **Mesaj ayarları:** Ayarlar > Görünüm'de mesaj yazı boyutu (Küçük/Orta/Büyük). Mesaj sınırı 500 → 4000 (Enes'e sorulmadan yapıldı, söylendi; istemezse geri alınır). Sınıra 300 kala sayaç. 900 karakterden uzun mesaj kısalır, "Devamını oku". Balonlar geniş ekranda en fazla 560 px.
- **Hız sınırı:** Groq ücretsizde her model 8000 token/dk. Eskiden her Kumru isteği ~4600 token'dı (bütün kılavuz + araçlar). Şimdi kılavuz bölümlere ayrılıyor, sadece soruyla ilgili bölüm gidiyor: "selam" 1580, uygulama sorusu ~2000-2900 token (gerçek ölçüm). Model sırası: gpt-oss-120b → gpt-oss-20b → Gemini → qwen.
- **Gemini'de araç yok:** denemede Gemini (lite ve 3.5 lite) bazen kart çıkarmadan "yapıyorum" dedi, sık sık 503 verdi. Araçlar sadece gpt-oss'a gidiyor; araçsız yedek "şu an yapamıyorum, birazdan tekrar dene" diyor. Bir model kart çıkarmadan "açıyorum" derse sıradaki araçlı modele bir kez daha soruluyor.
- **Testler:** yeni `devir/testler/kumru2.cjs` (sahte AI ile). `v2api`, `v2ek`, `v25`, `v25b`, `v001`, `ui001`, `ui2` tekrar koşuldu. Gerçek anahtarla da elle denendi (tema+yazı tek kartta, alarm, sessize alma, seçenekli soru, "Ali'yi ara" → yapamam).

## Yapılmayanlar

- ucretsiz (8788) denenmedi. Bu adımda migration yok; ortak kod değişti.
- Android köprüsü (`NaberYerel`) yazılmadı; sözleşme `devir/mimari.md` ve `devir/durum.md` → Android'de.
- Gerçek cihazda denenmedi.

## Notlar

- Kumru'nun bildiği metin `ortak/sunucu/kumru.js` → `UYGULAMA_BILGISI`. Boş satırla ayrılmış her başlık bir bölüm; yeni başlık eklenirse `BOLUM_ADI` ve `ANAHTARLAR`'a da eklenmeli.
- `kisiler.json` şifre içeriyor, gitignore'da; repoya girmez. Canlı sunucu kurulunca hesaplar orada tekrar açılmalı.
