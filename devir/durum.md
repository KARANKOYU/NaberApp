# Durum (son güncelleme: 2026-12-12)

## Bitenler

| Aşama | vps | ucretsiz | Commit |
|---|---|---|---|
| v1: hesaplar, admin, test oluştur/çöz, skor tablosu, paylaşım + OG, kapak, tema, Kumru v2 AI | ✓ | ✓ | 5836595, ecebf3a |
| v2: NaberApp (listesi `../README.md`'de) | ✓ | ✓ | 11efc2f, 2b8ab84, 92740c2 |
| v2.5 **sunucu**: ilet, yıldız, okuyanlar, zamanlanmış mesaj, yazıyor, @kumru, özet, konum, durum, profil fotoğrafı/hakkımda, grup açıklaması, davet linki, medya galerisi, gizli oy, sabitle/arşivle | ✓ | ✓ | 5e138ce, 531ca3f |
| 001 (`iletisim/001`): sesli mesaj, yazıya çevirme, Kumru sesli sohbet, uzun basma/sağ tık menüsü, Seç, sohbet listesi menüsü, plan bazlı günlük haklar | ✓ | ✓ | 5e138ce, 531ca3f |
| Arayüz yenileme (Enes'in isteği, `iletisim/004`): WhatsApp görünümü, açılış Sohbetler, üst çubukta tema + ⋮ menüsü, girişteki bilgilendirme penceresi kaldırıldı, Testler sekmesi, test editörü ‹ › ile tek tek, resimli şık (yazısız olabilir), kategorili hazır sorular (migration 006/0006), Kumru modelleri güncellendi | ✓ | migration yazıldı, **8788'de denenmedi** | bu commit |

| Kumru araçları ve mesaj ayarları (Enes'in isteği, `iletisim/005`): tarihli mesaj (Kumru + ataç), Kumru'ya fotoğraf, markdown, WhatsApp biçimleri, onay kartlı araçlar (tema/yazı boyutu, sayfa, sessize alma, alarm, telefon ayarı, seçenekli soru), yazı boyutu ayarı, mesaj sınırı 4000 + sayaç + "Devamını oku", kılavuz bölümleri, model sırası | ✓ | **8788'de denenmedi** (migration yok) | 21414ec, bu commit |
| Tek kullanımlık giriş linki (Enes'in isteği, `iletisim/006`): admin panelinden link, `/g/<token>` onay ekranı, migration 007/0007 | ✓ | migration yazıldı, **8788'de denenmedi** | 441e536 |
| Kayıt linki (Enes'in isteği, `iletisim/007`): arkadaşlar `/k/<token>` ile kendi hesabını açar, admin kapatır, kişi sınırı; migration 008/0008 | ✓ | migration yazıldı, **8788'de denenmedi** | 3fd0a8c |
| Bilgisayar düzeni (WhatsApp Web gibi iki panel, sol kenar menüsü), ataç menüsü düğmenin üstünde açılıyor, telefonda boyutlar sıkılaştı (Enes: "pc versiyonu olsun", "çok yer kaplıyor", "ataç dropup değil") | ✓ | aynı istemci kodu | bu commit |

- Bütün testler iki versiyonda da geçti (bkz. [`calistirma-test.md`](calistirma-test.md)).
- `iletisim/002-code-rapor.md` 001'in raporu.

## Sıradaki iş

Sıra: önce vps'te yap ve test et, sonra ucretsiz'de test et. Her adımı push et.

Arayüz `ortak/` içinde olduğu için kod bir kez yazılır, iki versiyonda da çalışır. Yine de iki versiyonda da test edilmeli: D1 ile PG farkı, yeni migration.

### 1) v2.5 arayüzü (sunucusu hazır ve test edilmiş)

Her madde için uç noktalar `ortak/sunucu/rotalar/sohbet.js` içinde. Mesaj nesnesi `mesajlariHazirla()` ile hazırlanır.

| Özellik | Sunucu | Arayüzde yapılacak |
|---|---|---|
| **İlet** | `POST /api/mesajlar/:id/ilet` `{sohbetler:[id,...]}`, en fazla 5 → `{iletilen}` | Mesaj menüsüne "İlet". Sohbet seçici (çoklu, ≤5). Seç modunda toplu ilet de olabilir. |
| **Yıldızlı** | `POST /api/mesajlar/:id/yildiz` `{yildiz:true/false}`; `GET /api/yildizli` → `{mesajlar,...}` (son 200) | Menüye "Yıldızla / Yıldızı kaldır". Yeni sayfa `/naberapp/yildizli`: tıklayınca sohbete gider. |
| **Bilgi (okuyanlar)** | `GET /api/mesajlar/:id/bilgi` → `{okuyan:[kisi+zaman], kalan, gizli}` | Kendi mesajında menü → "Bilgi". Okundu bilgisi kapalıysa (`gizli`) açıklama göster. |
| **Zamanlanmış mesaj** | `POST /api/sohbetler/:id/mesajlar` gövdesine `zaman` (ms) → `{planli:{id,zaman,ozet}}`; `GET /api/sohbetler/:id/planli`; `DELETE /api/planli/:id`. En fazla 20; tek gösterimlik zamanlanamaz. | Gönder butonuna uzun basınca "Zamanla" modalı (tarih/saat). Sohbet üstünde "N zamanlanmış" listesi ve iptal. |
| **Yazıyor…** | `POST /api/sohbetler/:id/yaziyor` (yazarken en fazla 3 sn'de bir). `/api/guncellemeler?acik=ID` yanıtında `yaziyor:[userId]` | `senkron.js`'e `yaziyor` olayı ekle. Başlıkta "yazıyor…" (grupta "Ali yazıyor…"). |
| **Sohbet içi arama** | Sunucu ucu **yok** | Yerel IndexedDB'deki mesajlarda ara (başlıkta büyüteç). Sunucuda arama gerekirse PG/D1 ortak `LIKE` ile yeni uç yazılır; karar senin. |
| **Özetle** | `POST /api/sohbetler/:id/ozet` → `{ozet, adet}` (Kumru, hız sınırlı) | Okunmamış ≥5 ise sohbet açılınca "Kumru özetlesin" çipi. Sonucu modalda göster, altında "Kumru beyinsizdir..." uyarısı. |
| **@kumru** | Metinde `@kumru` geçerse sunucu arka planda `tip:'kumru'` mesajı yazar (yanıt olarak) | Bahsetme önerilerine en üste "Kumru" ekle. `tip:'kumru'` mesajını özel balonla çiz (Kumru adı ve ikonu). `gorunum.js` özeti hazır. |
| **Konum** | Mesaj `{tip:'konum', konum:{lat, lon, ad?}}` | Eklenti menüsüne "Konum" (`navigator.geolocation`). Mesajda kart: harita linki `https://www.openstreetmap.org/?mlat=..&mlon=..`. Harita görseli yok, dış istek yok. |
| **Profil** | `PUT /api/ben/profil` `{hakkinda (≤140), foto_id}`. Foto yükleme `POST /api/dosya?tip=avatar`. `GET /api/kisiler/:id` → `{..., foto_id, hakkinda, durum, arkadas, engelli, ortak_gruplar}` | Ayarlar'da profil fotoğrafı ve hakkımda. Avatarlarda `foto_id` varsa `/api/dosya/:id` resmi. Yeni sayfa `/naberapp/kisi/:id`; birebir sohbet başlığından açılır. |
| **Grup açıklaması** | `PUT /api/sohbetler/:id` `{aciklama (≤300)}` | Sohbet bilgi sayfasında göster ve düzenle (yetkiliyse). |
| **Davet linki** | `POST /api/sohbetler/:id/davet-linki` `{kapat?}` → `{davet_kodu}`; `GET /api/davet/:kod` → grup özeti; `POST /api/davet/:kod` → `{id}` (katıl) | Bilgi sayfasında "Davet linki" (kopyala/paylaş/kapat). Yeni sayfa `/naberapp/davet/:kod` (giriş gerekli, "Katıl"). |
| **Medya galerisi** | `GET /api/sohbetler/:id/medya?tur=medya\|dosya\|link&once=ID` → mesajlar + `devam` | Bilgi sayfasında sekmeler: Medya / Dosyalar / Linkler. |
| **Sohbeti dışa aktar** | Sunucu gerekmez | Bilgi sayfasında ".txt indir": yerel depodaki mesajlar, `[tarih saat] Ad: metin`. |
| **Durum** | `GET /api/durumlar` → `{benim, arkadaslar}`; `POST /api/durumlar` `{tip:'metin'\|'gorsel', metin, renk, dosya_id}` (görsel: `POST /api/dosya?tip=durum`); `POST /api/durumlar/:id/gor`; `GET /api/durumlar/:id/gorenler`; `DELETE /api/durumlar/:id`. 24 saat. | NaberApp listesinin üstünde yatay durum şeridi. Tam ekran görüntüleyici: dokun ileri/geri, basılı tut duraklat, kendi durumunda "Görenler". Oluşturucu: renkli zemin + yazı ya da foto. |

- Sabitleme, arşiv ve sessize alma arayüzü 001'de yapıldı. Gizli oy arayüzü v2'de vardı.
- Her özellik eklenince Kumru'nun `UYGULAMA_BILGISI`'ne yaz ve `../README.md`'deki aşama listesini güncelle.
- Bunlar için Playwright testi yaz (`testler/ui001.cjs` örnek): önce vps, sonra 8788.

### 2) v3

Tam tanım: [`ilk-istek.md`](ilk-istek.md), "WhatsApp Çıkartma Yapıcı" ve "Aşamalar" bölümleri. Özet ve kararlar:

#### Çıkartma yapıcı
- **Yer:** `/cikartma`. Şu an `yakinda.js` "yakında" sayfası gösteriyor; alt menüde sekmesi var.
- **İşleme:** tamamen tarayıcıda, canvas ile. Sunucu dosya işlemez.
- **Yazı çıkartması:** beyaz kare zemin, siyah yazı, sığacak en büyük boyut. Seçenekler: kalın, emoji, renk, hizalama.
- **Fotoğraf/video:**
  - Kırpma: 1:1, sürükle ve yakınlaştır.
  - Yazı editörü: font, renk, kenar çizgisi, boyut, konum, döndürme.
  - Butonlar altta, büyük. "Pakete ekle" tam genişlik ve en altta.
- **WhatsApp kuralları:**
  - Statik: 512×512 WebP, ≤100 KB.
  - Hareketli: 512×512 animasyonlu WebP, ≤500 KB, ≤10 sn.
  - Tepsi ikonu: 96×96 PNG, ≤50 KB.
  - Pakette 3–30 çıkartma.
  - Sınırı aşan dosya otomatik olarak kalite ve kare sayısı düşürülerek sığdırılır.
- **ffmpeg.wasm:** video → animasyonlu WebP için. jsDelivr'den **sadece video seçilince** yüklenir. Pages'e konmaz; dosya başına 25 MiB sınırı var.
- **Dışa aktarma:**
  - `.wastickers` zip: çıkartmalar, tepsi ikonu, `author.txt`, `title.txt`. Zip'i küçük bir istemci kodu yazar; kütüphane gerekmez, STORE yöntemi yeter.
  - Tek tek WebP indirme ve `navigator.share()`.
- **Sunucu:**
  - Yeni `sticker_packs` tablosu (iki migration: vps 009, ucretsiz 0009; 006 hazır sorulara, 007 giriş linkine, 008 kayıt linkine gitti).
  - Dosyalar `files` tablosuna `tip=cikartma` ile yazılır; bu tip zaten tanımlı ve ömürsüz.
  - Sınırlar: hesap başına 20 MB, en fazla 5 yayınlanmış paket.
  - Cihazlar arası senkron: paketler hesaba bağlı.
  - Grupla paylaşma: yayınlanan paket diğer hesaplarda görünür ve indirilebilir.
  - Mesajda `tip:'cikartma'` zaten var (iletilebilir listesinde).
- **Normal plan:** en fazla 3 paket, sadece yazı çıkartması. **Sunucuda kontrol edilecek.** Premium/Kral: foto ve video.
- **Paket listesinde** uzun basma menüsü `uzunBas` ile.

#### PWA
- `manifest.webmanifest` ve `sw.js`.
- `build.js` zaten `/sw.js` için cache başlığı yazıyor.
- Uygulama kabuğu önbelleklenir; `/api` önbelleklenmez.

#### Web Push
- VAPID kullanılır. Şifreleme aes128gcm ve WebCrypto ile kütüphanesiz yapılır, çünkü iki versiyonda da çalışmalı.
- Bildirimler:
  - "Testini biri çözdü"
  - "Yeni mesaj" (sessize alınanlar hariç)
  - @bahsetme
- Anahtar üretme betiği yazılır. Anahtarlar ortam değişkeni olur (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`); `.env.example` ve `.dev.vars.example`'a eklenir.
- Gönderim yeri: `sohbet.js` → `mesajSonrasi()` ("ileride bildirimler de buraya" yorumu var) ve test çözme (`testler.js`).

#### Android (`android/`, Capacitor)
- WebView site adresini açar.
- **WhatsApp çıkartma ContentProvider'ı** ile "WhatsApp'a ekle". Web ve iPhone'da bunun yerine `.wastickers` indirme gösterilir.
- **`FLAG_SECURE`:** tek gösterimlik medya ekran görüntüsüne kapalı.
- İstek başlığı `x-naber-uygulama: android`. Sunucu tek gösterimlik foto/videoyu sadece bu başlıkla açıyor (`/api/mesajlar/:id/ac`); sesli tek dinlemelik her yerde açılır. Başlığı WebView eklemeli.
- `RECORD_AUDIO` izni.
- **APK:** GitHub Actions ile derlenir. İndirme adresi `APK_URL` (varsayılan `/indir/naberapp.apk`).
- **Kendini güncelleme (Enes istedi, 2026-12-12: "sürekli apk veremem"):**
  - Arayüz sunucudan gelir; web tarafındaki her değişiklik APK'sız telefona ulaşır. Yeni APK sadece yerel kod (Capacitor eklentisi, izin, FLAG_SECURE vb.) değişince gerekir.
  - Uygulama açılışta sunucudan son sürümü sorar (ör. `GET /api/uygulama/surum` → `{surum_kodu, surum, apk_url, zorunlu}`). Yüklü `versionCode` küçükse "Güncelle" penceresi çıkar.
  - "Güncelle": APK uygulama içinde indirilir, Android kurulum ekranı açılır (`REQUEST_INSTALL_PACKAGES`, FileProvider). Android, kurulum onayını kullanıcıya sordurur; bu atlanamaz.
  - Sürüm bilgisi GitHub Actions derlemesinden gelir; APK imzası her sürümde aynı anahtar olmalı (yoksa üstüne kurulmaz). İmza anahtarı repo sırrı olur, koda yazılmaz.
- **Kumru köprüsü `NaberYerel` (Capacitor eklentisi):** Kumru'nun alarm ve telefon ayarı kartları bunu bekliyor; yoksa tarayıcı yolu (`.ics`, "sadece Android") çalışır. Sözleşme `mimari.md` → Yapay zeka.
  - `alarmKur({saat, dakika, etiket})`: `AlarmClock.ACTION_SET_ALARM` (izin: `com.android.alarm.permission.SET_ALARM`). Kart sadece 24 saat içindeki alarmlar için çağırır.
  - `takvimEkle({baslangic, baslik})`: `Intent.ACTION_INSERT` + `CalendarContract.Events`.
  - `ayarAc({ayar})`: `Settings.ACTION_WIFI_SETTINGS`, `ACTION_BLUETOOTH_SETTINGS`, `ACTION_SOUND_SETTINGS`, `ACTION_DISPLAY_SETTINGS`, `ACTION_APP_NOTIFICATION_SETTINGS`, `ACTION_LOCATION_SOURCE_SETTINGS`, `ACTION_BATTERY_SAVER_SETTINGS`, `ACTION_DATA_ROAMING_SETTINGS`, `ACTION_APPLICATION_DETAILS_SETTINGS`, `ACTION_SETTINGS`.
- `.gitignore`'da android derleme klasörleri zaten var.

## Riskler ve denenmemiş şeyler

- **Gerçek cihaz testi yok.** Riskli noktalar:
  - Android Chrome, iPhone Safari, Firefox ve APK WebView'da mikrofon, MediaRecorder biçimi ve uzun basma.
  - iPhone'da kayıt `audio/mp4` olur; sunucu kabul ediyor ama gerçek cihazda denenmedi.
- **Gerçek Groq ve Gemini ile kısmen denendi (2026-12-12).** Eski modeller kapanmış: `llama-3.3-70b-versatile` ve `gemini-2.5-flash` 404 veriyordu. Varsayılanlar `openai/gpt-oss-120b` (Groq) ve `gemini-flash-latest` oldu. Kumru sohbet ve soru önerme gerçek anahtarla çalıştı. Ses (Whisper/Gemini ses) gerçek anahtarla denenmedi.
  - Gemini'nin `audio/webm` kabul edip etmediği belirsiz; Whisper webm'i kabul eder.
  - Whisper ücretsiz kota sabitleri (`ses.js` → `WHISPER_GUNLUK`) Groq'un o anki sınırlarına göre kontrol edilmeli.
- **D1 kotası.** Yoklama ucuz tasarlandı ama ~30 kişilik grup dışında ölçülmedi. Admin İstatistik kota kullanımını gösteriyor.
- **`speechSynthesis`.** Telefonda Türkçe ses yüklü değilse okuma kötü olur; uygulama bir kez uyarıyor.

## Açık sorular (`iletisim/002-code-rapor.md`, Enes'in cevabı bekleniyor)

1. Tek dinlemelik sesli mesaj için "yukarı kaydır" uygun mu?
2. Bilgisayarda balona sol tıklayınca menü açılması kalsın mı, yoksa sadece sağ tık mı olsun? (Şu an ikisi de açıyor.)
3. Kumru sesli sohbette kayıt üst sınırı şu an plandaki sesli mesaj süresi (1 dk / 2 dk). Daha kısa (ör. 30 sn) olsun mu?

Cevap gelmeden ilgili davranış değiştirilmez.
