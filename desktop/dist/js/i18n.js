/* INSELLERS VPN: семь языков сайта. Русские тексты остаются исходными в коде, а
   /i18n/{lang}.json содержит переводы. Язык выбирается кнопкой «Сохранить язык»
   (localStorage ins_lang), затем передаётся нативному приложению и серверу.
   Админка и элементы [data-noi18n] не переводятся. */
(function () {
  'use strict';
  var KEY = 'ins_lang';
  var LANGS = ['ru', 'zh', 'en', 'tg', 'uz', 'hi', 'fa'];
  var HTML_LANG = { ru: 'ru', zh: 'zh-CN', en: 'en', tg: 'tg', uz: 'uz', hi: 'hi', fa: 'fa-AF' };
  var CYR = /[А-Яа-яЁё]/;
  var D = {}, FALLBACK = {}, RX = null;
  var SHORT = /^(в|и|и в|для|до|за|из|или|на|нет|от|с|раз|час|Вам|ИЗ|ЕЩЁ)$/;

  function normalize(raw) {
    var s = String(raw || '').toLowerCase().replace('_', '-');
    if (LANGS.indexOf(s) >= 0) return s;
    if (/^(ru|uk|be|kk|mo)(?:-|$)/.test(s)) return 'ru';
    if (/^zh(?:-|$)/.test(s)) return 'zh';
    if (/^tg(?:-|$)/.test(s)) return 'tg';
    if (/^uz(?:-|$)/.test(s)) return 'uz';
    if (/^hi(?:-|$)/.test(s)) return 'hi';
    if (/^(fa|prs|af)(?:-|$)/.test(s)) return 'fa';
    if (/^en(?:-|$)/.test(s)) return 'en';
    return 'en';
  }

  function detect() {
    try {
      var native = window.InsellersNative;
      var nativeLang = native && native.getLang ? normalize(native.getLang()) : '';
      if (LANGS.indexOf(nativeLang) >= 0) {
        try { localStorage.setItem(KEY, nativeLang); } catch (e) {}
        return nativeLang;
      }
    } catch (e) {}
    try {
      var saved = localStorage.getItem(KEY);
      if (saved && LANGS.indexOf(saved) >= 0) return saved;
    } catch (e) {}
    var lc = '';
    try {
      var u = window.Telegram && Telegram.WebApp && Telegram.WebApp.initDataUnsafe && Telegram.WebApp.initDataUnsafe.user;
      lc = (u && u.language_code) || '';
    } catch (e) {}
    if (!lc) lc = (navigator.languages && navigator.languages[0]) || navigator.language || 'ru';
    return normalize(lc);
  }

  function applyDocumentLanguage(lang) {
    document.documentElement.setAttribute('lang', HTML_LANG[lang] || lang);
    document.documentElement.setAttribute('dir', lang === 'fa' ? 'rtl' : 'ltr');
  }

  function own(d, key) {
    return !!(d && Object.prototype.hasOwnProperty.call(d, key));
  }

  function lookup(key) {
    if (own(D, key)) return D[key];
    if (LANG !== 'en' && own(FALLBACK, key)) return FALLBACK[key];
    return null;
  }

  function esc(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function build() {
    var keys = Object.keys(D);
    Object.keys(FALLBACK).forEach(function (k) { if (keys.indexOf(k) < 0) keys.push(k); });
    keys = keys.filter(function (k) { return k.length >= 1 && !SHORT.test(k); });
    keys.sort(function (a, b) { return b.length - a.length; });
    RX = keys.length ? new RegExp('(^|[^А-Яа-яЁё])(' + keys.map(esc).join('|') + ')(?![А-Яа-яЁё])', 'g') : null;
  }

  function tr(text) {
    if (LANG === 'ru' || !text || !CYR.test(text)) return text;
    var t = String(text).trim();
    if (!t) return text;
    var exact = lookup(t);
    if (exact != null) return String(text).replace(t, exact);
    if (!RX) return text;
    var prev, out = String(text), n = 0;
    do {
      prev = out;
      out = out.replace(RX, function (m, p, k) {
        var v = lookup(k);
        return p + (v != null ? v : k);
      });
    } while (out !== prev && ++n < 3);
    return out;
  }

  function loadJson(lang) {
    try {
      var x = new XMLHttpRequest();
      x.open('GET', '/i18n/' + lang + '.json?v=' + (window.__INS_I18N_V || 1), false);
      x.send(null);
      if (x.status === 200) return JSON.parse(x.responseText) || {};
    } catch (e) {}
    return {};
  }

  var LANG = detect();
  window.INS_LANG = LANG;
  window.__INS_LANG_EN = LANG === 'en';
  applyDocumentLanguage(LANG);
  window.insSetLang = function (lang) {
    lang = normalize(lang);
    if (LANGS.indexOf(lang) < 0) return;
    try { localStorage.setItem(KEY, lang); } catch (e) {}
    try {
      if (window.InsellersNative && window.InsellersNative.setLang) window.InsellersNative.setLang(lang);
    } catch (e) {}
  };
  window.T = function (s) { return s; };
  if (LANG === 'ru') return;

  D = loadJson(LANG);
  if (LANG !== 'en') FALLBACK = loadJson('en');
  build();
  window.T = tr;
  window.__insTr = tr;

  var ATTRS = ['placeholder', 'title', 'aria-label', 'data-tip', 'alt'];
  function skip(el) {
    for (var e = el; e && e.nodeType === 1; e = e.parentNode) {
      if (e.tagName === 'SCRIPT' || e.tagName === 'STYLE' || e.tagName === 'TEXTAREA' || e.isContentEditable) return true;
      if (e.classList && (e.classList.contains('sheet-admin') || e.hasAttribute('data-noi18n'))) return true;
    }
    return false;
  }
  function doText(n) {
    if (!n || n.nodeType !== 3 || !CYR.test(n.data)) return;
    if (n.__insLast === n.data) return;
    n.__insLast = n.data;
    if (skip(n.parentNode)) return;
    if (n.data.trim().length < 2 && n.parentNode && n.parentNode.parentNode && n.parentNode.parentNode.childNodes.length > 2) return;
    var v = tr(n.data);
    if (v !== n.data) {
      n.data = v;
      n.__insLast = v;
    }
  }
  function setAttr(el, name, value) {
    var seen = el.__insAttrs || (el.__insAttrs = {});
    if (seen[name] === value) return;
    seen[name] = value;
    var v = tr(value);
    if (v !== value) {
      el.setAttribute(name, v);
      seen[name] = v;
    }
  }
  function doEl(el) {
    if (!el || el.nodeType !== 1) return;
    if ((el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') && !skip(el.parentNode)) {
      var ph = el.getAttribute('placeholder');
      if (ph && CYR.test(ph)) setAttr(el, 'placeholder', ph);
    }
    if (skip(el)) return;
    for (var i = 0; i < ATTRS.length; i++) {
      var a = el.getAttribute(ATTRS[i]);
      if (a && CYR.test(a)) setAttr(el, ATTRS[i], a);
    }
    if (el.tagName === 'INPUT' && (el.type === 'button' || el.type === 'submit') && CYR.test(el.value)) {
      var seen = el.__insValue;
      if (seen !== el.value) {
        el.__insValue = el.value;
        var v = tr(el.value);
        el.value = v;
        el.__insValue = v;
      }
    }
  }
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { doText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    if (root.nodeType === 1) {
      if (skip(root)) return;
      doEl(root);
    }
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, null), n;
    while ((n = w.nextNode())) {
      if (n.nodeType === 3) doText(n);
      else doEl(n);
    }
  }
  function start() {
    walk(document.body);
    if (CYR.test(document.title)) document.title = tr(document.title);
    new MutationObserver(function (ms) {
      for (var i = 0; i < ms.length; i++) {
        var m = ms[i];
        if (m.type === 'characterData') doText(m.target);
        else if (m.type === 'attributes') doEl(m.target);
        else for (var j = 0; j < m.addedNodes.length; j++) walk(m.addedNodes[j]);
      }
    }).observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRS
    });
  }

  function wrapTg() {
    var tg = window.Telegram && Telegram.WebApp;
    if (!tg || tg.__insTr) return;
    tg.__insTr = 1;
    ['showAlert', 'showConfirm'].forEach(function (f) {
      var o = tg[f];
      if (o) tg[f] = function (m) {
        var a = [].slice.call(arguments);
        a[0] = tr(String(m || ''));
        return o.apply(tg, a);
      };
    });
    var op = tg.showPopup;
    if (op) tg.showPopup = function (p) {
      var a = [].slice.call(arguments);
      p = Object.assign({}, p || {});
      if (p.title) p.title = tr(p.title);
      if (p.message) p.message = tr(p.message);
      if (p.buttons) p.buttons = p.buttons.map(function (b) {
        return b && b.text ? Object.assign({}, b, { text: tr(b.text) }) : b;
      });
      a[0] = p;
      return op.apply(tg, a);
    };
  }
  var oa = window.alert, oc = window.confirm;
  window.alert = function (m) { return oa.call(window, tr(String(m))); };
  window.confirm = function (m) { return oc.call(window, tr(String(m))); };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { wrapTg(); start(); });
  } else {
    wrapTg();
    start();
  }
})();
