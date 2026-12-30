// The Partner Portal in the browser (inlined into /list-your-business by
// portal.mjs). Talks to the MyPlanning.ai API for codes, the listing and
// photo uploads, and to the vendor directory (search-only key) for search.
(function () {
  var cfg = JSON.parse(document.getElementById("portal-config").textContent);
  var root = document.getElementById("portal");
  var $ = function (sel) { return root.querySelector(sel); };
  var $$ = function (sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); };
  var TOKEN_KEY = "mp_portal_token";
  var STEP_NAMES = ["Business", "Location", "Photos", "Pricing", "Contact", "Review"];
  var PHOTO_MAX_SIDE = 2000, PHOTO_TARGET = 900 * 1024, PICK_MAX = 30 * 1024 * 1024;

  var S = {
    vendor: null,          // the listing being claimed: {vendor_id, name, location, masked_email, domain, ...}
    code: null,            // {purpose, vendor_id, email, name, note, back}
    token: "", mode: "", live: false, slug: "", pendingAt: "",
    options: null, values: {}, step: 1, dupChecked: false, busy: false, visited: {}, triedSubmit: false,
  };

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  // The first page is cream; the rest are blue with the logo, as in the
  // original Partner Portal. The progress line and steps show in the form only.
  function show(name) {
    $$("[data-screen]").forEach(function (s) { s.hidden = s.getAttribute("data-screen") !== name; });
    var first = name === "start";
    document.body.classList.toggle("pp-cream", first);
    document.body.classList.toggle("pp-teal", !first);
    $("[data-col]").hidden = first;
    $("[data-prog]").hidden = name !== "form";
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function say(which, text, kind) { var m = $("[data-msg-" + which + "]"); if (!m) return; m.textContent = text || ""; m.className = kind === "err" ? "err" : "ok"; }
  function busy(btn, on, label) {
    S.busy = on;
    if (!btn) return;
    if (on) { btn.dataset.html = btn.innerHTML; btn.textContent = label || "Please Wait..."; btn.disabled = true; }
    else { if (btn.dataset.html) btn.innerHTML = btn.dataset.html; btn.disabled = false; }
  }
  var CHEV = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';
  function api(path, opts) {
    opts = opts || {};
    var url = cfg.api + path;
    if (opts.token) url += (url.indexOf("?") === -1 ? "?" : "&") + "t=" + encodeURIComponent(opts.token);
    var init = { method: opts.method || "GET", headers: {} };
    if (opts.body !== undefined) { init.headers["Content-Type"] = "application/json"; init.body = JSON.stringify(opts.body); }
    return fetch(url, init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw new Error(typeof j.detail === "string" ? j.detail : "Something went wrong. Please try again.");
        return j;
      });
    }, function () { throw new Error("We couldn't reach MyPlanning.ai. Please check your connection and try again."); });
  }
  function emailOk(s) { return /^[^\s@<>"',;]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,24}$/.test(String(s || "").trim()); }

  // ── Start: find the business ─────────────────────────────────────────────
  var qIn = $("[data-q]"), resultsEl = $("[data-results]"), qTimer = null, qSeq = 0;
  function algolia(body) {
    return fetch("https://" + cfg.algoliaApp + "-dsn.algolia.net/1/indexes/" + encodeURIComponent(cfg.algoliaIndex) + "/query", {
      method: "POST",
      headers: { "X-Algolia-Application-Id": cfg.algoliaApp, "X-Algolia-API-Key": cfg.algoliaKey, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).then(function (r) { return r.ok ? r.json() : { hits: [] }; }).catch(function () { return { hits: [] }; });
  }
  function firstImage(h) {
    if (h.cloudflareImages && h.cloudflareImages.length) return h.cloudflareImages[0];
    if (h.imageSlots) { for (var i = 0; i < h.imageSlots.length; i++) if (h.imageSlots[i]) return h.imageSlots[i]; }
    return "";
  }
  function resultRow(h, label, onPick) {
    var li = el("li", "res");
    var img = firstImage(h);
    if (img) { var im = el("img"); im.src = img; im.alt = ""; im.loading = "lazy"; im.onerror = function () { im.replaceWith(el("span", "ni")); }; li.appendChild(im); }
    else li.appendChild(el("span", "ni"));
    // Name across the full width, then category and city, then the button.
    var t = el("div", "tx"); t.appendChild(el("div", "n", String(h.name || "")));
    t.appendChild(el("div", "m", [h.category, h.location].filter(Boolean).join(" · ")));
    var b = el("button", "go", label); b.type = "button"; b.addEventListener("click", onPick); t.appendChild(b);
    li.appendChild(t);
    return li;
  }
  function search(q) {
    var mine = ++qSeq;
    algolia({ query: q, hitsPerPage: 8, filters: "availableForBrowse:true",
              attributesToRetrieve: ["name", "location", "category", "objectID", "cloudflareImages", "imageSlots"], attributesToHighlight: [] })
      .then(function (j) {
        if (mine !== qSeq) return;
        resultsEl.textContent = "";
        (j.hits || []).forEach(function (h) {
          resultsEl.appendChild(resultRow(h, "This Is My Business", function () { startClaim(String(h.objectID)); }));
        });
        say("start", (j.hits || []).length ? "" : "We couldn't find a match. Try a shorter name, or add your business below.");
      });
  }
  qIn.addEventListener("input", function () {
    var q = qIn.value.trim(); clearTimeout(qTimer);
    if (q.length < 2) { resultsEl.textContent = ""; say("start", ""); return; }
    qTimer = setTimeout(function () { search(q); }, 250);
  });
  $$("[data-back-start]").forEach(function (b) { b.addEventListener("click", function () { show("start"); }); });

  // ── Claim ────────────────────────────────────────────────────────────────
  function startClaim(id) {
    say("start", "Loading...");
    api("/portal/lookup", { method: "POST", body: { vendor_id: id } }).then(function (v) {
      say("start", "");
      S.vendor = v;
      $("[data-claim-title]").textContent = "Confirm It's You: " + v.name;
      $("[data-claim-requested]").hidden = !v.claim_requested;
      $("[data-route-file]").hidden = !v.has_email;
      $("[data-masked]").textContent = v.masked_email || "";
      $("[data-route-none]").hidden = v.has_email;
      say("claim", "");
      show("claim");
    }).catch(function (e) { say("start", e.message, "err"); });
  }
  function sendCode(c, btn, msgWhich) {
    busy(btn, true, "Sending...");
    say(msgWhich, "");
    return api("/portal/code/send", { method: "POST", body: { purpose: c.purpose, vendor_id: c.vendor_id || "", email: c.email || "" } })
      .then(function (r) {
        S.code = c;
        $("[data-code-to]").textContent = r.to || "your email";
        $("[data-code]").value = ""; say("code", "");
        show("code"); setTimeout(function () { $("[data-code]").focus(); }, 300);
      })
      .catch(function (e) { say(msgWhich, e.message, "err"); })
      .then(function () { busy(btn, false); });
  }
  $("[data-send-file]").addEventListener("click", function (e) {
    sendCode({ purpose: "claim", vendor_id: S.vendor.vendor_id, email: "", back: "claim" }, e.currentTarget, "claim");
  });
  $("[data-go-request]").addEventListener("click", function () { say("request", ""); show("request"); });
  $("[data-back-claim]").addEventListener("click", function () { show("claim"); });
  // No code here: the new email is reviewed by our team, who update the
  // listing and then email the vendor at the new address.
  $("[data-rq-send]").addEventListener("click", function (e) {
    var name = $("[data-rq-name]").value.trim(), em = $("[data-rq-email]").value.trim();
    if (name.length < 2) { say("request", "Please enter your name.", "err"); return; }
    if (!emailOk(em)) { say("request", "Please enter a valid email address.", "err"); return; }
    var btn = e.currentTarget; busy(btn, true, "Sending...");
    api("/portal/request-email", { method: "POST", body: { vendor_id: S.vendor.vendor_id, name: name, email: em, note: $("[data-rq-note]").value.trim() } })
      .then(function (r) { $("[data-requested-to]").textContent = r.to || em; show("requested"); })
      .catch(function (err) { say("request", err.message, "err"); })
      .then(function () { busy(btn, false); });
  });

  // ── A new business ───────────────────────────────────────────────────────
  $("[data-go-new]").addEventListener("click", function () {
    try { sessionStorage.setItem("mp_portal_newname", qIn.value.trim()); } catch (e) { /* private mode */ }
    say("newmail", ""); show("newmail");
  });
  $("[data-nm-send]").addEventListener("click", function (e) {
    var em = $("[data-nm-email]").value.trim();
    if (!emailOk(em)) { say("newmail", "Please enter a valid email address.", "err"); return; }
    sendCode({ purpose: "new", email: em, back: "newmail" }, e.currentTarget, "newmail");
  });

  // ── The code ─────────────────────────────────────────────────────────────
  var codeIn = $("[data-code]");
  codeIn.addEventListener("input", function () { codeIn.value = codeIn.value.replace(/\D/g, "").slice(0, 6); });
  codeIn.addEventListener("keydown", function (e) { if (e.key === "Enter") $("[data-verify]").click(); });
  $("[data-code-back]").addEventListener("click", function () { show(S.code ? S.code.back : "start"); });
  $("[data-resend]").addEventListener("click", function (e) { if (S.code) sendCode(S.code, e.currentTarget, "code"); });
  $("[data-verify]").addEventListener("click", function (e) {
    var c = S.code, code = codeIn.value.trim();
    if (!c) { show("start"); return; }
    if (code.length !== 6) { say("code", "Please enter the 6-digit code.", "err"); return; }
    var btn = e.currentTarget; busy(btn, true, "Checking...");
    api("/portal/code/verify", { method: "POST", body: { purpose: c.purpose, vendor_id: c.vendor_id || "", email: c.email || "", code: code, name: c.name || "", note: c.note || "" } })
      .then(function (r) {
        if (r.requested) { $("[data-requested-to]").textContent = c.email; show("requested"); return; }
        useToken(r.token);
        return openForm();
      })
      .catch(function (err) { say("code", err.message, "err"); })
      .then(function () { busy(btn, false); });
  });

  function useToken(t) {
    S.token = t;
    try { sessionStorage.setItem(TOKEN_KEY, t); } catch (e) { /* private mode */ }
    try { history.replaceState(null, "", "/list-your-business/edit"); } catch (e) { /* ignore */ }
  }

  // ── The form ─────────────────────────────────────────────────────────────
  function loadOptions() {
    if (S.options) return Promise.resolve(S.options);
    return api("/portal/options").then(function (o) { S.options = o; return o; });
  }
  function openForm() {
    show("form"); say("form", "Loading your listing...");
    return Promise.all([loadOptions(), api("/portal/listing", { token: S.token })]).then(function (res) {
      var o = res[0], l = res[1];
      S.mode = l.mode; S.live = !!l.live; S.slug = l.slug || ""; S.pendingAt = l.submitted_at || "";
      S.values = Object.assign({ also_serves: [], photos: [] }, l.values || {});
      S.dupChecked = l.mode !== "new";
      if (l.mode === "new" && !S.values.name) {
        try { S.values.name = sessionStorage.getItem("mp_portal_newname") || ""; } catch (e) { /* private mode */ }
      }
      var note = $("[data-form-note]");
      if (l.mode === "edit" && l.live) {
        note.textContent = (l.pending ? "You have changes waiting for review" + (S.pendingAt ? " from " + new Date(S.pendingAt).toLocaleDateString("en-US") : "") + ". Submitting again replaces them. " : "")
          + "Your listing stays as it is until our team reviews your changes, usually within 48 hours.";
        note.hidden = false;
      } else note.hidden = true;
      fillSelects(o);
      writeValues();
      S.step = 1; S.visited = {}; S.triedSubmit = false; renderStep(); say("form", "");
    }).catch(function (e) {
      say("form", e.message, "err");
      if (/not valid|expired/i.test(e.message)) { try { sessionStorage.removeItem(TOKEN_KEY); } catch (x) {} }
    });
  }

  var catSel = $("[data-v=category_id]"), metroSel = $("[data-metro]"), citySel = $("[data-city]"),
      servesSel = $("[data-serves-pick]"), unlisted = $("[data-unlisted]");
  function opt(v, t) { var o = el("option", "", t); o.value = v; return o; }
  // Switching category: the pricing basis follows the new category, unless
  // the vendor picked one themselves.
  var shownTmpl = null;
  catSel.addEventListener("change", function () {
    if (!S.options) return;
    readDetails();
    var d = det(), old = S.options.templates && shownTmpl && S.options.templates[shownTmpl];
    if (old && d.basis === old.basis) delete d.basis;
    renderDetails();
  });
  function metros() {
    var seen = {}, out = [];
    S.options.markets.forEach(function (m) { if (!seen[m.metro]) { seen[m.metro] = 1; out.push(m.metro); } });
    return out;
  }
  function marketById(id) { return S.options.markets.filter(function (m) { return m.id === id; })[0]; }
  function fillSelects(o) {
    catSel.textContent = ""; catSel.appendChild(opt("", "Choose a category"));
    var known = false;
    o.categories.forEach(function (c) { catSel.appendChild(opt(c.id, c.name)); if (c.id === S.values.category_id) known = true; });
    if (S.values.category_id && !known) catSel.appendChild(opt(S.values.category_id, S.values.category || "Current category"));
    metroSel.textContent = ""; metroSel.appendChild(opt("", "Choose your market"));
    metros().forEach(function (m) { metroSel.appendChild(opt(m, m)); });
    $("[data-serves-max]").textContent = o.limits.also_serves;
  }
  function fillCities(metro, selected) {
    citySel.textContent = ""; citySel.appendChild(opt("", metro ? "Choose your city" : "Choose a market first"));
    S.options.markets.forEach(function (m) { if (m.metro === metro) citySel.appendChild(opt(m.id, m.name)); });
    citySel.value = selected || "";
  }
  function fillServes() {
    servesSel.textContent = ""; servesSel.appendChild(opt("", "Choose a city"));
    var cur = metros();
    cur.forEach(function (metro) {
      var g = document.createElement("optgroup"); g.label = metro;
      S.options.markets.forEach(function (m) {
        if (m.metro === metro && m.id !== S.values.location_id && S.values.also_serves.indexOf(m.id) === -1) g.appendChild(opt(m.id, m.name));
      });
      if (g.children.length) servesSel.appendChild(g);
    });
    var chips = $("[data-serves-chips]"); chips.textContent = "";
    S.values.also_serves.forEach(function (id) {
      var m = marketById(id); if (!m) return;
      var c = el("span", "pill", m.name); var x = el("button", "", "×"); x.type = "button";
      x.setAttribute("aria-label", "Remove " + m.name);
      x.addEventListener("click", function () { S.values.also_serves = S.values.also_serves.filter(function (y) { return y !== id; }); fillServes(); });
      c.appendChild(x); chips.appendChild(c);
    });
    servesSel.disabled = S.values.also_serves.length >= S.options.limits.also_serves;
  }
  servesSel.addEventListener("change", function () {
    var id = servesSel.value; if (!id) return;
    if (S.values.also_serves.length < S.options.limits.also_serves && S.values.also_serves.indexOf(id) === -1) S.values.also_serves.push(id);
    fillServes();
  });
  metroSel.addEventListener("change", function () { fillCities(metroSel.value, ""); S.values.location_id = ""; fillServes(); });
  citySel.addEventListener("change", function () {
    S.values.location_id = citySel.value;
    S.values.also_serves = S.values.also_serves.filter(function (x) { return x !== citySel.value; });
    fillServes();
  });
  unlisted.addEventListener("change", function () {
    $("[data-unlisted-box]").hidden = !unlisted.checked;
    metroSel.disabled = citySel.disabled = unlisted.checked;
    if (unlisted.checked) { S.values.location_id = ""; metroSel.value = ""; fillCities("", ""); }
  });

  function writeValues() {
    $$("[data-v]").forEach(function (inp) {
      var k = inp.getAttribute("data-v"), v = S.values[k];
      inp.value = v == null ? "" : String(v);
    });
    var m = S.values.location_id ? marketById(S.values.location_id) : null;
    metroSel.value = m ? m.metro : ""; fillCities(m ? m.metro : "", m ? m.id : "");
    unlisted.checked = !m && !!S.values.market_note;
    $("[data-unlisted-box]").hidden = !unlisted.checked;
    metroSel.disabled = citySel.disabled = unlisted.checked;
    fillServes(); renderPhotos(); countDesc(); renderDetails();
  }
  function readValues() {
    $$("[data-v]").forEach(function (inp) { S.values[inp.getAttribute("data-v")] = inp.value.trim(); });
    if (!unlisted.checked) { S.values.location_id = citySel.value; S.values.market_note = ""; }
    else S.values.location_id = "";
    readDetails();
  }

  // ── Pricing and details by category ─────────────────────────────────────
  // The server sends one template per category (fields, add-ons, usual
  // pricing basis). Everything here is optional and is saved as Details JSON.
  var BASIS_FALLBACK = [{ id: "lump_sum", name: "Lump sum" }, { id: "per_person", name: "Per person" }, { id: "hourly", name: "Hourly" }];
  function tmplKey() {
    var c = (S.options && S.options.categories || []).filter(function (x) { return x.id === catSel.value; })[0];
    return (c && c.template) || "general";
  }
  function tmpl() {
    var t = S.options && S.options.templates;
    return (t && (t[tmplKey()] || t.general)) || { basis: "lump_sum", fields: [], addons: [] };
  }
  function det() {
    var d = S.values.details;
    if (!d || typeof d !== "object") d = S.values.details = {};
    return d;
  }
  function numIn(id, val, ph) {
    var i = el("input"); i.type = "number"; i.id = id; i.min = "0"; i.step = "any"; i.inputMode = "decimal";
    if (ph) i.placeholder = ph; if (val != null && val !== "") i.value = val; return i;
  }
  function field(id, label, input, hint) {
    var f = el("div", "f"), l = el("label", "l", label); l.htmlFor = id; f.appendChild(l);
    if (hint) f.appendChild(el("span", "hint", hint));
    f.appendChild(input); return f;
  }
  function renderDetails() {
    if (!S.options) return;
    var d = det(), t = tmpl(), cat = d.cat || {};
    shownTmpl = tmplKey();
    var bs = $("[data-x=basis]"); bs.textContent = "";
    (S.options.basis || BASIS_FALLBACK).forEach(function (b) { bs.appendChild(opt(b.id, b.name)); });
    bs.value = d.basis || t.basis || "lump_sum";
    ["typical", "price_sheet", "year_est", "booking_link"].forEach(function (k) { var i = $("[data-x=" + k + "]"); if (i) i.value = d[k] == null ? "" : d[k]; });
    // Category fields and add-ons
    var box = $("[data-cat-fields]"); box.textContent = "";
    var catName = ((S.options.categories || []).filter(function (x) { return x.id === catSel.value; })[0] || {}).name || "";
    if (t.fields.length || t.capacity) {
      var sec = el("div", "sec"); sec.appendChild(el("p", "t", catName ? catName + " details" : "Details"));
      if (t.capacity) sec.appendChild(field("d-capacity", "Seated Capacity", numIn("d-capacity", S.values.capacity, "For example, 150")));
      t.fields.forEach(function (f) {
        var id = "d-" + f.k, v = cat[f.k], inp;
        if (f.type === "range") {
          inp = el("div", "rng"); inp.setAttribute("data-dk", f.k); inp.setAttribute("data-dt", "range");
          var a = numIn(id, v && v.from, "From $"), b = numIn(id + "-to", v && v.to, "To $");
          a.setAttribute("data-r", "from"); b.setAttribute("data-r", "to"); b.setAttribute("aria-label", f.label + ", to");
          inp.appendChild(a); inp.appendChild(el("span", "", "to")); inp.appendChild(b);
        } else if (f.type === "choice" || f.type === "yesno") {
          inp = el("select"); inp.id = id; inp.appendChild(opt("", "Choose"));
          (f.type === "yesno" ? ["Yes", "No"] : f.options).forEach(function (o) { inp.appendChild(opt(o, o)); });
          inp.value = f.type === "yesno" ? (v === true ? "Yes" : v === false ? "No" : "") : (v || "");
        } else if (f.type === "text") {
          inp = el("input"); inp.type = "text"; inp.id = id; inp.maxLength = 200; inp.value = v || "";
        } else {
          inp = numIn(id, v, f.type === "money" ? "$" : f.type === "percent" ? "%" : "");
        }
        if (f.type !== "range") { inp.setAttribute("data-dk", f.k); inp.setAttribute("data-dt", f.type); }
        sec.appendChild(field(id, f.label, inp, f.hint));
      });
      box.appendChild(sec);
    }
    if (t.addons.length) {
      var sa = el("div", "sec"); sa.appendChild(el("p", "t", "Add-ons you offer"));
      var chips = el("div", "chips"), on = d.addons || [];
      t.addons.forEach(function (a) {
        var c = el("button", "chip", a); c.type = "button"; c.setAttribute("data-addon", a);
        c.setAttribute("aria-pressed", on.indexOf(a) !== -1 ? "true" : "false");
        c.addEventListener("click", function () { c.setAttribute("aria-pressed", c.getAttribute("aria-pressed") === "true" ? "false" : "true"); });
        chips.appendChild(c);
      });
      sa.appendChild(chips); box.appendChild(sa);
    }
    renderPackages();
  }
  function renderPackages() {
    var list = $("[data-packages]"), ps = det().packages || [];
    list.textContent = "";
    ps.forEach(function (p, i) {
      var row = el("div", "pk");
      var rm = el("button", "rm", "×"); rm.type = "button"; rm.setAttribute("aria-label", "Remove package " + (i + 1));
      rm.addEventListener("click", function () { readDetails(); det().packages.splice(i, 1); renderPackages(); });
      var two = el("div", "two");
      var n = el("input"); n.type = "text"; n.maxLength = 60; n.placeholder = "Package name"; n.value = p.name || ""; n.setAttribute("data-pk", "name"); n.setAttribute("aria-label", "Package " + (i + 1) + " name");
      var pr = numIn("pk-" + i, p.price, "Price $"); pr.setAttribute("data-pk", "price"); pr.setAttribute("aria-label", "Package " + (i + 1) + " price");
      two.appendChild(n); two.appendChild(pr);
      var inc = el("textarea"); inc.maxLength = 300; inc.placeholder = "What's included"; inc.value = p.includes || ""; inc.setAttribute("data-pk", "includes"); inc.setAttribute("aria-label", "Package " + (i + 1) + " includes");
      row.appendChild(rm); row.appendChild(two); row.appendChild(inc); list.appendChild(row);
    });
    $("[data-add-package]").hidden = ps.length >= 3;
  }
  $("[data-add-package]").addEventListener("click", function () {
    readDetails(); var d = det(); d.packages = d.packages || [];
    if (d.packages.length < 3) d.packages.push({}); renderPackages();
    var rows = $$("[data-packages] .pk"); if (rows.length) rows[rows.length - 1].querySelector("input").focus();
  });
  function readDetails() {
    if (!S.options) return;
    var d = det(), t = tmpl(), n = function (x) { x = String(x || "").trim(); return x === "" ? null : Number(x); };
    d.t = tmplKey();
    d.basis = $("[data-x=basis]").value || t.basis;
    d.typical = n($("[data-x=typical]").value);
    d.price_sheet = $("[data-x=price_sheet]").value.trim();
    d.year_est = n($("[data-x=year_est]").value);
    d.booking_link = $("[data-x=booking_link]").value.trim();
    var cat = {};
    $$("[data-cat-fields] [data-dk]").forEach(function (e) {
      var k = e.getAttribute("data-dk"), ty = e.getAttribute("data-dt"), v = null;
      if (ty === "range") {
        var lo = n(e.querySelector("[data-r=from]").value), hi = n(e.querySelector("[data-r=to]").value);
        if (lo || hi) { v = {}; if (lo) v.from = lo; if (hi) v.to = hi; }
      } else if (ty === "yesno") v = e.value === "Yes" ? true : e.value === "No" ? false : null;
      else if (ty === "choice" || ty === "text") v = e.value.trim() || null;
      else v = n(e.value);
      if (v !== null && v !== "") cat[k] = v;
    });
    d.cat = cat;
    var cap = $("#d-capacity"); if (cap) S.values.capacity = n(cap.value);
    d.addons = $$("[data-addon]").filter(function (c) { return c.getAttribute("aria-pressed") === "true"; }).map(function (c) { return c.getAttribute("data-addon"); });
    var ps = [];
    $$("[data-packages] .pk").forEach(function (row) {
      var p = { name: row.querySelector("[data-pk=name]").value.trim(), price: n(row.querySelector("[data-pk=price]").value), includes: row.querySelector("[data-pk=includes]").value.trim() };
      ps.push(p);
    });
    d.packages = ps;
  }
  function money(x) { return x == null ? "" : "$" + Number(x).toLocaleString("en-US", { maximumFractionDigits: 2 }); }
  function detailLines() {
    var d = det(), t = tmpl(), out = [], cat = d.cat || {};
    var b = (S.options.basis || BASIS_FALLBACK).filter(function (x) { return x.id === d.basis; })[0];
    if (b) out.push("Priced: " + b.name);
    if (d.typical) out.push("Most couples spend: " + money(d.typical));
    if (t.capacity && S.values.capacity) out.push("Seated capacity: " + S.values.capacity);
    t.fields.forEach(function (f) {
      var v = cat[f.k]; if (v == null) return;
      if (f.type === "money") v = money(v);
      else if (f.type === "range") v = v.from && v.to ? money(v.from) + " to " + money(v.to) : v.from ? "From " + money(v.from) : "Up to " + money(v.to);
      else if (f.type === "percent") v = v + "%";
      else if (f.type === "yesno") v = v ? "Yes" : "No";
      out.push(f.label + ": " + v);
    });
    (d.packages || []).forEach(function (p) {
      if (!p.name && !p.price && !p.includes) return;
      out.push("Package: " + (p.name || "Unnamed") + (p.price ? ", " + money(p.price) : "") + (p.includes ? ". " + p.includes : ""));
    });
    if ((d.addons || []).length) out.push("Add-ons: " + d.addons.join(", "));
    if (d.price_sheet) out.push("Price sheet: " + d.price_sheet);
    return out.join("\n");
  }
  var descIn = $("[data-v=description]");
  function countDesc() {
    var n = descIn.value.trim().length;
    $("[data-desc-count]").textContent = n < 40 ? "At least a couple of sentences, please (" + n + " characters so far)." : n + " characters";
  }
  descIn.addEventListener("input", countDesc);

  // ── Photos ───────────────────────────────────────────────────────────────
  function sizeFromUrl(u) { var m = /[?&]wh=(\d+)x(\d+)/.exec(u || ""); return m ? { w: +m[1], h: +m[2] } : null; }
  function renderPhotos() {
    var box = $("[data-photos]"); box.textContent = "";
    var ph = S.values.photos || [];
    for (var i = 0; i < 4; i++) (function (i) {
      var u = ph[i] || "";
      var slot = el("div", "slot");
      slot.appendChild(el("div", "cap", i === 0 ? "Cover Photo" : "Photo " + (i + 1)));
      var file = el("input"); file.type = "file"; file.accept = "image/jpeg,image/png,image/webp"; file.hidden = true;
      file.addEventListener("change", function () { if (file.files[0]) upload(i, file.files[0], pic); file.value = ""; });
      var pic = el("div", "pic" + (u ? " has" : ""));
      if (u) {
        var im = el("img"); im.src = u; im.alt = i === 0 ? "Cover photo" : "Photo " + (i + 1); pic.appendChild(im);
        var x = el("button", "x", "×"); x.type = "button"; x.setAttribute("aria-label", "Remove photo");
        x.addEventListener("click", function () { S.values.photos.splice(i, 1); renderPhotos(); });
        pic.appendChild(x);
      } else if (i <= ph.length) {
        pic.setAttribute("role", "button"); pic.tabIndex = 0;
        pic.appendChild(el("b", "", i === 0 ? "Add your cover photo" : "Add a photo"));
        pic.appendChild(el("span", "", i === 0 ? "Landscape works best" : "Optional"));
        pic.addEventListener("click", function () { file.click(); });
        pic.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); file.click(); } });
      } else {
        pic.style.cursor = "default"; pic.appendChild(el("span", "", "Add the photos before this one first"));
      }
      slot.appendChild(pic); slot.appendChild(file);
      if (u) {
        var acts = el("div", "acts");
        var rp = el("button", "", "Replace"); rp.type = "button"; rp.addEventListener("click", function () { file.click(); }); acts.appendChild(rp);
        if (i > 0) { var mk = el("button", "", "Make Cover"); mk.type = "button";
          mk.addEventListener("click", function () { var a = S.values.photos; a.unshift(a.splice(i, 1)[0]); renderPhotos(); }); acts.appendChild(mk); }
        slot.appendChild(acts);
      }
      var sz = sizeFromUrl(u);
      if (i === 0 && sz && sz.h > sz.w) slot.appendChild(el("div", "warn", "This photo is portrait (tall). A landscape (wide) cover photo shows better on your listing."));
      box.appendChild(slot);
    })(i);
  }
  function toJpeg(file) {
    return createImageBitmap(file).then(function (bmp) {
      var scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(bmp.width, bmp.height));
      var c = document.createElement("canvas");
      c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      if (bmp.close) bmp.close();
      var q = [0.85, 0.75, 0.65, 0.55];
      function attempt(n) {
        return new Promise(function (res) { c.toBlob(res, "image/jpeg", q[n]); }).then(function (blob) {
          if (!blob) throw new Error("This photo could not be read. Please try a JPEG or PNG.");
          if (blob.size <= PHOTO_TARGET || n === q.length - 1) return { blob: blob, w: c.width, h: c.height };
          return attempt(n + 1);
        });
      }
      return attempt(0);
    }, function () { throw new Error("This photo could not be read. Please try a JPEG or PNG."); });
  }
  function upload(i, file, target) {
    var btn = null;
    if (["image/jpeg", "image/png", "image/webp"].indexOf(file.type) === -1) { say("photos", "Please choose a JPEG, PNG or WebP photo.", "err"); return; }
    if (file.size > PICK_MAX) { say("photos", "That photo is too large. Please choose one under 30 MB.", "err"); return; }
    target.textContent = ""; target.appendChild(el("b", "", "Uploading...")); say("photos", "");
    toJpeg(file).then(function (out) {
      return api("/portal/photo-url", { method: "POST", token: S.token }).then(function (t) {
        if (out.blob.size > (t.max_bytes || 1536000)) throw new Error("That photo is still too large after resizing. Please try a different one.");
        return fetch(t.upload_url, { method: "PUT", headers: { "Content-Type": "image/jpeg" }, body: out.blob }).then(function (r) {
          if (!r.ok) throw new Error("The upload did not finish. Please try again.");
          var url = t.public_url + "?wh=" + out.w + "x" + out.h;
          var a = S.values.photos || (S.values.photos = []);
          if (i < a.length) a[i] = url; else a.push(url);
          renderPhotos();
        });
      });
    }).catch(function (e) { say("photos", e.message || "The upload did not finish. Please try again.", "err"); renderPhotos(); });
  }

  // ── Steps ────────────────────────────────────────────────────────────────
  function renderStep() {
    // The numbered circles and the thin progress line, as in the original.
    var ol = $("[data-steps]"); ol.textContent = "";
    // Every step can be opened from here. A step left with something missing
    // shows a red outline once the vendor has moved past it.
    S.seenBefore = !!S.visited[S.step];
    S.visited[S.step] = true;
    STEP_NAMES.forEach(function (n, i) {
      var k = i + 1, probs = k < 6 ? problems(k) : [],
          miss = k !== S.step && (S.visited[k] || S.triedSubmit) && probs.length > 0;
      var li = el("li"), st = el("button", "st " + (k === S.step ? "on" : miss ? "miss" : S.visited[k] ? "done" : ""));
      st.type = "button";
      var tip = miss ? "Still needed: " + probs.map(function (m) { return m.text; }).join(" ") : "";
      st.setAttribute("aria-label", "Step " + k + ": " + n + (tip ? ". " + tip : ""));
      st.title = tip || n;
      if (k === S.step) st.setAttribute("aria-current", "step");
      st.addEventListener("click", function () { goStep(k); });
      var dot = el("div", "dot");
      if (miss) dot.textContent = "!";
      else if (S.visited[k] && k !== S.step) dot.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
      else dot.textContent = String(k);
      st.appendChild(dot); st.appendChild(el("span", "lb", n)); li.appendChild(st);
      if (i < STEP_NAMES.length - 1) li.appendChild(el("div", "cn" + (S.visited[k + 1] ? " done" : "")));
      ol.appendChild(li);
    });
    $("[data-prog-bar]").style.width = ((S.step - 1) / 6 * 100) + "%";
    $("[data-prog-text]").textContent = "Step " + S.step + " of 6";
    $$("[data-step]").forEach(function (d) { d.hidden = Number(d.getAttribute("data-step")) !== S.step; });
    $("[data-prev]").hidden = S.step === 1;
    var nx = $("[data-next]");
    if (S.step === 6) nx.textContent = S.mode === "edit" && S.live ? "Submit for Review" : "Submit Profile";
    else nx.innerHTML = "Continue " + CHEV;
    if (S.step === 6) renderSummary();
    renderStepMissing();
    say("form", "");
  }
  // Every missing or wrong item on a step, in order; check() gives the first.
  function problems(step) {
    var v = S.values, out = [];
    function add(text, field) { out.push({ text: text, field: field }); }
    if (step === 1) {
      if ((v.name || "").length < 2) add("Business name is empty.", "#f-name");
      if (!v.category_id) add("Category is not chosen.", "#f-cat");
      var n = (v.description || "").length;
      if (n < 40) add(n ? "Description is too short. Please write at least 40 characters (you have " + n + ")." : "Description is empty.", "#f-desc");
    }
    if (step === 2 && !v.location_id && !(unlisted.checked && (v.market_note || "").length >= 2))
      add(unlisted.checked ? "Your city and state are empty." : "City is not chosen. Choose your market and city, or tick My market isn't listed.", unlisted.checked ? "#f-mkt" : "#f-city");
    if (step === 3 && !(v.photos || []).length) add("Cover photo is missing.", "[data-photos]");
    if (step === 4 && v.starting_price && !(Number(v.starting_price) >= 0)) add("Starting price must be a number, or leave it empty.", "#f-price");
    if (step === 5 && !emailOk(v.contact_email)) add((v.contact_email ? "Inquiry email doesn't look right." : "Inquiry email is empty."), "#f-email");
    return out;
  }
  function check(step, quiet) {
    if (!quiet) readValues();
    return (problems(step)[0] || {}).text || "";
  }
  // On a step the vendor has seen before (or after trying to submit), list
  // what's still needed at the top and outline those fields in red.
  function renderStepMissing() {
    var box = $("[data-step-missing]");
    $$(".pp .bad").forEach(function (x) { x.classList.remove("bad"); });
    box.textContent = ""; box.hidden = true;
    if (S.step === 6 || !(S.seenBefore || S.triedSubmit)) return;
    var list = problems(S.step);
    if (!list.length) return;
    box.appendChild(el("p", "", "Still needed on this step"));
    var ul = el("ul");
    list.forEach(function (m) {
      ul.appendChild(el("li", "", m.text));
      var f = $(m.field); if (f) (f.closest(".f") || f).classList.add("bad");
    });
    box.appendChild(ul); box.hidden = false;
  }
  function refreshStepMissing() { if (!$("[data-step-missing]").hidden) { readValues(); renderStepMissing(); } }
  $("[data-screen=form]").addEventListener("input", refreshStepMissing);
  $("[data-screen=form]").addEventListener("change", refreshStepMissing);

  function dupCheck() {
    // A new business: is it already listed? Offer to claim instead.
    var box = $("[data-dup]");
    S.dupChecked = true;
    return algolia({ query: S.values.name, hitsPerPage: 4, filters: "availableForBrowse:true", typoTolerance: "min",
                     attributesToRetrieve: ["name", "location", "category", "objectID", "cloudflareImages", "imageSlots"], attributesToHighlight: [] })
      .then(function (j) {
        var hits = (j.hits || []).filter(function (h) { return String(h.name || "").toLowerCase().indexOf(S.values.name.toLowerCase().slice(0, 6)) !== -1; });
        if (!hits.length) return false;
        box.textContent = "";
        box.appendChild(el("p", "", "Is one of these your business? Claim it instead of adding it twice."));
        var ul = el("ul", "results");
        hits.forEach(function (h) { ul.appendChild(resultRow(h, "Claim This", function () { startClaim(String(h.objectID)); })); });
        box.appendChild(ul);
        var no = el("button", "link", "None of these is mine. Continue."); no.type = "button";
        no.addEventListener("click", function () { box.hidden = true; goStep(2); });
        box.appendChild(no);
        box.hidden = false;
        return true;
      });
  }
  // Moving between steps never blocks: required fields can be filled in any
  // order. Review lists anything missing, and Submit checks everything.
  function goStep(k) {
    readValues();
    if (k < 1 || k > 6 || k === S.step) return;
    S.step = k; renderStep(); window.scrollTo({ top: 0, behavior: "smooth" });
  }
  $("[data-prev]").addEventListener("click", function () { goStep(S.step - 1); });
  $("[data-next]").addEventListener("click", function (e) {
    readValues();
    if (S.step === 1 && S.mode === "new" && !S.dupChecked && (S.values.name || "").length >= 2) {
      dupCheck().then(function (found) { if (!found) goStep(2); });
      return;
    }
    if (S.step < 6) { goStep(S.step + 1); return; }
    submit(e.currentTarget);
  });

  function missingList() {
    readValues();
    var out = [];
    for (var k = 1; k <= 5; k++) problems(k).forEach(function (m) { out.push({ step: k, text: m.text }); });
    return out;
  }
  function renderMissing() {
    var box = $("[data-missing]"), list = missingList();
    box.textContent = ""; box.hidden = !list.length;
    if (!list.length) return list;
    box.appendChild(el("p", "", "Before you submit"));
    var ul = el("ul");
    list.forEach(function (m) {
      var li = el("li"); li.appendChild(el("span", "", m.text));
      var b = el("button", "", "Go to " + STEP_NAMES[m.step - 1]); b.type = "button";
      b.addEventListener("click", function () { goStep(m.step); });
      li.appendChild(b); ul.appendChild(li);
    });
    box.appendChild(ul);
    return list;
  }
  function renderSummary() {
    renderMissing();
    var dl = $("[data-summary]"); dl.textContent = "";
    var v = S.values, cat = "";
    S.options.categories.forEach(function (c) { if (c.id === v.category_id) cat = c.name; });
    var loc = v.location_id ? (marketById(v.location_id) || {}).name : (v.market_note ? v.market_note + " (not listed yet)" : "");
    var rows = [
      ["Business Name", v.name], ["Category", cat || v.category], ["Description", v.description],
      ["What Makes You Special", v.highlight], ["Home Location", loc],
      ["Also Serves", (v.also_serves || []).map(function (id) { return (marketById(id) || {}).name; }).filter(Boolean).join("\n")],
      ["Photos", null],
      ["Starting Price", v.starting_price ? "$" + Number(v.starting_price).toLocaleString("en-US") : "Price on request"],
      ["Pricing Details", detailLines()], ["Year Established", (v.details || {}).year_est ? String(v.details.year_est) : ""],
      ["Booking Link", (v.details || {}).booking_link || ""],
      ["Inquiry Email", v.contact_email], ["Phone", v.contact_number], ["Website", v.website], ["Social Page", v.social_media],
    ];
    rows.forEach(function (r) {
      if (r[1] === "" || r[1] == null) { if (r[0] !== "Photos") return; }
      dl.appendChild(el("dt", "", r[0]));
      var dd = el("dd");
      if (r[0] === "Photos") (v.photos || []).forEach(function (u) { var im = el("img"); im.src = u; im.alt = ""; dd.appendChild(im); });
      else dd.textContent = r[1];
      dl.appendChild(dd);
    });
  }

  function submit(btn) {
    S.triedSubmit = true;
    var missing = renderMissing();
    if (missing.length) { renderStep(); say("form", "A few things are still missing. They're listed above.", "err"); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    var agree = $("[data-agree]");
    if (!agree.checked) { say("form", "Please tick the box to agree before you submit.", "err"); agree.focus(); return; }
    readValues();
    var v = Object.assign({}, S.values);
    v.starting_price = v.starting_price ? Number(v.starting_price) : null;
    busy(btn, true, "Submitting...");
    api("/portal/listing", { method: "PUT", token: S.token, body: { values: v, agree: true } }).then(function (r) {
      if (r.token) useToken(r.token);
      var t = $("[data-done-title]"), p = $("[data-done-text]"), prof = $("[data-done-profile]");
      prof.hidden = true;
      var n3 = $("[data-next-3]");
      n3.textContent = "Once approved, your listing goes live on MyPlanning.ai";
      function strongText(parts) {
        p.textContent = "";
        parts.forEach(function (x) { if (x && x.b) p.appendChild(el("strong", "", x.b)); else p.appendChild(document.createTextNode(x)); });
      }
      if (r.kind === "new") {
        t.textContent = "Profile submitted!";
        strongText(["We have received ", { b: v.name }, "'s listing. We'll review it within ", { b: "48 hours" }, " and be in touch at ", { b: v.contact_email }, "."]);
      } else if (r.kind === "pending") {
        t.textContent = "Changes submitted!";
        strongText(["We have received your changes to ", { b: v.name }, ". We'll review them within ", { b: "48 hours" }, ". Your listing stays as it is until then."]);
        n3.textContent = "Once approved, your changes go live on MyPlanning.ai";
        if (S.slug) { prof.href = cfg.profileBase + encodeURIComponent(S.slug); prof.hidden = false; }
      } else if (r.kind === "unchanged") {
        t.textContent = "Nothing changed";
        p.textContent = "Your listing already matches what you entered, so there was nothing to send.";
        if (S.slug && S.live) { prof.href = cfg.profileBase + encodeURIComponent(S.slug); prof.hidden = false; }
      } else {
        t.textContent = "Profile saved!";
        strongText(["Your listing is saved. We'll review it within ", { b: "48 hours" }, " before it goes live."]);
      }
      showBadge();
      show("done");
    }).catch(function (e) { say("form", e.message, "err"); }).then(function () { busy(btn, false); });
  }
  $("[data-done-edit]").addEventListener("click", function () { openForm(); });
  // A live listing gets the "Plan Here with MyPlanning.ai" badge to copy.
  function showBadge() {
    var box = $("[data-done-badge]");
    box.hidden = !(S.slug && S.live && cfg.badge);
    if (box.hidden) return;
    var code = cfg.badge.split("__SLUG__").join(encodeURIComponent(S.slug));
    $("[data-badge-prev]").innerHTML = code;
    $("[data-badge-code]").value = code;
  }
  $("[data-badge-copy]").addEventListener("click", function (e) {
    var ta = $("[data-badge-code]"), btn = e.currentTarget;
    function done() { btn.textContent = "Copied"; setTimeout(function () { btn.textContent = "Copy Code"; }, 2000); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ta.value).then(done, function () { ta.select(); });
    else { ta.select(); try { document.execCommand("copy"); done(); } catch (x) { /* select is enough */ } }
  });

  // ── Start ────────────────────────────────────────────────────────────────
  var hashT = /[#&]t=([^&]+)/.exec(location.hash || "");
  var stored = ""; try { stored = sessionStorage.getItem(TOKEN_KEY) || ""; } catch (e) { /* ignore */ }
  if (hashT) { useToken(decodeURIComponent(hashT[1])); openForm(); }
  else if (cfg.edit && stored) { S.token = stored; openForm(); }
  else if (cfg.edit) { try { history.replaceState(null, "", "/list-your-business"); } catch (e) {} show("start"); }
  else show("start");
})();
