// Plan tanımları: hem tarayıcı hem sunucu bu dosyayı kullanır.
// Sınırlar sunucuda kontrol edilir; arayüz sadece gösterir.

export const SINIRSIZ = 1e9;

export const PLANLAR = {
  normal: {
    ad: 'Normal',
    soru: 10,
    aktifTest: 2,
    maxGun: 30,
    gorsel: false,
    kapak: false,
    grup: false,
    yardimci: false,
    sabitleme: false,
    dosya: false,
    paket: 3,
    paketMedya: false,
    kendime: false,
    sesSure: 60,      // sesli mesaj en fazla (saniye)
    ceviri: 5,        // günlük "Yazıya çevir"
    kumruSes: 10,     // günlük Kumru sesli sohbet sorusu
    rozet: null,
  },
  premium: {
    ad: 'Premium',
    soru: 30,
    aktifTest: 10,
    maxGun: 30,
    gorsel: true,
    kapak: true,
    grup: true,
    yardimci: false,
    sabitleme: false,
    dosya: true,
    paket: SINIRSIZ,
    paketMedya: true,
    kendime: true,
    sesSure: 120,
    ceviri: 30,
    kumruSes: 50,
    rozet: 'premium',
  },
  kral: {
    ad: 'Kral',
    soru: 30,
    aktifTest: 10,
    maxGun: 60,
    gorsel: true,
    kapak: true,
    grup: true,
    yardimci: true,
    sabitleme: true,
    dosya: true,
    paket: SINIRSIZ,
    paketMedya: true,
    kendime: true,
    sesSure: 120,
    ceviri: 100,
    kumruSes: 150,
    rozet: 'kral',
  },
};

export function planBilgi(plan) {
  return PLANLAR[plan] || PLANLAR.normal;
}

// Ortak sınırlar (iki versiyonda aynı)
export const SINIRLAR = {
  isim: 30,
  soru: 200,
  sik: 100,
  mesaj: 4000,
  baslik: 60,
  dosyaBayt: 1990000, // "2 MB" (D1 satır sınırı 2.000.000 bayt; birkaç KB üst bilgi payı)
  testGun: 30,
};

export const TEPKILER = ['❤️', '😂', '😮', '😢', '🔥', '👍'];

export const SORU_TIPLERI = {
  coktan: 'Çoktan seçmeli',
  dogruyanlis: 'Doğru / Yanlış',
  anket: 'Anket',
};
