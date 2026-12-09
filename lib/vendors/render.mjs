// HTML for vendors.myplanning.ai. Plain strings, no template library.
// Every value from the directory goes through esc() before it reaches a page.
import { galleryImages, recordIdOf } from "./data.mjs";

export const SITE = "https://vendors.myplanning.ai";
const APP = "https://www.myplanning.ai";
const LOGO = "https://assets.softr-files.com/applications/98da9671-14f5-418f-b98a-6f8fb833401f/assets/8815fd0e-bd66-4add-8c28-b9ec1e2509e3.png";
const CURATED = "https://assets.softr-files.com/applications/98da9671-14f5-418f-b98a-6f8fb833401f/assets/79daccf0-07d5-43b8-9794-6cd5f04558a8.png";
const GOOGLE_LOGO = "https://assets.softr-files.com/applications/98da9671-14f5-418f-b98a-6f8fb833401f/assets/48054c8a-eaa0-4017-a722-fa7f3c4ed661.png";
const FONTS = "https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Open+Sans:wght@400;600;700&display=swap";

export const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g,
  (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
// JSON placed inside a <script>: "<" is escaped so no string can close the tag.
const inlineJson = (v) => JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

const label = (v) => {
  if (Array.isArray(v)) return v.map(label).filter(Boolean).join(", ");
  if (v && typeof v === "object") return String(v.label || v.name || v.value || "");
  const t = String(v == null ? "" : v).trim();
  // Some select values reach the search index as the text of a record,
  // {'id': '...', 'label': 'Indoor + Outdoor'}. Show the label only.
  if (/^[\[{]/.test(t)) {
    const found = [...t.matchAll(/['"]label['"]\s*:\s*(?:'([^']*)'|"([^"]*)")/g)].map((m) => m[1] ?? m[2]).filter(Boolean);
    return found.join(", ");
  }
  return t;
};
const list = (v) => (Array.isArray(v) ? v : v ? String(v).split(",") : []).map(label).filter(Boolean);

function httpUrl(raw) {
  let s = String(raw || "").trim();
  if (!s) return "";
  if (/^\/\//.test(s)) s = "https:" + s;
  else if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = "https://" + s;
  try { const u = new URL(s); return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : ""; }
  catch { return ""; }
}
const price = (p) => { const n = Number(p); return n > 0 ? "$" + n.toLocaleString("en-US") : ""; };
// The catalogue sometimes holds a note from the tool that wrote the highlight
// instead of a highlight. Same list the Softr blocks check.
const BAD_USP = ["cannot access", "unable to access", "can't access", "cant access", "inaccessible", "unable to verify"];
const usp = (v) => { const s = String(v || "").trim(); return s && !BAD_USP.some((p) => s.toLowerCase().includes(p)) ? s : ""; };
const clip = (s, n) => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : s; };
const isVenue = (v) => label(v.category).toLowerCase() === "venue";

const BASE_CSS = `
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;font-family:"Open Sans",system-ui,sans-serif;color:#121212;background:#F9F7F5;line-height:1.55;-webkit-font-smoothing:antialiased}
a{color:inherit}img{max-width:100%;display:block}
.serif{font-family:"Instrument Serif",Georgia,serif;font-weight:400}
.wrap{max-width:1040px;margin:0 auto;padding:0 20px}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 22px;border-radius:999px;font-size:14px;font-weight:600;text-decoration:none;border:1px solid #4B5244;cursor:pointer}
.btn.solid{background:#4B5244;color:#fff}.btn.out{background:transparent;color:#4B5244}
.btn:hover{opacity:.9}.btn:focus-visible,a:focus-visible{outline:2px solid #4B5244;outline-offset:3px}
`;

function page({ title, description, canonical, image, robots, head = "", body, css = "" }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
${description ? `<meta name="description" content="${esc(description)}">` : ""}
${robots ? `<meta name="robots" content="${esc(robots)}">` : ""}
${canonical ? `<link rel="canonical" href="${esc(canonical)}">` : ""}
<meta property="og:type" content="website">
<meta property="og:site_name" content="MyPlanning.ai">
<meta property="og:title" content="${esc(title)}">
${description ? `<meta property="og:description" content="${esc(description)}">` : ""}
${canonical ? `<meta property="og:url" content="${esc(canonical)}">` : ""}
${image ? `<meta property="og:image" content="${esc(image)}"><meta name="twitter:card" content="summary_large_image">` : ""}
<link rel="icon" href="/favicon.ico">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS}">
<style>${BASE_CSS}${css}</style>
${head}
</head>
<body>
${body}
</body>
</html>`;
}

// The same links, in the same order, as the bar on www.myplanning.ai.
const NAV = [["Plan A Wedding", "/plan-a-wedding"], ["Venues", "/venues"], ["Vendors", "/vendors"], ["Registry", "/registry"]];
const topBar = () => `<header class="top"><div class="wrap topin"><a href="${APP}/" aria-label="MyPlanning.ai home"><img src="${LOGO}" alt="MyPlanning.ai" style="height:26px;width:auto"></a>
<nav aria-label="MyPlanning.ai">${NAV.map(([t, h]) => `<a href="${APP}${h}">${t}</a>`).join("")}</nav></div></header>`;

const ICON = (d) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONS = {
  phone: ICON('<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>'),
  mail: ICON('<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>'),
  pin: ICON('<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>'),
  globe: ICON('<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>'),
  share: ICON('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4"/><path d="m15.4 6.5-6.8 4"/>'),
  instagram: ICON('<rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/>'),
  facebook: ICON('<path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/>'),
  pinterest: ICON('<circle cx="12" cy="12" r="10"/><path d="M11 8.5 8.5 21"/><path d="M9.7 14.5a3.5 3.5 0 1 0 1.3-6.3 3.6 3.6 0 0 0-2.8 3.6"/>'),
  tiktok: ICON('<path d="M9 12a4 4 0 1 0 4 4V3a5 5 0 0 0 5 5"/>'),
  linkedin: ICON('<path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6z"/><rect x="2" y="9" width="4" height="12"/><circle cx="4" cy="4" r="2"/>'),
  youtube: ICON('<rect x="2" y="5" width="20" height="14" rx="4"/><path d="m10 9 5 3-5 3z"/>'),
};
// Footer links and social accounts. SOCIAL: [icon name, label, address].
const FOOT_LINKS = [["Browse Vendors", "/vendors"], ["Browse Venues", "/venues"], ["Terms of Use", "/terms-of-use"], ["Privacy & Cookie Policy", "/privacy-policy"]];
const SOCIAL = [];
const footer = () => `<footer class="foot"><div class="wrap">
<a href="${APP}/"><img src="${LOGO}" alt="MyPlanning.ai" style="height:34px;width:auto;margin:0 auto 14px"></a>
<p>${FOOT_LINKS.map(([t, h]) => `<a href="${APP}${h}">${esc(t)}</a>`).join(" · ")}</p>
${SOCIAL.length ? `<p class="social">${SOCIAL.map(([i, t, h]) => `<a href="${esc(h)}" target="_blank" rel="noopener" aria-label="${esc(t)}" title="${esc(t)}">${ICONS[i] || ""}</a>`).join("")}</p>` : ""}
<p class="small">Copyright © ${new Date().getFullYear()} MyPlanning.ai, Inc. All rights reserved.</p>
</div></footer>`;

const PROFILE_CSS = `
body{background:#A9BDC4}
.top{background:#F9F7F5;border-bottom:1px solid #E6DED4;padding:12px 0}
.topin{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}
.top nav{display:flex;gap:22px;flex-wrap:wrap;font-size:13.5px;font-weight:600}
.top nav a{text-decoration:none;padding:6px 0}.top nav a:hover{text-decoration:underline}
.welcome{background:#4B5244;color:#fff;font-size:14px;padding:10px 0;text-align:center}
.card{background:#F9F7F5;border-radius:10px;max-width:820px;margin:32px auto;padding:28px 30px 30px}
@media(max-width:600px){.card{margin:16px auto;padding:20px 16px 22px}}
.hero h1{font-size:clamp(28px,5vw,38px);line-height:1.12;margin:0;display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.hero h1 img{height:40px;width:auto;font:12px "Open Sans",sans-serif}
.meta{margin:8px 0 0;font-size:14.5px;display:flex;align-items:center;gap:6px}
.cta{display:flex;gap:10px;flex-wrap:wrap;margin:16px 0 0}
.gallery{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:20px 0 6px}
.gallery img{width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:8px;background:#E6DED4}
.gallery.one{grid-template-columns:1fr}
.credit{display:flex;align-items:center;gap:5px;font-size:11px;color:#6E6152;margin:0 0 4px}
.credit img{height:12px;width:auto;display:inline-block}
section{padding:14px 0 4px}
h2{font-family:"Instrument Serif",Georgia,serif;font-weight:400;font-size:21px;line-height:1.2;margin:0 0 6px}
.about{white-space:pre-line;font-size:14.5px;margin:0}
.usp{font-style:italic;font-size:14.5px;margin:0}
.facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px 18px;margin:0}
.facts dt{font-family:"Instrument Serif",Georgia,serif;font-size:19px}.facts dd{margin:2px 0 0;font-size:14px}
.tags{display:flex;flex-wrap:wrap;gap:8px;margin:0;padding:0;list-style:none}
.tags li{background:#8C7D6E;color:#fff;border-radius:999px;padding:3px 12px;font-size:12.5px;font-weight:600}
.venues{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:12px;padding:0;margin:10px 0 0;list-style:none}
.venue{background:#fff;border:1px solid #E6DED4;border-radius:8px;overflow:hidden;height:100%}
.venue a{display:block;text-decoration:none;height:100%}
.venue img,.venue .noimg{width:100%;aspect-ratio:4/3;object-fit:cover;background:#D9CDBF}
.venue .t{padding:10px 12px 12px}.venue .n{font-family:"Instrument Serif",Georgia,serif;font-size:19px;line-height:1.2}
.venue .l{font-size:12.5px;color:#6E6152;margin-top:2px}
.contact{display:flex;flex-wrap:wrap;gap:10px;margin:4px 0 0;padding:0;list-style:none}
.contact a{display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border:1px solid #8C7D6E;border-radius:999px;background:#F0EDE8;color:#121212;text-decoration:none}
.contact a:hover{background:#D9CDBF}
.plan{border-top:1px solid #D9CDBF;margin-top:20px;padding-top:20px;text-align:center}
.plan h2{font-size:26px}.plan p{max-width:52ch;margin:0 auto 14px;font-size:14.5px}
.more{text-align:center;margin:0 0 36px;font-size:14px}.more a{color:#121212}
.foot{background:#F0EDE8;border-top:1px solid #E6DED4;padding:30px 0;text-align:center;font-size:13.5px}
.foot p{margin:0 0 8px}.foot .small{font-size:11.5px;color:#6E6152}
.foot .social{display:flex;justify-content:center;gap:10px;margin:14px 0}
.foot .social a{display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border:1px solid #8C7D6E;border-radius:999px;color:#121212}
hr{border:0;border-top:1px solid #D9CDBF;margin:14px 0 0}
`;

export function profilePage({ vendor, partner, venues, ref, viaName, saveQuery = "" }) {
  const name = label(vendor.name) || "Vendor";
  const first = name.split(/\s+/)[0];
  const cat = label(vendor.category);
  const loc = label(vendor.location);
  const venue = isVenue(vendor);
  const slug = String(vendor.slug);
  const url = `${SITE}/${slug}`;
  const imgs = galleryImages(vendor);
  const highlight = usp(vendor.usp);
  const about = String(vendor.description || "").trim();
  const from = price(vendor.startingPrice);
  const areas = list(vendor.neighborhood).join(", ");
  const tags = list(vendor.styleTags).slice(0, 12);
  const capacity = Number(vendor.capacity) > 0 ? Number(vendor.capacity) : 0;
  const inout = label(vendor.indoorOutdoor);
  const website = httpUrl(vendor.website), social = httpUrl(vendor.socialMedia);
  const phone = String(vendor.contactNumber || "").trim();
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(vendor.contactEmail || "").trim()) ? String(vendor.contactEmail).trim() : "";
  const mapQ = [name, label(vendor.formattedAddress) || loc].filter(Boolean).join(", ");
  const saveHref = `/go/save/${slug}${saveQuery}`;

  const title = [name, cat && loc ? `${cat} in ${loc}` : cat || loc, "MyPlanning.ai"].filter(Boolean).join(" | ");
  const description = clip(highlight || about || `${name}${cat ? ", " + cat.toLowerCase() : ""}${loc ? " in " + loc : ""}. See details and add them to your wedding plan on MyPlanning.ai.`, 158);

  const ld = {
    "@context": "https://schema.org", "@type": venue ? "EventVenue" : "LocalBusiness",
    name, url, ...(about ? { description: clip(about, 500) } : {}),
    ...(imgs.length ? { image: imgs } : {}),
    ...(loc ? { address: { "@type": "PostalAddress", addressLocality: loc } } : {}),
    ...(Number(vendor.latitude) && Number(vendor.longitude)
      ? { geo: { "@type": "GeoCoordinates", latitude: Number(vendor.latitude), longitude: Number(vendor.longitude) } } : {}),
    ...(website ? { sameAs: [website, social].filter(Boolean) } : {}),
  };

  const welcome = ref === "badge" || ref === "booked"
    ? `Welcome. You came from ${esc(name)}'s website.`
    : ref === "widget" && viaName ? `Recommended by ${esc(viaName)}.` : "";

  const facts = [
    from && ["Starting Price", from],
    venue && capacity && ["Capacity", `${capacity.toLocaleString("en-US")} guests`],
    venue && inout && ["Type", inout],
    !venue && cat && ["Category", cat],
    areas && ["Service Area", areas],
  ].filter(Boolean);

  const venueCards = venues.map((v) => {
    const pic = v.photo ? `<img src="${esc(v.photo)}" alt="" loading="lazy" onerror="this.outerHTML='&lt;div class=&quot;noimg&quot;&gt;&lt;/div&gt;'">` : `<div class="noimg"></div>`;
    const text = `<div class="t"><div class="n">${esc(v.name)}</div>${v.location ? `<div class="l">${esc(v.location)}</div>` : ""}</div>`;
    return `<li class="venue">${v.slug
      ? `<a href="/${esc(v.slug)}?ref=widget&amp;via=${esc(slug)}">${pic}${text}</a>`
      : `<div>${pic}${text}</div>`}</li>`;
  }).join("");

  const ic = (href, text, icon, ext) => `<li><a href="${esc(href)}" aria-label="${esc(text)}" title="${esc(text)}"${ext ? ' target="_blank" rel="noopener nofollow"' : ""}>${ICONS[icon]}</a></li>`;
  const contact = [
    phone && ic(`tel:${phone.replace(/[^\d+]/g, "")}`, `Call ${phone}`, "phone"),
    email && ic(`mailto:${email}`, `Email ${name}`, "mail"),
    mapQ && ic(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQ)}`, "View on Map", "pin", true),
    website && ic(website, "Visit Website", "globe", true),
    social && ic(social, "Social Media", "share", true),
  ].filter(Boolean).join("");

  const body = `${topBar()}
${welcome ? `<div class="welcome"><div class="wrap">${welcome}</div></div>` : ""}
<main class="wrap"><div class="card">
<div class="hero">
<h1 class="serif">${esc(name)}${vendor.mpCurated ? `<img src="${CURATED}" alt="MyPlanning Curated">` : ""}</h1>
${loc || (!venue && cat) ? `<p class="meta">${loc ? ICONS.pin : ""}<span>${[!venue && cat, loc].filter(Boolean).map(esc).join(" · ")}</span></p>` : ""}
<div class="cta"><a class="btn solid" href="${esc(saveHref)}" rel="nofollow">Save to My Wedding Plan</a></div>
</div>
${imgs.length ? `<div class="gallery ${imgs.length === 1 ? "one" : ""}">${imgs.map((u, i) =>
    `<img src="${esc(u)}" alt="${esc(name)}, photo ${i + 1}"${i ? ' loading="lazy"' : ""} onerror="this.remove()">`).join("")}</div>
<p class="credit"><span>Photos and place data powered by</span><img src="${GOOGLE_LOGO}" alt="Google Maps"></p>` : ""}
${highlight ? `<section><h2>What Makes ${venue ? "It" : "Us"} Special</h2><p class="usp">${esc(highlight)}</p></section>` : ""}
${about ? `<section><h2>Description</h2><p class="about">${esc(about)}</p></section>` : ""}
${facts.length ? `<section><dl class="facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl></section>` : ""}
${tags.length ? `<section><h2>Vibe/Style</h2><ul class="tags">${tags.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></section>` : ""}
${partner && venueCards ? `<hr><section id="venues"><h2>Venues ${esc(first)} Has Worked At</h2><ul class="venues">${venueCards}</ul></section>` : ""}
${contact ? `<hr><section id="contact"><h2>Contact Information</h2><ul class="contact">${contact}</ul></section>` : ""}
<div class="plan"><h2 class="serif">Plan the Rest in One Place</h2>
<p>Keep ${esc(name)} with your budget, guest list and every other vendor. MyPlanning.ai is free for couples.</p>
<a class="btn solid" href="${esc(saveHref)}" rel="nofollow">Start My Free Plan</a></div>
</div>
<p class="more"><a href="${APP}/${venue ? "venues" : "vendors"}">Browse more ${venue ? "venues" : "vendors"} on MyPlanning</a></p>
</main>
${footer()}`;

  return page({
    title, description, canonical: url, image: imgs[0] || "",
    robots: vendor.availableForBrowse === false ? "noindex, nofollow" : "",
    head: `<script type="application/ld+json">${inlineJson(ld)}</script>`,
    css: PROFILE_CSS, body,
  });
}

export function messagePage({ title, text }) {
  return page({
    title: `${title} | MyPlanning.ai`, robots: "noindex",
    css: PROFILE_CSS + `.msg{text-align:center;padding:60px 24px}.msg h1{font-size:38px;margin:0 0 10px}`,
    body: `${topBar()}<main class="wrap"><div class="card msg"><h1 class="serif">${esc(title)}</h1><p>${esc(text)}</p>
<p style="margin-top:22px"><a class="btn solid" href="${APP}/vendors">Browse Vendors</a></p></div></main>${footer()}`,
  });
}

// ── The venues widget (shown inside an iframe on the vendor's own website) ───
const EMBED_CSS = `
body{background:#fff}
.w{padding:16px}
.w h1{font-size:24px;line-height:1.2;margin:0 0 12px}
#map{height:260px;border-radius:8px;background:#E6DED4;margin:0 0 14px;z-index:0}
.vl{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px}
.vl a,.vl .row{display:flex;gap:10px;align-items:center;text-decoration:none;border:1px solid #E6DED4;border-radius:8px;padding:8px;background:#F9F7F5;min-height:64px}
.vl a:hover{border-color:#4B5244}
.vl img,.vl .ni{flex:0 0 56px;width:56px;height:48px;object-fit:cover;border-radius:6px;background:#D9CDBF}
.vl .n{font-size:14px;font-weight:600;line-height:1.25}.vl .l{font-size:12px;color:#6E6152}
.by{display:flex;justify-content:flex-end;margin-top:12px}
.by a{display:inline-flex;align-items:center;gap:6px;font-size:12px;text-decoration:none;color:#4B5244;border:1px solid #D9CDBF;border-radius:999px;padding:5px 12px;background:#F9F7F5}
.empty{color:#6E6152;font-size:14px}
`;

export function embedPage({ vendor, venues, creditHref = "" }) {
  const name = label(vendor.name) || "This vendor";
  const slug = String(vendor.slug);
  const points = venues.filter((v) => v.lat && v.lng).map((v) => ({
    n: v.name, lat: v.lat, lng: v.lng, u: v.slug ? `${SITE}/${v.slug}?ref=widget&via=${slug}` : "",
  }));
  const rows = venues.map((v) => {
    const pic = v.photo ? `<img src="${esc(v.photo)}" alt="" loading="lazy" onerror="this.outerHTML='&lt;span class=&quot;ni&quot;&gt;&lt;/span&gt;'">` : `<span class="ni"></span>`;
    const txt = `<span><span class="n">${esc(v.name)}</span>${v.location ? `<br><span class="l">${esc(v.location)}</span>` : ""}</span>`;
    return `<li>${v.slug
      ? `<a href="${SITE}/${esc(v.slug)}?ref=widget&amp;via=${esc(slug)}" target="_blank" rel="noopener">${pic}${txt}</a>`
      : `<span class="row">${pic}${txt}</span>`}</li>`;
  }).join("");
  const map = points.length ? `<div id="map" role="img" aria-label="Map of the venues listed below"></div>
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css">
<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"></script>
<script>
(function(){
  var pts=${inlineJson(points)};
  function fail(){var m=document.getElementById("map");if(m)m.style.display="none";}
  if(!window.L){fail();return;}
  try{
    var map=L.map("map",{scrollWheelZoom:false,attributionControl:true});
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:18,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'}).addTo(map);
    var b=[];
    pts.forEach(function(p){
      var mk=L.circleMarker([p.lat,p.lng],{radius:8,color:"#4B5244",weight:2,fillColor:"#A9BDC4",fillOpacity:1}).addTo(map);
      var el=document.createElement(p.u?"a":"span");el.textContent=p.n;
      if(p.u){el.href=p.u;el.target="_blank";el.rel="noopener";}
      mk.bindPopup(el);b.push([p.lat,p.lng]);
    });
    if(b.length===1)map.setView(b[0],12);else map.fitBounds(b,{padding:[28,28],maxZoom:13});
  }catch(e){fail();}
})();
</script>` : "";
  return page({
    title: `Venues ${name} Has Worked At`, robots: "noindex",
    css: EMBED_CSS,
    body: `<div class="w"><h1 class="serif">Venues ${esc(name)} Has Worked At</h1>
${venues.length ? `${map}<ul class="vl">${rows}</ul>` : `<p class="empty">Venues will appear here soon.</p>`}
<div class="by"><a href="${esc(creditHref || `${SITE}/v/${slug}?src=widget`)}" target="_blank" rel="noopener">Plan here ✦ MyPlanning.ai</a></div></div>`,
  });
}

// ── The partner kit: what a vendor copies onto their own site and emails ────
export function badgeSnippet(slug, dark) {
  const c = dark
    ? "background:#4B5244;color:#FFFFFF;border:1px solid #4B5244"
    : "background:#F9F7F5;color:#4B5244;border:1px solid #D9CDBF";
  return `<a href="${SITE}/v/${slug}" target="_blank" rel="nofollow noopener" style="display:inline-flex;align-items:center;gap:6px;padding:7px 14px;border-radius:999px;font:600 13px/1.2 system-ui,sans-serif;text-decoration:none;${c}">Plan here &#10022; MyPlanning.ai</a>`;
}
export const widgetSnippet = (slug, name) =>
  `<iframe src="${SITE}/embed/venues/${slug}" title="Venues ${esc(name)} has worked at" width="100%" height="560" style="border:0;max-width:100%" loading="lazy"></iframe>`;

export function kitPage({ vendor, venues }) {
  const name = label(vendor.name), slug = String(vendor.slug);
  const box = (id, code) => `<textarea id="${id}" readonly rows="4" onclick="this.select()">${esc(code)}</textarea>`;
  const emailText = `Planning the rest of your wedding? My couples use MyPlanning.ai to keep their budget, guests and vendors in one place. It's free, and I'm already in your plan: ${SITE}/b/${slug}`;
  return page({
    title: `Plan Here Partner Kit: ${name}`, robots: "noindex, nofollow",
    css: PROFILE_CSS + `.kit h1{font-size:38px;margin:0 0 6px}.kit h2{margin-top:8px}.kit textarea{width:100%;font:13px/1.5 ui-monospace,Menlo,Consolas,monospace;border:1px solid #8C7D6E;border-radius:8px;padding:10px;background:#fff;resize:vertical}
.kit .prev{display:flex;gap:14px;align-items:center;flex-wrap:wrap;padding:16px;border-radius:8px;margin:10px 0}.kit .hint{font-size:13px;color:#5F5448;margin:6px 0 0}.kit iframe{border:1px solid #E6DED4;border-radius:8px}`,
    body: `${topBar()}<main class="wrap"><div class="card kit">
<h1 class="serif">Plan Here Partner Kit</h1><p>For ${esc(name)}. Copy each piece onto your own website or into your emails.</p>
<section><h2>1. The Badge</h2><p>Paste this where you want the badge to show, such as your website footer. It links to <a href="/${esc(slug)}">your MyPlanning.ai profile</a>.</p>
<div class="prev" style="background:#fff;border:1px solid #E6DED4">${badgeSnippet(slug, false)}<span class="hint">For light backgrounds.</span></div>${box("b1", badgeSnippet(slug, false))}
<div class="prev" style="background:#2B2F27">${badgeSnippet(slug, true)}<span class="hint" style="color:#fff">For dark backgrounds.</span></div>${box("b2", badgeSnippet(slug, true))}</section><hr>
<section><h2>2. The Venues Widget</h2><p>A map and list of the venues you have worked at${venues.length ? `, ${venues.length} so far` : ""}. Paste this on a page of your website.</p>
${box("w1", widgetSnippet(slug, name))}<p class="hint"><a href="/preview/${esc(slug)}" target="_blank" rel="noopener">See the badge and widget on a sample website.</a></p>
<p class="hint">Preview:</p>${widgetSnippet(slug, name)}</section><hr>
<section><h2>3. A Link for Couples Who Have Booked You</h2><p>Add this to the welcome email you already send. The couple's plan opens with you in it, marked Booked.</p>
${box("e1", emailText)}</section></div></main>${footer()}`,
  });
}

// ── A made-up vendor website, to show the badge and widget in place ─────────
// /preview/{slug} for a partner, /preview/sample for anyone (invented venues).
export const SAMPLE_VENDOR = { slug: "sample", name: "Sample Photography", category: "Photographer", location: "Napa Valley, CA" };
export const SAMPLE_VENUES = [
  { name: "Sample Vineyard Estate", location: "St. Helena, CA", lat: 38.5052, lng: -122.4704 },
  { name: "Sample Garden Barn", location: "Yountville, CA", lat: 38.4016, lng: -122.3608 },
  { name: "Sample Hilltop Winery", location: "Calistoga, CA", lat: 38.5788, lng: -122.5797 },
  { name: "Sample Riverside Hall", location: "Napa, CA", lat: 38.2975, lng: -122.2869 },
  { name: "Sample Lakeside Lodge", location: "Sonoma, CA", lat: 38.2919, lng: -122.458 },
].map((v) => ({ slug: "", photo: "", ownPhoto: false, ...v }));

export function previewPage({ vendor, sample }) {
  const name = label(vendor.name) || "Your Business", slug = String(vendor.slug);
  const badge = (dark) => sample ? badgeSnippet(slug, dark).replace(`${SITE}/v/${slug}`, `${APP}/`) : badgeSnippet(slug, dark);
  return page({
    title: `Preview: Plan Here on ${name}'s Website`, robots: "noindex, nofollow",
    css: `body{background:#fff}
.note{background:#4B5244;color:#fff;font-size:13.5px;padding:10px 16px;text-align:center}
.site{max-width:980px;margin:0 auto;padding:0 20px}
.sh{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;padding:22px 0;border-bottom:1px solid #ddd}
.sh b{font:400 26px "Instrument Serif",Georgia,serif}.sh span{font-size:14px;color:#555;display:flex;gap:20px}
.hero2{background:#E9E4DC;border-radius:6px;padding:70px 24px;text-align:center;margin:26px 0}
.hero2 h1{font:400 44px/1.1 "Instrument Serif",Georgia,serif;margin:0 0 8px}.hero2 p{margin:0;color:#555}
.site h2{font:400 30px "Instrument Serif",Georgia,serif;margin:34px 0 6px}
.site iframe{border:1px solid #ddd;border-radius:8px}
.sf{margin-top:40px;padding:26px 20px;text-align:center;font-size:13px}
.sf p{margin:0 0 12px}.sf.light{background:#F4F1EC;color:#555}.sf.dark{background:#2B2F27;color:#ddd}
.tag{display:block;font-size:11.5px;text-transform:uppercase;letter-spacing:.06em;margin-bottom:10px;opacity:.8}`,
    body: `<div class="note">This is a preview. Everything outside the two marked pieces is a stand-in for the vendor's own website.${sample ? " The venues are invented." : ""}</div>
<div class="site">
<div class="sh"><b>${esc(name)}</b><span><span>Portfolio</span><span>About</span><span>Venues</span><span>Contact</span></span></div>
<div class="hero2"><h1>${esc(name)}</h1><p>${esc(label(vendor.location) || "Weddings and celebrations")}</p></div>
<h2>Where We Have Worked</h2><p style="margin:0 0 14px;color:#555">The venues widget, as it shows on a page of the vendor's website:</p>
<iframe src="/embed/venues/${esc(slug)}" title="Venues ${esc(name)} has worked at" width="100%" height="560" style="max-width:100%" loading="lazy"></iframe>
</div>
<div class="sf light"><span class="tag">The badge, in a light footer</span><p>© ${esc(name)} · Privacy · Contact</p>${badge(false)}</div>
<div class="sf dark" style="margin-top:0"><span class="tag">The badge, in a dark footer</span><p>© ${esc(name)} · Privacy · Contact</p>${badge(true)}</div>`,
  });
}

export { recordIdOf };
