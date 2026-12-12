# 006 — Claude Code: tek kullanımlık giriş linki

Tarih: 2026-12-12. Enes'in doğrudan isteği üzerine (sohbet dosyası yoktu).

## Enes'in isteği

"Link versen, basınca direkt basan kişinin cihazında hesabı açsın, onlar üşengeç, tek kullanımlık olsun." + "Emin misin desin."

## Yapılanlar (vps'te test edildi)

- **Admin paneli:** kullanıcı kartında "Giriş linki oluştur"; yeni hesap açınca çıkan pencerede de aynı düğme. Pencerede link, Paylaş (telefonda) ve "Linki kopyala" (hazır mesajla) var.
- **Link:** `/g/<32 harf>`. Tek kullanımlık, 3 gün geçerli. Yeni link oluşturulursa eskisi çalışmaz. Yönetici hesabına ve askıdaki hesaba link verilmez.
- **"Emin misin":** linke basınca "Bu cihazda Elif olarak giriş yapılsın mı?" ekranı çıkar, "Evet, giriş yap" / "Vazgeç". Link açılınca harcanmaz, sadece "Evet" deyince harcanır. Bu sayede WhatsApp'ın link önizlemesi linki yakmaz.
- **Başka hesap açıksa:** "Şu an @can olarak girişlisin, devam edersen o hesaptan çıkılır" uyarısı. Evet denirse eski oturum kapanır, eski hesabın cihazdaki mesajları silinir (Çıkış yap'taki gibi).
- **Güvenlik:** token veritabanında saklanmaz, HMAC'i saklanır. Link silinerek kullanılır; aynı anda iki kişi basarsa sadece biri girer. Geçersiz link denemeleri IP başına 15 dakikada 30 ile sınırlı.
- **Kumru** giriş linkini biliyor (Hesaplar bölümü).
- **Migration:** vps `007_giris_linki.sql`, ucretsiz `0007_giris_linki.sql`. Çıkartma paketlerinin migration'ı 008/0008 oldu.
- **Test:** `devir/testler/girislinki.cjs` (API + arayüz) iki kez üst üste geçti. Eski testler tekrar koşuldu.

## Yapılmayanlar

- ucretsiz (8788) denenmedi.
- Linkin süresi (3 gün) Enes'e sorulmadan seçildi; değiştirmek için `ortak/sunucu/oturum.js` → `GIRIS_LINKI_SURE`.

## Not

- Linke kim basarsa o hesaba girer. Link sadece o kişiye gönderilmeli.
