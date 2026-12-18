// The partner's venue list editor. Runs in the browser on /partner/{slug}?key=…
// (inlined into that page by render.mjs). It talks to the MyPlanning.ai API
// with the key from the address, and to the venue directory for search.
(function () {
  var cfg = JSON.parse(document.getElementById("kit-config").textContent);
  var key = new URLSearchParams(location.search).get("key") || "";
  var root = document.getElementById("kit-editor");
  if (!root || !key) return;
  root.hidden = false;

  var PHOTO_MAX_SIDE = 1600;          // pixels, longest side after resizing
  var PHOTO_TARGET_BYTES = 600 * 1024; // what we aim for
  var PICK_MAX_BYTES = 25 * 1024 * 1024; // largest original we will open
  var state = { venues: [], termsAccepted: false, limit: 40, photoBytes: 1500 * 1024, dirty: false, busy: false };

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  var listEl = root.querySelector("[data-list]"), msgEl = root.querySelector("[data-msg]"),
      saveBtn = root.querySelector("[data-save]"), termsBox = root.querySelector("[data-terms]"),
      termsRow = root.querySelector("[data-terms-row]"), searchIn = root.querySelector("[data-search]"),
      resultsEl = root.querySelector("[data-results]"), countEl = root.querySelector("[data-count]");

  function say(text, kind) { msgEl.textContent = text || ""; msgEl.className = "kmsg" + (kind ? " " + kind : ""); }
  function api(path, opts) {
    var sep = path.indexOf("?") === -1 ? "?" : "&";
    return fetch(cfg.api + "/partner/kit/" + cfg.vendorId + path + sep + "key=" + encodeURIComponent(key), opts)
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok) throw new Error(typeof j.detail === "string" ? j.detail : "Something went wrong. Please try again.");
          return j;
        });
      });
  }
  function markDirty() { state.dirty = true; saveBtn.disabled = state.busy; say(""); }

  // ── The list ──────────────────────────────────────────────────────────────
  function render() {
    listEl.textContent = "";
    if (!state.venues.length) listEl.appendChild(el("p", "kempty", "No venues yet. Search for one to get started."));
    state.venues.forEach(function (v, i) {
      var row = el("div", "krow");
      var pic = el("div", "kpic");
      if (v.photo_url) { var im = el("img"); im.src = v.photo_url; im.alt = "Your photo at " + v.name; pic.appendChild(im); }
      else pic.appendChild(el("span", "", "No Photo"));
      var body = el("div", "kbody");
      var head = el("div", "khead");
      head.appendChild(el("strong", "", v.name));
      if (v.city) head.appendChild(el("span", "kcity", v.city));
      if (v.pending || !v.venue_id) head.appendChild(el("span", "kpend", "In Review"));
      body.appendChild(head);

      var lab = el("label", "klabel", "Your page for this venue (optional)");
      var link = el("input"); link.type = "url"; link.placeholder = "Link to your gallery from this venue (optional)"; link.value = v.link_url || "";
      link.setAttribute("aria-label", "Your page for " + v.name);
      link.addEventListener("input", function () { v.link_url = link.value.trim(); markDirty(); });
      lab.appendChild(link); body.appendChild(lab);

      var acts = el("div", "kacts");
      var file = el("input"); file.type = "file"; file.accept = "image/jpeg,image/png,image/webp"; file.hidden = true;
      var up = el("button", "kbtn", v.photo_url ? "Replace Photo" : "Add Photo"); up.type = "button";
      up.addEventListener("click", function () { file.click(); });
      file.addEventListener("change", function () { if (file.files[0]) uploadPhoto(v, file.files[0], up); file.value = ""; });
      acts.appendChild(up); acts.appendChild(file);
      if (v.photo_url) {
        var rp = el("button", "klink", "Remove Photo"); rp.type = "button";
        rp.addEventListener("click", function () { v.photo_url = ""; markDirty(); render(); });
        acts.appendChild(rp);
      }
      var rm = el("button", "klink", "Remove Venue"); rm.type = "button";
      rm.addEventListener("click", function () { state.venues.splice(i, 1); markDirty(); render(); });
      acts.appendChild(rm);
      body.appendChild(acts);
      row.appendChild(pic); row.appendChild(body); listEl.appendChild(row);
    });
    countEl.textContent = state.venues.length + " of " + state.limit + " venues";
    var hasPhoto = state.venues.some(function (v) { return v.photo_url; });
    termsRow.hidden = state.termsAccepted || !hasPhoto;
  }

  // ── One photo per venue, made small in the browser before it is sent ──────
  function toJpeg(file) {
    return createImageBitmap(file).then(function (bmp) {
      var scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(bmp.width, bmp.height));
      var c = document.createElement("canvas");
      c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      if (bmp.close) bmp.close();
      var qualities = [0.82, 0.72, 0.6, 0.5];
      function attempt(n) {
        return new Promise(function (res) { c.toBlob(res, "image/jpeg", qualities[n]); }).then(function (blob) {
          if (!blob) throw new Error("This photo could not be read. Please try a JPEG or PNG.");
          if (blob.size <= PHOTO_TARGET_BYTES || n === qualities.length - 1) return blob;
          return attempt(n + 1);
        });
      }
      return attempt(0);
    }, function () { throw new Error("This photo could not be read. Please try a JPEG or PNG."); });
  }
  function uploadPhoto(v, file, btn) {
    if (["image/jpeg", "image/png", "image/webp"].indexOf(file.type) === -1) { say("Please choose a JPEG, PNG or WebP photo.", "err"); return; }
    if (file.size > PICK_MAX_BYTES) { say("That photo is too large. Please choose one under 25 MB.", "err"); return; }
    var old = btn.textContent; btn.disabled = true; btn.textContent = "Uploading...";
    toJpeg(file).then(function (blob) {
      if (blob.size > state.photoBytes) throw new Error("That photo is still too large after resizing. Please try a different one.");
      return api("/photo-url", { method: "POST" }).then(function (t) {
        return fetch(t.upload_url, { method: "PUT", headers: { "Content-Type": "image/jpeg" }, body: blob }).then(function (r) {
          if (!r.ok) throw new Error("The upload did not finish. Please try again.");
          v.photo_url = t.public_url; markDirty(); render();
          say("Photo added. Select Save Changes to publish it.");
        });
      });
    }).catch(function (e) { btn.disabled = false; btn.textContent = old; say(e.message || "The upload did not finish. Please try again.", "err"); });
  }

  // ── Finding venues in the directory ──────────────────────────────────────
  var timer = null, seq = 0;
  function closeResults() { resultsEl.hidden = true; resultsEl.textContent = ""; }
  function addVenue(v) {
    if (state.venues.length >= state.limit) { say("You can list up to " + state.limit + " venues.", "err"); return; }
    var dup = state.venues.some(function (x) { return v.venue_id ? x.venue_id === v.venue_id : (!x.venue_id && x.name.toLowerCase() === v.name.toLowerCase()); });
    if (dup) { say(v.name + " is already in your list."); return; }
    state.venues.push(v); markDirty(); render(); searchIn.value = ""; closeResults();
  }
  function search(q) {
    var mine = ++seq;
    fetch("https://" + cfg.algoliaApp + "-dsn.algolia.net/1/indexes/" + encodeURIComponent(cfg.algoliaIndex) + "/query", {
      method: "POST",
      headers: { "X-Algolia-Application-Id": cfg.algoliaApp, "X-Algolia-API-Key": cfg.algoliaKey, "Content-Type": "application/json" },
      body: JSON.stringify({ query: q, hitsPerPage: 8, filters: "availableForBrowse:true AND category:Venue",
                             attributesToRetrieve: ["name", "location", "objectID"], attributesToHighlight: [] }),
    }).then(function (r) { return r.ok ? r.json() : { hits: [] }; }).catch(function () { return { hits: [] }; }).then(function (j) {
      if (mine !== seq) return;
      resultsEl.textContent = "";
      (j.hits || []).forEach(function (h) {
        var b = el("button", "kres"); b.type = "button";
        b.appendChild(el("strong", "", String(h.name || "")));
        if (h.location) b.appendChild(el("span", "", " " + String(h.location)));
        b.addEventListener("click", function () { addVenue({ venue_id: String(h.objectID), name: String(h.name || ""), city: String(h.location || ""), photo_url: "", link_url: "" }); });
        resultsEl.appendChild(b);
      });
      var add = el("button", "kres knew"); add.type = "button";
      add.textContent = "Can't find it? Add “" + q + "” as a new venue";
      add.addEventListener("click", function () { openNew(q); });
      resultsEl.appendChild(add);
      resultsEl.hidden = false;
    });
  }
  searchIn.addEventListener("input", function () {
    var q = searchIn.value.trim();
    clearTimeout(timer);
    if (q.length < 2) { closeResults(); return; }
    timer = setTimeout(function () { search(q); }, 250);
  });
  document.addEventListener("click", function (e) { if (!root.querySelector("[data-searchbox]").contains(e.target)) closeResults(); });

  // ── A venue that is not in the directory yet ─────────────────────────────
  // Its location is PICKED from the directory's own list, the same one the
  // Suggest a Venue form uses, so the venue arrives with Location set. If the
  // city is not in the list the partner can type it; our team sets it then.
  var newBox = root.querySelector("[data-new]"), newName = root.querySelector("[data-new-name]"),
      locIn = root.querySelector("[data-new-loc]"), locResults = root.querySelector("[data-loc-results]"),
      locPickRow = root.querySelector("[data-loc-pick]"), locFreeRow = root.querySelector("[data-loc-free]"),
      newCity = root.querySelector("[data-new-city]");
  var pickedLoc = "", locTimer = null, locSeq = 0, freeMode = false;
  function closeLoc() { locResults.hidden = true; locResults.textContent = ""; }
  function setFree(on) { freeMode = on; locPickRow.hidden = on; locFreeRow.hidden = !on; closeLoc(); if (on) newCity.focus(); else locIn.focus(); }
  function searchLoc(q) {
    var mine = ++locSeq;
    fetch("https://" + cfg.algoliaApp + "-dsn.algolia.net/1/indexes/" + encodeURIComponent(cfg.algoliaIndex) + "/facets/location/query", {
      method: "POST",
      headers: { "X-Algolia-Application-Id": cfg.algoliaApp, "X-Algolia-API-Key": cfg.algoliaKey, "Content-Type": "application/json" },
      body: JSON.stringify({ params: "facetQuery=" + encodeURIComponent(q) + "&maxFacetHits=8" }),
    }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (j) {
      if (mine !== locSeq) return;
      locResults.textContent = "";
      if (!j) { setFree(true); say("We could not load the list of cities. Please type yours."); return; }
      (j.facetHits || []).forEach(function (h) {
        if (!h.value) return;
        var b = el("button", "kres", String(h.value)); b.type = "button";
        b.addEventListener("click", function () { pickedLoc = String(h.value); locIn.value = pickedLoc; closeLoc(); });
        locResults.appendChild(b);
      });
      var none = el("button", "kres knew", "My city is not listed"); none.type = "button";
      none.addEventListener("click", function () { newCity.value = locIn.value.trim(); setFree(true); });
      locResults.appendChild(none);
      locResults.hidden = false;
    });
  }
  locIn.addEventListener("input", function () {
    pickedLoc = "";
    var q = locIn.value.trim();
    clearTimeout(locTimer);
    if (q.length < 2) { closeLoc(); return; }
    locTimer = setTimeout(function () { searchLoc(q); }, 200);
  });
  root.querySelector("[data-loc-back]").addEventListener("click", function () { setFree(false); });
  document.addEventListener("click", function (e) { if (!locPickRow.contains(e.target)) closeLoc(); });
  function openNew(q) {
    closeResults(); newBox.hidden = false; newName.value = q || ""; locIn.value = ""; newCity.value = ""; pickedLoc = "";
    setFree(false); (q ? locIn : newName).focus();
  }
  root.querySelector("[data-new-cancel]").addEventListener("click", function () { newBox.hidden = true; });
  root.querySelector("[data-new-add]").addEventListener("click", function () {
    var n = newName.value.trim();
    if (n.length < 2) { say("Please enter the venue name.", "err"); newName.focus(); return; }
    if (freeMode) {
      var c = newCity.value.trim();
      if (c.length < 2) { say("Please enter the city and state.", "err"); newCity.focus(); return; }
      addVenue({ venue_id: "", name: n.slice(0, 120), city: c.slice(0, 80), location: "", photo_url: "", link_url: "", pending: true });
    } else {
      if (!pickedLoc) { say("Please choose a city from the list, or select My city is not listed.", "err"); locIn.focus(); return; }
      addVenue({ venue_id: "", name: n.slice(0, 120), city: pickedLoc, location: pickedLoc, photo_url: "", link_url: "", pending: true });
    }
    newBox.hidden = true;
  });

  // ── Saving ───────────────────────────────────────────────────────────────
  saveBtn.addEventListener("click", function () {
    var hasPhoto = state.venues.some(function (v) { return v.photo_url; });
    if (hasPhoto && !state.termsAccepted && !termsBox.checked) { say("Please confirm the photo terms before saving.", "err"); termsBox.focus(); return; }
    state.busy = true; saveBtn.disabled = true; saveBtn.textContent = "Saving..."; say("");
    api("/venues", {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accept_terms: !!termsBox.checked, venues: state.venues.map(function (v) {
        return { venue_id: v.venue_id || null, name: v.name, city: v.city, location: (!v.venue_id && v.location) || null,
                 photo_url: v.photo_url || null, link_url: v.link_url || null };
      }) }),
    }).then(function (r) {
      state.venues = (r.venues || []).map(function (v) {
        return { venue_id: v.venue_id || "", name: v.name || "", city: v.city || "", photo_url: v.photo_ok ? (v.photo_url || "") : "", link_url: v.link_url || "", pending: !!v.pending };
      });
      if (termsBox.checked) state.termsAccepted = true;
      state.dirty = false; render();
      // Tell this site to show the new list straight away.
      fetch("/refresh/" + cfg.slug + "?t=" + Date.now(), { cache: "no-store" }).catch(function () {}).then(function () {
        var fr = document.querySelector("iframe[src*='/embed/venues/']"); if (fr) fr.src = fr.src;
      });
      var extra = r.new_for_review ? " New venues show by name until our team has reviewed them." : "";
      if (r.problems && r.problems.length) say("Saved, with notes: " + r.problems.join(" ") + extra, "err");
      else say("Saved. Your widget is up to date." + extra, "ok");
    }).catch(function (e) { say(e.message || "We could not save your list. Please try again.", "err"); })
      .then(function () { state.busy = false; saveBtn.textContent = "Save Changes"; saveBtn.disabled = !state.dirty; });
  });
  window.addEventListener("beforeunload", function (e) { if (state.dirty) { e.preventDefault(); e.returnValue = ""; } });

  // ── Start ────────────────────────────────────────────────────────────────
  say("Loading your venues...");
  api("").then(function (r) {
    state.venues = (r.venues || []).map(function (v) { return { venue_id: v.venue_id || "", name: v.name || "", city: v.city || "", photo_url: v.photo_url || "", link_url: v.link_url || "", pending: !!v.pending }; });
    state.termsAccepted = !!r.terms_accepted;
    if (r.limits) { state.limit = r.limits.venues || state.limit; state.photoBytes = r.limits.photo_bytes || state.photoBytes; }
    say(""); root.querySelector("[data-body]").hidden = false; render();
  }).catch(function (e) { say(e.message || "We could not load your venues. Please refresh.", "err"); });
})();
