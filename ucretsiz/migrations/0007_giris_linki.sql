-- Tek kullanımlık giriş linki: yönetici oluşturur, kişi linke basıp onaylayınca kendi cihazında giriş yapar.
-- Token'ın kendisi saklanmaz; id = HMAC(SESSION_SECRET, token). Kullanılınca satır silinir.
CREATE TABLE IF NOT EXISTS giris_linkleri (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  olusturan_id TEXT,
  bitis INTEGER NOT NULL,
  olusturma INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS giris_linkleri_user ON giris_linkleri(user_id);
