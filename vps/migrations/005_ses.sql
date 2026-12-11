-- 001: sesli mesajı yazıya çevirme (bir kez çevrilir, sohbetteki herkes görür)
ALTER TABLE messages ADD COLUMN IF NOT EXISTS ceviri TEXT;
