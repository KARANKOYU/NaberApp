const { chromium } = require('playwright');
const fs = require('fs');
const BASE = process.argv[2] || 'http://127.0.0.1:4000';
const V = JSON.parse(fs.readFileSync(__dirname + '/ui001.json', 'utf8'));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });
  const t = await ctx.newPage();
  await t.goto(BASE + '/giris');
  await t.fill('input[name=kullanici_adi]', V.ali); await t.fill('input[name=sifre]', 'sifre123');
  await t.click('button[type=submit]'); await t.waitForURL((u) => !u.pathname.startsWith('/giris'));
  await t.waitForTimeout(800);
  for (let i = 0; i < 3; i++) { const x = t.locator('dialog[open] [data-kapat]').first(); if (await x.isVisible().catch(() => false)) { await x.click(); await t.waitForTimeout(300); } }
  await t.goto(`${BASE}/naberapp/s/${V.bb}`);
  await t.waitForSelector('.mesaj'); await t.waitForTimeout(1000);
  await t.evaluate(() => { window._log = []; for (const ad of ['pointerdown', 'pointerup', 'pointercancel', 'contextmenu', 'touchstart', 'click']) document.addEventListener(ad, (e) => window._log.push(`${ad}:${e.pointerType || ''}:${e.target.className}`), true); });
  const cdp = await ctx.newCDPSession(t);
  const hedef = t.locator('.mesaj', { hasText: 'Merhaba Ali' }).locator('.balon2');
  await hedef.scrollIntoViewIfNeeded();
  const k = await hedef.boundingBox();
  console.log(k);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: k.x + 20, y: k.y + 15 }] });
  await t.waitForTimeout(700);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await t.waitForTimeout(500);
  console.log(await t.evaluate(() => window._log), await t.locator('dialog[open]').count());
  await b.close();
})();
