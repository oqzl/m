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
      return '<div class="post"' + (p.id ? ' id="m-' + escapeHtml(p.id) + '"' : "") + '><p class="meta"><span class="name">@' +
        escapeHtml(p.name) + '</span><span class="when">' +
        escapeHtml(formatWhen(p.ts)) + '</span></p><p class="body">' +
        escapeHtml(p.body) + "</p></div>";
    }).join("");
  }

  var TIMEOUT_MS = 10000;
  // Timer stays armed through body consumption (r.json()) and is cleared in finally.
  // withStatus=true resolves {status, data}; failures carry e.status.
  function fetchJsonT(url, opts, withStatus) {
    var ctl = new AbortController();
    var t = setTimeout(function () { ctl.abort(); }, TIMEOUT_MS);
    opts = opts || {};
    opts.signal = ctl.signal;
    return fetch(url, opts)
      .then(function (r) {
        if (!r.ok) { var e = new Error("HTTP " + r.status); e.status = r.status; throw e; }
        return r.json().then(function (d) { return withStatus ? { status: r.status, data: d } : d; });
      })
      .then(
        function (j) { clearTimeout(t); return j; },
        function (e) { clearTimeout(t); throw e; }
      );
  }

  // One UUID per send intent. Kept with an uncertain draft; reused only for an
  // unchanged-body manual retry; rotated on edit/clear. Never auto-resent.
  var intent = null; // {key, name, body, uncertain}
  function newKey() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var a = new Uint8Array(16);
    crypto.getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return (b < 16 ? "0" : "") + b.toString(16); }).join("");
  }
  function dropIntent() { intent = null; }

  composer.addEventListener("input", function () {
    if (intent && composer.value.trim() !== intent.body) {
      if (intent.uncertain) setStatus(""); // old warning must not describe new text
      dropIntent();
    }
  });
  nameInput.addEventListener("input", function () {
    if (intent && nameInput.value.trim().replace(/^@+/, "") !== intent.name) {
      if (intent.uncertain) setStatus("");
      dropIntent();
    }
  });

  function loadMutts() {
    setStatus("Loading\u2026");
    fetchJsonT("/api/mutts")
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
      if (!intent || intent.body !== body || intent.name !== n) {
        intent = { key: newKey(), name: n, body: body, uncertain: false };
      }
      var cur = intent;
      fetchJsonT("/api/mutts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: n, body: body, client_request_id: cur.key })
      }, true)
        .then(function (res) {
          var created = res.data;
          composer.value = "";
          dropIntent();
          if (res.status === 200) {
            // Replay of an earlier delivery: keep one copy in the feed.
            var known = created.id && mutts.some(function (m) { return m.id === created.id; });
            if (known) {
              setStatus("Already posted. ");
              var a = document.createElement("a");
              a.href = "#m-" + created.id;
              a.textContent = "Show";
              a.addEventListener("click", function (ev) {
                ev.preventDefault();
                var el = document.getElementById("m-" + created.id);
                if (el) { el.scrollIntoView({ block: "center" }); el.style.outline = "1px solid #7d8896"; setTimeout(function () { el.style.outline = ""; }, 2000); }
              });
              statusEl.appendChild(a);
            } else {
              setStatus("Already posted."); // no link: not in the loaded feed
            }
            return;
          }
          mutts.unshift(created);
          setStatus("");
          renderTimeline();
        })
        .catch(function (e) {
          if (e && e.status === 409) {
            // Key was used for different text: the edited draft was NOT posted.
            dropIntent();
            setStatus("Edited draft not posted \u2014 your draft is kept. Press Enter to send it as new.");
            return;
          }
          // Delivery uncertain: the server may have saved it. Keep the draft and
          // key; never auto-resend. Same text + Enter = manual retry, same key.
          if (intent === cur) cur.uncertain = true;
          setStatus("Delivery uncertain \u2014 your draft is kept. Refresh to check, or press Enter to retry safely.", true);
        })
        .then(function () {
          sending = false;
          composer.readOnly = false;
        });
    }
  });

  loadMutts();
})();
