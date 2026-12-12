-- Kayıt linki: yönetici paylaşır, linke basan kişi kendi hesabını açar. Yönetici istediği an kapatır.
-- Token düz saklanır: sadece yeni hesap açtırır (var olan hesaba girmez) ve yönetici linki tekrar kopyalayabilsin.
CREATE TABLE IF NOT EXISTS kayit_linkleri (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL UNIQUE,
  olusturan_id TEXT,
  sinir INTEGER,
  kullanilan INTEGER NOT NULL DEFAULT 0,
  acik INTEGER NOT NULL DEFAULT 1,
  olusturma INTEGER NOT NULL
);
-- Hesap hangi kayıt linkiyle açıldı (yönetici listede görür)
ALTER TABLE users ADD COLUMN kayit_link_id TEXT;
