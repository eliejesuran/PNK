/* SPDX-License-Identifier: AGPL-3.0-or-later */
/* The Swamp — mode nuit (« Night »). Chargé bloquant dans <head> pour appliquer le thème avant le premier affichage. */
(function () {
  'use strict';
  var KEY = 'swamp_theme';
  var root = document.documentElement;

  function read() {
    try { return window.localStorage.getItem(KEY); } catch (e) { return null; }
  }
  function write(value) {
    try { window.localStorage.setItem(KEY, value); } catch (e) { /* stockage indisponible : le choix ne dure que la page */ }
  }
  function apply(night) {
    if (night) root.setAttribute('data-theme', 'night');
    else root.removeAttribute('data-theme');
    var buttons = document.querySelectorAll('[data-theme-toggle]');
    for (var i = 0; i < buttons.length; i++) buttons[i].setAttribute('aria-pressed', night ? 'true' : 'false');
  }

  apply(read() === 'night');
  // Les boutons n’existent pas encore dans <head> : on synchronise leur état une fois la page chargée.
  document.addEventListener('DOMContentLoaded', function () { apply(root.getAttribute('data-theme') === 'night'); });
  document.addEventListener('click', function (e) {
    var button = e.target && e.target.closest ? e.target.closest('[data-theme-toggle]') : null;
    if (!button) return;
    var night = root.getAttribute('data-theme') !== 'night';
    apply(night);
    write(night ? 'night' : 'light');
  });
})();
