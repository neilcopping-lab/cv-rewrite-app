// My account, one section at a time.
//
// A sub menu at the top (My profile, Tools, Job search, My documents,
// Settings) shows one group of cards at a time, so the page isn't one long
// scroll. Links to a card (me.html#ai, #docs-card) open the right group.
// Other scripts still show and hide their own cards with the "hidden" class;
// the menu uses "tab-off", so the two never fight.
//
// My profile is the first group and always there (19 Dec 2026): profile.js
// fills it in, including any profile saved from a recruiter.
(function () {
  "use strict";
  var nav = document.getElementById("acct-tabs");
  if (!nav) return;
  var KEY = "cq-acct-tab";
  var buttons = [].slice.call(nav.querySelectorAll("button[data-tab]"));
  var cards = function () { return [].slice.call(document.querySelectorAll("main section[data-tab]")); };
  var current = null;

  // A group with nothing to show (all its cards hidden) keeps its button out of the way.
  function refresh() {
    buttons.forEach(function (b) {
      var any = cards().some(function (c) { return c.dataset.tab === b.dataset.tab && !c.classList.contains("hidden"); });
      b.classList.toggle("hidden", !any);
    });
    if (current && nav.querySelector('button[data-tab="' + current + '"].hidden')) show(first(), true);
  }
  function first() {
    var b = buttons.filter(function (x) { return !x.classList.contains("hidden"); })[0];
    return b ? b.dataset.tab : "tools";
  }
  function show(tab, quiet) {
    current = tab;
    cards().forEach(function (c) { c.classList.toggle("tab-off", c.dataset.tab !== tab); });
    buttons.forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.tab === tab ? "true" : "false"); });
    if (!quiet) { try { sessionStorage.setItem(KEY, tab); } catch (_) {} nav.scrollIntoView({ block: "nearest" }); }
  }
  buttons.forEach(function (b) { b.addEventListener("click", function () { show(b.dataset.tab); if (history.replaceState) history.replaceState(null, "", location.pathname + location.search); }); });

  // Open the group a link points at, then go to the card.
  function fromHash() {
    var id = (location.hash || "").slice(1);
    var target = id && document.getElementById(id);
    var sec = target && target.closest && target.closest("section[data-tab]");
    if (!sec) return false;
    sec.classList.remove("hidden");
    show(sec.dataset.tab, true);
    setTimeout(function () { target.scrollIntoView({ block: "start" }); }, 50);
    return true;
  }
  window.addEventListener("hashchange", fromHash);

  // Watch the cards other scripts reveal after sign-in checks finish.
  if (window.MutationObserver) {
    var mo = new MutationObserver(function () { refresh(); });
    cards().forEach(function (c) { mo.observe(c, { attributes: true, attributeFilter: ["class"] }); });
    // The job hunt cards arrive a moment later.
    setTimeout(function () { cards().forEach(function (c) { mo.observe(c, { attributes: true, attributeFilter: ["class"] }); }); refresh(); }, 600);
  }
  refresh();
  var saved = null; try { saved = sessionStorage.getItem(KEY); } catch (_) {}
  if (!fromHash()) show(saved && nav.querySelector('button[data-tab="' + saved + '"]:not(.hidden)') ? saved : first(), true);

  // My profile (the Live CV look and the video highlights reel) is filled in by profile.js.
})();
