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

  var loaded = false;
  var sending = false;
  var statusEl = document.createElement("p");
  statusEl.className = "status";
  statusEl.setAttribute("role", "status");
  timeline.parentNode.insertBefore(statusEl, timeline);

  function setStatus(msg, withRefresh) {
    statusEl.textContent = msg || "";
    if (withRefresh) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = "Refresh";
      b.addEventListener("click", function () { loadMutts(); });
      statusEl.appendChild(document.createTextNode(" "));
      statusEl.appendChild(b);
    }
  }

  function renderTimeline() {
    if (!mutts.length) {
      timeline.innerHTML = loaded ? '<p class="empty">No mutts yet.</p>' : "";
      return;
    }
    timeline.innerHTML = mutts.map(function (p) {
      return '<div class="post"><p class="meta"><span class="name">@' +
        escapeHtml(p.name) + '</span><span class="when">' +
        escapeHtml(formatWhen(p.ts)) + '</span></p><p class="body">' +
        escapeHtml(p.body) + "</p></div>";
    }).join("");
  }

  var TIMEOUT_MS = 10000;
  function fetchT(url, opts) {
    var ctl = new AbortController();
    var t = setTimeout(function () { ctl.abort(); }, TIMEOUT_MS);
    opts = opts || {};
    opts.signal = ctl.signal;
    return fetch(url, opts).then(
      function (r) { clearTimeout(t); return r; },
      function (e) { clearTimeout(t); throw e; }
    );
  }

  function loadMutts() {
    setStatus("Loading\u2026");
    fetchT("/api/mutts")
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .then(function (rows) {
        mutts = rows;
        loaded = true;
        setStatus("");
        renderTimeline();
      })
      .catch(function () {
        setStatus("Couldn't load mutts.", true);
      });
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
      if (sending) return;
      sending = true;
      composer.readOnly = true;
      setStatus("Sending\u2026");
      fetchT("/api/mutts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: n, body: body })
      })
        .then(function (r) {
          if (!r.ok) throw new Error("HTTP " + r.status);
          return r.json();
        })
        .then(function (created) {
          mutts.unshift(created);
          composer.value = "";
          setStatus("");
          renderTimeline();
        })
        .catch(function () {
          // Delivery uncertain: the server may have saved it. Keep the draft,
          // never auto-resend; the person refreshes and decides.
          setStatus("Delivery uncertain \u2014 your draft is kept. Refresh to check before sending again.", true);
        })
        .then(function () {
          sending = false;
          composer.readOnly = false;
        });
    }
  });

  loadMutts();
})();
