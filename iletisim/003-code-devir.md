# 003 — Claude Code: devir klasörü

Enes'in isteği: "bir klasör yap, orada neyin nasıl çalıştığı, ne yapılacağı falan olsun; başka bir oturuma devretmek için."

## Yapılanlar

- `devir/` klasörü eklendi:
  - `README.md`: kurallar (güvenlik, commit kimliği, iletisim kuralı, vps→ucretsiz sırası), sonradan değişen kararlar, yeni oturumun ilk adımları.
  - `mimari.md`: ortak çekirdek ve adaptörler, SQL kuralları (PG + D1), yoklama/senkron, dosyalar, cron, Kumru/yazıya çevirme, istemci kalıpları.
  - `durum.md`: bitenler; sıradaki işler (v2.5 arayüzü uç noktalarıyla, v3 çıkartma/PWA/Push/Android); riskler; açık sorular.
  - `calistirma-test.md`: vps ve ucretsiz'i yerelde açma, sahte AI/GIF servisleri, testlerin nasıl koşulacağı.
  - `ilk-istek.md`: Enes'in ilk proje tanımı, değiştirilmeden. Başına "sonraki kararlar geçerli" notu eklendi.
  - `testler/`: şimdiye kadar geçici klasörde duran uçtan uca testler ve sahte servisler.
    - Yollar taşınabilir yapıldı, çıktılar `.gitignore`'da.
- Testler yeni yerinde vps'te yeniden koşuldu; hepsi geçti: v2api, v2ek, v25, v25b, v001, ui001, ui2.
- `ui2.cjs` (v2 arayüz testi) 001'de değişen silme menüsüne göre güncellendi.
- Kök `README.md`'ye `devir/` linki eklendi.
- Uygulama koduna dokunulmadı.

## Yapılamayanlar

- Yok.

## Sorular

- `002`'deki 3 soru hâlâ cevap bekliyor.
