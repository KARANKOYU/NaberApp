# 007 — Claude Code: kayıt linki

Tarih: 2026-12-12. Enes'in doğrudan isteği üzerine.

## Enes'in isteği

"O link kendi hesaplarını açmaya yarasın, ben istediğimde kapatırsın." Giriş linkine ek olarak: "arkadaşlarıma kendi hesabı olsun diye".

`ilk-istek.md`'deki "Kayıt ekranı yok" kuralı bununla kısmen değişti: herkese açık kayıt hâlâ yok, sadece yöneticinin açtığı link varken kayıt olunur.

## Yapılanlar (vps'te test edildi)

- **Admin paneli > Kullanıcılar:** "Kayıt linki aç" → kişi sınırı sorulur (varsayılan 10, boş = sınırsız). Açıkken kart: link, kaç kişi katıldı, Paylaş / Kopyala / Kapat.
- **Link:** `/k/<24 harf>`. Aynı anda tek link açık olur; yenisi açılınca eskisi kapanır. Kapatınca hemen çalışmaz; açılmış hesaplar kalır.
- **Kayıt ekranı:** ad, soyad (isteğe bağlı), kullanıcı adı, şifre. Hesap Normal planla açılır, genel sohbete eklenir, hemen giriş yapılır. Kullanıcı adında Türkçe harf ya da boşluk varsa ne yapılacağını söyleyen uyarı çıkar.
- **Sınır dolunca** link kendiliğinden çalışmaz. Son yere aynı anda iki kişi basarsa sadece biri girer.
- **Listede** linkle gelenlerin yanında "linkle katıldı" yazar.
- **Güvenlik:** uydurma link denemeleri IP başına 15 dakikada 30. Aynı ağdan saatte en fazla 20 yeni hesap (yanlış yazılan denemeler sayılmaz).
- **Kumru** kayıt linkini biliyor (Hesaplar bölümü).
- **Migration:** vps `008_kayit_linki.sql`, ucretsiz `0008_kayit_linki.sql`. Çıkartma paketleri 009/0009 oldu.
- **Test:** `devir/testler/kayitlinki.cjs` (API + arayüz) geçti; eski testler tekrar koşuldu.

## Yapılmayanlar

- ucretsiz (8788) denenmedi.
- Linkin süresi yok; yönetici kapatana ya da sınır dolana kadar açık kalır.
