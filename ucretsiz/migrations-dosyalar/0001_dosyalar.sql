-- Ayrı D1 veritabanı: dosyalar (BLOB). Satır sınırı 2 MB olduğu için dosya başına en fazla ~2 MB.
CREATE TABLE IF NOT EXISTS files (
  id TEXT PRIMARY KEY,
  sahip_id TEXT,
  tip TEXT NOT NULL,
  mime TEXT NOT NULL,
  ad TEXT,
  boyut INTEGER NOT NULL,
  veri BLOB NOT NULL,
  olusturma INTEGER NOT NULL,
  silinme_tarihi INTEGER
);
CREATE INDEX IF NOT EXISTS files_silinme ON files(silinme_tarihi);
CREATE INDEX IF NOT EXISTS files_sahip ON files(sahip_id);
