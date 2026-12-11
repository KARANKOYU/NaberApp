-- v2.5: WhatsApp'ta olup eksik kalanlar + NaberApp'e özel avantajlar
-- Anket: gizli oy (kim neye oy verdi görünmez), sonuçlar oy verince görünür
ALTER TABLE polls ADD COLUMN anonim INTEGER NOT NULL DEFAULT 0;
ALTER TABLE polls ADD COLUMN sonuc_gizli INTEGER NOT NULL DEFAULT 0;

-- Mesaj: iletildi etiketi, sesli mesaj süresi (sn)
ALTER TABLE messages ADD COLUMN iletildi INTEGER NOT NULL DEFAULT 0;
ALTER TABLE messages ADD COLUMN sure INTEGER;

-- İletilen mesajlar aynı dosyayı paylaşır: silmeden önce başka mesajda kullanılıyor mu bakılır
CREATE INDEX IF NOT EXISTS messages_dosya ON messages(dosya_id) WHERE dosya_id IS NOT NULL;

-- Profil fotoğrafı ve "hakkımda"
ALTER TABLE users ADD COLUMN foto_id TEXT;
ALTER TABLE users ADD COLUMN hakkinda TEXT;

-- Grup açıklaması ve davet linki
ALTER TABLE chats ADD COLUMN aciklama TEXT;
ALTER TABLE chats ADD COLUMN davet_kodu TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS chats_davet_kodu ON chats(davet_kodu) WHERE davet_kodu IS NOT NULL;

-- Kişiye özel sohbet ayarları: listede sabitleme (zaman), arşiv, "yazıyor…" (zaman)
ALTER TABLE chat_members ADD COLUMN sabit INTEGER NOT NULL DEFAULT 0;
ALTER TABLE chat_members ADD COLUMN arsiv INTEGER NOT NULL DEFAULT 0;
ALTER TABLE chat_members ADD COLUMN yaziyor INTEGER NOT NULL DEFAULT 0;

-- Yıldızlı mesajlar
CREATE TABLE IF NOT EXISTS message_stars (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message_id INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  olusturma INTEGER NOT NULL,
  PRIMARY KEY (user_id, message_id)
);

-- Zamanlanmış mesajlar (zamanı gelince normal mesaja dönüşür)
CREATE TABLE IF NOT EXISTS planli_mesajlar (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  gonderen_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  govde_json TEXT NOT NULL,
  zaman INTEGER NOT NULL,
  olusturma INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS planli_mesajlar_zaman ON planli_mesajlar(zaman);
CREATE INDEX IF NOT EXISTS planli_mesajlar_gonderen ON planli_mesajlar(gonderen_id, chat_id);

-- Durum (24 saatlik hikâye; sadece arkadaşlar görür)
CREATE TABLE IF NOT EXISTS durumlar (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tip TEXT NOT NULL,                 -- metin | gorsel
  metin TEXT,
  renk TEXT,
  dosya_id TEXT,
  olusturma INTEGER NOT NULL,
  bitis INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS durumlar_user ON durumlar(user_id, bitis);
CREATE INDEX IF NOT EXISTS durumlar_bitis ON durumlar(bitis);

CREATE TABLE IF NOT EXISTS durum_goruntuleme (
  durum_id TEXT NOT NULL REFERENCES durumlar(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  zaman INTEGER NOT NULL,
  PRIMARY KEY (durum_id, user_id)
);
