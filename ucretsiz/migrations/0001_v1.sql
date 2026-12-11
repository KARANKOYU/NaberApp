-- v1: hesaplar, testler, admin, dosyalar (SQLite / D1 ana veritabanı)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  ad TEXT NOT NULL,
  soyad TEXT NOT NULL DEFAULT '',
  kullanici_adi TEXT NOT NULL UNIQUE,
  sifre_hash TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'normal',
  admin INTEGER NOT NULL DEFAULT 0,
  askida INTEGER NOT NULL DEFAULT 0,
  uyari TEXT,
  arkadas_kodu TEXT NOT NULL UNIQUE,
  son_gorulme_gizli INTEGER NOT NULL DEFAULT 0,
  okundu_kapali INTEGER NOT NULL DEFAULT 0,
  gruba_ekleme TEXT NOT NULL DEFAULT 'arkadaslar',
  son_gorulme INTEGER NOT NULL DEFAULT 0,
  isim_rengi TEXT,
  profil_kapak_id TEXT,
  bilgi_goruldu INTEGER NOT NULL DEFAULT 0,
  olusturma INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  bitis INTEGER NOT NULL,
  olusturma INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS preset_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tip TEXT NOT NULL,
  soru TEXT NOT NULL,
  siklar_json TEXT NOT NULL,
  dogru_index INTEGER
);

CREATE TABLE IF NOT EXISTS tests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  baslik TEXT NOT NULL,
  kapak_id TEXT,
  renk INTEGER NOT NULL DEFAULT 0,
  olusturma INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS tests_user ON tests(user_id, expires_at);
CREATE INDEX IF NOT EXISTS tests_expires ON tests(expires_at);

CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  test_id TEXT NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
  sira INTEGER NOT NULL,
  tip TEXT NOT NULL,
  soru TEXT NOT NULL,
  siklar_json TEXT NOT NULL,
  dogru_index INTEGER,
  gorsel_id TEXT,
  sik_gorsel_json TEXT
);
CREATE INDEX IF NOT EXISTS questions_test ON questions(test_id, sira);

CREATE TABLE IF NOT EXISTS attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  test_id TEXT NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  gorunen_isim TEXT NOT NULL,
  puan INTEGER NOT NULL,
  toplam INTEGER NOT NULL,
  anahtar TEXT NOT NULL,
  ai_yorum TEXT,
  olusturma INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS attempts_test ON attempts(test_id, puan);
CREATE INDEX IF NOT EXISTS attempts_user ON attempts(user_id);

CREATE TABLE IF NOT EXISTS attempt_answers (
  attempt_id INTEGER NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  secilen_index INTEGER NOT NULL,
  PRIMARY KEY (attempt_id, question_id)
);
CREATE INDEX IF NOT EXISTS attempt_answers_q ON attempt_answers(question_id);

CREATE TABLE IF NOT EXISTS attempt_reactions (
  attempt_id INTEGER NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL,
  PRIMARY KEY (attempt_id, user_id)
);

CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sikayet_eden_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  hedef_tipi TEXT NOT NULL,
  hedef_id TEXT NOT NULL,
  hedef_user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  sebep TEXT NOT NULL,
  aciklama TEXT NOT NULL DEFAULT '',
  durum TEXT NOT NULL DEFAULT 'acik',
  sonuc TEXT,
  olusturma INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS reports_durum ON reports(durum, olusturma);

CREATE TABLE IF NOT EXISTS istek_sinir (
  anahtar TEXT PRIMARY KEY,
  sayi INTEGER NOT NULL,
  bitis INTEGER NOT NULL
);

-- Ücretsiz kota takibi (yaklaşık; admin İstatistik bölümü için)
CREATE TABLE IF NOT EXISTS kota (
  gun TEXT PRIMARY KEY,
  istek INTEGER NOT NULL DEFAULT 0,
  okuma INTEGER NOT NULL DEFAULT 0,
  yazma INTEGER NOT NULL DEFAULT 0
);
