// The design gallery on the CV Rewrite promo pages: filter by how loud, and
// open a design to see every page.
(function () {
  var box = document.getElementById("cvx-box"), cards = [].slice.call(document.querySelectorAll(".cvx-card"));
  var chips = [].slice.call(document.querySelectorAll(".cvx-chips button"));
  chips.forEach(function (c) {
    c.addEventListener("click", function () {
      chips.forEach(function (o) { o.setAttribute("aria-pressed", String(o === c)); });
      cards.forEach(function (d) { d.hidden = Boolean(c.dataset.loud) && d.dataset.loud !== c.dataset.loud; });
    });
  });
  if (!box || !box.showModal) return;
  var pages = box.querySelector(".cvx-pages");
  cards.forEach(function (d) {
    d.addEventListener("click", function () {
      document.getElementById("cvx-name").textContent = d.dataset.name;
      pages.textContent = "";
      for (var i = 1; i <= Number(d.dataset.pages); i++) {
        var im = new Image(); im.width = 1000; im.height = 1414;
        im.alt = d.dataset.name + ", page " + i; im.src = d.dataset.img + "-" + i + "-big.webp"; pages.appendChild(im);
      }
      box.showModal(); box.scrollTop = 0;
    });
  });
  box.querySelector(".cvx-x").addEventListener("click", function () { box.close(); });
  box.addEventListener("click", function (e) { if (e.target === box) box.close(); });
})();
