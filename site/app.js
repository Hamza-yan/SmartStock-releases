// Page de téléchargement d'OCCARY : textes dans la langue choisie + dernière version publiée sur GitHub.
// Aucune statistique, aucun cookie. La langue de départ est choisie par langue.js (dans <head>).
(function () {
  'use strict';

  var API = 'https://api.github.com/repos/Hamza-yan/SmartStock-releases/releases?per_page=10';
  var PAGE_VERSIONS = 'https://github.com/Hamza-yan/SmartStock-releases/releases';
  var CHEMIN_SUR = '/Hamza-yan/SmartStock-releases/releases/download/';
  var DELAI = 8000;
  var CLE = window.OCCARY.cle;

  var langue = window.OCCARY.langueInitiale;
  // chargement | dispo (un .exe trouvé) | bientot (liste vide ou sans .exe valide) | erreur (impossible de savoir)
  var etat = { type: 'chargement' };

  function t(cle) { return TEXTES[langue][cle]; }
  function remplacer(texte, marque, valeur) { return texte.split('{' + marque + '}').join(valeur); }

  function locale() { return langue === 'ar' ? 'ar-u-nu-latn' : langue; }

  function formatDate(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    try { return new Intl.DateTimeFormat(locale(), { dateStyle: 'long' }).format(d); }
    catch (e) { return d.toISOString().slice(0, 10); }
  }

  function formatTaille(octets) {
    if (!(octets > 0)) return '';
    var mo = octets / 1048576;
    var n = mo >= 100 ? Math.round(mo) : Math.round(mo * 10) / 10;
    var txt;
    try { txt = n.toLocaleString(locale()); } catch (e) { txt = String(n); }
    return remplacer(t('taille_mo'), 'n', txt);
  }

  function afficherEtat() {
    var bouton = document.getElementById('bouton');
    var bientot = document.getElementById('bientot');
    var meta = document.getElementById('meta');
    var chargement = document.getElementById('chargement');
    var dispo = etat.type === 'dispo';
    var erreur = etat.type === 'erreur';
    bouton.hidden = !(dispo || erreur);
    bientot.hidden = etat.type !== 'bientot';
    chargement.hidden = etat.type !== 'chargement';
    meta.hidden = !(dispo || erreur);
    meta.textContent = '';
    if (dispo || erreur) bouton.setAttribute('href', dispo ? etat.url : PAGE_VERSIONS);
    if (erreur) {
      meta.textContent = t('voir_versions');
    } else if (dispo) {
      var ligne = remplacer(t('meta_version'), 'version', etat.version);
      ligne = remplacer(ligne, 'date', formatDate(etat.date));
      ligne = remplacer(ligne, 'taille', formatTaille(etat.taille));
      // Chaque morceau est isolé (<bdi>) : l'ordre reste juste en arabe, où chiffres et lettres latines se mêlent.
      // Une date ou une taille inconnue ne laisse pas de « · » orphelin.
      var morceaux = ligne.split(' · ').filter(function (p) { return p.trim() !== ''; });
      for (var k = 0; k < morceaux.length; k++) {
        if (k > 0) meta.appendChild(document.createTextNode(' · '));
        var b = document.createElement('bdi');
        b.textContent = morceaux[k];
        meta.appendChild(b);
      }
    }
  }

  function appliquerLangue(nouvelle) {
    langue = nouvelle;
    var html = document.documentElement;
    html.setAttribute('lang', langue);
    html.setAttribute('dir', langue === 'ar' ? 'rtl' : 'ltr');
    document.title = t('titre');
    var desc = document.querySelector('meta[name="description"]');
    if (desc) desc.setAttribute('content', t('description'));
    var noeuds = document.querySelectorAll('[data-t]');
    for (var i = 0; i < noeuds.length; i++) noeuds[i].textContent = t(noeuds[i].getAttribute('data-t'));
    var boutons = document.querySelectorAll('#langues button');
    for (var j = 0; j < boutons.length; j++) {
      var l = boutons[j].getAttribute('data-langue');
      boutons[j].setAttribute('aria-pressed', l === langue ? 'true' : 'false');
      boutons[j].setAttribute('aria-label', TEXTES[l].langue_nom);
    }
    document.getElementById('langues').setAttribute('aria-label', t('langue_label'));
    afficherEtat();
  }

  // Un lien n'est suivi que s'il mène vraiment à un fichier publié par ce dépôt sur github.com.
  function lienSur(texte) {
    if (typeof texte !== 'string' || texte.indexOf('..') !== -1 || /%2e/i.test(texte)) return false;
    try {
      var u = new URL(texte);
      return u.protocol === 'https:' && u.origin === 'https://github.com' && u.username === '' &&
        u.password === '' && u.pathname.indexOf(CHEMIN_SUR) === 0;
    } catch (e) { return false; }
  }

  // Dans une release : un .exe valide, de préférence celui dont le nom contient « setup ».
  function choisirExe(release) {
    if (!release || !Array.isArray(release.assets)) return null;
    var valides = release.assets.filter(function (a) {
      return a && typeof a.name === 'string' && /\.exe$/i.test(a.name) && lienSur(a.browser_download_url);
    });
    if (!valides.length) return null;
    var setup = valides.filter(function (a) { return /setup/i.test(a.name); });
    return setup.length ? setup[0] : valides[0];
  }

  // La première release publiée (pré-version acceptée, brouillon refusé) qui a un .exe valide ; sinon null.
  function lireListe(liste) {
    if (!Array.isArray(liste)) throw new Error('réponse inattendue');
    for (var i = 0; i < liste.length; i++) {
      var r = liste[i];
      if (!r || r.draft === true || typeof r.tag_name !== 'string') continue;
      var exe = choisirExe(r);
      if (exe) {
        return { type: 'dispo', url: exe.browser_download_url, version: r.tag_name,
                 date: r.published_at || r.created_at || exe.updated_at || '', taille: exe.size };
      }
    }
    return null;
  }

  function chercherVersion() {
    var fini = false;
    var controle = null;
    var minuteur = null;
    function terminer(nouvelEtat) {
      if (fini) return;
      fini = true;
      clearTimeout(minuteur);
      etat = nouvelEtat;
      afficherEtat();
    }
    // Quoi qu'il arrive (réseau coupé, limite de GitHub, lenteur), « Recherche… » ne reste jamais affiché.
    minuteur = setTimeout(function () {
      terminer({ type: 'erreur' });
      try { if (controle) controle.abort(); } catch (e) { /* rien */ }
    }, DELAI);
    try {
      controle = typeof AbortController === 'function' ? new AbortController() : null;
      fetch(API, {
        headers: { Accept: 'application/vnd.github+json' },
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: controle ? controle.signal : undefined
      }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status); // 403, 429, 5xx… : on ne sait pas
        return r.json();
      }).then(function (liste) {
        terminer(lireListe(liste) || { type: 'bientot' });
      }).catch(function () {
        terminer({ type: 'erreur' });
      });
    } catch (e) {
      terminer({ type: 'erreur' });
    }
  }

  document.getElementById('langues').addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('button[data-langue]') : null;
    if (!b) return;
    var l = b.getAttribute('data-langue');
    try { window.localStorage.setItem(CLE, l); } catch (err) { /* ignoré */ }
    appliquerLangue(l);
  });

  appliquerLangue(langue);
  chercherVersion();
})();
