// Vendor data for vendors.myplanning.ai.
//
// Two sources, both read directly so these pages keep working when the main
// API is busy or restarting:
//   Algolia (vendors_prod)   the public profile: name, photos, description…
//                            The same index and search-only key the Softr
//                            Venues and Vendors blocks use in the browser.
//   Softr (Vendors table)    the Plan Here fields, which are not in the index:
//                            the partner switch and the vendor's venue list.
//
// Everything is cached for a few minutes. A vendor page is read far more often
// than it changes, and neither service should be asked on every page view.

export const CONFIG = {
  algoliaAppId: process.env.ALGOLIA_APP_ID || "LLT4W3SPXG",
  algoliaKey: process.env.ALGOLIA_SEARCH_KEY || "d02f39d55ff96db737ff8b620cda1627",
  algoliaIndex: process.env.ALGOLIA_INDEX || "vendors_prod",
  vendorsTable: process.env.SOFTR_VENDORS_TABLE_ID || "rAmJqfkRcKd6eQ",
  // Softr field ids on the Vendors table (created 2026-12-09).
  fPartner: "FaQUt",        // Plan Here Partner (checkbox)
  fVenuesJson: "SoRGZ",     // Partner Venues JSON (long text)
  cacheMs: 5 * 60 * 1000,
  timeoutMs: 4000,
  maxVenues: 40,
};

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,98}[a-z0-9])?$/;
export const isSlug = (s) => typeof s === "string" && SLUG_RE.test(s);
const ID_RE = /^[A-Za-z0-9_-]{6,64}$/;

// ── A small cache with a size cap ────────────────────────────────────────────
const cache = new Map();
function cached(key, loader, ms = CONFIG.cacheMs) {
  const hit = cache.get(key);
  const now = Date.now();
  if (hit && hit.until > now) return hit.value;
  const value = Promise.resolve().then(loader);
  cache.set(key, { value, until: now + ms });
  // A failed lookup must not be remembered: the next visitor tries again.
  value.catch(() => { if (cache.get(key)?.value === value) cache.delete(key); });
  if (cache.size > 5000) {
    for (const [k, v] of cache) { if (v.until <= now) cache.delete(k); }
    if (cache.size > 5000) cache.clear();
  }
  return value;
}
export function clearVendorCache() { cache.clear(); }
// After a partner saves their list, so the widget shows it straight away.
export function forgetPartner(recordId) { cache.delete("partner:" + recordId); }

// ── Algolia ──────────────────────────────────────────────────────────────────
async function algolia(path, body) {
  const res = await fetch(`https://${CONFIG.algoliaAppId}-dsn.algolia.net${path}`, {
    method: "POST",
    headers: {
      "X-Algolia-Application-Id": CONFIG.algoliaAppId,
      "X-Algolia-API-Key": CONFIG.algoliaKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(CONFIG.timeoutMs),
  });
  if (!res.ok) throw new Error(`Algolia ${path} -> ${res.status}`);
  return res.json();
}

// Same lookup the Softr profile block makes: facetFilters ["slug:<slug>"].
// Returns null for no such vendor, or one flagged for deletion.
export function vendorBySlug(slug) {
  if (!isSlug(slug)) return Promise.resolve(null);
  return cached("slug:" + slug, async () => {
    const r = await algolia(`/1/indexes/${encodeURIComponent(CONFIG.algoliaIndex)}/query`, {
      query: "", hitsPerPage: 1, facetFilters: ["slug:" + slug],
    });
    const hit = (r.hits || [])[0];
    return hit && !hit.deleteLater ? hit : null;
  });
}

// Several vendors by record id, in one request. Missing ones come back null.
async function vendorsByIds(ids) {
  if (!ids.length) return [];
  const r = await algolia("/1/indexes/*/objects", {
    requests: ids.map((objectID) => ({ indexName: CONFIG.algoliaIndex, objectID })),
  });
  return r.results || [];
}

export const recordIdOf = (hit) => String((hit && (hit.softrRecordId || hit.objectID)) || "");

// ── Softr: the Plan Here fields ──────────────────────────────────────────────
const truthy = (v) => v === true || v === "true" || v === 1 || v === "1";

// One entry of Partner Venues JSON, cleaned. Anything unusable is dropped.
function cleanVenueEntry(e) {
  if (!e || typeof e !== "object" || e.show === false) return null;
  const venueId = typeof e.venue_id === "string" && ID_RE.test(e.venue_id) ? e.venue_id : "";
  const name = typeof e.name === "string" ? e.name.trim().slice(0, 120) : "";
  if (!venueId && !name) return null;
  let photo = "";
  // The vendor's own photo is shown only when they confirmed we may show it.
  if (e.photo_ok === true && typeof e.photo_url === "string") {
    try {
      const u = new URL(e.photo_url);
      if (u.protocol === "https:") photo = u.toString();
    } catch { /* not a link: no photo */ }
  }
  // The vendor's own page for this venue (their portfolio, a gallery, a blog post).
  let link = "";
  if (typeof e.link_url === "string" && e.link_url) {
    try {
      const u = new URL(e.link_url);
      if (u.protocol === "https:" && !u.username && !u.password) link = u.toString().slice(0, 400);
    } catch { /* not a link */ }
  }
  return { venueId, name, city: typeof e.city === "string" ? e.city.trim().slice(0, 80) : "", photo, link };
}

export function parseVenuesJson(raw) {
  if (!raw) return [];
  let list;
  try { list = typeof raw === "string" ? JSON.parse(raw) : raw; } catch { return []; }
  // Saved by the partner kit as { v, terms, venues: [...] }; a plain list
  // typed in by hand still works.
  if (list && !Array.isArray(list) && Array.isArray(list.venues)) list = list.venues;
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const e of list) {
    const c = cleanVenueEntry(e);
    if (!c) continue;
    const key = c.venueId || "name:" + c.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(c);
    if (out.length >= CONFIG.maxVenues) break;
  }
  return out;
}

// { partner: bool, venues: [...] } for one vendor. Without Softr credentials,
// or when Softr cannot be read, the vendor is treated as not a partner: the
// plain profile still shows.
export function partnerInfo(softr, recordId) {
  if (!softr || !recordId || !ID_RE.test(recordId)) {
    return Promise.resolve({ partner: false, venues: [], reason: softr ? "no-record-id" : "softr-not-configured" });
  }
  const key = "partner:" + recordId;
  return cached(key, async () => {
    let rec;
    try { rec = await softr.getRecord(CONFIG.vendorsTable, recordId, CONFIG.timeoutMs); }
    catch (e) { console.warn("[vendors] partner fields unreadable for %s: %s", recordId, e?.message || e); throw e; }
    const f = (rec && rec.fields) || {};
    const partner = truthy(f[CONFIG.fPartner]);
    if (!partner) {
      // Checked again after a minute, so ticking the box shows up quickly.
      const e = cache.get(key);
      if (e) e.until = Date.now() + 60 * 1000;
      return { partner, venues: [], reason: "not-ticked" };
    }
    const entries = parseVenuesJson(f[CONFIG.fVenuesJson]);
    if (!entries.length) return { partner, venues: [] };
    // Fill in each listed venue from the directory.
    let hits = [];
    try { hits = await vendorsByIds(entries.filter((e) => e.venueId).map((e) => e.venueId)); }
    catch (e) { console.warn("[vendors] venue lookup failed: %s", e?.message || e); }
    const byId = new Map(hits.filter(Boolean).map((h) => [recordIdOf(h), h]));
    const venues = [];
    for (const e of entries) {
      const hit = e.venueId ? byId.get(e.venueId) : null;
      // A venue flagged for deletion is skipped. So is one that is not in the
      // directory and has no name of its own to show.
      if (hit && hit.deleteLater) continue;
      if (e.venueId && !hit && !e.name) continue;
      // Reviewed and public: it gets a link to its page and the directory's
      // details. A venue the partner added that is still waiting for review
      // shows by name only.
      const live = !!hit && hit.availableForBrowse !== false;
      venues.push({
        name: live ? String(hit.name || "") : (e.name || String(hit?.name || "")),
        location: live ? String(hit.location || "") : (e.city || String(hit?.location || "")),
        slug: live && isSlug(hit.slug) ? hit.slug : "",
        lat: hit ? Number(hit.latitude) || null : null,
        lng: hit ? Number(hit.longitude) || null : null,
        // On MyPlanning.ai pages: the vendor's photo, else the directory's.
        photo: e.photo || (live ? firstImage(hit) : ""),
        // In the widget on the vendor's website: ONLY the vendor's own photo.
        // Directory photos stay on MyPlanning.ai.
        photos: e.photo ? [e.photo] : [],
        ownPhoto: !!e.photo,
        link: e.link,
      });
    }
    return { partner, venues };
  }).catch(() => ({ partner: false, venues: [], reason: "softr-unreadable" }));
}

// Real venues from the directory, for the sample widget (/preview/sample).
// Empty when the directory cannot be read; the caller has a fallback.
export function sampleVenues() {
  return cached("sample-venues", async () => {
    const r = await algolia(`/1/indexes/${encodeURIComponent(CONFIG.algoliaIndex)}/query`, {
      query: "Napa", hitsPerPage: 40, filters: "availableForBrowse:true AND category:Venue",
    });
    const out = [];
    for (const hit of r.hits || []) {
      const lat = Number(hit.latitude), lng = Number(hit.longitude);
      const photos = galleryImages(hit);
      if (hit.deleteLater || !lat || !lng || !photos.length || !isSlug(hit.slug)) continue;
      out.push({ name: String(hit.name || ""), location: String(hit.location || ""), slug: hit.slug,
                 lat, lng, photo: photos[0], photos, ownPhoto: false });
      if (out.length >= 6) break;
    }
    return out;
  }, 60 * 60 * 1000).catch(() => []);
}

// ── Images ───────────────────────────────────────────────────────────────────
// Same order as the Softr blocks: cloudflareImages, imageSlots, gallery.
export function galleryImages(hit) {
  if (Array.isArray(hit.cloudflareImages) && hit.cloudflareImages.length) return hit.cloudflareImages.filter(Boolean).slice(0, 4);
  if (Array.isArray(hit.imageSlots)) { const d = hit.imageSlots.filter(Boolean); if (d.length) return d.slice(0, 4); }
  if (Array.isArray(hit.gallery)) return hit.gallery.map((g) => g && g.url).filter(Boolean).slice(0, 4);
  return [];
}
export const firstImage = (hit) => galleryImages(hit)[0] || "";

// Photos on images.myplanning.ai are full-size originals. Ask Cloudflare for a
// smaller copy, as the Add Vendors block does. Other hosts are left alone.
export function sized(url, width) {
  try {
    const u = new URL(url);
    if (u.hostname !== "images.myplanning.ai" || u.pathname.startsWith("/cdn-cgi/")) return url;
    return `${u.origin}/cdn-cgi/image/width=${width},quality=82,format=auto${u.pathname}${u.search}`;
  } catch { return url; }
}
