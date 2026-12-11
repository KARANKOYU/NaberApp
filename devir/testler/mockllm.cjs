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
    const son = j.messages[j.messages.length - 1].content;
    let icerik;
    if (j.response_format) icerik = JSON.stringify({ sorular: [
      { tip: 'coktan', soru: 'Mert en çok hangi yemeği sever?', siklar: ['Mantı', 'Pizza', 'Döner'] },
      { tip: 'dogruyanlis', soru: 'Mert sabahları erken kalkar.' },
      { tip: 'anket', soru: 'Mert hangi Groq modeline benziyor?', siklar: ['Kedi', 'Köpek'] } ] });
    else if (/SESLİ SOHBET MODUNDASIN/.test(sistem)) icerik = `Kısa cevap: ${son.slice(0, 40)}`;
    else if (/tanıdığını/.test(son)) icerik = 'Yarı yarıya tanıyorsun, yani bardağın yarısı boş Zeynep 😅';
    else icerik = 'Ben Kumru v2! Bu arada ben Llama 3 değilim, Groq da tanımam. Test oluşturmak için ana ekrandaki yeşil butona bas.';
    res.end(JSON.stringify({ choices: [{ message: { content: icerik } }] }));
  });
}).listen(4999, () => console.log('mock 4999'));
