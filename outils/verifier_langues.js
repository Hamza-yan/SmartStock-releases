// Vérifie que les trois langues ont exactement les mêmes clés, sans texte vide,
// que chaque data-t de la page existe, et que le français de la page = celui du dictionnaire.
// Usage : node outils/verifier_langues.js
const fs = require('fs');
const path = require('path');
const T = require('../site/textes.js');
const html = fs.readFileSync(path.join(__dirname, '../site/index.html'), 'utf8');
let erreurs = 0;
const err = (m) => { console.log('ERREUR : ' + m); erreurs++; };

const cles = Object.keys(T.fr);
for (const l of ['fr', 'ar', 'en']) {
  if (!T[l]) { err('langue absente : ' + l); continue; }
  for (const k of cles) if (!(k in T[l])) err(`clé « ${k} » absente en ${l}`);
  for (const k of Object.keys(T[l])) {
    if (!(k in T.fr)) err(`clé « ${k} » en trop en ${l}`);
    if (typeof T[l][k] !== 'string' || !T[l][k].trim()) err(`texte vide : ${l}.${k}`);
  }
}
// Les marqueurs {…} doivent être les mêmes partout.
for (const k of cles) {
  const m = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join();
  for (const l of ['ar', 'en']) if (T[l] && T[l][k] && m(T[l][k]) !== m(T.fr[k])) err(`marqueurs différents : ${l}.${k}`);
}
// OCCARY en lettres latines majuscules, y compris en arabe.
for (const l of ['fr', 'ar', 'en']) for (const [k, v] of Object.entries(T[l])) {
  const mots = v.match(/occary/gi) || [];
  for (const mot of mots) if (mot !== 'OCCARY') err(`nom mal écrit (${mot}) : ${l}.${k}`);
}
// La page.
const re = /<([a-z0-9]+)[^>]*\sdata-t="(\w+)"[^>]*>([^<]*)</g;
let m, n = 0;
while ((m = re.exec(html))) {
  n++;
  const [, , k, txt] = m;
  if (!(k in T.fr)) { err(`data-t inconnu dans la page : ${k}`); continue; }
  const dec = txt.replace(/&amp;/g, '&');
  if (dec !== T.fr[k]) err(`français de la page ≠ dictionnaire pour « ${k} »`);
}
console.log(`${cles.length} clés × 3 langues, ${n} textes dans la page.`);
if (erreurs) { console.log(erreurs + ' erreur(s).'); process.exit(1); }
console.log('OK : aucun texte manquant.');
