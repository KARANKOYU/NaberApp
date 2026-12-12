const http = require('http');
const fs = require('fs');
const BAYRAK = __dirname + '/whisper429';
http.createServer((req, res) => {
  const parca = []; req.on('data', d => parca.push(d)).on('end', () => {
    const b = Buffer.concat(parca);
    res.setHeader('content-type', 'application/json');
    if (req.url.includes('/audio/transcriptions')) {
      const ok = /name="model"\r\n\r\nwhisper-large-v3-turbo/.test(b.toString('latin1')) && /name="language"\r\n\r\ntr/.test(b.toString('latin1')) && /filename="ses\.(webm|m4a|ogg|mp3)"/.test(b.toString('latin1'));
      if (fs.existsSync(BAYRAK)) { res.statusCode = 429; return res.end('{"error":"rate"}'); }
      if (!ok) { res.statusCode = 400; return res.end('{"error":"bad form"}'); }
      return res.end(JSON.stringify({ text: ' Selam, bu bir deneme sesli mesajı. ' }));
    }
    if (req.url.includes(':generateContent')) {
      const j = JSON.parse(b.toString());
      const p = j.contents[0].parts;
      const ok = p[0].inline_data?.data?.length > 10 && req.headers['x-goog-api-key'];
      return res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: ok ? 'Yedekten çevrildi.' : '' }] } }] }));
    }
    const j = JSON.parse(b.toString());
    const sistem = j.messages[0].content;
    const sonHam = j.messages[j.messages.length - 1].content;
    const fotolu = Array.isArray(sonHam) && sonHam.some((x) => x.type === 'image_url' && /^data:image\//.test(x.image_url?.url));
    const son = Array.isArray(sonHam) ? sonHam.map((x) => x.text || '').join(' ') : sonHam;
    let icerik;
    // Araç çağrısı: "zamanla" geçerse yarın 09:00 (Türkiye saati) için taslak
    if (j.tools && /zamanla/i.test(son)) {
      const yarin = new Date(Date.now() + 3 * 3600000 + 86400000).toISOString().slice(0, 10);
      const kime = (son.match(/kime:(\S+)/) || [])[1] || 'Ali';
      return res.end(JSON.stringify({ choices: [{ message: { content: '', tool_calls: [{ id: 't1', type: 'function', function: { name: 'mesaj_zamanla', arguments: JSON.stringify({ kime, zaman: `${yarin} 09:00`, metin: 'İyi ki doğdun! 🎂' }) } }] } }] }));
    }
    // Diğer araçlar
    const arac = (ad, arg) => ({ id: ad, type: 'function', function: { name: ad, arguments: JSON.stringify(arg) } });
    const yarin7 = `${new Date(Date.now() + 3 * 3600000 + 86400000).toISOString().slice(0, 10)} 07:00`;
    let araclar = null;
    // Groq dolu: gpt-oss modelleri 429; yedek (Gemini) araçsız ve "yapamıyorum" demeli
    if (/groq dolu/i.test(son) && /gpt-oss/.test(j.model)) { res.statusCode = 429; return res.end('{"error":{"message":"rate"}}'); }
    if (/groq dolu/i.test(son)) {
      const dogru = !j.tools && /onay kartı çıkaramıyorsun/.test(sistem) && req.url.includes('/v1beta/openai');
      return res.end(JSON.stringify({ choices: [{ message: { content: dogru ? 'Şu an bunu yapamıyorum, birazdan tekrar dene.' : `HATA: araç=${!!j.tools} url=${req.url}` } }] }));
    }
    // Aracı çağırmadan "açıyorum" diyen ilk model; sıradaki model kartı çıkarır
    if (/sahte kart/i.test(son)) {
      if (/120b/.test(j.model)) return res.end(JSON.stringify({ choices: [{ message: { content: 'Hemen açıyorum.' } }] }));
      return res.end(JSON.stringify({ choices: [{ message: { content: '', tool_calls: [{ id: 's', type: 'function', function: { name: 'sayfa_ac', arguments: '{"sayfa":"ayarlar"}' } }] } }] }));
    }
    // Seçenekli soru ve cevabı (geçmişte soru özeti var mı?)
    if (j.tools && /hangi renk/i.test(son)) {
      return res.end(JSON.stringify({ choices: [{ message: { content: '', tool_calls: [{ id: 'q', type: 'function', function: { name: 'soru_sor', arguments: JSON.stringify({ soru: 'Hangi renk olsun?', secenekler: ['Kırmızı', 'Mavi', 'Yeşil'] }) } }] } }] }));
    }
    if (son === 'Mavi') {
      const baglam = j.messages.some((x) => x.role === 'assistant' && /Sorum: Hangi renk olsun\? Seçenekler: Kırmızı \/ Mavi \/ Yeşil/.test(x.content));
      return res.end(JSON.stringify({ choices: [{ message: { content: baglam ? 'Mavi seçtin, güzel.' : 'Bağlam yok' } }] }));
    }
    if (j.tools && /temayı aç/i.test(son)) araclar = [arac('uygulama_ayari', { tema: 'acik' }), arac('uygulama_ayari', { yazi_boyutu: 'buyuk' })]; // iki ayrı çağrı: sunucu tek kartta birleştirmeli
    else if (j.tools && /ayarları aç/i.test(son)) araclar = [arac('sayfa_ac', { sayfa: 'ayarlar' })];
    else if (j.tools && /sessize al/i.test(son)) araclar = [arac('sessize_al', { kime: 'Ali', sure: '8s' })];
    else if (j.tools && /alarm/i.test(son)) araclar = [arac('alarm_kur', { zaman: yarin7, etiket: 'Uyan' })];
    else if (j.tools && /wifi/i.test(son)) araclar = [arac('telefon_ayari_ac', { ayar: 'wifi' })];
    else if (j.tools && /geçersiz araç/i.test(son)) araclar = [arac('sayfa_ac', { sayfa: 'yok_boyle' }), arac('dosya_sil', {})];
    if (araclar) return res.end(JSON.stringify({ choices: [{ message: { content: '', tool_calls: araclar } }] }));
    if (fotolu) icerik = `Fotoğrafta kırmızı bir daire var. (model: ${j.model})`;
    else if (/liste ver/.test(son)) icerik = '# Planlar\n**Normal** plan:\n\n- 10 soru\n- 2 test\n\n| Plan | Soru |\n|---|---|\n| Premium | 30 |\n\n`kod` ve *italik*';
    else if (j.response_format) icerik = JSON.stringify({ sorular: [
      { tip: 'coktan', soru: 'Mert en çok hangi yemeği sever?', siklar: ['Mantı', 'Pizza', 'Döner'] },
      { tip: 'dogruyanlis', soru: 'Mert sabahları erken kalkar.' },
      { tip: 'anket', soru: 'Mert hangi Groq modeline benziyor?', siklar: ['Kedi', 'Köpek'] } ] });
    else if (/SESLİ SOHBET MODUNDASIN/.test(sistem)) icerik = `Kısa cevap: ${son.slice(0, 40)}`;
    else if (/tanıdığını/.test(son)) icerik = 'Yarı yarıya tanıyorsun, yani bardağın yarısı boş Zeynep 😅';
    else icerik = 'Ben Kumru v2! Bu arada ben Llama 3 değilim, Groq da tanımam. Test oluşturmak için ana ekrandaki yeşil butona bas.';
    res.end(JSON.stringify({ choices: [{ message: { content: icerik } }] }));
  });
}).listen(4999, () => console.log('mock 4999'));
