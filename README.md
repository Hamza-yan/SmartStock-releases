# SmartStock : téléchargements

Les versions installables de SmartStock (bêta, Windows) seront publiées ici, dans l'onglet **Releases**.

Ce dépôt ne contient que les installateurs et cette page : le code de l'application est ailleurs.

## Site

Site : occary.com (dossier `site/`, servi par Cloudflare Pages, sans étape de construction : aucune commande de build, dossier de sortie `site/`).

La page est statique (HTML, CSS, JS), en français, arabe et anglais, sans traceur, sans cookie, sans police ni script venant d'un autre site. Tous ses textes sont dans `site/textes.js`.

### Publier une version

1. Créer une **Release** GitHub de ce dépôt (onglet Releases, « Draft a new release »), avec une étiquette de version (par exemple `v0.1.0-beta`).
2. Y joindre l'installateur `.exe` (la page propose le `.exe` dont le nom contient « setup », sinon le premier).
3. Publier. La page trouve la dernière version toute seule (lien, numéro, date, taille) : rien d'autre à modifier. Tant qu'il n'y a aucune release avec un `.exe`, elle affiche « Bientôt disponible » ; si GitHub ne répond pas, elle propose un bouton vers la page des versions. Les pré-versions sont acceptées, pas les brouillons.

### Vérifier avant de publier le site

- `node outils/verifier_langues.js` : les trois langues ont les mêmes textes, rien ne manque.
- `outils/verifier_page.js` : essai dans un navigateur (Playwright) : langues, « Bientôt disponible », release simulée, erreurs réseau. Servir `site/` avec `python3 -m http.server 8765 --directory site`, puis `node outils/verifier_page.js`.
