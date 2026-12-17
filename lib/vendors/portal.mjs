// The Partner Portal on vendors.myplanning.ai/list-your-business.
//
// One page, several screens, driven by portal-client.js in the browser:
//   start    "Your business may already be here": search, or add a new one
//   claim    confirm it is you: a code to the email on file, or to an address
//            at the business's own website domain, or ask our team
//   code     enter the 6-digit code
//   request  "I don't use this email any more": name, new email, note
//   newmail  a new business confirms its email first
//   form     six steps: Business, Location, Photos, Pricing, Contact, Review
//   done     what happens next
// /list-your-business/edit#t=<token> opens straight into the form. The token
// is in the part after #, so it never reaches a server log.
import fs from "node:fs";
import { CONFIG } from "./data.mjs";
import { page, esc, inlineJson, topBar, footer, PROFILE_CSS, SITE, APP } from "./render.mjs";

const CLIENT = fs.readFileSync(new URL("./portal-client.js", import.meta.url), "utf8").replace(/<\/script/gi, "<\\/script");
const API_BASE = (process.env.PARTNER_API_BASE || "https://wedding-recommender.onrender.com").replace(/\/+$/, "");

const PORTAL_CSS = `
.pp{max-width:760px}
.pp h1{font-size:clamp(30px,5vw,40px);line-height:1.1;margin:0 0 8px}
.pp h2{font-size:24px;margin:0 0 6px}
.pp .lead{font-size:15px;margin:0 0 18px;color:#3d3a35}
.pp .why{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:0 0 22px;padding:0;list-style:none}
.pp .why li{background:#F0EDE8;border:1px solid #D9CDBF;border-radius:4px;padding:12px;font-size:13.5px;line-height:1.45}
.pp .why b{display:block;font-family:"Instrument Serif",Georgia,serif;font-weight:400;font-size:19px;margin-bottom:2px}
@media(max-width:640px){.pp .why{grid-template-columns:1fr}}
.pp label.f{display:block;font-family:"Instrument Serif",Georgia,serif;font-size:18px;margin:14px 0 4px}
.pp label.f small{font-family:"Open Sans",sans-serif;font-size:12px;color:#6E6152;margin-left:6px}
.pp input[type=text],.pp input[type=email],.pp input[type=url],.pp input[type=tel],.pp input[type=search],.pp input[type=number],.pp select,.pp textarea{width:100%;min-height:44px;border:1px solid #8C7D6E;border-radius:4px;padding:9px 12px;font:15px "Open Sans",system-ui,sans-serif;background:#fff;color:#121212}
.pp textarea{min-height:150px;resize:vertical;line-height:1.5}
.pp input:focus,.pp select:focus,.pp textarea:focus{outline:2px solid #4B5244;outline-offset:1px}
.pp .hint{font-size:12.5px;color:#6E6152;margin:4px 0 0}
.pp .row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.pp .row > *{flex:1 1 200px}
.pp .acts{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:20px}
.pp .btn{border-radius:999px;font-family:"Open Sans",system-ui,sans-serif}
.pp button,.pp select{font-family:"Open Sans",system-ui,sans-serif}
.pp .btn:disabled{opacity:.55;cursor:not-allowed}
.pp .link{background:none;border:0;padding:6px 0;font:13.5px "Open Sans",sans-serif;color:#4B5244;text-decoration:underline;cursor:pointer}
.pp .msg{font-size:14px;min-height:1.3em;margin:12px 0 0}.pp .msg.err{color:#9B2C1F}.pp .msg.ok{color:#2F5D2A}
.pp .results{list-style:none;margin:12px 0 0;padding:0;display:grid;gap:8px}
.pp .res{display:flex;gap:12px;align-items:center;background:#fff;border:1px solid #D9CDBF;border-radius:4px;padding:10px}
.pp .res img,.pp .res .ni{flex:0 0 72px;width:72px;height:54px;object-fit:cover;border-radius:4px;background:#D9CDBF}
.pp .res .t{flex:1;min-width:0}.pp .res .n{font-weight:600}.pp .res .l{font-size:12.5px;color:#6E6152}
.pp .res .btn{min-height:38px;padding:0 16px;font-size:13px}
.pp .box{background:#fff;border:1px solid #D9CDBF;border-radius:4px;padding:16px;margin:12px 0}
.pp .new{margin-top:22px;padding-top:18px;border-top:1px solid #D9CDBF}
.pp .code{font-size:26px;letter-spacing:8px;text-align:center;max-width:240px}
.pp .steps{display:flex;gap:6px;list-style:none;margin:0 0 18px;padding:0;flex-wrap:wrap}
.pp .steps li{flex:1 1 90px;font-size:12px;font-weight:600;color:#6E6152;border-top:3px solid #D9CDBF;padding-top:6px}
.pp .steps li.on{color:#121212;border-color:#4B5244}.pp .steps li.done{color:#4B5244;border-color:#A9BDC4}
.pp .chips{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 0}
.pp .chip{display:inline-flex;align-items:center;gap:6px;background:#F0EDE8;border:1px solid #D9CDBF;border-radius:999px;padding:4px 6px 4px 12px;font-size:13px}
.pp .chip button{border:0;background:none;font-size:16px;line-height:1;cursor:pointer;color:#6E6152;padding:2px 6px}
.pp .photos{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
@media(max-width:520px){.pp .photos{grid-template-columns:1fr}}
.pp .slot{border:1px dashed #8C7D6E;border-radius:4px;background:#fff;padding:8px}
.pp .slot .pic{aspect-ratio:3/2;background:#F0EDE8;border-radius:4px;overflow:hidden;display:flex;align-items:center;justify-content:center;font-size:12.5px;color:#6E6152;text-align:center;padding:6px}
.pp .slot .pic img{width:100%;height:100%;object-fit:cover}
.pp .slot .cap{font-size:12.5px;font-weight:600;margin:6px 0 4px}
.pp .slot .sacts{display:flex;gap:10px;flex-wrap:wrap}
.pp .slot .warn{font-size:12px;color:#9B2C1F;margin-top:4px}
.pp .kbtn{min-height:34px;padding:0 14px;border-radius:999px;border:1px solid #4B5244;background:#fff;color:#121212;font:600 12.5px "Open Sans",sans-serif;cursor:pointer}
.pp .note{background:#F0EDE8;border:1px solid #D9CDBF;border-radius:4px;padding:12px 14px;font-size:13.5px;margin:0 0 14px}
.pp dl.sum{display:grid;grid-template-columns:170px 1fr;gap:8px 14px;margin:0;font-size:14px}
.pp dl.sum dt{font-family:"Instrument Serif",Georgia,serif;font-size:17px}.pp dl.sum dd{margin:0;white-space:pre-line;word-break:break-word}
.pp dl.sum img{width:84px;height:56px;object-fit:cover;border-radius:4px;display:inline-block;margin:0 6px 6px 0}
@media(max-width:520px){.pp dl.sum{grid-template-columns:1fr}.pp dl.sum dd{margin-bottom:6px}}
.pp .agree{display:flex;gap:10px;align-items:flex-start;font-size:14px;margin:18px 0 0}
.pp .agree input{width:20px;height:20px;margin-top:2px;accent-color:#4B5244;flex:0 0 auto}
.pp .dup{background:#FFF8EC;border:1px solid #D9CDBF;border-radius:4px;padding:12px;margin:12px 0}
.pp [hidden]{display:none!important}
`;

export function portalPage({ edit = false } = {}) {
  const config = {
    api: API_BASE, site: SITE, app: APP, profileBase: `${APP}/vendor-profile?s=`,
    terms: `${APP}/terms-of-use`, privacy: `${APP}/privacy-policy`,
    algoliaApp: CONFIG.algoliaAppId, algoliaKey: CONFIG.algoliaKey, algoliaIndex: CONFIG.algoliaIndex,
    edit,
  };
  const body = `${topBar()}<main class="wrap"><div class="card pp" id="portal">
<noscript><p>The Partner Portal needs JavaScript. Please turn it on, or email us and we will help.</p></noscript>

<section data-screen="start">
<h1 class="serif">List Your Business on MyPlanning.ai</h1>
<p class="lead">Couples use MyPlanning.ai to plan their wedding and find vendors. Your business may already be here: find it and make it yours, or add it in a few minutes.</p>
<ul class="why">
<li><b>Free to List</b>Your listing costs nothing.</li>
<li><b>No Paid Placement</b>No one can pay to appear above you, and there are no fees per lead.</li>
<li><b>Couples Reach You Directly</b>Inquiries go straight to your email and phone.</li>
</ul>
<h2 class="serif">Find Your Business</h2>
<div class="row"><input type="search" data-q placeholder="Business name" aria-label="Business name" autocomplete="organization" maxlength="120"></div>
<ul class="results" data-results></ul>
<p class="msg" data-msg-start role="status" aria-live="polite"></p>
<div class="new"><h2 class="serif">Not Listed Yet?</h2><p class="lead" style="margin-bottom:10px">Add your business. We confirm your email first, then you fill in a short form.</p>
<button type="button" class="btn out" data-go-new>Add My Business</button></div>
</section>

<section data-screen="claim" hidden>
<h1 class="serif" data-claim-title>Confirm It's You</h1>
<p class="lead">To keep listings safe, we send a 6-digit code to an email address the business controls.</p>
<div class="note" data-claim-requested hidden>Someone has already asked to manage this listing. If that was you, our team will be in touch. You can still confirm with a code below.</div>
<div class="box" data-route-file hidden><p style="margin:0 0 10px">Send a code to the email address on this listing: <strong data-masked></strong></p>
<button type="button" class="btn solid" data-send-file>Email My Code</button></div>
<div class="box" data-route-domain hidden><p style="margin:0 0 8px">Or use any email address at <strong data-domain></strong>.</p>
<div class="row"><input type="email" data-domain-email placeholder="you@yourbusiness.com" aria-label="Email address at your business's website domain" autocomplete="email"><button type="button" class="btn out" style="flex:0 0 auto" data-send-domain>Email My Code</button></div></div>
<div class="box" data-route-none hidden><p style="margin:0">There's no email address on this listing yet. Ask our team for access below.</p></div>
<p style="margin:14px 0 0"><button type="button" class="link" data-go-request>I don't use this email any more</button></p>
<p class="msg" data-msg-claim role="status" aria-live="polite"></p>
<div class="acts"><button type="button" class="link" data-back-start>Back to Search</button></div>
</section>

<section data-screen="request" hidden>
<h1 class="serif">Ask for Access</h1>
<p class="lead">Tell us who you are and the email address you use now. We confirm that address with a code, then our team checks with the business before giving you access.</p>
<label class="f" for="rq-name">Your Name</label><input type="text" id="rq-name" data-rq-name autocomplete="name" maxlength="80">
<label class="f" for="rq-email">Your Email Address</label><input type="email" id="rq-email" data-rq-email autocomplete="email">
<label class="f" for="rq-note">Anything We Should Know <small>Optional</small></label><textarea id="rq-note" data-rq-note maxlength="500" style="min-height:90px" placeholder="For example, your role at the business."></textarea>
<p class="msg" data-msg-request role="status" aria-live="polite"></p>
<div class="acts"><button type="button" class="btn solid" data-rq-send>Email My Code</button><button type="button" class="link" data-back-claim>Back</button></div>
</section>

<section data-screen="newmail" hidden>
<h1 class="serif">Add Your Business</h1>
<p class="lead">First, confirm your email address. We'll use it to send you your edit link and let you know when your listing is live.</p>
<label class="f" for="nm-email">Your Email Address</label><input type="email" id="nm-email" data-nm-email autocomplete="email">
<p class="msg" data-msg-newmail role="status" aria-live="polite"></p>
<div class="acts"><button type="button" class="btn solid" data-nm-send>Email My Code</button><button type="button" class="link" data-back-start>Back to Search</button></div>
</section>

<section data-screen="code" hidden>
<h1 class="serif">Enter Your Code</h1>
<p class="lead">We sent a 6-digit code to <strong data-code-to></strong>. It works for 10 minutes. Check your spam folder if it hasn't arrived.</p>
<input type="text" class="code" data-code inputmode="numeric" autocomplete="one-time-code" maxlength="6" aria-label="6-digit code">
<p class="msg" data-msg-code role="status" aria-live="polite"></p>
<div class="acts"><button type="button" class="btn solid" data-verify>Confirm</button><button type="button" class="link" data-resend>Send a New Code</button><button type="button" class="link" data-code-back>Back</button></div>
</section>

<section data-screen="requested" hidden>
<h1 class="serif">Request Sent</h1>
<p class="lead">Thank you. Our team will confirm with the business and email you at <strong data-requested-to></strong>, usually within 1 business day.</p>
<div class="acts"><a class="btn out" href="${APP}/vendors">Browse MyPlanning.ai</a></div>
</section>

<section data-screen="form" hidden>
<h1 class="serif" data-form-title>Your Listing</h1>
<div class="note" data-form-note hidden></div>
<ol class="steps" data-steps></ol>

<div data-step="1">
<h2 class="serif">Business</h2>
<label class="f" for="f-name">Business Name</label><input type="text" id="f-name" data-v="name" maxlength="120" autocomplete="organization">
<div class="dup" data-dup hidden></div>
<label class="f" for="f-cat">Category</label><select id="f-cat" data-v="category_id"></select>
<label class="f" for="f-desc">Description</label><textarea id="f-desc" data-v="description" maxlength="3000" placeholder="What you do, your style, and what couples can expect working with you."></textarea>
<p class="hint" data-desc-count></p>
<label class="f" for="f-hl">What Makes You Special <small>Optional, one sentence</small></label><input type="text" id="f-hl" data-v="highlight" maxlength="200">
</div>

<div data-step="2" hidden>
<h2 class="serif">Location</h2>
<label class="f" for="f-metro">Home Market</label><select id="f-metro" data-metro></select>
<label class="f" for="f-city">City</label><select id="f-city" data-city></select>
<p style="margin:10px 0 0"><label class="row" style="gap:8px;font-size:14px;flex-wrap:nowrap"><input type="checkbox" data-unlisted style="width:18px;height:18px;flex:0 0 auto;accent-color:#4B5244"> <span style="flex:1">My market isn't listed</span></label></p>
<div data-unlisted-box hidden><label class="f" for="f-mkt">Your City and State</label><input type="text" id="f-mkt" data-v="market_note" maxlength="120" placeholder="For example, Boise, ID"><p class="hint">Our team will add your market when we review your listing.</p></div>
<label class="f" for="f-serves">Also Serves <small>Optional, up to <span data-serves-max>5</span> other cities</small></label>
<div class="row"><select id="f-serves" data-serves-pick><option value="">Choose a city</option></select></div>
<div class="chips" data-serves-chips></div>
<p class="hint">Couples browsing these cities will see you, marked "Also serves".</p>
</div>

<div data-step="3" hidden>
<h2 class="serif">Photos</h2>
<p class="hint" style="margin:0 0 12px">Add up to 4 photos of your work. The first is your cover photo: a landscape (wide) photo looks best. We resize large photos before they are sent.</p>
<div class="photos" data-photos></div>
<p class="msg" data-msg-photos role="status" aria-live="polite"></p>
</div>

<div data-step="4" hidden>
<h2 class="serif">Pricing</h2>
<label class="f" for="f-price">Starting Price <small>Optional, in US dollars</small></label><input type="number" id="f-price" data-v="starting_price" min="0" step="1" inputmode="numeric" placeholder="For example, 2500">
<p class="hint">The lowest price a couple would typically pay you for a wedding. Leave it empty to show "Price on request".</p>
</div>

<div data-step="5" hidden>
<h2 class="serif">Contact</h2>
<label class="f" for="f-email">Inquiry Email</label><input type="email" id="f-email" data-v="contact_email" autocomplete="email">
<p class="hint">Couples' inquiries go to this address. Changing it on a live listing is checked by our team first.</p>
<label class="f" for="f-phone">Phone <small>Optional</small></label><input type="tel" id="f-phone" data-v="contact_number" autocomplete="tel" maxlength="30">
<label class="f" for="f-web">Website <small>Optional</small></label><input type="url" id="f-web" data-v="website" placeholder="https://" maxlength="300">
<label class="f" for="f-social">Instagram or Other Social Page <small>Optional</small></label><input type="url" id="f-social" data-v="social_media" placeholder="https://instagram.com/yourbusiness" maxlength="300">
</div>

<div data-step="6" hidden>
<h2 class="serif">Review</h2>
<dl class="sum" data-summary></dl>
<label class="agree"><input type="checkbox" data-agree><span>I agree to the MyPlanning.ai <a href="${APP}/terms-of-use" target="_blank" rel="noopener">Terms of Use</a>. I confirm that I represent this business, that the details and pricing I've entered are current, and that I have the right to use these photos.</span></label>
</div>

<p class="msg" data-msg-form role="status" aria-live="polite"></p>
<div class="acts"><button type="button" class="btn out" data-prev>Back</button><button type="button" class="btn solid" data-next>Continue</button></div>
</section>

<section data-screen="done" hidden>
<h1 class="serif" data-done-title>Thank You</h1>
<p class="lead" data-done-text></p>
<div class="acts"><a class="btn solid" data-done-profile hidden target="_blank" rel="noopener">View My Current Profile</a><button type="button" class="btn out" data-done-edit>Make More Changes</button></div>
<p class="hint" style="margin-top:14px">We've also emailed you a private link, so you can come back and make changes later.</p>
</section>
</div></main>${footer()}
<script type="application/json" id="portal-config">${inlineJson(config)}</script>
<script>${CLIENT}</script>`;
  return page({
    title: edit ? "Edit Your Listing | MyPlanning.ai" : "List Your Business | MyPlanning.ai Partner Portal",
    description: "List your wedding business on MyPlanning.ai for free. No paid placement and no fees per lead. Couples contact you directly.",
    canonical: edit ? "" : `${SITE}/list-your-business`,
    robots: edit ? "noindex, nofollow" : "",
    css: PROFILE_CSS + PORTAL_CSS, body,
  });
}
