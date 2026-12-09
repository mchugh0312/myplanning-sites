// HTML for vendors.myplanning.ai. Plain strings, no template library.
// Every value from the directory goes through esc() before it reaches a page.
import { galleryImages, sized, recordIdOf } from "./data.mjs";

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
  return String(v == null ? "" : v).trim();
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

const topBar = () => `<header class="top"><div class="wrap"><a href="${APP}/" aria-label="MyPlanning.ai home"><img src="${LOGO}" alt="MyPlanning.ai" height="30" style="height:30px;width:auto"></a></div></header>`;
const footer = () => `<footer class="foot"><div class="wrap">
<a href="${APP}/"><img src="${LOGO}" alt="MyPlanning.ai" style="height:34px;width:auto;margin:0 auto 14px"></a>
<p><a href="${APP}/vendors">Browse Vendors</a> · <a href="${APP}/venues">Browse Venues</a> · <a href="${APP}/terms-of-use">Terms of Use</a> · <a href="${APP}/privacy-policy">Privacy &amp; Cookie Policy</a></p>
<p class="small">Copyright © ${new Date().getFullYear()} MyPlanning.ai, Inc. All rights reserved.</p>
</div></footer>`;

const PROFILE_CSS = `
.top{background:#F9F7F5;border-bottom:1px solid #E6DED4;padding:14px 0}
.welcome{background:#4B5244;color:#fff;font-size:14px;padding:10px 0;text-align:center}
.hero{padding:34px 0 8px}
.hero h1{font-size:clamp(34px,6vw,52px);line-height:1.08;margin:0;display:flex;align-items:center;gap:14px;flex-wrap:wrap}
.hero h1 img{height:48px;width:auto;font:12px "Open Sans",sans-serif}
.meta{margin:10px 0 0;color:#5F5448;font-size:15px}
.cta{display:flex;gap:10px;flex-wrap:wrap;margin:20px 0 0}
.gallery{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:26px 0 6px}
.gallery img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:8px;background:#E6DED4}
.gallery.one{grid-template-columns:1fr}.gallery.one img{aspect-ratio:16/9}
@media(min-width:760px){.gallery.four{grid-template-columns:repeat(4,minmax(0,1fr))}}
.credit{display:flex;align-items:center;gap:5px;font-size:11px;color:#6E6152;margin:0 0 8px}
.credit img{height:12px;width:auto;display:inline-block}
section{padding:22px 0}
h2{font-family:"Instrument Serif",Georgia,serif;font-weight:400;font-size:26px;line-height:1.2;margin:0 0 10px}
.about{white-space:pre-line;max-width:70ch}
.usp{font-style:italic;max-width:70ch}
.facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:18px;margin:0}
.facts dt{font-family:"Instrument Serif",Georgia,serif;font-size:18px}.facts dd{margin:2px 0 0;font-size:14px}
.tags{display:flex;flex-wrap:wrap;gap:8px;margin:0;padding:0;list-style:none}
.tags li{background:#6E6152;color:#fff;border-radius:999px;padding:4px 12px;font-size:13px}
.venues{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:14px;padding:0;margin:14px 0 0;list-style:none}
.venue{background:#fff;border:1px solid #E6DED4;border-radius:8px;overflow:hidden;height:100%}
.venue a{display:block;text-decoration:none;height:100%}
.venue img,.venue .noimg{width:100%;aspect-ratio:4/3;object-fit:cover;background:#D9CDBF}
.venue .t{padding:10px 12px 12px}.venue .n{font-family:"Instrument Serif",Georgia,serif;font-size:19px;line-height:1.2}
.venue .l{font-size:12.5px;color:#6E6152;margin-top:2px}
.contact{display:flex;flex-wrap:wrap;gap:10px;margin:0;padding:0;list-style:none}
.contact a{display:inline-flex;align-items:center;min-height:40px;padding:0 16px;border:1px solid #D9CDBF;border-radius:999px;background:#fff;font-size:14px;text-decoration:none}
.plan{background:#A9BDC4;border-radius:12px;padding:30px 24px;text-align:center;margin:18px 0 40px}
.plan h2{font-size:30px}.plan p{max-width:52ch;margin:0 auto 18px}
.foot{background:#F0EDE8;border-top:1px solid #E6DED4;padding:30px 0;text-align:center;font-size:13.5px}
.foot p{margin:0 0 8px}.foot .small{font-size:11.5px;color:#6E6152}
hr{border:0;border-top:1px solid #E6DED4;margin:0}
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
    venue && inout && ["Indoor / Outdoor", inout],
    !venue && cat && ["Category", cat],
    areas && ["Service Area", areas],
  ].filter(Boolean);

  const venueCards = venues.map((v) => {
    const pic = v.photo ? `<img src="${esc(sized(v.photo, 480))}" alt="" loading="lazy" onerror="this.outerHTML='&lt;div class=&quot;noimg&quot;&gt;&lt;/div&gt;'">` : `<div class="noimg"></div>`;
    const text = `<div class="t"><div class="n">${esc(v.name)}</div>${v.location ? `<div class="l">${esc(v.location)}</div>` : ""}</div>`;
    return `<li class="venue">${v.slug
      ? `<a href="/${esc(v.slug)}?ref=widget&amp;via=${esc(slug)}">${pic}${text}</a>`
      : `<div>${pic}${text}</div>`}</li>`;
  }).join("");

  const contact = [
    phone && `<li><a href="tel:${esc(phone.replace(/[^\d+]/g, ""))}">Call ${esc(phone)}</a></li>`,
    email && `<li><a href="mailto:${esc(email)}">Email</a></li>`,
    website && `<li><a href="${esc(website)}" target="_blank" rel="noopener nofollow">Website</a></li>`,
    social && `<li><a href="${esc(social)}" target="_blank" rel="noopener nofollow">Social Media</a></li>`,
    mapQ && `<li><a href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(mapQ)}" target="_blank" rel="noopener">View on Map</a></li>`,
  ].filter(Boolean).join("");

  const body = `${topBar()}
${welcome ? `<div class="welcome"><div class="wrap">${welcome}</div></div>` : ""}
<main class="wrap">
<div class="hero">
<h1 class="serif">${esc(name)}${vendor.mpCurated ? `<img src="${CURATED}" alt="MyPlanning Curated">` : ""}</h1>
<p class="meta">${[cat, loc].filter(Boolean).map(esc).join(" · ")}</p>
<div class="cta"><a class="btn solid" href="${esc(saveHref)}" rel="nofollow">Save to My Wedding Plan</a>${contact ? `<a class="btn out" href="#contact">Contact</a>` : ""}</div>
</div>
${imgs.length ? `<div class="gallery ${imgs.length === 1 ? "one" : imgs.length === 4 ? "four" : ""}">${imgs.map((u, i) =>
    `<img src="${esc(sized(u, imgs.length === 1 ? 1200 : 800))}" alt="${esc(name)}, photo ${i + 1}"${i ? ' loading="lazy"' : ""} onerror="this.remove()">`).join("")}</div>
<p class="credit"><span>Photos and place data powered by</span><img src="${GOOGLE_LOGO}" alt="Google Maps"></p>` : ""}
${highlight ? `<section><h2>What Makes ${venue ? "It" : "Us"} Special</h2><p class="usp">${esc(highlight)}</p></section><hr>` : ""}
${about ? `<section><h2>About</h2><p class="about">${esc(about)}</p></section><hr>` : ""}
${facts.length ? `<section><dl class="facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl></section><hr>` : ""}
${tags.length ? `<section><h2>Style</h2><ul class="tags">${tags.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></section><hr>` : ""}
${partner && venueCards ? `<section id="venues"><h2>Venues ${esc(first)} Has Worked At</h2><ul class="venues">${venueCards}</ul></section><hr>` : ""}
${contact ? `<section id="contact"><h2>Contact</h2><ul class="contact">${contact}</ul></section>` : ""}
<div class="plan"><h2 class="serif">Plan the Rest in One Place</h2>
<p>Keep ${esc(name)} with your budget, guest list and every other vendor. MyPlanning.ai is free for couples.</p>
<a class="btn solid" href="${esc(saveHref)}" rel="nofollow">Start My Free Plan</a></div>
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
    css: PROFILE_CSS + `.msg{text-align:center;padding:80px 0}.msg h1{font-size:38px;margin:0 0 10px}`,
    body: `${topBar()}<main class="wrap msg"><h1 class="serif">${esc(title)}</h1><p>${esc(text)}</p>
<p style="margin-top:22px"><a class="btn solid" href="${APP}/vendors">Browse Vendors</a></p></main>${footer()}`,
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

export function embedPage({ vendor, venues }) {
  const name = label(vendor.name) || "This vendor";
  const slug = String(vendor.slug);
  const points = venues.filter((v) => v.lat && v.lng).map((v) => ({
    n: v.name, lat: v.lat, lng: v.lng, u: v.slug ? `${SITE}/${v.slug}?ref=widget&via=${slug}` : "",
  }));
  const rows = venues.map((v) => {
    const pic = v.photo ? `<img src="${esc(sized(v.photo, 160))}" alt="" loading="lazy" onerror="this.outerHTML='&lt;span class=&quot;ni&quot;&gt;&lt;/span&gt;'">` : `<span class="ni"></span>`;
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
<div class="by"><a href="${SITE}/v/${esc(slug)}?src=widget" target="_blank" rel="noopener">Plan here ✦ MyPlanning.ai</a></div></div>`,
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
    css: PROFILE_CSS + `.kit h1{font-size:38px;margin:30px 0 6px}.kit h2{margin-top:8px}.kit textarea{width:100%;font:13px/1.5 ui-monospace,Menlo,Consolas,monospace;border:1px solid #8C7D6E;border-radius:8px;padding:10px;background:#fff;resize:vertical}
.kit .prev{display:flex;gap:14px;align-items:center;flex-wrap:wrap;padding:16px;border-radius:8px;margin:10px 0}.kit .hint{font-size:13px;color:#5F5448;margin:6px 0 0}.kit iframe{border:1px solid #E6DED4;border-radius:8px}`,
    body: `${topBar()}<main class="wrap kit">
<h1 class="serif">Plan Here Partner Kit</h1><p>For ${esc(name)}. Copy each piece onto your own website or into your emails.</p>
<section><h2>1. The Badge</h2><p>Paste this where you want the badge to show, such as your website footer. It links to <a href="/${esc(slug)}">your MyPlanning.ai profile</a>.</p>
<div class="prev" style="background:#fff;border:1px solid #E6DED4">${badgeSnippet(slug, false)}<span class="hint">For light backgrounds.</span></div>${box("b1", badgeSnippet(slug, false))}
<div class="prev" style="background:#2B2F27">${badgeSnippet(slug, true)}<span class="hint" style="color:#fff">For dark backgrounds.</span></div>${box("b2", badgeSnippet(slug, true))}</section><hr>
<section><h2>2. The Venues Widget</h2><p>A map and list of the venues you have worked at${venues.length ? `, ${venues.length} so far` : ""}. Paste this on a page of your website.</p>
${box("w1", widgetSnippet(slug, name))}<p class="hint">Preview:</p>${widgetSnippet(slug, name)}</section><hr>
<section><h2>3. A Link for Couples Who Have Booked You</h2><p>Add this to the welcome email you already send. The couple's plan opens with you in it, marked Booked.</p>
${box("e1", emailText)}</section></main>${footer()}`,
  });
}

export { recordIdOf };
