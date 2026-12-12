# 004 — Claude Code: arayüz yenileme

Tarih: 2026-12-12. Enes'in doğrudan istekleri üzerine (sohbet dosyası yoktu).

## Enes'in istekleri

1. Arayüz kötüydü; tam WhatsApp gibi olsun.
2. Girişte mesaj olmasın ("yönetici tüm mesajları görebilir" karşılama penceresi). Uygulama herkese açık değil, hesapları Enes açıyor.
3. Test ekranlarında neyin nerede olduğu anlaşılmıyordu.
4. Soru eklerken sorular `< >` ile tek tek gezilsin, yer kaplamasın. Şıklara resim eklenebilsin. Hazır sorular mantıklı olsun.
5. Karanlık/açık tema düğmesi üst çubukta olsun.
6. Android uygulaması kendini güncellesin ("sürekli apk veremem"). Bu v3'te yapılacak; plan `devir/durum.md` → Android bölümünde.

## Yapılanlar (vps'te test edildi)

- **Görünüm:** `app.css` baştan yazıldı (WhatsApp renkleri, koyu varsayılan, açık tema, sohbet duvar kâğıdı, balon kuyrukları). Google Fonts kaldırıldı; sistem fontu.
- **Gezinme:** Uygulama Sohbetler'de açılır (`/` → `/naberapp`). Testler `/testler`'e taşındı. Alt menü: Sohbetler, Testler, Çıkartma.
- **Üst çubuk (`ustBar` / `ui.js`):** her ana ekranda güneş/ay tema düğmesi ve ⋮ menüsü (Yeni grup, Arkadaş ekle, Yeni test oluştur, Kumru, Android uygulaması, Admin, Ayarlar).
- **Giriş:** karşılama penceresi kaldırıldı (yöneticinin kişiye özel uyarısı duruyor). Giriş ekranındaki açıklama yazıları kaldırıldı.
- **Sohbet listesi:** arama, Tümü/Okunmamış/Gruplar filtresi, "İstekler ve davetler" ve "Arşivlenmiş" satırları, sağ altta Yeni sohbet düğmesi (Yeni grup, kendime, arkadaş ekle, arkadaşlar), Kumru için küçük mor düğme. Eski sekme çubuğu kalktı.
- **Sohbet ekranı:** başlıkta ⋮ (bilgi, mesaj seç, tema), gönderen adı balonun içinde ve renkli, saat balonun sağ altında, yazı kutusu içinde ataç + kamera. Ataç menüsü: Galeri, Kamera, Belge, Anket, GIF. Eski çip satırı kalktı.
- **Testler sekmesi:** üstte "Yeni test oluştur", altında Testlerim ve Çözdüklerim listeleri, boş durumlarda ne yapılacağı yazıyor.
- **Test sahibi ekranı:** soru / çözen / kalan gün kutuları, Paylaş + Linki kopyala, skor tablosu kartı.
- **Test çözme:** "Soru 2 / 5" ve ilerleme çubuğu. Resimli şıklar iki sütunlu ızgara. Sonuçta yüzdeye göre dolan halka.
- **Test oluşturma:** sorular tek kartta, ‹ › ile geziliyor. Üstte numaralar var; eksiği olan sorunun numarasında kırmızı nokta çıkıyor, + ile yeni soru ekleniyor. Doğru cevap, şıkkın solundaki daireden seçiliyor. Her şıkta resim düğmesi var (Premium değilse kilitli). Kapak ve süre katlanır bölümde. Kaydederken ilk eksik soruya gidiyor.
- **Resimli şık:** resmi olan şıkta yazı isteğe bağlı (sunucu `testler.js` → `soruDogrula`). Sonuç ve skor ekranlarında yazısız şık "A şıkkı (resim)" diye gösteriliyor.
- **Hazır sorular:** `kategori` sütunu ve 38 yeni soru (Yemek, Hobiler, Kişilik, Okul ve günlük, Tercihler, Arkadaşlık): vps `006_hazir_sorular_v2.sql`, ucretsiz `0006_hazir_sorular_v2.sql`. İlk sürümün 16 varsayılan sorusu siliniyor; yöneticinin eklediği sorulara dokunulmuyor. Seçicide kategori çipleri var, testte zaten olan soru soluk görünüyor. Admin formuna kategori alanı eklendi.
- **Kumru:** Groq'un eski modeli (`llama-3.3-70b-versatile`) ve `gemini-2.5-flash` kapanmıştı (404). Yerlerine `openai/gpt-oss-120b` ve `gemini-flash-latest` kondu. `UYGULAMA_BILGISI` yeni arayüze göre güncellendi. "Markdown kullanma" kuralı eklendi.
- **Testler:** `devir/testler/ui2.cjs` yeni arayüze uyarlandı. vps'te `v2api`, `v2ek`, `v25`, `v25b`, `v001`, `ui001`, `ui2` hepsi geçti.

## Yapılmayanlar

- ucretsiz (8788) denenmedi: wrangler kurulu değil, indirmesi büyük. Migration 0006 yazıldı.
- v2.5 arayüzü (ilet, yıldızlı, durum vb.) ve v3 (çıkartma, PWA, push, Android + kendini güncelleme) henüz yapılmadı. Sıra `devir/durum.md`'de.
- Gerçek cihazda denenmedi; ekranlar 390×844 Chromium'da iki temada kontrol edildi.

## Notlar

- `sticker_packs` migration numarası 007/0007 oldu (006 hazır sorulara gitti).
- Anahtarlar sadece gitignore'daki `vps/.env`'de. Repo herkese açık olduğu için koda yazılmadı.
