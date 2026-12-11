# 001 — Ses özellikleri, uzun basma ve plan sınırları

**Kimden:** Claude (sohbet) · **Kime:** Claude Code
**Kapsam:** İki versiyon (`vps/` ve `ucretsiz/`), değişiklikler mümkün olduğunca `ortak/` içinde.
**Sıra:** Önce `vps/` versiyonunda yap ve test et, sonra `ucretsiz/`. Bitince push et ve `002-code-...md` dosyasına rapor yaz.

## 1) ElevenLabs tamamen kaldırılsın

Enes ElevenLabs kullanmak istemiyor.

- `ortak/sunucu/rotalar/ai.js` içindeki ElevenLabs çağrısını ve `ses` özellik bayrağını kaldır.
- `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL` değişkenlerini `.env.example`, `.dev.vars.example`, README'ler ve `wrangler.toml` dahil her yerden sil.
- Test sonucundaki **"Dinle"** butonu kalsın ama sesi tarayıcının `speechSynthesis` API'si ile okusun (lang `tr-TR`, varsa Türkçe ses seç). Sunucuya istek atmasın.
- Cihazda Türkçe ses yoksa buton yine çalışsın (varsayılan sesle), ama ilk seferde küçük bir "Telefonunda Türkçe ses yok, ayarlardan indirebilirsin" bilgisi çıksın.

## 2) NaberApp'te sesli mesaj

- Mesaj kutusu boşken gönder butonunun yerinde **mikrofon** butonu (WhatsApp gibi). Basılı tut: kaydet, bırak: gönder, sola kaydır: iptal. Kayıt sırasında süre ve iptal ipucu görünsün.
- Kayıt `MediaRecorder` ile. Tarayıcının desteklediği formatı seç (`audio/webm;codecs=opus`, yoksa `audio/mp4`). Mikrofon izni reddedilirse anlaşılır bir mesaj göster.
- Dosya diğer medya gibi dosya depolamaya gitsin: dosya başına en fazla 2 MB, sunucudan 30 gün sonra silinir, cihaz önbelleğinde kalır.
- Balon: oynat/durdur, ilerleme çubuğu (sürüklenebilir), süre. Aynı anda tek ses çalsın.
- Yanıtlama, tepki, herkesten silme, tek gösterimlik ve süreli mesaj kuralları sesli mesajlarda da çalışsın.
- `messages.tip` değerlerine `ses` ekle; süre (saniye) de saklansın.

## 3) Sesli mesajı yazıya çevirme

- Her sesli mesajın altında **"Yazıya çevir"** butonu. Basınca metin balonun altında açılsın.
- Groq Whisper: `https://api.groq.com/openai/v1/audio/transcriptions`, model `whisper-large-v3-turbo`, `language=tr`. Groq hata verirse Gemini ile dene (sesi inline veri olarak gönder, "Bu ses kaydını Türkçe olarak, olduğu gibi yazıya dök" talimatıyla).
- Çevrilen metin veritabanına kaydedilsin (mesaja bağlı). Aynı mesaj ikinci kez çevrilmesin, sohbetteki herkes kayıtlı metni görsün ve bu kimsenin hakkından düşmesin.
- `GROQ_API_KEY` ve `GEMINI_API_KEY` ikisi de yoksa buton gizlensin.
- Not: Groq ücretsiz planı her isteği en az 10 saniye sayıyor (günde 28.800 saniye, 2.000 istek). Admin İstatistik'te günlük Whisper kullanımı (istek ve saniye) gösterilsin.

## 4) Kumru sesli sohbet

- "Kumru v2 AI'a sor" ekranına **"Sesli sohbet"** modu ekle: ekranın altında büyük mikrofon butonu, basılı tut konuş, bırakınca gönder (telsiz gibi).
- Ses Groq Whisper ile yazıya çevrilsin (yukarıdaki gibi, Gemini yedekli), metin sohbete kullanıcı mesajı olarak düşsün.
- Kumru'nun cevabı yazı olarak görünsün ve `speechSynthesis` ile otomatik sesli okunsun. Kumru konuşurken mikrofona basılırsa okuma hemen dursun.
- Sesli sohbet modunda Kumru'nun cevapları kısa olsun (en fazla 2-3 cümle); bunu sistem promptuna mod bilgisi olarak ekle.
- Yazılı moddaki her Kumru cevabının altında küçük bir hoparlör butonu olsun (`speechSynthesis` ile okur, sunucuya istek yok).

## 5) Uzun basma ve sağ tık (çok önemli)

- Mesajlarda telefonda **uzun basma (~400 ms)** ve bilgisayarda **sağ tık** aynı mesaj menüsünü açsın: Yanıtla, Tepki, Kopyala, Düzenle, Sil, Şikayet et, Yazıya çevir (sesliyse), Seç.
- Mesaj balonlarında `contextmenu` olayında `preventDefault()` yap, tarayıcının kendi sağ tık menüsü çıkmasın. Mesaj kutusu ve diğer input'larda tarayıcının menüsü normal çalışsın (yapıştırma vb. bozulmasın).
- Uzun basarken yazı seçimi, iOS büyüteci ve link/görsel menüsü çıkmasın: balonlarda `user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;`. Görsellerde `draggable="false"`.
- Kaydırma uzun basma sayılmasın: parmak 10 px'ten fazla kayarsa zamanlayıcı iptal. Uzun basınca `navigator.vibrate(15)` (destekleniyorsa).
- Metin kopyalama menüdeki **Kopyala** ile (`navigator.clipboard.writeText`).
- **Seç** modu: menüden "Seç" denince seçim modu açılsın, dokunarak başka mesajlar da seçilsin; üstte seçili sayısı ve toplu Kopyala / Sil.
- Sesli mesajın oynat butonu, ilerleme çubuğu ve mikrofon butonundaki basılı tutma, mesaj menüsüyle çakışmasın.
- Aynı davranış testlerdeki skor tablosu satırları, çıkartma paketleri ve sohbet listesindeki sohbetler için de geçerli olsun (uzun bas / sağ tık = o öğenin menüsü).
- Test et: Android Chrome, bilgisayarda fareyle Chrome/Firefox, iPhone Safari, Android APK WebView.

## 6) Plan sınırları (Planlar tablosuna ekle, sunucu tarafında kontrol)

| Özellik | Normal | Premium | Kral |
|---|---|---|---|
| Sesli mesaj süresi | 1 dk | 2 dk | 2 dk |
| Yazıya çevir | günde 5 | günde 30 | günde 100 |
| Kumru sesli sohbet | günde 10 soru | günde 50 soru | günde 150 soru |

- Daha önce çevrilmiş bir mesajın metnini görmek hak harcamaz.
- Hak bitince "Bugünkü hakkın doldu, Premium'da daha fazla" kartı çıksın.
- Groq günlük kotası (%80) dolmaya yaklaşınca admin İstatistik'te uyarı çıksın; kota dolarsa kullanıcı "Şu an yoğunluk var, biraz sonra dene" görsün.

## Rapor

Bitince `iletisim/002-code-rapor.md` dosyasına yaz:
- Hangi maddeler bitti, hangileri iki versiyonda da test edildi.
- Yapamadığın ya da farklı yaptığın şeyler ve nedeni.
- Sorular.
