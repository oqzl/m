(function () {
  var LS_NAME = "m-name";

  var nameInput = document.getElementById("username");
  var composer = document.getElementById("composer");
  var timeline = document.getElementById("timeline");

  function currentName() {
    try { return localStorage.getItem(LS_NAME) || ""; } catch (e) { return ""; }
  }
  function saveName() {
    var n = nameInput.value.trim().replace(/^@+/, "");
    try { localStorage.setItem(LS_NAME, n); } catch (e) {}
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function formatWhen(ts) {
    if (!ts) return "";
    var d = new Date(ts);
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) +
      " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }

  var mutts = [];

  function renderTimeline() {
    timeline.innerHTML = mutts.map(function (p) {
      return '<div class="post"><p class="meta"><span class="name">@' +
        escapeHtml(p.name) + '</span><span class="when">' +
        escapeHtml(formatWhen(p.ts)) + '</span></p><p class="body">' +
        escapeHtml(p.body) + "</p></div>";
    }).join("");
  }

  function loadMutts() {
    fetch("/api/mutts")
      .then(function (r) { return r.json(); })
      .then(function (rows) {
        mutts = rows;
        renderTimeline();
      })
      .catch(function () {});
  }

  nameInput.value = currentName();
  nameInput.addEventListener("change", saveName);
  nameInput.addEventListener("keydown", function (e) {
    if (e.key === "Enter") { e.preventDefault(); saveName(); composer.focus(); }
  });

  composer.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      saveName();
      var n = currentName();
      var body = composer.value.trim();
      if (!n) { nameInput.focus(); return; }
      if (!body) return;
      fetch("/api/mutts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: n, body: body })
      })
        .then(function (r) { return r.json(); })
        .then(function (created) {
          mutts.unshift(created);
          composer.value = "";
          renderTimeline();
        })
        .catch(function () {});
    }
  });

  loadMutts();
})();
