# Mimari: kod nasıl çalışıyor

## Klasörler

```
ortak/public/            Arayüz. Derleme yok, düz ES modülleri.
  index.html             Tek sayfa. Yönlendirme History API ile.
  css/app.css            Tüm stiller (karanlık/açık tema değişkenleri).
  js/app.js              Giriş: oturum, yönlendirici (route tablosu), alt menü.
  js/api.js              fetch sarmalayıcı. 'x-naber: 1' başlığını ekler, hata → ApiHata.
  js/ui.js               e() (HTML-escape), ikon(), modal(), toast(), hakKart(), uzunBas()...
  js/planlar.js          PLANLAR ve SINIRLAR. Sunucu da bu dosyayı import eder (tek kaynak).
  js/konusma.js          Telefonun sesiyle okuma (speechSynthesis, tr-TR).
  js/kayit.js            Mikrofon izni ve MediaRecorder yardımcıları.
  js/naber/depo.js       IndexedDB (kullanıcı başına ayrı DB) + Cache API (medya).
  js/naber/senkron.js    Yoklama, çevrimdışı gönderim kuyruğu, olaylar.
  js/naber/gorunum.js    Mesaj özeti, süre yazımı gibi ortak görünüm yardımcıları.
  js/sayfalar/*.js       Her sayfa bir modül. export default async function (el, {param, sorgu, ...}); temizlik fonksiyonu döner.
ortak/sunucu/            API çekirdeği. Express'e de Workers'a da bağlı değil.
  index.js               handle(Request, env, ctx) → Response. Rota tablosu, CSRF, oturum.
  oturum.js              Oturum çerezi, admin hesabını hazırlama, kullanıcı adı/şifre doğrulama.
  yardimci.js            hata(), json(), metin() (girdi temizleme + sınır), cerez(), simdi(), GUN...
  sinir.js               Hız sınırı ve günlük haklar (istek_sinir tablosu).
  ses.js                 Ses dosyası kontrolü, yazıya çevirme (Whisper → Gemini yedek), günlük haklar.
  kumru.js               Kumru'nun sistem metni ve UYGULAMA_BILGISI. kimlikTemizle() servis adlarını siler.
  og.js                  /test/:id paylaşım linki için Open Graph etiketleri (WhatsApp önizlemesi).
  temizlik.js            gunlukTemizlik() ve sikGorev() (zamanlanmış mesajlar).
  rotalar/               hesap, testler, dosya, admin, ai, sohbet (NaberApp'in tamamı sohbet.js'de).
vps/
  server.js              Express. /api → handle(). Statik dosyalar ../ortak/public. node-cron.
  db.js                  pg havuzu, db arayüzü, migrations/ klasörünü başlangıçta uygular (gocUygula).
  migrations/NNN_*.sql   PostgreSQL migration'ları.
ucretsiz/
  functions/api/[[yol]].js   Tüm /api/* → handle(). Dosya GET'leri Cloudflare önbelleğinde.
  functions/test/[id].js     /test/:id paylaşım linki (og).
  lib/ortam.js           D1 adaptörü ($n → ?n), PBKDF2 şifre, kota sayacı.
  build.js               ../ortak/public → dist/ kopyalar, _headers yazar.
  cron/                  Ayrı Worker: günlük temizlik + 5 dk'da bir zamanlanmış mesajlar.
  migrations/            Ana D1 (tanima-ana). migrations-dosyalar/: dosya D1'i (tanima-dosyalar).
iletisim/                Claude sohbet ↔ Claude Code yazışmaları (kurallar README'de).
devir/                   Bu devir notları ve testler.
```

## İstek akışı

1. **İstemci:** `api()` ile istek atar. Durum değiştiren her isteğe `x-naber: 1` başlığı eklenir; bu CSRF koruması.
2. **Adaptör:** vps'te Express, ucretsiz'de Pages Function. Gelen isteği Web `Request`'e çevirir ve `handle(request, env, ctx)` çağırır.
3. **`handle`:**
   - CSRF başlığını kontrol eder.
   - Rotayı bulur.
   - `adminHazirla(env)` çalıştırır: ilk admin hesabını ortam değişkeninden oluşturur.
   - Oturumu çözer (`c.user`).
   - İşleyiciyi çağırır.
   - `HttpHata` → `{hata, ...ek}` JSON'u ve durum kodu döner.
4. **İşleyiciye gelen `c`:** `{req, env, db, fdb, url, params, user, ip, guvenli, cerezler, ctx, body()}`.

### `env` sözleşmesi (adaptörler sağlar)

| Alan | İçerik |
|---|---|
| `platform` | `'vps'` ya da `'cloudflare'` |
| `ayar` | Ortam değişkenleri |
| `db` | Ana veritabanı |
| `dosyaDb` | Dosya veritabanı. D1'de ayrı veritabanı, PG'de aynı veritabanı (`files` tablosu, BYTEA) |
| `sifre.hashle/dogrula` | vps: bcrypt, CF: PBKDF2 |
| `istatistik()` | Admin İstatistik için platforma özel bilgi |
| `ikili(v)` | BLOB değerini Uint8Array'e çevirir |

`db` ve `dosyaDb` aynı arayüzü sunar: `all(sql, params)`, `get`, `run` (`{changes}` döner), `batch([{sql, params}])`. batch, PG'de tek transaction, D1'de `db.batch`.

### SQL yazım kuralları (iki veritabanında da çalışsın diye)

- Parametreler her zaman `$1, $2...` ile yazılır. D1 adaptörü bunları `?1, ?2`'ye çevirir. Metin birleştirerek SQL kurma.
- D1'de bir sorguda en fazla 100 parametre olabilir. Uzun `IN (...)` listeleri parçalanır (`parcala(dizi, 80)`).
- Kullanılabilenler: `ON CONFLICT ... DO UPDATE`, `RETURNING`, `CASE`, `COALESCE`.
- Kullanılmayanlar: `GREATEST/LEAST`, `ILIKE`, PG'ye özel tipler, dizi fonksiyonları.
- SQLite'ta `INSERT ... SELECT ... ON CONFLICT` için SELECT'e `WHERE 1 = 1` eklenmeli (ayrıştırma belirsizliği).
- Zamanlar milisaniye cinsinden sayı (`BIGINT` / `INTEGER`). `simdi()` = `Date.now()`.
- Boolean alanlar 0/1 tamsayı.
- **Yeni tablo/kolon eklerken iki migration yazılır:**
  - `vps/migrations/00N_ad.sql`: PG; `IF NOT EXISTS` kullan.
  - `ucretsiz/migrations/000N_ad.sql`: SQLite; `ALTER TABLE ... ADD COLUMN` ile `IF NOT EXISTS` yok.
  - vps migration'ları sunucu başlarken kendiliğinden uygulanır (`_migrations` tablosu).
  - D1'de `npm run db:yerel` (yerel) ya da `npm run db:uzak` (canlı) ile uygulanır.

### Tablolar

`users`, `sessions`, `preset_questions`, `tests`, `questions`, `attempts`, `attempt_answers`, `attempt_reactions`, `reports`, `istek_sinir`, `files`, `chats`, `chat_members`, `messages`, `message_reactions`, `message_hidden`, `tek_goruntuleme`, `polls`, `poll_votes`, `friends`, `friend_requests`, `group_invites`, `blocks`, `saved_gifs`, `notes`, `sayac`, `message_stars`, `planli_mesajlar`, `durumlar`, `durum_goruntuleme`.

Ayrıntılar `vps/migrations/*.sql` içinde. v3'te `sticker_packs` eklenecek.

## Oturum ve yetki

- **Çerez:** `oturum` (HttpOnly, SameSite=Lax; HTTPS'te Secure), 30 gün geçerli.
- **Saklama:** veritabanında token'ın kendisi değil, `HMAC(SESSION_SECRET, token)` tutulur.
- **Yetki yardımcıları:** `girisGerekli(c)` ve `adminGerekli(c)`. Sohbet erişimi `uyelik(c, chatId)` ile kontrol edilir.
- **Giriş linki (tek kullanımlık):** admin `POST /api/admin/kullanicilar/:id/giris-linki` → `{token, bitis}`; istemci `/g/<token>` linkini yapar. 3 gün geçerli, kullanıcı başına tek link (yenisi eskisini siler). Yönetici ve askıdaki hesaba verilmez.
  - `giris_linkleri` tablosu (migration 007/0007): `id = HMAC(SESSION_SECRET, 'giris-linki:' + token)`, token saklanmaz.
  - `GET /api/giris-linki/:token` kime ait olduğunu söyler, linki harcamaz (WhatsApp önizlemesi linki yakmasın). `POST` `DELETE ... RETURNING` ile atomik harcar ve oturum açar; cihazda başka hesap açıksa onun oturumu silinir.
  - Sadece geçersiz denemeler sayılır: IP başına 15 dakikada 30 (`glink:<ip>`).
  - Sayfa `sayfalar/girisLinki.js`: "… olarak giriş yapılsın mı?" onayı. Başka hesaptan geçilirse eski hesabın cihazdaki deposu silinir, sonra tam yenileme.
- **Kayıt linki:** arkadaşlar kendi hesabını açar (Normal plan), admin istediği an kapatır. Aynı anda tek açık link olur.
  - Admin: `GET/POST/DELETE /api/admin/kayit-linki` (POST `{sinir: 1-100 | null}` yeni link açar, eskisini kapatır; DELETE kapatır). Panelde Kullanıcılar sekmesinin üstünde kart.
  - `kayit_linkleri` tablosu (migration 008/0008). Token düz saklanır: var olan hesaba girmez, sadece yeni hesap açtırır; admin linki tekrar kopyalayabilsin diye. `users.kayit_link_id` hangi linkle gelindiğini tutar (listede "linkle katıldı").
  - Kişi: `/k/<24 harf>` → `sayfalar/kayitLinki.js` formu → `POST /api/kayit-linki/:token`. Yer `UPDATE ... WHERE kullanilan < sinir RETURNING` ile atomik ayrılır; hesap açılamazsa geri verilir. Hesap `hesapOlustur()` ile açılır (admin paneliyle aynı fonksiyon).
  - Sınırlar: geçersiz link denemeleri giriş linkiyle ortak (`glink:<ip>`); aynı IP'den saatte en fazla 20 yeni hesap (`kayit:<ip>`, sadece başarılı kayıtlar sayılır).
- **Admin şifresi:** her girişte `ADMIN_PASSWORD` ile karşılaştırılır (`adminSifresiMi`). Değişkeni değiştirmek şifreyi değiştirir.
- **Planlar** (`normal` / `premium` / `kral`) admin panelinden atanır, ödeme sistemi yok. Sınırlar `planlar.js`'te, kontrol sunucuda yapılır.
  - `hata(403, ..., {premium:true})` istemcide "Bu özellik Premium" kartını açar.
  - Günlük hak dolunca `429 {hak:true}` döner; istemci `hakKart()` gösterir.

## NaberApp senkronu (yoklama)

- **Tek uç nokta:** `GET /api/guncellemeler?son=T&acik=<sohbetId>`.
- **Değişiklik izi:**
  - Her değişiklik `degisim(chatId, t)` ile hem `chats.guncelleme`'yi hem de tek satırlık `sayac('degisim')`'i günceller.
  - Kullanıcıya özel değişiklikler (istek, davet, benden sil, sabitle, arşiv) `users.sohbet_surum`'u günceller (`kisiDegisim`).
- **Ucuz cevap:** hiçbir şey değişmediyse sunucu sadece sayaç satırını okuyup döner. Bu, D1'in ücretsiz kotası için önemli.
- **İmleç:** 5 sn geride verilir; istemci mesajları id ile tekilleştirir.
- **Aralıklar** (`senkron.js`): açık sohbet 4 sn, NaberApp listesi 15 sn, diğer sayfalar 60 sn. Sekme gizliyken durur.
- **Ek bilgiler:** yanıt "yazıyor…" (`chat_members.yaziyor`) ve durum bilgisini de taşıyabilir.
- **Çevrimdışı kuyruk:**
  - `gonder()` mesajı önce yerel depoya geçici olarak yazar ve kuyruğa ekler. `isGonder()` sırayla gönderir.
  - `istemci_id` sayesinde aynı mesaj iki kez gönderilse bile sunucu tekrarı tanır (`tekrar:true`).
- **Yerel depo** (`depo.js`): her hesabın kendi IndexedDB'si var. Medya Cache API'de durur; sınır 100/250/500/1024 MB, varsayılan 500.
  - Sunucudaki dosyalar 30 günde silinir. Mesaj kaydı kalır; yerelde yoksa "artık bu cihazda yok" gösterilir.

## Dosyalar

- **Yükleme:** `POST /api/dosya?tip=<gorsel|dosya|ses|tek|kapak|...>`, gövde ham bayt.
- **Tür kontrolü:** sunucu türü sihirli baytlardan tespit eder (`turBul`) ve en fazla ~2 MB kabul eder. Ses dosyasında video/webm de audio/* sayılır.
- **Ömür:** mesaj dosyaları 30 gün (`silinme_tarihi`), yetim yüklemeler 1 gün. Profil fotoğrafı kalıcı.
- **Önbellek:** CF'de `GET /api/dosya/:id` Cloudflare önbelleğinden döner (`x-onbellek: 1` olanlar).
- **Görseller:** istemcide 1600 px WebP 0.8'e sıkıştırılır.

## Zamanlanmış görevler

| Görev | vps (node-cron) | ucretsiz (cron Worker) |
|---|---|---|
| `gunlukTemizlik` | 03:00 UTC | `0 3 * * *` |
| `sikGorev` | dakikada bir | `*/5 * * * *` |

- `gunlukTemizlik`: süresi dolan testler, dosyalar, oturumlar, giriş linkleri ve sayaçlar; kaybolan mesajlar; 30 günlük anketler.
- `sikGorev`: zamanı gelen zamanlanmış mesajlar.
- Zamanlanmış mesajlar `/api/guncellemeler` yoklamasında da gönderilir, yani cron gecikse de mesaj kaçmaz.
- Pages Functions'ta cron yok. Bu yüzden `ucretsiz/cron/` aynı D1'lere bağlı ayrı bir Worker.

## Yapay zeka (Kumru v2 AI)

- **`rotalar/ai.js` → `llmIstek()` / `llm()`:** OpenAI uyumlu uçlar; hata ya da 429 olursa sıradaki servise geçer.
  - Sıra (yazı): `GROQ_MODEL` (gpt-oss-120b) → `GROQ_YEDEK_MODEL` (gpt-oss-20b) → Gemini (`GEMINI_MODEL`, flash-lite) → `GROQ_GORSEL_MODEL` (qwen3.8-27b). Groq ücretsizde her modelin ayrı 8000 token/dk sınırı var.
  - Araçlar sadece gpt-oss modellerine verilir. Gemini bazen aracı çağırmadan "yapıyorum" diyor, qwen aracı düz yazı olarak döküyor. Araçsız servislerde sistem metnine `ARACSIZ_NOT` eklenir ("şu an yapamıyorum de").
  - Fotoğraf son mesajdaysa `gorsel:true` (qwen → Gemini, araç yok). Daha önceki bir mesajdaysa `gorsel:'arac'`: araçlı modellere fotoğrafsız gider (`ESKI_FOTO_NOT`), araçsız yedeklere fotoğraflı.
  - Model aracı çağırmadan iş yapıyormuş gibi konuşursa (`SAHTE_EYLEM`) sıradaki araçlı modele bir kez daha sorulur.
  - Anahtar yoksa özellik gizlenir: `ozellikler(env).kumru` false olur.
- **Kılavuz (`kumru.js`):** `UYGULAMA_BILGISI` boş satırlarla bölümlere ayrılır (hesap, test, plan, sohbet, mesaj, gizlilik, kumru, cikartma). `kumruSistem(u, { soru })` her istekte giriş + kısa özellik listesi + `bolumSec(soru)`'nun seçtiği bölümleri koyar. Soru yoksa (öneri, yorum, özet) bölüm gitmez. Bütün kılavuz ~4600 token tutuyordu; şimdi sohbet ~1600, uygulama sorusu ~2000-2900.
  - Yeni bölüm başlığı eklenirse `BOLUM_ADI`'na ve `ANAHTARLAR`'a da ekle; bilinmeyen başlık açılışta hata verir.
- **Araçlar (`ARACLAR`, hepsi onay kartı):** `mesaj_zamanla`, `uygulama_ayari` (tema/yazı boyutu), `sayfa_ac` (`SAYFALAR`), `sessize_al`, `alarm_kur`, `telefon_ayari_ac` (`TELEFON_AYARLARI`), `soru_sor` (2-4 düğmeli soru). `eylemler()` çağrıları kartlara çevirir, geçersizleri atar. Cevap `{ cevap, eylemler: [...] }`.
  - İstemci (`sayfalar/kumru.js`): kartlar `eylemKart()`; onaylanınca tarayıcıda yapılır (tema, yazı boyutu, sayfa, `PUT .../sessiz`, `POST .../mesajlar` + `zaman`). Alarm tarayıcıda `.ics` indirir. Geçmiş gönderilirken kartlar `eylemOzeti()` ile kısa cümle olarak eklenir.
  - Android köprüsü (henüz yok, sözleşme): `window.Capacitor.Plugins.NaberYerel` → `alarmKur({saat, dakika, etiket})` (24 saat içi), `takvimEkle({baslangic, baslik})`, `ayarAc({ayar})` (`wifi`, `bluetooth`, `ses`, `ekran`, `bildirim`, `konum`, `pil`, `mobil_veri`, `uygulama`, `genel`). Köprü varsa kartlar onu kullanır.
- **Hız sınırı:** `kumruSiniri(c)`, kullanıcı başına dakikada 10.
- **Uçlar:**
  - `/api/ai/soru-oner`: test sorusu önerir.
  - `/api/ai/yorum`: sonuç yorumu yazar.
  - `/api/ai/sohbet`: soru-cevap. `mod:'sesli'` olunca cevap kısa olur.
  - `/api/ai/sesli`: ham ses → yazı, günlük `kumruSes` hakkı harcar.
- **Sohbet içinde:**
  - `@kumru` yazılınca Kumru `tip:'kumru'` mesajıyla cevap verir (arka planda, `kumruCevapla`).
  - `POST /api/sohbetler/:id/ozet` okunmamışları özetler.
- **Yazıya çevirme** (`ses.js` → `yaziyaCevir`):
  - Önce Groq Whisper: `whisper-large-v3-turbo`, dil `tr`, multipart.
  - Hata ya da günlük kota (2000 istek, 28 800 sn) dolarsa Gemini `generateContent` (inline base64) kullanılır.
  - Kullanım `istek_sinir` tablosunda `whisper:*` anahtarlarıyla sayılır ve admin İstatistik'te görünür.
- **Günlük haklar** (`planlar.js`: `ceviri`, `kumruSes`):
  - Kayıt: `istek_sinir` tablosu, anahtar `gun:<ad>:<gün>`. Günler Türkiye saatine göre.
  - Fonksiyonlar: `hakKontrol(c, tur)` ve `hakHarca(c, tur)`.
  - Bir mesajın çevirisi `messages.ceviri`'de saklanır; tekrar görmek hak harcamaz.
- **Sesli okuma:** sunucu yok, telefonun sesi (`konusma.js`). Türkçe ses yoksa bir kez uyarı gösterir.
- **Kimlik:** `kumru.js` → `kimlikTemizle()` cevaplardan Groq/Gemini/Llama gibi adları siler. Sistem metni de bunu yasaklar.

## İstemci kalıpları

- **Sayfa yapısı:** her sayfa `export default async function (el, { param, sorgu })` ile çizer. Ayrılırken çağrılacak bir temizlik fonksiyonu döner (zamanlayıcılar, ses, kayıt, abonelikler).
- **Yeni sayfa:** `app.js` içindeki `sayfalar` ve route tablosuna eklenir.
- **HTML:** şablon metinlerle yazılır. **Her kullanıcı verisi `e()` ile kaçırılır.**
- **Uzun basma / sağ tık menüsü:** `uzunBas(kok, secici, fn)` (`ui.js`).
  - Dokunmatikte 400 ms basılı tutma; 10 px kayma iptal eder. Fare/kalemde sağ tık.
  - Basılı tutma sonrası parmak kalkınca oluşan click 500 ms yutulur; menü hemen kapanmasın diye.
  - `input`, `textarea` ve `[data-uzun-haric]` içinde telefonun kendi menüsü açılır.
  - Kullanıldığı yerler: mesajlar (`sohbet.js`), sohbet listesi (`naberapp.js`), skor tablosu satırları (`test.js`).
- **Plan kartları:** `hakKart(veri)` plana göre metin yazar: normal → Premium'u, premium → Kral'ı önerir, kral → öneri yok.
- **Kumru metni:** yeni özellik eklendiğinde `kumru.js` → `UYGULAMA_BILGISI`'nde ilgili bölüme 1-2 satır ekle, `OZELLIK_LISTESI`'ne adını yaz, gerekiyorsa `ANAHTARLAR`'a anahtar kelime ekle. Kumru'nun bildiği tek kaynak orası.
- **Yazı boyutu:** `ui.js` → `yaziBoyutuUygula()`; `<html data-yazi>` ve CSS `--mesaj-yazi`. `index.html` açılışta localStorage'dan uygular.
- **Bilgisayar düzeni (≥1000 px, WhatsApp Web gibi):** `app.js` → `masaustu` (matchMedia) ve `IKI_PANEL` (naberapp, sohbet, sohbetBilgi, yeniGrup, notlar, kumru).
  - Bu sayfalarda `body.iki-panel`: sohbet listesi (`naberapp.js`, `yan: true`) soldaki `#yan` paneline bir kez kurulur ve sayfa değişince silinmez; sayfa sağda `#app`'e çizilir. `/naberapp` sağda "bir sohbet seç" paneli gösterir.
  - Liste panel modunda sekme değiştirirken geçmişe yazmaz; yönlendirici `#yan.yanApi.rota({ sekme, aktif })` ile açık sohbeti (vurgu) ve sekmeyi bildirir. Sohbet açılınca liste "Sohbetler"e döner.
  - Alt menü sol kenarda dikey menü olur (`#altmenu`, yazılar gizli, `title` ipucu). Diğer sayfalar ortada en fazla 760 px.
  - Ekran genişliği eşiği geçince `yukle()` baştan çizer. Test: `devir/testler/masaustu.cjs`.
- **Açılır menü:** `acilirMenu(capa, ogeler, { yukari })`. `yukari: true` düğmenin üstünde açılır ve ekrandan taşmaz (ataç menüsü: `sohbet.js`, `kumru.js`). Öğe alanları: `ad`, `ikon` ya da `ikonHtml`, `renk`, `href` ya da `fn`, `tehlike`; `{ not }` tıklanmayan açıklama satırıdır.
