# devir/ — Yeni oturum buradan başlasın

Bu klasör, işi başka bir Claude Code oturumuna devretmek için yazıldı. Sırayla oku:

1. **Bu dosya:** kurallar ve ilk yapılacaklar.
2. [`durum.md`](durum.md): ne bitti, ne kaldı, riskler, açık sorular.
3. [`mimari.md`](mimari.md): kod nasıl çalışıyor, nereye ne yazılır.
4. [`calistirma-test.md`](calistirma-test.md): yerelde çalıştırma ve testler.
5. [`ilk-istek.md`](ilk-istek.md): Enes'in ilk verdiği tam proje tanımı. Sonradan değişen kararlar aşağıda.
6. [`testler/`](testler/): uçtan uca API ve arayüz testleri, sahte AI ve GIF sunucuları.

## Proje

- **Uygulama:** "Beni Ne Kadar Tanıyorsun" testleri ve **NaberApp** mesajlaşma. Kullanıcılar ~30 kişilik bir arkadaş grubu.
- **Arayüz:** Türkçe, telefon öncelikli. Karanlık tema, neon yeşil `#C6F432`, altta sabit menü. Tasarım referansı claude.ai artifact `c6d1fc83-f536-4ce4-8604-2f5e668f3c7c`.
- **Repo:** `KARANKOYU/NaberApp`, dal `claude/loving-lovelace-fopgkj`.
- **Kullanıcı:** Enes.
- **İki versiyon, aynı özellikler:**
  - `vps/`: Node + Express + PostgreSQL. Ubuntu 24.04, port **4000**, 0.0.0.0'da dinler. 3000 başka projenin.
  - `ucretsiz/`: Cloudflare Pages + Functions + D1 + Cron Trigger, tamamen ücretsiz.
  - `ortak/`: arayüz (`ortak/public`) ve API çekirdeği (`ortak/sunucu`). İki versiyon da bunları kullanır.

## Kurallar (hepsi Enes'in, pazarlık yok)

### Çalışma şekli
- Her aşamada önce **vps** yapılır ve test edilir, sonra **ucretsiz**.
- Her adım push edilir.
- "Hiçbir özelliği atlama": her özellik iki versiyonda da olacak.
- **iletisim/ kuralı** ([`../iletisim/README.md`](../iletisim/README.md)):
  - Her çalışmaya başlamadan önce `git pull` yap ve `iletisim/` içinde okunmamış `NNN-sohbet-*.md` var mı bak. Varsa uygula.
  - Bitince yaptıklarını, yapamadıklarını ve sorularını yeni bir `NNN-code-*.md` dosyasına yaz, kodla birlikte push et.
  - Eski dosyalar silinmez, değiştirilmez.
  - En yeni talimat, eski tanımdan ve mevcut koddan önce gelir. Emin değilsen tahmin etme, `code` dosyasına soru yaz.
  - Enes'in doğrudan söyledikleri her şeyden önce gelir.

### Commit
- Kimlik:
  ```
  git config user.name "KARANKOYU"
  git config user.email "262628218+KARANKOYU@users.noreply.github.com"
  ```
- **Claude imzası yok.** `Co-Authored-By` ya da `Claude-Session` satırı ekleme. Enes açıkça istedi: "commit i benim ... siz halinle at isnini yazma claude diye".
- PR açma; Enes istemedikçe açılmaz.

### Güvenlik
- Hiçbir anahtar ya da şifre koda yazılmaz.
  - Örnek dosyalar: `vps/.env.example` ve `ucretsiz/.dev.vars.example`.
  - Gerçek `.env` ve `.dev.vars` `.gitignore`'da.
- Tüm AI istekleri sunucuda yapılır. Anahtarlar tarayıcıya hiç gitmez.
- PostgreSQL sorgularında her zaman parametre kullanılır (`$1, $2`). Ortak çekirdekte de böyle.
- Kullanıcı girdisi HTML-escape edilir (istemcide `e()`). Karakter sınırları: isim 30, soru 200, şık 100, mesaj 500.
- Yetki kontrolü ve plan sınırları sunucuda yapılır.
- Şifreler hash'lenir: vps'te bcrypt, CF'de PBKDF2.
- Oturum çerezi HttpOnly; HTTPS'te Secure.
- Admin şifresi kodda yok; ortam değişkeninden gelir.

### Kumru v2 AI
- Uygulamanın yapay zekası "Kumru v2 AI". İronik ve esprili konuşur.
- **Groq, Gemini ya da başka bir servis/model adını asla söylemez.**
- Uygulamayı tanır. Yeni bir özellik eklenince `ortak/sunucu/kumru.js` içindeki `UYGULAMA_BILGISI` de güncellenir.
- Her Kumru ekranının altında "Kumru beyinsizdir ve hata yapabilir." yazar.

### Sonradan alınan kararlar (`ilk-istek.md`'den farklı olanlar)
- **ElevenLabs kaldırıldı.** "Dinle" ve sesli okuma telefonun kendi sesiyle yapılır (`speechSynthesis`, `ortak/public/js/konusma.js`). `ELEVENLABS_API_KEY` artık yok.
- **Sesli ve görüntülü arama yok.** Enes "çok zor" dedi, vazgeçildi.
- **Socket.IO yok.** İki versiyonda da tek uç nokta ile yoklama (`/api/guncellemeler`) kullanılıyor.
- **WhatsApp eksikleri (v2.5):** Enes "whatsapp'tan eksiksiz olacak ve bir avantajı olacak" dedi. Liste `durum.md`'de. Avantajlar:
  - Kumru'nun sohbete çağrılması (`@kumru`) ve okunmamışları özetlemesi;
  - sesli mesajı yazıya çevirme;
  - gizli oy ve "sonuçlar oy verince" anketleri.
- **001 talimatı uygulandı** (`iletisim/001`): sesli mesaj, yazıya çevirme, Kumru sesli sohbet, uzun basma/sağ tık menüsü, plan bazlı günlük haklar.
- **Kullanıcı tercihleri:** doğrudan ve dürüst ol; kısa cevap ver; en basit doğru çözümü söyle; yalakalık yapma. Enes telefondan ve kısa, yazım hatalı yazar; niyeti anlamaya çalış.

## Yeni oturum ilk iş ne yapsın?

1. Depoyu güncelle ve commit kimliğini ayarla:
   ```
   git pull origin claude/loving-lovelace-fopgkj
   git config user.name "KARANKOYU"
   git config user.email "262628218+KARANKOYU@users.noreply.github.com"
   ```
2. `iletisim/` klasörüne bak. En son dosya `002-code-rapor.md`; içinde Enes'e 3 soru var. Daha yeni bir `sohbet` dosyası varsa önce onu uygula.
3. [`calistirma-test.md`](calistirma-test.md)'deki gibi vps'i ve sahte servisleri aç. Testleri bir kez koş; hepsi geçmeli.
4. [`durum.md`](durum.md)'deki "Sıradaki iş" bölümünden devam et.
