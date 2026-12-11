// Sunucu API'si için küçük fetch sarmalayıcısı
export class ApiHata extends Error {
  constructor(mesaj, durum, veri) {
    super(mesaj);
    this.durum = durum;
    this.veri = veri || {};
  }
}

export async function api(yol, { method = 'GET', body, ham, basliklar = {}, sinyal } = {}) {
  const h = { 'x-naber': '1', ...basliklar };
  let govde;
  if (ham !== undefined) {
    govde = ham;
  } else if (body !== undefined) {
    h['content-type'] = 'application/json';
    govde = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(yol, { method, headers: h, body: govde, credentials: 'same-origin', signal: sinyal });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new ApiHata('İnternet bağlantısı yok gibi görünüyor', 0);
  }
  const tur = res.headers.get('content-type') || '';
  if (!tur.includes('application/json')) {
    if (!res.ok) throw new ApiHata('Sunucu hatası', res.status);
    return res;
  }
  const veri = await res.json();
  if (!res.ok) throw new ApiHata(veri.hata || 'Bir şeyler ters gitti', res.status, veri);
  return veri;
}

export const getir = (yol, o) => api(yol, o);
export const gonder = (yol, body, method = 'POST') => api(yol, { method, body });
