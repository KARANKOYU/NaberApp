> **Not (devir):** Bu, Enes'in projenin başında verdiği tam tanımın aynısıdır, değiştirilmedi.
> Sonradan değişen kararlar (ElevenLabs kaldırıldı, arama yok, Socket.IO yok, Kumru v2 AI, v2.5, 001 talimatı) için `devir/README.md` ve `iletisim/` geçerlidir.

# "Beni Ne Kadar Tanıyorsun" — İki Versiyonlu Proje Tanımı

## 0. ÖNCE OKU: Repo yapısı (iki versiyon)
Bu repoda aynı uygulamanın **iki ayrı versiyonu** olacak:

```
ucretsiz/   → Cloudflare Pages + Pages Functions + D1 + Cron Trigger (tamamen ücretsiz, kalıcı)
vps/        → Node.js (LTS) + Express + PostgreSQL (Ubuntu 24.04 VPS, port 4000)
ortak/      → (isteğe bağlı) iki versiyonun paylaştığı frontend dosyaları (HTML/CSS/JS)
```

- Aşağıdaki "Proje Tanımı"ndaki **bütün özellikler iki versiyonda da aynen olacak.** Hiçbir özelliği atlama.
- Proje tanımı Cloudflare'e göre yazıldı. `ucretsiz/` onu aynen izler. `vps/` için **Bölüm 0.1'deki eşleme tablosunu** kullan.
- Arayüz iki versiyonda aynı olsun. Frontend mümkün olduğunca ortak olsun, sadece backend farklı olsun.
- **Çalışma sırası:** Her aşamada (v1, v2, v3) önce `vps/` versiyonunu yap ve çalıştığını doğrula, sonra aynı aşamayı `ucretsiz/` için yap. Bir aşama iki versiyonda da bitmeden sonrakine geçme. Her adımı repoya push et.
- Arayüz tasarımı referansı: https://claude.ai/code/artifact/c6d1fc83-f536-4ce4-8604-2f5e668f3c7c (açamazsan proje tanımındaki "Navigasyon" kurallarını izle: karanlık tema, neon yeşil vurgu, ferah kartlar, alt sabit menü).

### 0.1 `vps/` versiyonu için eşleme
| Proje tanımında (ucretsiz) | `vps/` versiyonunda |
|---|---|
| Cloudflare Pages + Pages Functions | Node.js (LTS) + Express |
| D1 (ana veritabanı) | PostgreSQL |
| Ayrı `dosyalar` D1 veritabanı | PostgreSQL'de ayrı `files` tablosu (BYTEA) ya da sunucu diskinde `uploads/` klasörü |
| Cron Trigger | `node-cron` ile uygulama içi zamanlanmış görevler |
| Cloudflare secret | `.env` dosyası |
| `wrangler pages dev` / deploy | `npm start` ve `pm2` |
| Workers WebCrypto PBKDF2 | `bcrypt` |

- Uygulama **4000** portunda, `0.0.0.0` üzerinde çalışsın (3000 başka projeye ait).
- Sunucuda Node (LTS), PostgreSQL ve git zaten kurulu.
- Ücretsiz kota yüzünden alınan teknik kararlar (10 ms CPU, günlük 100.000 istek, D1 satır sınırı, polling sıklıkları, kota takibi) `vps/`'te zorunlu değil. Mesajlaşmada Socket.IO kullanabilirsin. Ama **kullanıcıya görünen bütün kurallar aynen kalsın:** dosya başına 2 MB, 30 günlük silmeler, plan sınırları, süreli mesajlar vb.
- Admin İstatistik bölümünde Cloudflare kotası yerine disk ve veritabanı boyutu gösterilsin.
- PostgreSQL sorgularında parametre (`$1, $2`) kullan.

### 0.2 Ortak kurallar (iki versiyon)
- Hiçbir anahtarı ve şifreyi koda yazma. Her versiyonda `.env.example` (vps) ve `.dev.vars.example` (ucretsiz) olsun. Gerçek `.env` ve `.dev.vars` dosyaları `.gitignore`'da olsun.
- Ayar değişkenleri: `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `GIPHY_API_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`, `ELEVENLABS_API_KEY` (vps'te ek olarak `PORT`, `DATABASE_URL`).
- İlk admin hesabı bu değişkenlerle otomatik oluşsun.

## 0.3 Yapay Zeka (iki versiyonda da, v1'e dahil)
- **Soru önerme:** Test oluştururken "AI ile soru öner" butonu. Groq API (OpenAI uyumlu endpoint, hızlı bir model) kişiye özel soru ve şık önerileri üretsin. Kullanıcı önerileri seçip düzenleyebilsin, sonra teste eklesin.
- **Yedek:** Groq hata verirse aynı istek Gemini API ile yapılsın.
- **Sonuç yorumu:** Sonuç ekranında AI puana göre kısa ve esprili bir yorum yazsın.
- **Sesli okuma:** ElevenLabs ile bu yorumu okuyan "Dinle" butonu. Sadece butona basılınca istek atsın, kotayı boşa harcamasın.
- Bir anahtar tanımlı değilse o özellik sessizce gizlensin, uygulama çökmesin.
- Tüm AI istekleri sunucu tarafında yapılsın (vps: Express route, ucretsiz: Pages Function). Anahtarlar tarayıcıya hiç gitmesin.
- Kötüye kullanıma karşı kullanıcı başına basit istek sınırı (ör. dakikada 10).

---

# Proje Tanımı

## Genel
- Arkadaş grubu için kapalı test sitesi, en fazla ~30 kullanıcı.
- Arayüz tamamen Türkçe, mobil öncelikli.
- **Tamamen ücretsiz olmalı:** Cloudflare Pages + Pages Functions + D1 (SQLite) + Cron Trigger. Kart gerektiren hiçbir servis kullanılmayacak.
- OAuth yok, e-posta gönderme yok.

## Aşamalar (sırayla yapılacak, bir aşama bitmeden diğerine geçilmeyecek)
1. **v1:** Hesaplar, admin paneli, test oluşturma/çözme, skor tablosu, paylaşma, test kapak fotoğrafı, karanlık mod.
2. **v2:** NaberApp (mesajlaşma), GIF'ler, kaydedilen GIF'ler, tepkiler.
3. **v3:** Çıkartma yapıcı, PWA, Android APK (Capacitor), Web Push bildirimleri.

## Navigasyon
- Uygulamanın altında sabit bir menü: **Testler** (`/`), **NaberApp** (`/naberapp`), **Çıkartma** (`/cikartma`). Her ekranda aynı menü görünür; hangi bölümdeysen o sekme vurgulanır.
- Testler ana ekranı: selamlama, "Android uygulamasını indir (APK)" kartı (sadece tarayıcıda gösterilir, uygulamada gizli), "Yeni test oluştur" butonu, **Testlerim** (kapak fotoğraflı büyük kartlar, yatay kaydırma; kaç kişi çözdü + kalan gün), **Çözdüğüm testler** (küçük kapak + puan + skor tablosundaki sıra). Genel bir "en iyi tanıyan" yüzdesi YOK; sıralama her testin kendi skor tablosunda.
- Testlerim ve Çözdüklerim bölümlerinde **en fazla 5 öğe** gösterilir; başlığın yanında "Tümünü gör >" linki tam listeye gider. Basılabilen her satır/kartta sağda ">" ok işareti olur ki tıklanabildiği belli olsun.
- Çıkartma bölümü: üstte "Paketlerim / Gruptan" sekmeleri, altında sade liste (paket kapağı + ad + yapımcı + çıkartma sayısı), sağ altta yüzen "Yeni paket" butonu. Pakete basınca paket detayı açılır: çıkartmalar 3 sütun ızgara, altta "WhatsApp'a ekle" ve "Grupla paylaş".
- Genel tasarım ilkesi: ferah ve sade; sıkışık kart içinde kart yok, bol boşluk, büyük dokunma alanları.
- Varsayılan tema karanlık; ayarlardan açık tema seçilebilir.

## Ek özellikler
- **Test kapak fotoğrafı:** Test oluşturan bir kapak fotoğrafı seçebilir; tarayıcıda 800px genişliğe küçültülüp WebP olarak ~100 KB altına sıkıştırılır ve dosya veritabanında (aşağıda "Dosya depolama") saklanır. Seçilmezse renkli varsayılan kapak.
- **Tepkiler:** Test sonuçlarına ve mesajlara emoji tepkisi (sabit 6 emoji).
- **Bildirim (v3):** Web Push ile "testini biri çözdü" ve "yeni mesaj". Ücretsiz, PWA olarak yüklenince Android ve iPhone'da çalışır.
- **Sistem mesajları:** Genel sohbete otomatik "Mert, Kraliso'nun testini çözdü: 6/10" gibi bilgi satırları düşer.


## Planlar (ödeme sistemi YOK — plan admin panelinden kullanıcıya atanır)
`users.plan`: `normal` | `premium` | `kral` (eski `premium` 0/1 alanı yerine).

| Özellik | Normal | Premium | Kral |
|---|---|---|---|
| Test soru sayısı | 10 | 30 | 30 |
| Aynı anda aktif test | 2 | 10 | 10 |
| Test süresi | 30 gün | 30 gün | 60 güne kadar |
| Soru/şıklara görsel ekleme | – | ✓ | ✓ |
| Kendi test kapağı | – | ✓ | ✓ |
| Grup kurma + başkanlık | – | ✓ | ✓ |
| Gruba yardımcı atama, mesaj sabitleme | – | – | ✓ |
| Dosya gönderme (2 MB) | – | ✓ | ✓ |
| Çıkartma paketleri | 3, sadece yazı çıkartması | sınırsız, fotoğraf/video dahil | sınırsız |
| Kendime mesaj + Notlarım | – | ✓ | ✓ |
| İsim yanında rozet | – | Premium rozeti | Kral rozeti + özel isim rengi + profil kapağı |
| Sohbette anket, GIF, çıkartma, yanıtlama, tepki | ✓ | ✓ | ✓ |

- Plan sınırları **sunucu tarafında** kontrol edilir (sadece arayüzde gizlemek yetmez).
- Kilitli bir özelliğe basılınca "Bu özellik Premium" kartı çıkar.

## Grup rolleri
- **Başkan:** Grubu kuran (Premium/Kral). Üye ekler/çıkarır, grup adı ve fotoğrafını değiştirir, mesaj siler, başkanlığı devredebilir.
- **Yardımcı:** Başkanın atadığı (başkan Kral ise). Üye ekler, mesaj siler.
- **Üye:** Mesaj yazar.

## Hesaplar
- **Kayıt ekranı yok.** Hesapları sadece admin oluşturur ve bilgileri kullanıcıya kendisi verir (bot sorunu olmaz).
- Hesap alanları: ad, soyad, kullanıcı adı, şifre.
- Kullanıcı kendi ad, soyad ve şifresini değiştirebilir. Kullanıcı adını sadece admin değiştirir.
- Şifreler hash'lenerek saklanır (Workers WebCrypto ile PBKDF2), düz metin asla tutulmaz. **Dikkat:** ücretsiz planda istek başına 10 ms CPU sınırı var; iterasyon sayısını bu sınırı aşmayacak şekilde ayarla ve giriş isteğinin CPU süresini test et.
- Oturum: HttpOnly, Secure cookie.

## Admin
- Admin girişi: admin kullanıcı adı + şifre. Şifre koda yazılmaz, Cloudflare secret olarak tutulur.
- Admin paneli bölümleri:
  - **Kullanıcılar:** hesap oluşturma/düzenleme/silme, şifre sıfırlama, **plan atama** (Normal/Premium/Kral), arkadaş kodunu sıfırlama.
  - **Hazır sorular (preset):** soru havuzu yönetimi.
  - **Şikayetler:** şikayet edilen mesajlar, testler, çıkartma paketleri ve kullanıcılar; her biri için içerik, şikayet eden, sebep; işlemler: sil, uyar, kullanıcıyı askıya al, şikayeti kapat.
  - **Sohbetler:** tüm sohbetleri, kendine mesajları ve notları görüntüleme.
  - **İstatistik:** kullanıcı, test, mesaj sayıları ve günlük istek/okuma/yazma ve depolama kullanımı (ücretsiz kota takibi; %80'i geçince uyarı).
  - Hesap oluşturma, düzenleme, silme, şifre sıfırlama.
  - **Hazır (preset) soru havuzu:** soru, soru tipi ve şıkları ekleme/düzenleme/silme.
  - Tüm testleri ve cevapları görme, testi düzenleme/silme.
  - "Trol" yetkileri: bir katılımcının skorunu veya görünen adını değiştirme, bir cevabı silme, testin süresini uzatma/kısaltma.

## Test Oluşturma (hesabı olan kullanıcılar)
- Hazır soru havuzundan seçebilir ve/veya kendi sorusunu yazabilir.
- **Soru tipleri:**
  1. **Çoktan seçmeli:** 2-4 şık, biri doğru, puanlanır.
  2. **Doğru / Yanlış:** puanlanır.
  3. **Anket:** doğru cevabı yok, puanlanmaz; sonuçta hangi şıkkın kaç kişi tarafından seçildiği gösterilir.
- Test kaydedilince 8 karakterlik rastgele bir ID üretilir, link: `/test/<id>`.
- **Her test 30 gün geçerli.** `expires_at` alanı tutulur; süresi dolan test açılınca "Bu testin süresi doldu" gösterilir. Cron Trigger günde bir kez süresi dolan testleri ve cevaplarını siler.

## Test Çözme
- Linke giren herkes çözebilir (hesap şart değil).
- **Giriş yapmışsa** görünen isim olarak ad-soyadını ya da kullanıcı adını seçebilir veya istediği başka bir isim yazabilir.
- **Hesabı yoksa** sadece bir isim yazar.
- **Aynı cihaz testi tekrar çözemez:** çözülen test ID'leri localStorage'da tutulur. Aynı cihazdan tekrar girilirse test yerine o cihazın kendi sonucu gösterilir. (IP ile engelleme YAPILMAYACAK; aynı Wi-Fi'daki herkes engellenir.)
- Sonuç ekranı: puan (ör. 8/10), doğru/yanlış cevaplar, anket dağılımı.
- **Paylaş butonu:** `navigator.share()` ile "X'i 8/10 tanıyorum, sen kaç yaparsın? <link>" metni. Linkte Open Graph etiketleri olsun ("X'in testi — çözebilir misin?").

## Sonuçlar ve Skor Tablosu
- Test sayfasında skor tablosu (isim + puan, yüksekten düşüğe).
- **Testi oluşturan kişi** tablodaki bir isme basınca o kişinin tek tek cevaplarını görebilir. Diğer katılımcılar sadece isim ve puanı görür.
- Kullanıcının kendi sayfasında: oluşturduğu testler, her birini kaç kişinin çözdüğü ve kalan süre.

(DEVAMI 2. PARÇADA — ikisini birleştirip tek dosya yap)(1. PARÇANIN DEVAMI)

## Mesajlaşma — NaberApp (hesabı olanlar arasında)
- Sohbet listesi: arama kutusu, en üstte sabit "Genel sohbet", altında gruplar ve birebir sohbetler (son mesaj, saat, okunmamış sayısı). Sağ altta yüzen "Yeni grup" butonu.
- **Arkadaş kodu:** Her kullanıcının benzersiz 6 karakterlik bir kodu var (ör. `KRN-4F7Q`), profilde görünür ve kopyalanabilir/paylaşılabilir. Biriyle birebir konuşmak veya onu arkadaş eklemek için onun kodunu girmek gerekir; tüm kullanıcılar listesi kimseye gösterilmez.
- **Arkadaşlık istekleri:** Kod girilince karşı tarafa istek gider. NaberApp'te üstte **Sohbetler / Arkadaşlar / İstekler** sekmeleri; İstekler sekmesinde gelen istekler (Kabul et / Reddet) ve bekleyen giden istekler; bekleyen istek varsa sekmede sayı rozeti. Kabul edilince iki taraf da Arkadaşlar listesine düşer; arkadaşa basınca doğrudan birebir sohbet açılır. Arkadaş olmayan kişiye birebir mesaj atılamaz.
- **Aynı gruptakiler** birbirine kod girmeden istek atabilir: grup üye listesinde bir kişiye basınca "Arkadaşlık isteği gönder". Kullanıcı kodunu ayarlardan yenileyebilir (eski kod geçersiz olur).
- **Gruplar:** Sadece Premium/Kral grup oluşturabilir (Grup rolleri bölümüne bak); üyeler başkanın **arkadaşlar listesinden** seçilir veya kodla eklenir. Grup adı + renkli harf avatarı. Kuran kişi üye ekleyip çıkarabilir.
- Sohbet ekranı: mesaj balonları, altta "Çıkartma", "GIF", "Dosya" hızlı butonları + büyük mesaj kutusu ve gönder butonu.
- **Çıkartma gönderme:** Kullanıcının kendi paketlerinden ve gruptan paketlerden çıkartma seçilip gönderilir; çıkartmalar balonsuz, büyük gösterilir.
- **Klavyeden GIF:** Telefon klavyesinin (ör. Vivo klavyesi, Gboard) GIF/çıkartma özelliğiyle eklenen görseller de gönderilebilsin: mesaj kutusunda `paste`/`beforeinput` ile gelen `image/*` dosyalarını yakala ve gönder. Hem tarayıcıda hem Android APK'nın WebView'ında test edilsin; bunlar dosya olarak geldiği için dosya veritabanına yüklenir (en fazla 2 MB; sunucudan 30 gün sonra silinir, cihazdaki kopya kalır).
- **Dosya gönderme sadece Premium ve Kral için** (Planlar bölümüne bak). Normal kullanıcı "Dosya"ya basarsa "Bu özellik Premium" uyarısı görür. Dosya sınırı 2 MB, dosya veritabanında saklanır; sunucudan 30 gün sonra silinir, cihazdaki kopya kalır.
### WhatsApp benzeri özellikler (herkese açık)
- **Anket:** Sohbette soru + 2-10 seçenek; tek veya çoklu seçim; kimin neye oy verdiği görülebilir. **Anketler 30 gün sonra kalıcı olarak silinir** (anket mesajı, seçenekler ve oylar; sohbette "Anket sona erdi" yazar).
- **Yanıtlama:** Mesaja kaydırınca/uzun basınca alıntılayarak yanıt.
- **Tepki:** Mesaja uzun basınca 6 emojiden biri.
- **@bahsetme:** Gruplarda @kullaniciadi ile etiketleme; etiketlenene bildirim.
- **Mesaj düzenleme** (15 dk içinde, "düzenlendi" etiketiyle).
- **Silme:** "Benden sil" ve "Herkesten sil". Herkesten silinen mesaj tüm üyelerde "Bu mesaj silindi" olarak görünür. Veritabanından hemen silinmez: `silindi_tarihi` işaretlenir, **admin panelinde 1 gün** görünür, sonra Cron ile kalıcı silinir. Mesaj **şikayet edilmişse 30 gün** saklanır.
- **Tek gösterimlik medya:** Fotoğraf/video "1 kez görüntüle" olarak gönderilebilir.
  - Alıcı açar, kapatınca medya o alıcı için kalıcı olarak gider ("Açıldı" yazar). Tüm alıcılar açınca (veya 7 gün dolunca) dosya veritabanından silinir.
  - **Android uygulamasında** görüntüleme ekranında ekran görüntüsü ve ekran kaydı engellenir (`FLAG_SECURE`).
  - **Tarayıcıda ve iPhone'da** ekran görüntüsü engellenemediği için tek gösterimlik medya AÇILMAZ; yerine "Bu medyayı görmek için Android uygulamasını kullan" mesajı ve APK indirme linki gösterilir.
- **Sessize alma:** Sohbet bildirimlerini 8 saat / 1 hafta / her zaman kapatma.

### Kendime mesaj ve Notlarım (sadece Premium/Kral)
- Sohbet listesinde en üstte sabit **"Ben (kendime mesaj)"** sohbeti: link, fotoğraf, çıkartma, dosya kaydetmek için.
- Aynı yerde **"Notlarım"** sekmesi: başlıklı notlar (başlık + metin), listede başlık ve son düzenleme tarihi; arama; sabitleme. Notlar süreli mesaj kuralına ve 30 günlük silmeye TABİ DEĞİL.
- Normal kullanıcı bunlara basarsa "Bu özellik Premium" kartı görür.
- `notes` tablosu (id, user_id, baslik, metin, sabit, guncelleme).

### Gizlilik
- **Son görülme ve çevrimiçi** durumunu gizleme (gizleyen başkasınınkini de göremez, WhatsApp gibi).
- **Okundu bilgisi** aç/kapat.
- **Beni gruba kim ekleyebilir:** Arkadaşlarım / Hiç kimse (hiç kimse seçiliyse davet gelir, kabul edilirse eklenir).
- **Engelleme:** Engellenen kişi mesaj atamaz, profilini ve son görülmesini göremez.
- **Süreli mesajlar:** Sohbet bazında 24 saat / 7 gün sonra kendiliğinden silinme.
- **Admin ve mesajlar:** Admin paneli tüm sohbetleri (birebir dahil) görebilir, kendine mesajlar ve notlar dahil. Bu, kullanıcılara Ayarlar > Gizlilik'te ve ilk girişte açıkça yazılsın: "Bu uygulamanın yöneticisi tüm mesajları görebilir."

- Gerçek zamanlı (WebSocket) değil, polling. **Ücretsiz planda Functions istekleri günde toplam 100.000 ile sınırlı**, bu yüzden:
  - Tek bir `/api/guncellemeler?son=<zaman>` uç noktası tüm sohbetlerin yeni mesajlarını, istek sayılarını ve rozetleri birlikte döndürür (sohbet başına ayrı istek YOK).
  - Açık sohbet ekranında 4 saniyede bir, sohbet listesinde 15 saniyede bir, diğer ekranlarda 60 saniyede bir sorgula.
  - Sekme/uygulama arka plandaysa (`document.hidden`) sorgulamayı tamamen durdur; arka plan bildirimleri Web Push ile (v3).
  - Mesaj sorguları için `messages(chat_id, olusturma)` gibi indeksler zorunlu (D1 günlük 5M satır okuma sınırı).
- **GIF gönderme:** GIPHY API (ücretsiz anahtar) ile arama ve gönderme; mesajda sadece GIF URL'si saklanır.
- **Mesajlar otomatik silinmez**, kalıcıdır (sadece süreli mesaj açık sohbetler ve kullanıcının sildikleri hariç). Metin mesajları çok az yer kaplar.
- **Kaydedilen GIF'ler:** Her hesabın bir "favori GIF" listesi olsun; GIF'e uzun basınca/yıldıza basınca kaydedilsin. Sadece GIF URL'si saklanır (`saved_gifs` tablosu: user_id, gif_url, olusturma).

## WhatsApp Çıkartma Yapıcı
- **Tüm işleme tarayıcıda (istemci tarafında) yapılır**, sunucu dosya işlemez.
- İki mod: **Yazı çıkartması** ve **Fotoğraf / Video**.
- **Yazı çıkartması:** Kullanıcı sadece yazıyı yazar; beyaz kare zemin üzerine siyah, düz yazı otomatik olarak sığacak en büyük boyutta yerleştirilir (popüler "Anladık reis sen tehlikesin" tarzı). Seçenekler: kalın, emoji ekleme, yazı/zemin rengi, hizalama.
- **Fotoğraf / Video:** Kullanıcı resim veya video yükler.
- **Butonlar ekranın altında** (başparmakla ulaşılacak yerde), büyük ve kalın yazılı; "Pakete ekle" en altta tam genişlikte.
- **Kırpma:** 1:1 kare alan seçme, sürükle/yakınlaştır.
- **Yazı editörü:** çıkartmaya yazı ekleme; font, renk, kenar çizgisi (outline), boyut, konum, döndürme.
- Çıktı WhatsApp kurallarına uygun olsun:
  - Statik çıkartma: 512x512 WebP, en fazla 100 KB.
  - Hareketli çıkartma: 512x512 animasyonlu WebP, en fazla 500 KB, en fazla 10 saniye.
  - Paket ikonu (tray): 96x96 PNG, en fazla 50 KB.
  - Bir pakette 3-30 çıkartma.
  - Sınırı aşan dosyalar otomatik olarak kalite/kare sayısı düşürülerek sığdırılsın.
- Video → animasyonlu WebP dönüşümü ffmpeg.wasm ile. **ffmpeg-core.wasm dosyası ~30 MB olduğu için Cloudflare Pages'e konmasın (dosya başına 25 MiB sınırı), CDN'den (jsDelivr) yüklensin** ve sadece video seçildiğinde yüklensin.
- Paket bilgileri: paket adı, yapımcı (publisher) adı.
- **Android APK (Capacitor):** "WhatsApp'a ekle" butonu WhatsApp'ın sticker ContentProvider entegrasyonuyla paketi doğrudan ekler. Web/iPhone'da bu buton yerine `.wastickers` indirme gösterilir.
- **Dışa aktarma:** `.wastickers` dosyası (zip: çıkartmalar + tray ikonu + `author.txt` + `title.txt`) olarak indirilsin. Tek tek çıkartmalar da WebP olarak indirilebilsin / `navigator.share()` ile paylaşılabilsin.
- **Grupla paylaşma:** Kullanıcı paketini sitede yayınlayabilir; diğer hesaplar paketi görüp indirebilir. Paket dosyaları dosya veritabanında saklanır. Paket başına en fazla 30 çıkartma ve toplam boyut sınırı uygulanacak; hesap başına en fazla 5 yayınlanmış paket.
- **Cihazlar arası senkron:** Tüm paketler (yayınlanmamış olanlar dahil) hesaba bağlı olarak dosya veritabanında saklanır; kullanıcı başka cihazdan giriş yapınca aynı paketleri görür. Hesap başına toplam çıkartma depolama sınırı 20 MB.
- `sticker_packs` tablosu: id, user_id, ad, yapimci, cikartma_sayisi, kv_anahtari, olusturma.

## Yerel önbellek ve çevrimdışı kullanım
- Mesajlar, görseller, GIF'ler, çıkartmalar ve gönderilen dosyalar indirildiği anda **cihazda saklanır** (IndexedDB + Cache API, PWA service worker ile; Android APK'da da aynı). Bir kez yüklenen şey tekrar internetten çekilmez.
- İnternet yokken uygulama açılır, eski sohbetler ve görseller görünür; yazılan mesajlar kuyruğa alınır, bağlantı gelince gönderilir.
- `navigator.storage.persist()` istenir ki tarayıcı önbelleği kendiliğinden silmesin.
- Yerel önbellek sınırı varsayılan 500 MB; dolunca en eski açılmamış medya silinir. Ayarlar > Depolama'da kullanılan alan gösterilir, sınır değiştirilebilir, "Önbelleği temizle" butonu vardır.
- **Sunucudaki görseller ve dosyalar 30 gün sonra silinir** (Cron). Sadece dosyanın kendisi silinir; **mesaj kaydı sunucuda kalıcıdır**. Cihazda kopyası olan görmeye devam eder; olmayan (ör. telefon değiştiren gönderen) mesajı küçük bir yer tutucuyla görür: "Fotoğraf · artık bu cihazda yok".
- **Herkesten silme önbelleği de temizler:** Gönderen, medyanın kendisi kendi cihazında olmasa bile yer tutucuya uzun basıp "Herkesten sil" diyebilir. Silme bir olay olarak kaydedilir; her cihaz bir sonraki senkronda o mesajı ve yerel kopyasını siler (çevrimdışı cihaz internete bağlanınca siler).
- İstisnalar: test kapakları, soru görselleri ve çıkartma paketleri 30 günlük silmeye tabi DEĞİL (testler kendi 30/60 günlük süresiyle silinir, paketler kalıcıdır).
- **Süreli mesaj açık sohbetlerde** süre dolunca mesaj ve medyası hem sunucudan hem tüm cihazlardaki önbellekten silinir (bir sonraki senkronda).
- **Görsel sıkıştırma:** Gönderilen fotoğraflar tarayıcıda uzun kenarı 1600 px olacak şekilde küçültülüp WebP kalite 0.8'e çevrilir (tipik 150-400 KB). "Orijinal kalite" seçeneği yok, sınır dosya başına 2 MB.

## Dosya depolama (ÖNEMLİ)
- **Workers KV kullanılmayacak:** ücretsiz planda günde sadece 1.000 yazma hakkı var, dosya yüklemeleri bunu hızla bitirir.
- Tüm dosyalar (test kapakları, soru görselleri, çıkartmalar, klavye GIF'leri, gönderilen dosyalar) **ayrı bir D1 veritabanında** (`dosyalar`) BLOB olarak saklanır: `files` (id, sahip_id, tip, mime, boyut, veri BLOB, olusturma, silinme_tarihi).
- D1 satır sınırı 2 MB olduğu için **dosya başına en fazla 2 MB**. Görseller yüklenmeden önce tarayıcıda küçültülüp WebP'ye sıkıştırılır.
- Bir D1 veritabanı ücretsiz planda en fazla 500 MB; admin panelindeki İstatistik bölümü dolulukları gösterir, %80'de uyarı verir. Dolarsa ikinci bir `dosyalar2` veritabanı eklenebilir.
- Dosyalar `/api/dosya/<id>` ile uzun süreli önbellek başlıklarıyla (`Cache-Control: public, max-age=31536000, immutable`) sunulur, aynı dosya tekrar tekrar okunmaz.

## Güvenlik
- Tüm kullanıcı girdileri (isimler, sorular, şıklar, mesajlar) ekrana basılmadan önce HTML-escape edilsin; XSS'e izin verilmesin.
- Karakter sınırları: isim 30, soru 200, şık 100, mesaj 500.
- Tüm D1 sorguları parametreli (prepared statement) olsun, SQL injection'a izin verilmesin.
- Yetki kontrolleri sunucu tarafında yapılsın (başkasının testini silme, başkasının cevaplarını görme vb.).

## Veritabanı (D1) Tabloları — öneri
- `users` (id, ad, soyad, kullanici_adi, sifre_hash, plan, son_gorulme_gizli, okundu_kapali, gruba_ekleme, olusturma)
- `sessions` (id, user_id, bitis)
- `preset_questions` (id, tip, soru, siklar_json, dogru_index)
- `tests` (id, user_id, baslik, olusturma, expires_at)
- `questions` (id, test_id, sira, tip, soru, siklar_json, dogru_index)
- `attempts` (id, test_id, gorunen_isim, user_id NULL olabilir, puan, olusturma)
- `attempt_answers` (attempt_id, question_id, secilen_index)
- `chats` (id, tip: genel/grup/birebir, ad, olusturan_id)
- `chat_members` (chat_id, user_id, rol: baskan/yardimci/uye, sessiz_bitis)
- `users` tablosuna `arkadas_kodu` (benzersiz) alanı; `friends` (user_id, arkadas_id, olusturma); `friend_requests` (id, gonderen_id, alici_id, durum: bekliyor/kabul/red, olusturma)
- `reports` (id, sikayet_eden_id, hedef_tipi: mesaj/test/paket/kullanici, hedef_id, sebep, aciklama, durum, olusturma)
- `blocks` (engelleyen_id, engellenen_id)
- `polls` (message_id, soru, secenekler_json, coklu_secim) ve `poll_votes` (message_id, user_id, secenek_index)
- `messages` (id, chat_id, gonderen_id, tip: metin/gif/cikartma/dosya, metin, url, olusturma)

## Teslim
- Yerelde `wrangler pages dev` ile çalıştırma talimatı.
- D1 migration dosyaları.
- Cloudflare'a deploy adımları (secret'ları ayarlama, Cron Trigger kurulumu dahil) README'de.

## Teslim (iki versiyon için ek)
- Kök dizinde `README.md`: iki versiyonun farkı ve hangisinin nasıl çalıştırılacağı.
- `vps/README.md`: Ubuntu 24.04'e kurulum — PostgreSQL veritabanı ve kullanıcısı oluşturma, `git clone`, `cd vps && npm install`, `.env` doldurma, `pm2 start` ile `tanima-testi` adıyla başlatma, `pm2 save`, `ufw allow 4000`.
- `ucretsiz/README.md`: yukarıdaki Cloudflare teslim maddeleri (wrangler, D1 migration, secret'lar, Cloudflare Trigger).