// HTML for vendors.myplanning.ai. Plain strings, no template library.
// Every value from the directory goes through esc() before it reaches a page.
import fs from "node:fs";
import { galleryImages, recordIdOf, CONFIG } from "./data.mjs";

// The venue list editor that runs in the partner's browser (see the file).
const KIT_CLIENT = fs.readFileSync(new URL("./kit-client.js", import.meta.url), "utf8").replace(/<\/script/gi, "<\\/script");
const API_BASE = (process.env.PARTNER_API_BASE || "https://wedding-recommender.onrender.com").replace(/\/+$/, "");

export const SITE = "https://vendors.myplanning.ai";
export const APP = "https://www.myplanning.ai";
const LOGO = "https://assets.softr-files.com/applications/98da9671-14f5-418f-b98a-6f8fb833401f/assets/8815fd0e-bd66-4add-8c28-b9ec1e2509e3.png";
const CURATED = "https://assets.softr-files.com/applications/98da9671-14f5-418f-b98a-6f8fb833401f/assets/79daccf0-07d5-43b8-9794-6cd5f04558a8.png";
const GOOGLE_LOGO = "https://assets.softr-files.com/applications/98da9671-14f5-418f-b98a-6f8fb833401f/assets/48054c8a-eaa0-4017-a722-fa7f3c4ed661.png";
const FONTS = "https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Open+Sans:wght@400;600;700&display=swap";

export const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g,
  (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
// JSON placed inside a <script>: "<" is escaped so no string can close the tag.
export const inlineJson = (v) => JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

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

export function page({ title, description, canonical, image, robots, head = "", body, css = "" }) {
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
export const topBar = () => `<header class="top"><div class="wrap topin"><a href="${APP}/" aria-label="MyPlanning.ai home"><img src="${LOGO}" alt="MyPlanning.ai" style="height:26px;width:auto"></a>
<nav aria-label="MyPlanning.ai">${NAV.map(([t, h]) => `<a href="${APP}${h}">${t}</a>`).join("")}</nav></div></header>`;

// Pages for vendors (the Partner Portal, their listing view): the logo, then
// on the right this page as a menu item (underlined: the one they're on),
// followed by the two directories. The couples' menu (Plan A
// Wedding, Registry...) isn't for them.
export const vendorTopBar = (name = "", href = "") => `<header class="top"><div class="wrap topin">
<a href="${APP}/" aria-label="MyPlanning.ai home"><img src="${LOGO}" alt="MyPlanning.ai" style="height:26px;width:auto"></a>
<nav aria-label="MyPlanning.ai">${name ? `<a class="here" href="${esc(href || "#")}" aria-current="page">${esc(name)}</a>` : ""}<a href="${APP}/venues">Venues</a><a href="${APP}/vendors">Vendors</a></nav></div></header>`;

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
// The same links, wording and accounts as the footer on www.myplanning.ai.
const COMPANY_LINKS = [["About Us", "/about-us"], ["Get In Touch", "/get-in-touch"], ["Partner Portal", `${SITE}/list-your-business`], ["Share Feedback", "/feedback"]];
const LEGAL_LINKS = [["FAQs", "/faqs"], ["Terms of Use", "/terms-of-use"], ["Privacy & Cookie Policy", "/privacy-policy"], ["Your Privacy Choices", "/privacy-choices"]];
const FILL = (d) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${d}"/></svg>`;
const SOCIAL = [
  ["Instagram", "https://www.instagram.com/myplanning.ai/", ICONS.instagram],
  ["Pinterest", "https://www.pinterest.com/myplanningai/", FILL("M12 0C5.373 0 0 5.372 0 12c0 5.084 3.163 9.426 7.627 11.174-.105-.949-.2-2.405.042-3.441.218-.937 1.407-5.965 1.407-5.965s-.359-.719-.359-1.782c0-1.668.967-2.914 2.171-2.914 1.023 0 1.518.769 1.518 1.69 0 1.029-.655 2.568-.994 3.995-.283 1.194.599 2.169 1.777 2.169 2.133 0 3.772-2.249 3.772-5.495 0-2.873-2.064-4.882-5.012-4.882-3.414 0-5.418 2.561-5.418 5.207 0 1.031.397 2.138.893 2.738.098.119.112.224.083.345l-.333 1.36c-.053.22-.174.267-.402.161-1.499-.698-2.436-2.889-2.436-4.649 0-3.785 2.75-7.262 7.929-7.262 4.163 0 7.398 2.967 7.398 6.931 0 4.136-2.607 7.464-6.227 7.464-1.216 0-2.359-.631-2.75-1.378l-.748 2.853c-.271 1.043-1.002 2.35-1.492 3.146C9.57 23.812 10.763 24 12 24c6.627 0 12-5.373 12-12 0-6.628-5.373-12-12-12z")],
  ["TikTok", "https://www.tiktok.com/@myplanning.ai", FILL("M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z")],
];
const col = (links) => `<nav>${links.map(([t, h]) => `<a href="${/^https?:/.test(h) ? h : APP + h}">${esc(t)}</a>`).join("")}</nav>`;
export const footer = () => `<footer class="foot"><div class="dots"></div><div class="wrap">
<a class="flogo" href="${APP}/"><img src="${LOGO}" alt="MyPlanning.ai"></a>
<p class="tagline">We're new, growing, and listening. Help us shape what's next. <a href="${APP}/feedback">Share feedback</a> here.</p>
<div class="frow"><div class="fcols">${col(COMPANY_LINKS)}${col(LEGAL_LINKS)}</div>
<div class="follow"><span>Follow Along</span><div>${SOCIAL.map(([t, h, i]) => `<a href="${h}" target="_blank" rel="noopener noreferrer" aria-label="${t}" title="${t}">${i}</a>`).join("")}</div></div></div>
<div class="fine"><p><span>Places data powered by</span><img src="${GOOGLE_LOGO}" alt="Google Maps"></p>
<p>Copyright © ${new Date().getFullYear()} MyPlanning.ai, Inc. All rights reserved. Patent Pending.</p></div>
</div><div class="dots thin"></div></footer>`;

// Pricing and Details from the Partner Portal (search index: pricingDetails,
// approved values only). "" when the vendor hasn't added any, so the page
// looks exactly as before.
function pricingHtml(v, h = "h2") {
  const p = v && v.pricingDetails;
  if (!p || typeof p !== "object") return "";
  const arr = (x) => (Array.isArray(x) ? x : []);
  const facts = arr(p.facts).filter((f) => f && f.label && f.value);
  const packs = arr(p.packages).filter((x) => x && (x.name || x.price));
  const addons = arr(p.addons).filter(Boolean);
  const safe = (u) => (/^https?:\/\//i.test(String(u || "")) ? String(u) : "");
  const sheet = safe(p.priceSheet), book = safe(p.bookingLink);
  const rows = [];
  if (p.typical) rows.push(["Most Couples Spend", p.typical]);
  if (p.basis && (p.typical || facts.length || packs.length)) rows.push(["Priced", p.basis]);
  if (p.yearEst) rows.push(["Established", p.yearEst]);
  facts.forEach((f) => rows.push([f.label, f.value]));
  if (!rows.length && !packs.length && !addons.length && !sheet && !book) return "";
  return `<div class="pdx"><${h}>Pricing and Details</${h}>
${rows.length ? `<dl class="pdx-f">${rows.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join("")}</dl>` : ""}
${packs.length ? `<div class="pdx-p">${packs.map((x) => `<div><div class="r"><b>${esc(x.name || "Package")}</b>${x.price ? `<b>${esc(x.price)}</b>` : ""}</div>${x.includes ? `<p>${esc(x.includes)}</p>` : ""}</div>`).join("")}</div>` : ""}
${addons.length ? `<p class="pdx-l">Add-ons</p><ul class="tags serves">${addons.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>` : ""}
${sheet || book ? `<p class="pdx-b">${sheet ? `<a href="${esc(sheet)}" target="_blank" rel="noopener nofollow">See Full Pricing</a>` : ""}${book ? `<a href="${esc(book)}" target="_blank" rel="noopener nofollow">Check Availability</a>` : ""}</p>` : ""}
</div>`;
}
const PDX_CSS = `.pdx{display:flex;flex-direction:column;gap:12px}
.pdx-f{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 24px;margin:0}.pdx-f dt{font-size:12px;color:#8C7D6E}.pdx-f dd{margin:0;font-size:14px;font-weight:600;color:#121212}
.pdx-p{display:flex;flex-direction:column;gap:8px}.pdx-p>div{background:#fff;border:1px solid #D9CDBF;border-radius:8px;padding:10px 12px}
.pdx-p .r{display:flex;justify-content:space-between;gap:12px;font-size:14px}.pdx-p p{margin:4px 0 0;font-size:12.5px;color:#8C7D6E;white-space:pre-line}
.pdx-l{margin:0;font-size:12px;color:#8C7D6E}
.pdx-b{display:flex;flex-wrap:wrap;gap:8px;margin:0}.pdx-b a{display:inline-flex;align-items:center;height:34px;padding:0 14px;border-radius:999px;border:1px solid #4B5244;color:#4B5244;background:#fff;font:600 13px "Open Sans",sans-serif;text-decoration:none}
@media(max-width:520px){.pdx-f{grid-template-columns:1fr}}
`;

export const PROFILE_CSS = `
body{background:#A9BDC4}
.top{background:#F9F7F5;border-bottom:1px solid #E6DED4;padding:12px 0}
.topin{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}
.top nav{display:flex;gap:22px;flex-wrap:wrap;font-size:13.5px;font-weight:600}
.top nav a{text-decoration:none;padding:6px 0}.top nav a:hover{text-decoration:underline}
.top nav a.here{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:6px;text-decoration-color:#4B5244}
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
.gallery.smart{display:block;position:relative;overflow:hidden}.gallery.smart img{position:absolute;aspect-ratio:auto;object-position:50% 20%}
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
.tags.serves li{background:#F0EDE8;color:#121212;border:1px solid #D9CDBF;font-weight:400}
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
.foot{background:#F9F7F5;font-family:"Instrument Serif",Georgia,serif}
.foot .wrap{padding-top:24px;padding-bottom:24px}
.dots{height:8px;background-image:repeating-linear-gradient(90deg,transparent,transparent 4px,#e8e6e3 4px,#e8e6e3 5px,transparent 5px,transparent 8px);background-size:12px 100%}.dots.thin{height:4px}
.flogo{display:flex;justify-content:center;margin-bottom:12px}.flogo img{height:47px;width:auto}
.tagline{font-size:16.2px;line-height:1.5;text-align:center;max-width:620px;margin:0 auto 24px}
.tagline a{text-decoration:none;border-bottom:2px solid #A8BDC4;padding-bottom:1px;white-space:nowrap}
.frow{display:flex;justify-content:space-between;gap:16px}
.fcols{display:flex;gap:48px}.fcols a{display:block;font-size:16.2px;text-decoration:none;margin-bottom:6px;padding:2px 0}
.fcols a:hover{text-decoration:underline}
.follow{display:flex;flex-direction:column;align-items:flex-end;justify-content:center;gap:10px}
.follow span{font-size:17.3px;line-height:1}.follow div{display:flex;gap:8px}
.follow a{width:35px;height:35px;border-radius:50%;background:#1a1a1a;color:#fff;display:flex;align-items:center;justify-content:center}
.fine{display:flex;justify-content:space-between;align-items:center;gap:16px;margin-top:24px;font:11px "Open Sans",sans-serif}
.fine p{margin:0;display:inline-flex;align-items:center;gap:4px}.fine img{height:13px;width:auto}
@media(max-width:640px){.frow{flex-direction:column;align-items:center;gap:28px}.fcols{gap:clamp(40px,14vw,72px)}.follow{align-items:center}.fine{flex-direction:column;gap:8px;text-align:center}}
hr{border:0;border-top:1px solid #D9CDBF;margin:14px 0 0}
` + PDX_CSS;

export function profilePage({ vendor, partner, venues, ref, viaName, saveQuery = "", mainOnly = false }) {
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
    : ref === "widget" && viaName ? `${esc(viaName)} has worked at this venue.` : "";

  const facts = [
    from && ["Starting Price", from],
    venue && capacity && ["Capacity", `${capacity.toLocaleString("en-US")} guests`],
    venue && inout && ["Type", inout],
    !venue && cat && ["Category", cat],
    areas && ["Neighborhood", areas],
  ].filter(Boolean);
  const serves = venue ? [] : list(vendor.serviceLocations);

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

  const main = `<main class="wrap"><div class="card">
<div class="hero">
<h1 class="serif">${esc(name)}${vendor.mpCurated ? `<img src="${CURATED}" alt="MyPlanning Curated">` : ""}</h1>
${loc || (!venue && cat) ? `<p class="meta">${loc ? ICONS.pin : ""}<span>${[!venue && cat, loc].filter(Boolean).map(esc).join(" · ")}</span></p>` : ""}
<div class="cta"><a class="btn solid" href="${esc(saveHref)}" rel="nofollow">Save to My Wedding Plan</a></div>
</div>
${imgs.length ? `<div class="gallery ${imgs.length === 1 ? "one" : ""}" data-gallery>${imgs.map((u, i) =>
    `<img src="${esc(u)}" alt="${esc(name)}, photo ${i + 1}"${i ? ' loading="lazy"' : ""} onerror="this.remove()">`).join("")}</div>
<p class="credit"><span>Photos and place data powered by</span><img src="${GOOGLE_LOGO}" alt="Google Maps"></p>` : ""}
${highlight ? `<section><h2>What Makes ${venue ? "It" : "Us"} Special</h2><p class="usp">${esc(highlight)}</p></section>` : ""}
${about ? `<section><h2>Description</h2><p class="about">${esc(about)}</p></section>` : ""}
${facts.length ? `<section><dl class="facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl></section>` : ""}
${serves.length ? `<section><h2>Also Serves</h2><ul class="tags serves">${serves.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></section>` : ""}
${pricingHtml(vendor) ? `<section>${pricingHtml(vendor)}</section>` : ""}
${tags.length ? `<section><h2>Vibe/Style</h2><ul class="tags">${tags.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></section>` : ""}
${partner && venueCards ? `<hr><section id="venues"><h2>Venues ${esc(first)} Has Worked At</h2><ul class="venues">${venueCards}</ul></section>` : ""}
${contact ? `<hr><section id="contact"><h2>Contact Information</h2><ul class="contact">${contact}</ul></section>` : ""}
<div class="plan"><h2 class="serif">Plan the Rest in One Place</h2>
<p>Keep ${esc(name)} with your budget, guest list and every other vendor. MyPlanning.ai is free for couples.</p>
<a class="btn solid" href="${esc(saveHref)}" rel="nofollow">Start My Free Plan</a></div>
</div>
<p class="more"><a href="${APP}/${venue ? "venues" : "vendors"}">Browse more ${venue ? "venues" : "vendors"} on MyPlanning.ai</a></p>
</main>`;
  if (mainOnly) return main;
  const body = `${topBar()}
${welcome ? `<div class="welcome"><div class="wrap">${welcome}</div></div>` : ""}
${main}
${footer()}${imgs.length > 1 ? GALLERY_JS : ""}`;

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
body{background:#F9F7F5}
.w{padding:16px}
.w h1{font-size:26px;line-height:1.2;margin:0 0 4px}
.w .sub{font-size:13px;color:#5F5448;margin:0 0 12px}
#map{height:340px;border-radius:4px;background:#A9BDC4;margin:0 0 14px;z-index:0;border:1px solid #D9CDBF}
.leaflet-tile-pane{filter:grayscale(.55) sepia(.18) brightness(1.04)}
.leaflet-control-attribution{font-size:10px;background:rgba(249,247,245,.8)!important}
.leaflet-container{font-family:"Open Sans",system-ui,sans-serif}
.leaflet-popup-content-wrapper{background:#F9F7F5;border-radius:10px;padding:0;overflow:hidden;box-shadow:0 6px 22px rgba(18,18,18,.25)}
.leaflet-popup-content{margin:0!important;width:236px!important}
.leaflet-popup-tip{background:#F9F7F5}
.leaflet-container a.leaflet-popup-close-button{top:6px;right:6px;width:26px;height:26px;line-height:24px;border-radius:50%;background:#F9F7F5;color:#121212;font-size:18px;z-index:3}
.pc .ph{position:relative;height:150px;background:#D9CDBF}
.pc .ph img{width:100%;height:150px;object-fit:cover;display:block}
.pc .nav{position:absolute;top:50%;transform:translateY(-50%);width:30px;height:30px;border-radius:50%;border:0;background:rgba(249,247,245,.92);color:#121212;font-size:18px;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0}
.pc .nav.p{left:6px}.pc .nav.n{right:6px}
.pc .cnt{position:absolute;bottom:6px;right:8px;background:rgba(18,18,18,.65);color:#fff;font-size:11px;border-radius:999px;padding:1px 8px}
.pc .tx{padding:10px 12px 12px;text-align:center}
.pc.hasth{display:flex;align-items:stretch}.pc .th{flex:0 0 84px;width:84px;object-fit:cover;display:block}.pc.hasth .tx{flex:1;min-width:0;padding:10px 12px}
.pc .nm{font-family:"Instrument Serif",Georgia,serif;font-size:19px;line-height:1.2;color:#121212}
.pc .lc{font-size:12px;color:#5F5448;margin-top:2px}
.pc .bt{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin-top:8px}
.pc.hasth .tx{text-align:left}.pc.hasth .bt{justify-content:flex-start}
.pc a.go{display:inline-flex;align-items:center;min-height:26px;padding:0 10px;border-radius:999px;background:#4B5244;border:1px solid #4B5244;color:#fff!important;font-size:11px;font-weight:600;line-height:1;text-decoration:none}
.pc a.go.alt{background:#F9F7F5;color:#121212!important;border-color:#8C7D6E}
.vl{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px}
.vl li{display:flex;min-width:0}
.vl button{all:unset;box-sizing:border-box;display:flex;gap:10px;align-items:center;width:100%;height:100%;border:1px solid #D9CDBF;border-radius:4px;padding:8px;background:#fff;min-height:68px;cursor:pointer}
.vl .tx{min-width:0;flex:1 1 auto}
.vl button:hover,.vl button:focus-visible{border-color:#4B5244;background:#F0EDE8}
.vl button:focus-visible{outline:2px solid #4B5244;outline-offset:2px}
.vl img,.vl .ni{flex:0 0 56px;width:56px;height:48px;object-fit:cover;border-radius:3px;background:#D9CDBF}
.vl .n{font-size:14px;font-weight:600;line-height:1.25;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere}.vl .l{display:block;font-size:12px;color:#5F5448;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.by{display:flex;justify-content:flex-end;margin-top:12px}
.by a{display:inline-flex;align-items:center;gap:7px;font-size:12px;font-weight:600;text-decoration:none;color:#121212;border:1px solid #D9CDBF;border-radius:999px;padding:5px 14px;background:#fff}
.by img{height:17px;width:auto}
.empty{color:#5F5448;font-size:14px}
`;

// The widget's look, chosen in the kit and carried in the iframe address
// (?bg=RRGGBB&map=style), so nothing is stored: the code the vendor copies
// says how it looks. Map styles are CSS filters over the free OpenStreetMap
// tiles.
export const MAP_STYLES = {
  classic: { name: "Classic", filter: "grayscale(.55) sepia(.18) brightness(1.04)" },
  soft: { name: "Soft Gray", filter: "grayscale(1) brightness(1.08) contrast(.85)" },
  sepia: { name: "Vintage", filter: "sepia(.55) saturate(.85) brightness(1.03) contrast(.92)" },
  sage: { name: "Sage", filter: "grayscale(1) sepia(.4) hue-rotate(45deg) saturate(.7) brightness(1.04)" },
  color: { name: "Full Color", filter: "none" },
  dark: { name: "Dark", filter: "invert(1) hue-rotate(180deg) grayscale(.7) brightness(.9) contrast(.9)" },
};
export function widgetLook(params) {
  const g = (k) => (params && typeof params.get === "function" ? params.get(k) : params && params[k]) || "";
  const bg = /^[0-9a-f]{6}$/i.test(g("bg")) ? "#" + g("bg").toUpperCase() : "#F9F7F5";
  const map = MAP_STYLES[g("map")] ? g("map") : "classic";
  // The vendor's own heading and line under it (12/18), plain text only.
  const txt = (v, n) => String(v || "").replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, n);
  return { bg, map, t: txt(g("t"), 70), s: txt(g("s"), 140), kit: g("kit") === "1" };
}
const isDarkColor = (hex) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) & 255) * .299 + ((n >> 8) & 255) * .587 + (n & 255) * .114 < 140; };

const DEF_SUB = "Select a venue to see our work there.";
const PENCIL = (k, t) => `<button type="button" class="pen" data-pen="${k}" aria-label="${t}" title="${t}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button>`;
// In the partner kit's preview (?kit=1) the widget gets its own small
// controls: the map style over the map and pencils for the heading. Changes
// are told to the kit page, which writes them into the code to copy.
const EMBED_KIT_JS = `<script>
(function(){
  var MAPS=${JSON.stringify(Object.fromEntries(Object.entries(MAP_STYLES).map(([k, m]) => [k, m.filter])))};
  function tell(m){try{parent.postMessage(Object.assign({mpKit:1},m),location.origin);}catch(e){}}
  function dark(c){var n=parseInt(c.slice(1),16);return((n>>16)&255)*.299+((n>>8)&255)*.587+(n&255)*.114<140;}
  var sel=document.querySelector("[data-kit-map]");
  if(sel)sel.addEventListener("change",function(){var p=document.querySelector(".leaflet-tile-pane");if(p)p.style.filter=MAPS[sel.value];tell({map:sel.value});});
  document.querySelectorAll("[data-pen]").forEach(function(b){
    var k=b.getAttribute("data-pen"),el=document.querySelector('[data-edit="'+k+'"]'),max=k==="t"?70:140,before="";
    function done(save){el.contentEditable="false";b.hidden=false;var v=el.textContent.replace(/\\s+/g," ").trim().slice(0,max);if(!save||!v){el.textContent=before;return;}el.textContent=v;var o={};o[k]=v;tell(o);}
    b.addEventListener("click",function(){before=el.textContent;el.contentEditable="true";b.hidden=true;el.focus();var r=document.createRange();r.selectNodeContents(el);var s=getSelection();s.removeAllRanges();s.addRange(r);});
    el.addEventListener("keydown",function(e){if(e.key==="Enter"){e.preventDefault();el.blur();}else if(e.key==="Escape"){e.preventDefault();done(false);}});
    el.addEventListener("blur",function(){if(el.isContentEditable)done(true);});
  });
  window.addEventListener("message",function(e){
    if(e.origin!==location.origin||!e.data||!e.data.mpKitBg)return;
    var c=e.data.mpKitBg,w=document.querySelector(".w");document.body.style.background=c;w.style.background=c;
    w.classList.toggle("onDark",dark(c));
  });
})();
<\/script>`;

export function embedPage({ vendor, venues, creditHref = "", look = {} }) {
  const lk = widgetLook(look);
  const defTitle = /photo|video/i.test(label(vendor.category)) ? "Venues We've Photographed" : "Venues We've Worked At";
  const dark = isDarkColor(lk.bg);
  const lookCss = `body,.w{background:${lk.bg}}.leaflet-tile-pane{filter:${MAP_STYLES[lk.map].filter}}
${dark ? ".w h1,.w .sub,.empty{color:#FFFFFF}.w .sub{opacity:.85}" : ""}
.w.onDark h1,.w.onDark .sub{color:#FFFFFF}.w.onDark .sub{opacity:.85}
.w.kit{padding-top:58px}
.pen{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;margin-left:6px;vertical-align:middle;border:0;border-radius:999px;background:rgba(255,255,255,.85);color:#4B5244;cursor:pointer;box-shadow:0 1px 4px rgba(18,18,18,.18)}
.pen:hover{background:#fff}.pen[hidden]{display:none}
[data-edit][contenteditable=true]{outline:2px dashed #A9BDC4;outline-offset:3px;border-radius:2px}
.mapw{position:relative}
.mapsel{position:absolute;top:10px;right:10px;z-index:500;display:inline-flex;align-items:center;gap:6px;background:#fff;border-radius:999px;padding:3px 4px 3px 12px;box-shadow:0 2px 10px rgba(18,18,18,.2);font:600 11.5px "Open Sans",system-ui,sans-serif;color:#5F5448}
.mapsel select{height:28px;border:0;border-radius:999px;padding:0 8px;font:600 12px "Open Sans",system-ui,sans-serif;background:#F9F7F5;color:#121212;cursor:pointer}`;
  const name = label(vendor.name) || "This vendor";
  const slug = String(vendor.slug);
  const link = (v) => (v.slug ? `${SITE}/${v.slug}?ref=widget&via=${slug}` : "");
  // One entry per venue, in list order. Those without a position have no dot.
  const data = venues.map((v) => ({
    n: v.name, l: v.location || "", lat: v.lat || null, lng: v.lng || null, u: link(v),
    // The vendor's own page for this venue, and their own photo(s). Photos
    // from the MyPlanning.ai directory are never sent to the widget.
    w: v.link || "",
    p: (Array.isArray(v.photos) ? v.photos : []).slice(0, 4),
    // The small picture the list shows, used in the popup when the vendor
    // has not added a photo of their own.
    t: v.photo || "",
  }));
  const first = name.split(/\s+/)[0] || name;
  const hasMap = data.some((d) => d.lat && d.lng);
  const rows = venues.map((v, i) => {
    const pic = v.photo ? `<img src="${esc(v.photo)}" alt="" loading="lazy" onerror="this.outerHTML='&lt;span class=&quot;ni&quot;&gt;&lt;/span&gt;'">` : `<span class="ni"></span>`;
    return `<li><button type="button" data-i="${i}" title="${esc(v.name)}">${pic}<span class="tx"><span class="n">${esc(v.name)}</span>${v.location ? `<span class="l">${esc(v.location)}</span>` : ""}</span></button></li>`;
  }).join("");
  const script = `<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css">
<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"></script>
<script>
(function(){
  var V=${inlineJson(data)},marks=[],map=null;
  function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x)e.textContent=x;return e;}
  // The card shown for one venue: a small photo strip, its name and a link.
  function card(v){
    var c=el("div","pc");
    if(v.p.length){
      var ph=el("div","ph"),im=el("img"),i=0,cnt=el("span","cnt");
      im.alt=v.n;im.src=v.p[0];
      im.onerror=function(){v.p.splice(i,1);if(!v.p.length){ph.remove();return;}i=i%v.p.length;show();};
      function show(){im.src=v.p[i];cnt.textContent=(i+1)+" / "+v.p.length;cnt.style.display=v.p.length>1?"":"none";pb.style.display=nb.style.display=v.p.length>1?"":"none";}
      var pb=el("button","nav p","‹"),nb=el("button","nav n","›");
      pb.type=nb.type="button";pb.setAttribute("aria-label","Previous photo");nb.setAttribute("aria-label","Next photo");
      pb.onclick=function(e){e.stopPropagation();i=(i-1+v.p.length)%v.p.length;show();};
      nb.onclick=function(e){e.stopPropagation();i=(i+1)%v.p.length;show();};
      ph.appendChild(im);ph.appendChild(pb);ph.appendChild(nb);ph.appendChild(cnt);c.appendChild(ph);show();
    }
    if(!v.p.length&&v.t){
      var th=el("img","th");th.src=v.t;th.alt="";th.onerror=function(){th.remove();c.classList.remove("hasth");};
      c.classList.add("hasth");c.appendChild(th);
    }
    var tx=el("div","tx");tx.appendChild(el("div","nm",v.n));
    if(v.l)tx.appendChild(el("div","lc",v.l));
    var bt=el("div","bt");
    if(v.w){var w=el("a","go","See Our Work Here");w.href=v.w;w.target="_top";w.rel="noopener";bt.appendChild(w);}
    if(v.u){var a=el("a",v.w?"go alt":"go","View Venue");a.href=v.u;a.target="_blank";a.rel="noopener";bt.appendChild(a);}
    if(bt.firstChild)tx.appendChild(bt);
    c.appendChild(tx);return c;
  }
  function noMap(){var m=document.getElementById("map");if(m)m.style.display="none";var ms=document.querySelector(".mapsel");if(ms)ms.style.display="none";map=null;}
  if(${hasMap ? "true" : "false"}&&window.L){
    try{
      map=L.map("map",{scrollWheelZoom:false});
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:18,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'}).addTo(map);
      var b=[];
      V.forEach(function(v,i){
        if(!v.lat||!v.lng)return;
        var mk=L.circleMarker([v.lat,v.lng],{radius:8,color:"#FFFFFF",weight:3,fillColor:"#4B5244",fillOpacity:1}).addTo(map);
        L.circleMarker([v.lat,v.lng],{radius:16,stroke:false,fillColor:"#4B5244",fillOpacity:.14,interactive:false}).addTo(map);
        mk.bindPopup(function(){return card(v);},{maxWidth:236,minWidth:236,autoPanPadding:[16,16]});
        // With a mouse, pointing at a dot is enough. On a phone it is a tap.
        if(window.matchMedia&&window.matchMedia("(hover:hover) and (pointer:fine)").matches)mk.on("mouseover",function(){if(!mk.isPopupOpen())mk.openPopup();});
        marks[i]=mk;b.push([v.lat,v.lng]);
      });
      if(b.length===1)map.setView(b[0],11);else map.fitBounds(b,{padding:[40,40],maxZoom:12});
    }catch(e){noMap();}
  }else{noMap();}
  // A venue in the list: show it on the map, or open its page when it has no dot.
  document.querySelectorAll(".vl button").forEach(function(btn){
    btn.addEventListener("click",function(){
      var i=Number(btn.getAttribute("data-i")),v=V[i];
      if(map&&marks[i]){marks[i].openPopup();document.getElementById("map").scrollIntoView({behavior:"smooth",block:"nearest"});}
      else if(v.u){window.open(v.u,"_blank","noopener");}
    });
  });
})();
</script>`;
  // Tell the page holding the widget how tall it is, so the frame fits it
  // with no empty space (the snippet and the kit listen for this).
  const sizeScript = `<script>
(function(){
  var last=0,slug=${inlineJson(slug)};
  function send(){var h=document.querySelector(".w").getBoundingClientRect().height;if(Math.abs(h-last)<2)return;last=h;try{parent.postMessage({mpVenues:slug,h:h},"*");}catch(e){}}
  window.addEventListener("load",send);window.addEventListener("resize",send);
  if(window.ResizeObserver)new ResizeObserver(send).observe(document.querySelector(".w"));
  setTimeout(send,300);
})();
</script>`;
  return page({
    title: `Venues ${name} Has Worked At`, robots: "noindex",
    css: EMBED_CSS + lookCss,
    body: `<div class="w${lk.kit ? " kit" : ""}"><h1 class="serif"><span data-edit="t">${esc(lk.t || defTitle)}</span>${lk.kit ? PENCIL("t", "Edit the heading") : ""}</h1>
${venues.length ? `${hasMap ? `<p class="sub"><span data-edit="s">${esc(lk.s || DEF_SUB)}</span>${lk.kit ? PENCIL("s", "Edit the line under the heading") : ""}</p><div class="mapw"><div id="map" role="application" aria-label="Map of the venues listed below"></div>${lk.kit ? `<label class="mapsel"><span>Map Style</span><select data-kit-map aria-label="Map style">${Object.entries(MAP_STYLES).map(([k, m]) => `<option value="${k}"${k === lk.map ? " selected" : ""}>${m.name}</option>`).join("")}</select></label>` : ""}</div>` : ""}<ul class="vl">${rows}</ul>${script}` : `<p class="empty">Venues will appear here soon.</p>`}
<div class="by"><a href="${esc(creditHref || `${SITE}/v/${slug}?src=widget`)}" target="_blank" rel="noopener">Plan Here with <img src="${LOGO}" alt="MyPlanning.ai"></a></div></div>${sizeScript}${lk.kit ? EMBED_KIT_JS : ""}`,
  });
}

// ── The partner kit: what a vendor copies onto their own site and emails ────
// Three pills, so a vendor can pick the one that suits their website:
//   "light"  outlined, for light pages
//   "dark"   solid white, for dark pages
//   "blue"   MyPlanning blue with white text and a white logo (the logo file
//            is dark on a clear background; a CSS filter turns it white)
// The whole name always shows, for brand recognition (designer, 12/17).
// The old (slug, true/false) calls still work: true is "dark".
export function badgeSnippet(slug, style) {
  const s = style === true ? "dark" : style === false || !style ? "light" : style;
  const c = s === "dark" ? "background:#FFFFFF;border:1px solid #FFFFFF;color:#121212"
          : s === "blue" ? "background:#A9BDC4;border:1px solid #A9BDC4;color:#FFFFFF"
          : "background:#F9F7F5;border:1px solid #D9CDBF;color:#121212";
  const logo = s === "blue" ? "filter:brightness(0) invert(1);" : "";
  return `<a href="${SITE}/v/${slug}" target="_blank" rel="nofollow noopener" style="display:inline-flex;align-items:center;gap:8px;padding:7px 16px;border-radius:999px;font:600 13px/1.2 system-ui,sans-serif;text-decoration:none;${c}">Plan Here with <img src="${LOGO}" alt="MyPlanning.ai" height="20" style="height:20px;width:auto;display:block;border:0;${logo}"></a>`;
}
// The widget grows to fit its venues: the embed page reports its height and
// this small script, pasted with the iframe, sizes the frame to match. If a
// website strips the script, the frame keeps the fixed height.
export const widgetSnippet = (slug, name, q = "") =>
  `<iframe src="${SITE}/embed/venues/${slug}${q}" title="Venues ${esc(name)} has worked at" width="100%" height="620" style="border:0;max-width:100%;display:block" loading="lazy" data-mp-venues="${slug}"></iframe>
<script>window.addEventListener("message",function(e){if(e.origin!=="${SITE}"||!e.data||e.data.mpVenues!=="${slug}")return;document.querySelectorAll('iframe[data-mp-venues="${slug}"]').forEach(function(f){f.style.height=Math.ceil(e.data.h)+"px";});});</script>`;

const COPY_ICON = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
const CHECK_ICON = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`;

const KIT_CSS = `
body{font-size:14px;background:#A9BDC4}
.khero{background:#F9F7F5;text-align:center;padding:36px 20px 30px;color:#4B5244}
.khero h1{font:400 36px/1.15 "Instrument Serif",Georgia,serif;margin:0;color:#4B5244}
.khero h1 em{font-style:italic}
.khero p.lead{font-size:14px;margin:10px auto 0;max-width:520px;color:#4B5244}
.kmode{display:flex;justify-content:center;padding:22px 20px 0}
.ktabs{display:inline-flex;background:#F9F7F5;border-radius:999px;padding:3px;box-shadow:0 1px 3px rgba(18,18,18,.12)}
.ktabs button{border:0;background:none;border-radius:999px;padding:8px 22px;font:600 13px "Open Sans",system-ui,sans-serif;color:#4B5244;cursor:pointer}
.ktabs button[aria-selected=true]{background:#4B5244;color:#fff}
[data-pane][hidden]{display:none}
.kwrap{max-width:820px;margin:0 auto;padding:22px 20px 48px}
.ksec{background:#fff;border-radius:4px;padding:22px 24px;margin:0 0 18px}
.ksec h2{font:400 26px/1.15 "Instrument Serif",Georgia,serif;margin:0 0 4px}
.ksec>p{margin:0 0 14px;color:#5F5448;font-size:13.5px}
.khead2{display:flex;justify-content:space-between;align-items:center;gap:12px}
.copy{display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;flex:0 0 36px;border-radius:999px;border:0;background:transparent;color:#4B5244;cursor:pointer;padding:0}
.copy:hover{background:#F0EDE8}.copy.done{color:#2F5D2A}
.copy:focus-visible{outline:2px solid #4B5244;outline-offset:2px}
.brow{display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:12px 14px;border-radius:4px;border:1px solid #E6DED4;margin:0 0 10px;background:#fff;cursor:pointer}
.brow input{accent-color:#4B5244;width:16px;height:16px;margin:0;flex:0 0 auto}
.brow .bl{flex:1;min-width:140px;font-size:12.5px;color:#5F5448}
.brow.on{border-color:#4B5244;box-shadow:0 0 0 1px #4B5244}
.brow.dark{background:#4B5244;border-color:#4B5244}.brow.dark .bl{color:#fff}.brow.dark.on{box-shadow:0 0 0 2px #A9BDC4}
.brow.dark .copy{color:#fff}.brow.dark .copy:hover{background:rgba(255,255,255,.14)}
.bpick{font-size:12px;color:#5F5448;margin:4px 0 0}
.kmail{background:#F9F7F5;border:1px solid #E6DED4;border-radius:4px;padding:14px 16px;font-size:13.5px;line-height:1.6;margin:0}
.kmail a{color:#4B5244;word-break:break-all}
.kpv{background:#fff;border-radius:4px;padding:18px 20px 22px}
.kpv .bar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 14px;font-size:12.5px;color:#5F5448}
.site{position:relative}
.tool{position:absolute;z-index:3;display:flex;align-items:center;gap:4px;background:#fff;border-radius:999px;padding:3px;box-shadow:0 2px 10px rgba(18,18,18,.18)}
.tool.st{top:12px;left:12px}
.wwrap{position:relative}.tool.wl{top:10px;left:10px}.tool.wr{top:10px;right:10px}
.swb{position:relative;display:inline-flex;width:30px;height:30px;border-radius:999px;cursor:pointer}
.swb span{width:22px;height:22px;margin:4px;border-radius:999px;border:1px solid #D9CDBF;box-shadow:inset 0 0 0 2px #fff}
.swb input{position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer;border:0;padding:0}
.swb:hover{background:#F0EDE8}
.tool select{height:30px;border:0;border-radius:999px;padding:0 8px;font:600 12px "Open Sans",system-ui,sans-serif;background:#F9F7F5;color:#121212;cursor:pointer}
.tool .copy{width:30px;height:30px;flex-basis:30px}
.pvb{display:inline-flex;align-items:center;gap:6px}
.pvbadge{cursor:pointer;display:inline-flex;border-radius:999px}
.pvbadge:focus-visible{outline:2px solid #A9BDC4;outline-offset:3px}
.site .sf .copy{color:inherit}
.site .sh{padding-left:62px!important}
.site{border:1px solid #D9CDBF;border-radius:4px;overflow:hidden;transition:background-color .2s}
.site .sh{display:flex;justify-content:space-between;align-items:center;padding:16px 22px;border-bottom:1px solid rgba(127,127,127,.25)}
.site .sh b{font:400 22px "Instrument Serif",Georgia,serif}
.site .sh span{display:flex;gap:16px;font-size:12.5px;opacity:.8}
.site .sb{padding:22px}
.site .sb h3{font:400 24px "Instrument Serif",Georgia,serif;margin:0 0 12px}
.site iframe{width:100%;border:0;display:block;border-radius:4px}
.site .sf{padding:18px 22px;border-top:1px solid rgba(127,127,127,.25);display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;font-size:12px}
.site .sf .ft{opacity:.75}
.kpv .note{font-size:12.5px;color:#5F5448;margin:0 0 12px;background:none;border:0;padding:0}
.ked{margin:0}
.ksearch{position:relative;margin:0 0 12px}
.ked input[type=text],.ked input[type=url],.ked input[type=search]{width:100%;min-height:40px;border:1px solid #D9CDBF;border-radius:4px;padding:7px 12px;font:13.5px "Open Sans",system-ui,sans-serif;background:#fff;color:#121212}
.ked input:focus{outline:2px solid #A9BDC4;outline-offset:0;border-color:#8C7D6E}
.kresults{position:absolute;left:0;right:0;top:calc(100% + 4px);background:#fff;border:1px solid #D9CDBF;border-radius:4px;box-shadow:0 8px 24px rgba(18,18,18,.14);z-index:5;max-height:320px;overflow:auto}
.kres{display:block;width:100%;text-align:left;background:none;border:0;border-bottom:1px solid #F0EDE8;padding:9px 12px;min-height:40px;font:13.5px "Open Sans",system-ui,sans-serif;color:#121212;cursor:pointer}
.kres:hover,.kres:focus-visible{background:#F0EDE8}.kres span{color:#5F5448}.kres.knew{font-weight:600;color:#4B5244;border-bottom:0}
.knewbox{background:#F9F7F5;border:1px dashed #8C7D6E;border-radius:4px;padding:12px;margin:0 0 12px;display:grid;gap:8px}
.knewbox[hidden],.kresults[hidden],[data-loc-pick][hidden],[data-loc-free][hidden],.kterms[hidden],.ked[hidden],[data-body][hidden]{display:none}
.krow{display:flex;gap:12px;align-items:stretch;background:#fff;border:1px solid #E6DED4;border-radius:4px;padding:8px;margin:0 0 8px}
.kpic{flex:0 0 92px;width:92px;min-height:72px;border-radius:4px;background:#F0EDE8;overflow:hidden;display:flex;align-items:center;justify-content:center;font-size:11px;color:#8C7D6E;align-self:stretch}
.kpic img{width:100%;height:100%;object-fit:cover}
.kbody{flex:1;min-width:0;display:flex;flex-direction:column;gap:6px}
.khead{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}
.khead strong{font-size:14px}.kcity{font-size:12px;color:#5F5448}
.kpend{font-size:10.5px;font-weight:600;background:#A9BDC4;color:#121212;border-radius:999px;padding:1px 8px}
.klabel{display:block;font-size:0}.klabel input{min-height:36px!important;font-size:13px!important}
.kacts{display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.kbtn{min-height:30px;padding:0 12px;border-radius:999px;border:1px solid #4B5244;background:#fff;color:#121212;font:600 12px "Open Sans",system-ui,sans-serif;cursor:pointer}
.kbtn:disabled{opacity:.6;cursor:wait}
.klink{background:none;border:0;padding:4px 0;font:12px "Open Sans",system-ui,sans-serif;color:#5F5448;text-decoration:underline;cursor:pointer}
.kempty{font-size:13px;color:#5F5448;font-style:italic;margin:0 0 8px}
.kterms{display:flex;gap:8px;align-items:flex-start;font-size:12.5px;margin:10px 0;color:#5F5448}.kterms input{margin-top:2px;width:16px;height:16px;accent-color:#4B5244;flex:0 0 auto}
.kfoot{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:10px}
.kfoot .btn{min-height:38px;font-size:13px;padding:0 20px}
.kfoot .btn:disabled{opacity:.5;cursor:not-allowed}
.kcount{font-size:12px;color:#5F5448}
.kmsg{font-size:12.5px;margin:8px 0 0;min-height:1.2em}.kmsg.err{color:#9B2C1F}.kmsg.ok{color:#2F5D2A}
.hint{font-size:12px;color:#5F5448}
@media(max-width:600px){.khero{padding:28px 16px 24px}.khero h1{font-size:30px}.ksec,.kpv{padding:18px 16px}.ksec h2{font-size:23px}.site .sh span{display:none}.site .sb{padding:16px}}`;

// The editor only shows when the address carries the partner's private key
// (kit-client.js checks). Without it this is the plain, public kit.
const kitEditor = (name) => `<section class="ked" id="kit-editor" hidden>
<div data-body hidden>
<div class="ksearch" data-searchbox><input type="search" data-search placeholder="Search for a venue you've worked at" aria-label="Search for a venue you've worked at" autocomplete="off">
<div class="kresults" data-results hidden></div></div>
<div class="knewbox" data-new hidden>
<strong>Add a New Venue</strong>
<input type="text" data-new-name placeholder="Venue name" aria-label="Venue name" maxlength="120">
<div class="ksearch" data-loc-pick style="margin:0"><input type="search" data-new-loc placeholder="City: start typing, then choose from the list" aria-label="City. Start typing, then choose from the list." autocomplete="off" maxlength="80">
<div class="kresults" data-loc-results hidden></div></div>
<div data-loc-free hidden><input type="text" data-new-city placeholder="City and state, such as Napa, CA" aria-label="City and state" maxlength="80">
<button type="button" class="klink" data-loc-back>Choose from the list instead</button></div>
<span class="hint">It shows in your list right away. Our team reviews it before it appears on the map.</span>
<div class="kacts"><button type="button" class="kbtn" data-new-add>Add to My List</button><button type="button" class="klink" data-new-cancel>Cancel</button></div>
</div>
<div data-list></div>
<label class="kterms" data-terms-row hidden><input type="checkbox" data-terms>
<span>I own these photos or have permission to use them, including from the people shown in them. MyPlanning.ai may store them and show them in my venues widget and on MyPlanning.ai, with credit to ${esc(name)}. I can remove them here at any time. See the <a href="${APP}/terms-of-use" target="_blank" rel="noopener">Terms of Use</a>.</span></label>
<div class="kfoot"><button type="button" class="btn solid" data-save disabled>Save Changes</button><span class="kcount" data-count></span></div>
</div>
<p class="kmsg" data-msg role="status" aria-live="polite"></p>
</section>`;

// Copy buttons copy the text of their <template data-code="id">. Set Up and
// Preview switch the whole page; the preview shows the chosen badge and the
// widget on a stand-in website, on the background the vendor picks.
const KIT_PAGE_JS = `(function(){
  var COPY=${JSON.stringify(COPY_ICON)},CHECK=${JSON.stringify(CHECK_ICON)};
  function codeOf(id){var t=document.querySelector('template[data-code="'+id+'"]');var s=t?t.innerHTML.trim():"";return id==="w1"?s.split("__Q__").join(look().replace(/&/g,"&amp;amp;")):s;}
  function codeFor(id){return codeOf(id==="picked"?picked:id);}
  function decode(s){var d=document.createElement("textarea");d.innerHTML=s;return d.value;}
  document.querySelectorAll("[data-copy]").forEach(function(b){
    b.addEventListener("click",function(e){
      e.preventDefault();e.stopPropagation();
      var text=decode(codeFor(b.getAttribute("data-copy")));
      function ok(){b.classList.add("done");b.innerHTML=CHECK;b.title="Copied";setTimeout(function(){b.classList.remove("done");b.innerHTML=COPY;b.title=b.getAttribute("aria-label");},1800);}
      function fallback(){var t=document.createElement("textarea");t.value=text;t.style.position="fixed";t.style.opacity="0";document.body.appendChild(t);t.select();try{document.execCommand("copy");ok();}catch(x){}t.remove();}
      if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(text).then(ok,fallback);else fallback();
    });
  });
  // Which badge the preview shows.
  var picked="b1";
  document.querySelectorAll("[data-badge]").forEach(function(row){
    var r=row.querySelector("input");
    r.addEventListener("change",function(){picked=row.getAttribute("data-badge");mark();});
    row.addEventListener("click",function(e){if(e.target.closest("a"))e.preventDefault();if(!e.target.closest(".copy")){r.checked=true;picked=row.getAttribute("data-badge");mark();}});
  });
  function mark(){
    document.querySelectorAll("[data-badge]").forEach(function(row){var on=row.getAttribute("data-badge")===picked;row.classList.toggle("on",on);row.querySelector("input").checked=on;});
    var pv=document.querySelector("[data-pv-badge]");if(pv)pv.innerHTML=decode(codeOf(picked));
  }
  // In the preview, clicking the badge tries the next style.
  var pvb=document.querySelector("[data-pv-badge]"),ORDER=["b1","b2","b3"];
  function nextBadge(e){e.preventDefault();picked=ORDER[(ORDER.indexOf(picked)+1)%ORDER.length];mark();}
  pvb.addEventListener("click",nextBadge);
  pvb.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" ")nextBadge(e);});
  mark();
  // Page mode
  function pick(which){
    document.querySelectorAll("[data-tabs] button").forEach(function(b){b.setAttribute("aria-selected",b.getAttribute("data-tab")===which?"true":"false");});
    document.querySelectorAll("[data-pane]").forEach(function(p){p.hidden=p.getAttribute("data-pane")!==which;});
    if(which==="preview")reloadWidget();
    window.scrollTo({top:0});
  }
  document.querySelectorAll("[data-tabs] button").forEach(function(b){b.addEventListener("click",function(){pick(b.getAttribute("data-tab"));});});
  // A small round swatch that opens the color picker (which also takes a
  // hex code) and shows the color chosen.
  function picker(k,start,onChange){
    var c=document.querySelector("[data-"+k+"]"),sw=document.querySelector('[data-sw="'+k+'"]');
    function set(v){v=v.toUpperCase();c.value=v;sw.style.background=v;onChange(v);}
    c.addEventListener("input",function(){set(c.value);});
    set(start);
    return function(){return c.value.toUpperCase();};
  }
  function isDark(c){var n=parseInt(c.slice(1),16);return((n>>16)&255)*.299+((n>>8)&255)*.587+(n&255)*.114<140;}
  // The widget's look, remembered on this device and written into its code.
  var SLUG=JSON.parse(document.getElementById("kit-config").textContent).slug,KEY="mp_widget_look_"+SLUG,saved={};
  try{saved=JSON.parse(localStorage.getItem(KEY)||"{}")||{};}catch(x){}
  var st={map:saved.map||"classic",t:saved.t||"",s:saved.s||"",site:/^#[0-9a-f]{6}$/i.test(saved.site||"")?saved.site:"#FFFFFF"};
  var getBg=picker("wbg",/^#[0-9a-f]{6}$/i.test(saved.bg||"")?saved.bg:"#F9F7F5",function(v){remember();tellWidget(v);});
  var shown="";
  function frame(){return document.querySelector("iframe.kframe");}
  function tellWidget(v){var f=frame();try{if(f&&f.contentWindow)f.contentWindow.postMessage({mpKitBg:v},location.origin);}catch(x){}}
  // The preview widget loads in edit mode, with the current choices.
  function reloadWidget(){
    var pane=document.querySelector('[data-pane="preview"]');if(!pane||pane.hidden)return;
    var q=look(),u=frame().getAttribute("data-src")+(q?q+"&kit=1":"?kit=1");
    if(u!==shown){shown=u;frame().src=u;}
  }
  function look(){
    var q=[],bg=getBg?getBg():"#F9F7F5";
    if(bg!=="#F9F7F5")q.push("bg="+bg.slice(1));if(st.map!=="classic")q.push("map="+st.map);
    if(st.t)q.push("t="+encodeURIComponent(st.t));if(st.s)q.push("s="+encodeURIComponent(st.s));
    return q.length?"?"+q.join("&"):"";
  }
  function remember(){if(!getBg)return;try{localStorage.setItem(KEY,JSON.stringify({bg:getBg(),map:st.map,t:st.t,s:st.s,site:st.site}));}catch(x){}}
  // What the widget's own controls changed (map style, heading wording).
  window.addEventListener("message",function(e){
    if(e.origin!==location.origin||!e.data||!e.data.mpKit)return;
    if(e.data.map)st.map=e.data.map;if(e.data.t)st.t=e.data.t;if(e.data.s)st.s=e.data.s;
    shown=frame().getAttribute("data-src")+(look()?look()+"&kit=1":"?kit=1");
    remember();
  });
  // Preview background
  var site=document.querySelector("[data-site]");
  // The stand-in website's color is remembered too, with the widget's look.
  picker("sbg",st.site,function(v){site.style.backgroundColor=v;site.style.color=isDark(v)?"#FFFFFF":"#121212";st.site=v;remember();});
  window.addEventListener("message",function(e){
    if(!e.data||!e.data.mpVenues||e.origin!==location.origin&&e.origin!==${JSON.stringify(SITE)})return;
    document.querySelectorAll("iframe.kframe").forEach(function(f){f.style.height=Math.ceil(e.data.h)+"px";});
  });
})();`;

export function kitPage({ vendor, venues }) {
  const name = label(vendor.name), slug = String(vendor.slug);
  const link = `${SITE}/b/${slug}`;
  const emailText = `Planning the rest of your celebration? My clients use MyPlanning.ai to keep their budget, guests and vendors in one place. It's free, and I'm already in your plan: ${link}`;
  const tpl = (id, code) => `<template data-code="${id}">${esc(code)}</template>`;
  const copyBtn = (id, what = "Copy code") => `<button type="button" class="copy" data-copy="${id}" aria-label="${what}" title="${what}">${COPY_ICON}</button>`;
  const badgeRow = (id, style, note, dark, on) => `<label class="brow${dark ? " dark" : ""}" data-badge="${id}"><input type="radio" name="badgepick" value="${id}"${on ? " checked" : ""} aria-label="Show this badge in the preview">${badgeSnippet(slug, style)}<span class="bl">${note}</span>${copyBtn(id)}${tpl(id, badgeSnippet(slug, style))}</label>`;
  const config = { vendorId: recordIdOf(vendor), slug, api: API_BASE,
                   algoliaApp: CONFIG.algoliaAppId, algoliaKey: CONFIG.algoliaKey, algoliaIndex: CONFIG.algoliaIndex };
  return page({
    title: `Plan Here Partner Kit: ${name}`, robots: "noindex, nofollow",
    css: PROFILE_CSS + KIT_CSS,
    body: `${vendorTopBar("Partner Kit", "")}
<div class="khero"><h1>For <em>${esc(name)}</em></h1>
<p class="lead">Show the venues you've worked at, and invite your clients to plan their celebration with you on MyPlanning.ai.</p></div>
<div class="kmode"><div class="ktabs" data-tabs role="tablist"><button type="button" role="tab" data-tab="setup" aria-selected="true">Set Up</button><button type="button" role="tab" data-tab="preview" aria-selected="false">Preview</button></div></div>
<main class="kwrap">
<div data-pane="setup">
<section class="ksec"><h2>1. The Badge</h2><p>Choose a style, copy its code with the button on the right, and paste it on your website, such as in the footer. It links to <a href="/${esc(slug)}">your profile</a>.</p>
${badgeRow("b1", "light", "For light backgrounds", false, true)}
${badgeRow("b2", "blue", "In color, for light backgrounds")}
${badgeRow("b3", "dark", "For dark backgrounds", true)}
</section>
<section class="ksec"><div class="khead2"><h2>2. The Venues Widget</h2>${copyBtn("w1")}</div>
<p>A map of the venues you've worked at. Copy its code with the button on the right and paste it on a page of your website once. It updates itself when you change your list below. Choose its colors in Preview.</p>
${tpl("w1", widgetSnippet(slug, name, "__Q__"))}
${kitEditor(name)}
</section>
<section class="ksec"><div class="khead2"><h2>3. Welcome Email Link</h2>${copyBtn("e1", "Copy text")}</div>
<p>Copy this text with the button on the right and add it to the email you send clients when they book you. Their plan opens with you in it, marked Booked.</p>
<p class="kmail">Planning the rest of your celebration? My clients use MyPlanning.ai to keep their budget, guests and vendors in one place. It's free, and I'm already in your plan: <a href="${esc(link)}" target="_blank" rel="noopener">${esc(link)}</a></p>
${tpl("e1", emailText)}
</section>
</div>
<div data-pane="preview" hidden><section class="kpv">
<p class="note top">A stand-in for your website. Use the round swatches to try background colors, the Map Style menu to change the map, and the pencils to reword the heading. Click the badge to try another style. Copy each code with its copy button.</p>
<div class="site" data-site>
<div class="tool st"><label class="swb" title="Change your website's background color"><span data-sw="sbg"></span><input type="color" data-sbg value="#FFFFFF" aria-label="Your website's background color"></label></div>
<div class="sh"><b>${esc(name)}</b><span><span>Portfolio</span><span>About</span><span>Contact</span></span></div>
<div class="sb"><div class="wwrap">
<div class="tool wl"><label class="swb" title="Change the widget's background color"><span data-sw="wbg"></span><input type="color" data-wbg value="#F9F7F5" aria-label="Widget background color"></label></div>
<div class="tool wr">${copyBtn("w1", "Copy widget code")}</div>
<iframe class="kframe" data-src="${SITE}/embed/venues/${esc(slug)}" title="Preview of your venues widget" height="560"></iframe></div></div>
<div class="sf"><span class="ft">© ${esc(name)}</span><span class="pvb"><span class="pvbadge" data-pv-badge role="button" tabindex="0" title="Click to try another badge style" aria-label="Badge. Click to try another style."></span>${copyBtn("picked", "Copy badge code")}</span></div>
</div>

</section></div>
</main>${footer()}
<script type="application/json" id="kit-config">${inlineJson(config)}</script>
<script>${KIT_CLIENT}</script>
<script>${KIT_PAGE_JS}</script>`,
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
    css: `body{background:#F9F7F5}
.note{background:#4B5244;color:#fff;font-size:13.5px;padding:10px 16px;text-align:center}
.site{max-width:980px;margin:0 auto;padding:0 20px}
.sh{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;padding:22px 0;border-bottom:1px solid #D9CDBF}
.sh b{font:400 26px "Instrument Serif",Georgia,serif}.sh span{font-size:14px;color:#5F5448;display:flex;gap:20px}
.hero2{background:#A9BDC4;border-radius:10px;padding:70px 24px;text-align:center;margin:26px 0}
.hero2 h1{font:400 44px/1.1 "Instrument Serif",Georgia,serif;margin:0 0 8px}.hero2 p{margin:0}
.site h2{font:400 30px "Instrument Serif",Georgia,serif;margin:34px 0 6px}
.site iframe{border:1px solid #D9CDBF;border-radius:10px;background:#F9F7F5}
.sf{margin-top:40px;padding:26px 20px;text-align:center;font-size:13px}
.sf p{margin:0 0 12px}.sf.light{background:#F0EDE8;color:#5F5448}.sf.dark{background:#4B5244;color:#fff}
.sf a{vertical-align:middle}
.tag{display:block;font-size:11.5px;text-transform:uppercase;letter-spacing:.06em;margin-bottom:10px}`,
    body: `<div class="note">This is a preview. Everything outside the two marked pieces is a stand-in for the vendor's own website.${sample ? " The venues shown are examples from the MyPlanning.ai directory." : ""}</div>
<div class="site">
<div class="sh"><b>${esc(name)}</b><span><span>Portfolio</span><span>About</span><span>Venues</span><span>Contact</span></span></div>
<div class="hero2"><h1>${esc(name)}</h1><p>${esc(label(vendor.location) || "Weddings and celebrations")}</p></div>
<h2>Where We Have Worked</h2><p style="margin:0 0 14px;color:#5F5448">The venues widget, as it shows on a page of the vendor's website:</p>
<iframe src="/embed/venues/${esc(slug)}" title="Venues ${esc(name)} has worked at" width="100%" height="620" style="max-width:100%;display:block" loading="lazy" data-mp-venues="${esc(slug)}"></iframe>
<script>window.addEventListener("message",function(e){if(!e.data||!e.data.mpVenues)return;document.querySelectorAll("iframe[data-mp-venues]").forEach(function(f){f.style.height=Math.ceil(e.data.h)+"px";});});</script>
</div>
<div class="sf light"><span class="tag">The badge, in a light footer</span><p>© ${esc(name)} · Privacy · Contact</p>${badge(false)}</div>
<div class="sf dark" style="margin-top:0"><span class="tag">The badge, in a dark footer</span><p>© ${esc(name)} · Privacy · Contact</p>${badge(true)}</div>
<div class="sf light" style="margin-top:0;background:#FFFFFF"><span class="tag">The badge in color, in a light footer</span><p>© ${esc(name)} · Privacy · Contact</p>${badge("blue")}</div>`,
  });
}

export { recordIdOf };

// ── How couples see you (vendors.myplanning.ai/{slug}?view=vendor) ──────────
// The link vendor relations send a vendor: their listing laid out exactly as
// couples see it when they open it on MyPlanning.ai (the pop-up in the Vendors
// and Venues blocks, which is also the myplanning.ai/vendor-profile layout),
// with an Update My Listing button that opens the Partner Portal. Rebuilt from
// those blocks' layout (12/17): if they change, change this too. Not indexed
// and not counted as a profile view.
//
// Photos use the original links, never resized copies, with the same fallback
// as the Softr blocks: a photo that fails to load is hidden, not shown broken.
const VVIEW_CSS = `
.vbar{max-width:min(39.2rem,95vw);margin:24px auto 0;display:flex;justify-content:flex-end}
.vbar .btn{font-family:"Open Sans",system-ui,sans-serif;min-height:40px}
.vpop{max-width:min(39.2rem,95vw);margin:12px auto 40px;background:#F9F7F5;border:1px solid #A9BDC4;border-radius:8px;padding:24px;box-shadow:0 10px 30px rgba(18,18,18,.18)}
.vpop .hd h2{font:400 27.9px/1.1 "Instrument Serif",Georgia,serif;margin:0;display:flex;align-items:center;gap:12px;flex-wrap:wrap}.vpop .hd h2 img{height:52px;width:auto}
.vpop .loc{display:flex;align-items:center;gap:8px;margin-top:8px;font-size:14.3px}
.vpop .grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:24px}.vpop .grid img{width:100%;height:160px;object-fit:cover;border-radius:8px;background:#F0EDE8}
.vpop .grid.smart{display:block;position:relative;overflow:hidden;border-radius:4px}.vpop .grid.smart img{position:absolute;object-position:50% 20%;border-radius:4px}
.vpop .cr{font-size:11px;color:#8C7D6E;display:flex;gap:4px;align-items:center;margin:8px 0 0}.vpop .cr img{height:13px;width:auto;display:inline}
.vpop .sec{margin-top:24px}.vpop h4{font:400 19px/1.2 "Instrument Serif",Georgia,serif;margin:0 0 6px}.vpop .v{font-size:14px;margin:0;white-space:pre-line}
.vpop .two{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-top:24px}
.vpop .pills{display:flex;flex-wrap:wrap;gap:8px}.vpop .pills span{border-radius:999px;font-size:13px;padding:3px 12px}
.vpop .pills.st span{background:#8C7D6E;color:#fff}.vpop .pills.sv span{background:#F0EDE8;border:1px solid #D9CDBF}
.vpop .ctc{display:flex;gap:12px;flex-wrap:wrap}.vpop .ctc span{width:36px;height:36px;border-radius:50%;background:#F0EDE8;border:1px solid #D9CDBF;display:flex;align-items:center;justify-content:center}
.vpop .ft{margin-top:24px;padding-top:16px;border-top:1px solid #D9CDBF}.vpop .ft span{display:flex;justify-content:center;align-items:center;min-height:40px;border-radius:999px;background:#4B5244;color:#fff;font-size:14px}
.vpop hr{margin:24px 0 0}
`;
const fmtPrice = (p) => price(p) || "Price on request";
// A photo that can't load is removed; when none of them load, so is the grid.
const IMG_FAIL = `onerror="var g=this.parentNode;this.remove();if(g&&!g.querySelector('img')){var c=g.nextElementSibling;g.remove();if(c&&c.classList.contains('cr'))c.remove();}"`;


// The same portrait / landscape aware photo layout as the Softr pop-up
// (SmartGallery in the Vendors block, layout rules copied as they are): it
// reads each photo's shape (from &wh= in the link, or as it loads) and picks
// the arrangement that crops least, cover photo biggest. Until the shapes are
// known the plain two-column grid shows, and it stays if they never arrive.
const GALLERY_JS = `<script>
(function(){
const GALLERY_GAP = 8;

const galleryLayout = (r, W) => {
  const g = GALLERY_GAP;
  const k = W / 560;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const TARGET = 440 * k;
  const tile = (i, x, y, w, h) => ({ i, x, y, w, h, crop: 1 - Math.min((w / h) / r[i], r[i] / (w / h)) });
  const row = (idx, x, y, width, lo, hi) => {
    const sum = idx.reduce((s, i) => s + r[i], 0);
    const h = clamp((width - g * (idx.length - 1)) / sum, lo, hi);
    const free = width - g * (idx.length - 1);
    let cx = x; const out = [];
    idx.forEach((i, n) => {
      const w = n === idx.length - 1 ? x + width - cx : Math.round(free * r[i] / sum);
      out.push(tile(i, cx, y, w, h)); cx += w + g;
    });
    return { tiles: out, h };
  };
  const col = (idx, x, y, width, height) => {
    const inv = idx.map((i) => 1 / r[i]); const S = inv.reduce((a, b) => a + b, 0);
    const free = height - g * (idx.length - 1); let cy = y; const out = [];
    idx.forEach((i, n) => {
      const h = n === idx.length - 1 ? y + height - cy : Math.round(free * inv[n] / S);
      out.push(tile(i, x, cy, width, h)); cy += h + g;
    });
    return out;
  };
  const n = r.length;
  const rest = []; for (let i = 1; i < n; i++) rest.push(i);
  if (n === 1) { const a = row([0], 0, 0, W, 200 * k, 420 * k); return { tiles: a.tiles, H: a.h }; }
  const cands = [];
  { const a = row([0], 0, 0, W, 220 * k, 340 * k); const b = row(rest, 0, a.h + g, W, 140 * k, 240 * k);
    cands.push({ tiles: [...a.tiles, ...b.tiles], H: a.h + g + b.h }); }
  { const S = rest.reduce((s, i) => s + 1 / r[i], 0);
    const H = clamp(((W - g) * S + (rest.length - 1) * g) / (1 + r[0] * S), 320 * k, 480 * k);
    const cw = clamp(Math.round(r[0] * H), Math.round(W * 0.4), Math.round(W * 0.62));
    cands.push({ tiles: [tile(0, 0, 0, cw, H), ...col(rest, cw + g, 0, W - cw - g, H)], H }); }
  if (n === 4) {
    let cw = W * 0.45, H = 400 * k;
    for (let it = 0; it < 6; it++) {
      const rw = W - g - cw; const ht = rw / r[1]; const hb = (rw - g) / (r[2] + r[3]);
      H = clamp(ht + g + hb, 320 * k, 480 * k); cw = clamp(r[0] * H, W * 0.36, W * 0.6);
    }
    cw = Math.round(cw); const rw = W - g - cw;
    const ht0 = rw / r[1], hb0 = (rw - g) / (r[2] + r[3]);
    const ht = Math.round((H - g) * ht0 / (ht0 + hb0));
    const bot = row([2, 3], cw + g, ht + g, rw, 0, 99999);
    const botTiles = bot.tiles.map((t) => tile(t.i, t.x, t.y, t.w, H - ht - g));
    cands.push({ tiles: [tile(0, 0, 0, cw, H), tile(1, cw + g, 0, rw, ht), ...botTiles], H });
    const a = row([0, 1], 0, 0, W, 180 * k, 320 * k); const b = row([2, 3], 0, a.h + g, W, 150 * k, 280 * k);
    cands.push({ tiles: [...a.tiles, ...b.tiles], H: a.h + g + b.h });
  } else {
    const a = row([0, ...rest], 0, 0, W, 160 * k, 360 * k);
    cands.push({ tiles: a.tiles, H: a.h });
  }
  let best = null;
  for (const c of cands) {
    const area = c.tiles.reduce((s, t) => s + t.w * t.h, 0);
    const crop = c.tiles.reduce((s, t) => s + t.crop * t.w * t.h, 0) / area;
    const cover = c.tiles.find((t) => t.i === 0);
    const coverBiggest = c.tiles.every((t) => t.i === 0 || t.w * t.h <= cover.w * cover.h * 1.05);
    c.score = Math.max(0, crop - 0.06) * 4 + Math.abs(c.H - TARGET) / TARGET
      + (c.H > 520 * k ? (c.H - 520 * k) / (100 * k) : 0) + (coverBiggest ? 0 : 0.6);
    if (!best || c.score < best.score) best = c;
  }
  return best;
};
  function urlRatio(u){var m=/[?&]wh=(\\d+)x(\\d+)/.exec(u||"");return m&&+m[1]&&+m[2]?m[1]/m[2]:0;}
  document.querySelectorAll("[data-gallery]").forEach(function(box){
    var imgs=[].slice.call(box.querySelectorAll("img")), r=imgs.map(function(im){return urlRatio(im.getAttribute("src"));});
    var done=false;
    function place(){
      imgs=imgs.filter(function(im){return im.isConnected;});
      if(!imgs.length)return;
      var rr=imgs.map(function(im){return im._r;});
      if(rr.some(function(x){return !x;}))return;
      var W=Math.floor(box.clientWidth); if(!W)return;
      var lead=galleryLayout(rr.slice(0,4),W), tiles=lead.tiles, H=lead.H;
      for(var s=4;s<imgs.length;s+=3){var idx=[];for(var i=s;i<Math.min(s+3,imgs.length);i++)idx.push(i);
        var sum=idx.reduce(function(a,i){return a+rr[i];},0),h=Math.max(120,Math.min(220,(W-GALLERY_GAP*(idx.length-1))/sum)),free=W-GALLERY_GAP*(idx.length-1),x=0,y=H+GALLERY_GAP;
        idx.forEach(function(i,n){var w=n===idx.length-1?W-x:Math.round(free*rr[i]/sum);tiles.push({i:i,x:x,y:y,w:w,h:h});x+=w+GALLERY_GAP;});H=y+h;}
      box.classList.add("smart");box.style.height=Math.round(H)+"px";
      tiles.forEach(function(t){var s=imgs[t.i].style;s.left=Math.round(t.x)+"px";s.top=Math.round(t.y)+"px";s.width=Math.round(t.w)+"px";s.height=Math.round(t.h)+"px";});
      done=true;
    }
    imgs.forEach(function(im,i){
      im._r=r[i];
      if(!im._r){var f=function(){if(im.naturalWidth&&im.naturalHeight){im._r=im.naturalWidth/im.naturalHeight;place();}};
        if(im.complete)f();else im.addEventListener("load",f);}
      im.addEventListener("error",function(){place();});
    });
    place();
    window.addEventListener("resize",function(){if(done)place();});
  });
})();
<\/script>`;

function popupHtml(v) {
  const venue = isVenue(v);
  const imgs = galleryImages(v);
  const cap = Number(v.capacity) > 0 ? Number(v.capacity) : 0;
  const io = label(v.indoorOutdoor);
  const cat = label(v.category);
  const nb = list(v.neighborhood).join(", ");
  const serves = venue ? [] : list(v.serviceLocations);
  const tags = list(v.styleTags);
  const hl = usp(v.usp);
  const ct = [v.contactNumber && ICONS.phone, /@/.test(String(v.contactEmail || "")) && ICONS.mail,
              ICONS.pin, v.website && ICONS.globe, v.socialMedia && ICONS.share].filter(Boolean);
  const cell = (h, body) => `<div><h4>${h}</h4>${body}</div>`;
  return `<div class="vpop">
<div class="hd"><h2>${esc(label(v.name))}${v.mpCurated ? `<img src="${CURATED}" alt="MyPlanning Curated">` : ""}</h2>
<div class="loc">${ICONS.pin}<span>${esc(label(v.location) || "Location TBD")}</span></div></div>
${imgs.length ? `<div class="grid" data-gallery>${imgs.map((u, i) => `<img src="${esc(u)}" alt="${esc(label(v.name))}, photo ${i + 1}" ${IMG_FAIL}>`).join("")}</div>
<p class="cr"><span>Photos and place data powered by</span><img src="${GOOGLE_LOGO}" alt="Google Maps"></p>` : ""}
${hl ? `<div class="sec"><h4>What Makes ${venue ? "It" : "Us"} Special</h4><p class="v" style="font-style:italic">${esc(hl)}</p></div>` : ""}
<div class="sec"><h4>Description</h4><p class="v">${esc(String(v.description || "").trim() || "No description available")}</p></div>
${venue
    ? `<div class="two">${cell("Starting Price", `<p class="v">${esc(fmtPrice(v.startingPrice))}</p>`)}${cap ? cell("Capacity", `<p class="v">${cap} guests</p>`) : ""}</div>
${nb || io ? `<div class="two">${nb ? cell("Neighborhood", `<p class="v">${esc(nb)}</p>`) : ""}${io ? cell("Type", `<p class="v">${esc(io)}</p>`) : ""}</div>` : ""}`
    : `<div class="two">${cell("Starting Price", `<p class="v">${esc(fmtPrice(v.startingPrice))}</p>`)}${nb ? cell("Neighborhood", `<p class="v">${esc(nb)}</p>`) : ""}
${serves.length ? cell("Also Serves", `<div class="pills sv">${serves.map((s) => `<span>${esc(s)}</span>`).join("")}</div>`) : ""}</div>
${cat ? `<div class="sec">${cell("Category", `<p class="v">${esc(cat)}</p>`)}</div>` : ""}`}
${pricingHtml(v, "h4") ? `<div class="sec">${pricingHtml(v, "h4")}</div>` : ""}
${tags.length ? `<div class="sec"><h4>Vibe/Style</h4><div class="pills st">${tags.map((x) => `<span>${esc(x)}</span>`).join("")}</div></div>` : ""}
<hr><div class="sec"><h4>Contact Information</h4><div class="ctc">${ct.map((i) => `<span>${i}</span>`).join("")}</div></div>
<div class="ft"><span>Add this ${venue ? "venue" : "vendor"} to my plan</span></div>
</div>`;
}

export function vendorViewPage({ vendor }) {
  const name = label(vendor.name) || "Your business";
  const body = `${vendorTopBar("Vendor Profile", "?view=vendor")}
<main class="wrap">
<div class="vbar"><a class="btn solid" href="${SITE}/list-your-business">Update This Listing</a></div>
${popupHtml(vendor)}
</main>
${footer()}
${GALLERY_JS}`;
  return page({ title: `${name} | MyPlanning.ai`, robots: "noindex, nofollow", css: PROFILE_CSS + VVIEW_CSS, body });
}
