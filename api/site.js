// ─────────────────────────────────────────────────────────────────────────────
// /api/site.js
// ─────────────────────────────────────────────────────────────────────────────
//
// PURPOSE
//   Serve the couple's site AT THEIR OWN URL, in one request.
//
//   /manishmonika used to return index.html, a shell whose only job was to ask
//   the backend which template the couple uses and then NAVIGATE to it. That
//   cost two full HTML downloads, and the address bar read
//   template-pressedpetals.html for the whole of the second one - nine seconds
//   on a throttled connection. The couple's site should not advertise which
//   template it was built from, least of all in a URL a guest might copy.
//
//   The mapping from slug to template is data the server can resolve, so it
//   does. One request, correct URL from the first byte, and the payload inlined
//   so the runtime can hydrate without a round-trip of its own.
//
// WHEN THIS RUNS
//   The vercel.json rewrite sends /:slug here for ordinary visitors. Crawlers
//   still go to /api/og first - that rule is listed before this one and is
//   matched on User-Agent.
//
// WHAT IT RETURNS
//   The chosen template's HTML with one <script> inserted into its <head>:
//
//       window.MP_SITE_DATA = { ... };
//
//   site-runtime.js checks for that before anything else, so hydrate runs on
//   first parse. No shell, no redirect, no sessionStorage handoff, no client
//   fetch.
//
// FALLBACKS - every one of them returns index.html, which is exactly today's
// behaviour. A failure here must cost a redirect, never a broken page.
//   - slug fails validation
//   - backend errors, times out, or returns a non-200
//   - the template file cannot be read
//
// PASSWORD-PROTECTED SITES
//   The payload is NOT inlined. The template is still served - so the URL is
//   right and the lock screen is theirs - but the data is left for the runtime
//   to fetch once the guest has entered the password. Inlining it would put a
//   gated couple's details in the page source of a public URL, which is the
//   same mistake /api/og is careful to avoid in link previews.
// ─────────────────────────────────────────────────────────────────────────────

import fs from "fs";
import path from "path";

const API_BASE         = "https://wedding-recommender.onrender.com";
/* How long to wait for the backend before giving up.

   Was 4s. Giving up does not make the page faster: the shell it falls back to
   asks the same backend the same question from the browser, and meanwhile the
   guest has been shown the template's own name and sample photographs. Waiting
   is the better trade, so wait longer - and see LAST_GOOD below for what
   happens when even that is not enough. */
const FETCH_TIMEOUT_MS = 9000;

/* THE LAST ANSWER THAT WORKED, per couple, kept in memory.

   Used ONLY when the backend fails or times out - never in place of a live
   answer - so a couple who has just saved still sees their change on the next
   visit. When the backend is slow or briefly down, a guest gets the couple's
   site as it last was, instead of the shell. Password-protected sites are
   never kept: their details must not be served without the backend saying so
   each time. Lost on restart, which is fine. */
const LAST_GOOD = new Map();
const LAST_GOOD_MAX = 500;
function remember(slug, data) {
  LAST_GOOD.delete(slug);
  LAST_GOOD.set(slug, data);
  if (LAST_GOOD.size > LAST_GOOD_MAX) LAST_GOOD.delete(LAST_GOOD.keys().next().value);
}

// Same mapping index.html uses. Kept in step by a gate in marker-test.js:
// a label in one and not the other means a couple silently gets the default.
const TEMPLATE_MAP = {
  'pressed petals':      '/template-pressedpetals.html',
  'heirloom bloom':      '/template-heirloombloom.html',
  'black tie timeless':  '/template-blacktietimeless.html',
  'golden hour':         '/template-goldenhour.html',
  'sage & still':        '/template-sageandstill.html',
  'sage and still':      '/template-sageandstill.html',
  'modern minimal':      '/template-modernminimal.html',
  'whimsical romance':   '/template-whimsicalromance.html',
  'coastal chic':        '/template-coastalchic.html',
  'vintage love story':  '/template-vintagelovestory.html',
  'regal boho':          '/template-regalboho.html',

  // Generic style aliases (legacy fallback for older recommender outputs)
  'romantic':    '/template-pressedpetals.html',
  'elegant':     '/template-pressedpetals.html',
  'classic':     '/template-pressedpetals.html',
  'modern':      '/template-modernminimal.html',
  'minimalist':  '/template-modernminimal.html',
  'rustic':      '/template-pressedpetals.html',
};
/* The SELECT OPTION IDS, which is what the editor actually stores.

   Website Template is a Softr select, and a record read with field names gives
   back the chosen option - sometimes {id, label}, sometimes the bare id. When
   it is the bare id, _get_select_label returns the uuid itself, the uuid
   matches no label in the map above, and this falls through to the default:
   Pressed Petals. Every couple who had picked anything else got Pressed Petals
   on their live site, with Pressed Petals in the browser tab, whatever the
   editor showed them.

   Ids never change; display names can be renamed in Softr at any time without
   anyone touching this file, so matching on the id is the sturdier half of the
   pair. Both are kept: the label path works and there is no reason to remove a
   working route. */
const TEMPLATE_IDS = {
  '2b508102-48ef-4330-92ac-24b0a0abc094': '/template-pressedpetals.html',
  '973f938f-30cd-42dc-b1f4-b4302d160698': '/template-heirloombloom.html',
  '86596984-1045-4adb-838d-2b59b75f0003': '/template-modernminimal.html',
  '1bdc5372-1d57-46e7-8883-1a0586838aa6': '/template-goldenhour.html',
  'b2ea1d6d-da4f-4023-ba04-fb7baa756608': '/template-coastalchic.html',
  '1665a3ed-74c9-49f4-a002-e5b15686597c': '/template-sageandstill.html',
  '72c2caba-f5a8-4a85-b683-397b39e34b44': '/template-blacktietimeless.html',
  'c2be12ee-8127-4a7d-b975-492bbc8bb812': '/template-whimsicalromance.html',
  '716cd27c-ea9c-4ece-b4f2-bba0a9935a0b': '/template-regalboho.html',
  'ea503a80-4b62-4936-97ae-28e96cd960b4': '/template-vintagelovestory.html',
};

const DEFAULT_TEMPLATE = '/template-pressedpetals.html';

/* Read once per container, not once per request. The files only change on
   deploy, and a warm invocation should cost one backend call and nothing
   else. */
const _fileCache = {};

function readPublic(file) {
  if (Object.prototype.hasOwnProperty.call(_fileCache, file)) return _fileCache[file];
  let body = null;
  try {
    body = fs.readFileSync(path.join(process.cwd(), "public", file), "utf8");
  } catch (err) {
    console.warn("[site] cannot read %s:", file, err && err.message);
  }
  _fileCache[file] = body;
  return body;
}

function templateFor(data) {
  const raw = (data && data.template ? String(data.template) : "").trim();
  const key = raw.toLowerCase();
  /* Id first, then label. A uuid cannot collide with a template name, so the
     order costs nothing and the id is the value that actually arrives. */
  const file = TEMPLATE_IDS[key] || TEMPLATE_MAP[key];
  if (!file) {
    /* Say so. Falling back silently is how every site came to be Pressed
       Petals without anyone being able to see why. */
    console.warn("[site] unknown template %j - falling back to default", raw);
  }
  return (file || DEFAULT_TEMPLATE).replace(/^\//, "");
}

async function fetchWithTimeout(url, ms) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

/* Inlined as JSON inside a <script>, so the one thing that can break the page
   is a closing tag appearing inside a string the couple typed. `</script>` in
   their Our Story would end the block early and spill the rest of the payload
   into the document as markup.

   Escaping the slash prevents the parser recognising it while leaving the JSON
   identical once parsed. U+2028 and U+2029 are escaped for the same class of
   reason: they are literal line terminators in older JS parsers. */
function inlineJson(value) {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/* START THE HERO DOWNLOADING DURING HEAD PARSE.

   The hero photograph is the largest thing on the page and the last to be
   asked for: it cannot begin until site-runtime.js has arrived (111 KB over
   the wire) and hydrate has set the src. On a slow connection that is seconds
   of the page's own critical path spent idle.

   The server already has the url - it is in the payload it is inlining - so it
   can tell the browser to start fetching now. By the time hydrate sets the src
   the bytes are in flight or in cache, and the swap is instant.

   Only from the preloadable fields, and only http(s): a preload for something
   that is never requested is a wasted round-trip on the one connection that
   matters. */
function heroPreload(data) {
  const url = data && data.hero_image;
  if (typeof url !== "string" || !url) return "";
  try {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") return "";
  } catch { return ""; }
  return '<link rel="preload" as="image" fetchpriority="high" href="' +
    String(url).replace(/&/g, "&amp;").replace(/"/g, "&quot;") + '">';
}

/* THE TAB TITLE, RIGHT FROM THE FIRST BYTE.

   Every template file carries its own name in <title> ("Black Tie Timeless"),
   and the couple's names only replace it when the template's script runs. Until
   then the tab reads the template name, which is the one thing a couple's site
   should never show a guest. The server knows the names, so it writes them.

   Same casing rule as the templates' own titleCase, so the tab does not change
   when hydration sets it again. A password-protected site gets its address in
   title case instead - the same thing the runtime's lock screen shows - so a
   gated couple's names are not put in the source of a public page. */
const TITLE_LOWER = new Set(["and", "of", "the", "a", "&"]);
function titleCase(str) {
  return String(str || "").trim().split(/\s+/).map((w, i) => {
    const lw = w.toLowerCase();
    if (i > 0 && TITLE_LOWER.has(lw)) return lw;
    return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
  }).join(" ");
}
function escapeHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function withTitle(html, title) {
  if (!title) return html;
  return html.replace(/<title>[\s\S]*?<\/title>/i, () => "<title>" + escapeHtml(title) + "</title>");
}
function titleFromSlug(slug) {
  return String(slug || "").replace(/[-_]+/g, " ").replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

/* SCRIPTS MUST RUN WHERE THEY ARE WRITTEN.

   The templates hide the page from a small script in <head> until the runtime
   has put the couple's own words and photographs in. That only works if the
   script runs during head parse. Cloudflare's Rocket Loader, when it is on for
   the domain, holds every script back until the page has painted - so the
   cover goes up too late and a guest watches the template's sample photographs
   and name appear first, then change. data-cfasync="false" is Cloudflare's own
   opt-out, per script. It means nothing anywhere else.

   Exported: server.mjs applies the same to the template files it serves
   directly. */
export function keepScriptOrder(html) {
  return String(html).replace(/<script(?![^>]*\bdata-cfasync=)/gi, '<script data-cfasync="false"');
}

/* A COVER THAT DOES NOT DEPEND ON A SCRIPT HAVING RUN.

   Belt and braces for the same fault. This style is part of the HTML itself,
   so the page is hidden from the first byte whatever happens to scripts. The
   one-line script after it takes it away again; because it comes AFTER the
   template's own cover script in the document, that one is already up, and
   the runtime lifts it once the page is the couple's. If scripts are held
   back, both wait together and the page stays covered - which is the point.

   Three ways out, so it can never stay blank: the script; a 12 second ceiling
   in CSS alone (the same ceiling the templates use); and <noscript> for a
   browser with scripts off. */
const SSR_VEIL =
  '<style id="mp-veil-ssr">html{visibility:hidden;animation:mp-veil-ssr 0s linear 12s forwards}' +
  "@keyframes mp-veil-ssr{to{visibility:visible}}</style>" +
  "<noscript><style>html{visibility:visible!important;animation:none!important}</style></noscript>" +
  '<script data-cfasync="false">(function(){var e=document.getElementById("mp-veil-ssr");' +
  "if(e&&e.parentNode)e.parentNode.removeChild(e);})();</script>";

function injectData(html, data) {
  const tag = heroPreload(data) + SSR_VEIL +
    '<script data-cfasync="false">window.MP_SITE_DATA = ' + inlineJson(data) + ";</script>";
  /* Into <head>, because site-runtime.js loads at the foot of the body and
     must find this already set. Appending to the end of the document would be
     too late. */
  const i = html.indexOf("</head>");
  if (i === -1) return null;
  return html.slice(0, i) + tag + "\n" + html.slice(i);
}

function send(res, html, cacheSeconds) {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  /* NOT cached at the edge by default. This response carries one couple's
     data, and a shared cache holding it would serve a stale site after they
     save - the fault that cost several rounds of debugging when the edge held
     the templates. The browser revalidates as it does for every other page
     here. */
  res.setHeader(
    "Cache-Control",
    cacheSeconds
      ? `public, max-age=0, s-maxage=${cacheSeconds}`
      : "public, max-age=0, must-revalidate"
  );
  res.setHeader("CDN-Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.status(200).send(html);
}

/* Today's behaviour, byte for byte: the shell resolves the slug itself and
   redirects. Slower and the URL is briefly wrong, but it works - which is what
   a fallback is for. */
function fallbackToShell(res, why) {
  const shell = readPublic("index.html");
  if (shell) {
    res.setHeader("X-Mp-Site-Fallback", why);
    return send(res, keepScriptOrder(shell), 0);
  }
  res.status(500).send("Unable to load site");
}

export default async function handler(req, res) {
  const slug = (req.query && (req.query.slug || req.query[":slug"])) || "";

  // Same validation /api/og uses, mirroring the editor's own rule.
  const slugOk = typeof slug === "string" &&
    /^[a-z0-9](?:[a-z0-9-]{0,48}[a-z0-9])?$/.test(slug);
  if (!slugOk) return fallbackToShell(res, "bad-slug");

  let data = null;
  let why = "";
  const started = Date.now();
  try {
    const r = await fetchWithTimeout(
      `${API_BASE}/wedding-site/${encodeURIComponent(slug)}`, FETCH_TIMEOUT_MS);
    if (r.ok) data = await r.json();
    else why = "upstream-" + r.status;
  } catch (err) {
    why = "lookup-failed";
    console.warn("[site] lookup failed for slug=%s after %dms:", slug, Date.now() - started, err && err.message);
  }
  const took = Date.now() - started;
  /* One line per slow or failed lookup, so the reason a guest saw the shell
     can be read from the log afterwards rather than guessed at. */
  if (took > 2500 || why) console.warn("[site] slug=%s lookup %dms %s", slug, took, why || "ok");

  if (data && typeof data === "object") {
    if (data.password_required) LAST_GOOD.delete(slug);
    else remember(slug, data);
  } else if (!why) {
    why = "empty-payload";
  }
  if (why) {
    /* The backend failed or was too slow. A site that does not exist (404) or
       was refused must not be resurrected from memory; anything else may be. */
    const kept = /^upstream-4\d\d$/.test(why) ? null : LAST_GOOD.get(slug);
    if (!kept) { if (/^upstream-4\d\d$/.test(why)) LAST_GOOD.delete(slug); return fallbackToShell(res, why); }
    res.setHeader("X-Mp-Site-Stale", why);
    data = kept;
  }

  const file = templateFor(data);
  const html = readPublic(file);
  if (!html) return fallbackToShell(res, "no-template");

  /* Gated sites get the template and not the data. The runtime fetches it
     after the password is accepted. */
  if (data.password_required) {
    return send(res, keepScriptOrder(withTitle(html, titleFromSlug(slug))), 0);
  }

  const withData = injectData(html, data);
  if (!withData) return fallbackToShell(res, "no-head");

  return send(res, keepScriptOrder(withTitle(withData, titleCase(data.couple_names))), 0);
}
