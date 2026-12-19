// Chargé dans <head>, avant l'affichage : choisit la langue et pose lang/dir tout de suite,
// pour éviter de voir du français puis un passage en arabe (droite à gauche).
// Aucun cookie ; seul le choix de langue est gardé dans le navigateur (localStorage).
(function () {
  'use strict';
  var LANGUES = ['fr', 'ar', 'en'];
  var CLE = 'occary-langue';

  function choisir() {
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

  var langue = choisir();
  document.documentElement.setAttribute('lang', langue);
  document.documentElement.setAttribute('dir', langue === 'ar' ? 'rtl' : 'ltr');
  window.OCCARY = { langues: LANGUES, cle: CLE, langueInitiale: langue };
})();
