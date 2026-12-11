-- v2: NaberApp (mesajlaşma), arkadaşlık, gruplar, anketler, tepkiler, notlar, kaydedilen GIF'ler
ALTER TABLE users ADD COLUMN sohbet_surum INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS chats (
  id TEXT PRIMARY KEY,
  tip TEXT NOT NULL,                 -- genel | grup | birebir | kendime
  ad TEXT,
  foto_id TEXT,
  olusturan_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  birebir_anahtar TEXT UNIQUE,
  sureli_sn INTEGER NOT NULL DEFAULT 0,
  sabit_mesaj_id INTEGER,
  olusturma INTEGER NOT NULL,
  guncelleme INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS chat_members (
  chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rol TEXT NOT NULL DEFAULT 'uye',   -- baskan | yardimci | uye
  sessiz_bitis INTEGER NOT NULL DEFAULT 0,
  son_okunan_id INTEGER NOT NULL DEFAULT 0,
  katilma INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (chat_id, user_id)
);
CREATE INDEX IF NOT EXISTS chat_members_user ON chat_members(user_id);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  gonderen_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  tip TEXT NOT NULL,                 -- metin | gif | cikartma | gorsel | dosya | tek | anket | sistem
  metin TEXT,
  url TEXT,
  dosya_id TEXT,
  dosya_ad TEXT,
  dosya_boyut INTEGER,
  dosya_mime TEXT,
  yanit_id INTEGER,
  duzenlendi INTEGER NOT NULL DEFAULT 0,
  silindi_tarihi INTEGER,
  temizlendi INTEGER NOT NULL DEFAULT 0,
  sikayetli INTEGER NOT NULL DEFAULT 0,
  bitis INTEGER,                      -- kaybolan mesaj / anket süresi
  istemci_id TEXT,                   -- çevrimdışı kuyruktan tekrar gönderimde çift kaydı önler
  olusturma INTEGER NOT NULL,
  guncelleme INTEGER NOT NULL
);
-- Az sayıda indeks: her indeks yazma maliyetini artırır (D1 ücretsiz kotası)
CREATE INDEX IF NOT EXISTS messages_chat_id ON messages(chat_id, id);              -- geçmiş (olusturma sırası = id sırası)
CREATE INDEX IF NOT EXISTS messages_chat_guncelleme ON messages(chat_id, guncelleme); -- yoklama / senkron
CREATE INDEX IF NOT EXISTS messages_silindi ON messages(silindi_tarihi) WHERE silindi_tarihi IS NOT NULL;
CREATE INDEX IF NOT EXISTS messages_bitis ON messages(bitis) WHERE bitis IS NOT NULL;

CREATE TABLE IF NOT EXISTS message_reactions (
  message_id INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL,
  PRIMARY KEY (message_id, user_id)
);

CREATE TABLE IF NOT EXISTS message_hidden (
  message_id INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  olusturma INTEGER NOT NULL,
  PRIMARY KEY (message_id, user_id)
);
CREATE INDEX IF NOT EXISTS message_hidden_user ON message_hidden(user_id, olusturma);

CREATE TABLE IF NOT EXISTS tek_goruntuleme (
  message_id INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  acildi INTEGER NOT NULL,
  PRIMARY KEY (message_id, user_id)
);

CREATE TABLE IF NOT EXISTS polls (
  message_id INTEGER PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,
  soru TEXT NOT NULL,
  secenekler_json TEXT NOT NULL,
  coklu_secim INTEGER NOT NULL DEFAULT 0,
  bitis INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS polls_bitis ON polls(bitis);

CREATE TABLE IF NOT EXISTS poll_votes (
  message_id INTEGER NOT NULL REFERENCES polls(message_id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  secenek_index INTEGER NOT NULL,
  PRIMARY KEY (message_id, user_id, secenek_index)
);

CREATE TABLE IF NOT EXISTS friends (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  arkadas_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  olusturma INTEGER NOT NULL,
  PRIMARY KEY (user_id, arkadas_id)
);

CREATE TABLE IF NOT EXISTS friend_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  gonderen_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  alici_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  durum TEXT NOT NULL DEFAULT 'bekliyor',
  olusturma INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS friend_requests_alici ON friend_requests(alici_id, durum);
CREATE INDEX IF NOT EXISTS friend_requests_gonderen ON friend_requests(gonderen_id, durum);

CREATE TABLE IF NOT EXISTS group_invites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  davet_eden_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  davetli_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  durum TEXT NOT NULL DEFAULT 'bekliyor',
  olusturma INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS group_invites_davetli ON group_invites(davetli_id, durum);

CREATE TABLE IF NOT EXISTS blocks (
  engelleyen_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  engellenen_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  olusturma INTEGER NOT NULL,
  PRIMARY KEY (engelleyen_id, engellenen_id)
);

CREATE TABLE IF NOT EXISTS saved_gifs (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  gif_url TEXT NOT NULL,
  olusturma INTEGER NOT NULL,
  PRIMARY KEY (user_id, gif_url)
);

CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  baslik TEXT NOT NULL,
  metin TEXT NOT NULL DEFAULT '',
  sabit INTEGER NOT NULL DEFAULT 0,
  olusturma INTEGER NOT NULL,
  guncelleme INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS notes_user ON notes(user_id, guncelleme);

-- Tek satırlık genel değişim sayacı: hiçbir şey değişmediyse yoklama 1 satır okuyup döner
CREATE TABLE IF NOT EXISTS sayac (
  ad TEXT PRIMARY KEY,
  deger INTEGER NOT NULL DEFAULT 0
);
INSERT INTO sayac (ad, deger) VALUES ('degisim', 0) ON CONFLICT (ad) DO NOTHING;

-- Genel sohbet: herkes üye (geçmişi herkes görür)
INSERT INTO chats (id, tip, ad, olusturma, guncelleme)
VALUES ('genel', 'genel', 'Genel sohbet', CAST(strftime('%s','now') AS INTEGER) * 1000, CAST(strftime('%s','now') AS INTEGER) * 1000)
ON CONFLICT (id) DO NOTHING;
INSERT INTO chat_members (chat_id, user_id, rol, katilma)
SELECT 'genel', id, 'uye', 0 FROM users WHERE 1 = 1 -- WHERE: SQLite'ta INSERT…SELECT…ON CONFLICT için gerekli
ON CONFLICT DO NOTHING;
