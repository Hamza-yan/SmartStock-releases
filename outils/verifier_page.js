// Vérifie la page dans un vrai navigateur (Playwright déjà installé) et prend des captures.
// Le réseau de GitHub est toujours simulé (page.route) : le résultat ne dépend pas de l'état réel du dépôt.
// Usage : python3 -m http.server 8765 --directory site &  puis  node outils/verifier_page.js [dossier_captures]
const { chromium } = require('playwright');
const fs = require('fs');
const dossier = process.argv[2] || '/tmp/claude-1000/occary-captures';
const URL = 'http://127.0.0.1:8765/';
const API = 'https://api.github.com/repos/Hamza-yan/SmartStock-releases/releases?per_page=10';
const RELEASES = 'https://github.com/Hamza-yan/SmartStock-releases/releases';
fs.mkdirSync(dossier, { recursive: true });
let echecs = 0;
const ok = (cond, msg) => { console.log((cond ? 'OK     ' : 'ECHEC  ') + msg); if (!cond) echecs++; };

const DL = 'https://github.com/Hamza-yan/SmartStock-releases/releases/download/';
const exe = (nom, taille = 94371840, url = DL + 'v0.1.0-beta/' + nom) => ({ name: nom, size: taille, browser_download_url: url });
const rel = (tag, assets, extra = {}) => ({ tag_name: tag, published_at: '2026-12-20T10:00:00Z', draft: false, prerelease: false, assets, ...extra });
const CORS = { 'access-control-allow-origin': '*' };
const json = (corps, status = 200) => (r) => r.fulfill({ status, contentType: 'application/json', headers: CORS, body: JSON.stringify(corps) });

const TAILLES = { grand: { width: 1280, height: 800 }, mobile: { width: 390, height: 844 } };
const LOCALES = { fr: 'fr-FR', ar: 'ar-MA', en: 'en-GB' };

// Ouvre la page avec une réponse simulée de GitHub ; compte les demandes faites à l'API.
async function ouvrir(nav, locale, gestionnaire, taille = TAILLES.grand) {
  const ctx = await nav.newContext({ locale, viewport: taille, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const demandes = [];
  await page.route('https://api.github.com/**', (r) => { demandes.push(r.request().url()); return gestionnaire(r); });
  await page.goto(URL);
  return { ctx, page, demandes };
}
const attendreEtat = (page, ms = 12000) => page.waitForSelector('#bientot:not([hidden]), #bouton:not([hidden])', { timeout: ms });
const href = (page) => page.locator('#bouton').getAttribute('href');

(async () => {
  const nav = await chromium.launch();
  const externes = [];

  // 1. Liste vide : « Bientôt disponible », en trois langues et deux tailles (captures).
  for (const [l, locale] of Object.entries(LOCALES)) {
    for (const [nom, taille] of Object.entries(TAILLES)) {
      const { ctx, page, demandes } = await ouvrir(nav, locale, json([]), taille);
      page.on('request', (r) => { if (!r.url().startsWith(URL) && !r.url().startsWith('data:')) externes.push(r.url()); });
      await attendreEtat(page);
      ok(await page.locator('html').getAttribute('lang') === l, `${l}/${nom} : lang=${l}`);
      ok(await page.locator('html').getAttribute('dir') === (l === 'ar' ? 'rtl' : 'ltr'), `${l}/${nom} : dir correct`);
      ok(await page.locator('#bientot').isVisible() && await page.locator('#bouton').isHidden(), `${l}/${nom} : liste vide -> « ${(await page.locator('#bientot').textContent()).trim()} », pas de bouton`);
      ok(demandes.length === 1 && demandes[0] === API, `${l}/${nom} : une seule demande, ?per_page=10 (${demandes.length})`);
      const debord = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      ok(debord <= 0, `${l}/${nom} : pas de défilement horizontal (${debord})`);
      await page.screenshot({ path: `${dossier}/${l}-${nom}.png`, fullPage: true });
      await ctx.close();
    }
  }

  // 2. Release présente : lien, version, date, taille (trois langues).
  for (const [l, locale] of Object.entries(LOCALES)) {
    const { ctx, page } = await ouvrir(nav, locale, json([rel('v0.1.0-beta', [exe('notes.txt', 10), exe('OCCARY-Setup-0.1.0.exe')])]));
    await attendreEtat(page);
    ok(await href(page) === DL + 'v0.1.0-beta/OCCARY-Setup-0.1.0.exe', `${l} release : lien = le .exe`);
    const meta = await page.locator('#meta').textContent();
    ok(meta.includes('v0.1.0-beta') && meta.includes('90') && /2026/.test(meta), `${l} release : « ${meta} »`);
    ok(await page.locator('#bientot').isHidden(), `${l} release : « Bientôt » caché`);
    await page.screenshot({ path: `${dossier}/${l}-release.png` });
    await ctx.close();
  }

  // 3. Choix de la release et du fichier.
  const choix = {
    'pré-version avec .exe (GitHub l\'exclut de /latest)': [[rel('v0.2.0-beta.1', [exe('OCCARY-Setup.exe', 1e8, DL + 'v0.2.0-beta.1/OCCARY-Setup.exe')], { prerelease: true })], DL + 'v0.2.0-beta.1/OCCARY-Setup.exe'],
    'brouillon ignoré, la suivante est prise': [[rel('v9', [exe('Setup9.exe', 1e8, DL + 'v9/Setup9.exe')], { draft: true }), rel('v1', [exe('Setup1.exe', 1e8, DL + 'v1/Setup1.exe')])], DL + 'v1/Setup1.exe'],
    'release sans .exe sautée, la suivante est prise': [[rel('v3', [exe('a.zip', 1e8, DL + 'v3/a.zip')]), rel('v2', [exe('OCCARY.exe', 1e8, DL + 'v2/OCCARY.exe')])], DL + 'v2/OCCARY.exe'],
    'préfère le nom « setup » (sans tenir compte des majuscules)': [[rel('v4', [exe('OCCARY-portable.exe', 1e8, DL + 'v4/OCCARY-portable.exe'), exe('occary-SETUP.exe', 1e8, DL + 'v4/occary-SETUP.exe')])], DL + 'v4/occary-SETUP.exe'],
    'sinon le premier .exe': [[rel('v5', [exe('b.exe', 1e8, DL + 'v5/b.exe'), exe('c.exe', 1e8, DL + 'v5/c.exe')])], DL + 'v5/b.exe'],
  };
  for (const [nom, [liste, attendu]] of Object.entries(choix)) {
    const { ctx, page } = await ouvrir(nav, 'fr-FR', json(liste));
    await attendreEtat(page);
    ok(await href(page) === attendu, `choix : ${nom}`);
    await ctx.close();
  }

  // 4. « Bientôt disponible » : liste vide, ou aucun .exe valide (sans .exe, lien étranger, « .. », brouillon seul).
  const bientot = {
    'liste vide': [],
    'sans .exe': [rel('v1', [exe('a.zip', 1, DL + 'v1/a.zip')])],
    'lien hors du dépôt': [rel('v1', [exe('a.exe', 1, 'https://exemple.test/a.exe')])],
    'faux site github.com.exemple.test': [rel('v1', [exe('a.exe', 1, 'https://github.com.exemple.test' + '/Hamza-yan/SmartStock-releases/releases/download/v1/a.exe')])],
    'lien avec « .. »': [rel('v1', [exe('a.exe', 1, DL + 'v1/../../../../Autre/depot/a.exe')])],
    'dépôt privé': [rel('v1', [exe('a.exe', 1, 'https://github.com/Hamza-yan/SmartStock/releases/download/v1/a.exe')])],
    'brouillon seul': [rel('v1', [exe('a.exe')], { draft: true })],
  };
  for (const [nom, liste] of Object.entries(bientot)) {
    const { ctx, page } = await ouvrir(nav, 'fr-FR', json(liste));
    await attendreEtat(page);
    ok(await page.locator('#bientot').isVisible() && await page.locator('#bouton').isHidden(), `Bientôt disponible : ${nom}`);
    await ctx.close();
  }

  // 5. Erreurs : on ne sait pas -> bouton vers la page des versions + « voir les versions sur GitHub » (jamais « Bientôt »).
  const erreurs = {
    '403 (limite)': json({ message: 'rate limit' }, 403),
    '429': json({ message: 'trop de demandes' }, 429),
    '404': json({ message: 'Not Found' }, 404),
    '500': json({ message: 'panne' }, 500),
    '503': json({ message: 'panne' }, 503),
    'réponse qui n\'est pas une liste': json({ message: 'objet' }),
    'réseau coupé': (r) => r.abort(),
    'plus de 8 secondes': async (r) => { await new Promise((ok) => setTimeout(ok, 10500)); try { await r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: '[]' }); } catch (e) { /* page déjà passée à autre chose */ } },
  };
  for (const [nom, h] of Object.entries(erreurs)) {
    const debut = Date.now();
    const { ctx, page } = await ouvrir(nav, 'fr-FR', h);
    await attendreEtat(page, 14000);
    const visible = await page.locator('#bouton').isVisible();
    ok(visible && await href(page) === RELEASES && await page.locator('#bientot').isHidden()
      && (await page.locator('#meta').textContent()).includes('GitHub') && await page.locator('#chargement').isHidden(),
      `erreur ${nom} : bouton vers ${RELEASES} + ligne « ${(await page.locator('#meta').textContent()).trim()} » (${Math.round((Date.now() - debut) / 1000)} s)`);
    if (nom === '403 (limite)') await page.screenshot({ path: `${dossier}/fr-erreur.png` });
    await ctx.close();
  }

  // 6. Sélecteur, mémoire, une seule langue, aria-label, pas de cookie.
  {
    const { ctx, page } = await ouvrir(nav, 'fr-FR', json([]));
    await page.click('button[data-langue="ar"]');
    ok(await page.locator('html').getAttribute('dir') === 'rtl', 'sélecteur : ع passe en arabe (rtl)');
    await page.reload();
    ok(await page.locator('html').getAttribute('lang') === 'ar', 'le choix est gardé après rechargement');
    await page.click('button[data-langue="en"]');
    ok((await page.locator('h1').textContent()).includes('stock'), 'sélecteur : EN passe en anglais');
    const corps = await page.locator('body').innerText();
    ok(!/[؀-ۿ]/.test(corps.replace(/ع/g, '')), 'une seule langue affichée (aucun arabe en anglais)');
    const noms = await page.$$eval('#langues button', (bs) => bs.map((b) => b.getAttribute('aria-label')));
    ok(noms.join('|') === 'Français|العربية|English', `aria-label des boutons de langue (${noms.join(', ')})`);
    ok((await ctx.cookies()).length === 0, 'aucun cookie');
    await ctx.close();
  }

  // 7. lang/dir posés avant l'affichage : même si app.js ne se charge pas, la page est déjà en arabe, droite à gauche.
  {
    const ctx = await nav.newContext({ locale: 'ar-MA' });
    const page = await ctx.newPage();
    await page.route('**/app.js', (r) => r.abort());
    await page.goto(URL);
    ok(await page.locator('html').getAttribute('dir') === 'rtl' && await page.locator('html').getAttribute('lang') === 'ar', 'lang/dir posés par langue.js, avant app.js');
    await ctx.close();
  }

  // 8. Sans JavaScript.
  {
    const ctx = await nav.newContext({ javaScriptEnabled: false, locale: 'fr-FR', viewport: TAILLES.grand });
    const page = await ctx.newPage();
    await page.goto(URL);
    ok((await page.content()).includes(RELEASES), 'sans JS : lien vers les Releases');
    await page.screenshot({ path: `${dossier}/fr-sans-js.png` });
    await ctx.close();
  }

  const etrangers = externes.filter((u) => !u.startsWith('https://api.github.com/'));
  ok(etrangers.length === 0, 'aucune ressource chargée depuis un autre site' + (etrangers.length ? ' : ' + etrangers.join(', ') : ''));
  await nav.close();
  console.log(echecs ? `${echecs} échec(s)` : 'Tout est bon.');
  process.exit(echecs ? 1 : 0);
})();
