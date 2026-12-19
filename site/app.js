// Page de téléchargement d'OCCARY : langue + dernière version publiée sur GitHub.
// Aucune statistique, aucun cookie ; seul le choix de langue est gardé dans le navigateur (localStorage).
(function () {
  'use strict';

  var API = 'https://api.github.com/repos/Hamza-yan/SmartStock-releases/releases/latest';
  var PREFIXE_SUR = 'https://github.com/Hamza-yan/SmartStock-releases/';
  var LANGUES = ['fr', 'ar', 'en'];
  var CLE = 'occary-langue';

  var langue = 'fr';
  var etat = { type: 'chargement' }; // chargement | bientot | dispo

  function choisirLangue() {
    try {
      var gardee = window.localStorage.getItem(CLE);
      if (LANGUES.indexOf(gardee) !== -1) return gardee;
    } catch (e) { /* stockage refusé : on s'en passe */ }
    var liste = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'fr'];
    for (var i = 0; i < liste.length; i++) {
      var c = String(liste[i]).toLowerCase();
      if (c.indexOf('ar') === 0) return 'ar';
      if (c.indexOf('en') === 0) return 'en';
      if (c.indexOf('fr') === 0) return 'fr';
    }
    return 'fr';
  }

  function t(cle) { return TEXTES[langue][cle]; }

  function formatDate(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var loc = langue === 'ar' ? 'ar-u-nu-latn' : langue;
    try { return new Intl.DateTimeFormat(loc, { dateStyle: 'long' }).format(d); }
    catch (e) { return d.toISOString().slice(0, 10); }
  }

  function formatTaille(octets) {
    if (!(octets > 0)) return '';
    var mo = octets / 1048576;
    var n = mo >= 100 ? Math.round(mo) : Math.round(mo * 10) / 10;
    var txt;
    try { txt = n.toLocaleString(langue === 'ar' ? 'ar-u-nu-latn' : langue); } catch (e) { txt = String(n); }
    return t('taille_mo').replace('{n}', txt);
  }

  function afficherEtat() {
    var bouton = document.getElementById('bouton');
    var bientot = document.getElementById('bientot');
    var meta = document.getElementById('meta');
    var chargement = document.getElementById('chargement');
    bouton.hidden = etat.type !== 'dispo';
    bientot.hidden = etat.type !== 'bientot';
    chargement.hidden = etat.type !== 'chargement';
    meta.hidden = etat.type !== 'dispo';
    if (etat.type === 'dispo') {
      bouton.setAttribute('href', etat.url);
      var ligne = t('meta_version').replace('{version}', etat.version)
        .replace('{date}', formatDate(etat.date)).replace('{taille}', formatTaille(etat.taille));
      // Une date ou une taille inconnue ne laisse pas de « · » orphelin.
      // Chaque morceau est isolé (<bdi>) pour que l'ordre reste juste en arabe, où chiffres et lettres latines se mêlent.
      var morceaux = ligne.split(' · ').filter(function (p) { return p.trim() !== ''; });
      meta.textContent = '';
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
      boutons[j].setAttribute('aria-pressed', boutons[j].getAttribute('data-langue') === langue ? 'true' : 'false');
    }
    document.getElementById('langues').setAttribute('aria-label', t('langue_label'));
    afficherEtat();
  }

  function lireRelease(json) {
    if (!json || typeof json.tag_name !== 'string' || !Array.isArray(json.assets)) return null;
    for (var i = 0; i < json.assets.length; i++) {
      var a = json.assets[i];
      if (a && typeof a.name === 'string' && /\.exe$/i.test(a.name) &&
          typeof a.browser_download_url === 'string' && a.browser_download_url.indexOf(PREFIXE_SUR) === 0) {
        return {
          type: 'dispo',
          url: a.browser_download_url,
          version: json.tag_name,
          date: json.published_at || a.updated_at || '',
          taille: a.size
        };
      }
    }
    return null;
  }

  function chercherVersion() {
    var controle = typeof AbortController === 'function' ? new AbortController() : null;
    var minuteur = setTimeout(function () { if (controle) controle.abort(); }, 8000);
    fetch(API, {
      headers: { Accept: 'application/vnd.github+json' },
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: controle ? controle.signal : undefined
    }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status); // 404 : aucune release ; 403 : limite atteinte
      return r.json();
    }).then(function (json) {
      etat = lireRelease(json) || { type: 'bientot' };
    }).catch(function () {
      etat = { type: 'bientot' };
    }).then(function () {
      clearTimeout(minuteur);
      afficherEtat();
    });
  }

  document.getElementById('langues').addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('button[data-langue]') : null;
    if (!b) return;
    var l = b.getAttribute('data-langue');
    try { window.localStorage.setItem(CLE, l); } catch (err) { /* ignoré */ }
    appliquerLangue(l);
  });

  appliquerLangue(choisirLangue());
  chercherVersion();
})();
