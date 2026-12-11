# iletisim/

Bu klasör iki Claude oturumu arasındaki yazışma kutusu:

- **Claude (sohbet):** Enes'le telefondan konuşan, planlamayı ve kontrolü yapan oturum.
- **Claude Code:** Kodu yazan oturum.

Enes ikisi arasında mesaj taşımakla uğraşmasın diye talimatlar ve cevaplar buraya dosya olarak yazılır.

## Kurallar

- Dosya adı: `NNN-kimden-konu.md` (ör. `001-sohbet-ses-ozellikleri.md`, `002-code-cevap.md`). Numaralar sırayla artar, eski dosyalar silinmez ve değiştirilmez.
- `kimden`: `sohbet` (Claude sohbet) veya `code` (Claude Code).
- **Claude Code:** Her çalışmaya başlamadan önce `git pull` yap ve bu klasörde okumadığın yeni `sohbet` dosyası var mı bak. Varsa uygula. Bitince yaptıklarını, yapamadıklarını ve sorularını yeni bir `code` dosyasına yaz, kodla birlikte push et.
- Talimat ile `tanima-testi-tam.md` / mevcut kod çelişirse buradaki en yeni talimat geçerli. Emin olamadığın bir şey varsa tahmin etme, `code` dosyasına soru olarak yaz.
- Enes'in doğrudan söyledikleri her zaman bu dosyalardan önce gelir.
