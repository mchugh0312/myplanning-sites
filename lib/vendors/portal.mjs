// The Partner Portal on vendors.myplanning.ai/list-your-business.
//
// Same look as the original Partner Portal Softr block (12/17): a cream
// first page with the sage star, "List your business", the three points in
// blue numbered boxes, then the search for an existing listing; then blue
// form pages with the progress line, the logo, the numbered step
// circles and a warm card holding cream section boxes; and the confirmation
// with the two stars around the green tick and "What happens next".
//
// Screens, driven by portal-client.js in the browser:
//   start     List your business: the three points, "your business may
//             already be here", and the search (or add a new one)
//   claim     confirm it's you: a code to the email on the listing, or
//             "I don't use this email any more"
//   code      enter the 6-digit code
//   request   update the email on the listing (reviewed by our team, no code)
//   newmail   a new business confirms its email first
//   requested a claim request was sent
//   form      six steps: Business, Location, Photos, Pricing, Contact, Review
//   done      confirmation
// /list-your-business/edit#t=<token> opens straight into the form. The token
// is in the part after #, so it never reaches a server log.
import fs from "node:fs";
import { CONFIG } from "./data.mjs";
import { page, esc, inlineJson, vendorTopBar, footer, PROFILE_CSS, SITE, APP, badgeSnippet } from "./render.mjs";

const CLIENT = fs.readFileSync(new URL("./portal-client.js", import.meta.url), "utf8").replace(/<\/script/gi, "<\\/script");
const API_BASE = (process.env.PARTNER_API_BASE || "https://wedding-recommender.onrender.com").replace(/\/+$/, "");
const LOGO = "https://assets.softr-files.com/applications/98da9671-14f5-418f-b98a-6f8fb833401f/assets/8815fd0e-bd66-4add-8c28-b9ec1e2509e3.png";
const STAR_SAGE = "https://assets.softr-files.com/applications/98da9671-14f5-418f-b98a-6f8fb833401f/assets/5f152849-bb2c-497d-9782-e3379f78751b.png";
const STAR_TEAL = "https://assets.softr-files.com/applications/98da9671-14f5-418f-b98a-6f8fb833401f/assets/2541eaab-4a05-42ee-9fb9-241e3ecf1812.png";
const CHEV = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>`;
const CHEV_L = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>`;
const CHECK = `<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`;
const REQ = `<span class="req">*</span>`;

// Brand tokens, as in the original block.
const PORTAL_CSS = `
body.pp-teal{background:#A9BDC4}body.pp-cream{background:#F9F7F5}
.pp{font-family:"Open Sans",sans-serif;color:#121212}
.pp [hidden]{display:none!important}
.pp .serif{font-family:"Instrument Serif",Georgia,serif;font-weight:400}
.pp .prog{background:#A9BDC4;border-bottom:1px solid rgba(0,0,0,.07);position:sticky;top:0;z-index:20}
.pp .prog .bar{height:3px;background:rgba(255,255,255,.25)}.pp .prog .bar i{display:block;height:100%;background:#4B5244;width:0;transition:width .35s ease}
.pp .prog .cnt{max-width:640px;margin:0 auto;padding:4px 20px 2px;text-align:right;font-size:11px;color:rgba(255,255,255,.85)}
.pp .col{max-width:600px;margin:0 auto;padding:16px 16px 48px}
.pp .logo{text-align:center;margin-bottom:20px}.pp .logo img{height:32px;width:auto;display:inline-block}
.pp .steps{display:flex;align-items:center;justify-content:center;margin:0 auto;max-width:640px;overflow-x:auto;padding:6px 12px 10px;list-style:none}
.pp .steps li{display:flex;align-items:center}
.pp .steps .st{display:flex;flex-direction:column;align-items:center;gap:4px;background:none;border:0;padding:0;cursor:pointer;font:inherit}
.pp .steps .st:focus-visible .dot{outline:2px solid #4B5244;outline-offset:2px}
.pp .steps .miss .dot{background:#fff;border-color:#C0392B;color:#C0392B}
.pp .steps .dot{width:34px;height:34px;border-radius:50%;background:#d4d4d4;border:2px solid #d4d4d4;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:#888;transition:all .2s}
.pp .steps .on .dot,.pp .steps .done .dot{background:#4B5244;border-color:#4B5244;color:#fff}
.pp .steps .lb{font-size:10px;color:#999;white-space:nowrap}.pp .steps .on .lb{color:#4B5244;font-weight:700}.pp .steps .done .lb{color:#4B5244}
.pp .steps .cn{width:26px;height:2px;background:#d4d4d4;margin-bottom:16px;transition:background-color .3s}.pp .steps .cn.done{background:#4B5244}
@media(max-width:600px){.pp .steps .lb{display:none}.pp .steps .cn{width:14px;margin-bottom:0}}
.pp .card{background:#F0EDEA;border:1px solid #F9F7F5;border-radius:8px;padding:20px 20px}
.pp .head{text-align:center;margin-bottom:16px}
.pp .head h2{font-family:"Instrument Serif",Georgia,serif;font-weight:400;font-size:clamp(1.55rem,5vw,1.875rem);color:#4B5244;margin:0 0 6px;line-height:1.2}
.pp .head p{font-size:13px;color:#8C7D6E;margin:0}.pp .head .reqnote{font-size:11px;color:#aaa;margin-top:6px}
.pp .sec{background:#F9F7F5;border:1px solid #F9F7F5;border-radius:8px;padding:16px 18px;display:flex;flex-direction:column;gap:12px;margin-bottom:12px}
.pp .sec > .t{font-family:"Instrument Serif",Georgia,serif;font-size:17px;margin:0;line-height:1.3}
.pp .f{display:flex;flex-direction:column}
.pp label.l{font-family:"Instrument Serif",Georgia,serif;font-size:15px;font-weight:400;display:block;margin-bottom:6px;line-height:1.3}
.pp .req{color:#C0392B;margin-left:2px}
.pp .hint{font-size:12px;color:#8C7D6E;margin:-2px 0 6px;display:block}
.pp input[type=text],.pp input[type=email],.pp input[type=url],.pp input[type=tel],.pp input[type=search],.pp input[type=number],.pp select,.pp textarea{font:14px/1.5 "Open Sans",sans-serif;color:#121212;background:#fff;border:1px solid #121212;border-radius:8px;padding:11px 16px;outline:none;width:100%;box-sizing:border-box;height:48px}
.pp select{appearance:none;-webkit-appearance:none;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%238C7D6E' stroke-width='2'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 14px center;padding-right:38px;cursor:pointer}
.pp textarea{height:auto;min-height:96px;resize:vertical;line-height:1.6}
.pp input:focus,.pp select:focus,.pp textarea:focus{border-color:#4B5244;box-shadow:0 0 0 2px rgba(75,82,68,.15)}
.pp .count{font-size:11px;color:#8C7D6E;text-align:right;margin:3px 0 0}
.pp .err{font-size:12px;color:#C0392B;margin:8px 0 0;min-height:1em}
.pp .ok{font-size:12.5px;color:#4B5244;margin:8px 0 0}
.pp .nav{display:flex;justify-content:space-between;align-items:center;margin-top:20px;padding-top:16px;border-top:1px solid #E8E2DC;gap:10px}
.pp [data-screen=form] .nav{position:sticky;bottom:0;z-index:4;background:#F0EDEA;margin:16px -20px -20px;padding:12px 20px;border-radius:0 0 8px 8px;box-shadow:0 -4px 12px rgba(18,18,18,.06)}
.pp .missing{background:#FDF1EF;border:1px solid #E8B4AC;border-radius:8px;padding:12px 16px;margin-bottom:12px;font-size:13px}
.pp .missing p{margin:0 0 8px;font-weight:600;color:#C0392B}.pp .missing ul{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:6px}
.pp .missing li{display:flex;justify-content:space-between;gap:10px;align-items:center}
.pp [data-step-missing] ul{list-style:disc;padding-left:18px;display:block}.pp [data-step-missing] li{display:list-item;margin:2px 0}
.pp .f.bad input,.pp .f.bad select,.pp .f.bad textarea{border-color:#C0392B}.pp .photos.bad .slot:first-child{border-color:#C0392B}
.pp .missing button{background:none;border:0;padding:0;font:600 12.5px "Open Sans",sans-serif;color:#4B5244;text-decoration:underline;cursor:pointer;white-space:nowrap}
.pp .bk{font:600 13px "Open Sans",sans-serif;color:#555;background:transparent;border:1px solid #ccc;border-radius:999px;padding:0 28px;height:40px;cursor:pointer;display:inline-flex;align-items:center;gap:5px}
.pp .go{font:600 13px "Open Sans",sans-serif;color:#fff;background:#4B5244;border:none;border-radius:999px;padding:0 32px;height:40px;cursor:pointer;display:inline-flex;align-items:center;gap:5px;text-decoration:none}
.pp .go:disabled,.pp .bk:disabled{opacity:.55;cursor:not-allowed}
.pp .out{font:600 13px "Open Sans",sans-serif;color:#4B5244;background:#fff;border:1px solid #4B5244;border-radius:999px;padding:0 24px;height:40px;cursor:pointer;display:inline-flex;align-items:center;gap:5px;text-decoration:none}
.pp .lnk{background:none;border:0;padding:4px 0;font:600 13px "Open Sans",sans-serif;color:#4B5244;border-bottom:1px solid #4B5244;cursor:pointer}
.pp .pill{display:inline-flex;align-items:center;gap:6px;background:#4B5244;color:#fff;border-radius:999px;padding:5px 8px 5px 14px;font-size:12px}
.pp .pill button{background:none;border:0;color:#fff;font-size:15px;line-height:1;cursor:pointer;padding:0 4px}
.pp .pills{display:flex;flex-wrap:wrap;gap:8px}
.pp .two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}@media(max-width:520px){.pp .two{grid-template-columns:1fr}}
.pp .rng{display:grid;grid-template-columns:1fr auto 1fr;gap:8px;align-items:center}.pp .rng span{font-size:12px;color:#8C7D6E}
.pp .chips{display:flex;flex-wrap:wrap;gap:8px}
.pp .chip{font:600 12.5px "Open Sans",sans-serif;border:1px solid #D9CDBF;background:#fff;color:#121212;border-radius:999px;padding:7px 14px;cursor:pointer}
.pp .chip[aria-pressed=true]{background:#4B5244;border-color:#4B5244;color:#fff}
.pp .pk{background:#fff;border:1px solid #E8E2DC;border-radius:8px;padding:28px 12px 12px;display:flex;flex-direction:column;gap:8px;position:relative}
.pp .pk .two{gap:8px}.pp .pk textarea{min-height:64px}
.pp .pk .rm{position:absolute;top:6px;right:8px;background:none;border:0;font-size:18px;color:#8C7D6E;cursor:pointer;line-height:1}
.pp .pk-list{display:flex;flex-direction:column;gap:10px}.pp .pk-list:empty{display:none}
.pp button.link{align-self:flex-start;background:none;border:0;padding:0;font:600 13px "Open Sans",sans-serif;color:#4B5244;text-decoration:underline;cursor:pointer}
.pp .check{display:flex;gap:10px;align-items:flex-start;font-size:13px;line-height:1.6;cursor:pointer}
.pp .check input{width:18px;height:18px;margin-top:2px;accent-color:#4B5244;flex:0 0 auto}
/* first page: compact, so the search and "Add My Business" show without scrolling */
.pp .wel{text-align:center;padding:28px 20px 40px}
.pp .wel .star{width:44px;height:44px;object-fit:contain;display:block;margin:0 auto 10px}
.pp .wel h1{font-family:"Instrument Serif",Georgia,serif;font-weight:400;font-size:clamp(2rem,6vw,2.6rem);margin:0 0 6px;line-height:1.1}
.pp .wel .lead{font-size:14px;color:#8C7D6E;line-height:1.6;max-width:380px;margin:0 auto 18px}
.pp .wel ol{display:flex;flex-direction:column;gap:8px;max-width:380px;margin:0 auto 24px;padding:0;list-style:none;text-align:left}
.pp .wel ol > li{display:flex;align-items:center;gap:16px;background:#A9BDC4;border-radius:8px;padding:10px 18px}
.pp .wel ol > li b{font-family:"Instrument Serif",Georgia,serif;font-weight:400;font-size:20px;color:#fff;flex:0 0 auto;min-width:22px}
.pp .wel ol > li span{font-size:14px;color:#fff;line-height:1.4}
.pp .wel .find{max-width:380px;margin:0 auto;text-align:left}
.pp .wel .find h2{font-size:24px;margin:0;text-align:center;line-height:1.2}
.pp .wel .find .sub{font-size:13px;color:#8C7D6E;text-align:center;margin:0 0 10px}
.pp .wel .find input{height:44px}
.pp .wel .newline{font-size:13.5px;color:#121212;text-align:center;margin:10px 0 0}
.pp .wel .err:empty{display:none}
.pp .wel .results:empty{display:none}
@media(max-width:480px){.pp .wel{padding:20px 16px 32px}.pp .wel ol > li{padding:9px 14px}.pp .wel ol > li span{font-size:13.5px}}
/* search results */
.pp .results{list-style:none;margin:8px 0 0;padding:0;display:flex;flex-direction:column;gap:8px;text-align:left}
.pp .res{display:flex;gap:12px;align-items:stretch;background:#fff;border:1px solid #E8E2DC;border-radius:8px;padding:10px}
.pp .res img,.pp .res .ni{flex:0 0 104px;width:104px;height:auto;min-height:78px;align-self:stretch;object-fit:cover;border-radius:6px;background:#F0EDE8}
.pp .res .tx{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center}
.pp .res .n{font-weight:600;font-size:14px;line-height:1.3}.pp .res .m{font-size:12px;color:#8C7D6E;margin-top:1px}
.pp .res .go{height:30px;padding:0 14px;font-size:12px;align-self:flex-start;margin-top:6px}
.pp .dup{background:#FFF8E7;border:1px solid #F0D080;border-radius:8px;padding:12px 16px;font-size:13px}
.pp .note{background:#F9F7F5;border:1px solid #E8E2DC;border-radius:8px;padding:12px 16px;font-size:13px;margin-bottom:16px}
.pp .code{font-size:24px;letter-spacing:8px;text-align:center;max-width:240px;margin:0 auto}
/* photos */
.pp .photos{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
@media(max-width:520px){.pp .photos{grid-template-columns:1fr}}
.pp .slot{display:flex;flex-direction:column;gap:6px}
.pp .slot .pic{position:relative;aspect-ratio:3/2;border-radius:8px;overflow:hidden;background:#F0EDE8;border:2px dashed #d4d4d4;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:10px;cursor:pointer;font-size:12px;color:#8C7D6E}
.pp .slot .pic.has{border:1px solid #E8E2DC;padding:0;cursor:default}
.pp .slot .pic img{width:100%;height:100%;object-fit:cover;display:block}
.pp .slot .pic b{font-size:13px;color:#121212;margin:6px 0 2px}
.pp .slot .x{position:absolute;top:6px;right:6px;width:26px;height:26px;border-radius:50%;background:rgba(0,0,0,.55);border:0;color:#fff;font-size:15px;line-height:1;cursor:pointer}
.pp .slot .acts{display:flex;gap:12px;font-size:12px}.pp .slot .acts button{background:none;border:0;padding:0;color:#4B5244;font:600 12px "Open Sans",sans-serif;text-decoration:underline;cursor:pointer}
.pp .slot .cap{font-family:"Instrument Serif",Georgia,serif;font-size:15px}
.pp .slot .warn{font-size:12px;color:#7A6000}
/* review */
.pp dl.sum{display:grid;grid-template-columns:150px 1fr;gap:10px 14px;margin:0;font-size:13.5px}
.pp dl.sum dt{font-family:"Instrument Serif",Georgia,serif;font-size:15px}.pp dl.sum dd{margin:0;white-space:pre-line;word-break:break-word}
.pp dl.sum img{width:72px;height:48px;object-fit:cover;border-radius:8px;display:inline-block;margin:0 6px 6px 0}
@media(max-width:520px){.pp dl.sum{grid-template-columns:1fr;gap:2px}.pp dl.sum dd{margin-bottom:8px}}
/* confirmation */
.pp .conf{text-align:center;padding:20px 0 32px}
.pp .conf .ic{display:flex;align-items:center;justify-content:center;gap:14px;margin-bottom:28px}
.pp .conf .ic img{width:26px;height:26px}.pp .conf .ic img.t{opacity:.85}
.pp .conf .ic span{width:68px;height:68px;border-radius:50%;background:#4B5244;display:flex;align-items:center;justify-content:center}
.pp .conf h2{font-family:"Instrument Serif",Georgia,serif;font-weight:400;font-size:clamp(1.6rem,5vw,2rem);margin:0 0 12px;line-height:1.2}
.pp .conf > p{font-size:14px;color:#8C7D6E;line-height:1.75;max-width:380px;margin:0 auto 32px}.pp .conf p strong{color:#121212}
.pp .conf .next{background:#fff;border:1px solid #E8E2DC;border-radius:8px;padding:20px 24px;max-width:380px;margin:0 auto 28px;text-align:left}
.pp .conf .badge{background:#fff;border:1px solid #E8E2DC;border-radius:8px;padding:20px 24px;max-width:380px;margin:0 auto 28px;text-align:left}
.pp .conf .badge h3{font-family:"Instrument Serif",Georgia,serif;font-weight:400;font-size:17px;margin:0 0 4px}.pp .conf .badge p{font-size:13px;color:#8C7D6E;margin:0 0 12px}
.pp .conf .badge .bprev{padding:14px;background:#F9F7F5;border-radius:8px;margin-bottom:10px}
.pp .conf .badge textarea{width:100%;box-sizing:border-box;font:12px/1.5 ui-monospace,Menlo,Consolas,monospace;border:1px solid #D9CDBF;border-radius:8px;padding:8px;background:#fff;color:#121212;resize:none;margin-bottom:10px}
.pp .conf .next h3{font-family:"Instrument Serif",Georgia,serif;font-weight:400;font-size:17px;margin:0 0 14px}
.pp .conf .next div{display:flex;gap:12px;margin-bottom:12px;align-items:flex-start}
.pp .conf .next i{width:22px;height:22px;border-radius:50%;background:#4B5244;color:#fff;font:700 11px "Open Sans",sans-serif;font-style:normal;display:flex;align-items:center;justify-content:center;flex:0 0 auto;margin-top:1px}
.pp .conf .next p{font-size:13.5px;margin:0;line-height:1.55}
.pp .conf .acts{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-bottom:18px}
.pp .conf .small{font-size:12px;color:#8C7D6E}
`;

const fld = (id, label, input, { req = false, hint = "" } = {}) =>
  `<div class="f"><label class="l" for="${id}">${label}${req ? REQ : ""}</label>${hint ? `<span class="hint">${hint}</span>` : ""}${input}</div>`;
const head = (title, sub, reqNote = false) =>
  `<div class="head"><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ""}${reqNote ? `<p class="reqnote">Fields marked <span class="req" style="margin:0">*</span> are required</p>` : ""}</div>`;

export function portalPage({ edit = false } = {}) {
  const config = {
    api: API_BASE, site: SITE, app: APP, profileBase: `${APP}/vendor-profile?s=`,
    algoliaApp: CONFIG.algoliaAppId, algoliaKey: CONFIG.algoliaKey, algoliaIndex: CONFIG.algoliaIndex,
    edit, badge: badgeSnippet("__SLUG__", "light"),
  };
  const body = `${vendorTopBar("Partner Portal", "/list-your-business")}<div class="pp" id="portal">
<noscript><p style="padding:40px 20px;text-align:center">The Partner Portal needs JavaScript. Please turn it on, or email us and we will help.</p></noscript>

<div class="prog" data-prog hidden><div class="bar"><i data-prog-bar></i></div><div class="cnt" data-prog-text></div><ol class="steps" data-steps></ol></div>

<section data-screen="start" hidden><div class="wel">
<img class="star" src="${STAR_SAGE}" alt="">
<h1>List Your Business</h1>
<p class="lead">Couples use MyPlanning.ai to plan their wedding and find vendors.</p>
<ol><li><b>01</b><span>Free to list</span></li><li><b>02</b><span>No paid placement and no fees per lead</span></li><li><b>03</b><span>Couples contact you directly</span></li></ol>
<div class="find">
<p class="sub">Your business may already be here. Find it to make it yours.</p>
<input type="search" id="q" data-q autocomplete="organization" maxlength="120" placeholder="Start typing your business name" aria-label="Business name">
<ul class="results" data-results></ul>
<p class="err" data-msg-start role="status" aria-live="polite"></p>
<p class="newline">Not listed yet? <button type="button" class="lnk" data-go-new>Add My Business</button></p>
</div>
</div></section>

<div class="col" data-col hidden>

<section data-screen="claim" hidden><div class="card">
<div class="head"><h2 data-claim-title>Confirm it's you</h2><p>To keep listings safe, we send a 6-digit code to the email address on the listing.</p></div>
<div class="note" data-claim-requested hidden>Someone has already asked to manage this listing. If that was you, our team will be in touch. You can still confirm with a code below.</div>
<div class="sec" data-route-file hidden><p class="t">Email on this listing</p><p style="font-size:13.5px;margin:-6px 0 0">We'll send the code to <strong data-masked></strong>.</p>
<div><button type="button" class="go" data-send-file>Email My Code ${CHEV}</button></div></div>
<div class="sec" data-route-none hidden><p style="font-size:13.5px;margin:0">There's no email address on this listing yet. Give us yours below and our team will add it.</p></div>
<p style="text-align:center;margin:8px 0 0"><button type="button" class="lnk" data-go-request>I don't use this email any more</button></p>
<p class="err" data-msg-claim role="status" aria-live="polite" style="text-align:center"></p>
<div class="nav"><button type="button" class="bk" data-back-start>${CHEV_L} Back</button><span></span></div>
</div></section>

<section data-screen="request" hidden><div class="card">
${head("Update the email on this listing", "Tell us the email address you use now. Our team confirms with the business, updates the listing, and then emails you there so you can make changes.", true)}
<div class="sec">
${fld("rq-name", "Your Name", `<input type="text" id="rq-name" data-rq-name autocomplete="name" maxlength="80">`, { req: true })}
${fld("rq-email", "Correct Email Address", `<input type="email" id="rq-email" data-rq-email autocomplete="email">`, { req: true, hint: "This replaces the email on the listing, where couples' inquiries go too." })}
${fld("rq-note", "Anything We Should Know", `<textarea id="rq-note" data-rq-note maxlength="500" placeholder="For example, your role at the business."></textarea>`, { hint: "Optional" })}
<p class="err" data-msg-request role="status" aria-live="polite"></p>
</div>
<div class="nav"><button type="button" class="bk" data-back-claim>${CHEV_L} Back</button><button type="button" class="go" data-rq-send>Send Request ${CHEV}</button></div>
</div></section>

<section data-screen="newmail" hidden><div class="card">
${head("Add your business", "First, confirm your email address.<br>We'll send your edit link there and let you know when your listing is live.")}
<div class="sec">
${fld("nm-email", "Your Email Address", `<input type="email" id="nm-email" data-nm-email autocomplete="email">`, { req: true })}
<p class="err" data-msg-newmail role="status" aria-live="polite"></p>
</div>
<div class="nav"><button type="button" class="bk" data-back-start>${CHEV_L} Back</button><button type="button" class="go" data-nm-send>Email My Code ${CHEV}</button></div>
</div></section>

<section data-screen="code" hidden><div class="card">
<div class="head"><h2>Enter your code</h2><p>We sent a 6-digit code to <strong data-code-to></strong>. It works for 10 minutes. Check your spam folder if it hasn't arrived.</p></div>
<div class="sec">
<input type="text" class="code" data-code inputmode="numeric" autocomplete="one-time-code" maxlength="6" aria-label="6-digit code">
<p class="err" data-msg-code role="status" aria-live="polite" style="text-align:center"></p>
<p style="text-align:center;margin:0"><button type="button" class="lnk" data-resend>Send a New Code</button></p>
</div>
<div class="nav"><button type="button" class="bk" data-code-back>${CHEV_L} Back</button><button type="button" class="go" data-verify>Confirm ${CHEV}</button></div>
</div></section>

<section data-screen="requested" hidden><div class="conf">
<div class="ic"><img class="t" src="${STAR_TEAL}" alt=""><span>${CHECK}</span><img src="${STAR_SAGE}" alt=""></div>
<h2>Request sent!</h2>
<p>Thank you. We've sent a confirmation to <strong data-requested-to></strong>. Our team will confirm with the business and update the email, usually within <strong>1 business day</strong>. Then we'll email you a link to update your listing.</p>
<div class="acts"><a class="lnk" href="${APP}/vendors">Back to browse vendors</a></div>
</div></section>

<section data-screen="form" hidden><div class="card">
<div class="note" data-form-note hidden></div>
<div class="missing" data-step-missing hidden role="status" aria-live="polite"></div>

<div data-step="1">
${head("Business info", "Tell couples who you are.", true)}
<div class="sec">
${fld("f-name", "Business Name", `<input type="text" id="f-name" data-v="name" maxlength="120" autocomplete="organization">`, { req: true })}
<div class="dup" data-dup hidden></div>
${fld("f-cat", "Category", `<select id="f-cat" data-v="category_id"></select>`, { req: true })}
</div>
<div class="sec"><p class="t">About your business</p>
${fld("f-desc", "Description", `<textarea id="f-desc" data-v="description" maxlength="3000" placeholder="What you do, your style, and what couples can expect working with you."></textarea><p class="count" data-desc-count></p>`, { req: true })}
${fld("f-hl", "What Makes You Special", `<input type="text" id="f-hl" data-v="highlight" maxlength="200">`, { hint: "Optional. One sentence." })}
${fld("f-year", "Year Established", `<input type="number" id="f-year" data-x="year_est" min="1850" max="2100" step="1" inputmode="numeric" placeholder="For example, 2015">`, { hint: "Optional" })}
</div>
</div>

<div data-step="2" hidden>
${head("Location", "Where you're based, and where else you take weddings.", true)}
<div class="sec"><p class="t">Home market</p>
${fld("f-metro", "Market", `<select id="f-metro" data-metro></select>`, { req: true })}
${fld("f-city", "City", `<select id="f-city" data-city></select>`, { req: true })}
<label class="check"><input type="checkbox" data-unlisted><span>My market isn't listed</span></label>
<div data-unlisted-box hidden>${fld("f-mkt", "Your City and State", `<input type="text" id="f-mkt" data-v="market_note" maxlength="120" placeholder="For example, Boise, ID">`, { req: true, hint: "Our team will add your market when we review your listing." })}</div>
</div>
<div class="sec"><p class="t">Also serves</p>
${fld("f-serves", "Other Cities", `<select id="f-serves" data-serves-pick><option value="">Choose a city</option></select>`, { hint: `Optional, up to <span data-serves-max>5</span>. Couples browsing these cities will see you, marked "Also serves".` })}
<div class="pills" data-serves-chips></div>
</div>
</div>

<div data-step="3" hidden>
${head("Portfolio", "Up to 4 photos of your work. The first is your cover photo.", true)}
<div class="sec">
<div class="photos" data-photos></div>
<span class="hint" style="margin:0">A landscape (wide) cover photo shows best. We resize large photos before they're sent. JPEG, PNG or WebP.</span>
<p class="err" data-msg-photos role="status" aria-live="polite"></p>
</div>
</div>

<div data-step="4" hidden>
${head("Pricing", "Help couples see whether you fit their budget. Everything here is optional.")}
<div class="sec"><p class="t">Your prices</p>
${fld("f-price", "Starting Price", `<input type="number" id="f-price" data-v="starting_price" min="0" step="1" inputmode="numeric" placeholder="For example, 2500">`, { hint: "In US dollars. The lowest price a couple would typically pay you for a wedding. Leave it empty to show \"Price on request\"." })}
<div class="two">
${fld("f-basis", "Priced", `<select id="f-basis" data-x="basis"></select>`)}
${fld("f-typical", "Most Couples Spend", `<input type="number" id="f-typical" data-x="typical" min="0" step="1" inputmode="numeric" placeholder="For example, 4000">`)}
</div>
</div>
<div data-cat-fields></div>
<div class="sec"><p class="t">Packages</p>
<span class="hint" style="margin:-6px 0 0">Up to 3. Name them the way you do.</span>
<div class="pk-list" data-packages></div>
<button type="button" class="link" data-add-package>+ Add a Package</button>
${fld("f-sheet", "Price Sheet Link", `<input type="url" id="f-sheet" data-x="price_sheet" placeholder="https://" maxlength="300">`, { hint: "A page or PDF with your full pricing." })}
</div>
</div>

<div data-step="5" hidden>
${head("Contact", "How couples reach you. Inquiries go straight to you.", true)}
<div class="sec">
${fld("f-email", "Inquiry Email", `<input type="email" id="f-email" data-v="contact_email" autocomplete="email">`, { req: true, hint: "Changing it on a live listing is checked by our team first." })}
${fld("f-phone", "Phone", `<input type="tel" id="f-phone" data-v="contact_number" autocomplete="tel" maxlength="30">`, { hint: "Optional" })}
</div>
<div class="sec"><p class="t">Online</p>
${fld("f-web", "Website", `<input type="url" id="f-web" data-v="website" placeholder="https://" maxlength="300">`, { hint: "Optional" })}
${fld("f-book", "Booking Link", `<input type="url" id="f-book" data-x="booking_link" placeholder="https://" maxlength="300">`, { hint: "Optional. Calendly, HoneyBook, Dubsado or your own booking page." })}
${fld("f-social", "Instagram or Other Social Page", `<input type="url" id="f-social" data-v="social_media" placeholder="https://instagram.com/yourbusiness" maxlength="300">`, { hint: "Optional" })}
</div>
</div>

<div data-step="6" hidden>
${head("Review", "Check your details before you submit.", true)}
<div class="missing" data-missing hidden></div>
<div class="sec"><dl class="sum" data-summary></dl></div>
<div class="sec"><p class="t">Vendor standards</p>
<label class="check"><input type="checkbox" data-agree><span>I agree to the MyPlanning.ai <a href="${APP}/terms-of-use" target="_blank" rel="noopener" style="color:#4B5244">Terms of Use</a>. I confirm that I represent this business, that the details and pricing I've entered are current, and that I have the right to use these photos.${REQ}</span></label>
</div>
</div>

<p class="err" data-msg-form role="status" aria-live="polite"></p>
<div class="nav"><button type="button" class="bk" data-prev>${CHEV_L} Back</button><span data-prev-spacer></span><button type="button" class="go" data-next>Continue ${CHEV}</button></div>
</div></section>

<section data-screen="done" hidden><div class="conf">
<div class="ic"><img class="t" src="${STAR_TEAL}" alt=""><span>${CHECK}</span><img src="${STAR_SAGE}" alt=""></div>
<h2 data-done-title>Profile submitted</h2>
<p data-done-text></p>
<div class="next"><h3>What happens next</h3>
<div><i>1</i><p>Our team reviews your listing for quality and completeness</p></div>
<div><i>2</i><p>We may reach out if we need additional information</p></div>
<div><i>3</i><p data-next-3>Once approved, your listing goes live on MyPlanning.ai</p></div>
<div><i>4</i><p>Couples start discovering and contacting you directly</p></div></div>
<div class="badge" data-done-badge hidden><h3>Add the badge to your website</h3>
<p>It links couples straight to your MyPlanning.ai listing.</p>
<div class="bprev" data-badge-prev></div>
<textarea readonly rows="3" data-badge-code aria-label="Badge code"></textarea>
<button type="button" class="out" data-badge-copy>Copy Code</button></div>
<div class="acts"><a class="go" data-done-profile hidden target="_blank" rel="noopener">View My Current Profile</a><button type="button" class="out" data-done-edit>Make More Changes</button></div>
<p class="small">We've also emailed you a private link, so you can come back and make changes later.</p>
</div></section>
</div>
</div>${footer()}
<script type="application/json" id="portal-config">${inlineJson(config)}</script>
<script>${CLIENT}</script>`;
  return page({
    title: edit ? "Edit Your Listing | MyPlanning.ai" : "List Your Business | MyPlanning.ai Partner Portal",
    description: "List your wedding business on MyPlanning.ai for free. Couples contact you directly.",
    canonical: edit ? "" : `${SITE}/list-your-business`,
    robots: edit ? "noindex, nofollow" : "",
    css: PROFILE_CSS + PORTAL_CSS, body,
  });
}
