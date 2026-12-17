// ─────────────────────────────────────────────────────────────────────────────
// server.mjs: MyPlanning.ai celebration websites on Render
// ─────────────────────────────────────────────────────────────────────────────
// This file does what vercel.json and Vercel's function runner did:
//
//   /api/registry/go          the affiliate click router (lib/registry, unchanged)
//   a file under public/      served as it is, with vercel.json's headers
//   /:slug  (link-preview bot) api/og.js    (unchanged)
//   /:slug/registry           public/weddings/live_registry.html
//   /:slug/:page              public/index.html
//   /:slug                    api/site.js   (unchanged)
//
// Same order Vercel used: a real file wins over every rewrite.
//
// No packages: Node's own http, fs and zlib. Start with `node server.mjs`
// from the project folder (api/site.js reads public/ from the working folder).
// Needs Node 22 or later.
// ─────────────────────────────────────────────────────────────────────────────
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

import siteHandler, { keepScriptOrder } from "./api/site.js";
import ogHandler from "./api/og.js";
import { handleGo } from "./lib/registry/handler.mjs";
import { createSoftr } from "./lib/registry/softr.mjs";
import { handleVendors, flushCounts } from "./lib/vendors/routes.mjs";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, "public");
const PORT = Number(process.env.PORT) || 3000;
// The vendor profiles, the venues widget and the Plan Here links live at this
// address, served by this same service (lib/vendors).
const VENDORS_HOST = (process.env.VENDORS_HOST || "vendors.myplanning.ai").toLowerCase();

// Same list as the first rewrite in vercel.json.
const PREVIEW_BOT_RE = /facebookexternalhit|WhatsApp|Twitterbot|LinkedInBot|Slackbot|Discordbot|TelegramBot|Pinterest|SkypeUriPreview|Applebot|redditbot|vkShare|W3C_Validator|Google-InspectionTool|bingbot|Googlebot-Image|googleweblight|GoogleOther/i;

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".webp": "image/webp", ".gif": "image/gif", ".ico": "image/x-icon",
  ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".otf": "font/otf",
  ".xml": "application/xml; charset=utf-8", ".webmanifest": "application/manifest+json",
};
const COMPRESSIBLE = /^(text\/|application\/(json|xml|manifest\+json)|image\/svg\+xml)/;

// ── Headers, rule for rule from vercel.json ("headers") ──────────────────────
// Every rule that matches applies; a later rule overrides an earlier one for
// the same header, so the catch-all goes first and the specific ones after.
function headersFor(urlPath) {
  const h = { "Cache-Control": "public, max-age=0, must-revalidate", "X-Content-Type-Options": "nosniff" };
  if (/^\/(template-[a-z]+\.html|site-runtime\.js)$/.test(urlPath)) {
    h["CDN-Cache-Control"] = "no-store";
    h["Cache-Control"] = "public, max-age=0, must-revalidate";
  }
  if (/^\/(og-image|apple-touch-icon|favicon-32x32|favicon-16x16|favicon)\.(png|ico)$/.test(urlPath)) {
    h["Cache-Control"] = "public, max-age=604800, immutable";
    h["Access-Control-Allow-Origin"] = "*";
  }
  if (urlPath === "/printess-theme.css") {
    h["Access-Control-Allow-Origin"] = "*";
    h["Cache-Control"] = "public, max-age=300";
    h["Content-Type"] = "text/css; charset=utf-8";
  }
  return h;
}

// ── Static files ─────────────────────────────────────────────────────────────
// Read once and kept, with their compressed forms: the files only change on a
// deploy, and a deploy restarts this process.
const fileCache = new Map();

function loadFile(relPath) {
  if (fileCache.has(relPath)) return fileCache.get(relPath);
  let entry = null;
  try {
    const full = path.join(PUBLIC, relPath);
    // Never outside public/, whatever the URL said.
    if (full === PUBLIC || !full.startsWith(PUBLIC + path.sep)) throw new Error("outside public");
    const stat = fs.statSync(full);
    if (!stat.isFile()) throw new Error("not a file");
    let body = fs.readFileSync(full);
    const type = TYPES[path.extname(full).toLowerCase()] || "application/octet-stream";
    // Pages: mark every script so Cloudflare's Rocket Loader leaves it where
    // it is (see keepScriptOrder in api/site.js for why that matters).
    if (/^text\/html/.test(type)) body = Buffer.from(keepScriptOrder(body.toString("utf8")), "utf8");
    entry = {
      body, type,
      etag: '"' + crypto.createHash("sha1").update(body).digest("base64url").slice(0, 20) + '"',
      mtime: new Date(Math.floor(stat.mtimeMs / 1000) * 1000),
      br: null, gz: null,
    };
    if (COMPRESSIBLE.test(type) && body.length > 1024) {
      entry.br = zlib.brotliCompressSync(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } });
      entry.gz = zlib.gzipSync(body, { level: 7 });
    }
  } catch { entry = null; }
  fileCache.set(relPath, entry);
  return entry;
}

function pickEncoding(req, entry) {
  const ae = String(req.headers["accept-encoding"] || "");
  if (entry.br && /\bbr\b/.test(ae)) return ["br", entry.br];
  if (entry.gz && /\bgzip\b/.test(ae)) return ["gzip", entry.gz];
  return [null, entry.body];
}

function serveFile(req, res, relPath, urlPathForHeaders) {
  const entry = loadFile(relPath);
  if (!entry) return false;
  const headers = { "Content-Type": entry.type, ...headersFor(urlPathForHeaders),
                    ETag: entry.etag, "Last-Modified": entry.mtime.toUTCString() };
  if (entry.br || entry.gz) headers.Vary = "Accept-Encoding";
  // A browser or Cloudflare checking whether its copy is still good.
  const inm = req.headers["if-none-match"];
  const ims = req.headers["if-modified-since"];
  if ((inm && inm.split(/\s*,\s*/).some((t) => t.replace(/^W\//, "") === entry.etag))
      || (!inm && ims && new Date(ims) >= entry.mtime)) {
    res.writeHead(304, headers);
    res.end();
    return true;
  }
  const [enc, body] = pickEncoding(req, entry);
  if (enc) headers["Content-Encoding"] = enc;
  headers["Content-Length"] = body.length;
  res.writeHead(200, headers);
  res.end(req.method === "HEAD" ? undefined : body);
  return true;
}

// ── api/site.js and api/og.js, run as they are ───────────────────────────────
// They were written for Vercel's (req, res): req.query, res.setHeader,
// res.status(n).send(body). This gives them exactly that and nothing more.
function runVercelHandler(handler, req, res, query) {
  const headers = {};
  let status = 200;
  const shim = {
    setHeader(k, v) { headers[k] = v; return shim; },
    status(n) { status = n; return shim; },
    send(body) {
      const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body ?? ""), "utf8");
      const type = String(headers["Content-Type"] || "text/html; charset=utf-8");
      if (!headers["Content-Type"]) headers["Content-Type"] = type;
      const ae = String(req.headers["accept-encoding"] || "");
      const done = (enc, out) => {
        if (enc) { headers["Content-Encoding"] = enc; headers.Vary = "Accept-Encoding"; }
        headers["Content-Length"] = out.length;
        res.writeHead(status, headers);
        res.end(req.method === "HEAD" ? undefined : out);
      };
      if (buf.length > 1024 && COMPRESSIBLE.test(type) && /\bgzip\b/.test(ae)) {
        zlib.gzip(buf, { level: 6 }, (err, out) => (err ? done(null, buf) : done("gzip", out)));
      } else done(null, buf);
    },
  };
  return handler({ query, headers: req.headers, method: req.method, url: req.url }, shim);
}

// ── The click router ─────────────────────────────────────────────────────────
// lib/registry is used directly. api/registry/go.mjs is Vercel's wrapper and
// imports @vercel/functions for waitUntil, which keeps a Vercel function alive
// until its late writes finish. This process does not stop after a response,
// so a late write only needs to be left running; handler.mjs already catches
// and logs its errors.
const softr = createSoftr({
  databaseId: process.env.SOFTR_DATABASE_ID,
  apiKey: process.env.SOFTR_API_KEY,
});
const waitUntil = (promise) => { Promise.resolve(promise).catch(() => {}); };

async function runGo(req, res) {
  const host = req.headers["x-forwarded-host"] || req.headers.host || "localhost";
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(", ") : v);
  }
  const request = new Request(`https://${host}${req.url}`, { method: req.method, headers });
  const response = await handleGo(request, { softr, waitUntil, env: process.env });
  const out = {};
  response.headers.forEach((v, k) => { out[k] = v; });
  res.writeHead(response.status, out);
  res.end();
}

function plain(res, status, text, extra = {}) {
  res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8",
                          "Cache-Control": "no-store", ...extra });
  res.end(text);
}

// ── Routing ──────────────────────────────────────────────────────────────────
async function route(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return plain(res, 405, "Method not allowed", { Allow: "GET, HEAD" });
  }
  let url;
  try { url = new URL(req.url, "http://local.invalid"); }
  catch { return plain(res, 400, "Bad request"); }
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); }
  catch { return plain(res, 400, "Bad request"); }

  // Render's health check.
  if (pathname === "/healthz") return plain(res, 200, "ok");

  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").toLowerCase().split(":")[0];
  if (host === VENDORS_HOST) {
    const handled = await handleVendors(req, res, url, pathname,
      { softr: process.env.SOFTR_DATABASE_ID && process.env.SOFTR_API_KEY ? softr : null });
    if (handled) return;
    if (serveFile(req, res, pathname.slice(1), pathname)) return;
    return plain(res, 404, "Not found");
  }

  // Functions, at the addresses they had on Vercel.
  if (pathname === "/api/registry/go") return runGo(req, res);
  if (pathname === "/api/site") return runVercelHandler(siteHandler, req, res, Object.fromEntries(url.searchParams));
  if (pathname === "/api/og") return runVercelHandler(ogHandler, req, res, Object.fromEntries(url.searchParams));

  // The front page, and any real file.
  if (pathname === "/") { if (serveFile(req, res, "index.html", "/")) return; }
  else if (!pathname.includes("\0") && serveFile(req, res, pathname.slice(1), pathname)) return;

  // The rewrites, in vercel.json's order. A trailing slash is accepted.
  const parts = pathname.replace(/^\/+|\/+$/g, "").split("/");
  if (parts.length === 1 && parts[0]) {
    const slug = parts[0];
    if (PREVIEW_BOT_RE.test(String(req.headers["user-agent"] || ""))) {
      return runVercelHandler(ogHandler, req, res, { slug });
    }
    return runVercelHandler(siteHandler, req, res, { slug });
  }
  if (parts.length === 2 && parts[0] && parts[1]) {
    if (parts[1] === "registry") {
      if (serveFile(req, res, "weddings/live_registry.html", pathname)) return;
    } else if (serveFile(req, res, "index.html", pathname)) return;
  }
  return plain(res, 404, "Not found");
}

const server = http.createServer((req, res) => {
  route(req, res).catch((err) => {
    console.error("[server] %s %s:", req.method, req.url, err && (err.stack || err.message));
    if (!res.headersSent) plain(res, 500, "Something went wrong. Please refresh and try again.");
    else res.end();
  });
});
// Render's load balancer keeps connections open for a while; closing ours
// sooner than it does causes the occasional 502.
server.keepAliveTimeout = 120000;
server.headersTimeout = 125000;

server.listen(PORT, "0.0.0.0", () => {
  console.log(`[server] celebration websites listening on ${PORT}`);
  if (!process.env.SOFTR_DATABASE_ID || !process.env.SOFTR_API_KEY) {
    console.warn("[server] SOFTR_DATABASE_ID or SOFTR_API_KEY is not set: buy links will go to the fallback page");
  }
});

// A deploy sends SIGTERM: stop taking new requests, let the open ones finish.
// The vendor stats are sent before closing, so a deploy doesn't lose them.
process.on("SIGTERM", () => {
  setTimeout(() => process.exit(0), 10000).unref();
  Promise.resolve().then(flushCounts).catch(() => {}).finally(() => server.close(() => process.exit(0)));
});
