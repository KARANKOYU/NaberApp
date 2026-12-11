const http = require('http');
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const q = u.searchParams.get('q') || 'trend';
  const off = Number(u.searchParams.get('offset') || 0);
  const data = Array.from({ length: 6 }, (_, i) => ({
    id: `g${off + i}`, title: `${q} ${off + i}`,
    images: {
      fixed_height: { url: `https://media1.giphy.com/media/abc${off + i}/200.gif`, webp: `https://media1.giphy.com/media/abc${off + i}/200.webp?cid=x&rid=200.webp`, width: '267', height: '200' },
      fixed_width_small: { url: `https://media1.giphy.com/media/abc${off + i}/100w.gif`, webp: `https://media1.giphy.com/media/abc${off + i}/100w.webp`, width: '100', height: '75' },
    },
  }));
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify({ data, pagination: { offset: off, total_count: 60, count: 6 }, meta: { path: u.pathname } }));
}).listen(4998, () => console.log('giphy mock 4998'));
