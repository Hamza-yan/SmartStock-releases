// Vérifie la page dans un vrai navigateur (Playwright déjà installé) et prend des captures.
// Usage : python3 -m http.server 8765 --directory site &  puis  node outils/verifier_page.js [dossier_captures]
const { chromium } = require('playwright');
const fs = require('fs');
const dossier = process.argv[2] || '/tmp/claude-1000/occary-captures';
const URL = 'http://127.0.0.1:8765/';
fs.mkdirSync(dossier, { recursive: true });
let echecs = 0;
const ok = (cond, msg) => { console.log((cond ? 'OK     ' : 'ECHEC  ') + msg); if (!cond) echecs++; };

const FAUSSE = {
  tag_name: 'v0.1.0-beta', published_at: '2026-12-20T10:00:00Z',
  assets: [
    { name: 'notes.txt', size: 10, browser_download_url: 'https://github.com/Hamza-yan/SmartStock-releases/releases/download/v0.1.0-beta/notes.txt' },
    { name: 'OCCARY-Setup-0.1.0.exe', size: 94371840,
      browser_download_url: 'https://github.com/Hamza-yan/SmartStock-releases/releases/download/v0.1.0-beta/OCCARY-Setup-0.1.0.exe' }
  ]
};
const TAILLES = { grand: { width: 1280, height: 800 }, mobile: { width: 390, height: 844 } };
const LOCALES = { fr: 'fr-FR', ar: 'ar-MA', en: 'en-GB' };

(async () => {
  const nav = await chromium.launch();
  const externes = [];
  // Cas 1 : le vrai réseau (aujourd'hui, aucune release), en trois langues et deux tailles.
  for (const [l, locale] of Object.entries(LOCALES)) {
    for (const [nom, taille] of Object.entries(TAILLES)) {
      const ctx = await nav.newContext({ locale, viewport: taille, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      page.on('request', (r) => { if (!r.url().startsWith(URL) && !r.url().startsWith('data:')) externes.push(r.url()); });
      await page.goto(URL);
      await page.waitForSelector('#bientot:not([hidden]), #bouton:not([hidden])', { timeout: 15000 });
      ok(await page.locator('html').getAttribute('lang') === l, `${l}/${nom} : lang=${l}`);
      ok(await page.locator('html').getAttribute('dir') === (l === 'ar' ? 'rtl' : 'ltr'), `${l}/${nom} : dir correct`);
      ok(await page.locator('#bientot').isVisible(), `${l}/${nom} : « Bientôt disponible » visible (${(await page.locator('#bientot').textContent()).trim()})`);
      ok(await page.locator('#bouton').isHidden(), `${l}/${nom} : pas de bouton de téléchargement`);
      const debord = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      ok(debord <= 0, `${l}/${nom} : pas de défilement horizontal (${debord})`);
      await page.screenshot({ path: `${dossier}/${l}-${nom}.png`, fullPage: true });
      await ctx.close();
    }
  }
  // Cas 2 : une release présente (réponse simulée).
  for (const [l, locale] of Object.entries(LOCALES)) {
    const ctx = await nav.newContext({ locale, viewport: TAILLES.grand, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(FAUSSE) }));
    await page.goto(URL);
    await page.waitForSelector('#bouton:not([hidden])', { timeout: 10000 });
    const href = await page.locator('#bouton').getAttribute('href');
    ok(href === FAUSSE.assets[1].browser_download_url, `${l} release : lien = le .exe (${href})`);
    const meta = await page.locator('#meta').textContent();
    ok(meta.includes('v0.1.0-beta') && meta.includes('90') && /2026/.test(meta), `${l} release : « ${meta} »`);
    ok(await page.locator('#bientot').isHidden(), `${l} release : « Bientôt » caché`);
    await page.screenshot({ path: `${dossier}/${l}-release.png` });
    await ctx.close();
  }
  // Cas 3 : erreurs (404, 403 de limite, réseau coupé, release sans .exe, lien hors du dépôt public).
  const cas = {
    '404': (r) => r.fulfill({ status: 404, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"message":"Not Found"}' }),
    '403 limite': (r) => r.fulfill({ status: 403, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"message":"rate limit"}' }),
    'réseau coupé': (r) => r.abort(),
    'sans .exe': (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ tag_name: 'v1', assets: [{ name: 'a.zip', size: 1, browser_download_url: 'https://github.com/Hamza-yan/SmartStock-releases/a.zip' }] }) }),
    'lien étranger': (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ tag_name: 'v1', assets: [{ name: 'a.exe', size: 1, browser_download_url: 'https://exemple.test/a.exe' }] }) })
  };
  for (const [nom, h] of Object.entries(cas)) {
    const ctx = await nav.newContext({ locale: 'fr-FR' });
    const page = await ctx.newPage();
    await page.route('https://api.github.com/**', h);
    await page.goto(URL);
    await page.waitForSelector('#bientot:not([hidden]), #bouton:not([hidden])', { timeout: 10000 });
    ok(await page.locator('#bientot').isVisible() && await page.locator('#bouton').isHidden(), `cas « ${nom} » : Bientôt disponible`);
    await ctx.close();
  }
  // Cas 4 : sélecteur, mémoire du choix, une seule langue affichée.
  {
    const ctx = await nav.newContext({ locale: 'fr-FR' });
    const page = await ctx.newPage();
    await page.goto(URL);
    await page.click('button[data-langue="ar"]');
    ok(await page.locator('html').getAttribute('dir') === 'rtl', 'sélecteur : ع passe en arabe (rtl)');
    await page.reload();
    ok(await page.locator('html').getAttribute('lang') === 'ar', 'le choix est gardé après rechargement');
    await page.click('button[data-langue="en"]');
    ok((await page.locator('h1').textContent()).includes('stock'), 'sélecteur : EN passe en anglais');
    const corps = await page.locator('body').innerText();
    ok(!/[؀-ۿ]/.test(corps.replace(/ع/g, '')), 'une seule langue affichée (aucun arabe en anglais)');
    ok((await ctx.cookies()).length === 0, 'aucun cookie');
    await ctx.close();
  }
  // Cas 5 : sans JavaScript.
  {
    const ctx = await nav.newContext({ javaScriptEnabled: false, locale: 'fr-FR', viewport: TAILLES.grand });
    const page = await ctx.newPage();
    await page.goto(URL);
    const lien = await page.locator('noscript a').getAttribute('href').catch(() => null);
    const html = await page.content();
    ok(html.includes('https://github.com/Hamza-yan/SmartStock-releases/releases'), 'sans JS : lien vers les Releases');
    await page.screenshot({ path: `${dossier}/fr-sans-js.png` });
    await ctx.close();
  }
  const etrangers = externes.filter((u) => !u.startsWith('https://api.github.com/'));
  ok(etrangers.length === 0, 'aucune ressource chargée depuis un autre site' + (etrangers.length ? ' : ' + etrangers.join(', ') : ''));
  await nav.close();
  console.log(echecs ? `${echecs} échec(s)` : 'Tout est bon.');
  process.exit(echecs ? 1 : 0);
})();
