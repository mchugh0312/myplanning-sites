// Routes for vendors.myplanning.ai.
//
//   /{slug}                 a vendor or venue profile, built on the server so
//                           search engines read the real page
//   /embed/venues/{slug}    the venues widget a partner puts on their website
//   /partner/{slug}         the partner kit: badge, widget and email link to copy
//   /v/{slug}               the badge link: counted, then on to the profile
//   /b/{slug}               the link for couples who booked the vendor: counted,
//                           then on to Plan a Wedding with the vendor attached
//   /go/save/{slug}         "Save to My Wedding Plan": counted, then on to
//                           Plan a Wedding with the vendor attached
//   /list-your-business     the Partner Portal (portal.mjs); /edit opens the
//                           form for a vendor holding a private link
import zlib from "node:zlib";
import { vendorBySlug, partnerInfo, recordIdOf, isSlug, sampleVenues, forgetPartner } from "./data.mjs";
import { profilePage, embedPage, kitPage, messagePage, previewPage, vendorViewPage, SAMPLE_VENDOR, SAMPLE_VENUES } from "./render.mjs";
import { portalPage } from "./portal.mjs";

const APP = "https://www.myplanning.ai";
// Where "Save to My Wedding Plan" and the booked-client link send a couple.
const SAVE_URL = process.env.VENDOR_SAVE_URL || `${APP}/plan-a-wedding`;
const REFS = new Set(["badge", "widget", "booked"]);
// Served from public/ by the main server, on this address too.
const SHARED_FILES = /^\/(favicon\.ico|favicon-16x16\.png|favicon-32x32\.png|apple-touch-icon\.png|og-image\.png)$/;
const BOT_RE = /bot\b|crawler|spider|preview|facebookexternalhit|whatsapp|slack|curl\/|wget|python-requests|headlesschrome/i;

// ── Counting ─────────────────────────────────────────────────────────────────
// Totals per vendor (record id), held in memory and sent to the MyPlanning.ai
// API every 10 minutes and on shutdown, which adds them to the Vendor Stats
// table (one row per vendor per month). The event names are the table's:
//   profile_view, badge_click, widget_view, booked_link_click, save_click.
// Needs STATS_INGEST_KEY, the same value as on the API service. Without it,
// or if the API does not answer, the totals are written to the log instead.
const STATS_API = (process.env.PARTNER_API_BASE || "https://wedding-recommender.onrender.com").replace(/\/+$/, "");
const STATS_KEY = process.env.STATS_INGEST_KEY || "";
const counts = new Map();
function count(vendorId, what, req) {
  const ua = String(req.headers["user-agent"] || "");
  if (!vendorId || !ua || BOT_RE.test(ua) || req.method === "HEAD") return;
  const key = vendorId + " " + what;
  counts.set(key, (counts.get(key) || 0) + 1);
}
export async function flushCounts() {
  if (!counts.size) return;
  const rows = [...counts].map(([key, n]) => { const [vendor_id, event] = key.split(" "); return { vendor_id, event, n }; });
  counts.clear();
  if (STATS_KEY) {
    try {
      const r = await fetch(STATS_API + "/stats/ingest", {
        method: "POST", headers: { "Content-Type": "application/json", "x-stats-key": STATS_KEY },
        body: JSON.stringify({ rows }), signal: AbortSignal.timeout(8000),
      });
      if (r.ok) return;
      console.warn("[partner-stats] the API answered %s", r.status);
    } catch (e) { console.warn("[partner-stats] could not send: %s", e?.message || e); }
  } else console.warn("[partner-stats] STATS_INGEST_KEY is not set");
  for (const row of rows) console.log("[partner-stats] %s", JSON.stringify(row));
}
setInterval(() => { flushCounts().catch(() => {}); }, 10 * 60 * 1000).unref();

// ── Responses ────────────────────────────────────────────────────────────────
function html(req, res, status, body, extra = {}) {
  const buf = Buffer.from(body, "utf8");
  const headers = { "Content-Type": "text/html; charset=utf-8",
                    "Cache-Control": "public, max-age=0, must-revalidate",
                    "X-Content-Type-Options": "nosniff", Vary: "Accept-Encoding", ...extra };
  const done = (out, enc) => {
    if (enc) headers["Content-Encoding"] = enc;
    headers["Content-Length"] = out.length;
    res.writeHead(status, headers);
    res.end(req.method === "HEAD" ? undefined : out);
  };
  if (buf.length > 1024 && /\bgzip\b/.test(String(req.headers["accept-encoding"] || ""))) {
    zlib.gzip(buf, { level: 6 }, (err, out) => (err ? done(buf) : done(out, "gzip")));
  } else done(buf);
}
function redirect(res, location) {
  res.writeHead(302, { Location: location, "Cache-Control": "no-store, max-age=0",
                       "X-Robots-Tag": "noindex, nofollow" });
  res.end();
}
const notFound = (req, res) => html(req, res, 404, messagePage({
  title: "We Couldn't Find That Page",
  text: "This vendor may have been removed, or the link may be mistyped.",
}), { "X-Robots-Tag": "noindex" });

// Real venues from the directory when it can be read, so the sample shows
// real photos; the invented ones otherwise.
async function sampleOrInvented() {
  const real = await sampleVenues().catch(() => []);
  // The sample shows both buttons; "See Our Work Here" has nowhere real to go.
  return (real.length >= 3 ? real : SAMPLE_VENUES).map((v) => ({ ...v, link: "https://www.myplanning.ai/vendors" }));
}

// /partner and /preview for a vendor who is not a partner (yet). Says why in
// the log, since the page itself is public.
function notPartner(req, res, slug, id, info) {
  console.warn("[vendors] %s (record %s) is not shown as a partner: %s", slug, id || "none", info.reason || "unknown");
  html(req, res, 404, messagePage({
    title: "Not a Plan Here Partner Yet",
    text: "This page opens once Plan Here Partner is ticked for this vendor. If it was ticked just now, please try again in a minute.",
  }), { "X-Robots-Tag": "noindex", "Cache-Control": "no-store" });
}

function planUrl(vendor, { status, source, refVendorId }) {
  const u = new URL(SAVE_URL);
  u.searchParams.set("add_vendor", recordIdOf(vendor));
  // For the wording on Plan a Wedding only ("We'll add <name> ...").
  u.searchParams.set("add_kind", /\bvenue\b/i.test([].concat(vendor.category || []).join(" ")) ? "venue" : "vendor");
  if (vendor.name) u.searchParams.set("add_name", String(vendor.name).slice(0, 80));
  if (status) u.searchParams.set("add_status", status);
  if (source) u.searchParams.set("ref_source", source);
  if (refVendorId) u.searchParams.set("ref_vendor", refVendorId);
  return u.toString();
}

const refreshed = new Map();

// Returns true when it answered, false to let the main server serve a shared
// file (the icons). Never falls through to the wedding-site routes.
export async function handleVendors(req, res, url, pathname, { softr }) {
  if (SHARED_FILES.test(pathname)) return false;
  if (pathname === "/") { redirect(res, `${APP}/vendors`); return true; }
  if (pathname === "/robots.txt") {
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" });
    res.end("User-agent: *\nDisallow: /embed/\nDisallow: /partner/\nDisallow: /go/\nDisallow: /v/\nDisallow: /b/\nDisallow: /preview/\n");
    return true;
  }

  // The Partner Portal. Checked before the vendor lookup: these are not slugs.
  const clean = pathname.replace(/\/+$/, "");
  if (clean === "/list-your-business" || clean === "/list-your-business/edit") {
    const edit = clean.endsWith("/edit");
    html(req, res, 200, portalPage({ edit }), {
      "Content-Security-Policy": "frame-ancestors 'self'", "Referrer-Policy": "same-origin",
      "Cache-Control": "no-store", ...(edit ? { "X-Robots-Tag": "noindex, nofollow" } : {}),
    });
    return true;
  }

  const parts = pathname.replace(/^\/+|\/+$/g, "").split("/");
  const slug = parts[parts.length - 1];
  if (!isSlug(slug)) { notFound(req, res); return true; }
  const kind = parts.length === 1 ? "profile" : parts.slice(0, -1).join("/");
  if (!["profile", "v", "b", "go/save", "embed/venues", "partner", "preview", "refresh"].includes(kind)) { notFound(req, res); return true; }

  // A demonstration with invented venues, for showing the widget to a vendor
  // before they have a list of their own.
  if (slug === "sample" && (kind === "preview" || kind === "embed/venues")) {
    html(req, res, 200, kind === "preview"
      ? previewPage({ vendor: SAMPLE_VENDOR, sample: true })
      : embedPage({ vendor: SAMPLE_VENDOR, venues: await sampleOrInvented(), creditHref: "https://www.myplanning.ai/", look: url.searchParams }),
      { "X-Robots-Tag": "noindex, nofollow" });
    return true;
  }

  let vendor;
  try { vendor = await vendorBySlug(slug); }
  catch (e) {
    console.error("[vendors] lookup failed for %s: %s", slug, e?.message || e);
    html(req, res, 503, messagePage({ title: "One Moment",
      text: "We could not load this page just now. Please refresh in a minute." }),
      { "Retry-After": "60", "X-Robots-Tag": "noindex", "Cache-Control": "no-store" });
    return true;
  }
  if (!vendor) { notFound(req, res); return true; }
  const id = recordIdOf(vendor);

  if (kind === "v") {
    count(id, "badge_click", req);
    redirect(res, `/${slug}?ref=badge`);
    return true;
  }

  // The kit page calls this after a partner saves their venues, so the widget
  // shows the change at once. Anyone may call it: all it costs is one re-read,
  // at most every ten seconds per vendor.
  if (kind === "refresh") {
    const last = refreshed.get(id) || 0;
    if (Date.now() - last > 10000) { refreshed.set(id, Date.now()); forgetPartner(id); }
    if (refreshed.size > 2000) refreshed.clear();
    res.writeHead(204, { "Cache-Control": "no-store" }); res.end();
    return true;
  }

  const info = await partnerInfo(softr, id);

  if (kind === "b") {
    // Only a partner's couples start with the vendor already Booked.
    if (!info.partner) { redirect(res, `/${slug}`); return true; }
    count(id, "booked_link_click", req);
    redirect(res, planUrl(vendor, { status: "booked", source: "booked", refVendorId: id }));
    return true;
  }

  if (kind === "go/save") {
    const ref = REFS.has(url.searchParams.get("ref")) ? url.searchParams.get("ref") : "";
    // Who gets the credit: the vendor whose badge was clicked, or the partner
    // whose widget led here.
    let refVendorId = ref === "badge" && info.partner ? id : "";
    const via = url.searchParams.get("via");
    if (ref === "widget" && isSlug(via)) {
      const v = await vendorBySlug(via).catch(() => null);
      if (v) refVendorId = recordIdOf(v);
    }
    count(id, "save_click", req);
    redirect(res, planUrl(vendor, { source: ref || "profile", refVendorId }));
    return true;
  }

  if (kind === "embed/venues") {
    if (!info.partner) { notFound(req, res); return true; }
    count(id, "widget_view", req);
    html(req, res, 200, embedPage({ vendor, venues: info.venues, look: url.searchParams }), { "X-Robots-Tag": "noindex" });
    return true;
  }

  if (kind === "preview") {
    if (!info.partner) { notPartner(req, res, slug, id, info); return true; }
    html(req, res, 200, previewPage({ vendor, sample: false }),
         { "X-Robots-Tag": "noindex, nofollow", "Content-Security-Policy": "frame-ancestors 'self'" });
    return true;
  }

  if (kind === "partner") {
    if (!info.partner) { notPartner(req, res, slug, id, info); return true; }
    html(req, res, 200, kitPage({ vendor, venues: info.venues }),
         { "X-Robots-Tag": "noindex, nofollow", "Content-Security-Policy": "frame-ancestors 'self'" });
    return true;
  }

  // How couples see this listing: the link vendor relations send the vendor.
  // Not counted as a profile view (it's the vendor looking at themselves).
  if (url.searchParams.get("view") === "vendor") {
    html(req, res, 200, vendorViewPage({ vendor, partner: info.partner, venues: info.venues }),
         { "X-Robots-Tag": "noindex, nofollow", "Content-Security-Policy": "frame-ancestors 'self'", "Cache-Control": "no-store" });
    return true;
  }

  // The profile.
  const ref = REFS.has(url.searchParams.get("ref")) ? url.searchParams.get("ref") : "";
  const via = url.searchParams.get("via");
  let viaName = "";
  if (ref === "widget" && isSlug(via)) {
    const v = await vendorBySlug(via).catch(() => null);
    if (v) viaName = String(v.name || "");
  }
  count(id, "profile_view", req);
  const q = new URLSearchParams();
  if (ref) q.set("ref", ref);
  if (ref === "widget" && viaName) q.set("via", via);
  const saveQuery = q.toString() ? "?" + q.toString() : "";
  // A venue or vendor that is not public in the directory yet (new, in review
  // or inactive) opens for whoever has the link, but is kept out of search.
  const hidden = vendor.availableForBrowse === false;
  html(req, res, 200, profilePage({ vendor, partner: info.partner, venues: info.venues, ref, viaName, saveQuery }),
       { "Content-Security-Policy": "frame-ancestors 'self'", ...(hidden ? { "X-Robots-Tag": "noindex" } : {}) });
  return true;
}
