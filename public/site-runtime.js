/* ============================================================================
   site-runtime.js — shared runtime for all MyPlanning.ai wedding templates
   ============================================================================

   WHY THIS FILE EXISTS
   Every template used to carry its own copy of the RSVP engine, the guest
   lookup, the placeholder screens and the boot logic. Ten copies drifted into
   3–7 different variants per function, which is why RSVP behaved differently
   depending on which template a couple picked. This file is the single
   canonical implementation. Templates now only own their layout + their
   hydrateTemplate() function.

   WHAT A TEMPLATE MUST DO
     1. Before this script:   <script>window.MP_TEMPLATE_ID = 'goldenhour';</script>
     2. Load this script:     <script src="/site-runtime.js"></script>
     3. Define, in its own script tag, a global `hydrateTemplate(d)` and a
        global `SAMPLE_DATA` object (used for editor preview).
   The runtime waits for DOMContentLoaded, so load order between this file and
   the template's own script does not matter.

   WHAT THE RUNTIME OWNS
     - slug / preview / password param parsing
     - boot: sessionStorage handoff from index.html, live fetch, postMessage
       hydration from the editor iframe
     - not_published  -> Coming Soon screen
     - password_required -> password screen WITH a working input
     - Save the Date mode -> its own block (see applySaveTheDate). The old
       per-template `stdHideIds` list is gone: it named the sections to hide
       and went out of date whenever a template's structure changed, which is
       how Modern Minimal ended up announcing over its nav bar with the real
       hero still on the page. Everything top-level is hidden by rule now.
     - Save the Date mode -> dedicated announcement screen (hydrateTemplate is
       never called in this mode)
     - custom font application
     - the entire RSVP engine
     - the placeholder screens (themed per template)

   GLOBALS IT PUBLISHES (templates and inline onclick= handlers rely on these)
     API, _isPreview, _liveSlug, _pwdParam, _rsvpEntreeOptions,
     buildRsvpBlocks, onNameInput, checkShowSubmit, addExtraGuest, submitRSVP,
     lookupGuest, lookupGuestById, renderHousehold, clearHousehold,
     showAmbiguousMatches
============================================================================ */

(function () {
  'use strict';

  var API = 'https://wedding-recommender.onrender.com';
  window.API = API;

  /* ==========================================================================
     PER-TEMPLATE CONFIG
     ==========================================================================
     scriptVar  — CSS var holding the decorative/script face
     displayVar — CSS var holding the headline face
     bodyVar    — CSS var holding the body face
     A chosen cursive font goes to scriptVar (falling back to displayVar when
     the template has no script face). Anything else goes to displayVar AND
     bodyVar, so the font picker visibly does something on every template.

     palette    — colours used by the Save the Date / password / error screens
     fonts      — font stacks for those same screens
     stdImage   — hero image element or background used on the STD screen. The
                  runtime falls back to the couple's uploaded hero image.
  ========================================================================== */
  var TEMPLATES = {
    pressedpetals: {
      navOverHero: true,   // hero is a full-bleed photograph
      label: 'Pressed Petals',
      heroNamesId: 'heroCoupleNames',
      heroId: 'hero',
      footerVars: { bg: '--offwhite', ink: '--ink' },
      loadingImage: 'https://assets.softr-files.com/applications/98da9671-14f5-418f-b98a-6f8fb833401f/assets/5fb8a5ba-cd46-4296-ab23-0b2a2c718eae.png',
      scriptVar: '--script', displayVar: '--serif', bodyVar: '--serif',
      palette: { bg: '#f9f7f5', ink: '#040505', accent: '#8d8863', rule: 'rgba(141,136,99,0.28)' },
      fonts: { display: "'Citadel Script','Dancing Script',cursive", body: "'Instrument Serif',serif" }
    },
    heirloombloom: {
      navOverHero: true,   // hero is a full-bleed photograph
      label: 'Heirloom Bloom',
      heroNamesId: 'heroInitialsWrap',
      heroId: 'hero',
      footerVars: { bg: '--gold', ink: '--ink' },
      loadingImage: 'https://assets.softr-files.com/applications/98da9671-14f5-418f-b98a-6f8fb833401f/assets/4a57bd8a-41d2-4d52-a165-34aaa12e08f7.png',
      scriptVar: '--script', displayVar: '--serif', bodyVar: '--serif',
      palette: { bg: '#f2ece7', ink: '#4a3a3d', accent: '#673d45', rule: 'rgba(103,61,69,0.28)' },
      fonts: { display: "'Sloop Script Pro','Parfumerie Script',cursive", body: "'Lancelot',Georgia,serif" }
    },
    blacktietimeless: {
      label: 'Black Tie Timeless',
      // The motif is white line art, so the loading screen is dark for this
      // template. Separate from `palette`, which the drawer and gate screens
      // use and which stays light here.
      loading: { bg: '#1c2120', ink: '#f4f2ed', accent: '#f4f2ed', rule: 'rgba(244,242,237,0.30)' },
      heroNamesId: 'heroCoupleNames',
      heroId: 'home',
      footerVars: { bg: '--offwhite', ink: '--ink' },
      loadingImage: 'https://assets.softr-files.com/applications/98da9671-14f5-418f-b98a-6f8fb833401f/assets/4ba695df-c964-49f0-af5c-23e2b23ce77e.png',
      scriptVar: '--script', displayVar: '--serif', bodyVar: '--serif',
      palette: { bg: '#f4f2ed', ink: '#1c2120', accent: '#1c2120', rule: 'rgba(28,33,32,0.24)' },
      fonts: { display: "'Parfumerie Script',cursive", body: "'Goudy',Georgia,serif" }
    },
    goldenhour: {
      /* Fixed hero slots: this design shows exactly this many photographs,
         so the runtime cycles the couple's own to fill them. */
      heroSlots: 3,
      navOverHero: true,   // hero is a full-bleed photo collage
      label: 'Golden Hour',
      heroNamesId: 'heroNames',
      heroId: 'home',
      footerVars: { bg: '--blue', ink: '--ink' },
      loadingImage: 'https://assets.softr-files.com/applications/98da9671-14f5-418f-b98a-6f8fb833401f/assets/015b4006-b2b0-4cdc-85fb-6c86758de1f9.png',
      scriptVar: '--script', displayVar: '--serif', bodyVar: '--serif',
      palette: { bg: '#d7dde4', ink: '#32344b', accent: '#32344b', rule: 'rgba(50,52,75,0.24)' },
      fonts: { display: "'Holiday','Parfumerie Script',cursive", body: "'EB Garamond',Georgia,serif" }
    },
    sageandstill: {
      label: 'Sage & Still',
      heroNamesId: 'heroCoupleNames',
      heroId: 'hero',
      footerVars: { bg: '--offwhite', ink: '--ink' },
      loadingImage: 'https://assets.softr-files.com/applications/98da9671-14f5-418f-b98a-6f8fb833401f/assets/c4d74a7e-2fde-4301-b288-f58cd3c8b911.png',
      scriptVar: null, displayVar: '--display', bodyVar: '--body',
      palette: { bg: '#f5f3ee', ink: '#1f211d', accent: '#696c62', rule: 'rgba(105,108,98,0.28)' },
      fonts: { display: "'Aboreto','Cormorant Garamond',serif", body: "'DM Sans',system-ui,sans-serif" }
    },
    modernminimal: {
      /* Fixed hero slots: this design shows exactly this many photographs,
         so the runtime cycles the couple's own to fill them. */
      heroSlots: 3,
      label: 'Modern Minimal',
      heroNamesId: 'heroCoupleNames',
      heroId: 'hero',
      footerVars: { bg: '--ivory', ink: '--ink' },
      loadingImage: 'https://assets.softr-files.com/applications/98da9671-14f5-418f-b98a-6f8fb833401f/assets/ac1909d1-dfb8-4acd-9fa3-4fa478c1015a.svg',
      scriptVar: null, displayVar: '--body', bodyVar: '--body',
      /* The face its section headings actually use. displayVar stays --body
         for the Save the Date screen and the legacy single-font path; only the
         Section Headings control reads this. It wrote --body, so choosing a
         heading font changed the body copy and no heading. */
      headingVar: '--heading',
      palette: { bg: '#fffdf5', ink: '#000000', accent: '#004aad', rule: 'rgba(0,0,0,0.18)' },
      // The template's page frame and RSVP band are blue, so the mobile drawer
      // matches rather than taking the ivory page ground.
      drawer: { bg: '#004aad', ink: '#fffdf5', rule: 'rgba(255,253,245,0.28)' },
      fonts: { display: "'Poppins',sans-serif", body: "'Poppins',sans-serif" }
    },
    whimsicalromance: {
      label: 'Whimsical Romance',
      heroNamesId: 'heroCoupleNames',
      heroId: 'hero',
      footerVars: { bg: '--rose', ink: '--ink' },
      loadingImage: 'https://assets.softr-files.com/applications/98da9671-14f5-418f-b98a-6f8fb833401f/assets/d522a767-03e5-4559-a323-153bd7c5606c.png',
      scriptVar: '--script', displayVar: '--display', bodyVar: '--body',
      palette: { bg: '#fffdf5', ink: '#53141e', accent: '#e5989b', rule: 'rgba(83,20,30,0.24)' },
      fonts: { display: "'Pinyon Script','Dancing Script',cursive", body: "'DM Sans',system-ui,sans-serif" }
    },
    coastalchic: {
      navOverHero: true,   // hero is a full-bleed photograph
      label: 'Coastal Chic',
      heroNamesId: 'heroCoupleNames',
      heroId: 'hero',
      footerVars: { bg: '--ivory', ink: '--ink' },
      loadingImage: 'https://assets.softr-files.com/applications/98da9671-14f5-418f-b98a-6f8fb833401f/assets/35c7f1a4-8d18-414b-ae05-0d7246886b52.png',
      scriptVar: '--script', displayVar: '--body', bodyVar: '--body',
      headingVar: '--heading',   // section headings: Lexend Deca, apart from the names (owner, 11/02)
      palette: { bg: '#fefaf1', ink: '#1b2a41', accent: '#5f7689', rule: 'rgba(27,42,65,0.22)' },
      fonts: { display: "'La Belle Aurore',cursive", body: "'Lexend Deca',sans-serif" }
    },
    vintagelovestory: {
      label: 'Vintage Love Story',
      heroNamesId: 'heroCoupleNames',
      heroId: 'hero',
      footerVars: { bg: '--blue', ink: '--ink' },
      loadingImage: 'https://assets.softr-files.com/applications/98da9671-14f5-418f-b98a-6f8fb833401f/assets/2558bbd6-8fe8-4f9c-90a4-1b827ba7515d.svg',
      scriptVar: null, displayVar: '--display', bodyVar: '--sans',
      palette: { bg: '#f4efe6', ink: '#1a1a1a', accent: '#6b5844', rule: 'rgba(26,26,26,0.2)' },
      // The template's own desktop drawer is maroon, so the mobile one matches
      // it rather than taking the page's cream ground.
      drawer: { bg: '#513229', ink: '#fffdf5', rule: 'rgba(255,253,245,0.22)' },
      fonts: { display: "'Instrument Serif',Georgia,serif", body: "'Inter',system-ui,sans-serif" }
    },
    regalboho: {
      navOverHero: true,   // hero is a full-bleed photograph
      label: 'Regal Boho',
      heroNamesId: null,
      heroId: 'hero',
      footerVars: { bg: '--beige', ink: '--ink' },
      loadingImage: 'https://assets.softr-files.com/applications/98da9671-14f5-418f-b98a-6f8fb833401f/assets/8cdfe7e4-e470-4115-bb89-993f7b234798.png',
      scriptVar: null, displayVar: '--display', bodyVar: '--body',
      palette: { bg: '#f1e4c9', ink: '#53141e', accent: '#53141e', rule: 'rgba(83,20,30,0.24)' },
      fonts: { display: "'Sorts Mill Goudy',Georgia,serif", body: "'Noto Serif',Georgia,serif" }
    }
  };

  var TID = window.MP_TEMPLATE_ID || '';
  var CFG = TEMPLATES[TID] || TEMPLATES.pressedpetals;

  /* ==========================================================================
     URL / MODE PARSING
     ========================================================================== */
  var _params = new URLSearchParams(window.location.search);
  var _slugParam = _params.get('slug') || '';
  var _firstPart = window.location.pathname.split('/').filter(Boolean)[0] || '';
  // A path segment that is itself a template filename is NOT a slug — that's
  // the editor previewing the raw template.
  var _pathSlug = /^template-[a-z]+\.html$/i.test(_firstPart) ? '' : _firstPart;
  var _liveSlug = _slugParam || _pathSlug;
  /* The template's head installs #mp-veil (html{visibility:hidden}) and lifts it
     on a blind 4s timer, so the page still appears if this file never loads.
     But on a slow connection hydration can still be running at 4s, and the
     timer would then uncover the UN-hydrated page — the template's stock
     photographs, painted for a moment before the couple's replace them. That is
     the flash still being seen on live.

     Setting this at parse time lets the timer tell the two cases apart: no flag
     means the runtime never arrived and the veil must lift; the flag means
     hydration is in flight and the timer should wait longer before overriding
     it. reveal() lifts the veil itself the moment the page is worth showing, so
     in the ordinary case neither timer is ever reached. */
  try { window.__mpRuntimeAlive = 1; } catch (e) {}

  var _isPreview = !_liveSlug;

  /* One registry request per slug, not one per keystroke. hydrate() runs on
     EVERY payload the editor posts and the gift fetch sat inside it unguarded:
     a single editing session fired 23 identical requests, each up to 2s. The
     response is CACHED AND RE-APPLIED rather than skipped, because turning the
     registry toggle off and on again restores the tiles and they still need
     filling - a plain "already asked, do nothing" guard would leave the couple
     looking at placeholders. */
  var _regCacheSlug = null;   // slug the cached response belongs to
  var _regCache = null;       // last response body for that slug
  var _regInFlight = null;    // slug currently being fetched, if any
  var _pwdParam = _params.get('pwd') || '';

  window._liveSlug = _liveSlug;
  window._isPreview = _isPreview;
  window._pwdParam = _pwdParam;

  if (_params.get('thumbnail') === '1') {
    document.addEventListener('DOMContentLoaded', function () {
      document.body.classList.add('thumbnail-mode');
    });
    if (document.body) document.body.classList.add('thumbnail-mode');
  }

  /* ==========================================================================
     RSVP STATE
     ========================================================================== */
  /* MP-340. This shipped with Chicken/Fish/Vegetarian/Vegan/Kids Meal baked in,
     so every wedding asked guests to pick an entree whether or not the couple
     was serving a plated meal — and recorded answers to a question nobody
     asked. Empty by default now: no list, no question. */
  window._rsvpEntreeOptions = [];
  /* Per-event lists, keyed by Events Masterlist record id. Absent means "use
     the wedding-wide list"; present but empty means "this event serves no
     meal". The two are deliberately different. */
  window._rsvpEntreeByEvent = {};
  /* MP-628 (12/28). The couple's own questions ("Song request?", "Need a
     shuttle?"), from rsvp_config.questions: [{id, label, type, options,
     required}], type "text" | "yesno" | "choice". Empty by default, and then
     nothing below renders or is sent: a site with no questions is unchanged.
     Asked once per reply, of the person replying, just above their message
     to the couple. */
  window._rsvpQuestions = [];

  /* One set of questions for ONE person. `attr` is the data attribute the
     controls carry, which is how the answers are found again at submit time:
       data-q-id    the guest replying
       data-pq-id   their plus-one
       data-hq-id   a household member
       data-hpq-id  a household member's plus-one
     Every person on the form answers for themselves; each person's answers
     are saved on their own guest record. `labelClass` lets the household
     cards keep their own label styling. */
  var _rsvpQSeq = 0;
  function rsvpQuestionRows(attr, labelClass) {
    var qs = Array.isArray(window._rsvpQuestions) ? window._rsvpQuestions : [];
    var out = '';
    qs.slice(0, 5).forEach(function (q) {
      if (!q || !q.id || !q.label) return;
      var id = 'rsvpQ' + (++_rsvpQSeq) + '_' + String(q.id).replace(/[^A-Za-z0-9_-]/g, '');
      var label = esc(q.label) + (q.required ? ' *' : '');
      var control;
      if (q.type === 'yesno' || q.type === 'choice') {
        var opts = q.type === 'yesno' ? ['Yes', 'No'] : (Array.isArray(q.options) ? q.options : []);
        if (!opts.length) return;
        control = '<select class="rsvp-select" id="' + id + '" ' + attr + '="' + esc(q.id) + '">' +
          '<option value="">Select</option>' +
          opts.map(function (o) { return '<option value="' + esc(o) + '">' + esc(o) + '</option>'; }).join('') +
          '</select>';
      } else {
        control = '<input class="rsvp-text-input" type="text" maxlength="300" id="' + id + '" ' +
          attr + '="' + esc(q.id) + '" placeholder="Your answer" ' +
          'style="width:100%;box-sizing:border-box">';
      }
      out += '<div class="rsvp-field-row full rsvp-question-row" style="margin-bottom:0.75rem">' +
        '<label class="' + (labelClass || 'rsvp-event-label') + '" for="' + id + '" style="display:block">' + label + '</label>' +
        control + '</div>';
    });
    return out;
  }

  // The guest replying: asked once, just above their message to the couple.
  function rsvpQuestionsHtml() {
    var rows = rsvpQuestionRows('data-q-id');
    return rows ? '<div class="rsvp-questions" id="rsvpQuestions">' + rows + '</div>' : '';
  }

  // Anyone else on the form. Sits inside that person's dietary block, so it
  // shows and hides with it: only for someone who is coming.
  function rsvpQuestionsFor(attr, labelClass) {
    var rows = rsvpQuestionRows(attr, labelClass);
    return rows ? '<div class="rsvp-questions rsvp-questions-other" style="margin-top:0.6rem">' + rows + '</div>' : '';
  }

  /* What one person answered: { answers: {question id: answer}, missing: the
     label of the first required question left blank, or '' }. `scope` is the
     element holding their controls; a hidden or absent one gives nothing. */
  function rsvpCollectAnswers(scope, attr) {
    var answers = {}, missing = '';
    if (!scope) return { answers: answers, missing: missing };
    var qs = Array.isArray(window._rsvpQuestions) ? window._rsvpQuestions : [];
    scope.querySelectorAll('[' + attr + ']').forEach(function (el) {
      var qid = el.getAttribute(attr);
      var val = String(el.value || '').trim();
      if (val) answers[qid] = val;
      else if (!missing) {
        var q = qs.filter(function (x) { return x && String(x.id) === qid; })[0];
        if (q && q.required) missing = String(q.label || '');
      }
    });
    return { answers: answers, missing: missing };
  }

  var MEAL_OPTIONS = [
    { v: '', l: 'Meal type' },
    { v: 'Vegetarian', l: 'Vegetarian' },
    { v: 'Non Vegetarian', l: 'Non-Vegetarian' },
    { v: 'Vegan', l: 'Vegan' },
    { v: 'Gluten Free', l: 'Gluten-Free' },
    { v: 'Kids Meal', l: 'Kids Meal' }
  ];

  var _guestLookupTimers = {};

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /* The list that applies to one event: its own if it has one, otherwise the
     wedding-wide list. Returns [] when neither offers anything, which the
     caller reads as "do not render the control at all". */
  var _entreeKeyWarned = false;
  function entreeOptionsFor(eventId) {
    var byEvent = window._rsvpEntreeByEvent || {};
    var own = eventId != null ? byEvent[String(eventId)] : null;

    /* Called with no event at all. A template building its own RSVP markup
       and calling entreeOptionsHtml() instead of entreeOptionsHtml(ev.id)
       gets the wedding-wide list for every event, meal preferences included,
       however carefully the per-event menus were set. */
    if (!_entreeKeyWarned && eventId == null && Object.keys(byEvent).length) {
      _entreeKeyWarned = true;
      console.warn('[RSVP] Entree options were requested without an event, so every ' +
        'event will show the wedding-wide list. The template should call ' +
        'entreeOptionsHtml(ev.id) rather than entreeOptionsHtml().');
    }

    /* Falling back means this event has no menu of its own. That is normal,
       but if NONE of the events match while menus do exist, the ids do not
       line up and every event will show the wedding-wide list, meal
       preferences included. Say so once. */
    if (!_entreeKeyWarned && eventId != null && !Array.isArray(own)) {
      var keys = Object.keys(byEvent);
      if (keys.length) {
        var evIds = (_rsvpState.events || []).map(function (e) { return String(e && e.id); });
        if (!evIds.some(function (id) { return Object.prototype.hasOwnProperty.call(byEvent, id); })) {
          _entreeKeyWarned = true;
          console.warn('[RSVP] No event matches the saved entree menus, so every event ' +
            'is falling back to the wedding-wide list.\n  menu keys: ' + JSON.stringify(keys) +
            '\n  event ids: ' + JSON.stringify(evIds));
        }
      }
    }

    var list = Array.isArray(own) ? own : (window._rsvpEntreeOptions || []);
    return list.map(function (o) {
      return (o && typeof o === 'object') ? o : { value: String(o), label: String(o) };
    }).filter(function (o) { return o.value; });
  }

  function entreeOptionsHtml(eventId) {
    return entreeOptionsFor(eventId).map(function (o) {
      return '<option value="' + esc(o.value) + '">' + esc(o.label) + '</option>';
    }).join('');
  }

  function mealOptionsHtml(selected) {
    return MEAL_OPTIONS.map(function (o) {
      return '<option value="' + esc(o.v) + '"' + (o.v === (selected || '') ? ' selected' : '') + '>' + esc(o.l) + '</option>';
    }).join('');
  }

  /* ==========================================================================
     RSVP ENGINE
     ==========================================================================
     Flow, matching the designs: the guest enters their name ONCE, we look them
     up on the guest list, and only then do the event blocks appear — already
     attributed to them. The previous version put a name field inside every
     event block, so a guest attending three events typed their name three
     times and each block did its own lookup.

     Class names are unchanged from that version, so every template's existing
     RSVP styling still applies. `.rsvp-event-block` is now a per-event answer
     block rather than a self-contained mini-form.
  ========================================================================== */

  var _rsvpState = {
    guestId: '',
    matchedName: '',
    plusOneAllowed: false,
    householdMembers: [],
    events: []
  };

  function rsvpEl(id) { return document.getElementById(id); }

  // Event names arrive from the couple's data in whatever case they typed;
  // the designs set them in Title Case.
  function titleCase(str) {
    return String(str || '').toLowerCase().replace(/\b([a-z])/g, function (m) {
      return m.toUpperCase();
    });
  }

  /* Which events a given person may answer for.
     `invited` is that person's Events Invited ids. An EMPTY list means "not
     recorded", not "invited to nothing" — see renderEventBlocks below for the
     full reasoning. This lives in one function because the primary guest and
     every household member have to read that rule the same way; when it was
     inline in renderEventBlocks only, household members had no rule at all. */
  /* `invited` is the person's own invitation list. An EMPTY list now means
     exactly that - invited to nothing - and they are asked nothing.

     This used to fall back to every event on the celebration, twice over: once
     when the list was empty and again when the filter matched nothing. That
     turned "we have no record of inviting this person" into "invite them to
     everything", so household members nobody had invited were shown a full set
     of questions and could record answers for events they were not going to.
     The guest list then had RSVP rows with no matching invitation behind them,
     which is the mess this reverts.

     The second fallback goes too. Ids that do not line up with this
     celebration's events are a data problem, and answering on that person's
     behalf for all of them is not a safer failure than asking nothing. */
  function eventsForInvitation(invited) {
    var all = _rsvpState.events || [];
    // No invitation list at all: invited to nothing, asked nothing.
    if (!invited || !invited.length) return [];
    var list = all.filter(function (ev) { return invited.indexOf(String(ev.id)) !== -1; });
    /* A NON-empty list that resolves to nothing is a different situation: this
       person was invited to something, and the ids just do not line up with the
       events this page knows about. Showing them everything is wrong, but so is
       showing them nothing - they would silently lose the ability to reply.
       Keep the old behaviour for that case only. */
    return list.length ? list : all;
  }

  /* Entree is a question you only ask someone who is coming.
     `scope` is ONE answer block — a `.rsvp-event-block` for the primary guest or
     a `.rsvp-household-event` for a household member. It must be the per-event
     block and not the whole household row, or querySelector would find the first
     event's controls for every event.

     Clearing the value on the way out matters as much as hiding it: a guest who
     picks the salmon, changes their mind about attending and submits would
     otherwise send a stale entree for an event they just declined, and the
     backend's "only overwrite when non-empty" rule would faithfully store it. */
  /* A themed replacement for alert().
     A guest filling this in should feel they are on the couple's website, and
     a Chrome dialog saying "weddings.myplanning.ai says" breaks that harder
     than any styling choice on the page. It also reads as an error from the
     product rather than a note from the couple.

     Built from the template's own tokens: it borrows the computed colours and
     fonts off `.rsvp-select` and the RSVP section, so every template themes it
     without ten stylesheet edits and without this file knowing any palette.
     Falls back to alert() if there is nothing to borrow from - a guest must
     never be blocked by a dialog that failed to render. */
  function rsvpNotice(message) {
    var host = document.getElementById('rsvp') ||
               document.querySelector('.rsvp-section,#rsvpBlocks');
    if (!host || !document.body) { alert(message); return; }

    var probe = document.querySelector('.rsvp-select,.rsvp-text-input') || host;
    var cs;
    try { cs = window.getComputedStyle(probe); } catch (e) { alert(message); return; }
    var hostCs;
    try { hostCs = window.getComputedStyle(host); } catch (e) { hostCs = cs; }

    var old = document.querySelector('.rsvp-notice-overlay');
    if (old && old.parentNode) old.parentNode.removeChild(old);

    var ov = document.createElement('div');
    ov.className = 'rsvp-notice-overlay';
    ov.setAttribute('role', 'alertdialog');
    ov.setAttribute('aria-modal', 'true');
    ov.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;' +
      'align-items:center;justify-content:center;padding:1.25rem;' +
      'background:rgba(0,0,0,0.45)';

    var box = document.createElement('div');
    box.className = 'rsvp-notice';
    box.style.cssText = 'max-width:26rem;width:100%;padding:1.5rem 1.5rem 1.25rem;' +
      'text-align:center;border-radius:' + (cs.borderRadius || '12px') + ';' +
      'background:' + (cs.backgroundColor || '#fff') + ';' +
      'color:' + (cs.color || '#222') + ';' +
      'font-family:' + (cs.fontFamily || 'inherit') + ';' +
      'font-size:' + (cs.fontSize || '1rem') + ';' +
      'box-shadow:0 12px 40px rgba(0,0,0,0.3)';

    var p = document.createElement('p');
    p.className = 'rsvp-notice-msg';
    p.textContent = message;
    p.style.cssText = 'margin:0 0 1.15rem;line-height:1.5';

    var ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'rsvp-notice-ok';
    ok.textContent = 'OK';
    /* The submit button is the closest thing to a themed CTA on the page, so
       borrow its colours rather than inventing a blue one. */
    var sub = document.getElementById('rsvpSubmit') ||
              document.querySelector('.rsvp-submit,button[type="submit"]');
    var sc = null;
    try { sc = sub ? window.getComputedStyle(sub) : null; } catch (e) {}
    ok.style.cssText = 'cursor:pointer;border:none;padding:0.6rem 2rem;' +
      'border-radius:' + ((sc && sc.borderRadius) || '999px') + ';' +
      'background:' + ((sc && sc.backgroundColor) || (hostCs && hostCs.color) || '#333') + ';' +
      'color:' + ((sc && sc.color) || (hostCs && hostCs.backgroundColor) || '#fff') + ';' +
      'font-family:' + ((sc && sc.fontFamily) || cs.fontFamily || 'inherit') + ';' +
      'font-size:' + ((sc && sc.fontSize) || cs.fontSize || '1rem') + ';' +
      'letter-spacing:' + ((sc && sc.letterSpacing) || 'normal');

    function close() {
      if (ov.parentNode) ov.parentNode.removeChild(ov);
      document.removeEventListener('keydown', onKey);
    }
    function onKey(e) { if (e.key === 'Escape' || e.key === 'Enter') close(); }
    ok.addEventListener('click', close);
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.addEventListener('keydown', onKey);

    box.appendChild(p); box.appendChild(ok); ov.appendChild(box);
    document.body.appendChild(ov);
    try { ok.focus(); } catch (e) {}
  }

  function applyEntreeGate(scope) {
    if (!scope || !scope.querySelector) return;
    var entree = scope.querySelector('[data-field="entree"],[data-h-field="entree"]');
    var att = scope.querySelector('[data-field="attending"],[data-h-field="attending"]');
    if (!att) return;
    /* An event with NO menu used to return here before the column collapse
       below ever ran, so its attending select kept the stylesheet's two-column
       track and sat at half width - next to an event that DID have a menu and
       had been collapsed to full width, which looked like a rendering fault.
       Width should say something about the answer, not about whether the
       couple happened to set a menu. So: full width whenever there is no
       entree control to show, and half only while one is actually visible. */
    var attendingYes = (att.value || '').trim() === 'yes';
    var show = !!entree && attendingYes;

    if (entree) {
      entree.style.display = show ? '' : 'none';
      if (!show) entree.value = '';
    }

    /* The plus-one comes with this guest, so their row follows the same
       answer. Cleared when hidden, so a dish chosen and then withdrawn is
       not submitted for an event nobody is attending. */
    var pRow = scope.querySelector ? scope.querySelector('.rsvp-plus-one-row') : null;
    if (pRow) {
      pRow.style.display = attendingYes ? '' : 'none';

      var pAtt = pRow.querySelector('[data-p-field="attending"]');
      var pSel = pRow.querySelector('[data-p-field="entree"]');
      // The plus-one's dish follows their own answer, not the primary's.
      var pAnswer = pAtt ? (pAtt.value || '').trim() : 'yes';
      var pComing = !pAtt || pAnswer === 'yes' || pAnswer === 'maybe';
      if (pSel) {
        var pShow = attendingYes && pComing;
        pSel.style.display = pShow ? '' : 'none';
        if (!pShow) pSel.value = '';
      }
      if (!attendingYes && pAtt) pAtt.value = 'yes';   // back to the default

      /* Collapse the row to one column when the dish is not shown, the same
         way the primary's row does. Without it the "Attending" box sat at
         half width with a gap beside it. */
      var pWrap = pRow.querySelector('.rsvp-field-row');
      if (pWrap && pWrap.style) {
        var pDisp = '';
        try { pDisp = window.getComputedStyle(pWrap).display; } catch (e) {}
        var pHidden = !pSel || pSel.style.display === 'none';
        pWrap.style.gridTemplateColumns =
          (pHidden && (pDisp === 'grid' || pDisp === 'inline-grid')) ? '1fr' : '';
      }

      /* The dietary box belongs to the person, so it follows whether they are
         coming to ANYTHING rather than to this event. Cleared when they are
         not, so a note typed and then withdrawn is not saved against someone
         who is not attending. */
      var poHintEl = document.querySelector('#rsvpEventList .rsvp-plus-one-hint');
      if (poHintEl) {
        var anyRow = false;
        document.querySelectorAll('#rsvpEventList .rsvp-plus-one-row').forEach(function (r) {
          if (r.style.display !== 'none') anyRow = true;
        });
        poHintEl.style.display = anyRow ? 'none' : '';
      }

      var pdBox = document.querySelector('.rsvp-plus-one-dietary');
      if (pdBox) {
        /* THEIR answers, not the primary's. Asking about a guest's allergies
           after saying they cannot make it is the sort of thing that makes a
           form feel like it is not listening. A "not sure yet" still counts:
           they may well come, and the answer is worth having in advance. */
        var pComingAnywhere = false;
        document.querySelectorAll('#rsvpEventList .rsvp-plus-one-row').forEach(function (r) {
          if (r.style.display === 'none') return;   // primary not attending this event
          var a = r.querySelector('[data-p-field="attending"]');
          var v = a ? (a.value || '').trim() : 'yes';
          if (v === 'yes' || v === 'maybe') pComingAnywhere = true;
        });
        pdBox.style.display = pComingAnywhere ? '' : 'none';
        if (!pComingAnywhere) {
          var pdT = pdBox.querySelector('[data-p-field="dietary"]');
          if (pdT) pdT.value = '';
        }
      }
    }

    /* Hiding a grid child leaves its column empty, so the attending select would
       sit at half width with a gap beside it. Collapse the parent to one column
       — but ONLY when it really is a grid: `.rsvp-field-row` is flex in Black Tie
       Timeless and neither grid nor flex in Regal Boho and Vintage Love Story, and
       writing grid-template-columns onto those does nothing good. The empty string
       hands the column count back to the stylesheet rather than guessing at it. */
    var wrap = (entree && entree.parentNode) || att.parentNode;
    if (wrap && wrap.style) {
      var disp = '';
      try { disp = window.getComputedStyle(wrap).display; } catch (e) {}
      wrap.style.gridTemplateColumns =
        (!show && (disp === 'grid' || disp === 'inline-grid')) ? '1fr' : '';
    }
  }

  /* Dietary needs are only worth asking of someone who is coming.
     Same principle as the entree gate one level up, but scoped to the whole
     household ROW rather than one event block: a person has ONE set of
     allergies, not one per event, so the box appears once they are attending
     ANYTHING and disappears when they are attending nothing.

     That also covers the case that prompted this - a member invited to no
     events has no attending control at all, so there is never a "yes", and they
     are never asked what they cannot eat at a wedding they are not going to. */
  function applyDietaryGate(row) {
    if (!row || !row.querySelector) return;
    var box = row.querySelector('.rsvp-household-dietary');
    if (!box) return;
    var coming = false;
    row.querySelectorAll('[data-h-field="attending"]').forEach(function (a) {
      if ((a.value || '').trim() === 'yes') coming = true;
    });
    box.style.display = coming ? '' : 'none';
    if (!coming) {
      var t = box.querySelector('[data-h-field="dietary"]');
      /* Clear on the way out, for the same reason the entree gate does: a note
         typed before changing the answer to "no" would otherwise still be sent
         and saved against someone who is not attending. */
      if (t) t.value = '';
    }
  }

  /* The submitter's own dietary box, under the same rule as the household
     ones: only asked of someone who is coming.

     The household boxes were gated first and this was left behind, so a guest
     whose party members were invited but who was not invited themselves got no
     attending question and a dietary question anyway - the one stale leftover
     of the old "one dietary box for the whole submission" design. */
  function applyPrimaryDietaryGate() {
    var box = document.querySelector('.rsvp-dietary-row');
    if (!box) return;
    var coming = false;
    document.querySelectorAll(
      '#rsvpEventList .rsvp-event-block [data-field="attending"]').forEach(function (a) {
      if ((a.value || '').trim() === 'yes') coming = true;
    });
    box.style.display = coming ? '' : 'none';
    // The block wraps both dietary rows, so it has to open as well or the
    // labelled boxes stay hidden inside it.
    var block = document.getElementById('rsvpDietaryBlock');
    if (block) block.style.display = coming ? '' : 'none';
    if (!coming) {
      var t = document.getElementById('rsvpDietary');
      if (t) t.value = '';
    }
  }

  /* One delegated listener rather than an inline onchange per control. The
     household rows are rebuilt on every lookup and the event blocks are written
     with innerHTML, so anything bound per-element has to be rebound each time;
     delegation covers rows that do not exist yet. */
  var _entreeGateBound = false;
  /* Vertical rhythm for the RSVP form. Injected once rather than added to
     every theme's stylesheet, and scoped to the form so nothing else moves.

     The rule is: a label belongs to the control BELOW it. It was sitting
     nearer the control above, which made "Your plus one" read as a caption
     for the guest's own answer rather than a heading for the next one. */
  var _rsvpSpacingInjected = false;
  function injectRsvpSpacing() {
    if (_rsvpSpacingInjected) return;
    _rsvpSpacingInjected = true;
    var st = document.createElement('style');
    /* Named like every other sheet this file injects, so _templateFingerprint
       can tell what the TEMPLATE shipped from what the runtime added. It was
       the only anonymous one. */
    st.id = 'mp-rsvp-spacing-css';
    st.textContent = [
      '#rsvpBlocks .rsvp-event-label{margin-top:1.25rem;margin-bottom:0.4rem;line-height:1.3}',
      '#rsvpBlocks .rsvp-event-block:first-child .rsvp-event-label{margin-top:0}',
      /* A plus-one row belongs with the answer above it, so it sits closer
         than a new event does. */
      '#rsvpBlocks .rsvp-plus-one-label{margin-top:0.85rem}',
      '#rsvpBlocks .rsvp-field-row{margin-bottom:0}',
      '#rsvpBlocks .rsvp-event-block{margin-bottom:1.35rem}',
      '#rsvpBlocks .rsvp-dietary-block .rsvp-field-row{margin-bottom:0}',
      '#rsvpBlocks .rsvp-dietary-block>div{margin-bottom:1.1rem}',
      '#rsvpBlocks .rsvp-household-event-label{margin-top:0.9rem;margin-bottom:0.3rem}',
      '#rsvpBlocks .rsvp-household-event:first-child .rsvp-household-event-label{margin-top:0}',
      '#rsvpBlocks .rsvp-household-event{margin-bottom:0.9rem}',
      '#rsvpBlocks .rsvp-plus-one-hint{margin-top:0.75rem}',
      /* Event names head a section and stay centred. Every other label
         belongs to the control beneath it and reads better ranged left,
         which is how the household cards already do it. */
      /* Event names head a section and stay centred. They were centred by
         where they sat in the form, and moving them into the card lost it. */
      '#rsvpBlocks .rsvp-event-block>.rsvp-event-label{text-align:center}',
      '#rsvpBlocks .rsvp-plus-one-label{justify-content:flex-start;text-align:left}',
      '#rsvpBlocks .rsvp-dietary-block label{text-align:left}',
      /* The person replying gets the same bounded card as each household
         member, so it is obvious which answers belong to whom. */
      '#rsvpBlocks .rsvp-you-row{margin-bottom:1.25rem}',

      /* MP-500. A little more weight on a phone, where the cards are the main
         way of telling whose answers are whose. */
      '@media (max-width: 767px){ #rsvpBlocks .rsvp-household-name{font-weight:600} }',

      /* MP-500. The search box ran straight into the first event block. */
      '#rsvpBlocks #rsvpAnswers{margin-top:1.5rem}',
      '@media (max-width: 767px){ #rsvpBlocks #rsvpAnswers{margin-top:1.75rem} }',
    ].join('\n');
    document.head.appendChild(st);
  }

  function bindEntreeGate() {
    if (_entreeGateBound) return;
    _entreeGateBound = true;
    document.addEventListener('change', function (e) {
      var t = e.target;
      if (!t || !t.getAttribute) return;
      if (t.getAttribute('data-field') !== 'attending' &&
          t.getAttribute('data-h-field') !== 'attending' &&
          t.getAttribute('data-p-field') !== 'attending') return;
      var scope = t.closest
        ? t.closest('.rsvp-event-block,.rsvp-household-event')
        : null;
      applyEntreeGate(scope);
      applyDietaryGate(t.closest ? t.closest('.rsvp-household-row') : null);
      applyPrimaryDietaryGate();
      checkShowSubmit();
    });
  }

  function buildRsvpBlocks(events) {
    var container = document.getElementById('rsvpBlocks');
    if (!container) return;

    bindEntreeGate();
    bindPlusOneRename();
    injectRsvpSpacing();

    /* Chronological. The list arrives in whatever order its source produced,
       so a guest could be asked about the reception before the ceremony.
       sort_order is the couple's own Event Sequence; date is the sensible
       fallback, and name only breaks a tie. */
    // The order this event has, whatever the template chose to pass along.
    var _seqOf = function (e) {
      if (!e) return null;
      if (e.sort_order != null && String(e.sort_order).trim() !== '') return Number(e.sort_order);
      var byId = e.id != null ? _eventOrderFromPayload[String(e.id)] : undefined;
      if (byId != null) return byId;
      var nm = String(e.label || e.name || '').trim().toLowerCase();
      var byName = nm ? _eventOrderFromPayload[nm] : undefined;
      return byName != null ? byName : null;
    };

    /* Where the order came from, so a wrong order after this points at the
       data rather than at another layer. */
    console.log('[RSVP] event order in: '
      + JSON.stringify((events || []).map(function (e) {
          return String(e && (e.label || e.name)) + '(' + _seqOf(e) + ')'; })));

    _rsvpState.events = (events || []).slice().sort(function (a, b) {
      var sa = _seqOf(a);
      var sb = _seqOf(b);
      if (sa != null && sb != null && sa !== sb) return sa - sb;
      if (sa != null && sb == null) return -1;
      if (sa == null && sb != null) return 1;
      var da = String((a && a.date) || ''), db = String((b && b.date) || '');
      if (da !== db) return da < db ? -1 : 1;
      return String((a && a.label) || '').localeCompare(String((b && b.label) || ''));
    });

    console.log('[RSVP] event order out: '
      + JSON.stringify(_rsvpState.events.map(function (e) { return String(e && e.label); })));
    _rsvpState.guestId = '';
    _rsvpState.matchedName = '';
    _rsvpState.plusOneAllowed = false;
    _rsvpState.householdMembers = [];

    container.innerHTML =
      // ── Step 1: who are you ──────────────────────────────────────────────
      '<div class="rsvp-identity" id="rsvpIdentity">' +
        '<div class="rsvp-name-row">' +
          '<input class="rsvp-name-input" id="rsvpNameInput" type="text" ' +
            'placeholder="Enter your first and last name" autocomplete="name" ' +
            'oninput="onNameInput(this)">' +
        '</div>' +
        '<div class="rsvp-lookup-status" id="rsvpStatus" style="display:none"></div>' +
        '<div class="rsvp-name-disambig" id="rsvpDisambig" style="display:none"></div>' +
      '</div>' +

      // ── Step 2: revealed once the guest is found ────────────────────────
      '<div class="rsvp-answers" id="rsvpAnswers" style="display:none">' +
        '<div id="rsvpEventList"></div>' +
        /* Dietary needs for the person replying and their plus-one, here
           rather than below the household. They were at the very bottom, so
           the form asked about you, then everyone else, then came back to
           you. Each is labelled: an unlabelled box gives no clue whose
           allergies you are typing once you start. */
        '<div class="rsvp-dietary-block" id="rsvpDietaryBlock" style="display:none">' +
          '<div class="rsvp-field-row full rsvp-dietary-row" style="margin-bottom:0.5rem">' +
            '<label class="rsvp-event-label" for="rsvpDietary" style="display:block">Your dietary needs</label>' +
            '<textarea class="rsvp-textarea" rows="2" id="rsvpDietary" ' +
              'placeholder="Allergies or dietary requirements?"></textarea>' +
          '</div>' +
          '<div class="rsvp-field-row full rsvp-plus-one-dietary" style="margin-bottom:0.5rem;display:none">' +
            '<label class="rsvp-event-label" style="display:block">Your plus one\'s dietary needs</label>' +
            '<textarea class="rsvp-textarea" rows="2" data-p-field="dietary" ' +
              'placeholder="Allergies or dietary requirements?"></textarea>' +
            rsvpQuestionsFor('data-pq-id') +
          '</div>' +
        '</div>' +
        '<div class="rsvp-household" id="rsvpHousehold">' +
          '<div class="rsvp-household-label" id="rsvpHouseholdLabel"></div>' +
          '<div class="rsvp-household-list" id="rsvpHouseholdList"></div>' +
        '</div>' +
        '<div class="extra-guests-list" id="rsvpExtraGuests"></div>' +
        '<button type="button" class="rsvp-add-guest" id="rsvpAddGuestBtn" ' +
          'onclick="addExtraGuest(this)" ' +
          // Spacing lives here rather than in ten stylesheets. A top margin
          // only, so nothing below it moves. MP-347.
          'style="display:none;margin-top:0.9rem">+ Add Invited Guest</button>' +
        '<div class="rsvp-field-row full" style="margin-bottom:0.75rem">' +
          '<input class="rsvp-text-input" type="email" id="rsvpEmail" ' +
            'placeholder="Email address (required) *" data-field="email" required ' +
            'oninput="checkShowSubmit()">' +
          // Says where the card is going, next to the field that decides it.
          '<div style="margin-top:0.35rem;font-size:0.8rem;color:#8C7D6E">' +
            'We will email your RSVP card to this address.' +
          '</div>' +
        '</div>' +
        /* Dietary needs, one row per person, after the events. Yours first,
           then your plus-one's: asking about a guest's allergies before your
           own read as an ordering mistake. */

        rsvpQuestionsHtml() +
        '<div class="rsvp-field-row full" style="margin-bottom:0.5rem">' +
          '<textarea class="rsvp-textarea" rows="2" id="rsvpMessage" ' +
            'placeholder="Message for the couple (optional)"></textarea>' +
        '</div>' +
        '</div>' +
                /* Their allergies, like everyone else on the form. Shown only
                   once they have been named and are coming to something. */
                '<textarea class="rsvp-textarea rsvp-hh-plus-one-dietary" rows="2" ' +
                  'data-h-field="plus-one-dietary" style="display:none;margin-top:0.4rem;' +
                  'width:100%;box-sizing:border-box;resize:vertical" ' +
                  'placeholder="Allergies or dietary requirements for their guest?"></textarea>';

    checkShowSubmit();
  }

  // Per-event answer blocks, built once the guest is identified.
  function renderEventBlocks() {
    var list = rsvpEl('rsvpEventList');
    if (!list) return;

    // Only the events this guest was invited to. The couple already decides who
    // is invited to what, and the form was offering all of them to everyone, so
    // a guest could answer for a dinner they were never asked to. MP-344.
    //
    // An EMPTY invitation list means "not recorded", not "invited to nothing":
    // older guests, imported rows, anyone added before events existed. Showing
    // them everything is the safe reading — a guest who cannot answer at all is
    // a worse failure than one offered an event too many.
    var events = eventsForInvitation(_rsvpState.invitedEventIds);

    // Only when a household card will sit beneath this one.
    var hasOtherCards = (_rsvpState.householdMembers || []).some(function (m) {
      return m && m.guest_id && m.guest_id !== _rsvpState.guestId && !m.is_plus_one;
    });
    /* Rescue the two nodes that live inside this list but are not rebuilt by
       it. Assigning innerHTML below destroys everything in the list, and
       these were moved in by the previous render. */
    var _keepBtn = rsvpEl('rsvpAddGuestBtn');
    var _keepDiet = rsvpEl('rsvpDietaryBlock');
    if (_keepBtn && _keepBtn.parentNode && list.contains(_keepBtn)) _keepBtn.parentNode.removeChild(_keepBtn);
    if (_keepDiet && _keepDiet.parentNode && list.contains(_keepDiet)) _keepDiet.parentNode.removeChild(_keepDiet);

    list.innerHTML =
      '<div class="rsvp-household-row rsvp-you-row">' +
        (hasOtherCards ? '<div class="rsvp-household-name">You</div>' : '') +
        events.map(function (ev) {
      return '' +
        '<div class="rsvp-event-block" data-event-id="' + esc(ev.id) + '">' +
          '<div class="rsvp-event-label">' + esc(titleCase(ev.label)) + '</div>' +
          '<div class="rsvp-expanded visible">' +

            '<div class="rsvp-field-row" style="margin-bottom:0.6rem">' +
              '<select class="rsvp-select" data-field="attending" onchange="checkShowSubmit()">' +
                '<option value="">Do you plan to attend?</option>' +
                '<option value="yes">Yes</option>' +
                /* Yes or no only. "Not sure" left a guest, and the couple, with an
               answer nobody could act on: it is not a headcount and it is not a
               refusal. Existing Maybe answers on the guest list are left alone. */
              '<option value="no">Cannot make it</option>' +
                
              '</select>' +
              /* No entrees for this event means no meal is served at it, so the
                 control is omitted rather than rendered empty. submitRSVP reads
                 the select defensively and sends '' when it is absent. */
              (entreeOptionsFor(ev.id).length
                ? '<select class="rsvp-select" data-field="entree">' +
                    '<option value="">Your entr\u00e9e choice</option>' + entreeOptionsHtml(ev.id) +
                  '</select>'
                : '') +
            '</div>' +
            /* Second row, for a plus-one who already exists from an earlier
               reply. Same event, directly beneath the guest's own answer, so
               the two dishes for one event are chosen together. Attendance is
               stated rather than asked: a plus-one is not invited separately
               and follows whoever brought them. */
            (_rsvpState.existingPlusOne
              ? '<div class="rsvp-plus-one-row" data-event-id="' + esc(ev.id) + '" ' +
                  'data-guest-id="' + esc(_rsvpState.existingPlusOne.guest_id || '') + '" ' +
                  'style="margin-top:0.6rem">' +
                  /* "Your plus one", not their full name: the person reading
                     this is the one bringing them. Household members keep
                     their names, because there the reader is not that person. */
                  '<div class="rsvp-event-label rsvp-plus-one-label" ' +
                    'style="display:flex;align-items:center;justify-content:flex-start;text-align:left;gap:0.35rem">' +
                    '<span>Your plus one</span>' +
                    '<span class="p-name" style="opacity:0.85"></span>' +
                    '<button type="button" data-p-field="edit-name" title="Change this name" ' +
                      'style="background:none;border:none;cursor:pointer;opacity:0.7;padding:0;font-size:0.85rem">' +
                      '\u270e' +
                    '</button>' +
                  '</div>' +
                  /* Answerable, not fixed. A plus-one can come to the
                     reception and skip the ceremony, and there was no way to
                     say so. */
                  /* No dish at this event means one control, so the row is
                     rendered without the two-column class rather than being
                     collapsed afterwards: setting gridTemplateColumns does
                     nothing when the theme lays this out with flex, which is
                     why it stayed at half width. */
                  '<div class="' + (entreeOptionsFor(ev.id).length ? 'rsvp-field-row' : 'rsvp-field-row full') +
                    '" style="margin-bottom:0.6rem">' +
                    '<select class="rsvp-select" data-p-field="attending" aria-label="Is your plus one attending?" ' +
                      (entreeOptionsFor(ev.id).length ? '' : 'style="width:100%"') + '>' +
                      '<option value="yes">Yes</option>' +
                      '<option value="no">Cannot make it</option>' +
                      
                    '</select>' +
                    (entreeOptionsFor(ev.id).length
                      ? '<select class="rsvp-select" data-p-field="entree">' +
                          '<option value="">Entr\u00e9e choice</option>' + entreeOptionsHtml(ev.id) +
                        '</select>'
                      : '') +
                  '</div>' +
                '</div>'
              : '') +
          '</div>' +
        '</div>';
      }).join('') +
      '</div>';

    /* Nobody has answered yet, so every entree starts hidden. Running the gate
       here rather than rendering the select with display:none also collapses the
       grid column on first paint, so the attending select is full width from the
       start instead of snapping wider on the first change event. */
    /* Everything that belongs to the person replying goes inside their card:
       the events above, then the button to add their plus-one, then their
       dietary boxes. The button was rendered after the household list, which
       put "add a guest for yourself" below everybody else. */
    var youCard = list.querySelector('.rsvp-you-row');
    if (youCard) {
      var addBtnEl = _keepBtn || rsvpEl('rsvpAddGuestBtn');
      if (addBtnEl) youCard.appendChild(addBtnEl);
      var dietBlock = _keepDiet || rsvpEl('rsvpDietaryBlock');
      if (dietBlock) youCard.appendChild(dietBlock);
    }

    /* Their choices sit under each event the guest is attending, so before
       any event is answered there is nothing to show. Saying so is the
       difference between "not yet" and "broken". */
    if (_rsvpState.existingPlusOne) {
      var poHint = document.createElement('div');
      poHint.className = 'rsvp-plus-one-hint';
      poHint.style.cssText = 'display:none;font-size:0.85rem;opacity:0.8;text-align:center;margin-top:0.5rem';
      poHint.textContent = 'Answer for yourself above, and your plus one\u2019s choices will appear under each event.';
      // Before the add button and the dietary boxes, so it sits with the
      // event rows it describes rather than at the foot of the card.
      var card = list.querySelector('.rsvp-you-row') || list;
      var anchor = card.querySelector('#rsvpAddGuestBtn, #rsvpDietaryBlock');
      if (anchor) card.insertBefore(poHint, anchor);
      else card.appendChild(poHint);
    }

    // Name the dietary label to match the event rows on first paint too, not
    // only when the name is edited.
    if (_rsvpCommitPlusOneName) _rsvpCommitPlusOneName(_rsvpState.plusOneName);

    list.querySelectorAll('.rsvp-event-block').forEach(applyEntreeGate);
    /* Same reasoning for the dietary box: nobody has answered yet, so it starts
       hidden rather than appearing and then vanishing on the first change. It
       also covers the case with no blocks at all - a guest invited to nothing
       never sees it. */
    applyPrimaryDietaryGate();
  }

  function onNameInput(input) {
    var name = (input.value || '').trim();

    // Editing the name after a match invalidates it, otherwise a guest could
    // match, retype someone else's name and submit under the first guest's id.
    // Also runs when nothing is matched any more: after a submit the previous
    // reply's thank-you panel and "Submitting..." button are still on screen,
    // and they belong to the guest being typed over.
    if (name !== _rsvpState.matchedName) resetRsvpMatch();

    checkShowSubmit();

    if (_guestLookupTimers.identity) clearTimeout(_guestLookupTimers.identity);
    if (name.length < 2) { setStatus('', ''); return; }
    _guestLookupTimers.identity = setTimeout(function () {
      lookupGuest(null, name);
    }, 500);
  }

  function resetRsvpMatch() {
    _rsvpState.guestId = '';
    _rsvpState.matchedName = '';
    _rsvpState.plusOneAllowed = false;
    _rsvpState.householdMembers = [];
    _rsvpState.existingPlusOne = null;
    _rsvpState.plusOneName = 'Your plus one';
    var answers = rsvpEl('rsvpAnswers');
    if (answers) answers.style.display = 'none';

    /* Everything the previous reply left on screen describes a guest who is
       no longer selected, so it goes with the match. Without this the button
       still read "Submitting...", the thank-you panel stayed up, and the
       "Not X?" link kept naming the first person searched for. */
    var btn = document.getElementById('rsvpSubmitBtn');
    if (btn) {
      btn.disabled = false;
      if (btn.dataset && btn.dataset.idleLabel) btn.textContent = btn.dataset.idleLabel;
    }
    var success = document.getElementById('rsvpSuccess');
    if (success) success.style.display = 'none';
    var notYou = document.getElementById('mpNotYou');
    if (notYou && notYou.parentNode) notYou.parentNode.removeChild(notYou);
  }

  function checkShowSubmit() {
    // The button appears as soon as the guest is found on the list. It used to
    // wait for a valid email too, which meant a matched guest saw no way to
    // continue and no explanation — the form looked like it had no submit at
    // all. submitRSVP() still checks the email and says so if it's missing.
    var btn = document.getElementById('rsvpSubmitBtn');
    if (btn) {
      // Centred rather than plain `block`, which left it against the left
      // edge of a full-width container.
      btn.style.display = _rsvpState.guestId ? 'block' : 'none';
      btn.style.marginLeft = 'auto';
      btn.style.marginRight = 'auto';
    }
  }

  /* ── Status banner ────────────────────────────────────────────────────── */
  var BANNER = {
    checking: { border: 'var(--mp-muted,#A9BDC4)', bg: 'rgba(169,189,196,0.10)', color: 'var(--mp-muted,#8C7D6E)' },
    ok:       { border: 'var(--mp-ok,#4B5244)',    bg: 'rgba(75,82,68,0.08)',    color: 'var(--mp-ok,#4B5244)' },
    warn:     { border: '#B69400',                 bg: 'rgba(182,148,0,0.08)',   color: '#B69400' },
    error:    { border: '#C23331',                 bg: 'rgba(194,51,49,0.08)',   color: '#C23331' }
  };

  // Walks up from the element to find the first non-transparent background,
  // so the banner can size its contrast against what's actually behind it.
  function effectiveBackground(el) {
    var node = el;
    for (var i = 0; node && i < 8; i++, node = node.parentElement) {
      try {
        var bg = getComputedStyle(node).backgroundColor;
        // Any fully transparent colour is skipped, not just rgba(0,0,0,0):
        // matching that one literal meant a parent with, say,
        // rgba(255,255,255,0) ended the walk and the banner sized its contrast
        // against the wrong colour.
        var alpha = bg && bg.match(/rgba?\([^)]*?,\s*([0-9.]+)\s*\)/);
        var transparent = bg === 'transparent' || (alpha && parseFloat(alpha[1]) === 0);
        if (bg && !transparent) {
          var c = parseColor(bg);
          if (c) return c;
        }
      } catch (e) {}
    }
    // Nothing resolved: assume dark. White text on an unexpectedly light
    // ground is still legible; the reverse is what keeps going wrong.
    return { r: 40, g: 40, b: 40 };
  }

  function setStatus(kind, text) {
    var el = rsvpEl('rsvpStatus');
    if (!el) return;
    if (!text) { el.style.display = 'none'; el.textContent = ''; return; }
    var s = BANNER[kind] || BANNER.checking;

    // Text colour is always derived from the background rather than taken from
    // the palette: the palette's greens and reds are tuned for a light section,
    // and several templates put the RSVP form on a dark band. Deciding by
    // luminance every time removes the guesswork — the earlier version only
    // flipped when a contrast threshold was crossed, which left the message
    // dark-on-dark whenever the background couldn't be resolved.
    var bg = effectiveBackground(el);
    // Mid-tones (a gold or sage band) sit near the luminance midpoint where a
    // single cut-off picks badly, so compare both and take the better.
    var white = { r: 255, g: 255, b: 255 }, ink = { r: 26, g: 26, b: 26 };
    var onDark = contrastRatio(white, bg) >= contrastRatio(ink, bg);

    /* The text sits on the banner's own band, which is a translucent wash of
       whatever is behind it, so the pair that matters is text-against-band,
       not text-against-page. Measuring against the page passed on an olive
       or sage section while the wash actually landed close to the text and
       the message went muddy.
       Deepen the wash until the real pair clears 4.5:1. This text is 0.9rem,
       below the large-text size, so 4.5 is the bar rather than 3. */
    var wash = onDark ? { r: 0, g: 0, b: 0 } : { r: 255, g: 255, b: 255 };
    var colour = onDark ? white : ink;
    var alpha = onDark ? 0.22 : 0.09;
    var blended = bg;
    for (var step = 0; step < 12; step++) {
      blended = {
        r: wash.r * alpha + bg.r * (1 - alpha),
        g: wash.g * alpha + bg.g * (1 - alpha),
        b: wash.b * alpha + bg.b * (1 - alpha)
      };
      if (contrastRatio(colour, blended) >= 4.5) break;
      alpha = Math.min(0.92, alpha + 0.08);
    }
    // Last resort on a stubborn mid-tone: go to the extreme.
    if (contrastRatio(colour, blended) < 4.5) colour = onDark ? white : { r: 0, g: 0, b: 0 };

    var colourCss = 'rgb(' + Math.round(colour.r) + ',' + Math.round(colour.g) + ',' + Math.round(colour.b) + ')';
    var band = 'rgba(' + wash.r + ',' + wash.g + ',' + wash.b + ',' + alpha.toFixed(2) + ')';
    // The semantic colour survives on the left border, where contrast matters
    // less, so "found you" still reads differently from an error.
    var border = s.border;

    el.style.cssText = [
      'font-family:inherit', 'font-size:0.9rem', 'line-height:1.45',
      'font-weight:600',
      'padding:0.6rem 0.9rem', 'margin:0.6rem 0 0.2rem',
      'border-left:3px solid ' + border, 'border-radius:4px',
      'background:' + band, 'color:' + colourCss, 'display:block'
    ].join(';');
    el.textContent = text;
  }

  /* A way back from a wrong fuzzy match. Rendered next to the status message
     rather than inside it, so the message stays plain text. MP-346. */
  function renderNotYouLink(matchedName) {
    var status = rsvpEl('rsvpStatus');
    if (!status || !status.parentNode) return;
    var existing = document.getElementById('mpNotYou');
    if (existing) existing.parentNode.removeChild(existing);

    var wrap = document.createElement('div');
    wrap.id = 'mpNotYou';
    wrap.style.cssText = 'margin:0.35rem 0 0.2rem;font-size:0.82rem;opacity:0.85';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Not ' + (matchedName || 'you') + '? Search again';
    btn.style.cssText =
      'background:none;border:none;padding:0;font:inherit;color:inherit;' +
      'text-decoration:underline;cursor:pointer';
    btn.addEventListener('click', function () {
      _rsvpState.guestId = '';
      _rsvpState.matchedName = '';
      _rsvpState.householdMembers = [];
      var input = rsvpEl('rsvpNameInput');
      if (input) { input.value = ''; input.focus(); }
      clearHousehold();
      var form = rsvpEl('rsvpFormFields');
      if (form) form.classList.remove('visible');
      setStatus('', '');
      wrap.parentNode && wrap.parentNode.removeChild(wrap);
    });
    wrap.appendChild(btn);
    status.parentNode.insertBefore(wrap, status.nextSibling);
  }

  /* One delegated handler for the plus-one pencil. The event rows are rebuilt
     on every answer, so a listener bound to each pencil would be lost; this
     survives, and it renames on every row at once rather than per event. */
  // Event order as the payload gave it, before any template reshaped it.
  var _eventOrderFromPayload = {};

  var _plusOneRenameBound = false;
  var _rsvpCommitPlusOneName = null;
  function bindPlusOneRename() {
    if (_plusOneRenameBound) return;
    _plusOneRenameBound = true;
    function commitPlusOneName(value) {
      _rsvpState.plusOneName = (value || '').trim() || 'Your plus one';
      // Every event row, and the dietary label, name the same person.
      var shown = _rsvpState.plusOneName === 'Your plus one' ? '' : ('\u00b7 ' + _rsvpState.plusOneName);
      document.querySelectorAll('.rsvp-plus-one-label .p-name').forEach(function (el) {
        el.textContent = shown;
      });
      var dl = document.querySelector('.rsvp-plus-one-dietary label');
      if (dl) {
        dl.textContent = (_rsvpState.plusOneName === 'Your plus one'
          ? 'Your plus one\u2019s'
          : _rsvpState.plusOneName + '\u2019s') + ' dietary needs';
      }
    }
    _rsvpCommitPlusOneName = commitPlusOneName;

    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.getAttribute || t.getAttribute('data-p-field') !== 'edit-name') return;
      e.preventDefault();
      var label = t.closest ? t.closest('.rsvp-plus-one-label') : null;
      var span = label && label.querySelector('.p-name');
      if (!span) return;

      // Swap the name for a box in place. A browser prompt looks nothing
      // like the form and some browsers suppress it outright.
      var input = document.createElement('input');
      input.type = 'text';
      input.className = 'rsvp-text-input';
      input.value = _rsvpState.plusOneName === 'Your plus one' ? '' : _rsvpState.plusOneName;
      input.placeholder = 'Their name';
      input.style.cssText = 'max-width:14rem;text-align:center';
      span.style.display = 'none';
      t.style.display = 'none';
      label.insertBefore(input, span);
      input.focus();
      input.select();

      var done = function () {
        if (!input.parentNode) return;
        commitPlusOneName(input.value);
        input.remove();
        span.style.display = '';
        t.style.display = '';
      };
      input.addEventListener('blur', done);
      input.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') { ev.preventDefault(); done(); }
        if (ev.key === 'Escape') { input.value = _rsvpState.plusOneName; done(); }
      });
    });
  }

  /* ── Guest lookup ─────────────────────────────────────────────────────── */
  function applyFoundGuest(json, displayName) {
    // Who we were replying as before this call, so the personal fields can be
    // cleared when it is somebody else. Read before the assignment below,
    // which would otherwise make every comparison look like a match.
    var previousGuestId = _rsvpState.guestId || '';
    _rsvpState.guestId = json.guest_id || '';
    _rsvpState.matchedName = json.name || displayName || '';
    _rsvpState.plusOneAllowed = !!json.plus_one_allowed;
    _rsvpState.householdMembers = Array.isArray(json.household_members) ? json.household_members : [];
    _rsvpState.invitedEventIds = Array.isArray(json.invited_event_ids)
      ? json.invited_event_ids.map(String) : [];

    var input = rsvpEl('rsvpNameInput');
    if (input && json.name) input.value = json.name;

    // MP-346. The lookup is fuzzy: "ash" finds "Ashley Smith". With similar
    // names in a family that can quietly be the wrong person, and the guest has
    // no way back. Say who was matched and offer a way out of it.
    var prev = json.previous_rsvp;
    /* "Pending" is the state a guest is created in, not an answer they gave,
       so it must not count as a previous reply. An answer is attending, not
       attending, or maybe. */
    var prevAnswer = String((prev && prev.status) || '').trim().toLowerCase();
    var hasAnswered = prevAnswer !== ''
      && prevAnswer !== 'pending' && prevAnswer !== 'invited' && prevAnswer !== 'no response';
    if (prev && hasAnswered) {
      // MP-343. Answering again is allowed — plans change — but it should be a
      // decision, not something done in ignorance of the first reply.
      var when = '';
      try {
        if (prev.submitted_at) {
          var dt = new Date(prev.submitted_at);
          if (!isNaN(dt)) when = ' on ' + fmtDate(prev.submitted_at);
        }
      } catch (e) {}
      /* Say what "replace" actually covers. "Answering again will replace
         that" reads as replacing the one line above it. Since the backend now
         rebuilds a guest's answers from the submission, every event they
         previously answered is replaced too, and anything they leave blank
         this time will no longer be recorded. A guest changing one event needs
         to know the others are in play. */
      /* The date, not the answer.
         Echoing "Attending (Vegetarian)" puts one guest's meal and reply on
         screen for whoever is at the keyboard, and a shared family address or
         a passed phone is enough for that to be the wrong person. The date is
         all that is needed to tell them they have replied before, and it
         reveals nothing about what they said. The card in their inbox is where
         the detail belongs. */
      setStatus('ok',
        '\u2713 You replied' + (when || ' earlier') + '. Sending this form again '
        + 'replaces your whole reply, including the events you have already '
        + 'answered, so please fill in everything you want us to have.');
    } else {
      setStatus('ok', '\u2713 Found you on the list.');
    }
    renderNotYouLink(_rsvpState.matchedName);

    var disambig = rsvpEl('rsvpDisambig');
    if (disambig) { disambig.style.display = 'none'; disambig.innerHTML = ''; }

    /* An existing plus-one, brought over from a previous reply. Resolved
       BEFORE the event blocks are drawn, because each block renders a row for
       them; setting it afterwards meant the rows were missing until something
       else forced a re-render. They already have one, so there is nothing to
       add: showing the button let a couple create a second, and removing the
       row from the form re-enabled it. */
    /* Clear the fields that belong to the PERSON, not the form. Changing who
       you are replying as used to keep the previous guest's email, so it
       would have been saved against whoever was picked second. */
    if (previousGuestId !== (json && json.guest_id)) {
      ['rsvpEmail', 'rsvpDietary', 'rsvpMessage'].forEach(function (id) {
        var el = rsvpEl(id);
        if (el) el.value = (id === 'rsvpEmail' && json && json.email) ? json.email : '';
      });
      var pd = document.querySelector('[data-p-field="dietary"]');
      if (pd) pd.value = '';
      // MP-628: and their answers to the couple's questions.
      document.querySelectorAll('[data-q-id],[data-pq-id]').forEach(function (q) { q.value = ''; });
    }

    var _members = Array.isArray(json && json.household_members) ? json.household_members : [];
    var existingPlusOne =
      // Theirs: the link names this guest as the host.
      _members.filter(function (m) {
        return m && m.is_plus_one && String(m.plus_one_for || '') === String(json.guest_id || '');
      })[0]
      // Older records have no link. Fall back to an unlinked plus-one only,
      // never to one that belongs to somebody else.
      || _members.filter(function (m) { return m && m.is_plus_one && !m.plus_one_for; })[0]
      || null;
    _rsvpState.existingPlusOne = existingPlusOne;
    // One name across every event row, belonging to THIS guest. Written
    // unconditionally: keeping a previous value meant the name from the last
    // guest looked up stayed on screen under a different person's row.
    _rsvpState.plusOneName = (existingPlusOne && existingPlusOne.name) || 'Your plus one';

    renderEventBlocks();
    renderHousehold(json);

    var addBtn = rsvpEl('rsvpAddGuestBtn');
    if (addBtn) addBtn.style.display = (json.plus_one_allowed && !existingPlusOne) ? '' : 'none';
    var extras = rsvpEl('rsvpExtraGuests');
    if (extras && !json.plus_one_allowed) extras.innerHTML = '';

    var answers = rsvpEl('rsvpAnswers');
    if (answers) answers.style.display = 'block';

    checkShowSubmit();
  }

  function rejectGuest(kind, message) {
    resetRsvpMatch();
    setStatus(kind === 'ambiguous' ? 'warn' : 'error', message);
    checkShowSubmit();
  }

  function lookupGuest(_block, name) {
    if (_isPreview) return;
    var slug = window._weddingSlug || _liveSlug || '';
    if (!slug || !name || name.length < 2) return;
    setStatus('checking', 'Checking guest list\u2026');

    fetch(API + '/wedding-site/' + encodeURIComponent(slug) + '/guest-lookup?name=' + encodeURIComponent(name))
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (json) {
        if (json.found === true && json.exact_match === false) {
          /* One match, but not the name they typed.
             Applying it rewrote the box: typing "Ava" became "Ava Rodriguez"
             with no say in it, and a guest who typed a name that is not on the
             list at all was quietly turned into somebody else.
             Confirming costs one tap and cannot pick the wrong person. The
             same list the ambiguous case uses is reused, so there is one way
             to choose yourself rather than two.
             `exact_match === false` specifically, not falsy: an older backend
             omits the field and must keep the previous behaviour rather than
             start asking about every match. */
          rejectGuest('ambiguous', 'Is this you? Choose your name to continue.');
          // The row shape the ambiguous list already uses: id, name, hint.
          showAmbiguousMatches([{
            id: json.guest_id,
            name: json.name,
            hint: json.email_hint || ''
          }]);
        } else if (json.found === true) {
          applyFoundGuest(json, name);
        } else if (json.ambiguous) {
          rejectGuest('ambiguous', 'Multiple matches. Please choose yours below.');
          showAmbiguousMatches(json.matches || []);
        } else {
          rejectGuest('unknown',
            "We couldn't find your name on the guest list. RSVPs are by invitation only. " +
            'Please contact the couple if you believe this is a mistake.');
        }
      })
      .catch(function () {
        rejectGuest('error', 'Could not check the guest list right now. Please try again.');
      });
  }

  function lookupGuestById(_block, guestId, displayName) {
    // Used after the guest picks from the ambiguous-match list, so identical
    // names don't loop straight back into "ambiguous".
    if (_isPreview) return;
    var slug = window._weddingSlug || _liveSlug || '';
    if (!slug || !guestId) return;
    setStatus('checking', 'Confirming\u2026');

    fetch(API + '/wedding-site/' + encodeURIComponent(slug) + '/guest-by-id/' + encodeURIComponent(guestId))
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (json) {
        if (!json || !json.found) {
          rejectGuest('unknown', "We couldn't verify that guest. Please try again.");
          return;
        }
        applyFoundGuest(json, displayName);
      })
      .catch(function () {
        rejectGuest('error', 'Could not check the guest list right now. Please try again.');
      });
  }

  function showAmbiguousMatches(matches) {
    var wrap = rsvpEl('rsvpDisambig');
    if (!wrap) return;
    if (!matches.length) { wrap.style.display = 'none'; return; }

    wrap.style.cssText = 'background:rgba(0,0,0,0.03);border:1px solid rgba(0,0,0,0.10);' +
      'border-radius:6px;padding:0.55rem 0.7rem;margin:0.5rem 0 0.6rem;' +
      'font-family:inherit;font-size:0.8rem;display:block;';
    // No heading: the status banner directly above already says the same
    // thing, and repeating it in smaller type read as two instructions.
    wrap.innerHTML = '';

    matches.forEach(function (m) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.style.cssText = 'display:block;width:100%;text-align:left;border:1px solid rgba(0,0,0,0.12);' +
        'background:#fff;padding:0.45rem 0.7rem;border-radius:4px;margin-bottom:0.3rem;cursor:pointer;' +
        'font-family:inherit;font-size:0.85rem;color:inherit;';
      var nameEl = document.createElement('div');
      nameEl.textContent = m.name;
      nameEl.style.cssText = 'font-weight:500;';
      btn.appendChild(nameEl);
      if (m.hint) {
        var hint = document.createElement('div');
        hint.textContent = m.hint;
        hint.style.cssText = 'font-size:0.7rem;opacity:0.6;margin-top:2px;';
        btn.appendChild(hint);
      }
      btn.onclick = function () {
        var input = rsvpEl('rsvpNameInput');
        if (input) input.value = m.name;
        wrap.style.display = 'none';
        lookupGuestById(null, m.id, m.name);
      };
      wrap.appendChild(btn);
    });
  }

  /* ── Household (party members already on the guest list) ──────────────── */
  function clearHousehold() {
    var section = rsvpEl('rsvpHousehold');
    var label = rsvpEl('rsvpHouseholdLabel');
    var list = rsvpEl('rsvpHouseholdList');
    if (section) section.classList.remove('visible');
    if (label) label.textContent = '';
    if (list) list.innerHTML = '';
  }

  function renderHousehold(json) {
    var section = rsvpEl('rsvpHousehold');
    var label = rsvpEl('rsvpHouseholdLabel');
    var list = rsvpEl('rsvpHouseholdList');
    if (!section || !label || !list) return;

    var all = Array.isArray(json && json.household_members) ? json.household_members : [];

    /* Whose plus-one is whose. The list is filtered below to remove them, and
       without this index a member's own saved guest was simply lost: their
       card offered to add one however many they already had, while the person
       replying got theirs back. */
    var plusOneByHost = {};
    all.forEach(function (m) {
      if (m && m.is_plus_one && m.plus_one_for) plusOneByHost[String(m.plus_one_for)] = m;
    });

    var members = all
      .filter(function (m) { return m && m.guest_id && m.guest_id !== json.guest_id; })
      .filter(function (m) { return !m.is_plus_one; })
      .map(function (m) {
        var mine = plusOneByHost[String(m.guest_id)];
        return mine ? Object.assign({}, m, { existingPlusOne: mine }) : m;
      });
    if (!members.length) { clearHousehold(); return; }

    var party = (json.party_name || '').trim();
    var count = members.length + ' other ' + (members.length === 1 ? 'person' : 'people');
    label.textContent = party ? 'Your household: ' + party + ' (' + count + ')' : 'Your household (' + count + ')';

    list.innerHTML = '';
    members.forEach(function (m, idx) {
      var row = document.createElement('div');
      row.className = 'rsvp-household-row';
      row.dataset.guestId = m.guest_id;
      row.dataset.memberIdx = String(idx);
      /* Each member answers for their OWN invitation, not the primary's. A
         child invited to the ceremony but not the adults-only dinner must not
         be offered the dinner, and before the lookup started returning
         `invited_event_ids` per member the form had no way to know that. */
      var memberEvents = eventsForInvitation(
        Array.isArray(m.invited_event_ids) ? m.invited_event_ids.map(String) : []
      );

      row.innerHTML =
        '<div class="rsvp-household-name">' + esc(m.name || '(household member)') +
          (m.is_primary ? '<span class="rsvp-household-name-primary-tag">primary contact</span>' : '') +
        '</div>' +
        memberEvents.map(function (ev) {
          /* Per-event menu, with the wedding-wide list as the fallback inside
             entreeOptionsFor. This row used to call entreeOptionsFor(null),
             which reads ONLY the wedding-wide list — so a couple who set menus
             per event and no default menu showed household members no entree
             control at all while the primary guest saw one. */
          var hasEntree = entreeOptionsFor(ev.id).length > 0;
          return '' +
            '<div class="rsvp-household-event" data-event-id="' + esc(ev.id) + '">' +
              /* Styled inline rather than in ten stylesheets, the same way the
                 MP-347 spacing was handled. The class is here so a template can
                 take it over later without a runtime change. */
              '<div class="rsvp-household-event-label" ' +
                'style="font-size:0.72rem;letter-spacing:0.04em;text-transform:uppercase;' +
                'opacity:0.75;margin-bottom:0.3rem">' + esc(titleCase(ev.label)) + '</div>' +
              '<div class="rsvp-household-controls">' +
                '<select class="rsvp-select" data-h-field="attending">' +
                  '<option value="">Attending?</option>' +
                  '<option value="yes">Yes</option>' +
                  '<option value="no">Cannot make it</option>' +
                  
                '</select>' +
                (hasEntree
                  /* "Your entree choice" is right on the primary block, where
                     the person reading it is the person choosing. On a
                     household row the dish belongs to whoever is named above
                     it, so the possessive is simply wrong there. */
                  ? '<select class="rsvp-select" data-h-field="entree">' +
                      '<option value="">Entr\u00e9e choice</option>' + entreeOptionsHtml(ev.id) +
                    '</select>'
                  : '') +
              '</div>' +
              /* This member's own plus-one. Same row the primary's plus-one
                 gets: their own answer and their own dish, so naming somebody
                 actually asks something rather than just recording a name. */
              '<div class="rsvp-hh-plus-one-row" data-event-id="' + esc(ev.id) + '" ' +
                'style="display:none;margin-top:0.5rem">' +
                '<div class="rsvp-household-event-label rsvp-hh-plus-one-label" ' +
                  'style="display:flex;align-items:center;gap:0.35rem"></div>' +
                '<div class="' + (hasEntree ? 'rsvp-field-row' : 'rsvp-field-row full') + '">' +
                  '<select class="rsvp-select" data-hp-field="attending"' +
                    (hasEntree ? '' : ' style="width:100%"') + '>' +
                    '<option value="yes">Yes</option>' +
                    '<option value="no">Cannot make it</option>' +
                    
                  '</select>' +
                  (hasEntree
                    ? '<select class="rsvp-select" data-hp-field="entree">' +
                        '<option value="">Entr\u00e9e choice</option>' + entreeOptionsHtml(ev.id) +
                      '</select>'
                    : '') +
                '</div>' +
              '</div>' +
            '</div>';
        }).join('') +
        /* Dietary needs belong to a PERSON, not to whoever filled the form in.
           There used to be one dietary box for the whole submission, so a guest
           answering for their household typed "ash is vegetarian" into a field
           that saved onto their own row - and the caterer read it against the
           wrong name, or against five names if it had been copied across.
           `dietary_notes` is already accepted per household row by the backend
           (build_guest_fields takes each row's own notes), so this only needed
           somewhere to type it.

           Shown for every member, including one invited to nothing: allergies
           are worth recording whether or not that person is coming to anything
           yet. Placeholder names the person so it is unambiguous whose box it
           is when four are stacked. */
        /* Only for a member the couple allowed a plus-one. Typing a name
           reveals their entree row under each event this member attends;
           clearing it removes them again. */
        (m.plus_one_allowed
          ? '<div class="rsvp-hh-plus-one" style="margin-top:0.5rem">' +
              (m.existingPlusOne
                ? ''      // already have one; their rows are filled in below
                : '<button type="button" class="rsvp-add-guest" data-h-field="add-plus-one">' +
                    '+ Add invited guest for ' + esc(m.name || 'this guest') +
                  '</button>') +
              '<div class="rsvp-hh-plus-one-entry" style="' +
                (m.existingPlusOne ? '' : 'display:none;') + 'margin-top:0.4rem">' +
                '<input type="text" class="rsvp-text-input" data-h-field="plus-one-name" ' +
                  'value="' + esc((m.existingPlusOne && m.existingPlusOne.name) || '') + '" ' +
                  'placeholder="' + esc('Name of ' + (m.name || 'their') + "'s guest") + '" ' +
                  'style="display:none;width:100%;box-sizing:border-box;margin-top:0.35rem" />' +
                /* Their guest cannot come to an event the member is not
                   attending, so the rows below appear as the member answers. */
                '<div class="rsvp-hh-plus-one-hint" style="display:none;font-size:0.78rem;' +
                  'opacity:0.75;margin-top:0.35rem">' +
                  'Answer for ' + esc(m.name || 'them') + ' above, and their guest\'s choices will appear here.' +
                '</div>' +
              '</div>' +
            '</div>'
          : '') +
        '<div class="rsvp-household-dietary" style="margin-top:0.45rem">' +
          '<label class="rsvp-household-event-label" style="display:block;margin-bottom:0.25rem">' +
            esc(m.name || 'This guest') + '\u2019s dietary needs' +
          '</label>' +
          '<textarea class="rsvp-textarea" rows="1" data-h-field="dietary" ' +
            'placeholder="' + esc('Allergies or dietary needs for ' + (m.name || 'this guest') + '?') + '" ' +
            'style="width:100%;box-sizing:border-box;resize:vertical"></textarea>' +
          rsvpQuestionsFor('data-hq-id', 'rsvp-household-event-label') +
        '</div>' +
        /* Their guest's allergies, after the member's own. A guest's needs
           listed above the person bringing them read as an ordering mistake,
           the same way it did on the primary's section. */
        (m.plus_one_allowed
          ? '<div class="rsvp-hh-plus-one-dietary-wrap" style="display:none;margin-top:0.45rem">' +
              '<label class="rsvp-household-event-label" style="display:block;margin-bottom:0.25rem">' +
                'Their guest\u2019s dietary needs' +
              '</label>' +
              '<textarea class="rsvp-textarea rsvp-hh-plus-one-dietary" rows="2" ' +
                'data-h-field="plus-one-dietary" ' +
                'style="width:100%;box-sizing:border-box;resize:vertical" ' +
                'placeholder="Allergies or dietary requirements?"></textarea>' +
              rsvpQuestionsFor('data-hpq-id', 'rsvp-household-event-label') +
            '</div>'
          : '');
      list.appendChild(row);
      applyDietaryGate(row);
      row.querySelectorAll('.rsvp-household-event').forEach(applyEntreeGate);

      /* Wiring for this member's own plus-one. The rows already exist in the
         markup and start hidden; naming somebody reveals them, and they still
         only show for events this member is actually attending. */
      if (m.existingPlusOne && m.existingPlusOne.guest_id) {
        // Read back on submit, so an edited name updates this record rather
        // than creating a second guest.
        row.setAttribute('data-plus-one-id', String(m.existingPlusOne.guest_id));
      }

      var hpWrap = row.querySelector('.rsvp-hh-plus-one');
      if (hpWrap) {
        var hpBtn = hpWrap.querySelector('[data-h-field="add-plus-one"]');
        var hpEntry = hpWrap.querySelector('.rsvp-hh-plus-one-entry');
        var hpName = hpWrap.querySelector('[data-h-field="plus-one-name"]');
        // Declared here, above syncHouseholdPlusOne, because it closes over
        // them.


        var syncHouseholdPlusOne = function () {
          var nm = hpName ? (hpName.value || '').trim() : '';
          var _blocks = row.querySelectorAll('.rsvp-household-event').length;
          var _rows = row.querySelectorAll('.rsvp-hh-plus-one-row').length;
          var _yes = 0;
          row.querySelectorAll('[data-h-field="attending"]').forEach(function (a) {
            if ((a.value || '').trim() === 'yes') _yes += 1;
          });
          console.log('[RSVP] plus-one sync for "' + (m.name || '?') + '": name=' +
            (nm ? '"' + nm + '"' : 'none') + ' eventBlocks=' + _blocks +
            ' plusOneRows=' + _rows + ' memberAttending=' + _yes);
          row.querySelectorAll('.rsvp-household-event').forEach(function (blk) {
            var pr = blk.querySelector('.rsvp-hh-plus-one-row');
            if (!pr) return;
            var att = blk.querySelector('[data-h-field="attending"]');
            var coming = att && (att.value || '').trim() === 'yes';
            var show = !!nm && coming;
            pr.style.display = show ? '' : 'none';
            var lab = pr.querySelector('.rsvp-hh-plus-one-label');
            if (lab) {
              var txt = lab.querySelector('.hp-name');
              if (!txt) {
                lab.textContent = '';
                txt = document.createElement('span');
                txt.className = 'hp-name';
                lab.appendChild(txt);
                var pen = document.createElement('button');
                pen.type = 'button';
                pen.title = 'Change this name';
                pen.textContent = '\u270e';
                pen.style.cssText = 'background:none;border:none;cursor:pointer;opacity:0.7;padding:0;font-size:0.85rem';
                pen.addEventListener('click', function (e) {
                  e.preventDefault();
                  if (!hpName) return;
                  var box = document.createElement('input');
                  box.type = 'text';
                  box.className = 'rsvp-text-input';
                  box.value = hpName.value || '';
                  box.placeholder = 'Their name';
                  box.style.cssText = 'max-width:14rem';
                  txt.style.display = 'none';
                  pen.style.display = 'none';
                  lab.insertBefore(box, txt);
                  box.focus();
                  box.select();

                  var finish = function () {
                    if (!box.parentNode) return;
                    hpName.value = (box.value || '').trim();
                    box.remove();
                    txt.style.display = '';
                    pen.style.display = '';
                    syncHouseholdPlusOne();
                  };
                  box.addEventListener('blur', finish);
                  box.addEventListener('keydown', function (ev) {
                    if (ev.key === 'Enter') { ev.preventDefault(); finish(); }
                    if (ev.key === 'Escape') { box.value = hpName.value; finish(); }
                  });
                });
                lab.appendChild(pen);
              }
              txt.textContent = (m.name ? m.name + '\u2019s guest' : 'Their guest') +
                (nm ? ' \u00b7 ' + nm : '');
            }
            var pAtt = pr.querySelector('[data-hp-field="attending"]');
            var sel = pr.querySelector('[data-hp-field="entree"]');
            // The dish follows their own answer, not the member's.
            var pv = pAtt ? (pAtt.value || '').trim() : 'yes';
            if (sel) {
              var selShow = show && (pv === 'yes' || pv === 'maybe');
              sel.style.display = selShow ? '' : 'none';
              if (!selShow) sel.value = '';
            }
            if (!show && pAtt) pAtt.value = 'yes';
          });

          var anyRowVisible = false;
          row.querySelectorAll('.rsvp-hh-plus-one-row').forEach(function (pr) {
            if (pr.style.display !== 'none') anyRowVisible = true;
          });
          var hint = hpWrap.querySelector('.rsvp-hh-plus-one-hint');
          if (hint) hint.style.display = (nm && !anyRowVisible) ? '' : 'none';

          /* One dietary box for this plus-one, shown once they are named and
             coming to at least one event. */
          var hpDiet = row.querySelector('.rsvp-hh-plus-one-dietary');
          var hpDietWrap = row.querySelector('.rsvp-hh-plus-one-dietary-wrap');
          // Name them here too. "Their guest's dietary needs" beside a box
          // labelled with a real name elsewhere reads as a different person.
          var hpDietLab = hpDietWrap && hpDietWrap.querySelector('label');
          if (hpDietLab) {
            hpDietLab.textContent = (nm ? nm + '\u2019s' : 'Their guest\u2019s') + ' dietary needs';
          }
          if (hpDiet) {
            var anyComing = false;
            row.querySelectorAll('.rsvp-hh-plus-one-row').forEach(function (pr) {
              if (pr.style.display === 'none') return;
              var a = pr.querySelector('[data-hp-field="attending"]');
              var v = a ? (a.value || '').trim() : 'yes';
              if (v === 'yes' || v === 'maybe') anyComing = true;
            });
            if (hpDietWrap) hpDietWrap.style.display = (nm && anyComing) ? '' : 'none';
            if (!nm || !anyComing) hpDiet.value = '';
          }
        };

        if (hpBtn) hpBtn.addEventListener('click', function () {
          if (hpEntry) hpEntry.style.display = '';
          hpBtn.style.display = 'none';
          // Fill in a sensible default so the controls appear immediately.
          // Requiring a name first meant clicking the button appeared to do
          // nothing but show an empty box.
          if (hpName && !(hpName.value || '').trim()) {
            hpName.value = titleCase(m.name || 'Their') + "'s Plus One";
          }
          syncHouseholdPlusOne();
        });

        // The pencil swaps the name for an editable box, and back again when
        // they are done, so correcting it is possible without being required.

        // hpName is now only a value holder: it is what gets submitted, and
        // editing happens on the label. Kept permanently hidden so the card
        // never shows two name boxes.
        if (hpName) hpName.addEventListener('change', function () {
          if (!(hpName.value || '').trim()) {
            hpName.value = titleCase(m.name || 'Their') + "'s Plus One";
          }
          syncHouseholdPlusOne();
        });
        if (hpName) hpName.addEventListener('input', syncHouseholdPlusOne);
        // Their own attending answer re-runs the sync, so choosing "cannot
        // make it" hides their dish and their dietary box.
        // Any change in this member's card re-runs the sync. Two listeners
        // matched specific field names before, which is easy to get subtly
        // wrong and hard to see when it is.
        row.addEventListener('change', syncHouseholdPlusOne);
        row.addEventListener('input', syncHouseholdPlusOne);
        syncHouseholdPlusOne();
      }
    });
    section.classList.add('visible');
  }

  /* ── Plus one ─────────────────────────────────────────────────────────── */
  function addExtraGuest(btn) {
    /* Adding a plus-one now goes through exactly the same path as one that
       already exists: a row under each event the guest is attending, the name
       editable in place on those rows, and a dietary box with the others.
       This used to build its own card at the bottom of the form instead, with
       a name box, a meal select and its own set of event blocks, so adding
       somebody looked nothing like coming back to edit them. */
    var primaryInput = rsvpEl('rsvpNameInput');
    var primaryName = primaryInput ? (primaryInput.value || '').trim() : '';

    _rsvpState.existingPlusOne = { guest_id: '', name: '' };
    _rsvpState.plusOneName = primaryName
      ? titleCase(primaryName) + "'s Plus One"
      : 'Your plus one';

    /* Remember what the guest has already answered. renderEventBlocks
       rewrites the whole list, so without this their Yes and their dish are
       wiped, and since the plus-one rows only show for events the guest is
       attending, nothing would appear at all. */
    var answers = {};
    document.querySelectorAll('#rsvpEventList .rsvp-event-block').forEach(function (b) {
      var id = b.getAttribute('data-event-id') || '';
      var att = b.querySelector('[data-field="attending"]');
      var ent = b.querySelector('[data-field="entree"]');
      answers[id] = {
        attending: att ? att.value : '',
        entree: ent ? ent.value : '',
      };
    });

    renderEventBlocks();

    document.querySelectorAll('#rsvpEventList .rsvp-event-block').forEach(function (b) {
      var id = b.getAttribute('data-event-id') || '';
      var prev = answers[id];
      if (!prev) return;
      var att = b.querySelector('[data-field="attending"]');
      var ent = b.querySelector('[data-field="entree"]');
      if (att && prev.attending) att.value = prev.attending;
      if (ent && prev.entree) ent.value = prev.entree;
    });
    // Over every block, so the plus-one rows and the "answer above first"
    // hint are resolved straight away rather than on the next change.
    document.querySelectorAll('#rsvpEventList .rsvp-event-block').forEach(applyEntreeGate);
    applyPrimaryDietaryGate();
    checkShowSubmit();

    if (btn) btn.style.display = 'none';
  }


  /* ── Submit ───────────────────────────────────────────────────────────── */
  function submitRSVP() {
    if (_isPreview) { rsvpNotice('RSVP is disabled in preview mode.'); return; }
    var btn = document.getElementById('rsvpSubmitBtn');
    if (!btn) return;

    var name = (rsvpEl('rsvpNameInput') || {}).value || '';
    var email = ((rsvpEl('rsvpEmail') || {}).value || '').trim();
    /* One message used to cover four different failures - no name, no match on
       the list, no email, malformed email - so a guest who had already been
       found by name and simply left the email blank was told to enter their
       name as it appears on the invitation. They would go back and retype a
       name that was never the problem. Say which one it is. */
    if (!name.trim()) {
      rsvpNotice('Please enter your name as it appears on the invitation.');
      return;
    }
    if (!_rsvpState.guestId) {
      rsvpNotice('Please choose your name from the list so we know which invitation is yours.');
      return;
    }
    if (!email) {
      rsvpNotice('Please add your email address so the couple can reach you.');
      return;
    }
    if (email.indexOf('@') < 1 || email.indexOf('.', email.indexOf('@')) < 0) {
      rsvpNotice('That email address does not look quite right - please check it.');
      return;
    }

    // Keep the theme's own wording so a reset can put it back rather than
    // inventing a label of its own.
    if (btn.dataset && !btn.dataset.idleLabel) btn.dataset.idleLabel = btn.textContent || 'Send my reply';
    btn.disabled = true;
    btn.textContent = 'Submitting...';

    var slug = window._weddingSlug || _liveSlug || '';
    var dietary = (rsvpEl('rsvpDietary') || {}).value || '';
    var message = (rsvpEl('rsvpMessage') || {}).value || '';

    // Plus-one and household answers ride along with the first event so they're
    // recorded once rather than duplicated per event.
    var extraGuests = [];
    // MP-628: the first required question somebody OTHER than the guest
    // replying left blank, as "Name: question". Checked once everyone is read.
    var _qaOtherMissing = '';
    /* A plus-one added on this visit and one that already existed are now the
       same thing: both answer on the event rows, so both are read below. The
       separate card this used to build no longer exists. */

    /* An existing plus-one answers inside the event blocks, so their choices
       are gathered from there. Without this, editing a reply lost them:
       the extras list above only ever holds a plus-one added on this visit. */
    if (_rsvpState.existingPlusOne) {
      var pEvents2 = [];
      document.querySelectorAll('#rsvpEventList .rsvp-plus-one-row').forEach(function (r) {
        /* MP-518. This used to skip every hidden row, which conflated two
           different things.

           A plus-one row is hidden when the primary's answer for that event
           is not "yes" (see the display assignment in the attendance
           handler). That covers both "the primary has not answered this one
           yet" and "the primary said no". Skipping both meant a guest
           re-submitting to add a single event sent only that event, and the
           backend, which replaced rather than merged, collapsed the
           plus-one's invitation to it.

           The backend merges now, so silence correctly means "no change".
           That makes the second case worse rather than better: a primary
           switching an event from yes to no would send nothing for it and
           the plus-one's old yes would survive the merge. So an explicit no
           is now sent as a no, and only genuinely unanswered events are left
           out. */
        var ownBlock = r.closest ? r.closest('.rsvp-event-block') : null;
        var ownAtt = ownBlock ? ownBlock.querySelector('[data-field="attending"]') : null;
        var ownVal = ownAtt ? (ownAtt.value || '').trim() : '';
        var hidden = r.style.display === 'none';
        if (hidden && ownVal !== 'no') return;       // not answered yet, leave it alone

        var sel = r.querySelector('[data-p-field="entree"]');
        var att = r.querySelector('[data-p-field="attending"]');
        pEvents2.push({
          event_id: r.dataset.eventId || '',
          // Their own answer: a plus-one can come to the reception and skip
          // the ceremony, so this is no longer always "yes". A plus-one does
          // not attend without the person who brought them, so a primary's
          // no is theirs too.
          attending: hidden ? 'no' : (att ? ((att.value || '').trim() || 'yes') : 'yes'),
          entree: hidden ? '' : (sel ? (sel.value || '').trim() : ''),
        });
      });
      if (pEvents2.length) {
        var pDietEl = document.querySelector('[data-p-field="dietary"]');
        var _pBox = document.querySelector('.rsvp-plus-one-dietary');
        var _pComing = pEvents2.some(function (e) { return e.attending === 'yes'; });
        var _pQa = rsvpCollectAnswers(_pBox && _pBox.style.display !== 'none' ? _pBox : null, 'data-pq-id');
        if (_pQa.missing && _pComing && !_qaOtherMissing) _qaOtherMissing = 'your plus one: ' + _pQa.missing;
        extraGuests.push({
          answers: _pQa.answers,
          name: _rsvpState.plusOneName && _rsvpState.plusOneName !== 'Your plus one'
            ? _rsvpState.plusOneName
            : (_rsvpState.existingPlusOne.name || ''),
          meal: _rsvpState.existingPlusOne.meal_preference || '',
          entree: pEvents2[0].entree,
          events: pEvents2,
          dietary_notes: pDietEl ? (pDietEl.value || '').trim() : '',
          // Update THIS record rather than matching on name. The name is
          // derived from the primary's, so any change to it created a second
          // plus-one instead of updating the first.
          guest_id: _rsvpState.existingPlusOne.guest_id || '',
        });
      }
    }

    var householdRsvps = [];
    var hList = rsvpEl('rsvpHouseholdList');
    if (hList) {
      hList.querySelectorAll('.rsvp-household-row').forEach(function (hr) {
        var gid = hr.dataset.guestId || '';
        if (!gid) return;

        /* One answer per event this member was invited to, mirroring the
           primary guest's `events` array. Unanswered events are dropped, not
           sent blank: the backend merges into fkrGs and an event that was never
           answered must leave whatever is already stored alone. */
        var hEvents = [];
        hr.querySelectorAll('.rsvp-household-event').forEach(function (blk) {
          var a = blk.querySelector('[data-h-field="attending"]');
          /* Every event is sent, answered or not.
             An unanswered event used to be left out of the payload, and the
             backend now REPLACES a guest's answers with what it receives. An
             omitted event would therefore read as "no answer" and wipe what
             they said last time, which is not what leaving a box alone means.
             Sending it blank says "still no answer" explicitly, and the
             backend stores nothing for it. Nobody is forced to fill anything
             in. */
          var v = a ? (a.value || '').trim() : '';
          var e = blk.querySelector('[data-h-field="entree"]');
          var lab = blk.querySelector('.rsvp-household-event-label');
          hEvents.push({
            event_id: blk.getAttribute('data-event-id') || '',
            event_name: lab ? lab.textContent : '',
            attending: v,
            entree_choice: e ? (e.value || '') : ''
          });
        });
        /* This member's own plus-one. Sent as an extra guest, the same way the
           primary's is, so one code path on the backend creates both. Their
           events follow the member's yes answers: a plus-one is not invited
           separately and comes to whatever the person bringing them attends. */
        var hpNameEl = hr.querySelector('[data-h-field="plus-one-name"]');
        var hpName = hpNameEl ? (hpNameEl.value || '').trim() : '';
        if (hpName) {
          var hpEvents = [];
          hr.querySelectorAll('.rsvp-hh-plus-one-row').forEach(function (pr) {
            if (pr.style.display === 'none') return;
            var sel = pr.querySelector('[data-hp-field="entree"]');
            var att = pr.querySelector('[data-hp-field="attending"]');
            hpEvents.push({
              event_id: pr.getAttribute('data-event-id') || '',
              attending: att ? ((att.value || '').trim() || 'yes') : 'yes',
              entree: sel ? (sel.value || '').trim() : '',
            });
          });
          if (hpEvents.length) {
            var hpDietEl = hr.querySelector('[data-h-field="plus-one-dietary"]');
            var hpExisting = hr.getAttribute('data-plus-one-id') || '';
            var _hpBox = hr.querySelector('.rsvp-hh-plus-one-dietary-wrap');
            var _hpComing = hpEvents.some(function (e) { return e.attending === 'yes'; });
            var _hpQa = rsvpCollectAnswers(_hpBox && _hpBox.style.display !== 'none' ? _hpBox : null, 'data-hpq-id');
            if (_hpQa.missing && _hpComing && !_qaOtherMissing) _qaOtherMissing = hpName + ': ' + _hpQa.missing;
            extraGuests.push({
              answers: _hpQa.answers,
              name: hpName,
              guest_id: hpExisting,
              meal: '',
              entree: hpEvents[0].entree,
              events: hpEvents,
              dietary_notes: hpDietEl ? (hpDietEl.value || '').trim() : '',
              // Whose guest this is, so the backend joins them to the right
              // person's party rather than the guest filling in the form.
              host_guest_id: gid,
            });
          }
        }

        var hDietaryEl = hr.querySelector('[data-h-field="dietary"]');
        /* Derived from the answers, not just read off the box. The gate hides
           and clears the field when someone stops attending, but a value set
           without firing a change event (or a race between the two) would
           otherwise still be submitted for a person who is not coming. Decide
           it here from the same answers the backend will see. */
        var hComing = hEvents.some(function (e) { return e.attending === 'yes'; });
        var hDietary = (hComing && hDietaryEl) ? (hDietaryEl.value || '').trim() : '';

        /* Still requires an event answer before this member is sent at all.
           A dietary note on its own is NOT enough, and deliberately so: the
           backend derives a member's RSVP status from `h.attending or
           data.attending`, so a row carrying only a note would inherit the
           SUBMITTER's answer and record a reply that member never gave. That
           inheritance has to go before a note-only row can be accepted; until
           then, dropping the note is the lesser harm of the two. */
        /* "Left entirely blank" now means no event ANSWERED, not an empty
           array. Every event is sent, so the array is never empty and this
           check would have stopped skipping anyone: a member nobody filled in
           would have been submitted with blank answers and had their record
           written. */
        var hAnswered = hEvents.filter(function (x) { return x.attending; });
        if (!hAnswered.length) return; // member left entirely blank — untouched

        // No longer rendered: the guest is not asked for a meal preference, so
        // the household is not either. Any value already on the record stays as
        // the planner set it rather than being blanked by an RSVP.
        var meal = hr.querySelector('[data-h-field="meal"]');
        /* The flat attending/entree fields are the first answer, kept only so a
           backend that has not been redeployed yet still records something sane.
           Same reasoning as the primary payload below — the two are separate
           deploys and the guest is the one who pays for a mismatch. */
        var _hBox = hr.querySelector('.rsvp-household-dietary');
        var _hQa = rsvpCollectAnswers(hComing && _hBox && _hBox.style.display !== 'none' ? _hBox : null, 'data-hq-id');
        if (_hQa.missing && hComing && !_qaOtherMissing) {
          var _hNm = hr.querySelector('.rsvp-household-name');
          var _hNmText = (_hNm && _hNm.firstChild && _hNm.firstChild.nodeType === 3) ? _hNm.firstChild.textContent.trim() : '';
          _qaOtherMissing = (_hNmText || 'another guest in your party') + ': ' + _hQa.missing;
        }
        householdRsvps.push({
          answers: _hQa.answers,
          guest_id: gid,
          attending: hEvents[0].attending,
          meal_preference: meal ? (meal.value || '') : '',
          entree_choice: hEvents[0].entree_choice,
          dietary_notes: hDietary,
          events: hEvents
        });
      });
    }

    /* MP-352 / MP-349. This built one payload PER EVENT and fired them all at
       /rsvp through Promise.all. Every one of them wrote the guest's single
       RSVP Status field, so a guest who accepted the ceremony and declined the
       dinner ended up with whichever request happened to land last — a race,
       and seating is downstream of that field.

       One request now carries every answer, which removes the race and is a
       prerequisite for per-event storage: N parallel read-modify-writes against
       one JSON field would lose answers outright rather than merely reorder
       them.

       event_id is the Events Masterlist record id. It was already sitting in
       the DOM (buildRsvpBlocks writes data-event-id) and was simply never sent
       — the old payload identified the event by its LABEL, which breaks the
       moment a couple renames an event. The label still rides along so the
       backend can fall back to name resolution for an event with no id. */
    var events = [];
    document.querySelectorAll('#rsvpEventList .rsvp-event-block').forEach(function (block) {
      var attendingEl = block.querySelector('[data-field="attending"]');
      // Sent whether answered or not; see the household loop above.
      var attending = attendingEl ? (attendingEl.value || '').trim() : '';
      var entreeEl = block.querySelector('[data-field="entree"]');
      var labelEl = block.querySelector('.rsvp-event-label');
      events.push({
        event_id: block.getAttribute('data-event-id') || '',
        event_name: labelEl ? labelEl.textContent : '',
        attending: attending,
        entree_choice: entreeEl ? (entreeEl.value || '') : ''
      });
    });

    /* Derived from the answers, not just read off the box - the same reasoning
       as the household equivalent. The gate hides and clears the field, but a
       value set without firing a change event would otherwise still be sent,
       putting a dietary requirement on the row of someone who is not coming.
       Decided here, after `events` is built, because that is where the answers
       are. */
    if (!events.some(function (e) { return e.attending === 'yes'; })) dietary = '';

    /* The first answer is mirrored onto the top-level fields so a backend that
       has not been redeployed yet still records something sane rather than
       rejecting the request outright. Deploy order is backend first, so this
       should never be exercised — it is here because the two are separate
       deploys and the guest is the one who pays for a mismatch. */
    /* `events.length === 0` is no longer a reason to refuse the submission.
       Since an empty invitation list stopped meaning "invited to everything",
       a guest the couple has not yet invited to anything sees no event
       questions at all - and the old "at least one event" check then made the
       form impossible to complete. They could not answer, and could not send.
       They still have things worth sending: their email, dietary requirements
       and a message for the couple. So the payload is built either way and the
       check below only fires when there ARE questions and none were answered. */
    /* The top-level fields summarise the guest, so they must describe an event
       they actually ANSWERED. events[0] is now whichever event happens to come
       first, answered or not, so reading it directly would report a blank
       answer for a guest who said yes to everything after it. */
    var answered = events.filter(function (x) { return x.attending; });
    var payloads = [{
      slug: slug,
      guest_name: name.trim(),
      guest_id: _rsvpState.guestId,
      attending: answered.length ? answered[0].attending : '',
      meal_preference: '',
      entree_choice: answered.length ? answered[0].entree_choice : '',
      email: email,
      dietary_notes: dietary,
      message: message,
      event_name: answered.length ? answered[0].event_name : '',
      events: events,
      plus_one: false,
      extra_guests: [],
      household_rsvps: []
    }];

    /* Only nag when there was something to answer. `askedCount` counts the
       questions actually on the page for this guest, so someone with no
       invitation is never told to answer questions they were never shown. */
    var askedCount = document.querySelectorAll(
      '#rsvpEventList .rsvp-event-block [data-field="attending"]').length;
    if (askedCount > 0 && !answered.length && !householdRsvps.length) {
      rsvpNotice('Please let us know whether you can attend at least one event.');
      btn.disabled = false;
      btn.textContent = 'Send My RSVP';
      return;
    }
    payloads[0].plus_one = extraGuests.length > 0;
    payloads[0].extra_guests = extraGuests;
    payloads[0].household_rsvps = householdRsvps;

    /* MP-628: the couple's own questions. A required one is only insisted on
       for a guest who is coming to something: someone sending regrets is not
       held up over a song request. Sent only when there is an answer, so the
       request is byte for byte what it was on a site with no questions. */
    var _qa = rsvpCollectAnswers(document.getElementById('rsvpQuestions'), 'data-q-id');
    var _coming = answered.some(function (x) { return String(x.attending).toLowerCase() === 'yes'; });
    var _qaMissing = (_qa.missing && _coming) ? _qa.missing : _qaOtherMissing;
    if (_qaMissing) {
      rsvpNotice('Please answer' + ((_qa.missing && _coming) ? ': ' : ' for ') + _qaMissing);
      btn.disabled = false;
      btn.textContent = (btn.dataset && btn.dataset.idleLabel) || 'Send My RSVP';
      return;
    }
    if (Object.keys(_qa.answers).length) payloads[0].answers = _qa.answers;
    // Nobody answered anything: leave the request exactly as it was before.
    extraGuests.concat(householdRsvps).forEach(function (x) {
      if (x && x.answers && !Object.keys(x.answers).length) delete x.answers;
    });

    Promise.all(payloads.map(function (body) {
      return fetch(API + '/rsvp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (json) {
          return { ok: res.ok, json: json };
        });
      }).catch(function () {
        return { ok: false, json: {} };
      });
    })).then(function (results) {
      // One request now, carrying every event (see the payload build above), so
      // there is a single result. The max-not-sum rule is kept because the
      // response still reports how many PEOPLE were recorded, and a couple of
      // two answering for two events must not be told four RSVPs landed —
      // MP-342. Left as a loop so an older cached bundle that still posts one
      // request per event is reported correctly too.
      var anyOk = false, failMsg = null, total = 0;
      results.forEach(function (r) {
        if (r.ok) {
          anyOk = true;
          if (r.json && typeof r.json.total === 'number' && r.json.total > total) {
            total = r.json.total;
          }
        } else if (!failMsg) {
          failMsg = (r.json && r.json.detail) || null;
        }
      });
      if (!anyOk) throw new Error(failMsg || 'RSVP submission failed.');

      /* The banner describes the reply this submission has just replaced, and
         the "Not X?" link offers to change who is answering. Neither belongs
         beside a thank-you. Both return on the next search. */
      setStatus('', '');
      var notYouEl = document.getElementById('mpNotYou');
      if (notYouEl && notYouEl.parentNode) notYouEl.parentNode.removeChild(notYouEl);

      /* MP-517. Order matters here, and it used to be wrong.

         The old sequence revealed the thank-you, started a smooth
         scrollIntoView toward it, and only then hid the submit button and the
         answers block. Hiding the answers removes most of the page from
         layout, so everything below it shifts up by hundreds of pixels while
         the scroll is still animating toward coordinates that no longer
         exist. That is the flicker, and it is why the page settles above the
         confirmation with the guest left to scroll down and find it.

         So: collapse first, reveal second, measure and scroll last, on the
         next frame so the browser has recomputed layout before anything is
         measured.

         Not scrollIntoView, for the reason given on scrollToSection below:
         inside a frame it walks every scrollable ancestor and moves the wrong
         one. The rest of this file scrolls by hand and so does this now. */
      btn.style.display = 'none';
      var answers = rsvpEl('rsvpAnswers');
      if (answers) answers.style.display = 'none';

      var successEl = document.getElementById('rsvpSuccess');
      if (successEl) {
        if (total > 1) {
          var msgEl = successEl.querySelector('.rsvp-success-msg');
          /* Not "RSVPs". Every template sets this line in the same display
             face as the "Rsvp Please" heading, and four capitals in a row is
             close to unreadable in a script face - which is exactly why the
             heading is not capitalised either. Match the heading. */
          var text = "Thank you! We've recorded Rsvps for " + total + ' people.';
          if (msgEl) msgEl.textContent = text;
          else successEl.textContent = text;
        }
        successEl.style.display = 'block';
        requestAnimationFrame(function () {
          requestAnimationFrame(function () {
            try {
              var box = successEl.getBoundingClientRect();
              var top = box.top + (window.pageYOffset || document.documentElement.scrollTop || 0);
              /* Sits a little below the top of the viewport rather than
                 centered: the thank-you is the last thing on the page now, so
                 centering it can leave a screen of blank space beneath. */
              window.scrollTo({ top: Math.max(0, top - 80), behavior: 'smooth' });
            } catch (e) {
              try { successEl.scrollIntoView(); } catch (e2) {}
            }
          });
        });
      }
    }).catch(function (err) {
      rsvpNotice('Sorry, ' + (err && err.message ? err.message : 'something went wrong submitting your RSVP. Please try again.'));
      btn.disabled = false;
      btn.textContent = 'Send My RSVP';
    });
  }

  /* ==========================================================================
     CUSTOM FONT
     ==========================================================================
     Applied centrally so every template honours the couple's font choice —
     Golden Hour and Heirloom Bloom previously ignored it entirely.
  ========================================================================== */
  var CURSIVE_FONTS = ['Dancing Script', 'Pacifico', 'Great Vibes', 'Sacramento', 'Allura', 'Parisienne'];

  /* ── COLOUR CONTROLS ────────────────────────────────────────────────────────
     The editor offers Background, Accent and Text. Applying them was left to
     each template and had drifted badly:

       * Four templates (Regal Boho, Sage and Still, Vintage Love Story,
         Whimsical Romance) read the values and did nothing with them, so those
         controls were inert — change a colour, nothing happens, before or after
         saving.
       * The six that did apply them had Background and Accent the wrong way
         round: primary_color (labelled Background) was wired to the template's
         BRAND colour, and accent_color to the page ground.

     Applied here instead, once, using the variable names the runtime already
     knows: footerVars.bg is each template's page ground and footerVars.ink its
     text colour. Templates keep their own handling; this runs after
     hydrateTemplate so it wins, and setting nothing when a value is empty means
     the template's own palette still shows through. */
  /* MP-357, second half. "Text color only adjusts the color of some text" was
     read as a contrast decision. It was not: in four templates `ink` pointed at
     a --text variable that duplicated the real body tone's hex and carried
     almost none of the copy. Coastal Chic set 14 declarations in var(--navy)
     and 1 in var(--text), so the control moved one of fifteen. Those templates
     now put their body copy on --text, so `ink` reaches all of it.

     `ink2` is the tone used for text sitting ON a dark panel or photograph.

     Both are now dedicated variables — --ink and --on-dark — declared in every
     template beside the tone they were split from and used ONLY in `color:`
     declarations. That is the point: the tones they came from also paint
     panels, borders and rules, so while a control wrote to the shared variable,
     changing the text colour repainted the design. Whimsical Romance was the
     worst of it, with --burgundy setting 25 text declarations AND 14 panels, so
     "change the text" meant "repaint the site". A couple can now change either
     text tone and move nothing but text.

     `ink3` is a third text tone, and it is the one place where the SOURCE is
     genuinely per-template: some designs set their headings in the brand
     colour, some have a dedicated muted grey, and Golden Hour has only two text
     tones at all - its --ink3 is declared so the control exists and moves
     nothing. The variable is still called --ink3 everywhere, so only this table
     knows the difference.

     `accent2` is the design's SECOND fill — the other colour it paints panels
     and blocks with, as distinct from the brand accent. Heirloom Bloom's is the
     mustard --gold behind the registry and the couple's initials, which no
     control reached. Unlike the text roles it is NOT split into a dedicated
     variable: it paints, and it is allowed to letter too — Heirloom Bloom's
     mustard draws the couple's initials in the same tone as the panel, and a
     couple changing that colour means both.

     `accent3` is OPTIONAL and exists on four templates only, checked against
     the designs: Heirloom Bloom's grey-green --gray behind the RSVP block and
     its Book Now buttons; Sage & Still's --dark-green buttons and menu drawer,
     which its own design note lists as one of five colours; Whimsical
     Romance's --yellow, a full band behind Hotel Details and RSVP; and Regal
     Boho's --olive frame and rules. The other six genuinely paint with two
     colours and a ground, so their control is hidden rather than wired to
     something that does not exist.

     The names are the same in all ten templates, so nothing downstream has
     to special-case a design. Keep TEMPLATE_PALETTES in Website.txt in step:
     this decides which variable moves, that decides which colour the picker
     opens on. */
  /* MP-910. On Black Tie Timeless the copy on dark bands is a spec tone set
     apart from --on-dark, so it has its own variable and Text2 writes both. On
     the other templates that copy reads --on-dark itself - Coastal Chic's in
     its spec ivory rather than the pure white it had, which is in no spec. */
  var TEMPLATE_COLOR_VARS = {
    pressedpetals:       { bg: '--offwhite', accent: '--olive',      ink: '--ink',     ink2: '--on-dark', ink3: '--ink3', accent2: '--white' },
    heirloombloom:       { bg: '--offwhite', accent: '--berry',      ink: '--ink',     ink2: '--on-dark', ink3: '--ink3', accent2: '--gold', accent3: '--gray' },
    blacktietimeless:    { bg: '--offwhite', accent: '--black',      ink: '--ink',     ink2: ['--on-dark', '--on-dark-copy'], ink3: '--ink3', accent2: '--white' },
    goldenhour:          { bg: '--white',    accent: '--blue',       ink: '--ink',     ink2: '--on-dark', ink3: '--ink3', accent2: '--dark' },
    /* accent is --green-gray, and --sage is the highlight.

       Reverted. --sage does paint the Weekend band, so on the page it is the
       larger of the two, and for a moment accent pointed at it. But every tone
       derived from the accent inherits that choice, and on #a8a99b the Save the
       Date motif stops reading: it is a pale mark and the sage is pale too. The
       darker green-gray carries it. Worth knowing if this is ever revisited:
       "Main Color" therefore moves the rules and hovers rather than the band. */
    sageandstill:        { bg: '--offwhite', accent: '--green-gray', ink: '--ink',     ink2: '--on-dark', ink3: '--ink3', accent2: '--sage', accent3: '--dark-green' },
    /* Accent was --blue, which paints exactly one rule: .rsvp-section. A
       couple moving the Accent slider saw almost nothing change, which reads
       as broken rather than as subtle. --black carries the design - six rules,
       the buttons and their hovers - so it takes the slot, and --blue moves
       down. --white was mapped to nothing at all, so five rules of this
       template could not be recoloured by anyone; it takes the free slot. */
    modernminimal:       { bg: '--ivory',    accent: '--black',      ink: '--ink',     ink2: '--on-dark', ink3: '--ink3', accent2: '--blue',     accent3: '--white' },
    /* SWAPPED, and this is the one the colour panel reports were about.
       --rose paints body, .hero-wrap, .home-block and .our-story: it IS the
       page ground. It was wired to Accent, and --ivory - which paints the
       drawer and the buttons - was wired to Site Background. So moving Site
       Background changed the buttons, and moving Accent repainted the whole
       page. Both sliders did the other one's job.

       Checked by rule rather than by eye now: a gate reads which variable each
       template paints <body> with and requires bg to be that one. This was the
       only template of the ten that failed it. */
    /* ink drives TWO variables here. This design paints <body> with --text and
       everything else with --ink; the two hold the same colour, so the split is
       invisible until a couple moves Text1 and watches the body copy stay put.
       That is MP-910 on this template: some text changed and some did not, with
       no pattern a couple could see. A slot may name an array. */
    whimsicalromance:    { bg: '--rose',     accent: '--burgundy',   ink: ['--ink', '--text'], ink2: '--on-dark', ink3: '--ink3', accent2: '--ivory',    accent3: '--yellow' },
    coastalchic:         { bg: '--ivory',    accent: '--navy',       ink: '--ink',     ink2: '--on-dark', ink3: '--ink3', accent2: '--white' },
    /* --black painted the Submit button and was mapped to nothing, so that one
       control could not be recoloured. It takes the free slot. */
    vintagelovestory:    { bg: '--ivory',    accent: '--brown',      ink: '--ink',     ink2: '--on-dark', ink3: '--ink3', accent2: '--blue',     accent3: '--black' },
    regalboho:           { bg: '--ivory',    accent: '--beige',      ink: '--ink',     ink2: '--on-dark', ink3: '--ink3', accent2: '--burgundy', accent3: '--olive' },
  };

  /* ── SCROLL TO A SECTION ON REQUEST ────────────────────────────────────────
     The editor asks the preview to bring a section into view when the couple
     toggles it or starts typing into it, so they can see the thing they are
     editing without hunting for it.

     Section anchors differ per template — the same section is #need-to-know in
     one, #ntk in another and #faq-section in a third — so the editor sends a
     SEMANTIC key and the resolution lives here, where template knowledge
     belongs. Candidates are tried in order; missing sections are simply
     ignored, because three templates have no separate accommodations anchor. */
  var SECTION_ANCHORS = {
    home:           ['hero', 'home'],
    story:          ['our-story', 'story'],
    wedding:        ['events-primary', 'wedding', 'event-schedule', 'event-details', 'weekend', 'itinerary'],
    other_events:   ['other-events', 'events'],
    accommodations: ['accommodations'],
    travel:         ['travel-section', 'travel', 'travel-standalone'],
    faqs:           ['need-to-know', 'ntk', 'faq-section'],
    things_to_do:   ['things-to-do'],
    gallery:        ['gallery'],
    registry:       ['registry-section', 'registry', 'registry-wrap'],
    rsvp:           ['rsvp']
  };

  /* ── AN EMPTY SECTION COLLAPSES ───────────────────────────────────────────
     MP-329, MP-901, MP-904. Every section starts seeded, so a field that
     arrives empty can only mean the couple emptied it - there is no "never
     filled in" to tell apart. Empty therefore means gone, everywhere, and the
     Design toggle is the only other thing that hides a section.

     It was none of those things. Some templates kept their shipped placeholder
     and showed stock event names over an empty box; others collapsed; Our
     Story collapsed only on a second clear, because the first left a filler
     <br> behind and that is not nothing to an `if (d.story)` test. Three
     reports, one rule missing.

     Central rather than per template: there are about fifty `if (d.field)`
     guards across the ten designs, in several shapes and with no else. Hiding
     the section afterwards says the same thing once.

     NOT listed here: gallery, which has photographs rather than copy, and
     registry and rsvp, which are worth showing with no words in them - a
     clickable registry title and a form. Those are the alwaysValid sections in
     the editor's own list, and this is the same judgement. */
  var SECTION_CONTENT = {
    story:          ['story'],
    wedding:        ['weddings_info'],
    other_events:   ['events_info'],
    /* ONE PAIR FOR BOTH KEYS. Accommodations and Travel are a single section
       now, fed by a single box that the runtime cuts into a hotel card and a
       flights card - so either half being filled means the section has content.

       Keeping them separate took the band down whenever one half was empty,
       and on the designs where #accommodations IS the travel band that hid a
       section with the couple's flights in it. */
    accommodations: ['accommodation_info', 'travel_info'],
    travel:         ['travel_info', 'accommodation_info'],
    faqs:           ['faqs'],
    things_to_do:   ['things_to_do']
  };

  /* Markup with no words in it is empty. The editor leaves a filler <br> at the
     end of a box, and a cleared box can hold nothing else - which is why Our
     Story needed clearing twice before it went. */
  function _hasText(html) {
    return !!String(html || '')
      .replace(/<[^>]*>/g, '')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /* MP-911. A section the couple switched OFF has to go, whatever the template
     does about it.

     Templates gate their own sections on the toggle, and they do it
     inconsistently: some skip populating but leave the shipped markup standing,
     so Travel kept showing a Hotel card and the FAQ heading stayed up with its
     questions gone. Doing it here means one rule for ten designs, and the same
     rule whether the section was switched off or emptied.

     Every anchored section, not just the ones with a content field: Registry,
     RSVP and Gallery are exempt from the EMPTY test - a form and a gift list
     are worth showing with no words in them - but nothing is exempt from the
     couple having switched it off. */
  function collapseEmptySections(d) {
    if (!d) return;
    try {
      var menu = d.menu_config || {};
      Object.keys(SECTION_ANCHORS).forEach(function (key) {
        if (key === 'home') return;              /* never hidden */
        if (menu[key] !== false) return;
        /* Travel and Accommodations are one band fed by one box, so the travel
           toggle governs both anchors - hiding one and not the other would
           leave half a section behind. */
        _hideSection(key);
        if (key === 'travel') _hideSection('accommodations');
        if (key === 'accommodations') _hideSection('travel');
      });
      /* MP-901 / MP-904, decided: ONLY the Design toggle hides a section. An
         emptied section used to collapse (and come back when the couple typed),
         except Registry and RSVP - two rules where couples expect one. Now an
         emptied section stays, heading and all, and only what is under the
         heading is put away: the design's own sample copy, which a template
         leaves standing when its field is empty, must not show as theirs. */
      Object.keys(SECTION_CONTENT).forEach(function (key) {
        if (menu[key] === false) return;          /* already hidden above */
        var fields = SECTION_CONTENT[key];
        var any = fields.some(function (f) { return _hasText(d[f]); });
        if (any) _unemptySection(key);
        else _emptySection(key);
      });
      _travelWhenEmpty(d, menu);
    } catch (e) {}
  }

  /* An EMPTY Travel box, done one way on every design (as tested on Pressed
     Petals): no cards, so no separators or columns - only a heading; never two
     headings where a design has a Travel AND an Accommodations area; and the
     booking link, if there is one, still shown as the design's own Book Now -
     under the heading, or on its own where the design has none. All of it is
     undone as soon as the box has words in it again. */
  var _travelEmptyHidden = [], _travelEmptyShown = [];
  /* Undone at the START of every hydrate, before the template draws - undone
     after it, it overrode the template's own choices for the new content (a
     Travel section put back to hidden just as the template showed it). */
  function _travelEmptyUndo() {
    _travelEmptyHidden.forEach(function (el) { try { el.style.display = ''; } catch (e) {} });
    _travelEmptyShown.forEach(function (el) { try { el.style.display = 'none'; el.removeAttribute('data-mp-empty-shown'); } catch (e) {} });
    _travelEmptyHidden = []; _travelEmptyShown = [];
    Array.prototype.forEach.call(document.querySelectorAll('.mp-empty-book'), function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-mp-travel-lone]'), function (n) { n.removeAttribute('data-mp-travel-lone'); });
  }
  /* A separator only between two cards: a design that draws a divider between
     its hotel and flights columns on the wrapper round both (Pressed Petals'
     .accom-pair) drew it with one column showing, or none - a line separating
     nothing. Marked here; the stylesheet drops the wrapper's drawn decoration. */
  function _travelLonePair() {
    var secs = [];
    ['travel', 'accommodations'].forEach(function (key) {
      (SECTION_ANCHORS[key] || []).forEach(function (id) { var el = document.getElementById(id); if (el && secs.indexOf(el) === -1) secs.push(el); });
    });
    if (secs.length < 2) return;
    var pair = secs[0].parentElement;
    while (pair && pair !== document.body && !secs.every(function (el) { return pair.contains(el); })) pair = pair.parentElement;
    if (!pair || pair === document.body) return;
    var shown = secs.filter(function (el) {
      return el.getClientRects().length > 0 && getComputedStyle(el).display !== 'none' &&
             _hasText(el.textContent) && !el.hasAttribute('data-mp-empty-shown');
    }).length;
    if (shown < 2) pair.setAttribute('data-mp-travel-lone', '1');
    else pair.removeAttribute('data-mp-travel-lone');
  }
  function _travelWhenEmpty(d, menu) {
    _travelEmptyUndo();           /* in case no hydrate ran it (a second pass) */
    try { _travelWhenEmptyInner(d, menu); } finally { try { _travelLonePair(); } catch (e) {} }
  }
  function _travelWhenEmptyInner(d, menu) {
    if (menu.travel === false) return;
    if (_hasText(d.travel_info) || _hasText(d.accommodation_info)) return;
    var vis = function (el) { return !!el && el.getClientRects().length > 0 && getComputedStyle(el).display !== 'none'; };
    var secs = [];
    ['travel', 'accommodations'].forEach(function (key) {
      (SECTION_ANCHORS[key] || []).forEach(function (id) {
        var el = document.getElementById(id);
        if (el && secs.indexOf(el) === -1) secs.push(el);
      });
    });
    /* One heading at most: the first visible section keeps it; any other visible
       one goes. */
    var keep = null;
    secs.forEach(function (el) {
      if (!vis(el)) return;
      if (!keep) { keep = el; return; }
      if (keep.contains(el) || el.contains(keep)) return;
      el.style.display = 'none';
      _travelEmptyHidden.push(el);
    });
    var url = String(d.accommodation_url || d.travel_url || '').trim();
    if (!url) return;
    /* No section showing (a design with no Travel heading): the first one that
       exists is shown for the button alone, its own content put away. */
    if (!keep) {
      for (var i = 0; i < secs.length && !keep; i++) {
        var el = secs[i];
        Array.prototype.forEach.call(el.children, function (c) {
          if (c.style.display !== 'none') { c.style.display = 'none'; _travelEmptyHidden.push(c); }
        });
        if (el.style.display === 'none') { el.style.display = ''; _travelEmptyShown.push(el); }
        el.setAttribute('data-mp-empty-shown', '1');
        keep = el;
      }
    }
    if (!keep) return;
    /* The design's own Book Now: its sample button, even hidden, carries every
       class and style the design gives one. Copied, pointed at the link. */
    var src = null;
    Array.prototype.forEach.call(document.querySelectorAll('a, button'), function (a) {
      if (!src && /book\s*now/i.test(a.textContent || '') && !a.closest('.mp-empty-book')) src = a;
    });
    var btn;
    if (src) { btn = src.cloneNode(true); btn.removeAttribute('id'); btn.style.display = ''; btn.style.visibility = ''; }
    else { btn = document.createElement('a'); btn.textContent = 'Book Now'; }
    if (btn.tagName === 'A') { btn.setAttribute('href', url); btn.setAttribute('target', '_blank'); btn.setAttribute('rel', 'noopener'); }
    var wrap = document.createElement('div');
    wrap.className = 'mp-empty-book';
    wrap.style.cssText = 'display:flex;justify-content:center;padding:1.2rem 1rem 2rem;position:relative;z-index:2;';
    wrap.appendChild(btn);
    keep.appendChild(wrap);
  }

  /* What _emptySection put away, per section, so it can be given back exactly -
     the same discipline as _blankedNodes: never reveal something the template
     hid for its own reasons. */
  var _emptiedNodes = {};

  /* Keep the section and its heading; put away everything else in it. The
     heading's own wrapper (a .sec-head with its rule, an oval title shell)
     stays whole - it is found the way _blankHeading finds it. A section whose
     template collapsed it for an empty field is shown again. */
  function _emptySection(key) {
    var ids = SECTION_ANCHORS[key] || [];
    for (var i = 0; i < ids.length; i++) {
      var sec = document.getElementById(ids[i]);
      if (!sec) continue;
      var saved = _emptiedNodes[key] || { nodes: [], sec: null };
      var head = null;
      try { head = _headingNode(sec); } catch (e) {}
      /* A hidden element with NO heading is not an emptied section: it is a
         design's own placeholder - Modern Minimal's #accommodations, an empty
         anchor it always hides, its Travel living in #travel-section. Showing
         it put a blank band on the page, and an address ending in
         #accommodations landed on that band, just above The Main Event. With
         no heading there is nothing to show anyway, so it is left as the
         template made it. */
      if (sec.style.display === 'none' && !head) return;
      /* The template may have collapsed it for the empty field - and the Design
         switch may have hidden it since. It is on (switched-off sections never
         reach here), so it is shown EVERY time. Showing it only the first time
         left it hidden after off-then-on: the menu link came back, pointing at
         a section that was not there, and clicking it did nothing. */
      if (sec.style.display === 'none') {
        if (!saved.sec) saved.sec = { el: sec, prev: 'none' };
        sec.style.display = '';
      }
      var wrap = head;
      while (wrap && wrap.parentNode && wrap.parentNode !== sec &&
             (wrap.parentNode.textContent || '').trim() === (head.textContent || '').trim()) {
        wrap = wrap.parentNode;
      }
      var path = [];
      for (var a = wrap; a && a !== sec; a = a.parentNode) path.push(a);
      var parents = [sec].concat(path.slice(1).reverse());   /* sec ... wrap's parent */
      parents.forEach(function (p) {
        Array.prototype.slice.call(p.children).forEach(function (c) {
          if (path.indexOf(c) !== -1) return;
          if (/^(SCRIPT|STYLE|TEMPLATE)$/.test(c.tagName)) return;
          if (c.style.display === 'none') return;     /* hidden already, not by us */
          /* MP-1007. Never the couple's names: Regal Boho sets them inside Our
             Story, which has no heading of its own, so clearing the story put
             the names away with it - in the preview and on the live site. */
          var _isNames = function (e) { return /names/i.test((e.id || '') + ' ' + (typeof e.className === 'string' ? e.className : '')); };
          if (_isNames(c) || (c.querySelector && Array.prototype.some.call(c.querySelectorAll('[id],[class]'), _isNames))) return;
          saved.nodes.push({ el: c, prev: c.style.display });
          c.style.display = 'none';
        });
      });
      _emptiedNodes[key] = saved;
      return;
    }
  }

  function _unemptySection(key) {
    var saved = _emptiedNodes[key];
    if (!saved) return;
    saved.nodes.forEach(function (n) { try { n.el.style.display = n.prev || ''; } catch (e) {} });
    /* The section's own display is left to the template now that it has
       content again: putting back the collapse it made for the empty field
       would hide a section with text in it. */
    delete _emptiedNodes[key];
  }

  /* The first anchor that exists, then stop. The lists are fallbacks for
     designs that name a section differently, not several sections to hide at
     once - and on the merged designs #accommodations is a live anchor inside
     the Travel band. */
  function _hideSection(key) {
    var ids = SECTION_ANCHORS[key] || [];
    for (var i = 0; i < ids.length; i++) {
      var el = document.getElementById(ids[i]);
      if (el) { el.style.display = 'none'; return; }
    }
  }

  function scrollToSection(key) {
    var ids = SECTION_ANCHORS[key];
    if (!ids) return false;
    for (var i = 0; i < ids.length; i++) {
      var el = document.getElementById(ids[i]);
      /* A section that is toggled off is display:none and has no box, so
         scrolling to it would land nowhere. Skip to the next candidate. */
      if (!el || !el.offsetParent && getComputedStyle(el).display === 'none') continue;
      /* NOT scrollIntoView. In a frame it walks every scrollable ancestor,
         including ones in the PARENT document, so asking the preview to move
         dragged the editor panel around it — visible in Firefox in particular.
         Scrolling this document's own window can't cross the frame boundary. */
      try {
        var box = el.getBoundingClientRect();
        var y = box.top + (window.pageYOffset || document.documentElement.scrollTop || 0);
        window.scrollTo({ top: y, behavior: 'smooth' });
      } catch (e) {
        try {
          var b2 = el.getBoundingClientRect();
          window.scrollTo(0, b2.top + (window.pageYOffset || 0));
        } catch (e2) { return false; }
      }
      return true;
    }
    return false;
  }

  /* ── MP-315: MARK WHAT A TOGGLE JUST DID ───────────────────────────────────
     Switching a section ON scrolls to it, which explains itself. Switching one
     OFF leaves nothing to scroll to: the page silently gets shorter, possibly
     off screen, and the couple cannot tell whether they hit the right switch.

     So capture where the section IS at the moment the message arrives — the
     editor sends this before the hydrate that hides it — and leave a dashed
     outline with its name in that spot for a moment. Transient on purpose: a
     permanent label would sit on top of the design in the one place meant to
     show the couple what their guests see. */
  function markSection(key, label, on) {
    var ids = SECTION_ANCHORS[key];
    if (!ids) return;
    var el = null;
    for (var i = 0; i < ids.length && !el; i++) {
      var c = document.getElementById(ids[i]);
      if (c && (c.offsetParent || getComputedStyle(c).display !== 'none')) el = c;
    }
    /* A section with no content stays hidden even when switched on, and a
       section already hidden has no box to outline. Say what happened anyway,
       or the toggle looks broken — which is what Other Events looked like. */
    if (!el) { _floatSectionNote(label, on); return; }

    var box = el.getBoundingClientRect();
    var top = box.top + (window.pageYOffset || document.documentElement.scrollTop || 0);

    var mark = document.createElement('div');
    mark.setAttribute('data-mp-section-mark', '1');
    mark.style.cssText = [
      'position:absolute',
      'left:0', 'right:0',
      'top:' + Math.round(top) + 'px',
      'height:' + Math.max(64, Math.round(box.height)) + 'px',
      'border:2px dashed ' + (on ? '#4B5244' : '#C0892A'),
      'border-radius:10px',
      'background:' + (on ? 'rgba(75,82,68,0.08)' : 'rgba(192,137,42,0.10)'),
      'display:flex', 'align-items:center', 'justify-content:center',
      'pointer-events:none', 'z-index:2147483000',
      'opacity:0', 'transition:opacity 180ms ease'
    ].join(';');

    var tag = document.createElement('span');
    tag.textContent = (label || 'Section') + (on ? ' added' : ' removed');
    tag.style.cssText = [
      'font-family:"Open Sans",system-ui,sans-serif', 'font-size:12px', 'font-weight:600',
      'letter-spacing:0.04em', 'padding:5px 12px', 'border-radius:999px',
      'color:#FFFFFF', 'background:' + (on ? '#4B5244' : '#C0892A'),
      'box-shadow:0 2px 10px rgba(0,0,0,0.18)'
    ].join(';');
    mark.appendChild(tag);

    /* Previous marks go first, or a run of quick toggles stacks them up. */
    var old = document.querySelectorAll('[data-mp-section-mark]');
    for (var j = 0; j < old.length; j++) old[j].parentNode.removeChild(old[j]);
    document.body.appendChild(mark);

    try { window.scrollTo({ top: Math.max(0, top - 60), behavior: 'smooth' }); } catch (e) {}
    requestAnimationFrame(function () { mark.style.opacity = '1'; });
    setTimeout(function () {
      mark.style.opacity = '0';
      setTimeout(function () { if (mark.parentNode) mark.parentNode.removeChild(mark); }, 220);
    }, 1600);
  }

  function _floatSectionNote(label, on) {
    var old = document.querySelectorAll('[data-mp-section-mark]');
    for (var j = 0; j < old.length; j++) old[j].parentNode.removeChild(old[j]);

    var tag = document.createElement('div');
    tag.setAttribute('data-mp-section-mark', '1');
    tag.textContent = (label || 'Section') + (on ? ' added' : ' removed') +
                      (on ? ', add content to see it' : '');
    tag.style.cssText = [
      'position:fixed', 'top:16px', 'left:50%', 'transform:translateX(-50%)',
      'font-family:"Open Sans",system-ui,sans-serif', 'font-size:12px', 'font-weight:600',
      'letter-spacing:0.04em', 'padding:7px 14px', 'border-radius:999px',
      'color:#FFFFFF', 'background:' + (on ? '#4B5244' : '#C0892A'),
      'box-shadow:0 2px 12px rgba(0,0,0,0.22)', 'pointer-events:none',
      'z-index:2147483000', 'opacity:0', 'transition:opacity 180ms ease'
    ].join(';');
    document.body.appendChild(tag);
    requestAnimationFrame(function () { tag.style.opacity = '1'; });
    setTimeout(function () {
      tag.style.opacity = '0';
      setTimeout(function () { if (tag.parentNode) tag.parentNode.removeChild(tag); }, 220);
    }, 1600);
  }

  /* ── SECTION HEADINGS ──────────────────────────────────────────────────────
     The couple can rename a section. Applied centrally, against the same anchor
     table the scrolling uses, so no template needs to know about it.

     Headings are marked up inconsistently: a <div class="story-title">, an <h2
     class="ntk-title">, or Sage and Still's oval title wrapped in spans between
     two decorative rules. Setting textContent on the outer element would delete
     those rules, so find the innermost element that holds the whole heading and
     write to that one. */
  function _headingNode(section) {
    var el = null;
    try {
      var cands = section.querySelectorAll('h1,h2,h3,h4,[class*="title"],[class*="Title"]');
      for (var i = 0; i < cands.length; i++) {
        var c = cands[i];
        if (c.closest && c.closest('.mp-std-top,.mp-std-bottom,.mp-brand-footer')) continue;
        /* A column, card, item or event title is CONTENT - one of several
           inside the section - not the section's own heading. Pressed Petals'
           accommodations band has no heading of its own; "Hotel" and "Flights"
           are the two column titles, and reading one of them as the section
           heading made the Content tab label that section "Hotel" and offered
           no way to edit the word. Those titles come from the couple's copy
           now, so the section falls back to its own name. */
        var cn = String(c.className || '');
        if (/(^|[\s-])(col|card|item|event|slide|cell)-title/i.test(cn)) continue;
        /* A wrapper around ARTWORK is not the heading either.

           Whimsical Romance draws its itinerary title as an SVG textPath with
           a screen-reader <h2> beside it carrying the same words, both inside
           one .itinerary-title-wrap. That wrapper matched on [class*="title"]
           and holds BOTH copies, so it reported "Weekend Itinerary Weekend
           Itinerary" to the Content tab - and once that doubled string came
           back as the section's heading, _writeHeading set textContent on the
           wrapper and replaced the arched artwork with the doubled words as
           plain text. The loop closed and it was on screen.

           Skipping the wrapper leaves the <h2> as the candidate: it reports
           the right words, and writing to it cannot destroy anything. The
           arched title stays as drawn, which it has to - the words live inside
           a path and are not editable at all. */
        try { if (c.querySelector && c.querySelector('svg')) continue; } catch (e) {}
        try { if (c.closest && c.closest('svg')) continue; } catch (e) {}
        /* The couple's NAMES are not a section heading. Regal Boho's Our Story
           opens with <h1 class="our-story-names">, so the Content tab labelled
           that section with the sample couple's names and offered no way to
           edit the word - and anything writing a heading here would have
           written over the couple's own names. Falls through to the section's
           own name, as the accommodations case above does. */
        if (/(^|[\s-])(names|couple-name|couple-names)(\s|$)/i.test(cn)) continue;
        var t = (c.textContent || '').trim();
        if (t && t.length <= 60) { el = c; break; }
      }
    } catch (e) { return null; }
    /* MP-1003. No heading inside: the title block just BEFORE it, if there is
       one. Vintage Love Story's #registry-section is the button itself, and its
       heading (the oval title) sits in the band just ahead of it - so a rename
       renamed the menu link and stopped, never reaching the heading. Only a
       sibling whose class names it a title counts; nothing else is taken. */
    if (!el) {
      /* ...looking back past the couple's note: the registry's order is heading,
         note, button (MP-907), so the title block is two siblings before the
         button, not one. Up to three back, title blocks only. */
      var prev = section.previousElementSibling;
      for (var _k = 0; prev && _k < 3 && !el; _k++, prev = prev.previousElementSibling) {
        if (/title/i.test(typeof prev.className === 'string' ? prev.className : '')) {
          el = /^H[1-4]$/.test(prev.tagName) ? prev
             : (prev.querySelector('h1, h2, h3, h4, [class*="title"]:not([class*="line"])') || prev);
        }
      }
    }
    if (!el) return null;
    /* Descend while a single child still carries the whole text, so decorative
       siblings survive. */
    var guard = 0;
    while (guard++ < 4) {
      var whole = (el.textContent || '').trim();
      var next = null;
      for (var j = 0; j < el.children.length; j++) {
        if ((el.children[j].textContent || '').trim() === whole) { next = el.children[j]; break; }
      }
      if (!next) break;
      el = next;
    }
    return el;
  }

  /* ── STRUCTURE MARKERS ──────────────────────────────────────────────────────
     Bold used to be structure. A first line wrapped in <strong> meant "a card
     starts here", and two templates went further and split a blank-line-less blob
     at every <strong>. That made <strong> mean two incompatible things, so a
     couple who bolded a word got their content re-cut (MP-333, MP-337).

     The rule now is one sentence: A BLANK LINE ENDS A CARD. That is the only
     separator. <strong> and <em> mean bold and italic, anywhere, and nothing
     else - the runtime never infers a dress code, a hotel name or a section
     from them, and never adds or removes emphasis the couple did not ask for.

     One tag is generated, and only one, because a template still has to know
     which line to put in its heading slot:

       <mp-title>  the first line of each block

     Two lines it never wraps:

       - a line that is wholly italic. That is emphasis, not a heading, and it
         is how the templates carry an invitation line or a standalone dress
         code note. Wrapping it would break every /<em>...<\/em>\s*$/ in the ten
         templates, because the marker's closing tag lands after the </em>.
       - a line already marked, so a second hydrate cannot nest markers.

     A <strong> or <b> wrapping the WHOLE first line is dropped. It was the old
     delimiter and every template already consumed it, so dropping it is what
     keeps existing sites and all ten SAMPLE_DATA blobs looking exactly as they
     look today. Bold on PART of a line is the couple's own and is kept.

     Markers are generated on every hydrate and never stored, so there is
     nothing to migrate and rolling back is just a redeploy. */

  /* Does `tag` wrap the WHOLE of `html`? A depth scan, not a regex: the greedy
     form matched "<em>a</em> <em>b</em>" as one wrapped span, which would have
     read a line with two separate italics as wholly italic. */
  function _wrapsWhole(html, tag) {
    var open = new RegExp('^\\s*<' + tag + '\\b[^>]*>', 'i');
    var close = new RegExp('<\\/' + tag + '\\s*>\\s*$', 'i');
    if (!open.test(html) || !close.test(html)) return false;
    var inner = html.replace(open, '').replace(close, '');
    var re = new RegExp('<(\\/?)' + tag + '\\b[^>]*>', 'gi');
    var depth = 0, m;
    while ((m = re.exec(inner))) {
      depth += m[1] ? -1 : 1;
      if (depth < 0) return false;      /* closed before the end: two siblings */
    }
    return depth === 0;
  }

  function _unwrap(line, tag) {
    return line.replace(new RegExp('^\\s*<' + tag + '\\b[^>]*>', 'i'), '')
               .replace(new RegExp('<\\/' + tag + '\\s*>\\s*$', 'i'), '').trim();
  }

  var _text = function (h) { return String(h || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ').trim(); };

  function markBlock(block) {
    var lines = String(block).split(/(<br\s*\/?>)/i);
    /* lines[] alternates content, separator, content, ... */
    var f = -1;
    for (var i = 0; i < lines.length; i += 2) if (_text(lines[i])) { f = i; break; }
    if (f === -1) return block;

    var line = lines[f].trim();

    /* Wholly italic: emphasis, not a heading. Left completely alone. */
    if (_wrapsWhole(line, 'em') || _wrapsWhole(line, 'i')) return block;

    /* Already marked. hydrate() runs on every payload the editor posts, and a
       cached payload could be handed to it twice; without this the second pass
       would nest <mp-title> inside <mp-title>. */
    if (/^<mp-title\b/i.test(line)) return block;

    /* Only <strong>. A <strong> round the whole first line is the OLD title
       marker - seeded copy and records saved before titles were positional
       carry it - so it is unwrapped and the design's own title weight shows.
       A whole-line <b> is the couple pressing B on their title (the B button
       writes <b>), and it is theirs to keep: unwrapping it too threw their
       bold away, the box showed the title unbolded, and B never lit (MP-915). */
    if (_wrapsWhole(line, 'strong')) line = _unwrap(line, 'strong');

    /* MP-337. <mp-title> is spliced in by STRING POSITION, and the first line
       of a block is rarely a whole element. Select a whole section and hit
       underline and the editor writes one <u> around everything, so the first
       line begins inside it:

           <u>Ceremony<br>4pm<br><br>Reception<br>7pm</u>

       Wrapping the first line then produced
       "<mp-title><u>Ceremony</mp-title>..." - the <u> opens inside the title
       and closes long after it. A browser repairs that by closing <u> at
       </mp-title>, so the underline covered the first line and nothing else.
       Which is exactly the report: the formatting applies to the first group
       of text and the Reception looks untouched.

       So anything still open at the end of the title is closed before it ends
       and reopened immediately after. The couple's formatting is unchanged in
       extent; it is only expressed in a way that survives having an element
       boundary pushed through the middle of it. */
    var open = _openTags(line);
    if (open.length) {
      for (var c = open.length - 1; c >= 0; c--) line += '</' + open[c].name + '>';
    }
    /* Re-opened at the start of the NEXT line, after its <br>, not straight
       after </mp-title>. A template takes everything before the first <br> as
       the title line and strips it whole, so tags re-opened on that line went
       with it: a font applied to a whole Events box reached the titles and
       none of the lines under them. <i> and <u> only survived because the
       HTML parser re-opens formatting elements on its own; <span> it does not.
       See template-map/harness/trace_title_span.js. */
    var reopen = open.map(function (t) { return t.tag; }).join('');
    lines[f] = '<mp-title>' + line + '</mp-title>';
    if (reopen) {
      if (f + 2 < lines.length) lines[f + 2] = reopen + lines[f + 2];
      else lines[f] += reopen;
    }
    return lines.join('');
  }

  /* Blocks that each stand alone: whatever is open at the end of one is closed
     there and re-opened at the start of the next, with its attributes. The
     same rule markStructure applies to the event fields. */
  function _balanceBlocks(parts) {
    var carry = [];
    return parts.map(function (p) {
      var block = carry.map(function (t) { return t.tag; }).join('') + p;
      var open = _openTags(block);
      for (var c = open.length - 1; c >= 0; c--) block += '</' + open[c].name + '>';
      carry = open;
      return block;
    });
  }

  /* A Travel card's first line is its title, which is what the Content box has
     always shown it as. Templates only take a title from a line wholly in
     <strong>, and the editor no longer writes that bold, so a heading typed
     today rendered as body text. Marked here the way the templates read it.

     Left alone: a wholly italic line (a note, as markBlock treats it) and any
     line that already has bold in it - wholly bold is already a title, and
     partial bold keeps whatever meaning it has today. */
  function _markTravelCard(card) {
    var lines = String(card).split(/(<br\s*\/?>)/i);
    var f = -1;
    for (var i = 0; i < lines.length; i += 2) if (_text(lines[i])) { f = i; break; }
    if (f === -1) return card;
    var line = lines[f].trim();
    if (_wrapsWhole(line, 'em') || _wrapsWhole(line, 'i')) return card;
    /* A <strong> already in the line decides the title as it always has. A <b>
       is the couple's bold and does not: a heading they bolded is still the
       heading, so it is still marked (inside the <strong>, where it stays). */
    if (/<strong\b/i.test(line)) return card;
    var open = _openTags(line);
    for (var c = open.length - 1; c >= 0; c--) line += '</' + open[c].name + '>';
    var reopen = open.map(function (t) { return t.tag; }).join('');
    lines[f] = '<strong>' + line + '</strong>';
    if (reopen) {
      if (f + 2 < lines.length) lines[f + 2] = reopen + lines[f + 2];
      else lines[f] += reopen;
    }
    return lines.join('');
  }

  function _markTravelField(html) {
    if (typeof html !== 'string' || !html) return html;
    var parts = html.split(/((?:<br\s*\/?>\s*){2,})/i);
    var idx = [], blocks = [];
    for (var i = 0; i < parts.length; i += 2) if (parts[i] && parts[i].trim()) { idx.push(i); blocks.push(parts[i]); }
    blocks = _balanceBlocks(blocks).map(_markTravelCard);
    for (var k = 0; k < idx.length; k++) parts[idx[k]] = blocks[k];
    return parts.join('');
  }

  /* The first line of a block made to stand alone: anything still open at its
     end is closed there and re-opened after the <br>. A template takes that
     line out as the question and renders it in its own element, so a tag left
     open across it reached the question and not the answer. */
  function _firstLineAlone(block) {
    var lines = String(block).split(/(<br\s*\/?>)/i);
    var f = -1;
    for (var i = 0; i < lines.length; i += 2) if (_text(lines[i])) { f = i; break; }
    if (f === -1) return block;
    var open = _openTags(lines[f]);
    if (!open.length) return block;
    for (var c = open.length - 1; c >= 0; c--) lines[f] += '</' + open[c].name + '>';
    var reopen = open.map(function (t) { return t.tag; }).join('');
    if (f + 2 < lines.length) lines[f + 2] = reopen + lines[f + 2];
    else lines[f] += reopen;
    return lines.join('');
  }

  /* Need to Knows, made safe to cut the way the templates cut it: each
     question block standing alone, and each question line standing alone
     within it. Formatting applied to the whole box reached the first question
     only (MP-337's fault, in the one list field markStructure does not cover).
     No title marking - every FAQ parser takes the first line as the question
     already. */
  function balanceFaqs(d) {
    if (!d || typeof d.faqs !== 'string' || !d.faqs) return;
    var parts = d.faqs.split(/((?:<br\s*\/?>\s*){2,})/i);
    var idx = [], blocks = [];
    for (var i = 0; i < parts.length; i += 2) if (parts[i] && parts[i].trim()) { idx.push(i); blocks.push(parts[i]); }
    blocks = _balanceBlocks(blocks).map(_firstLineAlone);
    for (var k = 0; k < idx.length; k++) parts[idx[k]] = blocks[k];
    d.faqs = parts.join('');
  }

  function markTravelTitles(d) {
    if (!d) return;
    d.accommodation_info = _markTravelField(d.accommodation_info);
    d.travel_info = _markTravelField(d.travel_info);
  }

  /* Inline elements left open at the end of a fragment, outermost first, each
     with the tag TEXT that opened it.

     The whole tag, not just the name: reopening <span> bare would drop the
     style that carried the couple's font, so the title would keep it and every
     line under it would lose it - trading one half of the bug for the other.

     Void elements never open anything. <br> is the one that matters here,
     since a line is defined by them. */
  var _VOID = /^(br|img|hr|input|source|wbr)$/i;
  function _openTags(html) {
    var stack = [], re = /<(\/?)([a-z][a-z0-9-]*)\b[^>]*?(\/?)>/gi, m;
    while ((m = re.exec(html))) {
      var name = m[2].toLowerCase();
      if (_VOID.test(name) || m[3] === '/') continue;
      if (m[1]) {
        for (var i = stack.length - 1; i >= 0; i--) {
          if (stack[i].name === name) { stack.splice(i, 1); break; }
        }
      } else {
        stack.push({ name: name, tag: m[0] });
      }
    }
    return stack;
  }

  /* The dress-code line: the LAST line of an event block, when that whole line
     is italic. Tagged class="mp-attire" so a design can set it apart (six set
     it in their script face). Those designs used to select em:last-child, which
     also caught a single italic word at the end of any card - the couple
     italicised one phrase and it turned into script (MP-337). A phrase inside
     a line, or an italic line followed by more text, is no longer caught. */
  function _markAttire(block) {
    var lines = String(block).split(/(<br\s*\/?>)/i);
    var l = -1;
    for (var i = lines.length - 1; i >= 0; i -= 2) {
      if (i % 2) continue;
      if (_text(lines[i])) { l = i; break; }
    }
    if (l === -1) return block;
    var line = lines[l].trim();
    var tag = _wrapsWhole(line, 'em') ? 'em' : (_wrapsWhole(line, 'i') ? 'i' : null);
    if (!tag) return block;
    /* A line that is also the block's only line is its title, not a note. */
    var first = -1;
    for (var k = 0; k < lines.length; k += 2) if (_text(lines[k])) { first = k; break; }
    if (first === l) return block;
    /* Everything italic - the couple italicised the whole box - leaves no line
       standing apart as a note, so nothing is tagged. */
    var fl = lines[first].replace(/^<mp-title>|<\/mp-title>$/gi, '').trim();
    if (_wrapsWhole(fl, 'em') || _wrapsWhole(fl, 'i')) return block;
    if (/\bmp-attire\b/.test(line.slice(0, line.indexOf('>') + 1))) return block;
    var open = line.match(new RegExp('^<' + tag + '\\b[^>]*>', 'i'))[0];
    var tagged = /\bclass\s*=\s*"/i.test(open)
      ? open.replace(/\bclass\s*=\s*"/i, 'class="mp-attire ')
      : open.replace(new RegExp('^<' + tag, 'i'), '<' + tag + ' class="mp-attire"');
    lines[l] = lines[l].replace(open, tagged);
    return lines.join('');
  }

  function markStructure(html) {
    if (!html || typeof html !== 'string') return html;
    var parts = html.split(/((?:<br\s*\/?>\s*){2,})/i);

    /* MP-337. EACH BLOCK HAS TO STAND ALONE.

       A template cuts this blob into cards on the same blank line and renders
       each one as its own fragment. So a block that begins inside a tag opened
       in an earlier block loses it: select a whole section, hit underline, and
       the editor writes ONE <u> around everything - the first card keeps it and
       every card after it is rendered from a substring whose <u> opened in a
       fragment it will never see.

       That is the screenshot exactly: The Ceremony in script and underlined,
       The Reception in the template's plain face. An earlier pass closed and
       reopened tags across the <mp-title> boundary, which is the same fault one
       level down and fixed only the title.

       Carried across here: whatever is still open at the end of a block is
       closed there and reopened at the start of the next, with its attributes,
       so every block is valid HTML on its own and renders the same whether it
       is shown with its neighbours or alone. */
    var carry = [];
    for (var i = 0; i < parts.length; i += 2) {
      if (!parts[i] || !parts[i].trim()) continue;
      var block = carry.map(function (t) { return t.tag; }).join('') + parts[i];
      var open = _openTags(block);
      for (var c = open.length - 1; c >= 0; c--) block += '</' + open[c].name + '>';
      parts[i] = _markAttire(markBlock(block));
      carry = open;
    }
    return parts.join('');
  }

  /* Only the two fields a template cuts into titled cards.

     accommodation_info and travel_info are deliberately NOT here. Their parsers
     pull a hotel or airport name out of the first <strong> and a note out of an
     <em>, and three of them split on THREE or more <br> rather than two - so a
     marker generated on a two-<br> boundary would land in the middle of a card.
     Nothing about those two fields is ambiguous once a blank line is the
     separator, so the simplest correct thing is to leave them untouched.

     faqs is not here either: every FAQ parser already takes the first line as
     the question and strips its tags, so a marker would change nothing. */
  var STRUCTURED_FIELDS = ['weddings_info', 'events_info'];

  function markTitles(d) {
    if (!d) return;
    for (var i = 0; i < STRUCTURED_FIELDS.length; i++) {
      var f = STRUCTURED_FIELDS[i];
      if (typeof d[f] === 'string' && d[f]) d[f] = markStructure(d[f]);
    }
  }

  /* Insurance. Some templates hand a structured field straight to innerHTML
     rather than parsing it, and an unknown element there would inherit whatever
     the browser felt like. Pin the marker to plain inline so a template that
     has not been converted yet still renders the couple's words normally
     instead of dropping or restyling them. */
  function ensureMarkerCss() {
    if (document.getElementById('mp-marker-css')) return;
    var st = document.createElement('style');
    st.id = 'mp-marker-css';
    st.textContent = 'mp-title{display:inline;font:inherit;color:inherit}';
    document.head.appendChild(st);
  }

  /* Tell the editor what each section is ACTUALLY called on the page. Without
     this the Content tab showed its own generic label — "Our Registry" — while
     the site said "See Our Registry", and nothing had gone wrong; they were
     simply two different pieces of text.

     Two rules here, both of them load-bearing:

     1. REPORT THE DESIGN'S WORDING, NOT WHAT IS CURRENTLY ON SCREEN. This runs
        after applySectionHeadings, so by now the node may already hold the
        couple's override. Reading the node back would echo the override to the
        editor as though it were the template's own heading, and the Content
        box would offer it as the thing you are about to replace. _designHeadings
        holds the wording the template shipped with, captured before the first
        write, so prefer it whenever we have it.

     2. REPORT EVERY SECTION, INCLUDING THE ONES WITH NO HEADING. The editor
        merges what we send over what it already had, so a key we leave out
        keeps its previous value forever - and the previous value belongs to
        whichever template was previewed before this one. That is how Pressed
        Petals, whose travel section is headed "Flights", came to offer
        "Travel Info" in the Content tab: four other templates use that wording,
        and the key was never cleared on the way in. Nine section/template pairs
        have no heading element at all, so this is not an edge case. Sending an
        explicit null overwrites the stale entry and lets the editor fall back
        to its own label. */
  /* ── WHAT EACH CONTENT BOX SHOULD LOOK LIKE (MP-337) ─────────────────────
     The rule: what is in the box shows on the site, and what the site shows is
     in the box. The second half needs the DESIGN's own treatment of each kind
     of line - Pressed Petals sets Our Story in italic, five designs set FAQ
     answers in italic, Coastal Chic sets its copy at weight 300, six set the
     dress-code line in a script face - so the box can show it and its B/I/U
     buttons can light for it.

     Measured, not listed: the couple's own text is found on the rendered page
     and the element the DESIGN styles is read. Their own inline tags (a bold
     word, a font span) are climbed out of, so a default is never confused with
     their formatting. Two exceptions: an element carrying a class is the
     design's (the mp-attire line, a template's own span), and an element
     wrapping a WHOLE title line is the title itself - the runtime's own Travel
     <strong>, or the old whole-line bold delimiter. */
  var BOX_FIELDS = {
    story: 'story', wedding: 'weddings_info', other_events: 'events_info',
    travel: 'travel_info', faqs: 'faqs', things_to_do: 'things_to_do',
    registry: 'registry_info'
  };
  var BOX_TITLED = { wedding: 1, other_events: 1, travel: 1, faqs: 1 };
  var _COUPLE_TAG = /^(B|STRONG|I|EM|U|S|SPAN|FONT|A|SMALL|SUB|SUP|MARK)$/;

  function _norm(t) { return String(t || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim(); }

  function _boxLines(html, titled) {
    var out = { title: null, body: null, attire: null };
    var blocks = String(html || '').split(/(?:<br\s*\/?>\s*){2,}/i);
    var plainBody = null, anyBody = null;
    blocks.forEach(function (blk) {
      var lines = blk.split(/<br\s*\/?>/i).filter(function (l) { return _text(l); });
      lines.forEach(function (l, i) {
        var t = _norm(_text(l));
        if (/class="[^"]*\bmp-attire\b/.test(l)) { if (!out.attire) out.attire = t; return; }
        if (titled && i === 0) { if (!out.title) out.title = t; return; }
        if (!anyBody) anyBody = t;
        if (!plainBody && !/<[a-z]/i.test(l)) plainBody = t;
      });
    });
    out.body = plainBody || anyBody;
    return out;
  }

  /* The first visible text node holding the sample, or holding the start of it
     (a line the couple formatted in parts is split across several nodes). */
  function _findText(sample, roots) {
    if (!sample || sample.length < 2) return null;
    var probe = sample.slice(0, 40);
    for (var r = 0; r < roots.length; r++) {
      var tw = document.createTreeWalker(roots[r], NodeFilter.SHOW_TEXT, null);
      var n;
      while ((n = tw.nextNode())) {
        var t = _norm(n.textContent);
        if (t.length < 2) continue;
        if (t.indexOf(probe) === -1 && probe.indexOf(t) !== 0) continue;
        var el = n.parentElement;
        if (!el || !el.getClientRects().length) continue;
        return n;
      }
    }
    return null;
  }

  /* MP-970. The face a stack actually DRAWS, by the name the editor's font
     catalog knows it by. The first family of a stack was reported, and it is
     often not the one on screen: Modern Minimal's titles list DIN Next
     Condensed (not loaded - Oswald is drawn), Whimsical Romance's body Avenir
     Next (a Mac system face - DM Sans elsewhere), Vintage Love Story's body
     Stack Sans Headline (not loaded), and Black Tie names Sorts Mill Goudy
     "Goudy" in its own @font-face. The editor could not draw those names, so its
     boxes fell back to their default face and the font menu had nothing to
     mark as current. */
  var FONT_CATALOG = ["Aboreto","Ballet","Barlow Condensed","Comic Neue","Corben","Cormorant Garamond","Dancing Script","DM Sans","EB Garamond","Great Vibes","Instrument Serif","Inter","La Belle Aurore","Lancelot","Lexend Deca","Libre Baskerville","Lora","Luxurious Script","Montserrat","Noto Serif","Nunito Sans","Open Sans","Oswald","Ovo","Pacifico","Pinyon Script","Playfair Display","Poppins","Roboto","Sorts Mill Goudy","Stack Sans Headline"];
  function _catKey(n) { return String(n || '').toLowerCase().replace(/[^a-z]/g, ''); }
  var _faceUrlCache = null;
  function _faceUrls() {
    if (_faceUrlCache) return _faceUrlCache;
    var map = {};
    try {
      Array.prototype.forEach.call(document.styleSheets, function (sh) {
        var rules; try { rules = sh.cssRules; } catch (e) { return; }   /* cross-origin: unreadable */
        Array.prototype.forEach.call(rules || [], function (r) {
          if (r.type !== 5 || !r.style) return;                          /* CSSRule.FONT_FACE_RULE */
          var fam = (r.style.getPropertyValue('font-family') || '').replace(/["']/g, '').trim();
          var src = r.style.getPropertyValue('src') || '';
          if (fam) (map[fam] = map[fam] || []).push(src);
        });
      });
    } catch (e) {}
    return (_faceUrlCache = map);
  }
  function _catalogName(fam) {
    var k = _catKey(fam);
    for (var i = 0; i < FONT_CATALOG.length; i++) if (_catKey(FONT_CATALOG[i]) === k) return FONT_CATALOG[i];
    /* A template's own name for a catalog face: read off the file it loads
       ("Goudy" -> /fonts/SORTSMILLGOUDYRegular.woff2 -> Sorts Mill Goudy). */
    var srcs = _faceUrls()[fam] || [];
    for (var j = 0; j < srcs.length; j++) {
      var m = /url\(["']?([^"')]*)["']?\)/.exec(srcs[j]);
      var file = m ? m[1].split('/').pop().replace(/\.\w+$/, '') : '';
      var base = _catKey(file);
      for (var c = 0; c < FONT_CATALOG.length && base; c++) {
        if (base.indexOf(_catKey(FONT_CATALOG[c])) === 0) return FONT_CATALOG[c];
      }
    }
    return fam;
  }
  var _sysCanvas = null;
  function _systemHas(fam) {
    try {
      _sysCanvas = _sysCanvas || document.createElement('canvas');
      var ctx = _sysCanvas.getContext('2d'), probe = 'mmmmmmmmmmlliWWQ@#';
      var w = function (f) { ctx.font = '72px ' + f; return ctx.measureText(probe).width; };
      return w('"' + fam + '", monospace') !== w('monospace') || w('"' + fam + '", serif') !== w('serif');
    } catch (e) { return false; }
  }
  function _available(fam) {
    var faces = [];
    try { document.fonts.forEach(function (f) { if (String(f.family).replace(/["']/g, '') === fam) faces.push(f); }); } catch (e) {}
    if (faces.length) return faces.some(function (f) { return f.status === 'loaded' || f.status === 'loading'; });
    return _systemHas(fam);
  }
  /* MP-970. Where the drawn face is NOT one of the editor's catalog faces - a
     template's own file (Vintage Love Story's Stack Sans Headline) - the file
     itself, so the editor can load it and draw its box in the same face. */
  function _fontSrcFor(stack) {
    try {
      var GENERIC = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-serif|ui-sans-serif|ui-monospace|ui-rounded|emoji|math|fangsong|inherit|initial)$/i;
      var fams = String(stack || '').split(',').map(function (x) { return x.replace(/["']/g, '').trim(); })
        .filter(function (x) { return x && !GENERIC.test(x); });
      /* The same face _drawnFamily names: the first available, else the first
         listed (one still loading when this runs is still the one wanted). */
      var pick = null;
      for (var k = 0; k < fams.length; k++) if (_available(fams[k])) { pick = fams[k]; break; }
      if (pick === null && fams.length) pick = fams[0];
      fams = pick === null ? [] : [pick];
      for (var i = 0; i < fams.length; i++) {
        if (FONT_CATALOG.indexOf(_catalogName(fams[i])) !== -1) return '';
        var srcs = _faceUrls()[fams[i]] || [];
        for (var j = 0; j < srcs.length; j++) {
          var m = /url\(["']?([^"')]*)["']?\)/.exec(srcs[j]);
          if (m && m[1]) return new URL(m[1], location.href).href;
        }
        return '';
      }
    } catch (e) {}
    return '';
  }

  function _drawnFamily(stack) {
    var GENERIC = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-serif|ui-sans-serif|ui-monospace|ui-rounded|emoji|math|fangsong|inherit|initial)$/i;
    var fams = String(stack || '').split(',').map(function (x) { return x.replace(/["']/g, '').trim(); })
      .filter(function (x) { return x && !GENERIC.test(x); });
    for (var i = 0; i < fams.length; i++) if (_available(fams[i])) return _catalogName(fams[i]);
    return fams.length ? _catalogName(fams[0]) : '';
  }

  function _designStyle(node, wholeText) {
    var el = node.parentElement;
    while (el && _COUPLE_TAG.test(el.tagName) && !el.getAttribute('class')) {
      /* Only a <strong>/<b> round the whole title is the title's own (the old
         marker, or the runtime's Travel <strong>). A couple's <u>, <i> or font
         span round a whole title is THEIR formatting: stopping there reported
         their underline as the design's title style. */
      if (wholeText && /^(STRONG|B)$/.test(el.tagName) && _norm(el.textContent) === wholeText) break;
      el = el.parentElement;
    }
    if (!el) return null;
    var cs = getComputedStyle(el);
    var underline = false, a = el;
    for (var hop = 0; a && hop < 4; hop++, a = a.parentElement) {
      if (/underline/.test(getComputedStyle(a).textDecorationLine || '')) { underline = true; break; }
    }
    return {
      font: _drawnFamily(cs.fontFamily || ''),   // MP-970: the face actually drawn, by its catalog name
      fontSrc: _fontSrcFor(cs.fontFamily || ''),
      weight: cs.fontWeight || '', italic: cs.fontStyle || '',
      caps: cs.textTransform || '', underline: underline,
      size: cs.fontSize || '', color: cs.color || ''
    };
  }

  function _boxStyles(d) {
    var out = {};
    if (!d) return out;
    Object.keys(BOX_FIELDS).forEach(function (key) {
      var html = d[BOX_FIELDS[key]];
      if (key === 'travel' && d.accommodation_info) html = d.accommodation_info + '<br><br>' + (d.travel_info || '');
      if (!_text(html)) return;
      var roots = [];
      (SECTION_ANCHORS[key] || []).concat(key === 'travel' ? (SECTION_ANCHORS.accommodations || []) : [])
        .forEach(function (id) { var e = document.getElementById(id); if (e && roots.indexOf(e) === -1) roots.push(e); });
      roots.push(document.body);
      var want = _boxLines(html, !!BOX_TITLED[key]);
      var res = {};
      ['title', 'body', 'attire'].forEach(function (role) {
        if (!want[role]) return;
        var n = _findText(want[role], roots);
        var st = n && _designStyle(n, role === 'title' ? want[role] : null);
        if (st) res[role] = st;
      });
      if (Object.keys(res).length) out[key] = res;
    });
    /* The RSVP box is the line itself, so its body style is that element's -
       the design's own, since the runtime writes the couple's note into it. */
    try {
      var _rl = document.getElementById('rsvpDeadline');
      if (_rl && _rl.firstChild && _rl.getClientRects().length) {
        var _rs = _designStyle({ parentElement: _rl }, null);
        if (_rs) out.rsvp = { body: _rs };
      }
    } catch (e) {}
    return out;
  }

  function reportSectionHeadings(d) {
    if (!_isPreview) return;
    try {
      var out = {};
      Object.keys(SECTION_ANCHORS).forEach(function (key) {
        if (key === 'home') return;               /* the hero is the names */
        var ids = SECTION_ANCHORS[key];
        var text = null;
        /* The design's own wording, if we have already captured it. */
        var saved = Object.prototype.hasOwnProperty.call(_designHeadings, key)
          ? _designHeadings[key] : null;
        if (saved && saved.heading !== null && String(saved.heading).trim()) {
          text = String(saved.heading).trim();
        } else {
          for (var i = 0; i < ids.length; i++) {
            var sec = document.getElementById(ids[i]);
            if (!sec) continue;
            var node = _headingNode(sec);
            var t = node && (node.textContent || '').trim();
            if (t) text = t;
            break;
          }
        }
        out[key] = text || null;
      });
      /* Say WHICH template these came from. The editor keeps two preview
         iframes alive and swaps between them, so after a template switch the
         previous template's frame is still in the page and still reports. Its
         headings would then land on top of the current one's - which is how
         Pressed Petals came to offer Modern Minimal's "Accommodations" and
         "Travel Info" in the Content tab while the page itself read Hotel and
         Flights. The editor drops anything that is not the template it is
         showing. */
      var _file = '';
      try { _file = (location.pathname.split('/').pop() || ''); } catch (e) {}
      /* The RSVP line rides along with the headings.

         Every template words it differently ("Please let us know if you can
         make it by...", "Kindly send your response by...", "By..."), so the
         editor cannot seed its box without being told. Same channel, same
         template check - there is no reason for a second one. */
      /* What the site shows when the note is EMPTY - the editor's placeholder.
         Read off the page, this was whatever happened to be there at that
         moment: the couple's previous note, or a template's unfilled sample,
         because this report runs before the deadline is written (MP-905). */
      var _rsvpLine = '';
      try {
        if (document.getElementById('rsvpDeadline')) {
          _rsvpLine = _rsvpEmptyLineHtml(d, _isPreview).replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ')
            .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
        }
      } catch (e) {}

      /* Every design can show gifts now: ensureRegistryGrid builds the grid where
         the markup has none, so the Include preview switch works everywhere and
         no longer needs hiding. Kept in the message so an older editor that
         still reads it sees true rather than nothing. */
      var _hasGifts = true;

      /* How this design sets a BLOCK LABEL - the "Hotel" and "Flights" that come
         from the first line of the copy. It is not the section heading font and
         it is not the same everywhere: Pressed Petals sets those labels in its
         script face, Coastal Chic in bold uppercase body. The editor was marking
         that first line in the heading face for every template, so on Coastal
         Chic the box showed a flowing script where the page showed bold caps. */
      var _styleOf = function (sel) {
        try {
          var el = document.querySelector(sel);
          if (!el) return null;
          var cs = getComputedStyle(el);
          return {
            font: _drawnFamily(cs.fontFamily || ''),   // MP-970: the face actually drawn, by its catalog name
      fontSrc: _fontSrcFor(cs.fontFamily || ''),
            weight: cs.fontWeight || '',
            caps: cs.textTransform || '',
            /* Face and weight alone were not enough to make the box match the
               page: a design can set its questions in italic, at a different
               size, in a different ink. */
            italic: cs.fontStyle || '',
            size: cs.fontSize || '',
            color: cs.color || ''
          };
        } catch (e) { return null; }
      };
      /* Two different things, reported separately because a design can style
         them differently. A block LABEL is the "Hotel"/"Flights" over the
         accommodation columns; a block TITLE is an event name or an FAQ
         question. Coastal Chic is the reason both are needed: it sets both in
         bold uppercase BODY where every other design uses its script or display
         face, so the editor marking them in the heading face made its Content
         boxes look nothing like its page. */
      var _labelStyle = _styleOf(
        '.travel-block-label,.accom-col-title,.accom-card-title,.accom-title,.split-label,' +
        /* Modern Minimal names no label element - it renders the couple's copy
           raw, so its block title is simply the first <strong>. It therefore
           reported no label style at all and the Content box fell back to the
           heading face while the page showed bold body text. */
        '.travel-content > strong:first-child');
      /* Event names and FAQ questions were sampled from ONE list, so whichever
         came first in the document spoke for both. Black Tie sets its event
         names in the script face at clamp(2rem,4vw,3rem) and its questions in
         bold serif at 1.1rem - the wedding card comes first, so the editor
         marked FAQ questions in a huge script the page never used. One style
         cannot describe two different treatments; they are reported apart. */
      var _titleStyle = _styleOf(
        '.schedule-event-name,.event-card-name,.event-name,.wedding-card-name,' +
        '.other-event-name,' +
        /* Regal Boho, Vintage Love Story and Whimsical Romance matched NOTHING
           in this list, so they reported no title style and the editor fell
           back to the heading face - each names its event title differently.
           The older names above exist in those three ONLY as CSS rules with no
           element to match, which is why the list looked wider than it was.
           Widened here rather than per-template, as agreed. */
        '.event-col-name,.event-col-title,.itinerary-event-name,' +
        /* Sage & Still was only ever matching through .faq-question, so once
           questions moved to their own list it had no event name at all. */
        '.weekend-event-name');
      /* The FAQ question face, on its own. Note .faq-q does NOT match
         class="faq-q-text" - a class selector matches whole tokens. */
      /* Tried ONE AT A TIME, the element that holds the words first.
         querySelector returns the first match in DOCUMENT order, not list
         order, so the list form found Pressed Petals' <button class=
         "faq-question"> before the span inside it - and a button does not
         inherit the page font, so the editor was told its questions were
         Arial. */
      var _questionStyle = null;
      ['.faq-q-text', '.ntk-question', '.faq-q', '.faq-question'].some(function (sel) {
        return (_questionStyle = _styleOf(sel));
      });

      parent.postMessage({
        type: 'MP_SECTION_HEADINGS', headings: out, template: _file,
        rsvpLine: _rsvpLine, registryGrid: _hasGifts,
        labelStyle: _labelStyle, titleStyle: _titleStyle,
        questionStyle: _questionStyle,
        boxStyles: (function () { try { return _boxStyles(d); } catch (e) { return {}; } })(),
        /* The design's own button colour, for the Button Background row: the
           first site button's fill - or, outlined, the ground it sits on, which
           is the colour a couple sees. Read while no couple colour is applied. */
        buttonBg: (function () { try { return _designButtonBg(); } catch (e) { return ''; } })()
      }, '*');
      /* MP-970. Once more when every font has settled. Sent while a design's
         first-choice face was still LOADING, the report named it - Modern
         Minimal's DIN Next Condensed, which never arrives - so the editor drew
         its titles in a face it could not show and the font menu marked none,
         although the page itself fell back to Oswald. After the fonts settle,
         the face reported is the one actually drawn. */
      try {
        if (document.fonts && document.fonts.status !== 'loaded' && !_reportAfterFonts) {
          _reportAfterFonts = true;
          document.fonts.ready.then(function () { _reportAfterFonts = false; try { reportSectionHeadings(d); } catch (e) {} });
        }
      } catch (e) {}
    } catch (e) {}
  }
  var _reportAfterFonts = false;

  /* The design's own wording for each section, captured the first time we are
     about to write over it. Without this there is NO WAY BACK: hydrate() runs
     again on every payload the editor posts, without reloading the page, so a
     heading written once stays written. Clearing the rename in the editor sent
     a payload with no override, the old code did nothing, and the page and its
     menu kept showing the rename - which is how a couple who deleted a section
     name was left with a menu item called "O". */
  var _designHeadings = {};

  function _rememberHeading(key, ids, node) {
    if (Object.prototype.hasOwnProperty.call(_designHeadings, key)) return;
    var links = [];
    try { links = [].slice.call(document.querySelectorAll('a[href="#' + ids + '"]')); } catch (e) {}
    _designHeadings[key] = {
      heading: node ? node.textContent : null,
      link: links.length ? links[0].textContent : null,
    };
  }

  function _writeHeading(key, ids, text) {
    var sec = document.getElementById(ids);
    if (!sec) return false;
    var node = _headingNode(sec);
    _rememberHeading(key, ids, node);
    /* Home has no heading of its own: the first title-ish element in the
       hero is the couple's names, and writing over those would be a
       spectacular way to fail. Rename its menu link only. */
    if (key !== 'home' && node && text !== null) node.textContent = text;
    /* The menu has to agree with the page, or the couple renames a section
       and the nav still points at the old name. */
    if (text !== null) {
      try {
        var links = document.querySelectorAll('a[href="#' + ids + '"]');
        for (var k = 0; k < links.length; k++) links[k].textContent = text;
      } catch (e) {}
    }
    return true;
  }

  /* Put a section back to the wording the template shipped with. */
  function _restoreHeading(key) {
    var saved = _designHeadings[key];
    if (!saved) return;
    var ids = SECTION_ANCHORS[key];
    if (!ids) return;
    for (var i = 0; i < ids.length; i++) {
      var sec = document.getElementById(ids[i]);
      if (!sec) continue;
      if (key !== 'home' && saved.heading !== null) {
        var node = _headingNode(sec);
        if (node) node.textContent = saved.heading;
      }
      if (saved.link !== null) {
        try {
          var links = document.querySelectorAll('a[href="#' + ids[i] + '"]');
          for (var k = 0; k < links.length; k++) links[k].textContent = saved.link;
        } catch (e) {}
      }
      break;
    }
  }

  /* Hide a heading the couple has deliberately blanked, and take its space with
     it. display:none rather than empty text: an emptied <h2> still occupies its
     own margins, so clearing a title left a gap where it used to be and the
     section read as broken rather than as having no title.

     The menu link is left at the design's wording on purpose. A nav item with
     no text is an invisible click target, so the page can have no heading while
     the menu still has something to say. */
  /* The exact element _blankHeading hid, per section. Remembering it is the
     whole trick: un-blanking used to walk back up from the heading clearing
     display:none as it went, which would also reveal any ancestor the template
     had deliberately hidden - and templates hide their sections by default and
     let hydrate show them. Restoring only what we hid cannot do that. */
  var _blankedNodes = {};

  /* Hide a heading the couple has deliberately blanked, and take its space with
     it. display:none rather than empty text: an emptied <h2> still occupies its
     own margins, so clearing a title left a gap where it used to be and the
     section read as broken rather than as having no title.

     The menu link is left at the design's wording on purpose. A nav item with
     no text is an invisible click target, so the page can have no heading while
     the menu still has something to say. */
  function _blankHeading(key) {
    if (_blankedNodes[key]) return;                /* already hidden */
    var ids = SECTION_ANCHORS[key];
    if (!ids || key === 'home') return;
    for (var i = 0; i < ids.length; i++) {
      var sec = document.getElementById(ids[i]);
      if (!sec) continue;
      var node = _headingNode(sec);
      if (node) {
        /* Walk out through wrappers that exist only to hold this heading - a
           .sec-head, or Vintage's oval-title shell - so the decorative rule
           under a title goes with the title rather than being left floating.
           Stop as soon as a parent holds more than the heading does: that is
           the section's own content, not the heading's wrapper. */
        var el = node;
        while (el.parentNode && el.parentNode !== sec &&
               (el.parentNode.textContent || '').trim() === (node.textContent || '').trim()) {
          el = el.parentNode;
        }
        /* Never hide something already hidden for another reason - we would
           then "restore" it into view later. */
        if (el.style && el.style.display !== 'none') {
          _blankedNodes[key] = { el: el, prev: el.style.display };
          el.style.display = 'none';
        }
      }
      break;
    }
  }

  /* Undo _blankHeading, and only ever that. Kept separate from _restoreHeading's
     text write because a section can be un-blanked without ever having been
     renamed. */
  function _unblankHeading(key) {
    var saved = _blankedNodes[key];
    if (!saved) return;
    try { saved.el.style.display = saved.prev || ''; } catch (e) {}
    delete _blankedNodes[key];
  }

  /* ── THE MENU NAMES THE SECTION ────────────────────────────────────────────
     One section, one name, everywhere the couple can see it: the nav link, the
     heading on the page, and the Content tab box.

     They disagreed on every template. Coastal Chic's menu said "Event
     Schedule" over a heading reading "Our Wedding Weekend"; Modern Minimal's
     said "Events" over "The Main Event". A couple looking for the box that
     edits what they can see had three names to choose between.

     The MENU wins. A nav label is the shortest true name a design has for a
     section, and it is the one the couple navigates by.

     Runs BEFORE _designHeadings is captured, so the menu wording becomes the
     design's own as far as everything downstream is concerned: a rename still
     overrides it, and clearing that rename restores the menu wording rather
     than the heading the template happened to ship with. */
  function _menuLabelFor(ids) {
    var best = null;
    try {
      var links = document.querySelectorAll(NAV_LINK_SOURCES);
      for (var i = 0; i < links.length && !best; i++) {
        var href = (links[i].getAttribute('href') || '').replace('#', '');
        if (!href || ids.indexOf(href) === -1) continue;
        var t = (links[i].textContent || '').replace(/\s+/g, ' ').trim();
        /* A menu label, not a paragraph - the same ceiling syncMenuLinks uses
           when it reads in the other direction. */
        if (t && t.length <= 40) best = t;
      }
    } catch (e) {}
    return best;
  }

  function _alignHeadingsToMenu() {
    Object.keys(SECTION_ANCHORS).forEach(function (key) {
      /* The hero's first title-ish element is the couple's names. */
      if (key === 'home') return;
      var ids = SECTION_ANCHORS[key] || [];
      var label = _menuLabelFor(ids);
      if (!label) return;                    /* no link: keep the design's own */
      for (var i = 0; i < ids.length; i++) {
        var sec = document.getElementById(ids[i]);
        if (!sec) continue;
        var node = _headingNode(sec);
        /* ONLY a node that holds its text and nothing else.

           Whimsical Romance draws its itinerary title as an SVG textPath with a
           visually-hidden <h2> beside it for screen readers, so the node found
           there is the wrapper around both - and setting textContent on it
           would delete the artwork and the accessible name together. Same for
           any heading with a decorative span inside. A heading we cannot write
           safely keeps the template's wording; it is not worth breaking a
           design to win an argument about a word. */
        if (node && node.children && node.children.length === 0 &&
            (node.textContent || '').trim() !== label) {
          node.textContent = label;
        }
        break;
      }
    });
  }

  function applySectionHeadings(d) {
    var map = (d && d.section_headings) || {};

    /* First, before anything is captured or written. */
    try { _alignHeadingsToMenu(); } catch (e) {}

    /* Capture the design's wording for EVERY section before anything is
       written over it, not just the ones being renamed. reportSectionHeadings
       runs after this and needs the original wording to send to the editor;
       capturing lazily inside _writeHeading meant a section acquired its
       "original" only once it had already been renamed, which is exactly when
       the original is no longer readable off the page. */
    Object.keys(SECTION_ANCHORS).forEach(function (key) {
      if (key === 'home') return;
      var ids = SECTION_ANCHORS[key];
      for (var i = 0; i < ids.length; i++) {
        var sec = document.getElementById(ids[i]);
        if (!sec) continue;
        _rememberHeading(key, ids[i], _headingNode(sec));
        break;
      }
    });

    /* Three states, not two. hasOwnProperty is what separates them:
         - key ABSENT          -> no override, use the design's own wording
         - key present, ""     -> the couple deliberately cleared it: no heading
         - key present, text   -> a rename
       Before the third state existed, a cleared box and an untouched box were
       the same stored value, so clearing a heading put the template's wording
       back and there was no way to have a section with no title at all.

       The blank was briefly a JSON null. It is "" now: the editor posts this
       field to the record verbatim, and nothing that reaches the record should
       be a shape the backend has not been sent before. null is still accepted
       here so a record written during that window still reads correctly. */
    Object.keys(SECTION_ANCHORS).forEach(function (key) {
      if (key === 'home') return;
      var has = Object.prototype.hasOwnProperty.call(map, key);
      var val = has ? map[key] : undefined;
      if (has && (val === null || !String(val).trim())) _blankHeading(key);
      else _unblankHeading(key);
    });

    /* Every section we have previously renamed and that is NOT in this payload
       goes back to the design's wording. This runs before the writes below so a
       rename that merely changed is not restored and then rewritten. */
    Object.keys(_designHeadings).forEach(function (key) {
      var t = map[key];
      if (!t || !String(t).trim()) _restoreHeading(key);
    });

    Object.keys(map).forEach(function (key) {
      var text = map[key];
      if (!text || !String(text).trim()) return;   /* blank means keep the design's own */
      text = String(text).trim();
      var ids = SECTION_ANCHORS[key];
      if (!ids) return;
      for (var i = 0; i < ids.length; i++) {
        if (_writeHeading(key, ids[i], text)) break;
      }
    });
    /* MP-965. Travel and Accommodations are one section to the couple - one
       switch, one box - and the Travel box's rename is stored under "travel".
       A design that shows its Travel heading in the accommodations section
       (Whimsical Romance) kept its own wording. Where no travel section shows a
       heading, the rename goes to the accommodations one; a design showing both
       headings keeps them apart, so the words are not doubled. */
    try {
      var _tr = map.travel;
      if (_tr && String(_tr).trim() && !Object.prototype.hasOwnProperty.call(map, 'accommodations')) {
        var _tShown = (SECTION_ANCHORS.travel || []).some(function (id) {
          var sec = document.getElementById(id);
          return !!sec && sec.getClientRects().length > 0 && !!_headingNode(sec);
        });
        if (!_tShown) {
          (SECTION_ANCHORS.accommodations || []).some(function (id) {
            return _writeHeading('accommodations', id, String(_tr).trim());
          });
        }
      }
    } catch (e) {}
    try { _syncArchedTitles(); } catch (e) {}
  }

  /* MP-965. A heading drawn as curved text (SVG textPath - Whimsical Romance's
     "Weekend Itinerary") sits beside a visually hidden <h2> that carries the
     words for screen readers; renames were written to the <h2> and the curve
     kept the design's wording. The curve takes the <h2>'s words, and is made
     smaller until it fits its arc: a longer title, or a wider font on a phone,
     ran off both ends of it. */
  var _archBound = false;
  function _syncArchedTitles() {
    if (!_archBound) {
      _archBound = true;
      try {
        var _t = null;
        window.addEventListener('resize', function () { clearTimeout(_t); _t = setTimeout(function () { try { _syncArchedTitles(); } catch (e) {} }, 150); });
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { try { _syncArchedTitles(); } catch (e) {} });
      } catch (e) {}
    }
    Array.prototype.forEach.call(document.querySelectorAll('svg text textPath'), function (tp) {
      var svg = tp.ownerSVGElement, text = tp.parentNode;
      var host = svg && svg.parentNode;
      var h = host && host.querySelector('h1.visually-hidden, h2.visually-hidden, h3.visually-hidden');
      if (!h) return;
      var words = (h.textContent || '').trim();
      svg.style.display = words ? '' : 'none';
      if (!words) return;
      if (tp.textContent !== words) tp.textContent = words;
      var path = null;
      try { path = document.querySelector(tp.getAttribute('href') || tp.getAttribute('xlink:href')); } catch (e) {}
      if (!path || !path.getTotalLength || !text.getComputedTextLength) return;
      text.style.fontSize = '';
      var room = path.getTotalLength() * 0.94;
      for (var k = 0; k < 12; k++) {
        var len = text.getComputedTextLength();
        if (!len || len <= room) break;
        var fs = parseFloat(getComputedStyle(text).fontSize) || 16;
        text.style.fontSize = (fs * Math.max(0.6, room / len)) + 'px';
      }
    });
  }

  /* ── GALLERY CAROUSEL ──────────────────────────────────────────────────────
     Every template renders its photographs into #galleryGrid, so this replaces
     that grid's contents and leaves the surrounding section, heading and
     background exactly as the template drew them.

     Three per view on a desktop, one on a phone. Photographs are contained
     rather than cropped, so a portrait shot is not cut into a square. */
  var GALLERY_PER_VIEW_DESKTOP = 3;
  var _galleryState = null;

  function buildGalleryCarousel(urls) {
    var grid = document.getElementById('galleryGrid');
    if (!grid || !urls || !urls.length) return;

    var perView = function () {
      return window.innerWidth < 768 ? 1 : GALLERY_PER_VIEW_DESKTOP;
    };

    grid.innerHTML = '';
    grid.removeAttribute('style');
    grid.className = (grid.className || '') + ' mp-gal';

    var style = document.getElementById('mp-gal-css');
    if (!style) {
      style = document.createElement('style');
      style.id = 'mp-gal-css';
      style.textContent =
        '.mp-gal{display:block!important;grid-template-columns:none!important;position:relative}' +
        '.mp-gal-view{overflow:hidden;width:100%}' +
        '.mp-gal-track{display:flex;transition:transform .38s ease;will-change:transform}' +
        '.mp-gal-cell{flex:0 0 auto;padding:0 6px;box-sizing:border-box}' +
        '.mp-gal-frame{width:100%;aspect-ratio:4/3;background:transparent;' +
          'border-radius:8px;overflow:hidden;display:flex;align-items:center;justify-content:center}' +
                /* cursor:pointer, not zoom-in. The zoom-in cursor renders as a
           magnifying glass over the photograph on most platforms, which reads
           as page furniture sitting on the couple's picture rather than as an
           affordance. A pointer says the same thing and shows nothing. */
        '.mp-gal-frame img{width:100%;height:100%;object-fit:contain;display:block;cursor:pointer}' +
        '.mp-gal-nav{position:absolute;top:50%;transform:translateY(-50%);width:38px;height:38px;' +
          'border-radius:50%;border:none;background:rgba(0,0,0,0.45);color:#fff;font-size:18px;' +
          'line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center;z-index:2}' +
        '.mp-gal-nav[disabled]{opacity:0.25;cursor:default}' +
        '.mp-gal-prev{left:-6px}.mp-gal-next{right:-6px}' +
        '.mp-gal-dots{display:flex;gap:6px;justify-content:center;margin-top:14px}' +
        '.mp-gal-dot{width:7px;height:7px;border-radius:50%;border:none;padding:0;cursor:pointer;' +
          'background:currentColor;opacity:0.28}' +
        '.mp-gal-dot.is-on{opacity:0.9}' +
        '@media(prefers-reduced-motion:reduce){.mp-gal-track{transition:none}}';
      document.head.appendChild(style);
    }

    var view = document.createElement('div');
    view.className = 'mp-gal-view';
    var track = document.createElement('div');
    track.className = 'mp-gal-track';

    urls.forEach(function (url, i) {
      var cell = document.createElement('div');
      cell.className = 'mp-gal-cell';
      var frame = document.createElement('div');
      frame.className = 'mp-gal-frame';
      var img = document.createElement('img');
      img.src = url;
      img.alt = '';
      img.loading = 'lazy';
      /* Straight to the runtime's lightbox. This used to call the template's
         own and swallow any error, which is why clicking a photograph did
         nothing at all in four templates. */
      img.addEventListener('click', function () {
        _openPhoto(urls, i);
      });
      frame.appendChild(img);
      cell.appendChild(frame);
      track.appendChild(cell);
    });

    view.appendChild(track);
    grid.appendChild(view);

    var prev = document.createElement('button');
    prev.className = 'mp-gal-nav mp-gal-prev';
    prev.setAttribute('aria-label', 'Previous photographs');
    prev.innerHTML = '&#8249;';
    var next = document.createElement('button');
    next.className = 'mp-gal-nav mp-gal-next';
    next.setAttribute('aria-label', 'Next photographs');
    next.innerHTML = '&#8250;';
    grid.appendChild(prev);
    grid.appendChild(next);

    var dots = document.createElement('div');
    dots.className = 'mp-gal-dots';
    grid.appendChild(dots);

    var page = 0;
    var render = function () {
      var per = perView();
      var pages = Math.max(1, Math.ceil(urls.length / per));
      if (page > pages - 1) page = pages - 1;
      if (page < 0) page = 0;

      var cells = track.querySelectorAll('.mp-gal-cell');
      for (var i = 0; i < cells.length; i++) cells[i].style.width = (100 / per) + '%';
      track.style.transform = 'translateX(' + (-page * 100) + '%)';

      prev.disabled = page === 0;
      next.disabled = page >= pages - 1;
      /* One page fits everything: chevrons and dots would be furniture. */
      var many = pages > 1;
      prev.style.display = many ? '' : 'none';
      next.style.display = many ? '' : 'none';

      dots.innerHTML = '';
      if (many) {
        for (var p = 0; p < pages; p++) {
          (function (n) {
            var dot = document.createElement('button');
            dot.className = 'mp-gal-dot' + (n === page ? ' is-on' : '');
            dot.setAttribute('aria-label', 'Photographs ' + (n + 1) + ' of ' + pages);
            dot.addEventListener('click', function () { page = n; render(); });
            dots.appendChild(dot);
          })(p);
        }
      }
    };

    prev.addEventListener('click', function () { page--; render(); });
    next.addEventListener('click', function () { page++; render(); });

    /* Swipe, because a phone shows one photograph at a time. */
    var x0 = null;
    view.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    view.addEventListener('touchend', function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 40) { page += dx < 0 ? 1 : -1; render(); }
      x0 = null;
    }, { passive: true });

    if (_galleryState && _galleryState.onResize) {
      window.removeEventListener('resize', _galleryState.onResize);
    }
    var onResize = function () { render(); };
    window.addEventListener('resize', onResize);
    _galleryState = { onResize: onResize };

    render();
  }

  /* ── GALLERY LIGHTBOX (MP-351) ─────────────────────────────────────────────
     The carousel frames are 4/3 and object-fit:contain, so nothing is cropped
     there — but a photograph shown at a third of the page width is still small,
     and several templates' own gallery grids DO crop to a square. Clicking a
     photograph should open it whole.

     Why the runtime owns this rather than each template: the templates were
     supposed to already. Nine of ten define openLightbox(), and the carousel
     called it. But in coastalchic, modernminimal and pressedpetals the
     `_galleryUrls` array that openLightbox reads is declared INSIDE
     hydrateTemplate, while openLightbox sits at the top level — so it closes
     over a global that does not exist and throws ReferenceError the moment a
     photograph is clicked. Golden Hour has no lightbox at all. The carousel
     meanwhile paints cursor:zoom-in on every image in every template, promising
     an expand that did nothing in four of them.

     One implementation here, given the URLs directly, cannot fall out of scope
     with a template's internals. See _openPhoto for why the templates' own are
     not consulted at all. */
  var _lbState = null;

  function _ensureLightbox() {
    if (document.getElementById('mp-lb')) return;
    var st = document.createElement('style');
    st.id = 'mp-lb-css';
    st.textContent =
      '#mp-lb{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,0.92);' +
        'display:none;align-items:center;justify-content:center}' +
      '#mp-lb.is-open{display:flex}' +
      /* contain, never cover: the whole point is to see the photograph
         uncropped, which is what the ticket asks for. */
      '#mp-lb img{max-width:92vw;max-height:86vh;width:auto;height:auto;' +
        'object-fit:contain;display:block;border-radius:2px}' +
      '#mp-lb .mp-lb-x{position:absolute;top:14px;right:18px;background:none;border:none;' +
        'color:#fff;font-size:30px;line-height:1;cursor:pointer;padding:6px}' +
      '#mp-lb .mp-lb-nav{position:absolute;top:50%;transform:translateY(-50%);' +
        'background:rgba(255,255,255,0.14);border:none;color:#fff;font-size:26px;' +
        'width:46px;height:46px;border-radius:50%;cursor:pointer}' +
      '#mp-lb .mp-lb-prev{left:16px}#mp-lb .mp-lb-next{right:16px}' +
      '#mp-lb .mp-lb-count{position:absolute;bottom:18px;left:0;right:0;text-align:center;' +
        'color:rgba(255,255,255,0.75);font-size:12px;letter-spacing:0.08em}' +
      '@media(max-width:600px){#mp-lb .mp-lb-nav{width:38px;height:38px;font-size:20px}}';
    document.head.appendChild(st);

    var lb = document.createElement('div');
    lb.id = 'mp-lb';
    lb.setAttribute('role', 'dialog');
    lb.setAttribute('aria-modal', 'true');
    lb.innerHTML =
      '<button class="mp-lb-x" aria-label="Close">&times;</button>' +
      '<button class="mp-lb-nav mp-lb-prev" aria-label="Previous photograph">&#8249;</button>' +
      '<img alt="">' +
      '<button class="mp-lb-nav mp-lb-next" aria-label="Next photograph">&#8250;</button>' +
      '<div class="mp-lb-count"></div>';
    document.body.appendChild(lb);

    var close = function () {
      lb.classList.remove('is-open');
      document.body.style.overflow = _lbState && _lbState.prevOverflow || '';
    };
    var step = function (dir) {
      if (!_lbState || !_lbState.urls.length) return;
      _lbState.i = (_lbState.i + dir + _lbState.urls.length) % _lbState.urls.length;
      _paintLightbox();
    };
    lb.querySelector('.mp-lb-x').addEventListener('click', close);
    lb.querySelector('.mp-lb-prev').addEventListener('click', function (e) { e.stopPropagation(); step(-1); });
    lb.querySelector('.mp-lb-next').addEventListener('click', function (e) { e.stopPropagation(); step(1); });
    /* Backdrop only. Clicking the photograph itself must not close it. */
    lb.addEventListener('click', function (e) { if (e.target === lb) close(); });
    document.addEventListener('keydown', function (e) {
      if (!lb.classList.contains('is-open')) return;
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'ArrowRight') step(1);
    });
  }

  function _paintLightbox() {
    var lb = document.getElementById('mp-lb');
    if (!lb || !_lbState) return;
    lb.querySelector('img').src = _lbState.urls[_lbState.i];
    lb.querySelector('.mp-lb-count').textContent =
      (_lbState.i + 1) + ' / ' + _lbState.urls.length;
  }

  /* Always the runtime's own lightbox, never the template's.
     
     The first version of this tried the template's openLightbox() first and
     only fell back on a thrown error. That is not good enough, because a
     template lightbox has three ways to fail and only one of them throws:
     Golden Hour has none at all; coastalchic, modernminimal and pressedpetals
     throw ReferenceError because the _galleryUrls they read is declared inside
     hydrateTemplate while the function sits at the top level; and any of them
     can return early and silently when its markup is missing, in which case the
     call "succeeds", nothing opens, and the fallback never runs. That last case
     is unfixable from out here — there is no way to ask whether someone else's
     lightbox actually opened.

     So this does not ask. The carousel has already replaced the template's own
     gallery grid, which means the template's click handlers are not attached to
     anything on the page any more; deferring to its lightbox was keeping half
     of a mechanism whose other half had been swapped out. One implementation,
     the same in all ten templates, given the URLs directly so it cannot fall
     out of scope with a template's internals. */
  function _openPhoto(urls, i) {
    if (!urls || !urls.length) return;
    _ensureLightbox();
    var lb = document.getElementById('mp-lb');
    _lbState = { urls: urls, i: i, prevOverflow: document.body.style.overflow };
    _paintLightbox();
    lb.classList.add('is-open');
    document.body.style.overflow = 'hidden';
  }

  /* Read one of the colour keys back out of custom_css.
     The name is guarded against the numbered ones: an unanchored "text" also
     matches "--text2:" and "--text3:". */
  function _cssColorVar(css, name) {
    if (!css) return '';
    try {
      var m = String(css).match(new RegExp('--' + name + '\\s*:\\s*(#[0-9a-fA-F]{3,8})'));
      return m ? m[1] : '';
    } catch (e) { return ''; }
  }

  /* The couple's RSVP line, ready to render, or '' when the box is empty.

     Empty is not the same as ''. The editor leaves a filler <br> at the end of
     a box so the browser shows the last line break, and a box that has been
     cleared can hold nothing but that - plus whatever &nbsp; the browser put
     in while they were typing. All of it is markup with no text in it, and
     none of it should reach the page. */
  function _noteHtml(raw) {
    var html = String(raw || '').replace(/<br[^>]*data-mp-filler[^>]*>/gi, '');
    var text = html.replace(/<[^>]*>/g, '')
                   .replace(/&nbsp;|&#160;/gi, ' ')
                   .replace(/\s+/g, ' ')
                   .trim();
    return text ? html.trim() : '';
  }

  /* A yes/no the couple set, surviving the trip to the live site.

     MP-908. registry_preview is built by the editor from a record column, and
     the live page fetches the record straight from the API - where that column
     does not appear. The runtime tests `=== false`, so an absent key read as
     "not switched off" and the preview showed whether the toggle was on or
     not. Exactly the fault MP-354 had with Site Background and Accent.

     Same remedy: custom_css is the one channel proven to carry a couple's
     settings to the live site, so the flag rides along in it. Reads the column
     first, because in the editor's own payload it is authoritative and
     immediate. */
  /* Everything the editor stores in custom_css that is NOT the couple's own CSS.
     One list: a key added to the editor and not here is injected as a loose
     declaration and breaks the sheet it lands in. */
  var _STORAGE_KEYS = ['bg', 'accent', 'accent2', 'accent3',
                       'text', 'text2', 'text3', 'registry-preview', 'button'];
  var _STORAGE_KEY_RE = new RegExp(
    '--(?:' + _STORAGE_KEYS.join('|') + ')\\s*:\\s*[^;]+;?', 'g');

  function _cssFlag(css, name) {
    var m = new RegExp('--' + name + '\\s*:\\s*([01])\\s*(?:;|$)').exec(String(css || ''));
    return m ? m[1] === '1' : null;
  }

  function _flagOff(d, key, cssName) {
    if (d && d[key] === false) return true;
    if (d && d[key] === true) return false;
    var f = _cssFlag(d && d.custom_css, cssName);
    return f === false;
  }

  /* MP-910, as tested. Two pieces of copy kept a fixed colour when the couple
     set their text colours: the registry description (a fixed translucent dark
     on the light registry bands, white or cream on the dark ones) and the Book
     Now label on Heirloom Bloom's and Sage & Still's filled buttons (white,
     where every other filled button follows Text 2). They follow the panel now
     - Text on a light band, Text 2 on a dark one, keeping the design's slight
     transparency - and only once the couple has chosen; the design's colours
     stand otherwise. */
  var _REG_NOTE_DARK = { pressedpetals: 1, sageandstill: 1, vintagelovestory: 1, whimsicalromance: 1 };
  var _BOOK_ON_TEXT2 = { heirloombloom: 1, sageandstill: 1 };
  function applyPanelToFixedCopy(d) {
    try {
      var c = (d && d.customization) || {};
      var v = TEMPLATE_COLOR_VARS[TID] || TEMPLATE_COLOR_VARS.pressedpetals;
      // #registryBody on Golden Hour and Heirloom Bloom; #registryInfo elsewhere.
      var note = document.getElementById('registryInfo') || document.getElementById('registryBody');
      if (note) {
        var dark = !!_REG_NOTE_DARK[TID];
        var chosen = dark ? c.text2_color : c.text_color;
        var varName = dark ? v.ink2 : v.ink;
        if (note.dataset.mpNoteAlpha === undefined) {
          note.style.color = '';
          var m = /rgba?\(([^)]+)\)/.exec(getComputedStyle(note).color || '');
          var parts = m ? m[1].split(',') : [];
          note.dataset.mpNoteAlpha = parts.length > 3 ? String(Math.round(parseFloat(parts[3]) * 100)) : '100';
        }
        note.style.color = (chosen && varName)
          ? 'color-mix(in srgb, var(' + varName + ') ' + note.dataset.mpNoteAlpha + '%, transparent)' : '';
      }
      if (_BOOK_ON_TEXT2[TID]) {
        Array.prototype.forEach.call(document.querySelectorAll('a'), function (a) {
          if (!/book\s*now/i.test(a.textContent || '')) return;
          a.style.color = (c.text2_color && v.ink2) ? 'var(' + v.ink2 + ')' : '';
        });
      }
    } catch (e) {}
  }

  function applyCustomColors(d) {
    var c = d && d.customization;
    if (!c) return;
    var v = TEMPLATE_COLOR_VARS[TID] || TEMPLATE_COLOR_VARS.pressedpetals;

    /* THE LIVE SITE HAS TO DERIVE THESE ITSELF.
       Only primary_color and accent_color are columns on the record. The other
       five tones are stored as keys inside custom_css, and in the editor the
       block unpacks them into the preview payload before sending it. Nothing
       does that on live: the page fetches the record straight from the API, so
       customization arrives with the two columns and nothing else, and every
       colour the couple set beyond Site Background and Accent silently did not
       apply. That is why the changes showed in preview and not on the site.
       Falling back to custom_css here makes both paths read the same source. */
    var css = d.custom_css || '';
    var pick = function (fromPayload, key) {
      return fromPayload || _cssColorVar(css, key);
    };

    /* NO custom_css fallback for these two. Their columns are the only source.

       They had one, added when the API appeared not to return them. That was
       the wrong diagnosis: the API was reading "Primary Color" and "Accent
       Color" while the columns are named "Custom Colors Primary" and "Custom
       Colors Accent", which is now fixed in main.py. The fallback stayed, and
       cost three further faults - a reset that emptied the columns and left
       the custom_css copy standing, storage keys that corrupted the injected
       stylesheet, and finally a STALE --accent in custom_css repainting the
       events band while the picker showed the template default, because an
       empty column displays as the default and nothing in the editor could
       show what was really being applied.

       A value a couple cannot see and cannot clear is worse than a missing
       one. The column is authoritative now; empty means the design's own. */
    var pairs = [[v.bg, c.primary_color || ''],
                 [v.accent, c.accent_color || ''],
                 [v.ink, pick(c.text_color, 'text(?![0-9])')],
                 [v.ink2, pick(c.text2_color, 'text2')],
                 [v.ink3, pick(c.text3_color, 'text3')],
                 [v.accent2, pick(c.accent2_color, 'accent2')],
                 [v.accent3, pick(c.accent3_color, 'accent3')]];
    try {
      var root = document.documentElement.style;
      /* A slot may name one variable or several - see whimsicalromance, where
         the body copy and everything else are two aliases of one colour. */
      var flat = [];
      for (var p = 0; p < pairs.length; p++) {
        var names = pairs[p][0];
        names = (Object.prototype.toString.call(names) === '[object Array]') ? names : [names];
        for (var q = 0; q < names.length; q++) flat.push([names[q], pairs[p][1]]);
      }
      pairs = flat;
      for (var i = 0; i < pairs.length; i++) {
        var name = pairs[i][0], val = pairs[i][1];
        if (!name) continue;
        if (val) root.setProperty(name, val);
        else root.removeProperty(name);   /* cleared: back to the design */
      }
    } catch (e) {}
  }

  /* ── FONTS BY ROLE ─────────────────────────────────────────────────────────
     Headings, body and menu are set separately. The face is applied through the
     template's own CSS variables, so it lands wherever that template already
     uses that variable.

     Size is harder: templates set type with clamp() and rem, so a plain CSS
     override would throw away the fluid scale that keeps them readable at every
     width. Instead each element is MEASURED and its computed size multiplied,
     which preserves the template's proportions whatever the viewport, and is
     redone on resize because clamp() depends on it. */
  var FONT_ROLE_SCALES = { small: 0.9, medium: 1, large: 1.15, 'very-large': 1.3 };

  function _roleTargets(role) {
    if (role === 'menu') {
      return document.querySelectorAll(
        '.top-nav a, nav a, .menu-drawer a, .mp-mnav-panel a');
    }
    if (role === 'heading') {
      return document.querySelectorAll(
        'h1, h2, h3, [class*="-title"], [class*="Title"], .oval-title');
    }
    /* Body: every piece of text DRAWN IN the Body Text face - not a guessed list
       of element kinds, which missed most of Vintage Love Story's body text (its
       story, event details, travel and registry note did not move with Size).
       The same principle as the face itself: Body Text sizes exactly the text in
       its font. Headings, menus, buttons and the couple's names keep their own. */
    var listed = Array.prototype.slice.call(document.querySelectorAll('p, li, .story-body, [class*="-answer"], [class*="-detail"], [class*="-address"]'));
    try {
      var cs = getComputedStyle(document.documentElement);
      var faceOf = function (stack) { return String(stack || '').split(',')[0].replace(/["']/g, '').trim().toLowerCase(); };
      var faces = {};
      var bv = (CFG.bodyVar || '--body'); faces[faceOf(cs.getPropertyValue(bv))] = 1;
      faces[faceOf(cs.getPropertyValue('--body-font'))] = 1;
      delete faces[''];
      var skip = 'h1, h2, h3, h4, [class*="-title"], [class*="Title"], .oval-title, nav, .top-nav, .menu-drawer, .mp-mnav-panel, button, .travel-cta, [data-mp-btnbg], script, style';
      var tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), n, seen = [];
      while ((n = tw.nextNode())) {
        if (!n.textContent.trim()) continue;
        var el = n.parentElement;
        if (!el || seen.indexOf(el) > -1 || listed.indexOf(el) > -1) continue;
        if (el.closest(skip) || _isNamesEl(el) || (el.closest && _namesEls().some(function (x) { return x.contains(el); }))) continue;
        if (!faces[faceOf(getComputedStyle(el).fontFamily)]) continue;
        seen.push(el);
      }
      return listed.concat(seen);
    } catch (e) { return listed; }
  }

  var _fontScaleTimer = null;

  function _scaleNodes(nodes, scale) {
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.closest && el.closest('.mp-brand-footer')) continue;
      /* The template's own size, remembered once, so repeated passes scale from
         the original rather than compounding. */
      if (!el.hasAttribute('data-mp-base-size')) {
        el.setAttribute('data-mp-base-size', parseFloat(getComputedStyle(el).fontSize) || 0);
      }
      var base = parseFloat(el.getAttribute('data-mp-base-size')) || 0;
      if (!base) continue;
      if (!scale || scale === 1) el.style.removeProperty('font-size');
      else el.style.fontSize = (base * scale).toFixed(2) + 'px';
    }
  }

  /* One section's own face and size, overriding the site-wide roles. Applied as
     inline styles rather than injected CSS: the templates set type through
     their own variables and class rules, and a scoped stylesheet would have to
     out-specify all of them. */
  function applySectionFonts(settings) {
    var sections = (settings && settings.sections) || {};
    Object.keys(sections).forEach(function (key) {
      var cfg = sections[key] || {};
      if (!cfg.font && !cfg.size) return;
      var ids = SECTION_ANCHORS[key];
      if (!ids) return;
      var sec = null;
      for (var i = 0; i < ids.length && !sec; i++) sec = document.getElementById(ids[i]);
      if (!sec) return;

      var nodes = sec.querySelectorAll(
        'h1,h2,h3,h4,p,li,span,div,[class*="-title"],[class*="-answer"],[class*="-detail"],[class*="-address"]');
      if (cfg.font) {
        for (var j = 0; j < nodes.length; j++) {
          /* Only elements that actually carry text, or a wrapper would set the
             face for children that have their own. */
          if (!nodes[j].querySelector || nodes[j].querySelector('h1,h2,h3,h4,p,li')) continue;
          nodes[j].style.fontFamily = "'" + cfg.font + "',serif";
        }
      }
      if (cfg.size) _scaleNodes(nodes, FONT_ROLE_SCALES[cfg.size]);
    });
  }

  function applyRoleSizes(settings) {
    var roles = ['heading', 'body', 'menu'];
    roles.forEach(function (role) {
      var cfg = settings[role] || {};
      var scale = FONT_ROLE_SCALES[cfg.size];
      var nodes = _roleTargets(role);
      _scaleNodes(nodes, scale);
    });
  }

  /* Every font variable this file can set on <html>. Cleared before each pass
     and on reset, so a role the couple has since un-chosen goes back to the
     design. Only setting meant a cleared choice stayed on the preview until a
     reload - including the two role variables added for MP-354. */
  function _clearRoleFonts(root) {
    [CFG.scriptVar, CFG.displayVar, CFG.bodyVar, CFG.headingVar,
     '--menu-font', '--heading-font', '--body-font'].forEach(function (v) {
      if (v) { try { root.removeProperty(v); } catch (e) {} }
    });
  }

  function applyFontSettings(d) {
    var settings = (d && d.font_settings) || null;
    /* Couple Names is set on the names themselves, not as a page-wide variable,
       so it must be PUT BACK when there is no choice - "Reset to template
       default" sends none, and this returned before reaching it: the dropdown
       went back, the names did not (owner, 11/02). */
    if (!settings || !Object.keys(settings).length) { _applyNamesFont(null); return false; }

    var root = document.documentElement.style;
    _clearRoleFonts(root);
    /* MP-962. The design's own menu face, read now - with every role variable
       just cleared back to the design's - before Body Text or Section Headings
       is written. A template's --menu-font is often var(--body) (or a heading
       variable), so writing the body face carried straight into the menu. */
    var _designMenuFont = '';
    try { _designMenuFont = getComputedStyle(document.documentElement).getPropertyValue('--menu-font').trim(); } catch (e) {}
    var families = [];
    var roleVar = {
      // scriptVar FIRST. On half the templates displayVar is the same variable
      // as bodyVar — Pressed Petals sets both to --serif — so writing the
      // heading face there changed the body copy and left the headings alone,
      // which is exactly what it looked like. The decorative face these
      // templates use for section titles is scriptVar.
      heading: CFG.headingVar || CFG.scriptVar || CFG.displayVar,
      body: CFG.bodyVar,
      /* MP-354. Every template declares --menu-font, defaulting to the face its
         menu already used (often the body face, through var()), and both the
         desktop menu and the phone drawer read it. This wrote CFG.bodyVar,
         so Menu Links changed all body text and, on Regal Boho and Sage &
         Still, never reached the menu at all. A template without the variable
         simply ignores it. */
      menu: '--menu-font',
    };
    Object.keys(settings.sections || {}).forEach(function (k) {
      var f = settings.sections[k] && settings.sections[k].font;
      if (f) families.push(f);
    });
    if (settings.names && settings.names.font) families.push(settings.names.font);
    _applyNamesFont(settings.names || null);
    ['heading', 'body', 'menu'].forEach(function (role) {
      var cfg = settings[role] || {};
      if (!cfg.font) return;
      families.push(cfg.font);
      var v = roleVar[role];
      /* With the design's own backups after it, not a bare serif: if the chosen
         face cannot be drawn, the page falls back exactly as the design does -
         choosing Vintage Love Story's Stack Sans Headline for its menu fell to a
         serif where the default fell to Inter (owner, 11/02). */
      if (v) root.setProperty(v, "'" + cfg.font + "'," + _designBackups(v));
      /* Headings that a design sets in a face other than v read
         var(--heading-font, <their face>), so the choice reaches them too
         (Coastal Chic, Whimsical Romance). Unused everywhere else. */
      if (role === 'heading') root.setProperty('--heading-font', "'" + cfg.font + "',serif");
      /* The same for body copy a design sets in a face of its own - Sage &
         Still's Ovo, Vintage Love Story's Our Story (MP-948): those rules read
         var(--body-font, <their face>). Titles follow Section Headings and body
         copy follows Body Text on every design. */
      if (role === 'body') root.setProperty('--body-font', "'" + cfg.font + "',serif");
    });
    /* The menu changes only with Menu Links. Without a menu choice it keeps the
       face it was designed with, whatever Body Text or Section Headings do. */
    if (!(settings.menu && settings.menu.font) && _designMenuFont) root.setProperty('--menu-font', _designMenuFont);

    if (families.length) loadGoogleFonts(families);

    /* After layout, and again on resize, because clamp() is viewport-dependent. */
    /* Sections last, so a section's own choice wins over the site-wide role. */
    var run = function () {
      try { applyRoleSizes(settings); } catch (e) {}
      try { applySectionFonts(settings); } catch (e) {}
    };
    if (window.requestAnimationFrame) requestAnimationFrame(function () { requestAnimationFrame(run); });
    else setTimeout(run, 0);
    try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(run); } catch (e) {}
    if (_fontScaleTimer) window.removeEventListener('resize', _fontScaleTimer);
    _fontScaleTimer = function () { clearTimeout(_fontScaleTimer._t); _fontScaleTimer._t = setTimeout(run, 150); };
    window.addEventListener('resize', _fontScaleTimer);
    return true;
  }

  /* The design's own font list for a variable, minus its first face, read once
     before any choice is written - its backups. */
  var _designStacks = {};
  function _designBackups(v) {
    try {
      if (!(v in _designStacks)) _designStacks[v] = getComputedStyle(document.documentElement).getPropertyValue(v).trim();
      var rest = _designStacks[v].split(',').slice(1).map(function (x) { return x.trim(); }).filter(Boolean);
      return rest.length ? rest.join(',') : 'serif';
    } catch (e) { return 'serif'; }
  }
  try { ['--display', '--body', '--menu-font', '--heading', '--serif', '--sans', '--script'].forEach(function (v) { _designBackups(v); }); } catch (e) {}

  /* 2. A design's own face whose files did not load (an error on every face of
     it) is fetched from Google Fonts when it is one - for the default and for a
     choice alike - so the page shows the face the design names. */
  function _rescueOwnFonts() {
    try {
      if (!document.fonts || !document.fonts.forEach) return;
      var st = {};
      document.fonts.forEach(function (ff) {
        var fam = String(ff.family).replace(/["']/g, '').trim();
        st[fam] = st[fam] || { err: 0, ok: 0 };
        if (ff.status === 'error') st[fam].err++; else if (ff.status === 'loaded') st[fam].ok++;
      });
      var known = {}; CONTENT_FONTS.forEach(function (n) { known[n.toLowerCase()] = n; });
      var rescue = Object.keys(st).filter(function (f) { return st[f].err && !st[f].ok && known[f.toLowerCase()]; }).map(function (f) { return known[f.toLowerCase()]; });
      if (rescue.length) { window.__mpFontRescued = rescue; loadGoogleFonts(rescue, true); }
    } catch (e) {}
  }
  try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { setTimeout(_rescueOwnFonts, 50); }); } catch (e) {}

  function loadGoogleFonts(names, force) {
    /* Not a face the design already ships (its own @font-face files): fetched
       from Google as well, the same name had two sets of files and the browser
       could draw Google's edition - so re-picking Vintage Love Story's own
       Stack Sans Headline for its menu looked different from the default,
       until Reset (owner, 11/02). The design's files are what it was drawn
       with; they are what a choice of the same face uses. */
    try {
      var _own = {};
      Array.prototype.forEach.call(document.styleSheets, function (sh) {
        var rules; try { rules = sh.cssRules; } catch (e) { return; }
        Array.prototype.forEach.call(rules || [], function (r) {
          if (r.type === 5 && r.style) _own[String(r.style.getPropertyValue('font-family')).replace(/["']/g, '').trim().toLowerCase()] = 1;
        });
      });
      var _before = (names || []).slice();
      if (!force) names = (names || []).filter(function (n) { return !_own[String(n).replace(/["']/g, '').trim().toLowerCase()]; });
      window.__mpFontLog = { asked: _before, fetched: names.slice(), skippedAsOwn: _before.filter(function (n) { return names.indexOf(n) === -1; }) };
      if (!names.length) return;
    } catch (e) {}
    /* One family per request, and no :wght@ list.

       This asked for 300;400;500;600;700 for every family in a single
       stylesheet. css2 answers 400 for a weight a family does not have, and a
       400 fails the WHOLE request - so one single-weight face took down every
       other font with it. Pinyon Script, Great Vibes, Ballet and La Belle
       Aurore all ship one weight, so any template using one of them lost its
       headings AND its body copy to fallback faces. That is the "Flights in the
       wrong font" in the preview: the box was right, the page had no Pinyon
       Script to render with.

       loadContentFonts already worked this out and says so in its own comment;
       the role fonts never got the same treatment. Bold is synthesised, which
       is what was happening anyway whenever the request failed. */
    var wanted = names.map(function (n) {
      return 'https://fonts.googleapis.com/css2?family=' +
        encodeURIComponent(n).replace(/%20/g, '+') + '&display=swap';
    });
    /* Reuse the elements already on the page rather than replacing them, so
       hydrate running on every keystroke does not re-request the same faces. */
    var have = {};
    Array.prototype.slice.call(document.querySelectorAll('link[data-mp-role-font]'))
      .forEach(function (el) {
        if (wanted.indexOf(el.href) === -1) { el.parentNode.removeChild(el); return; }
        have[el.href] = 1;
      });
    wanted.forEach(function (href) {
      if (have[href]) return;
      var el = document.createElement('link');
      el.rel = 'stylesheet';
      el.setAttribute('data-mp-role-font', '1');
      el.href = href;
      document.head.appendChild(el);
    });
  }

  /* ── Fonts the couple applied to CONTENT (MP-332) ───────────────────────────
     A font picked in the Content tab lands on a run of text, not on a role:
     <span style="font-family:'Pinyon Script'">Cocktail Attire</span>. Only the
     three role fonts and the per-section fonts from font_settings were ever
     requested from Google, so nothing downloaded that face and the browser fell
     back to the nearest serif. That is why the preview showed a different font
     from the one that was picked, and why it looked like a font change had been
     applied to the wrong words: the few faces that happened to already be on the
     page did change, and the rest quietly did not.

     Allow-listed rather than pattern-matched, and it has to be. css2 answers
     400 for a family it does not recognise, and a 400 fails the WHOLE request -
     so a single stray value in a pasted span would take down every other font in
     the same stylesheet, including the couple's headings. Keep in sync with
     FONTS in the Softr block (Website.txt); nothing breaks if it drifts, a font
     added there and not here simply will not download. */
  var CONTENT_FONTS = [
    'Aboreto', 'Ballet', 'Barlow Condensed', 'Comic Neue', 'Corben', 'Cormorant Garamond',
    'Dancing Script', 'DM Sans', 'EB Garamond', 'Great Vibes',
    'Instrument Serif', 'Inter', 'La Belle Aurore', 'Lancelot', 'Lexend Deca',
    'Libre Baskerville', 'Lora', 'Luxurious Script', 'Montserrat',
    'Noto Serif', 'Nunito Sans', 'Open Sans', 'Oswald', 'Ovo', 'Pacifico', 'Pinyon Script',
    'Playfair Display', 'Poppins', 'Roboto', 'Sorts Mill Goudy', 'Stack Sans Headline'
  ];
  var _contentFontIndex = null;

  function _knownContentFont(name) {
    if (!_contentFontIndex) {
      _contentFontIndex = {};
      for (var i = 0; i < CONTENT_FONTS.length; i++) {
        _contentFontIndex[CONTENT_FONTS[i].toLowerCase()] = CONTENT_FONTS[i];
      }
    }
    /* ENTITIES FIRST, then quotes. MP-332.

       The couple's font lives in a span the browser serialised itself, and a
       family whose name has a space in it comes back QUOTED:

           <span style='font-family: "Great Vibes", serif;'>

       That span sits inside a double-quoted HTML attribute in the payload, so
       those quotes arrive as &quot;. Trimming [\s"'] does not touch an entity,
       so the name looked up was &quot;Great Vibes&quot;, which is in no list -
       nothing was collected, no stylesheet was requested, and the face fell
       back silently.

       A ONE-WORD family needs no quotes, has no entities, and matched fine.
       That is the whole of "it works for some fonts and not others": every
       multi-word face was broken and every single-word face worked. */
    var n = String(name || '')
      .replace(/&quot;|&#0*34;|&apos;|&#0*39;/gi, '')
      .replace(/^[\s"']+|[\s"']+$/g, '');
    /* Return the canonical spelling, not the couple's. css2 is case-sensitive
       on the family name and would 400 on "playfair display". */
    return _contentFontIndex[n.toLowerCase()] || null;
  }

  /* Every string field, not a fixed list: the picker is available on all of the
     rich-text fields, and a new one should not have to be remembered here. */
  function collectContentFonts(d) {
    var seen = {}, out = [];
    if (!d) return out;
    /* Runs to the ; or the > that ends the tag, so the attribute's own closing
       quote can be swept up in the value - _knownContentFont trims it off. */
    /* /g IS LOAD-BEARING, not stylistic. The loop below is
       `while ((m = re.exec(v)))`, and a non-global regex ignores lastIndex and
       returns the same match for ever - the page does not fail, it hangs. The
       suite hung on exactly that while this was being tested. */
    var re = /font-family\s*:\s*([^;>]+)/gi;
    var keys = Object.keys(d);
    for (var i = 0; i < keys.length; i++) {
      var v = d[keys[i]];
      if (typeof v !== 'string' || v.indexOf('font-family') === -1) continue;
      /* AN ENTITY CARRIES ITS OWN SEMICOLON, and the pattern above stops at the
         first one. A quoted family arrives as

             font-family: &quot;Great Vibes&quot;, serif;

         so the capture ended at the semicolon inside &quot; and came back as
         the four characters "&quot" - no family, nothing collected, no
         stylesheet requested, and the face silently fell back.

         Decoded here rather than widened in the pattern: the entity is not part
         of the value, it is how the value survived being put in an attribute,
         so the right place to undo it is before anything tries to read it. */
      v = v.replace(/&quot;|&#0*34;/gi, '"').replace(/&apos;|&#0*39;/gi, "'");
      re.lastIndex = 0;
      var m;
      while ((m = re.exec(v))) {
        var parts = m[1].split(',');
        for (var j = 0; j < parts.length; j++) {
          var name = _knownContentFont(parts[j]);
          if (name && !seen[name]) { seen[name] = 1; out.push(name); }
        }
      }
    }
    return out;
  }

  function loadContentFonts(names) {
    if (!names || !names.length) return;
    var link = document.getElementById('mp-content-fonts');
    if (!link) {
      link = document.createElement('link');
      link.id = 'mp-content-fonts';
      link.rel = 'stylesheet';
      document.head.appendChild(link);
    }
    /* Deliberately no :wght@ list, unlike the role fonts. Several of the
       picker's faces ship a single weight - Pinyon Script, Great Vibes, Ballet,
       La Belle Aurore - and css2 answers 400 for a weight a family does not
       have, which would drop every other family in the same request. Inline
       content needs the default face; bold inside it is synthesised, exactly as
       it is today.

       A SEPARATE element from mp-role-fonts, so that even if this request does
       fail it cannot take the headings and body copy down with it. */
    var href = 'https://fonts.googleapis.com/css2?' +
      names.map(function (n) {
        return 'family=' + encodeURIComponent(n).replace(/%20/g, '+');
      }).join('&') + '&display=swap';
    /* hydrate() runs on every keystroke in the editor; re-assigning an identical
       href re-fetches and makes the text flash. */
    if (link.getAttribute('href') !== href) link.setAttribute('href', href);
  }

  function applyCustomFont(fontName) {
    var root = document.documentElement.style;

    // Clearing has to actively undo, not quietly do nothing. "Reset to template
    // default" sends an empty value, and returning early left the previous font
    // on the page — so the button looked broken.
    _clearRoleFonts(root);
    if (!fontName) {
      var stale = document.getElementById('mp-custom-font');
      if (stale && stale.parentNode) stale.parentNode.removeChild(stale);
      return;
    }

    var isCursive = CURSIVE_FONTS.some(function (f) { return fontName.indexOf(f) !== -1; });

    // One element, reused. hydrate() runs on every payload the editor posts, so
    // appending added a stylesheet link per keystroke.
    var link = document.getElementById('mp-custom-font');
    if (!link) {
      link = document.createElement('link');
      link.id = 'mp-custom-font';
      link.rel = 'stylesheet';
      document.head.appendChild(link);
    }
    link.href = 'https://fonts.googleapis.com/css2?family=' +
      encodeURIComponent(fontName).replace(/%20/g, '+') + ':wght@300;400;500;600;700&display=swap';

    var stack = "'" + fontName + "'," + (isCursive ? 'cursive' : 'serif');

    if (isCursive) {
      // A script face replaces only the decorative slot. Forcing it onto body
      // copy makes long paragraphs unreadable.
      root.setProperty(CFG.scriptVar || CFG.displayVar, stack);
    } else {
      if (CFG.displayVar) root.setProperty(CFG.displayVar, stack);
      if (CFG.bodyVar && CFG.bodyVar !== CFG.displayVar) root.setProperty(CFG.bodyVar, stack);
    }
  }

  /* ==========================================================================
     FULL-PAGE SCREENS (Save the Date / password / coming soon / not found)
     ==========================================================================
     All four are themed from CFG.palette + CFG.fonts so they look like the
     couple's chosen template rather than a generic error page.
  ========================================================================== */
  function fmtDate(iso) {
    if (!iso) return '';
    try {
      var d = new Date(String(iso).length === 10 ? iso + 'T00:00:00Z' : iso);
      if (isNaN(d.getTime())) return String(iso);
      return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
    } catch (e) { return String(iso); }
  }

  function screenShell(inner, extraCss, theme) {
    // Every one of these replaces the page: the password gate, Coming Soon, not
    // found, the error screen. They must lift the veil too, or a couple whose
    // site is unpublished or password-protected would stare at a blank page
    // until the safety timer fired.
    liftVeil();
    // Defaults to the couple's template, but a screen can hand in its own —
    // Coming Soon and Not Found use the product's palette instead.
    var p = (theme && theme.palette) || CFG.palette;
    var f = (theme && theme.fonts) || CFG.fonts;
    document.body.className = '';
    document.body.innerHTML =
      '<style>' +
      '.mp-screen{min-height:calc(100vh - 210px);display:flex;align-items:center;justify-content:center;' +
        'padding:56px 20px;background:' + p.bg + ';color:' + p.ink + ';text-align:center;box-sizing:border-box}' +
      'body{margin:0;background:' + p.bg + '}' +
      '.mp-screen *{box-sizing:border-box}' +
      '.mp-inner{max-width:560px;width:100%}' +
      '.mp-display{font-family:' + f.display + ';font-weight:400;line-height:1.1;margin:0;' +
        'font-size:clamp(2.6rem,8vw,4.4rem);color:' + p.ink + '}' +
      '.mp-body{font-family:' + f.body + ';font-size:1rem;line-height:1.7;opacity:0.85;margin:0 auto;max-width:440px}' +
      '.mp-eyebrow{font-family:' + f.body + ';font-size:0.72rem;letter-spacing:0.22em;' +
        'text-transform:uppercase;opacity:0.7;margin:0 0 18px}' +
      '.mp-date{font-family:' + f.body + ';font-size:0.95rem;letter-spacing:0.16em;' +
        'text-transform:uppercase;margin:18px 0 0;opacity:0.9}' +
      '.mp-rule{width:80px;height:1px;background:' + p.rule + ';margin:26px auto}' +
      '.mp-hero{width:100%;max-width:420px;aspect-ratio:4/5;object-fit:cover;margin:0 auto 30px;display:block}' +
      '.mp-foot{margin-top:44px;padding-top:20px;border-top:1px solid ' + p.rule + ';' +
        'font-family:' + f.body + ';font-size:0.66rem;letter-spacing:0.2em;text-transform:uppercase;opacity:0.5}' +
      (extraCss || '') +
      '</style>' +
      '<div class="mp-screen"><div class="mp-inner">' + inner + '</div></div>';
    document.body.classList.remove('hydrating');
    document.body.style.visibility = 'visible';
    /* The real footer, the same one every other page carries.

       These screens replace the whole document, so the footer the site builds
       at the end of hydrate was never there - the gate showed the single grey
       MYPLANNING.AI line this shell draws itself. A guest who lands on a
       locked site sees this page and nothing else, so it is the one place the
       footer matters most.

       After the body is visible, because renderBrandFooter appends to it. */
    try { renderBrandFooter(theme && theme.footer); } catch (e) {}
  }

  // ── Save the Date ────────────────────────────────────────────────────────
  // Save the Date is the template's own hero page with everything below it
  // hidden, plus a banner line. It is NOT a separate generic screen: the couple
  // picked a template and the announcement should look like it, using the same
  // hero photo (including the template's built-in one when they haven't
  // uploaded their own), the same type and the same colours.
  var STD_NAV_SELECTORS = [
    '[onclick*="openMenu"]', '.nav-hamburger', '.nav-toggle',
    '#siteNav', '#heroNav', '#topNav', '#menuOverlay', '#menuDrawer',
    '#navLinks', '#menuLinks'
  ].join(',');

  /* Hide reversibly: remember the inline display we found, so switching Save
     the Date back off restores exactly what was there — including sections the
     couple had already toggled off themselves, which must stay off. */
  function _stdHide(el) {
    if (!el || el.getAttribute('data-mp-std-hidden') !== null) return;
    el.setAttribute('data-mp-std-hidden', el.style.display || '');
    el.style.display = 'none';
  }

  function _stdRemoveBlocks() {
    try {
      /* The whole block. Earlier this removed .mp-std-top and .mp-std-bottom,
         which were appended into the template's hero; they live inside
         .mp-std-block now, so both forms are swept for a page that still has
         the old shape in place. */
      document.querySelectorAll('.mp-std-block,.mp-std-top,.mp-std-bottom')
        .forEach(function (el) { if (el.parentNode) el.parentNode.removeChild(el); });
      var st = document.getElementById('mp-std-css');
      if (st && st.parentNode) st.parentNode.removeChild(st);
    } catch (e) {}
  }

  function clearSaveTheDate() {
    _stdRemoveBlocks();
    try {
      var hidden = document.querySelectorAll('[data-mp-std-hidden]');
      for (var i = 0; i < hidden.length; i++) {
        hidden[i].style.display = hidden[i].getAttribute('data-mp-std-hidden') || '';
        hidden[i].removeAttribute('data-mp-std-hidden');
      }
    } catch (e) {}
  }

  /* Save the Date is its own block now, not the template's hero with things
     switched off.

     It used to hide a per-template list of section ids and then dress whatever
     hero was left. That list was wrong wherever a template's structure differed
     from the assumption: Modern Minimal's heroId is its site HEADER, so the
     announcement dressed the nav bar while the real photograph sat in a
     separate section nobody hid, and things-to-do was missing from its list
     entirely — a screen of empty space above the picture, with Our Story
     underneath it.

     So this builds one block: a single photograph, the announcement, the
     invitation line and the motif. Everything else on the page is hidden,
     reversibly. No carousel, no second image, no scrims, no stray section, and
     nothing to keep in step per template. */
  function _stdFonts() {
    var v = function (name, fallback) {
      return name ? 'var(' + name + ',' + fallback + ')' : fallback;
    };
    return {
      /* Section headings, which is what "Save the Date" is. Templates that have
         a script face use it for headings; the rest use their display face. */
      heading: v(CFG.scriptVar || CFG.displayVar, CFG.fonts.display),
      body: v(CFG.bodyVar, CFG.fonts.body)
    };
  }

  /* The one photograph. The couple's own first, the template's built-in hero
     as the fallback so the announcement still looks like something before they
     have uploaded anything. */
  function _stdPhotoUrl(d) {
    if (Array.isArray(d.hero_images) && d.hero_images.length) return d.hero_images[0];
    if (d.hero_image) return d.hero_image;
    try {
      var img = document.querySelector('#heroImg, .hero img, .hero-image img, #hero img, .hero-section img');
      if (img && img.getAttribute('src')) return img.getAttribute('src');
    } catch (e) {}
    return '';
  }

  function applySaveTheDate(d) {
    _stdRemoveBlocks();

    /* Hide every top-level thing on the page. Not a list of ids — the list is
       what kept going out of date. The brand footer is left alone; it sits
       beneath the block by design. */
    try {
      Array.prototype.slice.call(document.body.children).forEach(function (el) {
        var tag = el.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'LINK') return;
        if (el.classList && el.classList.contains('mp-brand-footer')) return;
        if (el.classList && el.classList.contains('mp-std-block')) return;
        _stdHide(el);
      });
      /* The shared mobile drawer and its scrim are appended to body by the
         runtime, so they are caught above — but the button can be inside a
         hidden section and still fixed-position. Belt and braces. */
      document.querySelectorAll(STD_NAV_SELECTORS + ',.mp-mnav-btn,.mp-mnav-panel,.mp-mnav-scrim')
        .forEach(_stdHide);
    } catch (e) {}

    var dateLine = fmtDate(d.celebration_date);
    var location = (d.celebration_location || '').trim();
    var names = d.couple_names || [d.partner_1, d.partner_2].filter(Boolean).join(' & ') || '';
    var photo = _stdPhotoUrl(d);
    var fonts = _stdFonts();

    /* Ground and ink for the block. The ground is the template's ACCENT —
       Pressed Petals' olive, Heirloom Bloom's berry — read live off the custom
       property so a recoloured site gets its own. */
    var _roleVars = TEMPLATE_COLOR_VARS[TID] || {};
    var _cssVal = function (name, fallback) {
      if (!name) return fallback;
      try {
        var v = (getComputedStyle(document.documentElement).getPropertyValue(name) || '').trim();
        return v || fallback;
      } catch (e) { return fallback; }
    };
    var bandBg = _cssVal(_roleVars.accent, CFG.palette.accent || CFG.palette.bg);

    /* Which ink reads on that ground depends on the ground. Six accents are
       dark and want the tone the design uses for text on its dark panels; but
       Golden Hour's accent is a pale blue and Regal Boho's a warm beige, where
       that same tone is near-white and would vanish. So measure and choose. */
    var _lum = function (col) {
      try {
        var m = String(col).match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
        var r, g, b;
        if (m) { r = +m[1]; g = +m[2]; b = +m[3]; }
        else {
          var h = String(col).replace('#', '').trim();
          if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
          if (h.length < 6) return null;
          r = parseInt(h.slice(0, 2), 16);
          g = parseInt(h.slice(2, 4), 16);
          b = parseInt(h.slice(4, 6), 16);
        }
        return (0.299 * r + 0.587 * g + 0.114 * b) / 255;   /* Rec. 601 luma */
      } catch (e) { return null; }
    };
    var _bandLum = _lum(bandBg);
    var bandInk = (_bandLum === null || _bandLum < 0.55)
      ? _cssVal(_roleVars.ink2, CFG.palette.bg)      /* dark ground  -> light ink */
      : _cssVal(_roleVars.ink, CFG.palette.ink);     /* light ground -> page ink  */

    var STD_FOOTER_PX = 96;

    var style = document.createElement('style');
    style.id = 'mp-std-css';
    style.textContent =
      'body{margin:0;background:' + bandBg + '}' +
      '.mp-std-block{position:relative;box-sizing:border-box;width:100%;' +
        'background:' + bandBg + ';color:' + bandInk + ';overflow:hidden;' +
        /* DESKTOP: the block is the screen and the photograph fills it, with
           the type laid over the picture as before. */
        'height:100vh;display:block}' +
      '.mp-std-photo{position:absolute;inset:0;margin:0}' +
      '.mp-std-photo img{width:100%;height:100%;object-fit:cover;display:block}' +
      '.mp-std-top,.mp-std-bottom{position:absolute;left:50%;transform:translateX(-50%);' +
        'width:min(92%,680px);text-align:center;z-index:8;pointer-events:none;' +
        'color:#fff;text-shadow:0 2px 18px rgba(0,0,0,0.55)}' +
      '.mp-std-top{top:7%}' +
      '.mp-std-bottom{bottom:6%}' +
      '.mp-std-eyebrow{font-family:' + fonts.heading + ';font-size:1.6rem;' +
        'letter-spacing:0.08em;margin:0}' +
      '.mp-std-names{font-family:' + fonts.heading + ';' +
        'font-size:clamp(2rem,6vw,3.2rem);line-height:1.1;margin:14px 0 0}' +
      '.mp-std-meta{font-family:' + fonts.body + ';font-size:0.95rem;letter-spacing:0.14em;' +
        'margin:10px 0 0}' +
      '.mp-std-loc{opacity:0.9;margin-top:4px}' +
      '.mp-std-note{font-family:' + fonts.body + ';font-size:0.95rem;letter-spacing:0.06em;' +
        'font-style:italic;margin:0}' +
      /* Left unfiltered on purpose: several motifs are full-colour
         illustrations that a brightness/invert trick would flatten. */
      /* Centred by auto margins AND by the block's own text-align, because a
         couple of the motifs are wide artwork with the mark off to one side —
         Sage & Still's sat well right of centre at full width. Capping the
         width keeps those inside the column so the visual centre lands near
         the middle. */
      '.mp-std-motif{display:block;margin-left:auto;margin-right:auto;margin-bottom:10px;' +
        'height:48px;width:auto;max-width:min(60%,220px);object-fit:contain;' +
        'object-position:center center}' +

      /* PHONE: the block plus the footer are exactly one screen, and nothing
         scrolls. One column — announcement, photograph, invitation — with the
         photograph whole and centred and the space around it in the site
         colour. */
      '@media(max-width:640px){' +
        'html,body{overflow-x:hidden}' +
        '.mp-std-block{height:calc(100vh - ' + STD_FOOTER_PX + 'px);' +
          'height:calc(100svh - ' + STD_FOOTER_PX + 'px);' +
          'display:flex;flex-direction:column;align-items:center;justify-content:space-between;' +
          'padding:22px 0;gap:12px}' +
        '.mp-std-photo{position:relative;inset:auto;flex:1 1 auto;min-height:0;width:100%;' +
          'display:flex;align-items:center;justify-content:center}' +
        '.mp-std-photo img{width:100%;height:100%;object-fit:contain;object-position:center}' +
        '.mp-std-top,.mp-std-bottom{position:static;transform:none;flex:0 0 auto;' +
          /* On the site colour, not on the photograph: the design's own ink,
             and no shadow. */
          'color:' + bandInk + ';text-shadow:none}' +
        '.mp-std-eyebrow{font-size:1.35rem}' +
        '.mp-std-names{font-size:clamp(1.6rem,7vw,2.2rem);margin-top:8px}' +
        '.mp-std-meta{font-size:0.82rem;letter-spacing:0.1em}' +
        '.mp-std-note{font-size:0.85rem}' +
        '.mp-std-motif{height:40px;max-width:min(55%,180px);margin-bottom:8px}' +
      '}' +
      /* Sits above the footer note, in the page's own accent. An outline
         rather than a filled button: this is an invitation to help, not the
         page's purpose, and a solid button here would compete with the date. */
      /* bandInk, not CFG.palette.ink: this block sits on the template's accent
         band, and bandInk is the colour that block already computed by
         luminance for exactly this ground. Using the page ink would have put
         dark type on a dark band on half the templates - and `p` is not even
         in scope here, which is what caught it. */
      /* The band above carries pointer-events:none - it is text laid over the
         photograph and must not swallow a click meant for the page. That made
         the one thing in it that IS interactive unclickable: a correct <a>
         with a valid href, rendered, visible, and inert.

         Given back here rather than taken off the band: the band's rule is
         right for everything else in it. */
      '.mp-std-cta{pointer-events:auto;display:inline-block;margin-top:18px;padding:11px 26px;' +
        'border:1px solid ' + bandInk + ';border-radius:999px;text-decoration:none;' +
        'font-family:' + CFG.fonts.body + ';font-size:0.78rem;letter-spacing:0.12em;' +
        'text-transform:uppercase;color:' + bandInk + '}' +
      '.mp-std-cta:hover{background:' + bandInk + ';color:' + bandBg + '}' +
      '.mp-std-cta-note{margin-top:8px;font-family:' + CFG.fonts.body + ';' +
        'font-size:0.75rem;opacity:0.7;color:' + bandInk + '}';
    document.head.appendChild(style);

    /* Trimmed and checked here rather than in the template string, so a blank
       or unusable value produces no control at all. */
    var collector = String(d.contact_collector_url || '').trim();
    if (!/^https?:\/\//i.test(collector)) collector = '';

    var block = document.createElement('div');
    block.className = 'mp-std-block';
    block.innerHTML =
      '<div class="mp-std-top">' +
        '<p class="mp-std-eyebrow">Save the Date</p>' +
        (names ? '<p class="mp-std-names">' + esc(names) + '</p>' : '') +
        (dateLine ? '<p class="mp-std-meta">' + esc(dateLine) + '</p>' : '') +
        (location ? '<p class="mp-std-meta mp-std-loc">' + esc(location) + '</p>' : '') +
      '</div>' +
      (photo ? '<div class="mp-std-photo"><img src="' + photo + '" alt=""></div>' : '') +
      '<div class="mp-std-bottom">' +
        (CFG.loadingImage
          ? '<img class="mp-std-motif" src="' + CFG.loadingImage + '" alt="">' : '') +
        '<p class="mp-std-note">Formal invitation to follow</p>' +
        /* MP-896. The one thing a save-the-date needs back is an address, and
           this is the moment a guest is most willing to give it - they have
           just read the date and have nothing else to do here.

           A link to the collector the couple already has, not a form: it is
           its own page, it works, and a second place to collect the same
           addresses is a second place for them to go missing.

           Absent when the couple has no collector link, rather than rendered
           dead. _clean_url in the payload means a value that arrives is one a
           browser can follow. */
        (collector
          ? '<a class="mp-std-cta" href="' + esc(collector) + '" target="_blank" rel="noopener noreferrer">' +
              'Share your contact details' +
            '</a>' +
            '<p class="mp-std-cta-note">So we know where to send your invitation</p>'
          : '') +
      '</div>';
    document.body.insertBefore(block, document.body.firstChild);

    try { document.title = (d.couple_names || 'Our Wedding') + ': Save the Date'; } catch (e) {}
  }

  /* _stdOwnTextRects, _stdDeoverlap and _scheduleStdDeoverlap were removed
     with the rewrite above. They existed to measure whether the announcement
     had landed on top of the template hero's own type and, where it had, move
     it out into normal flow. Save the Date no longer reuses the template's
     hero — it builds its own block with only the type it puts there — so there
     is nothing left to collide with. */

  // ── Password gate (with a working input — the old screen had none) ───────
  /* MP-897. The hint the couple wrote, shown under the standard line.

     Couples were having to send the password itself alongside the link, which
     defeats the lock. A hint they choose - "our dog's name, then both our
     initials" - lets the people they actually invited in without the password
     travelling with the invitation.

     esc(), and plain text. This is the one screen rendered to someone who has
     not proved they belong, so nothing here is treated as markup. The hint is
     written to be read at the gate, so it carries no privacy weight of its own
     - but it must not be able to carry anything else either. */
  /* Drawn inline rather than loaded: the gate renders before anything else and
     must not wait on an icon font or a network request to show its controls.
     currentColor, so it takes the page's ink like the text beside it. */
  function _eyeSvg(shown) {
    var open = '<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>';
    var shut = open + '<line x1="3" y1="3" x2="21" y2="21"/>';
    return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" ' +
      'stroke="currentColor" stroke-width="1.6" stroke-linecap="round" ' +
      'stroke-linejoin="round" aria-hidden="true">' + (shown ? shut : open) + '</svg>';
  }

  function renderPasswordScreen(coupleNames, hint) {
    /* NAMED FIRST, before anything is drawn. Set after the markup, the
       template file's own <title> stayed in the tab while the gate rendered
       and a guest saw "Heirloom Bloom" flash past.

       Title case, to match the unlocked site: that one shows the couple's
       names, and a lowercase slug beside it in the tab strip read as a
       different site. */
    try {
      var _slug = String(location.pathname || '').replace(/^\/+|\/+$/g, '').split('/')[0];
      document.title = _slug
        ? _slug.replace(/[-_]+/g, ' ').replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); })
        : 'Wedding website';
    } catch (e) {}

    var p = CFG.palette;
    var hintText = String(hint || '').replace(/\s+/g, ' ').trim();
    screenShell(
      /* No lock icon, no PRIVATE eyebrow. A guest arriving here already knows
         the site is private - the page says so in words directly below. The
         emoji also rendered in whatever the system supplied rather than
         anything in the design. */
      /* Only when there are names to show.

         The lock-screen payload deliberately withholds them - that branch
         returns the slug, the hint and nothing else, so a guest at the gate
         learns nothing about the couple. So coupleNames is empty here by
         design, and the fallback filled the space with "A private
         celebration" set in the display face at heading size: a large line of
         text that says nothing, in whatever face the template had not yet
         loaded.

         With no names there is no heading. The eyebrow already says Private
         and the line below says the rest. */
      (coupleNames ? '<h1 class="mp-display">' + esc(coupleNames) + '</h1>' : '') +
      /* The template's own motif where a bare rule used to sit. With the
         heading gone the rule divided nothing - it read as a stray line across
         an empty page. Every template carries a motif for exactly this kind of
         moment, and it tells a guest which wedding they are at before they
         have the password.

         A rule only where a template has no motif, since something has to hold
         that space. */
      (CFG.loadingImage
        ? '<img class="mp-screen-motif" src="' + CFG.loadingImage + '" alt="">'
        : '<div class="mp-rule"></div>') +
      /* Two lines. The first states the situation, the second says what to do
         about it - as one paragraph they ran together and the instruction was
         easy to read past. */
      '<p class="mp-body">This website is password protected.</p>' +
      '<p class="mp-body mp-body2">Please enter the password your hosts shared with you.</p>' +
      /* In brackets and labelled, so it reads as a prompt rather than as
         another instruction the guest is meant to follow. */
      (hintText ? '<p class="mp-hint">(Hint: ' + esc(hintText) + ')</p>' : '') +
      '<div class="mp-pw">' +
        '<div class="mp-pw-field">' +
          '<input id="mpPwInput" type="password" placeholder="Password" autocomplete="current-password">' +
          /* A guest typing a password dictated to them over the phone needs to
             check what they typed as much as the couple who set it does. */
          '<button id="mpPwEye" type="button" aria-label="Show password" title="Show password">' +
            _eyeSvg(false) +
          '</button>' +
        '</div>' +
        '<button id="mpPwBtn" type="button">Enter</button>' +
        '<div id="mpPwError">Incorrect password. Please try again.</div>' +
      '</div>',
      /* No myplanning.ai line: screenShell renders the real brand footer now,
         and the two together read as the footer having been printed twice. */
      '.mp-pw{display:flex;flex-direction:column;gap:12px;max-width:300px;margin:26px auto 0}' +
      '.mp-pw-field{position:relative;width:100%}' +
      '.mp-pw-field #mpPwEye{position:absolute;right:14px;top:50%;transform:translateY(-50%);' +
        'background:none;border:none;padding:0;width:auto;cursor:pointer;line-height:0;' +
        'color:' + p.ink + ';opacity:0.55}' +
      '.mp-pw-field #mpPwEye:hover{opacity:0.9}' +
      /* Room for the control, so a long password does not run under it. */
      '.mp-pw input{width:100%;padding:12px 40px;border:1px solid ' + p.rule + ';border-radius:999px;' +
        'font-family:' + CFG.fonts.body + ';font-size:0.95rem;text-align:center;letter-spacing:0.05em;' +
        'background:#fff;color:' + p.ink + ';outline:none}' +
      '.mp-pw button{width:100%;padding:12px 20px;border:none;border-radius:999px;cursor:pointer;' +
        'background:' + p.accent + ';color:#fff;font-family:' + CFG.fonts.body + ';font-size:0.8rem;letter-spacing:0.12em;' +
        'text-transform:uppercase}' +
      '.mp-pw button:disabled{opacity:0.6;cursor:default}' +
      '#mpPwError{display:none;color:#C23331;font-family:' + CFG.fonts.body + ';font-size:0.8rem}' +
      /* Quieter than the line above it and set apart, so it reads as the
         couple's own aside rather than as more instructions. */
      '.mp-hint{margin:10px auto 0;max-width:34ch;font-family:' + CFG.fonts.body + ';' +
        'font-size:0.85rem;font-style:italic;opacity:0.75;color:' + p.ink + '}' +
      /* The second line is the instruction, so it sits closer to the field it
         is about than to the statement above it. */
      '.mp-body2{margin-top:4px}' +
      /* The motif where a bare rule used to sit. */
      '.mp-screen-motif{display:block;height:54px;width:auto;max-width:min(60%,200px);' +
        'margin:0 auto 18px;object-fit:contain}'
    );

    var input = document.getElementById('mpPwInput');
    var btn = document.getElementById('mpPwBtn');
    var err = document.getElementById('mpPwError');
    if (input) input.focus();

    /* Reveal. Hidden by default, because a password on a screen is readable by
       anyone standing behind the guest - but a guest typing one dictated to
       them over the phone needs to check it as much as the couple does. */
    var eye = document.getElementById('mpPwEye');
    if (eye && input) {
      eye.onclick = function () {
        var show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        eye.innerHTML = _eyeSvg(show);
        eye.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
        eye.setAttribute('title', show ? 'Hide password' : 'Show password');
        input.focus();
      };
    }

    var attempt = function () {
      var pwd = (input.value || '').trim();
      if (!pwd) return;
      btn.disabled = true;
      btn.textContent = 'Checking\u2026';
      err.style.display = 'none';
      fetch(API + '/wedding-site/' + encodeURIComponent(_liveSlug) + '?password=' + encodeURIComponent(pwd))
        .then(function (r) { return r.json(); })
        .then(function (data) {
          if (data.password_required) {
            err.style.display = 'block';
            btn.disabled = false;
            btn.textContent = 'Enter';
            return;
          }
          // Keep the unlocked payload so a refresh doesn't dead-end back here.
          try { sessionStorage.setItem('weddingData_' + _liveSlug, JSON.stringify(data)); } catch (e) {}
          window.location.reload();
        })
        .catch(function () {
          err.style.display = 'block';
          btn.disabled = false;
          btn.textContent = 'Enter';
        });
    };
    if (btn) btn.onclick = attempt;
    if (input) input.addEventListener('keydown', function (e) { if (e.key === 'Enter') attempt(); });
  }

  // ── Coming soon / not found ──────────────────────────────────────────────
  /* The mark that replaces the star, and the MyPlanning.ai wordmark that
     replaces the plain-text footer. Both are real assets rather than glyphs, so
     the Coming Soon page reads as part of the brand instead of an emoji sitting
     on the couple's palette. The screen is already themed from CFG.palette and
     CFG.fonts, so it picks up whichever template they chose. */
  var MP_SCREEN_MARK  = 'https://assets.softr-files.com/applications/98da9671-14f5-418f-b98a-6f8fb833401f/assets/6491148d-4db6-4305-8aa0-59ca6abc0430.png';
  var MP_SCREEN_BRAND = 'https://assets.softr-files.com/applications/98da9671-14f5-418f-b98a-6f8fb833401f/assets/8815fd0e-bd66-4add-8c28-b9ec1e2509e3.png';

  /* Coming Soon is deliberately NOT themed from the chosen template. A couple in
     Draft is very often still switching templates, so borrowing the current one
     makes the page look like a decision they have not made. It uses the
     MyPlanning.ai palette instead, the same values index.html paints its loading
     screen with, so it reads as the product rather than a half-built site.
     The password screen still follows the template: by then the site exists and
     the guest is being shown that couple's site. */
  var MP_BRAND_THEME = {
    palette: { bg: '#f9f7f5', ink: '#1f211d', rule: 'rgba(141,136,99,0.28)' },
    fonts:   { display: "'Instrument Serif',serif", body: "'Open Sans',system-ui,sans-serif" }
  };

  var MP_SCREEN_BRAND_CSS =
    '.mp-mark{height:26px;width:auto;display:block;margin:0 auto 14px}' +
    '.mp-foot-brand{height:20px;width:auto;display:block;margin:0 auto;opacity:0.6}';

  function renderComingSoon(coupleNames, isoDate) {
    var dateLine = fmtDate(isoDate);
    screenShell(
      '<img class="mp-mark" src="' + MP_SCREEN_MARK + '" alt="">' +
      '<p class="mp-eyebrow">Coming soon</p>' +
      '<h1 class="mp-display">' + esc(coupleNames || 'Coming soon') + '</h1>' +
      (dateLine ? '<p class="mp-date">' + esc(dateLine) + '</p>' : '') +
      '<div class="mp-rule"></div>' +
      '<p class="mp-body">' +
        (coupleNames ? esc(coupleNames) + ' are putting the finishing touches on their wedding website. ' : 'The hosts are putting the finishing touches on their wedding website. ') +
        'Please check back soon.' +
      '</p>' +
      '<div class="mp-foot"><img class="mp-foot-brand" src="' + MP_SCREEN_BRAND +
        '" alt="MyPlanning.ai"></div>',
      MP_SCREEN_BRAND_CSS,
      MP_BRAND_THEME
    );
  }

  function renderNotFound() {
    screenShell(
      '<p class="mp-eyebrow">\uD83D\uDD0D Not found</p>' +
      '<h1 class="mp-display">We couldn\u2019t find that website</h1>' +
      '<div class="mp-rule"></div>' +
      '<p class="mp-body">The link you followed may be incorrect, or the website may have moved. ' +
      'Please double-check the address with your hosts.</p>' +
      '<div class="mp-foot"><img class="mp-foot-brand" src="' + MP_SCREEN_BRAND +
        '" alt="MyPlanning.ai"></div>',
      MP_SCREEN_BRAND_CSS,
      MP_BRAND_THEME
    );
  }

  /* ==========================================================================
     REGISTRY LINKS
     ==========================================================================
     The couple's registry lives at /{slug}/registry, which vercel.json rewrites
     to the live registry page. That page reads the slug straight back out of
     the path, so the link has to keep this exact shape.

     Templates ship their registry buttons as href="#" placeholders and only
     replace them if the couple happens to have typed a URL into their registry
     text. An unreplaced href="#" with target="_blank" opens a second copy of
     the wedding site — which is what guests were getting instead of the
     registry.
  ========================================================================== */
  var REGISTRY_LINK_SELECTORS = [
    '#registryCta', '#registryBtn', '.registry-cta', '.registry-btn',
    '.registry-buy-btn', '.registry-link'
  ].join(',');

  /* An in-page anchor (#travel-section) is navigation and stays. A link with no
     href at all, or href="#", is a button whose URL was never filled in. */
  var DEAD_CTA_SKIP = '.mp-brand-footer, nav, .top-nav, .menu-drawer, .menu-overlay, .mp-mnav-panel';

  function hideDeadCtas() {
    try {
      var links = document.querySelectorAll('a');
      for (var i = 0; i < links.length; i++) {
        var a = links[i];
        if (a.closest && a.closest(DEAD_CTA_SKIP)) continue;
        // The registry title and button are wired above and are never dead;
        // skip them by name as well as by class, so ordering can never take
        // them out again.
        if (a.classList && a.classList.contains('mp-registry-fallback')) continue;
        if (a.id === 'registryCta' || a.id === 'registryBtn' || a.id === 'registryLink') continue;
        if (a.className && /registry/i.test(String(a.className))) continue;
        if (a.closest && a.closest('#registry-section, #registry, .registry-section')) continue;
        var href = (a.getAttribute('href') || '').trim();
        if (href && href !== '#') continue;          /* has somewhere to go */
        if (href === '#' && a.getAttribute('onclick')) continue;  /* scripted */
        /* Hide the button, and the wrapper if the button is all it holds, so no
           empty frame or stray padding is left behind. */
        var target = a;
        var parent = a.parentElement;
        if (parent && parent.children.length === 1 &&
            !(parent.textContent || '').replace(a.textContent || '', '').trim()) {
          target = parent;
        }
        target.style.display = 'none';
      }
    } catch (e) {}
  }

  /* The registry title is an inline <a> in most templates, because for a long
     time it was the only thing in the section. Now that a couple can write copy
     underneath it, the two need to read as a heading and a paragraph rather
     than as one run of text. Set centrally so every template behaves alike. */
  function layOutRegistry() {
    try {
      /* Three ids in play across the ten templates: registryInfo (seven of
         them), registryText, and registryBody (Golden Hour, Heirloom Bloom).
         Missing the third meant this returned early on those two, so their
         title stayed an inline <a> and the couple's copy wrapped around it
         instead of starting underneath — "See Our Registry" with the first
         words of the paragraph running into the same line. */
      var info = document.getElementById('registryInfo') ||
                 document.getElementById('registryText') ||
                 document.getElementById('registryBody');
      if (!info) return;
      var hasCopy = !!(info.textContent || '').trim();
      var title = document.getElementById('registryCta') ||
                  document.querySelector('.registry-title, .registry-cta');
      /* A heading the couple has deliberately cleared stays cleared. MP-498.
         _blankHeading hides it, but this runs LAST in hydrate and used to set
         display unconditionally - so it handed "See Our Registry" straight back
         every time. It was the only heading still doing this because it is the
         only one that is also a call to action, and so the only one this
         function touches. */
      var _blanked = !!_blankedNodes.registry;

      /* With the heading cleared, the section's only clickable thing has gone
         with it - the heading IS the call to action on most templates. Rather
         than leave a registry a guest cannot open, make the copy itself the
         link: the couple keeps the wording they wrote, and the whole paragraph
         becomes clickable.

         A real anchor, not a click handler, so it is reachable by keyboard,
         opens in a new tab like the heading did, and shows its destination on
         hover. The marker class keeps a re-hydrate from nesting a second one. */
      if (false && _blanked && hasCopy && _registryUrl && !info.querySelector('.mp-registry-body-cta')) {   // retired: the heading stays the link
        try {
          var wrap = document.createElement('a');
          wrap.className = 'mp-registry-body-cta';
          wrap.setAttribute('href', _registryUrl);
          wrap.setAttribute('target', '_blank');
          wrap.setAttribute('rel', 'noopener');
          /* Inherit everything: this must not change how the copy looks, only
             what happens when it is clicked. */
          wrap.style.cssText = 'display:block;color:inherit;font:inherit;' +
            'text-decoration:none;cursor:pointer';
          while (info.firstChild) wrap.appendChild(info.firstChild);
          info.appendChild(wrap);
        } catch (e) {}
      } else if (!_blanked) {
        /* Heading back: unwrap, so the copy is not left clickable on top of a
           heading that is already the call to action. */
        try {
          var made = info.querySelector('.mp-registry-body-cta');
          if (made) {
            while (made.firstChild) info.insertBefore(made.firstChild, made);
            info.removeChild(made);
          }
        } catch (e) {}
      }

      if (title && !_blanked) {
        /* Block whenever there is copy; back to the design's own inline
           display when there is not, so clearing the text also undoes the
           layout change rather than leaving a stranded block heading. */
        title.style.display = hasCopy ? 'block' : '';
        title.style.marginBottom = hasCopy ? '0.2rem' : '';
      }

      /* MP-907. SOMETHING THAT LOOKS CLICKABLE.

         The heading is a link and the gift tiles each have a button, but
         nothing says the section leads anywhere else - a guest who wants the
         rest of the list has to guess that a heading is clickable. Underlining
         it would be the smaller change and the wrong one: it is a heading
         first, and on several designs it is set in a script face where an
         underline reads as damage.

         So a plain button after the copy, in the band's own ink, saying where
         it goes. Added only when there is a registry to open, and only when
         the heading is still there - with the heading cleared the whole
         paragraph is already the link (above), and two overlapping ways to
         open the same page is worse than one unobvious one. */
      try {
        var _more = info.parentNode && info.parentNode.querySelector('.mp-registry-more');
        /* AND there has to be copy. With the box empty the section is just the
           heading inside its frame, and a button landing beside it reads as a
           second title rather than a control - which is what the live site
           showed while the preview, with no url to hang it on, showed nothing.

           A heading on its own is already the link on every design. The button
           is for when there is a paragraph between the heading and the gifts
           and the heading has stopped looking clickable. */
        /* MP-941. Only where the design has NO registry button of its own.
           Five designs carry one already - Modern Minimal and Coastal Chic a
           button, Whimsical Romance, Regal Boho and Vintage Love Story a "View
           our registry" inside the section link - and got this one as well:
           two buttons for one registry. Read off what the section shows, not
           a list: any control saying "view ... registry" other than this one. */
        var _ownCta = false;
        try {
          var _root = (typeof _regSection === 'function' && _regSection()) || info.parentNode;
          var _cands = [_root].concat(Array.prototype.slice.call(_root.querySelectorAll('a, button')));
          var _a = _root.parentElement;
          for (var _h = 0; _a && _h < 3; _h++, _a = _a.parentElement) if (_a.tagName === 'A') _cands.push(_a);
          _ownCta = _cands.some(function (el) {
            if (!el || (el.classList && el.classList.contains('mp-registry-more'))) return false;
            var c = el.cloneNode(true);
            Array.prototype.forEach.call(c.querySelectorAll('.mp-registry-more, #registryInfo, #registryText, #registryBody'),
              function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
            return /\bview\b[^.]{0,24}\bregistry\b/i.test(c.textContent || '');
          });
        } catch (e) {}
        /* MP-946. In the preview too, so it shows what the live site shows. It
           has no address there - the preview keeps every registry link inert -
           so it is a button that goes nowhere, like the preview's others. */
        /* MP-907, reopened. Whenever there is a registry to open - whether or not
           the note box has words, whether or not the heading was cleared. Both
           were left out to avoid a button beside a lone title, and both are
           exactly when the section shows least that it leads anywhere: with the
           note box empty (as it starts, MP-969) the button went from the
           preview, which the tester reported as a regression. */
        /* Retired (owner, 11/01): the registry HEADING is the link now, with a
           chevron - no separate button. See _registryHeadingLink(). */
        var _wantMore = false;
        if (_wantMore && !_more && info.parentNode) {
          _more = document.createElement('a');
          _more.className = 'mp-registry-more';
          _more.setAttribute('target', '_blank');
          _more.setAttribute('rel', 'noopener noreferrer');
          _more.textContent = 'View our registry';
          /* Outline, not a filled button: the tiles already carry filled
             buttons and a second solid control competes with them. Inherits
             the font so it sits in the design rather than on top of it. */
          /* BLOCK, centred under the copy. inline-block put it on the same line
             as whatever it followed, so inside Heirloom Bloom's centred frame
             it sat to the right of the title. */
          _more.style.cssText = 'display:block;width:fit-content;margin:1.1rem auto 0;' +
            'padding:0.7rem 1.6rem;border:1px solid currentColor;border-radius:999px;' +
            'text-align:center;' +
            'font:inherit;font-size:0.78rem;letter-spacing:0.12em;' +
            'text-transform:uppercase;text-decoration:none;color:inherit;cursor:pointer';
          info.parentNode.insertBefore(_more, info.nextSibling);
        }
        /* The href is refreshed every hydrate: a couple can change the link
           without reloading, and a button pointing at the old one is worse
           than none. */
        if (_more) {
          if (_wantMore) {
            if (_registryUrl) _more.setAttribute('href', _registryUrl);
            else _more.removeAttribute('href');
            _more.style.display = 'block';
          } else {
            _more.style.display = 'none';
          }
        }
      } catch (e) {}
      /* display:block on the heading is not enough on its own. Heirloom Bloom's
         .registry-frame is a FLEX ROW, so the heading and the copy are flex
         items sitting side by side and `display` on an item is ignored — which
         is why the couple's text appeared to the RIGHT of "See Our Registry"
         and pushed the heading into wrapping rather than starting beneath it.
         Stack the container instead, and only while it holds copy. */
      try {
        var box = info.parentNode;
        if (box && box.style) {
          var disp = (window.getComputedStyle ? window.getComputedStyle(box).display : '') || '';
          if (hasCopy && disp.indexOf('flex') !== -1) {
            box.style.flexDirection = 'column';
            box.style.justifyContent = 'center';
          } else if (!hasCopy) {
            box.style.flexDirection = '';
            box.style.justifyContent = '';
          }
        }
      } catch (e) {}
      info.style.display = hasCopy ? 'block' : 'none';
      if (hasCopy && !info.style.marginTop) info.style.marginTop = '1.2rem';
    } catch (e) {}
  }

  /* The registry address, set by wireRegistryLinks and read by
     layOutRegistry a few steps later. */
  var _registryUrl = '';

  function wireRegistryLinks(d) {
    // The editor preview receives a real slug in its payload, but navigating
    // the preview iframe to the live registry isn't what a couple expects from
    // a click in the editor — keep the button inert there.
    var slug = _isPreview ? '' : (window._weddingSlug || _liveSlug || '');
    var url = slug ? '/' + encodeURIComponent(slug) + '/registry' : '';
    /* Kept for layOutRegistry, which runs after this and is the only place
       that knows whether the heading ended up blanked. */
    _registryUrl = url;

    var nodes = [];
    try { nodes = Array.prototype.slice.call(document.querySelectorAll(REGISTRY_LINK_SELECTORS)); }
    catch (e) { return; }

    // Also catch dead placeholder links sitting inside the registry section.
    var section = document.getElementById('registry-section') ||
                  document.getElementById('registry') ||
                  document.getElementById('registry-wrap');

    // Some templates make the whole registry section a single <a> (Sage & Still,
    // Regal Boho, Vintage Love Story). That's already the clickable element, so
    // wire it directly — injecting a fallback link inside it printed the CTA
    // text twice and left the outer anchor inert.
    if (section && section.tagName === 'A' && nodes.indexOf(section) === -1) {
      nodes.push(section);
    }
    if (section) {
      try {
        Array.prototype.slice.call(section.querySelectorAll('a[href="#"], a:not([href])'))
          .forEach(function (a) { if (nodes.indexOf(a) === -1) nodes.push(a); });
      } catch (e) {}
    }

    // Five templates ship a registry section with no clickable element at all
    // (Black Tie Timeless, Heirloom Bloom, Pressed Petals, Sage & Still, and
    // Golden Hour before this pass). Give those a text link rather than leaving
    // guests with a registry section they can't open. It inherits the section's
    // own type and colour, so it reads as part of the template.
    // The `nodes.length` test alone is not enough: it only knows about links
    // whose class or id is in REGISTRY_LINK_SELECTORS, so a template whose CTA
    // is styled some other way looks link-less and gets a SECOND call to action
    // appended beside the one it already had. Ask the section what it actually
    // displays instead.
    var alreadyHasCta = false;
    if (section) {
      try {
        alreadyHasCta = Array.prototype.slice.call(
          section.querySelectorAll('a, .registry-title, .registry-cta, h1, h2, h3')
        ).some(function (el) {
          return el.id !== 'registryBody' && (el.textContent || '').trim();
        });
      } catch (e) {}
    }
    if (!nodes.length && !alreadyHasCta && section && url) {
      var fallback = document.createElement('a');
      fallback.className = 'mp-registry-fallback';
      fallback.textContent = 'View Our Registry';
      fallback.style.cssText = 'display:inline-block;margin-top:1.1rem;font:inherit;' +
        'font-size:0.82rem;letter-spacing:0.14em;text-transform:uppercase;' +
        'color:inherit;text-decoration:none;border-bottom:1px solid currentColor;' +
        'padding-bottom:3px;opacity:0.85;cursor:pointer';
      section.appendChild(fallback);
      nodes.push(fallback);
    }

    // Any remaining href="#" anchors in content areas are placeholder CTAs the
    // template ships (a Book Now with no URL configured, a demo registry item).
    // Left alone they jump the guest to the top of the page, which reads as a
    // broken link. Make them inert instead — the layout keeps its button.
    try {
      Array.prototype.slice.call(document.querySelectorAll('a[href="#"]'))
        .forEach(function (a) {
          if (nodes.indexOf(a) !== -1) return;                 // handled below
          if (a.closest && a.closest('nav, .mp-mnav-panel')) return;  // real anchors
          a.removeAttribute('target');
          a.style.cursor = 'default';
          a.addEventListener('click', function (e) { e.preventDefault(); });
        });
    } catch (e) {}

    nodes.forEach(function (a) {
      if (!url) {
        // Editor preview — there's no slug to build a real link from, so make
        // the button inert rather than let it open a copy of the page.
        a.setAttribute('href', '#');
        a.removeAttribute('target');
        a.style.cursor = 'default';
        a.onclick = function (e) { e.preventDefault(); };
        return;
      }
      a.setAttribute('href', url);
      // New tab: the registry is a separate journey — a guest browsing gifts
      // shouldn't lose their place on the wedding site, and coming back from an
      // external retailer's checkout via the back button is worse still.
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener');
    });
  }

  /* ==========================================================================
     MOBILE NAVIGATION
     ==========================================================================
     Desktop keeps each template's own navigation exactly as designed. Below
     768px every template switches to the same right-hand hamburger and drawer.

     The templates handled small screens very differently: Coastal Chic's navy
     bar wrapped its links onto three rows and ate most of the hero, while
     others had a hamburger in a different position, or none at all. This gives
     one consistent mobile pattern without touching ten stylesheets.

     Show/hide is done in CSS, not by measuring the viewport in JS, so rotating
     a phone or resizing switches cleanly.
  ========================================================================== */
  var NAV_LINK_SOURCES = [
    '#menuLinks a', '#navLinks a', '.nav-links a', '.site-nav a',
    '.hero-nav a', '.top-nav a', '#menuOverlay a', '#siteNav a',
    '#topNav a', '#heroNav a', '.nav-bar a'
  ].join(',');

  var NAV_CONTAINERS = [
    '.nav-bar', '.nav-links', '.site-nav', '#siteNav', '.hero-nav', '#heroNav',
    '.top-nav', '#topNav', '.nav-hamburger', '.nav-toggle', '[onclick*="openMenu"]'
  ].join(',');

  /* Accommodations and Travel: one link each, worded as the sections are.

     Templates hard-code their menus and the two drifted apart. Pressed Petals
     offered a single "Recommended Accommodations" link while the page headed
     those two bands "Hotel" and "Flights", and its travel section — a separate
     band with its own id — had no link at all, so there was no way to reach it.

     Deliberately just these two. An earlier version did every section and the
     result was worse than the problem: RSVP became "Rsvp Please", Regal Boho
     picked up the couple's names as a menu item, and Sage & Still listed "The
     Weekend" twice. A section heading is written to sit on the page, not to
     label a menu, and only these two were actually reported as wrong.

     Runs after applySectionHeadings, so a renamed heading is already on the
     page, and before buildMobileNav, which copies the template's menu into the
     drawer. */
  var MENU_SYNC_KEYS = ['accommodations', 'travel'];

  /* Which image slots hold a PHOTOGRAPH the couple can upload. Everything else
     baked into a template - the arch outline, the candelabra, the pressed
     flowers, the postage frames - is ornament and belongs to the design.

     The distinction cannot be inferred: both arrive as the same baked URL on
     the same CDN, and a rule keyed on "image the template shipped" would strip
     Black Tie's arches along with its stock event photo. So it is declared,
     per template, and kept here rather than in ten files.

     Hero slots are NOT listed where the design fills them through CFG.heroSlots
     - that path already cycles the couple's own photographs. These are the
     slots beside it that nothing was governing. */
  var CONTENT_IMAGES = {
    blacktietimeless: ['.other-event-photo'],
    coastalchic:      ['#heroImg', '#travelImg'],
    goldenhour:       ['#accomPhoto', '#travelPhoto'],
    heirloombloom:    ['#heroCarousel .hero-slide img'],
    modernminimal:    ['#heroImg', '#heroPairA', '#heroPairB'],
    pressedpetals:    ['#heroImg'],
    regalboho:        ['#heroImg'],
    sageandstill:     ['#heroImg'],
    vintagelovestory: ['#storyPhotos img'],
    whimsicalromance: ['#heroImg', '.accom-photo']
  };

  /* The same policy for slots a design paints as a CSS background rather than
     an <img>. Pressed Petals sets its Need to Knows photograph this way, so
     img.src never reached it and a stock picture sat behind that band however
     many photographs the couple had uploaded. */
  var CONTENT_BACKGROUNDS = {
    pressedpetals: ['#needToKnowBg']
  };

  /* Called HERE, not near the top of the file: CONTENT_IMAGES is a var, so up
     there it is hoisted but still undefined and the hold would silently do
     nothing. Called as early as it can actually work, which is immediately
     after the map it reads. */
  holdContentImages();

  /* A stock photograph is not licensed for a couple's live site. Once they have
     given us a photograph of their own, no sample may survive in a slot meant
     for one - repetition of their picture is theirs to repeat, a stranger's
     kitchen is not. With NO photograph of theirs, the samples stand: that is
     the template being previewed, which is what the couple asked to see. */
  /* The sample is in the markup, so the browser paints it the moment the page
     loads - a beat before any payload arrives to say whether the couple has a
     photograph of their own. That beat is the flash: a stranger's picture on
     the couple's hero, then their own. Held back until hydrate has decided.

     PREVIEW ONLY. A payload is guaranteed there. On the live site nothing may
     ever post one, and a hero that stays blank forever is far worse than a
     sample that never flashed. */
  function holdContentImages() {
    try {
      if (!_isPreview) return;
      var sels = CONTENT_IMAGES[TID] || [];
      if (!sels.length) return;
      if (document.getElementById('mp-ci-hold')) return;
      var st = document.createElement('style');
      st.id = 'mp-ci-hold';
      /* visibility, not display: the slot keeps its size, so nothing reflows
         when the picture appears and the fold does not jump. */
      st.textContent = sels.join(',') + '{visibility:hidden}';
      (document.head || document.documentElement).appendChild(st);
      /* Belt and braces. If hydrate never runs - a payload that never arrives,
         an error upstream - the images must still appear. */
      setTimeout(releaseContentImages, 2500);
    } catch (e) {}
  }

  function releaseContentImages() {
    try {
      var st = document.getElementById('mp-ci-hold');
      if (st && st.parentNode) st.parentNode.removeChild(st);
    } catch (e) {}
  }


  /* ==========================================================================
     HERO PHOTO POSITION
     ==========================================================================
     A wide screen crops a tall photo hard, and the crop was always centred, so
     on a computer the couple's heads were the first thing to go ("PC version
     cuts the top off"). Each top photo can now carry the point the couple wants
     kept in view, saved at the end of its address in the photo list:

         https://.../photo.jpg#mp-pos=52,16      (percent across, percent down)

     The editor sets it from the faces it finds when the photo is uploaded, and
     the couple can drag the photo in the Live Preview to move it. The server
     passes the address through untouched and a browser ignores everything
     after the #, so nothing else has to know.

     It is a POINT in the photo, not a crop, so one value serves every screen:
     each frame works out its own crop that keeps the point as near its centre
     as the photo allows. A photo of the couple's with no point saved crops a
     quarter of the way down instead of from the middle, which keeps heads in
     most portrait photos. The template's own sample pictures are left alone.

     The top photos only: the same picture used further down the page (Hotels,
     Flights) keeps its own centred crop. */
  var _HERO_POS_RE = /#mp-pos=(-?[\d.]+),(-?[\d.]+)\s*$/;
  var _HERO_DEFAULT = '50% 25%';
  var _heroPos = {};     // address without the position -> { x, y } in percent
  var _heroOwn = {};     // the couple's own top photos, by address
  var _heroDims = {};    // natural size of background photos, by address
  var _heroEdit = false; // drag on: only in the editor's Live Preview

  function _heroKey(u) {
    u = String(u || '').replace(_HERO_POS_RE, '').trim();
    try { return new URL(u, location.href).href.replace(/#.*$/, ''); } catch (e) { return u; }
  }
  /* Reads the positions out of the payload and hands every template plain
     addresses, so no template, the share preview included, ever sees one. */
  function _heroTakePositions(d) {
    _heroPos = {}; _heroOwn = {};
    var take = function (u) {
      if (typeof u !== 'string') return u;
      var m = _HERO_POS_RE.exec(u), clean = u.replace(_HERO_POS_RE, '');
      var k = _heroKey(clean);
      _heroOwn[k] = true;
      if (m) _heroPos[k] = { x: Math.max(0, Math.min(100, +m[1])), y: Math.max(0, Math.min(100, +m[2])) };
      return clean;
    };
    if (Array.isArray(d.hero_images)) d.hero_images = d.hero_images.map(take);
    if (typeof d.hero_image === 'string' && d.hero_image) d.hero_image = take(d.hero_image);
    /* MP-455: photos the couple placed in a named spot carry a position the
       same way, and count as their own wherever they show. */
    if (d.photo_spots && typeof d.photo_spots === 'object' && !Array.isArray(d.photo_spots)) {
      var placed = {};
      Object.keys(d.photo_spots).forEach(function (k) {
        var v = take(d.photo_spots[k]);
        if (typeof v === 'string' && /^https?:\/\//i.test(v) && /^[a-z][a-z0-9]{0,23}$/.test(k)) placed[k] = v;
      });
      d.photo_spots = placed;
    } else {
      d.photo_spots = {};
    }
  }

  /* The top section that holds the photos. Modern Minimal's #hero is only its
     header bar, with the photos in the section.hero below it, so the first
     candidate that actually contains a photo wins. */
  function _heroRegion() {
    var c = [document.getElementById('hero'), document.querySelector('.hero-section'),
             document.querySelector('section.hero')];
    for (var i = 0; i < c.length; i++) {
      if (c[i] && c[i].querySelector('img,[style*="background-image"]')) return c[i];
    }
    return null;
  }
  function _heroBgUrl(el) {
    var m = /url\(\s*["']?([^"')]+)["']?\s*\)/.exec(el.style.backgroundImage || '');
    return m ? m[1] : '';
  }
  /* The couple's photos in the top section: images, and the frames Golden Hour
     paints as backgrounds. Each comes with its address and whether it is an
     image or a background. */
  function _heroPhotos() {
    var r = _heroRegion(), out = [];
    if (!r) return out;
    r.querySelectorAll('img').forEach(function (im) {
      var k = _heroKey(im.getAttribute('src'));
      if (_heroOwn[k]) out.push({ el: im, key: k, bg: false });
    });
    r.querySelectorAll('[style*="background-image"]').forEach(function (el) {
      var u = _heroBgUrl(el); if (!u) return;
      var k = _heroKey(u);
      if (_heroOwn[k]) out.push({ el: el, key: k, bg: true });
    });
    return out;
  }
  /* The photo's drawn size in its frame, and how far it overflows: nothing to
     move along an axis that does not overflow. Null until its size is known,
     or when the frame does not crop (object-fit other than cover). */
  function _heroGeom(p) {
    var el = p.el, bw = el.clientWidth, bh = el.clientHeight, nw, nh;
    if (!bw || !bh) return null;
    if (p.bg) {
      var cs = getComputedStyle(el);
      if (cs.backgroundSize !== 'cover') return null;
      var dm = _heroDims[p.key];
      if (!dm) {
        _heroDims[p.key] = 'loading';
        var probe = new Image();
        probe.onload = function () { _heroDims[p.key] = { w: probe.naturalWidth, h: probe.naturalHeight }; _heroApplyPositions(); };
        probe.src = p.key;
        return null;
      }
      if (dm === 'loading') return null;
      nw = dm.w; nh = dm.h;
    } else {
      if (getComputedStyle(el).objectFit !== 'cover') return null;
      nw = el.naturalWidth; nh = el.naturalHeight;
      if (!nw || !nh) {
        if (!el._mpHeroWait) {
          el._mpHeroWait = true;
          el.addEventListener('load', function () { el._mpHeroWait = false; _heroApplyPositions(); }, { once: true });
        }
        return null;
      }
    }
    var sc = Math.max(bw / nw, bh / nh), rw = nw * sc, rh = nh * sc;
    return { bw: bw, bh: bh, rw: rw, rh: rh, ox: rw - bw, oy: rh - bh };
  }
  /* Point -> the percentage CSS wants: the crop that centres the point, held
     inside the photo. */
  function _heroPct(f, size, box, over) {
    if (over <= 0.5) return 50;
    var off = Math.max(0, Math.min(over, f / 100 * size - box / 2));
    return Math.round(off / over * 1000) / 10;
  }
  function _heroSet(p, val) {
    if (p.bg) p.el.style.backgroundPosition = val; else p.el.style.objectPosition = val;
  }
  function _heroApplyPositions() {
    /* Recrop when the window changes shape: the crop that centres the point
       depends on the frame's proportions. */
    if (!_heroResizeOn) {
      _heroResizeOn = true;
      window.addEventListener('resize', function () {
        clearTimeout(_heroResizeT);
        _heroResizeT = setTimeout(function () { try { _heroApplyPositions(); } catch (e) {} }, 80);
      });
    }
    _heroPhotos().forEach(function (p) {
      var f = _heroPos[p.key];
      if (!f) { _heroSet(p, _HERO_DEFAULT); return; }
      var g = _heroGeom(p);
      if (!g) return;
      _heroSet(p, _heroPct(f.x, g.rw, g.bw, g.ox) + '% ' + _heroPct(f.y, g.rh, g.bh, g.oy) + '%');
    });
    if (_heroEdit) _heroMarkEditable();
  }
  var _heroResizeT = null, _heroResizeOn = false;

  /* ── Drag to reposition, in the editor's Live Preview only ───────────────
     The editor turns this on for its Live Preview frame and no other (not the
     template cards, not the full-site preview, never the live site). The photo
     follows the pointer; on release the new point goes back to the editor,
     which saves it with the photo. A press that does not move stays a click,
     so the carousel's arrows and dots and the menu work as before. */
  function _heroVisible(el, stop) {
    for (var n = el; n && n !== stop.parentNode; n = n.parentElement) {
      var cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return false;
    }
    return true;
  }
  function _heroMarkEditable() {
    var r = _heroRegion(); if (!r) return;
    var any = false;
    _heroPhotos().forEach(function (p) {
      var g = _heroGeom(p);
      var can = !!(g && (g.ox > 1 || g.oy > 1));
      p.el.classList.toggle('mp-hero-movable', can);
      if (can) any = true;
    });
    var chip = r.querySelector('.mp-hero-chip');
    if (any && !chip) {
      if (getComputedStyle(r).position === 'static') r.style.position = 'relative';
      chip = document.createElement('div');
      chip.className = 'mp-hero-chip';
      chip.innerHTML = '<span>Drag the photo to choose what shows</span>' +
        '<button type="button" class="mp-hero-reset">Reset</button>';
      r.appendChild(chip);
      chip.querySelector('.mp-hero-reset').addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        var p = _heroUnder(r.getBoundingClientRect().left + r.clientWidth / 2,
                           r.getBoundingClientRect().top + r.clientHeight / 2, true);
        if (!p) return;
        try { window.parent.postMessage({ type: 'MP_HERO_RESET', url: p.key }, '*'); } catch (err) {}
      });
    }
    if (chip) chip.style.display = any ? '' : 'none';
  }
  /* The couple's photo under the pointer: the visible one, so a carousel's
     hidden slides stacked beneath it are passed over. */
  function _heroUnder(x, y, anyVisible) {
    /* By position, not by what the pointer touches: several designs lay their
       names, gradients or flowers over the photo, or set the photo itself to
       ignore the pointer, so the press never lands on it. Hidden carousel slides
       share the same box and are passed over as not visible. */
    var r = _heroRegion(); if (!r) return null;
    var ps = _heroPhotos().filter(function (p) {
      return p.el.classList.contains('mp-hero-movable') && _heroVisible(p.el, r);
    });
    for (var j = ps.length - 1; j >= 0; j--) {
      var bb = ps[j].el.getBoundingClientRect();
      if (x >= bb.left && x <= bb.right && y >= bb.top && y <= bb.bottom) return ps[j];
    }
    return anyVisible ? (ps[0] || null) : null;
  }
  function _heroEditCss() {
    if (document.getElementById('mp-hero-edit-css')) return;
    var st = document.createElement('style');
    st.id = 'mp-hero-edit-css';
    st.textContent =
      'html.mp-hero-edit .mp-hero-movable{cursor:grab;touch-action:none;}' +
      'html.mp-hero-dragging, html.mp-hero-dragging *{cursor:grabbing!important;user-select:none!important;}' +
      '.mp-hero-chip{position:absolute;left:50%;bottom:44px;transform:translateX(-50%);z-index:60;' +
        'display:flex;align-items:center;gap:10px;padding:7px 8px 7px 14px;border-radius:999px;' +
        'background:rgba(20,20,20,.62);color:#fff;font:500 12px/1.2 "Open Sans",system-ui,sans-serif;' +
        'letter-spacing:0;text-transform:none;white-space:nowrap;opacity:0;transition:opacity .2s;pointer-events:none;}' +
      'html.mp-hero-edit .mp-hero-hover .mp-hero-chip,html.mp-hero-dragging .mp-hero-chip{opacity:1;pointer-events:auto;}' +
      '.mp-hero-chip .mp-hero-reset{all:unset;cursor:pointer;padding:3px 10px;border-radius:999px;' +
        'background:rgba(255,255,255,.2);color:#fff;font:600 11px/1.2 "Open Sans",system-ui,sans-serif;}' +
      '.mp-hero-chip .mp-hero-reset:hover{background:rgba(255,255,255,.34);}';
    document.head.appendChild(st);
  }
  function _heroStartEdit() {
    if (_heroEdit) { _heroApplyPositions(); return; }
    _heroEdit = true;
    _heroEditCss();
    document.documentElement.classList.add('mp-hero-edit');
    /* Listened for on the whole page, not the section: a design's header or
       names can sit over the photo from outside the section, and the press
       has to count wherever it lands inside the section's box. */
    var _drag = null, _swallow = false, _over = false;
    var inRegion = function (e) {
      var rr = _heroRegion(); if (!rr) return null;
      var bb = rr.getBoundingClientRect();
      return (e.clientX >= bb.left && e.clientX <= bb.right && e.clientY >= bb.top && e.clientY <= bb.bottom) ? rr : null;
    };
    /* Heirloom Bloom's slideshow moves on every 3 seconds: held still while the
       pointer is over the photos, so the one being positioned stays put; the
       arrows still step through to the others. */
    var setOver = function (on) {
      if (on === _over) return;
      _over = on;
      var rr = _heroRegion(); if (rr) rr.classList.toggle('mp-hero-hover', on);
      try {
        if (on && window._carouselTimer) { clearInterval(window._carouselTimer); window._carouselTimer = null; }
        if (!on && !_drag && typeof window.startCarouselAuto === 'function') window.startCarouselAuto();
      } catch (e) {}
    };
    document.addEventListener('pointerleave', function () { setOver(false); });
    document.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      var rr = inRegion(e); if (!rr) return;
      if (e.target.closest && e.target.closest('a,button,input,select,textarea,label,[contenteditable="true"],.carousel-arrow,.carousel-dot,.mp-hero-chip,nav')) return;
      var p = _heroUnder(e.clientX, e.clientY);
      if (!p) return;
      var g = _heroGeom(p); if (!g) return;
      var f = _heroPos[p.key] || null;
      /* Where the crop is now, in pixels of overflow. */
      var cur = (p.bg ? getComputedStyle(p.el).backgroundPosition : getComputedStyle(p.el).objectPosition).split(/\s+/);
      var px = parseFloat(cur[0]); if (isNaN(px)) px = 50;
      var py = parseFloat(cur[1]); if (isNaN(py)) py = 50;
      _drag = { p: p, g: g, x0: e.clientX, y0: e.clientY, offx: px / 100 * g.ox, offy: py / 100 * g.oy, moved: false, f: f };
      e.preventDefault();   // no text selection or image ghost-drag
      try { document.documentElement.setPointerCapture(e.pointerId); } catch (err) {}
    }, true);
    document.addEventListener('pointermove', function (e) {
      if (!_drag) { setOver(!!inRegion(e)); return; }
      var dx = e.clientX - _drag.x0, dy = e.clientY - _drag.y0;
      if (!_drag.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
      if (!_drag.moved) { _drag.moved = true; document.documentElement.classList.add('mp-hero-dragging'); }
      e.preventDefault();
      var g = _drag.g;
      var ox = Math.max(0, Math.min(g.ox, _drag.offx - dx));
      var oy = Math.max(0, Math.min(g.oy, _drag.offy - dy));
      /* The point is the middle of what now shows. */
      var fx = g.ox > 1 ? (ox + g.bw / 2) / g.rw * 100 : (_drag.f ? _drag.f.x : 50);
      var fy = g.oy > 1 ? (oy + g.bh / 2) / g.rh * 100 : (_drag.f ? _drag.f.y : 50);
      _heroPos[_drag.p.key] = { x: Math.round(fx * 10) / 10, y: Math.round(fy * 10) / 10 };
      _heroApplyPositions();   // every frame showing this photo follows
    }, true);
    var end = function (e) {
      if (!_drag) return;
      var d0 = _drag; _drag = null;
      document.documentElement.classList.remove('mp-hero-dragging');
      try { document.documentElement.releasePointerCapture(e.pointerId); } catch (err) {}
      if (!inRegion(e)) setOver(false);
      if (!d0.moved) return;
      _swallow = true; setTimeout(function () { _swallow = false; }, 0);
      var f = _heroPos[d0.p.key];
      try { window.parent.postMessage({ type: 'MP_HERO_POS', url: d0.p.key, x: f.x, y: f.y }, '*'); } catch (err) {}
    };
    document.addEventListener('pointerup', end, true);
    document.addEventListener('pointercancel', end, true);
    document.addEventListener('dragstart', function (e) { if (_over) e.preventDefault(); }, true);
    /* The click that ends a drag is not a click on whatever is underneath. */
    document.addEventListener('click', function (e) { if (_swallow) { e.preventDefault(); e.stopPropagation(); } }, true);
    _heroApplyPositions();
  }

  function purgeSampleImages(d) {
    try {
      var own = (d && Array.isArray(d.hero_images)) ? d.hero_images.filter(Boolean) : [];
      var sels = CONTENT_IMAGES[TID] || [];
      /* Released on EVERY path, including the two early returns below: with no
         photograph of their own the sample is the right thing to show, and it
         must not stay hidden because of that. */
      if (!own.length || !sels.length) { releaseContentImages(); return; }

      /* Every URL anywhere in the couple's own record. A slot already showing
         one of their pictures - a gallery shot, an event photo they uploaded -
         is left exactly as it is. */
      var theirs = {};
      try {
        String(JSON.stringify(d) || '').replace(/https?:\/\/[^"'\\\s]+/g,
          function (u) { theirs[u] = 1; return u; });
      } catch (e) {}

      var n = 0;
      sels.forEach(function (sel) {
        var nodes;
        try { nodes = document.querySelectorAll(sel); } catch (e) { return; }
        Array.prototype.forEach.call(nodes, function (img) {
          if (!img || img.tagName !== 'IMG') return;
          var src = img.getAttribute('src') || '';
          if (src && theirs[src]) return;          // already their own
          /* MP-942: the couple's OTHER photographs first, the first (their
             hero) only when it is the only one - cycling from the first put it
             back beside itself (A, B, A) when B was there to repeat. */
          /* ...and after ALL the photos the hero shows, not just the first: a
             hero of three side by side (Golden Hour) has photos 2 and 3 on
             screen too, and starting at the second put them straight back in
             Hotels and Flights (MP-942) whenever this step filled those spots. */
          var _hs = (typeof CFG !== 'undefined' && CFG && CFG.heroSlots) || 1;
          var _start = Math.min(Math.max(1, _hs), own.length - 1);
          img.src = own.length > 1 ? own[_start + (n % (own.length - _start))] : own[0];
          img.removeAttribute('srcset');
          img.style.visibility = '';
          n++;
        });
      });

      (CONTENT_BACKGROUNDS[TID] || []).forEach(function (sel) {
        var nodes;
        try { nodes = document.querySelectorAll(sel); } catch (e) { return; }
        Array.prototype.forEach.call(nodes, function (el) {
          if (!el || !el.style) return;
          /* Read the inline value only. A background set from the stylesheet is
             the design's own, and rewriting it here would paint over ornament. */
          var cur = el.style.backgroundImage || '';
          if (!cur) return;
          var m = cur.match(/url\(['"]?([^'")]+)/);
          if (m && theirs[m[1]]) return;           // already their own
          el.style.backgroundImage = "url('" + own[n % own.length] + "')";
          n++;
        });
      });

      releaseContentImages();
    } catch (e) { releaseContentImages(); }
  }


  /* ==========================================================================
     PHOTO SPOTS (MP-455)
     ==========================================================================
     Every place a design shows one of the couple's photographs is a named
     spot. Left alone, a spot is filled the way it always was, from the Homepage
     images in order. The couple can also PLACE a photo in a spot: in the
     editor's Live Preview they drag one of their photos onto it, or press
     Change Photo on it and pick one. A placed photo stays in its spot whatever
     order the Homepage images are in, and comes with the site when it is
     published: the payload carries photo_spots, { spot name: address }.

     The same spot name means the same place on every design that has it (hero
     is always the top photo), so a placed photo follows the couple from one
     design to another where there is somewhere for it to go.

     Declared per design, like CONTENT_IMAGES: which pictures are the couple's
     and which are ornament cannot be worked out from the page.

       bg    the design paints it as a background, not an <img>
       each  one spot per match, numbered: story, story2, story3
       also  a second element that mirrors the spot (Golden Hour's menu panel)

     Heirloom Bloom's slideshow IS the Homepage list, so there a placed photo
     takes that slide's place in the list before the slideshow is built. */
  var PHOTO_SPOTS = {
    pressedpetals:    [{ k: 'hero', sel: '#heroImg' }, { k: 'needtoknow', sel: '#needToKnowBg', bg: true }],
    coastalchic:      [{ k: 'hero', sel: '#heroImg' }, { k: 'travel', sel: '#travelImg' }],
    modernminimal:    [{ k: 'hero', sel: '#heroImg' }, { k: 'hero2', sel: '#heroPairA' }, { k: 'hero3', sel: '#heroPairB' }],
    regalboho:        [{ k: 'hero', sel: '#heroImg' }],
    sageandstill:     [{ k: 'hero', sel: '#heroImg' }],
    whimsicalromance: [{ k: 'hero', sel: '#heroImg' }, { k: 'accommodations', sel: '.accom-photo' }],
    goldenhour:       [{ k: 'hero', sel: '#heroCol1', bg: true, also: '#menuPhoto' },
                       { k: 'hero2', sel: '#heroCol2', bg: true }, { k: 'hero3', sel: '#heroCol3', bg: true },
                       { k: 'accommodations', sel: '#accomPhoto' }, { k: 'travel', sel: '#travelPhoto' }],
    blacktietimeless: [{ k: 'events', sel: '.other-event-photo', each: true }],
    vintagelovestory: [{ k: 'story', sel: '#storyPhotos img', each: true }],
    heirloombloom:    [{ k: 'hero', sel: '#heroCarousel .hero-slide:not(.hero-slide-clone) img', each: true, list: true }]
  };
  var SPOT_LABELS = {
    hero: 'Top photo', needtoknow: 'Need to Knows', travel: 'Travel',
    accommodations: 'Hotels', events: 'Event card', story: 'Our Story'
  };
  var _spotPins = {};      // what the payload placed, spot name -> address
  var _spotEdit = false;   // controls on: only in the editor's Live Preview
  var _spotDrag = false;   // the editor says a photo is being dragged
  var _spotDragOffAt = 0;  // when the editor last said the drag had ended
  var _spotOverSent = { key: null, at: 0 };
  var _spotBoxes = [];     // the outlines and buttons drawn over the spots

  function _spotLabel(key, numbered) {
    var m = /^([a-z]+?)(\d*)$/.exec(key) || [];
    var base = SPOT_LABELS[m[1]] || 'Photo';
    if (m[2]) return base + ' ' + m[2];
    return numbered ? base + ' 1' : base;
  }
  function _spotList() {
    var out = [], defs = PHOTO_SPOTS[TID] || [];
    var manyHero = defs.some(function (s) { return s.k === 'hero2'; });
    defs.forEach(function (s) {
      var nodes;
      try { nodes = document.querySelectorAll(s.sel); } catch (e) { return; }
      Array.prototype.forEach.call(nodes, function (el, i) {
        var key = s.each ? s.k + (i ? (i + 1) : '') : s.k;
        var numbered = s.each ? nodes.length > 1 : (manyHero && s.k === 'hero');
        out.push({ key: key, label: _spotLabel(key, numbered), el: el, bg: !!s.bg, also: s.also || '', list: !!s.list });
      });
    });
    return out;
  }
  function _spotRead(el, bg) {
    return bg ? _heroBgUrl(el) : (el.getAttribute('src') || '');
  }
  function _spotWrite(el, bg, url) {
    if (!el || !url) return;
    if (bg) {
      el.style.backgroundImage = "url('" + String(url).replace(/'/g, '%27') + "')";
      try {
        if (!el.style.backgroundSize && getComputedStyle(el).backgroundSize === 'auto') {
          el.style.backgroundSize = 'cover';
          if (!el.style.backgroundPosition) el.style.backgroundPosition = 'center';
        }
      } catch (e) {}
    } else {
      el.src = url;
      el.removeAttribute('srcset');
      el.style.visibility = '';
    }
  }
  /* Before a design fills its spots again, put back what each spot held before
     a photo was placed in it. Without this a spot the design does not refill
     would keep a photo the couple has just taken out of it. */
  function _spotRestore() {
    try {
      Array.prototype.forEach.call(document.querySelectorAll('[data-mp-spot-auto]'), function (el) {
        var was = el.getAttribute('data-mp-spot-auto') || '';
        var bg = el.getAttribute('data-mp-spot-bg') === '1';
        el.removeAttribute('data-mp-spot-auto');
        el.removeAttribute('data-mp-spot-bg');
        if (was) _spotWrite(el, bg, was);
      });
    } catch (e) {}
  }
  function _spotPlace(el, bg, url) {
    var cur = _spotRead(el, bg);
    if (cur && _heroKey(cur) === _heroKey(url)) return;
    if (!el.hasAttribute('data-mp-spot-auto')) {
      el.setAttribute('data-mp-spot-auto', cur);
      el.setAttribute('data-mp-spot-bg', bg ? '1' : '0');
    }
    _spotWrite(el, bg, url);
  }
  /* Heirloom Bloom: the placed photos take their slides in the list. A photo
     placed on the slide just past the end adds a slide. */
  function _spotListData(d) {
    try {
      var defs = PHOTO_SPOTS[TID] || [];
      if (!defs.length || !defs[0].list) return d;
      var pins = (d && d.photo_spots) || {};
      var list = (Array.isArray(d.hero_images) ? d.hero_images : (d.hero_image ? [d.hero_image] : [])).filter(Boolean);
      var changed = false;
      for (var i = 0; i < 24; i++) {
        var u = pins[defs[0].k + (i ? (i + 1) : '')];
        if (!u || i > list.length) continue;
        if (list[i] !== u) { list[i] = u; changed = true; }
      }
      if (!changed) return d;
      return Object.assign({}, d, { hero_images: list, hero_image: list[0] });
    } catch (e) { return d; }
  }
  function applyPhotoSpots(d) {
    try {
      var pins = (d && d.photo_spots) || {};
      _spotPins = pins;
      _spotList().forEach(function (sp) {
        var url = pins[sp.key];
        if (!url || sp.list) return;
        _spotPlace(sp.el, sp.bg, url);
        if (sp.also) {
          var twin = null;
          try { twin = document.querySelector(sp.also); } catch (e) {}
          if (twin) _spotPlace(twin, true, url);
        }
      });
    } catch (e) {}
    try { if (_spotEdit) _spotDraw(); } catch (e) {}
  }

  /* --- The editor's controls. Drawn in a layer of their own over the page, so
     no design's markup or stylesheet is touched and nothing can shift. --- */
  function _spotLayer() {
    var layer = document.getElementById('mp-spot-layer');
    if (layer) return layer;
    var st = document.createElement('style');
    st.id = 'mp-spot-css';
    st.textContent =
      '#mp-spot-layer{position:fixed;inset:0;z-index:2147482000;pointer-events:none;}' +
      '.mp-spot-box{position:fixed;box-sizing:border-box;pointer-events:none;border:2px dashed transparent;border-radius:4px;transition:background .15s,border-color .15s;}' +
      '.mp-spot-chip{all:unset;position:absolute;left:8px;top:8px;box-sizing:border-box;max-width:calc(100% - 16px);padding:5px 11px;border-radius:999px;' +
        'background:rgba(20,20,20,.66);color:#fff;font:600 11px/1.3 "Open Sans",system-ui,sans-serif;letter-spacing:0;text-transform:none;' +
        'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;pointer-events:auto;opacity:0;transition:opacity .15s;}' +
      '.mp-spot-chip:hover,.mp-spot-chip:focus-visible{background:rgba(20,20,20,.86);}' +
      '.mp-spot-box.mp-spot-hover .mp-spot-chip,#mp-spot-layer.mp-spot-touch .mp-spot-chip{opacity:1;}' +
      '.mp-spot-name{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);max-width:calc(100% - 16px);box-sizing:border-box;padding:6px 12px;border-radius:999px;' +
        'background:rgba(20,20,20,.72);color:#fff;font:600 12px/1.3 "Open Sans",system-ui,sans-serif;letter-spacing:0;text-transform:none;' +
        'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:none;}' +
      '#mp-spot-layer.mp-spot-dragging .mp-spot-box{border-color:rgba(255,255,255,.95);background:rgba(75,82,68,.30);box-shadow:0 0 0 1px rgba(20,20,20,.35);}' +
      '#mp-spot-layer.mp-spot-dragging .mp-spot-name{display:block;}' +
      '#mp-spot-layer.mp-spot-dragging .mp-spot-chip{display:none;}' +
      '#mp-spot-layer.mp-spot-dragging .mp-spot-box.mp-spot-over{background:rgba(75,82,68,.58);border-style:solid;}';
    (document.head || document.documentElement).appendChild(st);
    layer = document.createElement('div');
    layer.id = 'mp-spot-layer';
    try { if (window.matchMedia && window.matchMedia('(hover: none)').matches) layer.className = 'mp-spot-touch'; } catch (e) {}
    document.body.appendChild(layer);
    return layer;
  }
  /* Only what can actually be seen: on screen, and for a slideshow the slide
     that is in its window. */
  function _spotVisibleRect(el) {
    var r = el.getBoundingClientRect();
    if (r.width < 24 || r.height < 24) return null;
    var vw = window.innerWidth, vh = window.innerHeight;
    if (r.bottom < 4 || r.top > vh - 4 || r.right < 4 || r.left > vw - 4) return null;
    try {
      var cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none') return null;
    } catch (e) {}
    var frame = el.closest ? el.closest('#heroCarousel') : null;
    if (frame && frame.parentElement) {
      var fr = frame.parentElement.getBoundingClientRect(), cx = r.left + r.width / 2;
      if (cx < fr.left || cx > fr.right) return null;
    }
    return { left: Math.max(0, r.left), top: Math.max(0, r.top),
             right: Math.min(vw, r.right), bottom: Math.min(vh, r.bottom) };
  }
  function _spotDraw() {
    if (!_spotEdit) return;
    var layer = _spotLayer(), spots = _spotList(), keep = [];
    spots.forEach(function (sp, i) {
      var r = _spotVisibleRect(sp.el);
      if (!r) return;
      var box = _spotBoxes[keep.length];
      if (!box) {
        var node = document.createElement('div');
        node.className = 'mp-spot-box';
        var chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'mp-spot-chip';
        chip.textContent = 'Change Photo';
        var name = document.createElement('span');
        name.className = 'mp-spot-name';
        node.appendChild(chip); node.appendChild(name);
        layer.appendChild(node);
        box = { node: node, chip: chip, name: name, sp: null };
        chip.addEventListener('click', function (e) {
          e.preventDefault(); e.stopPropagation();
          var cur = box.sp; if (!cur) return;
          try {
            window.parent.postMessage({ type: 'MP_SPOT_PICK', spot: cur.key, label: cur.label, placed: !!_spotPins[cur.key] }, '*');
          } catch (err) {}
        });
        _spotBoxes.push(box);
      }
      box.sp = sp;
      var n = box.node.style;
      n.display = 'block';
      n.left = r.left + 'px'; n.top = r.top + 'px';
      n.width = (r.right - r.left) + 'px'; n.height = (r.bottom - r.top) + 'px';
      var title = 'Choose the photo for ' + sp.label + '. You can also drag a photo here.';
      if (box.chip.title !== title) { box.chip.title = title; box.chip.setAttribute('aria-label', 'Change photo: ' + sp.label); }
      var drop = 'Drop here: ' + sp.label;
      if (box.name.textContent !== drop) box.name.textContent = drop;
      keep.push(box);
    });
    for (var j = keep.length; j < _spotBoxes.length; j++) {
      _spotBoxes[j].node.style.display = 'none';
      _spotBoxes[j].sp = null;
    }
  }
  function _spotAt(x, y) {
    var hit = null, area = Infinity;
    _spotBoxes.forEach(function (b) {
      if (!b.sp || b.node.style.display === 'none') return;
      var r = b.node.getBoundingClientRect();
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) return;
      var a = r.width * r.height;
      if (a < area) { area = a; hit = b; }
    });
    return hit;
  }
  /* A photo is in the air, or was until a moment ago. Letting go ends the
     drag in the editor and drops the photo here at the same instant, in two
     separate pages; the editor's "it has ended" can arrive before the drop
     does, and the drop must still count. */
  function _spotDragLive() {
    return _spotDrag || (Date.now() - _spotDragOffAt < 1500);
  }
  /* Tell the editor which spot the photo is over, as it moves. The editor
     places the photo from this when the drag ends, so a drop still works in a
     browser that never delivers the drop itself to this page. */
  function _spotSayOver(sp) {
    var key = sp ? sp.key : '';
    var now = Date.now();
    if (key === _spotOverSent.key && now - _spotOverSent.at < 120) return;
    _spotOverSent = { key: key, at: now };
    try { window.parent.postMessage({ type: 'MP_SPOT_OVER', spot: key, label: sp ? sp.label : '' }, '*'); } catch (err) {}
  }
  function _spotSetDrag(on) {
    if (_spotDrag && !on) _spotDragOffAt = Date.now();
    _spotDrag = !!on;
    var layer = document.getElementById('mp-spot-layer');
    if (!layer) return;
    layer.classList.toggle('mp-spot-dragging', _spotDrag);
    if (!_spotDrag) _spotBoxes.forEach(function (b) { b.node.classList.remove('mp-spot-over'); });
    /* A slideshow that moves on while a photo is held over it would take the
       slide out from under the drop. */
    try {
      if (_spotDrag && window._carouselTimer) { clearInterval(window._carouselTimer); window._carouselTimer = null; }
      if (!_spotDrag && typeof window.startCarouselAuto === 'function' && !window._carouselTimer) window.startCarouselAuto();
    } catch (e) {}
    _spotDraw();
  }
  function _spotStartEdit() {
    if (_spotEdit) { _spotDraw(); return; }
    if (!(PHOTO_SPOTS[TID] || []).length) return;
    _spotEdit = true;
    _spotLayer();
    _spotDraw();
    var tick = null;
    var redraw = function () {
      if (tick) return;
      tick = setTimeout(function () { tick = null; try { _spotDraw(); } catch (e) {} }, 40);
    };
    window.addEventListener('scroll', redraw, true);
    window.addEventListener('resize', redraw);
    /* Pictures arrive, sections open, a slideshow moves on: keep the outlines
       where the photos are. Ten boxes at most, so this costs nothing. */
    setInterval(function () { try { _spotDraw(); } catch (e) {} }, 300);
    document.addEventListener('pointermove', function (e) {
      if (_spotDrag) return;
      var hit = _spotAt(e.clientX, e.clientY);
      _spotBoxes.forEach(function (b) { b.node.classList.toggle('mp-spot-hover', b === hit); });
    }, true);
    document.addEventListener('pointerleave', function () {
      _spotBoxes.forEach(function (b) { b.node.classList.remove('mp-spot-hover'); });
    });
    /* A photo dragged in from the editor. The editor says when one is in the
       air (MP_SPOT_DRAG), so nothing else dragged over the page is taken. */
    var over = function (e) {
      if (!_spotDragLive()) return;
      var hit = _spotAt(e.clientX, e.clientY);
      _spotBoxes.forEach(function (b) { b.node.classList.toggle('mp-spot-over', b === hit); });
      _spotSayOver(hit && hit.sp ? hit.sp : null);
      if (!hit) return;
      e.preventDefault();
      try { e.dataTransfer.dropEffect = 'move'; } catch (err) {}
    };
    document.addEventListener('dragenter', over, true);
    document.addEventListener('dragover', over, true);
    /* Off the page altogether: the photo is over no spot. */
    document.addEventListener('dragleave', function (e) {
      if (!_spotDragLive()) return;
      var out = !e.relatedTarget && (e.clientX <= 0 || e.clientY <= 0 ||
        e.clientX >= window.innerWidth - 1 || e.clientY >= window.innerHeight - 1);
      if (!out) return;
      _spotBoxes.forEach(function (b) { b.node.classList.remove('mp-spot-over'); });
      _spotSayOver(null);
    }, true);
    document.addEventListener('drop', function (e) {
      if (!_spotDragLive()) return;
      var hit = _spotAt(e.clientX, e.clientY);
      if (!hit || !hit.sp) return;
      e.preventDefault(); e.stopPropagation();
      var url = '';
      try { url = e.dataTransfer.getData('text/x-mp-photo') || ''; } catch (err) {}
      if (!/^https?:\/\//i.test(url)) url = '';
      var sp = hit.sp;
      /* Shown at once; the editor then sends the page again with it placed. */
      if (url && !sp.list) { try { _spotPlace(sp.el, sp.bg, url.replace(_HERO_POS_RE, '')); } catch (err) {} }
      try { window.parent.postMessage({ type: 'MP_SPOT_DROP', spot: sp.key, label: sp.label, url: url }, '*'); } catch (err) {}
      _spotSetDrag(false);
    }, true);
  }

  function syncMenuLinks(d) {
    try {
      /* What the couple typed, for sections whose design renders NO heading of
         its own. Black Tie is the case: its accommodation and travel copy are
         two arch cards in one band with no title above them and no
         #accommodations element at all, so reading the label off the page found
         nothing and a rename never reached the menu. The editor's own value is
         the right source there - it is the same text the heading would have
         carried if the design drew one. */
      var _typed = (d && d.section_headings) || {};
      var wanted = [];
      MENU_SYNC_KEYS.forEach(function (key) {
        var ids = SECTION_ANCHORS[key] || [];
        var sec = null, id = null;
        for (var i = 0; i < ids.length; i++) {
          var el = document.getElementById(ids[i]);
          if (!el) continue;
          sec = el; id = ids[i];
          break;
        }
        /* A section switched off keeps its markup but is hidden, and a link to
           it would scroll nowhere. */
        if (sec && sec.style && sec.style.display === 'none') return;

        /* The page wins where it has something to say: that is what the couple
           can actually see. The typed value is the fallback, not the override. */
        var node = sec && _headingNode(sec);
        var text = node && (node.textContent || '').replace(/\s+/g, ' ').trim();
        if (!text && Object.prototype.hasOwnProperty.call(_typed, key)) {
          text = String(_typed[key] == null ? '' : _typed[key])
            .replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
        }
        /* A menu label, not a paragraph. Anything long is the wrong node.
           Empty means the couple cleared the heading deliberately - leave the
           template's own wording rather than blanking their menu. */
        if (!text || text.length > 40) return;
        /* id stays null for a design with no section element of its own; the
           link is then matched on the key's anchors instead. */
        wanted.push({ id: id, key: key, ids: ids, text: text, sec: sec });
      });
      /* In the editor only, say what this found. The menu is assembled by the
         template and relabelled here, so when the two disagree the useful
         question is which step saw what - not something that can be inferred
         from the finished menu. */
      var _log = function (stage, detail) {
        try {
          if (!window._isPreview) return;
          console.log('[mp-menu] ' + stage, detail);
        } catch (e) {}
      };
      _log('sections found', wanted.map(function (w) { return w.id + ' -> "' + w.text + '"'; }));
      if (!wanted.length) {
        _log('nothing to sync', 'no accommodations/travel section is visible with a heading');
        return;
      }

      var have = {};
      var hostFor = {};
      Array.prototype.slice.call(document.querySelectorAll(NAV_LINK_SOURCES)).forEach(function (a) {
        var href = (a.getAttribute('href') || '').replace('#', '');
        if (!href) return;
        for (var i = 0; i < wanted.length; i++) {
          /* Match on ANY anchor this section is known by. Black Tie's menu
             links to #accommodations, an element the template never renders -
             matching only the one resolved id left that link untouched. */
          if (wanted[i].ids.indexOf(href) === -1) continue;
          if ((a.textContent || '').trim() !== wanted[i].text) a.textContent = wanted[i].text;
          have[href] = a;
          hostFor[href] = a.closest ? (a.closest('li') || a) : a;
        }
      });

      _log('links matched', Object.keys(have));
      /* Add the missing one next to its neighbour rather than at the end of the
         menu. Position comes from where the SECTIONS sit relative to each
         other, compared with compareDocumentPosition — offsetTop was the first
         attempt and is not comparable across elements with different offset
         parents, which is how Flights landed after Need to Knows instead of
         straight after Hotel.

         Cloning the neighbour's entry carries the menu's own markup and
         styling across. */
      wanted.forEach(function (w) {
        /* Already linked under any of this section's names. */
        var linked = w.ids.some(function (x) { return have[x]; });
        if (linked) return;
        /* Nothing to place it against: a design with no section element of its
           own has no position on the page to compare, and inventing a link to
           an id that is not rendered would scroll nowhere. Relabelling such a
           link is safe and has already happened above; ADDING one is not. */
        if (!w.sec) return;
        var ref = null;
        for (var i = 0; i < wanted.length; i++) {
          var other = wanted[i];
          if (other.id === w.id || !other.sec || !hostFor[other.id]) continue;
          /* Only anchor to a section that comes BEFORE this one on the page, so
             the new link lands after it. */
          var pos = w.sec.compareDocumentPosition(other.sec);
          if (pos & Node.DOCUMENT_POSITION_PRECEDING) ref = hostFor[other.id];
        }
        if (!ref || !ref.parentNode) return;
        var clone = ref.cloneNode(true);
        var a = clone.tagName === 'A' ? clone : clone.querySelector('a');
        if (!a) return;
        a.setAttribute('href', '#' + w.id);
        a.textContent = w.text;
        a.classList.remove('active');
        /* Copy the separator too. Several navs are a row of inline anchors laid
           out with the whitespace BETWEEN them - Modern Minimal's .site-nav is
           one - so inserting the clone with no gap ran the new link straight
           into its neighbour. */
        var gap = null;
        var sib = ref.nextSibling;
        if (sib && sib.nodeType === 3 && /^\s+$/.test(sib.nodeValue)) {
          gap = document.createTextNode(sib.nodeValue);
        } else {
          var prev = ref.previousSibling;
          if (prev && prev.nodeType === 3 && /^\s+$/.test(prev.nodeValue)) {
            gap = document.createTextNode(prev.nodeValue);
          }
        }
        var at = ref.nextSibling;
        if (gap) ref.parentNode.insertBefore(gap, at);
        ref.parentNode.insertBefore(clone, gap ? gap.nextSibling : at);
        have[w.id] = a;
        hostFor[w.id] = clone;
      });
    } catch (e) {
      /* Was a bare swallow. Anything thrown in here leaves the template's own
         hardcoded labels in place and looks exactly like the sync never ran,
         with nothing anywhere to say otherwise. */
      try {
        if (window._isPreview) console.error('[mp-menu] sync failed', e);
      } catch (e2) {}
    }
  }

  /* ── Names that fit the box they are in (MP-302, MP-312, MP-313) ──────────

     Every template sizes its couple names with clamp(min, Nvw, max) and nothing
     else. Two things follow from that, and they are the three tickets:

     1. The clamp has a FLOOR. Pressed Petals never goes below 4.5rem, Sage &
        Still never below 2.4rem. A long name - "Monika1 & Manish" - cannot get
        small enough to fit a phone, so it is cut off or spills out. No amount of
        container work fixes a font that refuses to shrink.

     2. vw is the IFRAME's width, not the device's. The template card, the Live
        Preview and the real site are three different viewport widths showing
        the same page, so the same name is sized three different ways and only
        one of them is what the couple will actually get.

     Measuring the rendered text and shrinking it to fit answers both: the box
     decides, not the viewport, so all three agree because all three measure.

     The loop is kept apart from the DOM work so it can be tested without a
     layout engine. */
  function _shrinkToFit(startPx, minPx, overflows) {
    var size = startPx;
    /* 6% a step: small enough not to overshoot into needlessly tiny type,
       large enough to converge in a handful of passes. The guard is a
       backstop - a measurer that always reports overflow would otherwise spin. */
    for (var i = 0; i < 40 && size > minPx && overflows(size); i++) {
      size = size * 0.94;
    }
    return Math.max(size, minPx);
  }

  /* Does the text spill out of the space it has? Width first, then the parent's
     box - an inline element reports clientWidth 0, so its own scrollWidth says
     nothing and only the comparison with the parent does. */
  function _textOverflows(el) {
    try {
      if (el.scrollWidth > el.clientWidth + 1) return true;
      var p = el.parentElement;
      if (!p) return false;
      var r = el.getBoundingClientRect(), pr = p.getBoundingClientRect();
      if (!pr.width) return false;
      return r.width > pr.width + 1 || r.right > pr.right + 1 || r.left < pr.left - 1;
    } catch (e) { return false; }
  }

  function fitHeroNames() {
    try {
      var ids = [CFG.heroNamesId, 'heroCoupleNames', 'heroNames', 'heroInitialsWrap'];
      var seen = [];
      for (var i = 0; i < ids.length; i++) {
        if (!ids[i]) continue;
        var el = document.getElementById(ids[i]);
        if (el && seen.indexOf(el) === -1) seen.push(el);
      }
      seen.forEach(function (el) {
        /* A design that sizes its own names against its layout (Sage & Still:
           against the photo's edge) is left to it. */
        if (el.getAttribute('data-mp-own-fit')) return;
        /* Cleared first, so a window growing back gets the design's own size
           again rather than staying at whatever the narrowest pass chose. */
        el.style.fontSize = '';
        var start = parseFloat(getComputedStyle(el).fontSize) || 0;
        if (!start) return;
        if (_namesScale !== 1) { start = start * _namesScale; el.style.fontSize = start + 'px'; }   // Couple Names size
        /* A floor of its own, well below the design's, so a very long name gets
           small rather than clipped - but never becomes unreadable. */
        var min = Math.max(14, start * 0.42);
        var fitted = _shrinkToFit(start, min, function (px) {
          el.style.fontSize = px + 'px';
          return _textOverflows(el);
        });
        if (fitted >= start - 0.5) el.style.fontSize = _namesScale !== 1 ? start + 'px' : '';   // it always fitted
        else el.style.fontSize = fitted + 'px';
      });
    } catch (e) {}
  }

  /* Re-measured when the width changes and once the webfonts have arrived -
     a name measured in the fallback face is measured against the wrong
     metrics, and the real face is usually wider. */
  var _fitPending = null;
  function scheduleFitHeroNames() {
    if (_fitPending) clearTimeout(_fitPending);
    _fitPending = setTimeout(fitHeroNames, 60);
  }

  function watchHeroNames() {
    if (window.__mpFitWatching) return;
    window.__mpFitWatching = 1;
    try { window.addEventListener('resize', scheduleFitHeroNames); } catch (e) {}
    try {
      if (document.fonts && document.fonts.ready && document.fonts.ready.then) {
        document.fonts.ready.then(scheduleFitHeroNames, function () {});
      }
    } catch (e) {}
  }

  /* ── A section the couple emptied goes, chrome and all ────────────────────

     Templates set these two sections from the menu toggle alone, so clearing
     the copy left the section standing with nothing in it. On Golden Hour those
     are split cards with a rule and a border, so the page showed a pair of
     empty framed boxes; on others it is a heading over blank space.

     Done here rather than in each template: six of the ten had the same
     toggle-only line, and one rule beats six that can drift apart.

     Only ever HIDES. A section the template chose to hide for its own reasons
     stays hidden, and nothing here can put one back. */
  /* ── Things to Do takes the other band's colour when the Gallery is on ────

     The bands alternate down the page, and Things to Do sits directly above the
     Gallery. The Gallery is a light band, so a light Things to Do puts two pale
     bands together and the rhythm collapses.

     The rule: Gallery ON, Things to Do takes the WEDDING section's treatment;
     Gallery OFF, it keeps the Other Events treatment it has now.

     The runtime only says WHICH, by putting mp-ttd-alt on the section - what
     that looks like is the template's business, because the two treatments are
     different colours in each design. A template with no rule for the class is
     simply unaffected, so this can be rolled out one design at a time. */
  function styleThingsToDo(menu) {
    try {
      var ids = SECTION_ANCHORS.things_to_do || [];
      for (var i = 0; i < ids.length; i++) {
        var el = document.getElementById(ids[i]);
        if (el) el.classList.toggle('mp-ttd-alt', !!(menu && menu.gallery));
      }
    } catch (e) {}
  }

  function hideEmptyOptionalSections(d) {
    var FIELDS = {
      accommodations: 'accommodation_info',
      travel: 'travel_info'
    };
    var _txt = function (h) { return String(h || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim(); };
    Object.keys(FIELDS).forEach(function (key) {
      var v = d[FIELDS[key]];
      /* undefined or null means the field was never set, and the template's own
         sample copy is on screen - that is the placeholder behaviour every
         section here relies on, and it must not be hidden. Empty means they
         emptied it. */
      if (v === undefined || v === null) return;
      if (_txt(v)) return;
      /* Only the EMPTY HALF of a design that draws hotel and flights apart, and
         only while the other half has something to show (MP-958). The single
         Travel box is cut so that one card goes to accommodation_info, leaving
         travel_info empty - and this hid #travel-section, which on Vintage Love
         Story holds the hotels too: typed Travel never appeared. With BOTH
         halves empty the one-section rule decides (collapseEmptySections), not
         this. And never an element that holds the other half's own words. */
      var otherRaw = d[FIELDS[key === 'travel' ? 'accommodations' : 'travel']];
      if (!_txt(otherRaw)) return;
      // Its FIRST LINE, spaces ignored on both sides: a template sets a card's
      // lines in separate elements, so "Hyatt<br>1 Main St" reads "Hyatt1 Main St".
      var _squash = function (t) { return String(t || '').replace(/\s+/g, '').toLowerCase(); };
      var probe = _squash(_txt(String(otherRaw).split(/<br\s*\/?>/i).filter(function (l) { return _txt(l); })[0] || '')).slice(0, 20);
      var ids = SECTION_ANCHORS[key] || [];
      for (var i = 0; i < ids.length; i++) {
        var el = document.getElementById(ids[i]);
        if (!el) continue;
        /* Four characters at least: a shorter probe ("x") matches almost
           anything - so with fewer there is no telling whether this element
           holds the other half's words, and it is LEFT ALONE (MP-901). Hiding
           it then took the whole Travel section away while the first three
           letters of the card were typed, on the designs whose "empty half"
           is the element showing them. */
        if (probe.length < 4) continue;
        if (_squash(el.textContent).indexOf(probe) !== -1) continue;
        el.style.display = 'none';
      }
    });
  }

  function buildMobileNav() {
    /* Built once, then REFRESHED on every later hydrate.
       It used to return here whenever the drawer already existed, so the
       drawer kept whatever link set the first hydrate saw. In the editor the
       page never reloads: clearing a section's content switches its toggle off
       on save, the template rebuilds its own menu correctly, and the drawer
       went on offering links to sections that were no longer there. The live
       site looked right only because it loads once, after the toggles are
       already settled. */
    var _panel = document.querySelector('.mp-mnav-panel');

    // Collect the links the template rendered, before anything is hidden.
    var links = [];
    var seen = {};
    try {
      Array.prototype.slice.call(document.querySelectorAll(NAV_LINK_SOURCES)).forEach(function (a) {
        var href = a.getAttribute('href') || '';
        var label = (a.textContent || '').trim();
        if (!label || !href || href.charAt(0) !== '#') return;
        /* Not a link the template has switched off, or one to a section that
           is not on the page. The drawer copied every link, so on Vintage Love
           Story "Other Events" stayed in the phone menu with the section turned
           off, leading nowhere. Asked of the link's own inline style (and its
           <li>'s) - never its computed display, because on a phone the whole
           desktop menu is display:none - and of the section it points to. */
        if (a.style && a.style.display === 'none') return;
        var _li = a.closest && a.closest('li');
        if (_li && _li.style && _li.style.display === 'none') return;
        if (href.length > 1) {
          var _tgt = null;
          try { _tgt = document.getElementById(decodeURIComponent(href.slice(1))); } catch (e) {}
          if (_tgt) { var _tr = _tgt.getBoundingClientRect();
            if (getComputedStyle(_tgt).display === 'none' || !_tgt.getClientRects().length || (_tr.width < 1 && _tr.height < 1)) return; }
        }
        var key = href + '|' + label.toLowerCase();
        if (seen[key]) return;
        seen[key] = 1;
        links.push({ href: href, label: label });
      });
    } catch (e) { return; }
    if (!links.length) return;

    /* Already there: replace its links and stop. Rebuilding the whole drawer
       would drop the open/closed state and re-run the stylesheet on every
       keystroke. */
    if (_panel) {
      var _cur = Array.prototype.slice.call(_panel.querySelectorAll('a'))
        .map(function (a) { return (a.getAttribute('href') || '') + '|' + (a.textContent || '').trim(); })
        .join(',');
      var _next = links.map(function (l) { return l.href + '|' + l.label; }).join(',');
      if (_cur !== _next) {
        /* Same markup the panel was built with. Closing on a tap is delegated
           on the panel itself, so replacing the anchors keeps that working. */
        _panel.innerHTML = links.map(function (l) {
          return '<a href="' + esc(l.href) + '">' + esc(l.label) + '</a>';
        }).join('');
      }
      return;
    }

    // A template can declare its own drawer colours; otherwise the page palette
    // is used.
    var p = CFG.palette;
    var dp = CFG.drawer || { bg: p.bg, ink: p.ink, rule: p.rule };

    var style = document.createElement('style');
    style.id = 'mp-mnav-css';
    style.textContent =
      // Hidden above the breakpoint — desktop navigation is untouched.
      '.mp-mnav-btn,.mp-mnav-panel,.mp-mnav-scrim{display:none}' +
      '@media(max-width:768px){' +
        '.mp-nav-desktop-only{display:none!important}' +
        // Content clears the fixed button rather than running under it.
        'body.mp-has-mnav{padding-top:58px}' +
        '.mp-mnav-btn{display:flex;position:fixed;top:14px;right:14px;z-index:9999;' +
          'width:44px;height:44px;border-radius:50%;border:none;cursor:pointer;' +
          'align-items:center;justify-content:center;flex-direction:column;gap:5px;' +
          // Neutral translucent chip reads on both photo and flat-colour heroes.
          'background:rgba(0,0,0,0.42);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);' +
          'padding:0;-webkit-tap-highlight-color:transparent}' +
        '.mp-mnav-btn span{display:block;width:19px;height:1.5px;background:#fff;border-radius:2px;' +
          'transition:transform .28s ease,opacity .2s ease}' +
        '.mp-mnav-scrim{display:block;position:fixed;inset:0;z-index:9997;background:rgba(0,0,0,0.45);' +
          'opacity:0;pointer-events:none;transition:opacity .28s ease}' +
        '.mp-mnav-scrim.open{opacity:1;pointer-events:auto}' +
        '.mp-mnav-panel{display:block;position:fixed;top:0;right:0;bottom:0;z-index:9998;' +
          'width:min(78vw,300px);background:' + dp.bg + ';color:' + dp.ink + ';' +
          'transform:translateX(100%);transition:transform .3s cubic-bezier(.4,0,.2,1);' +
          /* 76px of top padding was reserving room for a close button that
             sits in the drawer's own corner, and it left an empty band above
             the first link that read as a gap rather than as spacing. The
             button is 44px at top:14px, so 68px clears it with room to spare
             and the list starts where the eye expects it. */
          'padding:68px 26px 30px;overflow-y:auto;box-shadow:-12px 0 34px rgba(0,0,0,0.18)}' +
        '.mp-mnav-panel.open{transform:translateX(0)}' +
        /* 0.94rem set against the page's own root size came out noticeably
           smaller than the designs, which read closer to a normal body line.
           The uppercase and the wide tracking make a given size look smaller
           again, so this is sized up and the tracking eased slightly. */
        /* --menu-font is the menu's own face (MP-354). On a template that does
           not declare it the declaration is invalid at computed-value time and
           the drawer inherits, exactly as it always has. */
        '.mp-mnav-panel a{display:block;padding:15px 0;text-decoration:none;color:' + dp.ink + ';' +
          'font-family:var(--menu-font);' +
          'font-size:1.06rem;letter-spacing:0.1em;text-transform:uppercase;' +
          'border-bottom:1px solid ' + dp.rule + '}' +
        '.mp-mnav-panel a:last-child{border-bottom:none}' +
        'body.mp-mnav-open{overflow:hidden}' +
        // RSVP fields: 16px is the floor that stops iOS zooming the page on
        // focus. Templates were setting larger sizes, which read as oversized
        // on a phone, so this pins them all to the floor.
        // :where() gives these zero specificity, so they act as a default that
        // any template rule beats. Dropping !important wasn't enough on its own:
        // this stylesheet is injected at runtime, so it comes last in the
        // cascade and won ties against the templates' own mobile rules.
        ':where(.rsvp-name-input,.rsvp-text-input,.rsvp-select,.rsvp-textarea){' +
          'font-size:16px;padding-top:0.7rem;padding-bottom:0.7rem}' +
        ':where(.rsvp-name-input){text-align:center}' +
      '}';
    document.head.appendChild(style);

    // Tag the template's own navigation so CSS can drop it on small screens.
    try {
      Array.prototype.slice.call(document.querySelectorAll(NAV_CONTAINERS)).forEach(function (el) {
        el.classList.add('mp-nav-desktop-only');
      });
    } catch (e) {}

    var scrim = document.createElement('div');
    scrim.className = 'mp-mnav-scrim';

    var panel = document.createElement('nav');
    panel.className = 'mp-mnav-panel';
    panel.setAttribute('aria-label', 'Menu');
    panel.innerHTML = links.map(function (l) {
      return '<a href="' + esc(l.href) + '">' + esc(l.label) + '</a>';
    }).join('');

    var btn = document.createElement('button');
    btn.className = 'mp-mnav-btn';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Open menu');
    btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = '<span></span><span></span><span></span>';

    var open = false;
    function setOpen(next) {
      open = next;
      panel.classList.toggle('open', open);
      scrim.classList.toggle('open', open);
      document.body.classList.toggle('mp-mnav-open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      var bars = btn.querySelectorAll('span');
      if (bars.length === 3) {
        bars[0].style.transform = open ? 'translateY(6.5px) rotate(45deg)' : '';
        bars[1].style.opacity = open ? '0' : '1';
        bars[2].style.transform = open ? 'translateY(-6.5px) rotate(-45deg)' : '';
      }
    }

    btn.addEventListener('click', function () { setOpen(!open); });
    scrim.addEventListener('click', function () { setOpen(false); });
    // Tapping a link should close the drawer and let the anchor scroll.
    panel.addEventListener('click', function (e) {
      if (e.target && e.target.tagName === 'A') setOpen(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && open) setOpen(false);
    });

    document.body.appendChild(scrim);
    document.body.appendChild(panel);
    document.body.appendChild(btn);
    // Reserves the strip the fixed button occupies, so hero names and
    // headers don't run underneath it.
    // Full-bleed photo heroes let the button sit over the image; everything
    // else reserves a strip so the button doesn't land on the couple's names.
    if (!CFG.navOverHero) document.body.classList.add('mp-has-mnav');
  }

  /* ==========================================================================
     THINGS TO DO
     ==========================================================================
     Every template now carries a #things-to-do section. It used to be appended
     as an item inside the FAQ accordion, which meant the toggle appeared to do
     nothing and the content couldn't be reached from the menu.
  ========================================================================== */
  /* Optional sections are off by default, so they never appeared in a design
     mock and several inherited a class that carries no vertical padding of its
     own — Coastal Chic, Modern Minimal, Pressed Petals and Regal Boho. Switch
     one on and the copy sits flush against the section below it.

     :where() gives this zero specificity, so it fills a gap and never wins an
     argument: the six templates that do style their own section keep exactly
     what they have. Same reasoning as the RSVP field defaults above. */
  function ensureOptionalSectionSpacing() {
    if (document.getElementById('mp-optional-section-css')) return;
    var s = document.createElement('style');
    s.id = 'mp-optional-section-css';
    s.textContent =
      ':where(#things-to-do,#gallery){padding-top:3rem;padding-bottom:3rem}' +
      '@media(max-width:768px){' +
        ':where(#things-to-do,#gallery){padding-top:1.8rem;padding-bottom:1.8rem}' +
      '}';
    document.head.appendChild(s);
  }


  /* ── COUPLE NAMES MUST NEVER BE CLIPPED ─────────────────────────────────────
     Four templates set the hero name at a viewport-scaled size with
     white-space:nowrap (Pressed Petals, Coastal Chic, Golden Hour, Sage and
     Still). Because the size scales with the viewport AND wrapping is
     forbidden, whether the name fits depends only on HOW MANY CHARACTERS it
     has, not on the screen. Every design's sample name fits at every width;
     a longer real name overflows at every width. That is why this never showed
     up in a mock and why it is not a responsive bug.

     Fixing it per template would mean re-tuning four different hero designs
     blind. This measures instead: the name is compared against the box it sits
     in, and ONLY if it actually overflows is anything changed. A name that
     fits is left completely alone, so the designs are untouched in the normal
     case.

     Order matters. A modest shrink keeps a one-line design on one line, which
     is what the designs intend; wrapping is only allowed once shrinking alone
     stops being enough, and clipping is never allowed at all. */
  var MP_FIT_MIN     = 0.45;  /* never below 45% of the designed size */
  var MP_FIT_WRAP_AT = 0.65;  /* allow wrapping once past this reduction */

  function _fitHost(el) {
    /* The box the name must stay inside. For an absolutely positioned name the
       containing block is the offsetParent; for a name in normal flow it is the
       parent, which for a grid item is its cell. Using offsetParent for both
       was wrong: a grid item's offsetParent is the whole grid, so a name
       overflowing its COLUMN measured as fitting. */
    var host;
    try {
      var pos = getComputedStyle(el).position;
      host = (pos === 'absolute' || pos === 'fixed')
        ? (el.offsetParent || el.parentElement)
        : el.parentElement;
    } catch (e) { host = el.parentElement; }
    if (!host || host === document.body) host = el.parentElement || host;
    return host;
  }

  /* Templates that split the names across their own line elements are telling
     us how many lines the design has. Sage and Still writes
     <span class="line">Monika1</span><span class="line">&amp; Manish</span>,
     so each span is meant to be ONE line. On a narrow column "& Manish" wrapped
     to two, making three lines where the design has two: the names never left
     their box, so a box-overflow test alone reported everything as fine while
     the photo beside them was pushed off screen. */
  function _lineWraps(el) {
    try {
      var lines = el.querySelectorAll ? el.querySelectorAll('.line') : null;
      if (!lines || !lines.length) return false;
      var cs = getComputedStyle(el);
      var lh = parseFloat(cs.lineHeight);
      if (!lh || isNaN(lh)) lh = (parseFloat(cs.fontSize) || 0) * 1.2;
      if (!lh) return false;
      for (var i = 0; i < lines.length; i++) {
        var r = lines[i].getBoundingClientRect();
        if (r.height > lh * 1.45) return true;   /* this span took 2+ lines */
      }
    } catch (e) {}
    return false;
  }

  function _nameOverflows(el, host) {
    try {
      var b = el.getBoundingClientRect(), h = host.getBoundingClientRect();
      if (!b.width || !h.width) return false;
      /* scrollWidth catches a nowrap line inside a clipped box; the rect
         comparison catches a name spilling out of an overlay or a hero it is
         positioned against, which scrollWidth alone cannot see. */
      if (el.scrollWidth > el.clientWidth + 1) return true;
      if (_lineWraps(el)) return true;
      return (b.right > h.right + 1) || (b.left < h.left - 1) || (b.bottom > h.bottom + 1);
    } catch (e) { return false; }
  }

  function fitOneName(el) {
    /* A design that sizes its own names against its layout is left to it
       (Sage & Still: against the photo's edge - data-mp-own-fit). */
    if (el && el.closest && el.closest('[data-mp-own-fit]')) return;
    if (!el) return;
    var host = _fitHost(el);
    if (!host) return;
    /* Start from the template's own values every time, so repeated runs are
       idempotent and a window that grows back gets the full size back. */
    el.style.removeProperty('font-size');
    el.style.removeProperty('white-space');
    el.style.removeProperty('overflow-wrap');
    if (_namesScale !== 1 && _isNamesEl(el)) el.style.fontSize = ((parseFloat(getComputedStyle(el).fontSize) || 0) * _namesScale).toFixed(2) + 'px';   // Couple Names size
    if (!_nameOverflows(el, host)) return;

    var base = parseFloat(getComputedStyle(el).fontSize) || 0;
    if (!base) return;

    var scale = 1, wrapped = false;
    for (var i = 0; i < 24 && scale > MP_FIT_MIN; i++) {
      scale -= 0.05;
      if (!wrapped && scale <= MP_FIT_WRAP_AT) {
        el.style.whiteSpace  = 'normal';
        el.style.overflowWrap = 'break-word';
        wrapped = true;
      }
      el.style.fontSize = (base * scale).toFixed(2) + 'px';
      if (!_nameOverflows(el, host)) return;
    }
    /* Floor reached and still tight. Wrapped and small beats clipped. */
    el.style.whiteSpace   = 'normal';
    el.style.overflowWrap = 'break-word';
  }

  function fitCoupleNames() {
    /* 'storyNames' for Regal Boho, whose hero is a full-bleed photograph with
       no names over it - heroNamesId is null there, correctly, but the couple's
       names still appear, as the Our Story <h1> at clamp(2.2rem,13vw,4.5rem).
       A vw clamp tracks the viewport, not the length of the name, so a long one
       ran off the page with nothing measuring it. It was the only template with
       no fittable element at all. */
    var ids = [CFG.heroNamesId, 'heroCoupleNames', 'heroNames', 'heroInitialsWrap',
               'storyNames', 'footerNames', 'footerCouple', 'menuCoupleName'];
    var seen = {};
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i];
      if (!id || seen[id]) continue;
      seen[id] = 1;
      var el = document.getElementById(id);
      if (el) { try { fitOneName(el); } catch (e) {} }
    }
  }

  var _nameFitBound = false;
  function scheduleNameFit() {
    var run = function () { try { fitCoupleNames(); } catch (e) {} };
    /* Two frames: one for the write to land, one for layout to settle. */
    if (window.requestAnimationFrame) {
      requestAnimationFrame(function () { requestAnimationFrame(run); });
    } else { setTimeout(run, 0); }
    /* The script faces load late and change the metrics completely. Measuring
       before they arrive measures the fallback face and gets the wrong answer,
       which is the same trap the stationery editor hit with its font binding. */
    try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(run); } catch (e) {}
    setTimeout(run, 400);
    if (!_nameFitBound) {
      _nameFitBound = true;
      var t = null;
      window.addEventListener('resize', function () {
        clearTimeout(t); t = setTimeout(run, 150);
      });
      /* The carousel thumbnails are iframes the editor RESIZES after they have
         loaded - it sets the render width and then scales them down - and a
         resize of the iframe element does not always reach a window listener
         inside it before the timers above have all fired. The name was measured
         against whatever width the frame happened to have at hydrate and never
         measured again, so a long one stayed clipped in the thumbnail while the
         preview shrank it correctly.

         Watching the element settles it without needing to know which resize
         path a given surface takes: whenever the box the name has to fit inside
         changes size, measure again. */
      try {
        if (window.ResizeObserver) {
          var ro = new ResizeObserver(function () {
            clearTimeout(t); t = setTimeout(run, 100);
          });
          if (document.documentElement) ro.observe(document.documentElement);
          if (document.body) ro.observe(document.body);
        }
      } catch (e) {}
    }
  }

  function hydrateThingsToDo(d) {
    ensureOptionalSectionSpacing();
    var section = document.getElementById('things-to-do');
    if (!section) return;
    var menu = d.menu_config || {};
    var body = document.getElementById('thingsToDoText');
    var content = d.things_to_do && String(d.things_to_do).trim();
    // Emptied on purpose: clear the sample sitting in the markup rather than
    // leaving it on screen.
    if (body && d.things_to_do !== undefined && d.things_to_do !== null && !content) {
      body.innerHTML = '';
    }

    section.style.display = menu.things_to_do ? '' : 'none';
    if (!menu.things_to_do) return;

    if (body && content) body.innerHTML = d.things_to_do;
    else if (body) window.MP_SHOWING_PLACEHOLDERS = true;
  }

  /* ==========================================================================
     REGISTRY PREVIEW
     ==========================================================================
     Templates that show a few product cards above the "View Our Registry"
     button fill them with stock photos. The backend already exposes the real
     items at /public/registry/by-slug/{slug}, so pull the first few and show
     those instead — a genuine preview that the button then opens in full.

     Fails quietly: if the registry is unpublished, password-gated, empty or
     unreachable, the template's own placeholder cards stay exactly as they are.
  ========================================================================== */
  /* The gift grid, built where the design has not got one.

     Only Modern Minimal ships #registryGrid in its markup, so on the other nine
     the Include preview switch had nowhere to put anything and was hidden. The
     section itself exists everywhere though - heading, the couple's words, the
     button - so the grid can be added under the copy and styled by the rules
     injectPreviewStyles already provides. One place to do it beats nine
     templates each growing their own markup and drifting apart.

     Built empty. The cards are cloned from it by the caller, which is what
     happens on Modern Minimal too, so both paths render identically. */
  /* The registry SECTION, not the clickable title inside it.

     SECTION_ANCHORS.registry tries 'registry-section' first, and on four
     designs that id is on an <a> nested inside the band it sits in - Vintage
     Love Story and Regal Boho put it inside <section class="registry-wrap">,
     Whimsical Romance inside a wrapper div. Inserting the preview band next to
     that link puts it INSIDE the registry section, which is the one layout the
     band exists to avoid: the four cards land in the middle of the design's own
     artwork. Climb off an inline element onto the block that contains it, which
     is the section on all four and is already the section on the other six. */
  function _regSection() {
    try {
      var sec = null, ids = SECTION_ANCHORS.registry || [];
      for (var i = 0; i < ids.length && !sec; i++) sec = document.getElementById(ids[i]);
      if (!sec) return null;
      /* Bounded, and by SHAPE rather than by a list of class names: a template
         that nests its link one level deeper needs no entry here. Stops at the
         first block-level ancestor, so it can never climb past the section into
         <body> and hand back the whole page. */
      for (var hop = 0; hop < 3; hop++) {
        var p = sec.parentElement;
        if (!p || p === document.body || p === document.documentElement) break;
        var disp = '';
        try { disp = getComputedStyle(sec).display; } catch (e) {}
        /* An <a> with no computed style available (jsdom, or a frame mid-load)
           is still a link, and a link is never the band. */
        var inline = sec.tagName === 'A' || disp === 'inline' || disp === 'inline-block' ||
                     disp === 'inline-flex' || disp === 'contents';
        if (!inline) break;
        sec = p;
      }
      return sec;
    } catch (e) { return null; }
  }

  /* The first painted background at or above this element. A section whose
     colour sits on an inner wrapper, or whose art is a background-image, has a
     transparent background-color of its own, and copying that gives the band
     the page instead of the section. */
  function _paintUnder(el) {
    try {
      for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
        var c = getComputedStyle(n).backgroundColor;
        if (c && !/^(transparent|rgba\(0,\s*0,\s*0,\s*0\))$/i.test(c)) return c;
      }
    } catch (e) {}
    return '';
  }

  function ensureRegistryGrid(cardCount) {
    var grid = document.getElementById('registryGrid');
    if (grid) {
      /* A template that ships its OWN grid still has it INSIDE the registry
         section, above the View Our Registry button - so on that one template
         the gifts came before the button and every other one showed them
         after. Same treatment for all ten: lift it into the band below the
         section. Its own card styling comes with it; only the position moves. */
      _liftRegistryGrid(grid);
      return grid;
    }
    try {
      var sec = _regSection();
      if (!sec) return null;

      /* BESIDE the registry section, not inside it.

         Injecting four cards into the section made that section far taller, and
         a design whose decoration is anchored to its own box came apart:
         Heirloom Bloom's corner flourishes are positioned against the section,
         so they slid down into the middle of the gifts, and Sage & Still's
         background image stretched to the new height. The section itself is
         finished artwork - copy, then the View Our Registry button - and the
         preview is an ADDITION to it, so it belongs after it as its own band.
         Nothing in the section moves. */
      grid = document.createElement('div');
      grid.id = 'registryGrid';
      grid.setAttribute('data-mp-built', '1');
      var want = Math.max(1, cardCount || 1);
      for (var c = 0; c < want; c++) {
        var card = document.createElement('div');
        card.className = 'registry-card';
        /* A placeholder, marked as one. The <img> has no src in the editor, so
           it rendered as a blank gap, and the button inherited the browser's
           link blue rather than anything from the design. */
        card.className = 'registry-card mp-reg-placeholder';
        card.innerHTML = '<div class="mp-reg-thumb"></div>' +
          '<div class="registry-card-name">Gift ' + (c + 1) + '</div>' +
          /* An ANCHOR, not a span. MP-922. renderPreviewCard finds the button
             with card.querySelector('a') and hangs the registry url on it - so
             a span was never found, never given an href, and clicking it did
             nothing. Every gift in the grid this function builds had a dead
             button. */
          '<a class="registry-buy-btn" href="#">Purchase This Item</a>';
        grid.appendChild(card);
      }
      /* Its own band, carrying the section's background colour so the seam does
         not read as a different page. The band is what gets inserted; the grid
         lives inside it, so the notice and the grid styling are unaffected. */
      var band = document.createElement('div');
      band.id = 'mp-reg-band';
      band.setAttribute('data-mp-reg-band', '1');
      band.appendChild(grid);
      if (sec.parentNode) sec.parentNode.insertBefore(band, sec.nextSibling);
      else sec.appendChild(band);
      /* The band follows the section it belongs to: a registry switched off in
         Design hides the section, and a stray row of gifts under a hidden
         section would be worse than no preview at all. */
      _syncRegistryBand(sec, band);
      return grid;
    } catch (e) { return null; }
  }

  /* Moves a grid the TEMPLATE shipped out of the registry section and into the
     band below it, so every design orders the section the same way: copy, then
     the button, then the gifts. Idempotent - once it is in the band there is
     nothing left to move. */
  function _liftRegistryGrid(grid) {
    try {
      if (!grid || !grid.parentNode) return;
      var band = document.getElementById('mp-reg-band');
      if (band && band.contains(grid)) return;
      var sec = _regSection();
      if (!sec || !sec.contains(grid) || !sec.parentNode) return;
      if (!band) {
        band = document.createElement('div');
        band.id = 'mp-reg-band';
        band.setAttribute('data-mp-reg-band', '1');
        sec.parentNode.insertBefore(band, sec.nextSibling);
      }
      band.appendChild(grid);
      _syncRegistryBand(sec, band);
    } catch (e) {}
  }

  /* Keeps the added band in step with the section above it - hidden when the
     section is hidden, and wearing its background so the two read as one. */
  function _syncRegistryBand(sec, band) {
    try {
      /* Called with nothing on later hydrates: ensureRegistryGrid returns early
         once the grid exists, so without this the band would keep the display
         it had when it was built and a registry switched off in Design would
         leave its gifts behind. */
      if (!band) band = document.getElementById('mp-reg-band');
      if (!sec) sec = _regSection();
      if (!sec || !band) return;
      var cs = getComputedStyle(sec);
      var hidden = (sec.style && sec.style.display === 'none');
      band.style.display = hidden ? 'none' : '';
      /* MP-931. While the gifts are showing, the seam between the section and
         its band is tightened. Both kept their full spacing - the design's
         bottom padding (up to 5rem) on top of the band's own - so the gifts sat
         64-98px below the button, and the same with no text at all. The class
         is only on while the band is visible: a section with no gift preview
         keeps the padding its design gave it. */
      try { sec.classList.toggle('mp-reg-has-band', !hidden); } catch (e) {}
      /* The nearest ancestor-or-self that actually PAINTS something, not
         whatever the section's own background-color happens to be.

         Sage & Still's registry is a full-bleed photograph set as a
         background-IMAGE, so its background-color is transparent and the band
         copied nothing - gifts on bare page. Walking up finds the colour the
         section is really sitting on, which is what the band should wear.
         Deliberately NOT copying the image itself: repeating a full-bleed
         flower behind four cards is worse than the plain ground under it. */
      band.style.background = _paintUnder(sec) || '';
      /* MP-357 / MP-910. The gift names and counts are lettered in the colour the
         site's registry text uses - Text, or on Vintage Love Story's dark band
         its cream - so they follow the Colours panel and match the registry
         page. They took a fixed near-black from the page, which no setting
         reached. */
      try {
        var _bv = TEMPLATE_COLOR_VARS[TID] || TEMPLATE_COLOR_VARS.pressedpetals;
        var _bInk = TID === 'vintagelovestory' ? _bv.bg : _bv.ink;
        if (_bInk && typeof _bInk === 'string') band.style.color = 'var(' + _bInk + ')';
      } catch (e) {}
      band.style.paddingLeft = cs.paddingLeft || '';
      band.style.paddingRight = cs.paddingRight || '';
      /* A rule the design draws under the registry belongs under the BAND now.

         Black Tie ends its registry with border-bottom:2px solid black,
         because Registry and RSVP share a background and need separating. With
         the band inserted after the section that rule fell between the copy and
         its own gifts - the black line - and RSVP lost the separator it was
         drawn for. Moved rather than duplicated, and read once so re-running
         this cannot lose it. */
      if (!sec.hasAttribute('data-mp-reg-bb')) {
        var _w = parseFloat(cs.borderBottomWidth) || 0;
        sec.setAttribute('data-mp-reg-bb',
          (_w > 0 && cs.borderBottomStyle && cs.borderBottomStyle !== 'none')
            ? cs.borderBottomWidth + ' ' + cs.borderBottomStyle + ' ' + cs.borderBottomColor
            : '');
      }
      var _bb = sec.getAttribute('data-mp-reg-bb');
      if (_bb && !hidden) { band.style.borderBottom = _bb; sec.style.borderBottom = '0'; }
      else { band.style.borderBottom = ''; sec.style.borderBottom = ''; }
      /* Vertical padding on the BAND, not margins on the grid inside it.

         The grid carried margin:1.6rem auto 2rem, and a margin collapses
         straight through a parent that has no padding or border of its own - so
         both margins escaped the band entirely. That is what put a white strip
         between the section and the gifts, and left the last row of buttons
         sitting on the bottom edge with the background stopping dead behind
         them. Padding cannot collapse, so the band keeps its own height. */
      band.style.paddingTop = 'calc(1.6rem + 1px)';
      band.style.paddingBottom = '2.6rem';
      /* One pixel of overlap, which is what the white line actually was.

         The preview and the thumbnails render in an iframe that the editor
         scales with a CSS transform, so the boundary between the section and
         the band lands on a fractional device pixel and the browser leaves a
         hairline of whatever is behind them. Three passes went into making the
         two colours match; they already matched. Colour was never the problem,
         which is why matching it harder never helped.

         Overlapping removes the seam whatever the cause - there is no longer a
         boundary for it to appear on. The pixel is taken back out of the top
         padding above, and it lands inside the section's own bottom padding,
         which is 4.5rem of solid colour on the templates that showed this. */
      band.style.marginTop = '-1px';
      /* The band's own ink, chosen against the band's own background.

         The band is a bare div appended after the section, so it inherited the
         page's text colour rather than the section's. On a dark registry -
         Vintage Love Story's is #513229 - the gift names and anything drawn in
         currentColor came out near-black on brown. Nothing here is hardcoded
         per template: the same luminance comparison the RSVP banner uses picks
         whichever of white or ink reads on the colour the band ended up with. */
      /* MP-357 / MP-910. The colour the site's registry text uses FIRST - Text on
         a light band, Vintage Love Story's cream on its dark one - so the gifts'
         names, prices and counts follow the Colours panel (and match the
         registry page, which does). White-or-ink by contrast stays as the
         fallback, for a couple whose Text colour would not read on the band. */
      try {
        var _bandBg = effectiveBackground(band);
        var _white = { r: 255, g: 255, b: 255 }, _ink = { r: 26, g: 26, b: 26 };
        var _fallback = (contrastRatio(_white, _bandBg) >= contrastRatio(_ink, _bandBg)) ? '#ffffff' : '#1a1a1a';
        var _bv = TEMPLATE_COLOR_VARS[TID] || TEMPLATE_COLOR_VARS.pressedpetals;
        var _bInk = TID === 'vintagelovestory' ? _bv.bg : _bv.ink;
        if (Array.isArray(_bInk)) _bInk = _bInk[0];
        var _chosen = _fallback;
        if (_bInk) {
          band.style.color = 'var(' + _bInk + ')';
          var _m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(getComputedStyle(band).color || '');
          if (_m && contrastRatio({ r: +_m[1], g: +_m[2], b: +_m[3] }, _bandBg) >= 3) _chosen = 'var(' + _bInk + ')';
        }
        band.style.color = _chosen;
      } catch (e) {}
      /* Says what the band actually resolved to, in the preview only.

         The white strip on Pressed Petals and Heirloom Bloom has now survived
         two fixes, and nothing in either template's source explains it - both
         resolve to a real section with a solid background colour. Asking for a
         DevTools reading inside the preview iframe has not worked twice, so
         the page reports it itself. Everything a diagnosis needs, on one line,
         in a console the owner is already reading. */
      if (_isPreview) {
        try {
          console.log('[mp-reg-band]', {
            sec: sec.tagName + '#' + (sec.id || ''),
            parent: sec.parentElement
              ? sec.parentElement.tagName + '.' + (sec.parentElement.className || '') : null,
            bandInsideSec: sec.contains(band),
            prev: band.previousElementSibling
              ? band.previousElementSibling.tagName + '#' + (band.previousElementSibling.id || '') : null,
            secBg: cs.backgroundColor,
            secBgImage: (cs.backgroundImage || '').slice(0, 40),
            secMarginBottom: cs.marginBottom,
            secPaddingBottom: cs.paddingBottom,
            bandBg: band.style.background,
            bandBorderBottom: band.style.borderBottom || '(none)',
            hidden: hidden,
          });
        } catch (e) {}
      }
    } catch (e) {}
  }

  function hydrateRegistryPreview(d) {
    /* NOT built yet. A grid this code creates is empty until the gifts arrive,
       and they are fetched live - so in the editor preview a built grid sat
       there as one blank card with a "Purchase this Item" link under it. It is
       created further down, once there is something to put in it. */
    var grid = document.getElementById('registryGrid');
    /* Here, not only in ensureRegistryGrid: that function returns early when a
       grid already exists, which is exactly and only the case this lift is for.
       Modern Minimal ships its own grid, so the lift sat in a branch that never
       ran for the one template that needed it. */
    if (grid) _liftRegistryGrid(grid);
    /* Here too, not only inside applyRegistry. That runs when gifts arrive, so
       a preview sitting on placeholder cards - no slug yet, or a gated registry
       - never got the design's button and kept the accent fallback: accent ink
       on no background, which on a card the same tone reads as invisible. */
    styleRegistryCtas();
    _syncRegistryBand();
    if (!grid && _flagOff(d, 'registry_preview', 'registry-preview')) return;

    /* In the EDITOR, build the grid with placeholder cards. The real gifts come
       from a live fetch that is skipped here, so a design without its own grid
       showed nothing at all while Modern Minimal - which ships sample cards -
       showed a preview. The couple switched template and the same switch
       appeared to stop working. */
    /* The couple's real gifts, in the editor too.

       The slug is in the payload, so the same fetch the live site makes works
       here - the preview showed placeholder cards only because this code was
       reading the slug off the URL, which the editor's iframe has not got.
       Placeholders remain the fallback for a record with no slug yet. */
    if (!grid && _isPreview && !_flagOff(d, 'registry_preview', 'registry-preview')) {
      /* Four, always. With a slug this built ONE card and relied on the gift
         fetch to clone it up - so a registry that returns nothing, is gated, or
         is still loading showed a single lonely tile where every template that
         ships its own markup showed a row of four. applyRegistry hides the
         cards it has no gift for, so building four costs nothing when there
         are fewer. */
      grid = ensureRegistryGrid(4);
      if (!grid) return;
    }

    /* The couple asked for a link only. Take the sample tiles down and leave the
       section as its heading, their words and the button - the same shape a
       couple with no gifts gets. Undefined means the choice was never made,
       which is everyone created before the setting existed, so the gifts show.

       BEFORE the _isPreview return, not after. The gifts themselves are fetched
       live and so are skipped in the editor, but the template ships sample tiles
       in its markup: bailing out first left those on screen, so the toggle did
       nothing in the preview and the couple saw gifts they had just turned off. */
    var tiles = grid ? grid.querySelectorAll('.registry-card') : [];
    if (_flagOff(d, 'registry_preview', 'registry-preview')) {
      for (var k = 0; k < tiles.length; k++) tiles[k].style.display = 'none';
      return;
    }
    /* Put them back. Switching the toggle off set display:none inline and
       nothing ever cleared it, so switching it on again did nothing at all -
       the couple turned the preview on and the section stayed empty. */
    for (var u = 0; u < tiles.length; u++) tiles[u].style.display = '';

    /* No _isPreview bail-out. The slug comes from the payload, so the editor can
       fetch the same gifts the live site does; without one there is nothing to
       ask for and the placeholder cards stand. */
    var slug = window._weddingSlug || _liveSlug || (d && d.slug) || '';
    if (!slug) return;

    /* Now build it, if the design has none of its own - we are about to fetch
       real gifts to fill it. */
    grid = grid || ensureRegistryGrid();
    if (!grid) return;
    var cards = grid.querySelectorAll('.registry-card');
    if (!cards.length) return;

    /* Named so the cached path can re-run it without a request. */
    var applyRegistry = function (reg) {
        if (!reg) return;
        /* The two gates. The server sends no items in either case, so there is
           nothing any amount of client work can render - the fix is a setting
           the couple owns. Tiles down, reason up, in the editor only. */
        if (reg.password_required || reg.not_published) {
          if (!_isPreview) return;
          for (var g = 0; g < cards.length; g++) cards[g].style.display = 'none';
          showRegistryNotice(grid, reg.password_required
            ? 'Gift preview unavailable \u2014 your registry is password protected. ' +
              'Remove the password to preview your gifts here, or turn this section off in Design.'
            : 'Gift preview unavailable \u2014 your registry isn\u2019t published yet. ' +
              'Publish it to preview your gifts here, or turn this section off in Design.');
          return;
        }
        clearRegistryNotice();
        styleRegistryCtas();
        // The API already returns items in the couple's arranged order
        // (sort_order). Take them as they come — filtering out image-less items
        // reordered the preview relative to the registry itself, which is why
        // it looked shuffled.
        /* Show more than the markup happens to provide.

           Each template ships a fixed handful of .registry-card placeholders -
           four in most - and the preview was capped at however many that was.
           A couple with twenty gifts had sixteen of them invisible, and on a
           phone the four sat in one long column, which is the least useful
           shape for browsing. Cloning a card up to REG_PREVIEW_MAX lets the
           section show a real selection without every template needing new
           markup. */
        /* ONE ROW, no more. This was 12, which stacked three or four rows of
           gifts into a section that only exists to say "we have a registry" -
           and then needed a link underneath to excuse itself. Four is the row
           every template's own markup ships, so the preview now ends where the
           design's row ends. The section's own button is the way through to the
           full registry. */
        var REG_PREVIEW_MAX = 4;
        var all = _regPreviewList(reg);
        /* No gifts: take the sample cards down and let the section be a heading,
           the couple's words and the link.

           It used to return here with the template's PLACEHOLDER cards still on
           screen, so a couple who had not added anything showed four stock gift
           tiles on their wedding site. That is also the "link only" shape, which
           is what a couple pointing guests at a shop elsewhere wants. */
        if (!all.length) {
          for (var z = 0; z < cards.length; z++) cards[z].style.display = 'none';
          return;
        }

        var want = Math.min(all.length, REG_PREVIEW_MAX);
        var grid0 = cards[0];
        for (var n = cards.length; n < want; n++) {
          var clone = grid0.cloneNode(true);
          clone.setAttribute('data-mp-reg-clone', '1');
          grid0.parentNode.appendChild(clone);
        }
        cards = grid.querySelectorAll('.registry-card');
        /* MP-1117. The first four, exactly as the registry page lists them.
           MP-1000 moved bought gifts and closed funds to the end, which made the
           preview disagree with the page it links to. They now keep their place,
           faded and marked (renderPreviewCard), as on the registry page. */
        var items = all.slice(0, want);

        var registryUrl = '/' + encodeURIComponent(slug) + '/registry';
        injectPreviewStyles();

        for (var i = 0; i < cards.length; i++) {
          if (i >= items.length) { cards[i].style.display = 'none'; continue; }
          renderPreviewCard(cards[i], items[i], registryUrl);
        }
        _evenGiftButtons();

        /* Beyond the cap, point at the registry itself rather than pretending
           this is all of it. */
        /* No "see all gifts" link. It pointed at the registry, which is exactly
           where the section's own button already goes - two links, one
           destination, directly under each other. */
    };

    /* Cached: re-apply, no request. Covers the toggle-off-and-on path, where
       the tiles above have just been restored and still need filling. */
    if (_regCacheSlug === slug && _regCache) { applyRegistry(_regCache); return; }
    /* Already asking for this same slug - the next keystroke must not queue a
       second request behind the first. */
    if (_regInFlight === slug) return;
    _regInFlight = slug;

    fetch(API + '/public/registry/by-slug/' + encodeURIComponent(slug))
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (reg) {
        _regInFlight = null;
        _regCacheSlug = slug;
        _regCache = reg;
        applyRegistry(reg);
      })
      .catch(function () { _regInFlight = null; /* placeholder cards stand */ });
  }

  function fmtMoney(cents) {
    var n = Number(cents || 0) / 100;
    try {
      return n.toLocaleString('en-US', {
        style: 'currency', currency: 'USD',
        minimumFractionDigits: n % 1 === 0 ? 0 : 2,
        maximumFractionDigits: 2
      });
    } catch (e) { return '$' + n.toFixed(0); }
  }

  /* Why the gift preview is empty, said out loud - EDITOR ONLY.

     A password-protected or unpublished registry returns metadata with no
     items at all, so there is nothing to render and the sample tiles used to
     stand there unexplained. To the couple that reads as a broken preview, and
     the real cause is a setting they own and can change. The live site is
     untouched: guests still meet the normal password gate. */
  function showRegistryNotice(grid, msg) {
    if (!grid) return;
    injectPreviewStyles();
    var box = document.getElementById('mp-reg-notice');
    if (!box) {
      box = document.createElement('div');
      box.id = 'mp-reg-notice';
      box.className = 'mp-reg-notice';
      if (grid.parentNode) grid.parentNode.insertBefore(box, grid.nextSibling);
      else return;
    }
    box.textContent = msg;
    box.style.display = '';
  }

  /* Taken down whenever gifts do arrive, so unlocking the registry and coming
     back does not leave the couple reading a stale warning under real tiles. */
  function clearRegistryNotice() {
    var box = document.getElementById('mp-reg-notice');
    if (box) box.style.display = 'none';
  }

  function injectPreviewStyles() {
    if (document.getElementById('mp-regprev-css')) return;
    var st = document.createElement('style');
    st.id = 'mp-regprev-css';
    /* The design's own accent, not the browser's idea of a link. currentColor
       gave every template the same grey-on-whatever pill, which is why these
       buttons read as bolted on rather than part of the page. */
    var _cv = TEMPLATE_COLOR_VARS[TID] || {};
    var _btnInk = _cv.accent ? 'var(' + _cv.accent + ')' : 'currentColor';
    // Inherits each template's own card styling; these only add the parts the
    // templates have no markup for.
    st.textContent =
      '.registry-card{position:relative}' +
      /* Geometry and colour taken from the registry page itself, so the two
         are the same badge rather than two attempts at one. It was a red
         heart character at 26px; the registry draws an SVG at 28px in
         #A9BDC4, which is the only place that colour comes from. */
      '.mp-reg-badge{position:absolute;top:10px;right:10px;z-index:4;' +
        'width:28px;height:28px;border-radius:50%;display:flex;align-items:center;' +
        'justify-content:center;background:rgba(255,255,255,0.95);' +
        'box-shadow:0 1px 4px rgba(0,0,0,0.14);line-height:1}' +
      '.mp-reg-badge svg{display:block}' +
      '.mp-reg-price{font-size:0.86rem;opacity:0.85;margin-top:2px}' +
      '.mp-reg-meta{font-size:0.72rem;opacity:0.65;margin-top:2px}' +
      /* Deliberately quiet and unstyled-looking: this is a note to the couple
         about a setting, not part of their design. Inherits the section's own
         text colour so it reads as page furniture on all ten templates. */
      '.mp-reg-notice{margin:14px auto 0;max-width:34em;text-align:center;' +
        'font-size:0.9rem;line-height:1.5;opacity:0.75}' +
      '.mp-reg-gifted{opacity:0.55}' +
      /* Two columns on a phone. The templates lay this out for a desktop row,
         which on a narrow screen becomes one item per screenful - the least
         useful shape there is for browsing gifts. Two columns shows a real
         selection without shrinking the pictures to nothing. */
      '@media(max-width:640px){' +
        /* minmax(0,1fr): a 1fr track will not shrink below its content's minimum
   width, so a wide Purchase button pushed the second column off the edge. */
        '#registryGrid{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;' +
          'gap:0.9rem!important;align-items:start}' +
        '#registryGrid .registry-card{width:auto!important;max-width:none!important;min-width:0!important;' +
          'flex:none!important;margin:0!important}' +
      '}' +
      /* A grid the runtime built has none of the template's own card styling,
         so it gets a plain, neutral treatment that inherits the section's
         colours. Templates that ship their own grid are untouched. */
      /* margin-bottom, not 0: the row sat hard against the section's own
         "View our registry" button with nothing between them. Modern Minimal,
         which ships its own grid, already carries 2rem here - this brings the
         built grids into line with it. */
      '#registryGrid[data-mp-built]{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));' +
        'gap:1.2rem;max-width:720px;margin:1.6rem auto 2rem;align-items:start}' +
      /* Inside the band those margins are the band's padding's job - left here
         they would collapse out through it and reopen the white strip. */
      '#mp-reg-band > #registryGrid[data-mp-built]{margin-top:0;margin-bottom:0}' +
      /* MP-931: one even seam, about 32px, on every design. */
      '.mp-reg-has-band{padding-bottom:16px!important}' +
      '#mp-reg-band{padding-top:16px!important}' +
      '@media(max-width:900px){#registryGrid[data-mp-built]{grid-template-columns:repeat(2,minmax(0,1fr))}}' +
      /* MP-941. CENTRED, whatever the count. A four-column grid put two or three
         gifts against the left edge, and Modern Minimal's own grid (1fr
         columns, which a wide Purchase button can stretch) ran four tiles past
         its right edge. A wrapping row of equal tiles centres any number:
         four across on a desktop, two on a tablet. Phones keep the two-column
         grid above, which is already full width. */
      '@media(min-width:641px){#registryGrid{display:flex!important;flex-wrap:wrap;' +
        /* align-items:stretch - every card in a row as tall as the tallest, so
           each Purchase button (pushed down by margin-top:auto) lines up. The
           grid's own align-items, kept from before, stopped them stretching:
           a card with no "3 of 3 left" line had its button higher. */
        'justify-content:center;align-items:stretch!important;gap:1.2rem!important;grid-template-columns:none!important}' +
        /* height:auto, not the 100% the grid used: in a row, a card held at
           100% of an auto-height row is held at its OWN height and cannot be
           stretched to match the tallest - so the Purchase buttons, pushed to
           the bottom, sat at different heights. */
        '#registryGrid > .registry-card{box-sizing:border-box;min-width:0;height:auto!important;' +
        'flex:0 0 calc((100% - 3.6rem) / 4);max-width:calc((100% - 3.6rem) / 4)}}' +
      '@media(min-width:641px) and (max-width:900px){#registryGrid > .registry-card{' +
        'flex-basis:calc((100% - 1.2rem) / 2);max-width:calc((100% - 1.2rem) / 2)}}' +
      '#registryGrid[data-mp-built] .registry-card{display:flex;flex-direction:column;' +
        'align-items:center;text-align:center;gap:0.5rem;min-width:0}' +
      '#registryGrid[data-mp-built] .registry-card img{width:100%;aspect-ratio:1;' +
        'object-fit:cover;border-radius:6px;display:block}' +
      '#registryGrid[data-mp-built] .registry-card-name{font-size:0.9rem;line-height:1.3}' +
      /* currentColor throughout, so the card takes the section's own ink instead
         of the browser's link blue - the design's colours without knowing them. */
      /* Buttons on ONE line across the row. The cards were their natural
         height (align-items:start), so a gift whose name wrapped to two lines
         pushed its button lower than its neighbours' and the row read as
         ragged. Equal-height cards plus margin-top:auto on the button pins
         every CTA to the same baseline whatever the name above it does. */
      /* Any grid, not only a built one: a template shipping its own grid had
         cards at their natural height, so its buttons sat wherever the card
         above them ended rather than on one line. */
      '#registryGrid{align-items:stretch}' +
      '#registryGrid .registry-card{display:flex;flex-direction:column;height:100%}' +
      '#registryGrid .registry-buy-btn{margin-top:auto;align-self:center}' +
      /* !important on the button, and only the button.

         The sheet was reaching the live page all along - the measurement said
         so - but a template rule was outweighing it: Heirloom Bloom sets
         .registry-title at 2.6rem and the buy button was resolving to 41.6px
         in a flex box, which is the heading's styling, not a control's.

         Ten designs each have their own ideas about what an anchor inside a
         registry card looks like, and a specificity ladder against all of them
         is a race. These five properties are what make it a button rather than
         a line of text, so they are the ones that have to win. Everything else
         - colour, face, the card around it - is still the template's. */
      '#registryGrid[data-mp-built] .registry-buy-btn{display:inline-block!important;' +
      'font-size:0.75rem!important;line-height:1.4!important;' +
      /* text-transform:none - "Purchase This Item" as written on every design
         (it was forced to capitals here, which is why nine designs showed
         PURCHASE THIS ITEM and Modern Minimal, whose own grid skips this rule,
         did not). */
      'width:auto!important;text-transform:none!important;' +
        'letter-spacing:0.08em;text-decoration:none;max-width:100%;' +
        'color:' + _btnInk + ';border:1px solid ' + _btnInk + ';' +
        'border-radius:999px;padding:0.45rem 1rem}' +
      '#registryGrid[data-mp-built] .mp-reg-thumb{width:100%;aspect-ratio:1;border-radius:6px;' +
        'background:currentColor;opacity:0.12}' +
      '#registryGrid[data-mp-built] .mp-reg-placeholder{opacity:0.9}';
    document.head.appendChild(st);
  }

  /* The Purchase button, wearing the design's OWN section button.

     Every template already draws a "Book Now" on its accommodation and travel
     cards, styled to fit that design - Black Tie's is a black rectangle, Regal
     Boho's a bordered pill. The registry preview drew its own approximation
     from the accent colour, so it read as a visitor on the page. Rather than
     keep a table of ten button styles in here, copy the one the page is
     already showing: the class list below is only used to FIND that button,
     and everything visual comes off the live element. */
  var REG_CTA_SOURCES = [
    '.arch-card-btn', '.accom-card-cta', '.accom-btn', '.accom-cta',
    '.travel-cta', '.travel-btn', '.split-btn'
  ].join(',');

  /* A px length scaled by a factor, never below a floor. Returns '' for
     anything unparseable so the declaration is simply dropped rather than
     written as NaN. */
  function _scale(v, factor, floor) {
    var n = parseFloat(v);
    if (!isFinite(n) || n <= 0) return '';
    return Math.max(floor, Math.round(n * factor)) + 'px';
  }

  function styleRegistryCtas() {
    try {
      /* ANY registry grid, not only one this code built. Gating on
         data-mp-built meant the single template that ships its own grid kept a
         Purchase button styled by its own stylesheet - larger than the other
         nine, and untouched by the phone-width override below. */
      var grid = document.getElementById('registryGrid');
      if (!grid) return;
      var src = document.querySelector(REG_CTA_SOURCES);
      /* Not every design draws a Book Now. Vintage Love Story's travel cards
         are a name and an address and nothing else, so this returned here and
         the button kept the accent fallback - var(--ink3), which on that
         template is #513229, the same value as the registry's own background.
         Dark on dark, invisible.

         The View Our Registry button is the fallback: every design has one, it
         is styled by that design, and it sits directly above the gifts on the
         same colour - so it is the one button on the page guaranteed to read
         against the band. A SECOND query rather than another entry in
         REG_CTA_SOURCES: querySelector returns the first match in DOCUMENT
         order, not selector order, so a template whose registry markup precedes
         its travel cards would have taken this in preference to its own Book
         Now. */
      if (!src) src = document.querySelector('.registry-cta');
      if (!src) return;
      var cs = getComputedStyle(src);
      /* ORDER MATTERS, and getting it wrong is why the copied styling never
         showed. Both this sheet and injectPreviewStyles write a rule for
         #registryGrid[data-mp-built] .registry-buy-btn - identical selectors,
         identical specificity - so the LAST one in the document wins. This ran
         first and injectPreviewStyles appended after it, which meant the accent
         fallback quietly overrode every property copied off the design's own
         button. Forcing the fallback sheet into the head first, then appending
         ours, settles it whatever order the callers happen to run in. */
      injectPreviewStyles();
      var st = document.getElementById('mp-regcta-css');
      if (!st) {
        st = document.createElement('style');
        st.id = 'mp-regcta-css';
      }
      /* Appended every time, not only on creation: appendChild MOVES an
         existing node, so this sheet stays last even if something else adds a
         stylesheet later. */
      document.head.appendChild(st);
      /* Not width or margin: those belong to the card this button sits in, and
         copying them across dragged the accommodation card's layout with it. */
      /* Ink and its background travel TOGETHER or not at all.

         The design's button is often pale text meant to sit on a solid fill.
         Copying the colour while the fill fails to come across - a background
         painted with a shorthand, a gradient, an image - leaves pale ink on the
         card's own tone, which is the "same colour as the button" complaint:
         the label is there and unreadable. If there is no solid fill to copy,
         the label keeps whatever the card already gives it. */
      var _bg = cs.getPropertyValue('background-color') || '';
      var _solid = _bg && !/transparent/i.test(_bg) &&
                   !/rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*0\s*\)/.test(_bg);

      /* Not text-transform: the gift buttons read "Purchase This Item" as
         written on every design. Copying the design's case set them in
         capitals on nine templates and not on Modern Minimal - one button, two
         wordings. Font, colour, border and padding still come from the design. */
      var css = ['font-family', 'font-size', 'font-weight', 'font-style',
                 'letter-spacing', 'text-decoration-line',
                 'color', 'background-color', 'border-top-width',
                 'border-top-style', 'border-top-color', 'border-radius',
                 'padding-top', 'padding-right', 'padding-bottom', 'padding-left']
        .map(function (k) {
          if ((k === 'color' || k === 'background-color') && !_solid) return '';
          var v = cs.getPropertyValue(k);
          if (!v) return '';
          /* border-* are read from one edge and written to all four: these
             buttons are uniform, and a one-sided border would look broken. */
          if (k.indexOf('border-top-') === 0) k = 'border-' + k.slice(11);
          return k + ':' + v + ';';
        }).join('');
      /* With no solid fill to copy, the label must still be readable. The
         accent fallback set its own ink, which on a band the same tone reads as
         dark-on-dark - the "not readable" complaint, in every template whose
         button is an outline rather than a filled pill. `inherit` takes the
         band's own text colour, which is by definition the colour that design
         uses ON that background, so it cannot clash with it. */
      /* And the OUTLINE follows the text: the border was still copied from the
         design while the label took the band's own colour, so with a couple's
         colours the label read black inside a white ring. An outlined button is
         one colour, label and ring together. */
      /* MP-357 / MP-910. An outlined gift button is lettered in the colour the
         site's registry text uses - Text on a light registry band, and on
         Vintage Love Story's dark band its cream page colour - so it follows the
         Colours panel, as the registry page's buttons now do. "inherit" took the
         gift band's fixed near-black, which no colour setting reached. */
      var _vars = TEMPLATE_COLOR_VARS[TID] || TEMPLATE_COLOR_VARS.pressedpetals;
      var _inkVar = TID === 'vintagelovestory' ? _vars.bg : _vars.ink;
      var readable = _solid ? '' : 'color:' + (_inkVar ? 'var(' + _inkVar + ')' : 'inherit') +
        ';background-color:transparent;border-color:currentColor;';
      /* The layout, restated in THIS sheet rather than only in the fallback.

         The fallback is deliberately injected first so the copied colours win -
         which also means anything it says about layout can be overridden by a
         template's own rules loaded after it. Buttons drifted off a common
         baseline on the one template that ships its own registry CSS. These
         three are the whole pinning contract, so they belong in the sheet that
         is guaranteed to be last. */
      /* SPECIFICITY, not order - this is why five attempts at the colours made
         no difference. The fallback rule in injectPreviewStyles is written as
         #registryGrid[data-mp-built] .registry-buy-btn: one id, one attribute,
         one class = (1,2,0). This sheet was #registryGrid .registry-buy-btn =
         (1,1,0). Lower specificity loses however late it is loaded, so on every
         template whose grid this code builds, the accent fallback overrode each
         copied property - accent ink, a hairline border, no fill, which on a
         band of the same tone is the dark-on-dark that kept being reported.
         Matching both selectors makes this at least as specific either way. */
      var BTN = '#registryGrid[data-mp-built] .registry-buy-btn,' +
                '#registryGrid .registry-buy-btn';
      var rule = '#registryGrid{align-items:stretch}' +
                 '#registryGrid[data-mp-built] .registry-card,' +
                 '#registryGrid .registry-card{display:flex;flex-direction:column;height:100%}' +
                 BTN + '{margin-top:auto;align-self:center;' + css + readable +
                 /* The label centres inside the button, not just the button
                    inside the card. A wrapped two-line label sat left in a
                    button whose width came from the card. */
                 'display:flex;align-items:center;justify-content:center;' +
                 'text-align:center;max-width:100%}' +
        /* Smaller on a phone. The design's button is sized to sit alone under a
           hotel card; four of them in a two-column grid are far too heavy, and
           "Purchase this Item" wrapped to two lines inside a tall pill. Scaled
           DOWN from whatever the design gave rather than set to a fixed size,
           so a template with a small button does not get a larger one here.

           This lives in the copied sheet, not the fallback one: the fallback is
           deliberately loaded first so this wins, and a media query over there
           would lose to the rule above. */
        '@media(max-width:640px){' + BTN + '{' +
          'font-size:' + _scale(cs.fontSize, 0.82, 11) + ';' +
          'padding:' + _scale(cs.paddingTop, 0.7, 6) + ' ' +
            _scale(cs.paddingRight, 0.55, 8) + ';' +
          'line-height:1.25;letter-spacing:0.02em}}';
      if (st.textContent !== rule) st.textContent = rule;
    } catch (e) {}
  }

  /* Every gift button the same size - the tallest and the widest of them. A
     cash fund's "Contribute" fits on one line where "Purchase This Item" wraps
     to two, so its button came out shorter and narrower; and with the price,
     count and button pushed to the bottom together (MP-963), the shorter button
     dropped the fund's "Group gift" below the others' "3 of 3 left". Measured
     after the cards are drawn and again on resize, where the wrapping changes. */
  var _evenBound = false;
  function _evenGiftButtons() {
    try {
      var run = function () {
        var btns = Array.prototype.filter.call(document.querySelectorAll('#registryGrid .registry-buy-btn'),
          function (b) { return b.offsetParent !== null; });
        btns.forEach(function (b) { b.style.minHeight = ''; b.style.removeProperty('width'); b.style.removeProperty('min-width'); b.style.removeProperty('display'); });
        if (btns.length < 2) return;
        var h = 0, w = 0;
        btns.forEach(function (b) { var r = b.getBoundingClientRect(); h = Math.max(h, r.height); w = Math.max(w, r.width); });
        btns.forEach(function (b) {
          var card = b.parentElement ? b.parentElement.getBoundingClientRect().width : w;
          b.style.minHeight = h + 'px';
          b.style.setProperty('min-width', Math.min(w, card) + 'px', 'important');
          /* A flex box, so the text is centred vertically in the taller button:
             on a plain block (most designs) align-items does nothing and a
             one-line "Contribute" sat at the top of the two-line height. */
          var _disp = getComputedStyle(b).display;
          if (_disp.indexOf('flex') === -1) b.style.setProperty('display', _disp === 'inline-block' || _disp === 'inline' ? 'inline-flex' : 'flex', 'important');
          b.style.setProperty('justify-content', 'center', 'important');
          b.style.setProperty('align-items', 'center', 'important');
          b.style.setProperty('text-align', 'center', 'important');
        });
      };
      run();
      // Again once fonts have arrived: a different face wraps differently.
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(run, function () {});
      if (!_evenBound) {
        _evenBound = true;
        var t = null;
        window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(run, 150); });
      }
    } catch (e) {}
  }

  /* The gift-image rule, the same as the registry page's (live_registry.html,
     "shared snippet"): category art is not a product photo, wherever it came
     from - it arrives IN the product's own image field - so it counts as no
     image, and the gift shows a tinted "Photo coming soon" panel. The preview
     showed the art itself, so gifts the couple had moved off category art
     looked different here and on their registry. Keep both lists in step. */
  var REG_PRODUCT_IMAGES_LIVE = false;              // as the registry page
  var REG_CATEGORY_ART_IDS = [
    'a43c0295-4bb0-4ab7-836e-a26918d328df', 'af4432bc-ab7f-4dfb-a6c8-4295afdf77a4',
    '892b779d-e4aa-4ed3-89a5-cb94bb57c889', '7b0224d7-3278-4554-b136-20013b0625ee',
    '0828dfa8-cbbf-4752-822b-e6b79f50d13a', 'b99491dd-ec91-4146-b2a4-8cabe5bed519',
    'f3fbdcb8-01db-4723-b33f-2ccaea29b869', 'a78c3286-fd66-4cb4-a29a-0c654c179eec',
    '99a6f5c8-9b49-4576-829f-65a4de5fb796'
  ];
  var REG_PANEL_TINTS = {
    'kitchen': '#F3E9DD', 'dining': '#EFE6DA', 'appliances': '#E8E9EC',
    'bedding': '#EDE8EF', 'bath': '#E4EDEE', 'decor': '#F1EAE4', 'home decor': '#F1EAE4',
    'furniture': '#E9E6DF', 'outdoor & entertaining': '#E6EDE4',
    'luggage & travel': '#E5E8EE', 'tech': '#E8EAEE', 'experiences': '#EAEDE6', 'other': '#ECEAE6'
  };
  function _regIsCategoryArt(url) {
    var u = String(url || '');
    return !!u && REG_CATEGORY_ART_IDS.some(function (id) { return u.indexOf(id) !== -1; });
  }
  function _regPanelTint(category) {
    var one = Array.isArray(category) ? category[0] : category;
    var label = !one ? '' : typeof one === 'object' ? String(one.label || one.value || one.name || one.title || '') : String(one);
    return REG_PANEL_TINTS[label.trim().toLowerCase()] || '#ECEAE6';
  }
  /* The panel as an image, so each design's own image box keeps its size and shape. */
  function _regPanelSrc(category) {
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600">' +
      '<rect width="600" height="600" fill="' + _regPanelTint(category) + '"/>' +
      '<text x="300" y="306" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="30" ' +
      'letter-spacing="1" fill="#8A8580">Photo coming soon</text></svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  /* A cash fund, by the registry page's own rule: its type says Cash Fund, or
     it has a goal and no price. Only the second half was checked here, so a
     fund with no goal set (a charity donation, "any amount welcome") read as
     a gift and its button said "Purchase This Item". */
  var _REG_CASH_FUND_TYPE = '343960eb-ce49-45d6-89b5-0bbe43d877f6';
  function _regIsFund(it) {
    return !!it && !it._mpExp && (it.item_type_id === _REG_CASH_FUND_TYPE ||
      (Number(it.price_cents) === 0 && Number(it.goal_amount_cents) > 0));
  }
  /* MP-1117. Done, by the registry page's rule (isPurchased / expIsFunded): a
     gift with none left, a fund the couple has closed, an experience that is
     funded or completed. Only the first was checked, so a closed fund still
     read as open here and kept its Contribute button. */
  function _regIsDone(it) {
    if (!it) return false;
    if (it._mpExp) return /^(funded|completed)$/i.test(String(it.status || ''));
    if (_regIsFund(it)) return !!it.fund_closed;
    return it.quantity_remaining === 0;
  }
  /* The registry page lists gifts, funds and experiences as ONE list in the
     couple's order; the preview read gifts and funds only, so an experience
     the couple had placed near the top was missing here and the first four
     differed. Experiences join the list in the registry's shape: the cost as
     the price, Contribute as the button, the registry's own default photo.
     Same sort, same tie order (gifts before experiences on a shared number),
     and nothing marked hidden from guests. */
  var _REG_EXPERIENCE_BG = 'https://assets.softr-files.com/applications/98da9671-14f5-418f-b98a-6f8fb833401f/assets/5ee71dce-62f8-44be-9d0a-0ffa49a7e8c2.webp';
  function _regPreviewList(reg) {
    var list = [];
    (reg.items || []).forEach(function (it) { if (it && !it.hidden_from_guests) list.push(it); });
    (reg.experiences || []).forEach(function (e) {
      if (!e || e.hidden_from_guests) return;
      list.push({
        _mpExp: true, id: e.id, title: e.title, status: e.status,
        image_url: e.image_url || _REG_EXPERIENCE_BG,
        price_cents: Number(e.cost_cents) || 0,
        is_most_wanted: !!e.is_most_wanted, sort_order: e.sort_order
      });
    });
    var key = function (x) { return x.sort_order == null ? 9999 : Number(x.sort_order); };
    return list.map(function (x, i) { return [x, i]; })
      .sort(function (a, b) { return (key(a[0]) - key(b[0])) || (a[1] - b[1]); })
      .map(function (p) { return p[0]; });
  }

  function renderPreviewCard(card, it, registryUrl) {
    var img = card.querySelector('img');
    var _isFundCard = _regIsFund(it);
    /* A product's own photo - never category art; funds keep theirs, as on the
       registry page. With none, the registry's "Photo coming soon" panel. */
    var _own = (_isFundCard || it._mpExp) ? (it.image_url || '') : (it.image_url && !_regIsCategoryArt(it.image_url) ? it.image_url : '');
    var _shown = _own || (!_isFundCard ? _regPanelSrc(it.category) : '');
    /* The nine designs without their own registry markup get a grid this code
       builds, and its placeholder card carries a .mp-reg-thumb DIV rather than
       an <img> - so this lookup found nothing and the picture was the one field
       that never filled in. Name, price and button all use different selectors,
       which is why everything EXCEPT the image looked correct. Promote the
       thumb to a real image the first time a gift with a picture lands on it;
       idempotent, because the next pass finds the <img> and skips this. */
    if (!img && _shown) {
      var thumb = card.querySelector('.mp-reg-thumb');
      if (thumb && thumb.parentNode) {
        img = document.createElement('img');
        thumb.parentNode.replaceChild(img, thumb);
      }
    }
    var name = card.querySelector('.registry-card-name, .registry-item-name');
    /* The anchor if there is one, otherwise whatever the template ships as its
       button - upgraded in place. Ten designs write this markup themselves and
       nothing says it has to be an <a>; the one this file builds was a span
       until MP-922, and a template could do the same tomorrow. */
    var btn = card.querySelector('a');
    if (!btn) {
      var plain = card.querySelector('.registry-buy-btn, .registry-btn');
      if (plain) {
        btn = document.createElement('a');
        btn.className = plain.className;
        btn.textContent = plain.textContent;
        plain.parentNode.replaceChild(btn, plain);
      }
    }

    if (img) {
      if (_shown) {
        img.src = _shown; img.alt = _own ? (it.title || '') : 'Photo coming soon';
        img.style.display = ''; img.style.visibility = '';
      }
      else { img.style.visibility = 'hidden'; }   // keeps the card's shape
    }
    if (name) name.textContent = it.title || '';

    // Most-wanted heart, as on the registry page.
    var old = card.querySelector('.mp-reg-badge');
    if (old) old.remove();
    if (it.is_most_wanted) {
      var badge = document.createElement('span');
      badge.className = 'mp-reg-badge';
      badge.setAttribute('title', 'Most wanted');
      /* The registry's own mark: same path, same 17px box, same #A9BDC4. */
      badge.innerHTML =
        '<svg width="17" height="17" viewBox="0 0 24 24" fill="#A9BDC4" ' +
        'stroke="#A9BDC4" stroke-width="1.8" aria-hidden="true">' +
        '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 ' +
        '7.8l1.1 1L12 21l7.7-7.6 1.1-1a5.5 5.5 0 0 0 0-7.8z"/></svg>';
      card.insertBefore(badge, card.firstChild);
    }

    // Price, or the goal for a cash fund.
    var isFund = _regIsFund(it);
    var amount = isFund ? it.goal_amount_cents : it.price_cents;
    var priceEl = card.querySelector('.mp-reg-price');
    if (!priceEl && name) {
      priceEl = document.createElement('div');
      priceEl.className = 'mp-reg-price';
      name.parentNode.insertBefore(priceEl, name.nextSibling);
    }
    /* A fund's goal shows only when the couple chose "Show Goal to Guests",
       and otherwise the card says "Any amount welcome": both as the registry
       page has it, so a guest sees the same card in both places. */
    if (isFund && !(it.show_goal && Number(amount) > 0)) amount = 0;
    if (isFund && _regIsDone(it)) amount = 0;      // a closed fund shows no amount
    var _anyAmount = isFund && !amount && !_regIsDone(it);
    if (priceEl) {
      priceEl.textContent = amount ? fmtMoney(amount) + (isFund ? ' goal' : '')
        : (_anyAmount ? 'Any amount welcome' : '');
      priceEl.style.display = (amount || _anyAmount) ? '' : 'none';
    }

    // Group gift / remaining count, the way the registry page shows it.
    var metaEl = card.querySelector('.mp-reg-meta');
    if (!metaEl && priceEl) {
      metaEl = document.createElement('div');
      metaEl.className = 'mp-reg-meta';
      priceEl.parentNode.insertBefore(metaEl, priceEl.nextSibling);
    }
    if (metaEl) {
      var bits = [];
      if (it.is_group_gift) bits.push('Group gift');
      if (typeof it.quantity_remaining === 'number' &&
          it.quantity_remaining > 0 && it.quantity_requested > 1) {
        bits.push(it.quantity_remaining + ' of ' + it.quantity_requested + ' left');
      }
      metaEl.textContent = bits.join(' \u00b7 ');
      // Collapse when empty, so a card with no quantity line doesn't reserve
      // space for one.
      metaEl.style.display = bits.length ? '' : 'none';
    }

    if (btn) {
      // Always the couple's own registry page — that's where contributing
      // happens, not an external retailer.
      /* STRAIGHT TO THE GIFT. The button said "Purchase this Item" and landed
         on the whole list, so a guest had to find again the thing they had
         just clicked.

         A fragment rather than a query, so it costs the registry page nothing:
         it loads as it always did and opens the card afterwards. Falls back to
         the plain list for an item with no id, which is what a placeholder
         card has. */
      btn.setAttribute('href',
        it.id ? registryUrl + '#gift-' + encodeURIComponent(it.id) : registryUrl);
      btn.setAttribute('target', '_blank');
      btn.setAttribute('rel', 'noopener');
      var soldOut = _regIsDone(it);
      setTimeout(function () { try { _applyButtonColour(card); } catch (e) {} }, 0);   // Button Background on gift buttons
      /* MP-1000: a fully gifted item is faded, on every design. */
      card.style.opacity = soldOut ? '0.55' : '';
      if (soldOut) card.setAttribute('data-mp-gifted', '1'); else card.removeAttribute('data-mp-gifted');
      var _money = isFund || it._mpExp;
      btn.textContent = soldOut ? (_money ? 'Fully funded' : 'Fully gifted')
        : (_money ? 'Contribute' : 'Purchase This Item');
      /* MP-963. The price and "2 of 3 left" go to the bottom WITH the button, so
         they sit on one line across the row whatever the length of the gift's
         name above them. Only the button was pushed down, and the lines above
         it followed each name - a long name put its count lower than the
         neighbour's. The first of them that shows takes the push; the button
         then follows it at a fixed gap rather than sharing the free space. */
      try {
        var _first = [priceEl, metaEl].filter(function (el) { return el && el.style.display !== 'none'; })[0];
        if (_first) {
          _first.style.marginTop = 'auto';
          btn.style.setProperty('margin-top', '0.7rem', 'important');
        }
      } catch (e) {}
      card.classList.toggle('mp-reg-gifted', !!soldOut);
    }
  }

  /* ==========================================================================
     BRAND FOOTER
     ==========================================================================
     The MyPlanning.ai footer that sits below every couple's own footer. Lives
     here rather than in the ten templates so the links only have to be updated
     in one place when legal pages change.

     Links MUST be absolute. Wedding sites are served from weddings.myplanning.ai,
     where a relative "/about-us" would be caught by the /:slug rewrite in
     vercel.json and render the "page not found" screen.
  ========================================================================== */
  // Confirmed: the marketing site lives on the www subdomain.
  var BRAND_BASE = 'https://www.myplanning.ai';
  var BRAND_LOGO = 'https://assets.softr-files.com/applications/98da9671-14f5-418f-b98a-6f8fb833401f/assets/8815fd0e-bd66-4add-8c28-b9ec1e2509e3.png';

  // Labels and paths mirror the main-site footer block. "Your Privacy Choices"
  // is required by CCPA/CPRA and the Privacy and Cookie policies refer to it by
  // name, so the wording is fixed — don't shorten it.
  var BRAND_LINKS = [
    { label: 'About Us',                 href: '/about-us' },
    { label: 'Get In Touch',             href: '/get-in-touch' },
    { label: 'Terms of Use',             href: '/terms-of-use' },
    { label: 'Privacy & Cookie Policy',  href: '/privacy-policy' },
    { label: 'Your Privacy Choices',     href: '/privacy-choices' }
  ];

  // ── Colour maths ─────────────────────────────────────────────────────────
  // The footer takes its colours from the live page, so it tracks both the
  // template default AND anything the couple overrode in the editor (the
  // template writes those overrides onto the same CSS vars we read here).
  // Type stays brand — Instrument Serif + Open Sans — on every template.

  function parseColor(str) {
    if (!str) return null;
    str = String(str).trim();
    var m = str.match(/^#([0-9a-f]{3})$/i);
    if (m) {
      return {
        r: parseInt(m[1][0] + m[1][0], 16),
        g: parseInt(m[1][1] + m[1][1], 16),
        b: parseInt(m[1][2] + m[1][2], 16)
      };
    }
    m = str.match(/^#([0-9a-f]{6})([0-9a-f]{2})?$/i);
    if (m) {
      return {
        r: parseInt(m[1].slice(0, 2), 16),
        g: parseInt(m[1].slice(2, 4), 16),
        b: parseInt(m[1].slice(4, 6), 16)
      };
    }
    m = str.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
    if (m) return { r: +m[1], g: +m[2], b: +m[3] };
    return null;
  }

  function relLuminance(c) {
    var f = function (v) {
      v = v / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  }

  function contrastRatio(a, b) {
    var la = relLuminance(a), lb = relLuminance(b);
    var hi = Math.max(la, lb), lo = Math.min(la, lb);
    return (hi + 0.05) / (lo + 0.05);
  }

  function rgba(c, alpha) {
    return 'rgba(' + Math.round(c.r) + ',' + Math.round(c.g) + ',' + Math.round(c.b) + ',' + alpha + ')';
  }

  function cssVar(name, fallback) {
    if (!name) return fallback;
    try {
      var v = getComputedStyle(document.documentElement).getPropertyValue(name);
      v = (v || '').trim();
      return v || fallback;
    } catch (e) { return fallback; }
  }

  // Resolve the footer's ground + ink. `override` lets the Save the Date screen
  // pass colours directly, since no template stylesheet is applied there.
  function resolveFooterColors(override) {
    var vars = CFG.footerVars || {};

    /* The footer takes the site's theme colour — the ACCENT — on every
       template. footerVars used to name the tone per template and the result
       was split down the middle: five sat on the page ground and came out
       white, five on a theme tone. The white ones read as a gap under the page
       rather than the end of it.

       Reading the role variable means a couple who has recoloured their site
       gets their own accent here too. footerVars is kept as the fallback for a
       template with no accent variable, and `override` still wins so a screen
       that has no template stylesheet can pass colours in directly. */
    var _accentVar = (TEMPLATE_COLOR_VARS[TID] || {}).accent;
    var bgRaw = (override && override.bg) ||
                cssVar(_accentVar, cssVar(vars.bg, CFG.palette.accent || CFG.palette.bg));
    var inkRaw = (override && override.ink) || cssVar(vars.ink, CFG.palette.ink);

    var bg = parseColor(bgRaw) || parseColor(CFG.palette.bg) || { r: 249, g: 247, b: 245 };
    var ink = parseColor(inkRaw) || parseColor(CFG.palette.ink) || { r: 18, g: 18, b: 18 };

    // A couple can set any hex they like. If their text colour doesn't stand up
    // against the footer ground, fall back to whichever of black/white actually
    // reads better — not a luminance threshold, which picks white on mid-tone
    // grounds like Heirloom Bloom's gold where black is the more legible choice.
    if (contrastRatio(ink, bg) < 4.5) {
      var black = { r: 18, g: 18, b: 18 };
      var white = { r: 255, g: 255, b: 255 };
      ink = contrastRatio(black, bg) >= contrastRatio(white, bg) ? black : white;
    }

    return {
      bg: 'rgb(' + Math.round(bg.r) + ',' + Math.round(bg.g) + ',' + Math.round(bg.b) + ')',
      ink: 'rgb(' + Math.round(ink.r) + ',' + Math.round(ink.g) + ',' + Math.round(ink.b) + ')',
      /* The stitched rule, dialled up on a dark ground.

         A flat 0.22 was set for the pale footers this started with, where a
         faint line is all that is wanted. On a saturated dark ground the same
         alpha disappears: Modern Minimal's footer sits on its blue, and the
         pattern above it simply could not be seen. Tying the alpha to the
         ground rather than exempting one template fixes it everywhere the
         footer is dark - Black Tie, Coastal Chic and Vintage are the same
         case. */
      /* 0.7 on a dark ground. The stitch is a 1px dot every 8px - fine enough
         that 0.55 white on a saturated blue still read as nothing. */
      rule: rgba(ink, relLuminance(bg) < 0.4 ? 0.7 : 0.22),
      // The wordmark is dark artwork on transparency. Invert it only when the
      // resolved INK is light — tying it to the ink rather than the ground
      // keeps the logo and the link text the same colour on mid-tone grounds.
      logoFilter: relLuminance(ink) > 0.6 ? 'brightness(0) invert(1)' : 'none'
    };
  }

  var BRAND_FOOTER_CSS =
    /* position + z-index so nothing above can paint over the footer.
   Modern Minimal's RSVP band ends with margin-bottom:-14px and
   position:relative, to pull itself into the page's blue frame. That drags
   the footer up underneath it and, being positioned, the band painted on
   top - covering exactly the 8px stitch at the footer's top edge. Raising
   the dot contrast twice did nothing because the line was never visible to
   begin with, whatever colour it was. */
    /* MP-933. A template's own menu drawer is parked past the right edge when
       closed, inside a full-screen fixed overlay. That overlay did not clip, so
       the closed drawer stuck out 200-300px - which Chrome ignores, but mobile
       browsers have been known to widen the page to include it and shrink
       everything to fit: the hero narrower than the screen, a gap on its right.
       Clipped to the screen now; the drawer still slides in, inside it. */
    '.menu-overlay{overflow:hidden}' +
    /* MP-941, as tested. A word too long for its line - a pasted link, an
       unbroken test string - ran off the side instead of wrapping: the Registry
       text on Modern Minimal, and Our Story, FAQs and Registry on a phone on
       every design. Long words now break where they must; ordinary text,
       which always has somewhere to wrap, is unaffected. */
    'body{overflow-wrap:break-word}' +
    /* A Travel section shown only for the Book Now of an empty box: none of the
       design's drawn decoration - the separator Pressed Petals draws between
       its hotel and flights columns sat behind the lone button. */
    '[data-mp-empty-shown]::before,[data-mp-empty-shown]::after{display:none!important;content:none!important}' +
    '[data-mp-travel-lone]::before,[data-mp-travel-lone]::after{display:none!important;content:none!important}' +
    /* "Purchase This Item", as written, on every design: nine set the gift
       buttons in capitals and Modern Minimal did not, so the same button read
       two ways across the templates. */
    'html body #registryGrid a.registry-buy-btn,html body #registryGrid .registry-btn{text-transform:none!important}' +
    /* Where the copy sits in a flex or grid layout, "break if needed" is not
       enough - the layout first sizes the box to the whole word - so these
       boxes may also shrink to the screen and break inside a word. */
    '#registryInfo,#registryText,#registryBody,.story-col,#storyText,#heroDescription{overflow-wrap:anywhere}' +
    /* 100vw is the VIEWPORT, and the viewport includes the vertical scrollbar -
       so on any page long enough to scroll, a 100vw element is wider than the
       space actually available and the page gains a thin horizontal scroll.
       That is the small sideways drag: not a layout that is too wide, a
       scrollbar counted twice. Paired with the full-bleed rule below rather
       than left to each template, because the rule below is what causes it. */
    'html,body{overflow-x:hidden}' +

    /* width:100vw with a centring pull, so the footer reaches the window edges
   whatever the page is sitting in. Modern Minimal draws a 14px frame with
   body{border}, and a plain width:100% stopped inside it - leaving a thin
   line of page background down each side of the footer. */
    '.mp-brand-footer{position:relative;z-index:1;background:var(--mp-bf-bg,#F9F7F5);width:100vw;max-width:100vw;margin-left:calc(50% - 50vw);margin-right:calc(50% - 50vw);margin-top:0;margin-bottom:0;padding:0;box-sizing:border-box;' +
      'font-family:"Instrument Serif",Georgia,serif;color:var(--mp-bf-ink,#121212);' +
      '-webkit-font-smoothing:antialiased;box-sizing:border-box}' +
    '.mp-brand-footer *{box-sizing:border-box}' +
    // Dotted rules top and bottom, matching the main site footer.
    '.mp-brand-footer .mp-bf-rule{height:8px;width:100%;' +
      'background-image:repeating-linear-gradient(90deg,transparent,transparent 4px,' +
      'var(--mp-bf-rule,#e8e6e3) 4px,var(--mp-bf-rule,#e8e6e3) 5px,transparent 5px,transparent 8px);' +
      'background-size:12px 100%}' +
    '.mp-brand-footer .mp-bf-rule.bottom{height:4px}' +
    '.mp-brand-footer .mp-bf-inner{max-width:1100px;margin:0 auto;padding:28px 20px 24px;text-align:center}' +
    '.mp-brand-footer .mp-bf-logo{display:inline-block;margin:0 auto 20px}' +
    '.mp-brand-footer .mp-bf-logo img{height:44px;width:auto;object-fit:contain;display:block;border:0;' +
      'filter:var(--mp-bf-logo-filter,none)}' +
    '.mp-brand-footer .mp-bf-links{display:flex;flex-wrap:wrap;justify-content:center;' +
      'align-items:center;gap:10px 34px;margin:0 0 16px;padding:0;list-style:none}' +
    '.mp-brand-footer .mp-bf-links a{font-family:"Instrument Serif",Georgia,serif;' +
      'font-size:1.014rem;line-height:1.3;color:var(--mp-bf-ink,#121212);text-decoration:none;white-space:nowrap}' +
    '.mp-brand-footer .mp-bf-links a:hover{text-decoration:underline}' +
    '.mp-brand-footer .mp-bf-copy{font-family:"Open Sans",system-ui,-apple-system,sans-serif;' +
      'font-size:11px;line-height:1.6;color:var(--mp-bf-ink,#121212);opacity:0.8;margin:0}' +
    '@media(max-width:640px){' +
      '.mp-brand-footer .mp-bf-inner{padding:24px 16px 20px}' +
      '.mp-brand-footer .mp-bf-logo img{height:38px}' +
      '.mp-brand-footer .mp-bf-links{gap:8px 20px;margin-bottom:14px}' +
      '.mp-brand-footer .mp-bf-links a{font-size:0.94rem}' +
    '}' +
    // Never show the brand footer in the editor's carousel thumbnails.
    'body.thumbnail-mode .mp-brand-footer{display:none!important}';

  function ensureBrandFonts() {
    if (document.getElementById('mp-brand-fonts')) return;
    var link = document.createElement('link');
    link.id = 'mp-brand-fonts';
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1' +
                '&family=Open+Sans:wght@400;600&display=swap';
    document.head.appendChild(link);
  }

  function brandFooterHtml() {
    var links = BRAND_LINKS.map(function (l) {
      return '<li><a href="' + BRAND_BASE + l.href + '">' + esc(l.label) + '</a></li>';
    }).join('');
    return '' +
      '<div class="mp-bf-rule"></div>' +
      '<div class="mp-bf-inner">' +
        '<a class="mp-bf-logo" href="' + BRAND_BASE + '/">' +
          '<img src="' + BRAND_LOGO + '" alt="MyPlanning.ai">' +
        '</a>' +
        '<ul class="mp-bf-links">' + links + '</ul>' +
        '<p class="mp-bf-copy">Copyright \u00a9 ' + new Date().getFullYear() +
          ' MyPlanning.ai, Inc. All rights reserved. Patent Pending.</p>' +
      '</div>';
    /* One rule, above the footer, and nothing below it.

       There used to be a second at the very bottom of the page. On most designs
       the footer ground differs from the band above, so the TOP rule read as
       "the line above the footer" and the bottom one went unnoticed at the edge
       of the page. On Modern Minimal the footer sits on the same blue as the
       RSVP band above it, so the top rule vanished into it and the only line
       anyone saw was the one UNDERNEATH - the same element, reading as though
       the pattern had moved. */
  }

  /* The footer's four colours, applied to whichever element is there.

     Separated from building it because the build happens ONCE and the colours
     have to follow every change. */
  function paintBrandFooter(footer, override) {
    var c = resolveFooterColors(override);
    footer.style.setProperty('--mp-bf-bg', c.bg);
    footer.style.setProperty('--mp-bf-ink', c.ink);
    footer.style.setProperty('--mp-bf-rule', c.rule);
    footer.style.setProperty('--mp-bf-logo-filter', c.logoFilter);
  }

  function renderBrandFooter(override) {
    /* REPAINT, don't return. This bailed as soon as the footer existed, so its
       colours were whatever they had been on the first render. A live page
       builds it once, after hydrate, and looked right; the editor preview
       re-hydrates on every keystroke and the footer kept the colours it was
       born with - the couple changed Accent and watched every band follow
       except that one.

       resolveFooterColors reads the palette as it stands now, so calling it
       again is the whole fix. */
    var existing = document.querySelector('.mp-brand-footer');
    if (existing) { paintBrandFooter(existing, override); return; }
    ensureBrandFonts();
    if (!document.getElementById('mp-brand-footer-css')) {
      var style = document.createElement('style');
      style.id = 'mp-brand-footer-css';
      style.textContent = BRAND_FOOTER_CSS;
      document.head.appendChild(style);
    }
    var footer = document.createElement('footer');
    footer.className = 'mp-brand-footer';
    paintBrandFooter(footer, override);
    footer.innerHTML = brandFooterHtml();
    document.body.appendChild(footer);
  }

  /* ==========================================================================
     HYDRATION
     ========================================================================== */
  /* MP-310. Templates ship sample photographs in their markup, so the browser
     has fetched and decoded those before hydrate swaps in the couple's URLs.
     reveal() then painted the sample for however long the real image took to
     arrive — the flash of someone else's wedding on first load.

     Hold the reveal until the hero has actually loaded. Capped at 2.5s: a slow
     or broken photograph must never leave the page hidden, and the sample is a
     better outcome than a blank screen.

     Covers both shapes of hero: an <img> (most templates) and a CSS background
     (Golden Hour composites three). Probing a background URL through Image()
     is free once the browser has it, and correct when it does not. */
  /* Every <img> src as the MARKUP shipped it, captured the moment this file
     runs — which is before hydrate, since site-runtime loads at the foot of the
     body. Comparing against it afterwards identifies exactly the photographs
     hydrate replaced, which is exactly the set that can flash: an element
     holding a stock photograph until the couple's arrives.

     Chasing these by name did not scale. The list was hero containers, then
     #heroCarousel, then anything with an inline background-image, and a scan
     still turned up Coastal Chic's #travelImg — a stock photograph in the
     markup, swapped at hydrate, watched by nothing. This asks the page what
     changed instead of trying to know every id in ten templates. */
  var _initialSrc = [];
  try {
    var _shipped = document.querySelectorAll('img[src]');
    for (var _i = 0; _i < _shipped.length; _i++) {
      _initialSrc.push([_shipped[_i], _shipped[_i].getAttribute('src')]);
    }
  } catch (e) {}

  /* ── HERO TRACE ───────────────────────────────────────────────────────────
     Four fixes have been shipped against one symptom - a stock photograph
     showing before the couple's - and each was reasoned from a description
     rather than a measurement. The page can say what it did instead.

     Records every decision the hero path makes and prints them together when
     the page is revealed, so the whole sequence arrives as one block rather
     than as timestamps to be correlated by hand. Live and preview both: live is
     where the symptom is.

     tail: the last 40 characters of a url, which is enough to tell a stock file
     from an uploaded one without filling the console with signed CDN links. */
  var _heroTrace = [];
  var _mpT0h = (window.performance && performance.now) ? performance.now() : Date.now();
  function _tail(u) { return String(u || '').slice(-40); }
  function _trace(what, detail) {
    try {
      var t = (window.performance && performance.now) ? performance.now() : Date.now();
      _heroTrace.push({ at: Math.round(t - _mpT0h), what: what, detail: detail });
    } catch (e) {}
  }
  _trace('shipped-imgs', _initialSrc.length);
  try {
    var _h0 = document.getElementById('heroImg');
    if (_h0) _trace('heroImg-shipped', _tail(_h0.getAttribute('src')));
  } catch (e) {}

  function _dumpHeroTrace(why) {
    try {
      var h = document.getElementById('heroImg');
      _trace('reveal', why);
      if (h) _trace('heroImg-now', _tail(h.getAttribute('src')) +
        '  visibility=' + (h.style.visibility || '(unset)') +
        '  complete=' + h.complete);
      console.log('[mp-hero] ' + _heroTrace.length + ' events');
      if (console.table) console.table(_heroTrace);
      else console.log(JSON.stringify(_heroTrace));
    } catch (e) {}
  }

  function _heroSources() {
    var urls = [];
    var seen = {};
    var add = function (el, url, isBg) {
      if (!url || seen[url] || urls.length >= 6) return;
      seen[url] = 1;
      urls.push({ el: el, url: url, bg: !!isBg });
    };
    try {
      /* The hero FIRST. There is a cap below, and a template with a lot of
         photographs — Modern Minimal ships thirteen, most of them registry
         cards below the fold — would otherwise fill it before reaching the one
         thing the reader is certain to be looking at. */
      var imgs = document.querySelectorAll(
        '#heroImg, #heroCarousel img, .hero img, .hero-image img, #hero img');
      for (var k = 0; k < imgs.length; k++) add(imgs[k], imgs[k].getAttribute('src'));

      /* Photographs painted as a BACKGROUND, taken SECOND - before the general
         sweep below, not after it.

         They used to be last and the list is capped at six, so on a template
         with several swapped <img>s the backgrounds never made the list at all.
         They are also the ones that cannot be hidden by any other means, which
         made being cut the expensive place to be cut. */
      var bgHosts = document.querySelectorAll(
        '[style*="background-image"], #heroCol1, .hero-section, .hero, #hero');
      for (var b = 0; b < bgHosts.length; b++) {
        var bg = bgHosts[b].style && bgHosts[b].style.backgroundImage;
        var m = bg && /url\(['"]?([^'")]+)/.exec(bg);
        /* The HOST, not null. It used to be watched and never hidden, so the
           page waited for the couple's picture and then uncovered with the
           stock one still painted - the flash that appeared AFTER the page had
           otherwise finished loading. */
        if (m) add(bgHosts[b], m[1], true);
      }

      /* Then anything else hydrate swapped, wherever it is on the page. */
      for (var j = 0; j < _initialSrc.length; j++) {
        var el = _initialSrc[j][0], was = _initialSrc[j][1];
        var now = el.getAttribute('src');
        if (now && now !== was) add(el, now);
      }
    } catch (e) {}
    return urls;
  }

  /* How long the page may stay covered waiting for photographs. A swapped
     image is hidden for a while longer than this - see below - so that a slow
     photograph shows the site's own ground rather than the stock one. */
  var HERO_REVEAL_CEILING_MS = 2500;

  /* Did hydrate replace this element's picture?

     Asked of _initialSrc, which recorded every shipped src while the document
     was still parsing, rather than of the element's own `complete` flag.

     MP-310. `complete` is supposed to go false the moment a new src is set,
     and in Chrome it does. Firefox leaves it TRUE for a beat after the
     assignment, and revealWhenHeroReady skipped any source whose element was
     already complete - so on Firefox a freshly swapped hero was skipped,
     nothing was left pending, the page was uncovered immediately, and the only
     pixels decoded at that moment were the stock ones. Both protections went
     at once: the page did not wait, and the element was never hidden, because
     the hide lives inside the loop body the skip jumps over.

     That is the whole of the browser difference. Nothing else in this file
     branches on an engine, and it explains the rest of the report exactly:
     only on a first visit, because a cached photograph decodes inside the same
     beat and there is nothing to see. */
  function _wasSwapped(el) {
    try {
      if (!el) return false;
      for (var i = 0; i < _initialSrc.length; i++) {
        if (_initialSrc[i][0] === el) return el.getAttribute('src') !== _initialSrc[i][1];
      }
    } catch (e) {}
    return false;
  }

  function revealWhenHeroReady() {
    /* A template card is shown at once: its photo fills in when it arrives. It
       waited for the hero photograph (up to 2.5s) like the live site does - the
       other half of why the cards were slower than the preview (owner, 11/02). */
    try { if (new URLSearchParams(location.search).get('thumbnail') === '1') { _dumpHeroTrace('thumbnail: no wait'); reveal(); return; } } catch (e) {}
    var sources = _heroSources();
    if (!sources.length) { _dumpHeroTrace('no sources to wait for'); reveal(); return; }

    var pending = 0, settled = false;
    var finish = function () {
      if (settled) return;
      settled = true;
      _dumpHeroTrace('all sources settled or ceiling');
      reveal();
    };
    /* One settle per SOURCE. A source can report twice — `load` fires and then
       decode() resolves — and a shared counter would take both, dropping
       `pending` to zero while other photographs were still in flight and
       uncovering the page early. Each source gets its own latch. */
    var onePer = function () {
      var done = false;
      return function () {
        if (done) return;
        done = true;
        if (--pending <= 0) finish();
      };
    };

    _trace('sources', sources.length);
    for (var i = 0; i < sources.length; i++) {
      var s = sources[i];
      _trace('source', (s.bg ? 'bg ' : (s.el ? s.el.tagName.toLowerCase() + ' ' : 'none ')) +
        (s.el && s.el.id ? '#' + s.el.id + ' ' : '') + _tail(s.url) +
        '  complete=' + (s.el ? s.el.complete : '-') +
        '  swapped=' + (s.el ? _wasSwapped(s.el) : '-'));
      /* `complete` is only worth trusting for a picture nobody replaced. A
         swapped element is waited for whatever it claims - see _wasSwapped. */
      if (s.el && s.el.complete && !_wasSwapped(s.el)) { _trace('skipped', _tail(s.url)); continue; }
      pending++;
      var one = onePer();

      /* Setting a new src does NOT clear the old picture: the browser keeps
         painting the previous image until the replacement decodes. So a
         template's stock photograph stays on screen for the whole download,
         and if the ceiling below fires first the page is uncovered with the
         stock couple still showing. That is the "it loaded the template image
         before mine" on Save the Date, where the hero IS the whole page.

         Hide the element until its own pixels are ready and show it again
         afterwards, independently of the page reveal. Worst case the frame is
         empty for a moment and the site colour shows through, which is the
         template's own ground — never somebody else's photograph.

         The editor's thumbnails included. They were exempted for a while, on the
         reasoning that a thumbnail is a still and could be captured mid-load
         with an empty hero - but a thumbnail is a live iframe, not a capture,
         so it simply resolves when the picture arrives. The card that lost its
         photograph did so because of the 'hidden' latch described just below,
         which is fixed; exempting them only meant the stock couple stayed on
         the card when the real photograph was slow, which is worse and is
         exactly what it looked like. */
      /* A BACKGROUND is hidden by taking the picture off, not the element:
         there is usually text sitting on it, and hiding the host would blank
         that too. The band keeps its own colour until the couple's photograph
         is ready - the template's own ground, never somebody else's picture,
         which is the same rule the <img> branch below follows. */
      if (s.bg && s.el) {
        (function (host, url) {
          if (host.__mpBgHiding) return;
          if (host.__mpBgHidUrl === url) return;
          host.__mpBgHidUrl = url;
          host.__mpBgHiding = 1;
          var prev = host.style.backgroundImage;
          var shown = false;
          var show = function () {
            if (shown) return;
            shown = true;
            host.style.backgroundImage = prev;
            host.__mpBgHiding = 0;
            one();
          };
          _trace('hide-bg', (host.id ? '#' + host.id + ' ' : '') + _tail(url));
          host.style.backgroundImage = 'none';
          var probe = new Image();
          probe.addEventListener('load', show);
          probe.addEventListener('error', show);
          /* The same ceiling the <img> branch uses. A background that never
             arrives must come back as a colour, not stay blank for good. */
          setTimeout(show, HERO_REVEAL_CEILING_MS + 1500);
          probe.src = url;
        })(s.el, s.url);
        continue;
      }

      if (s.el && s.el.tagName === 'IMG') {
        (function (img) {
          /* Once per element. The preview re-hydrates on every keystroke, so
             this runs again while the first load is still in flight - and the
             second pass read the visibility we had just set, captured 'hidden'
             as the value to restore, and put it back to hidden when the image
             finally arrived. The hero then never appeared at all. */
          if (img.__mpHiding) return;
          /* And never hide the same picture twice. `complete` is the obvious
             test but it is not dependable across engines right after a load,
             so remember the src we hid for: a later hydrate carrying the same
             photograph must leave it alone rather than blank a picture the
             couple is already looking at. */
          var _src = img.getAttribute('src');
          if (img.__mpHidSrc === _src) return;
          img.__mpHidSrc = _src;
          img.__mpHiding = 1;
          var prev = img.style.visibility === 'hidden' ? '' : img.style.visibility;
          _trace('hide-img', (img.id ? '#' + img.id + ' ' : '') + _tail(_src));
          var show = function () {
            _trace('show-img', (img.id ? '#' + img.id + ' ' : '') + _tail(_src));
            img.style.visibility = prev || '';
            img.__mpHiding = 0;
          };
          img.style.visibility = 'hidden';
          img.addEventListener('load', show);
          img.addEventListener('error', show);
          /* NO decode() ON A SWAPPED ELEMENT. It answers about the picture the
             element is CURRENTLY showing, and during a swap that is still the
             old one - so in Firefox it resolves against the stock photograph
             and reports the element ready while the couple's bytes are still
             arriving.

             The trace is unambiguous: hidden at 40ms, shown at 61ms, complete
             still false at reveal. Making it resolve-only did not help because
             it was never rejecting; it was answering the wrong question
             correctly. Two fixes were spent on that distinction.

             load is the signal that means THIS src arrived, and it is already
             attached above, with error beside it and a ceiling below. decode()
             adds nothing here that those do not already cover. */
          /* A cached image can finish between the `complete` test above and
             these listeners, in which case load has already fired and would
             never fire again — the picture would stay hidden for good. */
          if (img.complete) show();
          /* And never leave it hidden on a stalled request. */
          setTimeout(show, HERO_REVEAL_CEILING_MS + 4000);
        })(s.el);
      }

      var probe = s.el || new Image();
      probe.addEventListener('load', one);
      probe.addEventListener('error', one);
      if (!s.el) probe.src = s.url;
      /* `load` fires when the bytes are in, which is not the same as the frame
         being paintable — a large photograph can still cost a decode after it.
         decode() resolves once it can be painted; where it is unsupported or
         rejects, the load handler above still settles this source. */
      /* Same rule, and the stakes are higher: this settles the whole PAGE, so a
         decode() answering about the outgoing picture uncovers everything at
         once. Only asked where nothing was swapped - a fresh probe Image, or an
         element whose src the page shipped - because there the current picture
         IS the one being waited for. */
      if (probe.decode && !(s.el && _wasSwapped(s.el))) {
        try { probe.decode().then(one, function () {}); } catch (e) {}
      }
      /* decode() is what releases an already-cached swap: `load` has fired
         before these listeners were attached and will not fire again. Without
         decode - an older engine - that source would hold the page until the
         2.5s ceiling, so settle it here instead. */
      else if (s.el && s.el.complete) one();
    }
    if (!pending) { finish(); return; }
    setTimeout(finish, HERO_REVEAL_CEILING_MS);
  }

  /* True only while the preview is showing the template's OWN sample payload
     because no editor answered. Distinct from MP_SHOWING_PLACEHOLDERS, which
     means "a section fell back to sample copy" and is true for many real
     couples — reusing that one would have withheld the ack from them. */
  var _previewSampleOnly = false;

  /* One line per preview frame, at the moment it becomes visible, saying how it
     got there. Console output from an iframe appears in the parent's console,
     so this is readable from the editor page without selecting frames.
     Preview only — a guest's site never logs. */
  var _mpT0 = (window.performance && performance.now) ? performance.now() : Date.now();
  var _mpMark = {};
  function mpMark(name) {
    if (!_isPreview) return;
    var t = (window.performance && performance.now) ? performance.now() : Date.now();
    if (_mpMark[name] === undefined) _mpMark[name] = Math.round(t - _mpT0);
  }
  function mpTimeline() {
    if (!_isPreview) return;
    var who = (window.MP_TEMPLATE_ID || 'template') +
              (_params.get('thumbnail') === '1' ? ' thumb' : ' preview');
    try {
      console.log('[mp] ' + who +
        '  asked@' + (_mpMark.asked === undefined ? '-' : _mpMark.asked) +
        '  payload@' + (_mpMark.payload === undefined ? '-' : _mpMark.payload) +
        '  hydrated@' + (_mpMark.hydrated === undefined ? '-' : _mpMark.hydrated) +
        '  visible@' + (_mpMark.visible === undefined ? '-' : _mpMark.visible) +
        (_previewSampleOnly ? '  <-- SAMPLE DATA, no editor reply' : ''));
    } catch (e) {}
  }

  /* Lift the veil the template's head script put up. Called once the real
     content is in place, so the couple's photographs are the first thing that
     paints rather than the samples. */
  /* A link a couple added inside their own words. Templates style their
     navigation but say nothing about these, so on the published site they
     inherited the surrounding text and looked like ordinary copy: nothing to
     click, no hint that anything was there.

     Underlined, in the template's own colour rather than browser blue, with a
     pointer cursor and the address on hover. */
  function styleContentLinks() {
    if (document.getElementById('mp-content-links')) return;
    var s = document.createElement('style');
    s.id = 'mp-content-links';
    s.textContent =
      '.section a[href]:not([class]), .section-inner a[href]:not([class]),' +
      '[id$="Text"] a[href]:not([class]), [id$="List"] a[href]:not([class]),' +
      '[id$="Content"] a[href]:not([class]), [id$="Info"] a[href]:not([class]) {' +
        'color:inherit;text-decoration:underline;text-underline-offset:3px;' +
        'text-decoration-thickness:1px;cursor:pointer;' +
      '}' +
      '.section a[href]:not([class]):hover, .section-inner a[href]:not([class]):hover {' +
        'text-decoration-thickness:2px;' +
      '}';
    document.head.appendChild(s);
  }

  function liftVeil() {
    try {
      /* Through the template's own lift when it exposed one, so the record of
         WHO uncovered the page is written in one place. A reading that says the
         cover came off at 4s by 'ceiling' is a different bug from one that says
         it came off at 9s by 'runtime', and by hand the two are
         indistinguishable - both are just a missing element. */
      if (typeof window.__mpLift === 'function') { window.__mpLift('runtime'); return; }
      var v = document.getElementById('mp-veil');
      if (v && v.parentNode) v.parentNode.removeChild(v);
    } catch (e) {}
  }

  function reveal() {
    document.body.classList.remove('hydrating');
    document.body.style.visibility = 'visible';
    dropDeadAnchor();
    // The live page is held hidden by a script in the template's head until
    // this moment, so the couple's photographs are the first thing painted.
    styleContentLinks();
    liftVeil();
    // Told here rather than at the call sites, so every path that reveals also
    // acks — the editor lifts its placeholder at the same moment the page
    // becomes worth looking at, not a beat earlier.
    //
    // NOT after the sample-data fallback. The editor uses this to decide when a
    // frame is worth showing, and a frame full of the template's stock couple is
    // exactly what it is trying to avoid showing.
    mpMark('visible');
    mpTimeline();
    if (_isPreview && !_previewSampleOnly) {
      try { parent.postMessage({ type: 'TEMPLATE_HYDRATED' }, '*'); } catch (err) {}
    }
  }

  /* ==========================================================================
     COUPLE NAMES
     ==========================================================================
     Sites should show the couple, never the celebration record's name. The
     backend falls back to the Celebration Name when a partner field is blank,
     which is how "Wedding - Monika & Manish" ended up as the hero title. When
     that happens, strip the record-keeping wrapper off the front so what's
     left is just the names.
  ========================================================================== */
  var NAME_PREFIXES = [
    /^the\s+wedding\s+of\s+/i,
    /^wedding\s+of\s+/i,
    /^wedding\s*[-–—:]\s*/i,
    /^celebration\s+of\s+/i,
    /^celebration\s*[-–—:]\s*/i,
    /^the\s+marriage\s+of\s+/i
  ];
  var NAME_SUFFIXES = [
    /\s*[-–—:]\s*wedding$/i,
    /['’]s\s+wedding$/i,
    /\s+wedding$/i
  ];

  function cleanCoupleName(raw) {
    var out = String(raw || '').trim();
    if (!out) return '';
    NAME_PREFIXES.forEach(function (re) { out = out.replace(re, ''); });
    NAME_SUFFIXES.forEach(function (re) { out = out.replace(re, ''); });
    return out.trim();
  }

  function coupleNames(d) {
    var p1 = (d && d.partner_1 || '').trim();
    var p2 = (d && d.partner_2 || '').trim();
    if (p1 && p2) return p1 + ' & ' + p2;
    if (p1) return p1;
    if (p2) return p2;
    return cleanCoupleName(d && d.couple_names);
  }

  function isSaveTheDate(d) {
    return String(d && d.website_mode || 'Full').toLowerCase().indexOf('save') !== -1;
  }

  /* ── ONE TRAVEL BOX, TWO CARDS ─────────────────────────────────────────────
     Accommodations and Travel are one section now: one toggle, one box, one
     booking link. But all ten designs draw the hotel and the flights as two
     separate things, and every one of them reads BOTH accommodation_info and
     travel_info to do it - so handing the merged blob to both keys would
     render the whole of it twice, on all ten.

     Cutting it here instead means no template changes at all. The first card
     goes where each design already puts the hotel, the rest where it puts the
     flights, and every existing layout - Sage's two-card row, Black Tie's pair
     of arches, Regal Boho's two columns - keeps working untouched.

     FIRST card to accommodation, remainder to travel. It is a structural rule,
     not a reading of the couple's words: nothing here guesses that a block
     "looks like" a hotel by hunting for words in it, which would be the same
     mistake as the invented attire line. The seed is written hotel-first and
     the editor renders it in that order, so the couple can see which is which.

     Splits on TWO or more <br>, the separator the editor's own block toolbar
     inserts. Several templates then split accommodation_info again on three or
     more; a single card gives them one part and they cope with that already. */
  function _splitTravelBlob(d) {
    try {
      if (!d) return;
      /* Cut once per payload. The old guard used "accommodation_info is empty"
         to mean "not cut yet", and on the LIVE site that was wrong in the one
         way that mattered - see below - so idempotency gets its own flag and
         stops sharing a signal with something else. */
      if (d._mpTravelCut) return;
      var blob = d.travel_info;
      if (typeof blob !== 'string' || !blob.trim()) return;
      var parts = blob.split(/(?:<br\s*\/?>\s*){2,}/i)
        .map(function (p) { return p.trim(); })
        .filter(function (p) { return p.length; });
      if (!parts.length) return;

      /* THE STALE COLUMN IS NOT AUTHORITATIVE.

         accommodation_info still HOLDS the hotel on every record written before
         the merge - the editor stopped writing that column but nothing cleared
         it. The preview never sees that, because the editor builds its payload
         fresh and sends accommodation_info: ''. The live site reads the record,
         so it arrives full.

         The old guard bailed out on exactly that, which is why this was live-
         only: the hotel column was left standing AND travel_info kept the whole
         merged blob, so Pressed Petals drew the hotel on the left and the hotel
         plus the flights on the right.

         Travel is the field the couple edits, so it wins. When it carries more
         than one card it is a merged blob by definition and is cut, whatever
         the old column happens to say. */
      if (parts.length < 2 &&
          typeof d.accommodation_info === 'string' && d.accommodation_info.trim()) {
        /* One card and a populated old column: a record from before the merge
           whose two columns are still genuinely separate, hotel in one and
           flights in the other. Nothing to cut - leave both alone. */
        d._mpTravelCut = true;
        return;
      }
      d._mpTravelCut = true;
      /* Balanced before the cut, so formatting applied to the whole box reaches
         the flights card too instead of ending with the hotel. */
      parts = _balanceBlocks(parts);
      d.accommodation_info = parts[0];
      /* Rejoined with the separator they were cut on, so a design that splits
         its travel copy into several cards still finds its own boundaries. */
      d.travel_info = parts.slice(1).join('<br><br>');
      /* One card only: it goes in the hotel slot and the flights slot stays
         empty, which every design already handles - it is the same state as a
         couple who has written about a hotel and not about airports. */
      if (_isPreview) {
        try {
          console.log('[mp-travel] cut into', parts.length, 'card(s):',
            { hotel: d.accommodation_info.slice(0, 60),
              rest: d.travel_info.slice(0, 60) });
        } catch (e) {}
      }
    } catch (e) {}
  }

  /* WHICH BUILD IS ACTUALLY DEPLOYED.

     Bumped by hand whenever a change here needs a matching change in the
     editor block or a template. Two sessions have now lost time to a bug that
     was fixed in the source and stale on the server - most recently a Pressed
     Petals travel section rendering the hotel twice, which was a build without
     _splitTravelBlob paired with an editor block that had already stopped
     sending accommodation_info.

     Logged unconditionally, not only in preview: the live site is where a
     stale deploy is hardest to spot. */
  var MP_RUNTIME_BUILD = '2026-11-21-hero-position';

  /* WHICH TEMPLATE FILE IS ACTUALLY DEPLOYED.

     The runtime stamp above is bumped by hand and only covers this file. Three
     separate reports have now turned out to be a stale TEMPLATE rather than a
     stale runtime - a "Travel" subtitle above the flights card that had been
     deleted from the source two passes earlier, twice. Arguing about it from a
     screenshot costs a round each time.

     A hash of the template's own <style> text, so it needs no hand-bumping and
     no per-file constant: any edit to a template's CSS moves it, and CSS is
     what nearly every one of these changes touches. djb2, xor variant - not a
     cryptographic hash, just something short, stable and quick enough to run
     during boot. */
  /* WHAT THE TEMPLATE SAYS IT IS, not what the page looks like.

     This used to hash the document's own <style> and <script> content. It
     cannot work: a live page also carries whatever the HOST injects, so one
     file read 34a1a52a on disk and 8eb0282f in the browser, and two readings
     were called a stale deploy on that basis. Both times they were wrong.

     Each template now declares itself in its head script and marker-test
     recomputes that value from the file, so it cannot drift. Nothing here
     infers anything. */
  function _templateFingerprint() {
    try { return window.__mpTemplate || 'unmarked'; } catch (e) { return 'unmarked'; }
  }


  try {
    window.MP_RUNTIME_BUILD = MP_RUNTIME_BUILD;
    var _tfp = _templateFingerprint();
    window.MP_TEMPLATE_FINGERPRINT = _tfp;
    /* The veil's own record comes with it: a console reading taken by hand
       during a slow load cannot tell "not installed yet" from "already
       removed", and both read null. */
    /* up@ is from navigation start; the hero trace below counts from the moment
       this file parsed. down@ is routinely '-' here because this line is
       printed at boot and the cover comes off at reveal - read it from the
       trace, not from here. */
    var _v = window.__mpVeil || {};
    console.log('[mp-runtime] build ' + MP_RUNTIME_BUILD + '  template ' + _tfp +
      '  veil up@' + (_v.up === null || _v.up === undefined ? '-' : _v.up) +
      ' down@' + (_v.down === null || _v.down === undefined ? '-' : _v.down) +
      ' by ' + (_v.by || '-'));
  } catch (e) {}

  /* The design's own RSVP line, exactly as shipped, captured before the first
     hydrate writes anything (MP-905). hydrate() runs again on every payload the
     editor posts without reloading, so the element's CURRENT text is often the
     couple's previous note; without this, clearing the note left the old note
     standing, and there was nothing to put back. */
  var _designRsvpLine = null;

  /* What the RSVP line says when the couple has written no note of their own:
     the design's line with their deadline swapped in, or the design's line as
     shipped. One function for the page and for the editor's placeholder, so the
     box always shows what the site does. */
  /* With no note and no deadline the design's line carries its SAMPLE date
     ("by February 15th, 2026"), which guests read as real. So: hidden on the
     live site, and in the editor a faded hint in the design's own wording with
     the date left for the couple - "...by [your RSVP date]". The hint is the
     editor box's placeholder too, so box and preview agree. */
  var RSVP_DATE_HINT = '[your RSVP date]';

  function _rsvpEmptyLineHtml(d, isPreview) {
    var design = _designRsvpLine || '';
    var deadline = (d && d.rsvp_config && d.rsvp_config.deadline) || (d && d.rsvp_deadline) || '';
    var raw = design.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim();
    var lead = raw.match(/^(.*\bby\s+)/i);
    var esc = function (t) { return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
    if (deadline) return esc((lead ? lead[1] : 'by ') + fmtDate(deadline));
    if (!isPreview) return '';
    return '<span class="mp-rsvp-hint" style="opacity:0.55">' +
      esc((lead ? lead[1] : 'RSVP by ') + RSVP_DATE_HINT) + '</span>';
  }

  /* MP-916. A spacer the couple inserts is a block-level <span class="mp-gap">,
     and the browser drops the line break beside it when it goes in - so the
     editor saved "The Ceremony<gap>4pm" for what the box showed as two lines.
     Every template splits lines on <br>, so on the site "4pm" became part of
     the TITLE. A break is put back in front of any spacer that directly
     follows text, which repairs records already saved that way. The box looks
     the same either way: a break right before a block draws nothing extra. */
  var GAP_FIELDS = ['story', 'weddings_info', 'events_info', 'faqs', 'things_to_do',
                    'travel_info', 'accommodation_info', 'registry_info'];
  function _gapBreaks(html) {
    if (typeof html !== 'string' || html.indexOf('mp-gap') === -1) return html;
    return html.replace(/<span\b[^>]*\bmp-gap\b[^>]*>\s*<\/span>/gi, function (m, off, all) {
      var before = all.slice(0, off).replace(/\s+$/, '');
      if (!before || /<br\s*\/?>$/i.test(before) ||
          /\bmp-gap\b[^>]*>\s*<\/span>$/i.test(before)) return m;
      return '<br>' + m;
    });
  }

  /* MP-942. Empty entries out of the photo lists before any template reads
     them. Every design maps the gallery as g.url, and one null entry threw
     there - on Golden Hour that is the first line of its update, so its hero
     columns and its own Hotels / Flights photos were never set, and the
     sample clean-up filled those with photos 2 and 3. */
  function _cleanPhotoLists(d) {
    try {
      if (Array.isArray(d.gallery_images)) {
        d.gallery_images = d.gallery_images.filter(function (g) {
          return g && (typeof g === 'string' ? g.trim() : (g.url || g.image_url));
        });
      }
      if (Array.isArray(d.hero_images)) {
        d.hero_images = d.hero_images.filter(function (u) { return typeof u === 'string' ? u.trim() : (u && u.url); })
          .map(function (u) { return typeof u === 'string' ? u : u.url; });
      }
    } catch (e) {}
    try { _heroTakePositions(d); } catch (e) {}
  }

  /* SECTION SWITCHES, the same on every design (checked on all ten: each switch
     off, on, off, on). Two kinds of fault turned up, both invisible on the live
     site, which draws once, and both in the editor, which redraws in place:

     - A section switched back ON stayed hidden: several designs hide a section
       when its switch is off but never undo it when it is on (Regal Boho's Our
       Story; the Registry on Regal Boho, Vintage Love Story, Whimsical Romance).
       Before each draw, a section whose switch is on loses that stale
       display:none; the design hides it again if it has its own reason to.
     - On the four designs with ONE events section, Other Events has no switch in
       the editor, and the section showed while either key was on - so turning
       The Wedding off left it there. Other Events follows The Wedding there. */
  var MERGED_EVENT_DESIGNS = { coastalchic: 1, sageandstill: 1, whimsicalromance: 1, regalboho: 1 };
  function _switchesBeforeDraw(d) {
    try {
      var m = d.menu_config || {};
      if (MERGED_EVENT_DESIGNS[TID] && ('wedding' in m)) m.other_events = !!m.wedding;
      /* MP-1006. On the one-events-box designs the editor SHOWS any Other
         Events text the record still holds joined into the box (MP-944), and
         empties the old field when the box is edited. A record not yet emptied
         sent that text straight to the live site, where it rendered as an extra
         card the couple could not see in the box (Regal Boho's sample Welcome
         Dinner beside their own). Joined here in the editor's own order -
         Coastal Chic puts it after the wedding text, the other three before -
         so the site shows what the box shows. */
      if (MERGED_EVENT_DESIGNS[TID]) {
        var _words = function (h) { return !!String(h || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ').trim(); };
        if (_words(d.events_info)) {
          var _w = String(d.weddings_info || '').replace(/(<br\s*\/?>\s*)+$/i, '');
          var _e = String(d.events_info).replace(/(<br\s*\/?>\s*)+$/i, '');
          d.weddings_info = !_words(_w) ? _e : (TID === 'coastalchic' ? _w + '<br><br>' + _e : _e + '<br><br>' + _w);
        }
        d.events_info = '';
      }
      /* Only what the SWITCH hid - recorded after the draw that hid it. A section
         a design hides for its own reasons (not in the design, no content,
         hidden in its markup from the start) is left exactly as it is: undoing
         every hidden section brought Things to Do back on four designs. */
      Object.keys(_hiddenBySwitch).forEach(function (id) {
        var key = _hiddenBySwitch[id];
        var on = key === 'travel' ? !!(m.travel || m.accommodations) : !!m[key];
        if (!on) return;
        var el = document.getElementById(id);
        if (el && el.style && el.style.display === 'none') el.style.display = '';
        delete _hiddenBySwitch[id];
      });
    } catch (e) {}
  }
  var _hiddenBySwitch = {};   // id -> switch key, for sections hidden while their switch was off
  function _recordSwitchHides(d) {
    try {
      var m = (d && d.menu_config) || {};
      Object.keys(SECTION_ANCHORS).forEach(function (key) {
        var on = key === 'travel' ? !!(m.travel || m.accommodations) : !!m[key];
        if (on || !(key in m || (key === 'travel' && 'accommodations' in m))) return;
        (SECTION_ANCHORS[key] || []).forEach(function (id) {
          var el = document.getElementById(id);
          if (el && el.style && el.style.display === 'none') _hiddenBySwitch[id] = key;
        });
      });
    } catch (e) {}
  }

  /* ...and the menu: a link to a section that is not on the page is hidden -
     desktop and phone alike - and given back once the section is. Several
     designs' own menu rules missed a section (Coastal Chic's The Wedding and
     Need to Knows, Modern Minimal's Need to Knows, Regal Boho's The Wedding),
     and a section can be hidden from outside (its wrapper), which a check on the
     anchor alone did not see. Hidden = no box drawn at all (getClientRects). */
  function _navFollowsSections() {
    var links = document.querySelectorAll('.top-nav a, nav a, .menu-drawer a, .nav-links a, .menu a');
    Array.prototype.forEach.call(links, function (a) {
      if (a.closest && a.closest('.mp-mnav-panel')) return;
      var href = a.getAttribute('href') || '';
      if (href.length < 2 || href.charAt(0) !== '#') return;
      var tgt = null;
      try { tgt = document.getElementById(decodeURIComponent(href.slice(1))); } catch (e) {}
      if (!tgt) return;
      var _r = tgt.getBoundingClientRect();
      // Not drawn at all, or drawn with no size (a design that empties a section rather than hiding it)
      var gone = !tgt.getClientRects().length || (_r.width < 1 && _r.height < 1);
      if (gone && a.style.display !== 'none') { a.style.display = 'none'; a.setAttribute('data-mp-navoff', '1'); }
      else if (!gone && a.getAttribute('data-mp-navoff')) { a.style.display = ''; a.removeAttribute('data-mp-navoff'); }
    });
    /* The separators between menu links (Regal Boho's dashes): one only BETWEEN
       two visible links - never at either end, never two together - worked out
       from what is visible now. Hiding a link took the dash after it with it,
       so with Things to Do off, FAQs and Registry ran together. */
    try {
      Array.prototype.forEach.call(document.querySelectorAll('.hero-nav, .top-nav, nav'), function (bar) {
        var kids = Array.prototype.slice.call(bar.children);
        if (!kids.some(function (k) { return /(^|\s)[\w-]*sep\b/.test(k.className || ''); })) return;
        var isSep = function (k) { return /(^|\s)[\w-]*sep\b/.test(k.className || ''); };
        var isLink = function (k) { return k.tagName === 'A' && k.style.display !== 'none'; };
        var seenLink = false, pending = null;
        kids.forEach(function (k) {
          if (isSep(k)) { k.style.display = 'none'; if (seenLink && !pending) pending = k; return; }
          if (isLink(k)) { if (pending) { pending.style.display = ''; pending = null; } seenLink = true; }
        });
      });
    } catch (e) {}
  }

  /* THE REGISTRY HEADING IS THE LINK (owner, 11/01). The words the couple gives
     the registry heading in the Content box are the control: the heading keeps
     its design's style and gains a chevron (›), and opens the registry. There
     is no separate button - the designs' own "View our registry" buttons and
     the one the runtime used to add are hidden. A frame, border or motif a
     design draws stays around the heading. CLEARED, there is no heading at all
     (owner, 11/02): the heading and the decoration that belongs to it go, and
     the section shows the couple's note and the gifts - as empty on the site as
     it is in the Content box, which shows no hint. Order: heading, then the
     couple's note, then the gifts. Runs after every draw. */
  var REGISTRY_FALLBACK_LABEL = 'View our registry';   // only for a heading with no words of its own
  function _registryHeadingLink(d) {
    try {
      var ids = SECTION_ANCHORS.registry || [], head = null, root = null;
      for (var i = 0; i < ids.length && !head; i++) {
        var sec = document.getElementById(ids[i]);
        if (sec) { var h = _headingNode(sec); if (h) { head = h; root = sec; } }
      }
      if (!head) return;
      var area = (root.tagName === 'SECTION' ? root : root.closest('section')) || root;
      var map = (d && d.section_headings) || {};
      var cleared = Object.prototype.hasOwnProperty.call(map, 'registry') && !String(map.registry || '').trim();
      /* Put back whatever an earlier draw hid for a cleared heading. */
      Array.prototype.forEach.call(area.querySelectorAll('[data-mp-headoff]'), function (e) { e.style.display = ''; e.removeAttribute('data-mp-headoff'); });
      if (cleared) {
        /* The heading goes, and with it every wrapper around it that holds
           nothing else the couple wrote - a frame, an oval, lace corners - but
           never the note or the gifts. */
        var note = area.querySelector('#registryInfo, #registryBody, #registryText, .registry-info, .registry-body');
        var grid = document.getElementById('registryGrid');
        var off = head;
        for (var a = head.parentElement; a && a !== area; a = a.parentElement) {
          if ((note && a.contains(note)) || (grid && a.contains(grid))) break;
          off = a;
        }
        off.style.display = 'none'; off.setAttribute('data-mp-headoff', '1');
      }
      /* The words, without a chevron from an earlier draw. */
      var old = head.querySelector('.mp-reg-chev'); if (old) old.parentNode.removeChild(old);
      var words = (head.textContent || '').trim() || REGISTRY_FALLBACK_LABEL;
      /* The link: the heading's own <a> if it is inside one (Regal Boho,
         Whimsical Romance, Heirloom Bloom), else one made inside the heading. */
      var link = head.closest('a');
      if (!link || !area.contains(link)) {
        link = head.querySelector('a.mp-registry-headlink');
        if (!link) {
          link = document.createElement('a');
          /* "registry" in the class: hideDeadCtas leaves registry links alone, and
             in the editor's preview this one has no address - registry links are
             inert there - so as "mp-reg-headlink" it was swept up as a dead
             button, taking the heading with it (Regal Boho, Vintage Love Story). */
          link.className = 'mp-registry-headlink';
          link.style.cssText = 'color:inherit;text-decoration:none;font:inherit;cursor:pointer;';
          head.textContent = '';
          head.appendChild(link);
        }
        link.textContent = words;
      } else {
        head.textContent = words;
      }
      if (_registryUrl) { link.setAttribute('href', _registryUrl); link.setAttribute('target', '_blank'); link.setAttribute('rel', 'noopener noreferrer'); }
      else if (link.classList.contains('mp-registry-headlink')) link.removeAttribute('href');
      var chev = document.createElement('span');
      chev.className = 'mp-reg-chev';
      chev.setAttribute('aria-hidden', 'true');
      chev.textContent = '\u203A';
      chev.style.cssText = 'display:inline-block;margin-left:0.3em;font-size:0.85em;line-height:1;text-decoration:none;';
      (link.contains(head) ? head : link).appendChild(chev);
      /* No other "view / see ... registry" control in the section. */
      Array.prototype.forEach.call(area.querySelectorAll('a, button, .registry-cta, .registry-btn, #registryCta, .mp-registry-more'), function (el) {
        if (el === link || el.contains(head) || head.contains(el)) return;
        if (/\b(view|see)\b[^.]{0,24}\bregistry\b/i.test(el.textContent || '') || el.classList.contains('mp-registry-more') ||
            el.id === 'registryCta' || el.classList.contains('registry-cta') || el.classList.contains('registry-btn')) {
          el.style.display = 'none'; el.setAttribute('data-mp-ctaoff', '1');
          /* ...and the wrapper it sat in, if it held nothing else - an empty
             button row still kept its margins (Coastal Chic, Modern Minimal). */
          var par = el.parentElement;
          if (par && par !== area && !par.contains(head) && par.children.length &&
              Array.prototype.every.call(par.children, function (c) { return c.style.display === 'none' || !c.getClientRects().length; }) &&
              !(par.textContent || '').replace(el.textContent || '', '').trim()) {
            par.style.display = 'none'; par.setAttribute('data-mp-ctaoff', '1');
          }
        }
      });
      /* A menu link pointing at a button just hidden (Vintage Love Story and Regal
         Boho link "Registry" to #registry-section, their old button) now points
         at the registry band itself - or the menus dropped Registry as a link
         to nowhere (owner, 11/02). Then the menus are checked again, and the
         phone menu rebuilt, since those ran earlier in this draw. */
      var moved = false;
      Array.prototype.forEach.call(area.querySelectorAll('[data-mp-ctaoff][id]'), function (el) {
        var links = document.querySelectorAll('a[href="#' + el.id + '"]');
        if (!links.length) return;
        if (!area.id) area.id = document.getElementById('registry-wrap') ? 'mp-registry' : 'registry-wrap';
        Array.prototype.forEach.call(links, function (a) {
          if (area.contains(a)) return;
          a.setAttribute('href', '#' + area.id); a.setAttribute('data-mp-retarget', el.id); moved = true;
        });
      });
      if (moved) {
        try { _navFollowsSections(); } catch (e) {}
        try { buildMobileNav(); } catch (e) {}
      }
    } catch (e) {}
  }

  /* CARDS SIDE BY SIDE START THEIR TEXT ON ONE LINE (owner, 11/02). A couple
     may make a card's title as large or bold as they like (Regal Boho's "Hotel"
     at x-large) and the page shows it so - but its taller line pushed that
     card's text below the card beside it (Flights). After each draw, cards in
     the same row are measured: where the text under the title starts, from the
     card's top; the shorter titles get room beneath them to match the tallest.
     Any page, any design; a card alone in its row is left as it is. */
  function _alignCardTitles() {
    try {
      Array.prototype.forEach.call(document.querySelectorAll('mp-t[data-mp-align]'), function (t) {
        t.style.paddingBottom = ''; t.style.display = ''; t.removeAttribute('data-mp-align');
      });
      var groups = [];
      Array.prototype.forEach.call(document.querySelectorAll('mp-t'), function (t) {
        if (!t.getClientRects().length || !(t.textContent || '').trim()) return;
        var card = t;
        while (card.parentElement && card.parentElement !== document.body) {
          var p = card.parentElement, n = 0;
          for (var k = 0; k < p.children.length; k++) if (p.children[k].querySelector && p.children[k].querySelector('mp-t')) n++;
          if (n >= 2) break;
          card = p;
        }
        if (!card.parentElement || card.parentElement === document.body || card === t) return;
        if (card.querySelector('mp-t') !== t) return;          // the card's own (first) title only
        var g = null;
        for (var i = 0; i < groups.length; i++) if (groups[i].parent === card.parentElement) { g = groups[i]; break; }
        if (!g) { g = { parent: card.parentElement, items: [] }; groups.push(g); }
        g.items.push({ card: card, title: t });
      });
      var textBelow = function (title, card) {
        var tw = document.createTreeWalker(card, NodeFilter.SHOW_TEXT), n, after = false;
        while ((n = tw.nextNode())) {
          if (title.contains(n)) { after = true; continue; }
          if (after && n.textContent.trim() && n.parentElement && n.parentElement.getClientRects().length) {
            var r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect().top;
          }
        }
        return null;
      };
      if (!groups.length) { try { console.info('[mp-cards] ' + TID + ' ' + MP_RUNTIME_BUILD + ' no side-by-side card titles found; titles on page: ' + JSON.stringify(Array.prototype.map.call(document.querySelectorAll('mp-t'), function (t) { return t.outerHTML.slice(0, 120); }))); } catch (e) {} }
      groups.forEach(function (g) {
        var rows = [];
        g.items.forEach(function (x) {
          x.top = x.card.getBoundingClientRect().top;
          var row = null;
          for (var i = 0; i < rows.length; i++) if (Math.abs(rows[i][0].top - x.top) < 6) { row = rows[i]; break; }
          if (row) row.push(x); else rows.push([x]);
        });
        rows.forEach(function (row) {
          if (row.length < 2) return;
          var max = 0;
          row.forEach(function (x) { var b = textBelow(x.title, x.card); x.off = b === null ? null : b - x.top; if (x.off !== null && x.off > max) max = x.off; });
          try {
            console.info('[mp-cards] ' + TID + ' ' + MP_RUNTIME_BUILD + ' row of ' + row.length + ' ' + JSON.stringify(row.map(function (x) {
              var c = getComputedStyle(x.title);
              var inner = x.title.querySelector('[style]'); var ic = inner ? getComputedStyle(inner) : null;
              return { title: (x.title.textContent || '').trim(), markup: x.title.outerHTML.slice(0, 220),
                       size: c.fontSize, weight: c.fontWeight, innerSize: ic ? ic.fontSize : '-', innerWeight: ic ? ic.fontWeight : '-',
                       textStartsAt: x.off === null ? '?' : Math.round(x.off), addedBelowTitle: x.off === null ? 0 : Math.round(Math.max(0, max - x.off)) };
            }), null, 1));
          } catch (e) {}
          row.forEach(function (x) {
            if (x.off === null) return;
            var diff = max - x.off;
            if (diff > 0.5) {
              x.title.style.display = 'inline-block';
              x.title.style.paddingBottom = diff.toFixed(1) + 'px';
              x.title.setAttribute('data-mp-align', '1');
            }
          });
        });
      });
    } catch (e) {}
  }
  (function () {
    var t = null;
    window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(_alignCardTitles, 150); });
    try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { _alignCardTitles(); }); } catch (e) {}
  })();

  /* DIAGNOSTICS (owner, 11/02): one console report per draw of what each font
     role is drawn in - so a choice that "looks different from the default" can
     be told apart: a different face, a fallback because a file did not load, or
     a different weight/size/spacing. Filter the console for [mp-fonts]. */
  function _fontDiagnostics() {
    try {
      var root = document.documentElement, cs = getComputedStyle(root);
      var sample = {
        heading: document.querySelector('h2, .section-title, .oval-title, h1'),
        body: document.querySelector('#storyText, .story-text, .our-story p, main p, p'),
        menu: document.querySelector('.top-nav a, nav a, .mp-mnav-panel a')
      };
      var own = {};
      Array.prototype.forEach.call(document.styleSheets, function (sh) {
        var rules; try { rules = sh.cssRules; } catch (e) { return; }
        Array.prototype.forEach.call(rules || [], function (r) {
          if (r.type === 5 && r.style) {
            var fam = String(r.style.getPropertyValue('font-family')).replace(/["']/g, '').trim();
            (own[fam] = own[fam] || []).push((r.style.getPropertyValue('font-weight') || '400').trim() + (/italic/.test(r.style.getPropertyValue('font-style')) ? 'i' : ''));
          }
        });
      });
      var faces = {};
      if (document.fonts && document.fonts.forEach) document.fonts.forEach(function (ff) {
        var fam = String(ff.family).replace(/["']/g, '').trim();
        (faces[fam] = faces[fam] || []).push(ff.weight + (ff.style === 'italic' ? 'i' : '') + ':' + ff.status);
      });
      var out = {};
      ['heading', 'body', 'menu'].forEach(function (role) {
        var el = sample[role]; if (!el) { out[role] = '(no sample element)'; return; }
        var c = getComputedStyle(el);
        var stack = c.fontFamily.split(',').map(function (x) { return x.replace(/["']/g, '').trim(); });
        var drawn = '(fallback: ' + stack[stack.length - 1] + ')';
        for (var i = 0; i < stack.length; i++) {
          var ok = false;
          try { ok = document.fonts && document.fonts.check(c.fontWeight + ' 16px "' + stack[i] + '"'); } catch (e) {}
          var hasFace = (faces[stack[i]] || []).some(function (x) { return /:loaded$/.test(x); });
          if (ok && (hasFace || !faces[stack[i]])) { drawn = stack[i]; break; }
        }
        out[role] = {
          element: el.tagName.toLowerCase() + (el.className ? '.' + String(el.className).split(' ')[0] : ''),
          fontFamily: c.fontFamily, drawnIn: drawn, weight: c.fontWeight, size: c.fontSize,
          letterSpacing: c.letterSpacing, transform: c.textTransform,
          faces: stack.slice(0, 2).map(function (f) { return f + ' -> ' + (own[f] ? 'ships own [' + own[f].join(',') + ']' : 'no own file') + ' | loaded faces [' + (faces[f] || []).join(',') + ']'; })
        };
      });
      out.vars = { '--menu-font': cs.getPropertyValue('--menu-font').trim(), '--body-font': cs.getPropertyValue('--body-font').trim(), '--heading-font': cs.getPropertyValue('--heading-font').trim() };
      out.google = window.__mpFontLog || '(no font choice this draw)';
      out.ownFilesFailedFetchedFromGoogle = window.__mpFontRescued || [];
      console.info('[mp-fonts] ' + TID + ' ' + MP_RUNTIME_BUILD + ' ' + JSON.stringify(out, null, 1));
    } catch (e) { console.info('[mp-fonts] report failed', e && e.message); }
  }

  /* COUPLE NAMES - their own Fonts setting (owner, 11/02): font and size. The
     names display is the hero's names (or initials), or Regal Boho's names over
     Our Story - not the small footer signature, which keeps the design's face.
     Its design face is read once, before any choice is written, and the names
     are always given either the chosen face (with the design's backups) or that
     design face - so Section Headings never moves them. Size scales the names'
     own size; the fitters start from it and still shrink long names to fit. */
  var NAME_SCALES = { small: 0.85, medium: 1, large: 1.15, 'very-large': 1.3 };
  var _namesScale = 1;
  function _namesEls() {
    var ids = [CFG.heroNamesId, 'heroCoupleNames', 'heroNames', 'heroInitialsWrap', 'storyNames'], out = [];
    ids.forEach(function (id) { var e = id && document.getElementById(id); if (e && out.indexOf(e) === -1) out.push(e); });
    return out;
  }
  function _isNamesEl(el) { return !!el && _namesEls().indexOf(el) > -1; }
  var _namesDesignFace = {};
  try { _namesEls().forEach(function (e) { _namesDesignFace[e.id] = getComputedStyle(e).fontFamily; }); } catch (e) {}
  function _applyNamesFont(cfg) {
    try {
      _namesScale = (cfg && cfg.size && NAME_SCALES[cfg.size]) || 1;
      window.__mpNamesScale = _namesScale;
      _namesEls().forEach(function (e) {
        var design = _namesDesignFace[e.id] || '';
        if (cfg && cfg.font) {
          var backups = design.split(',').slice(1).map(function (x) { return x.trim(); }).filter(Boolean).join(',') || 'serif';
          e.style.fontFamily = "'" + cfg.font + "'," + backups;
        } else if (design) e.style.fontFamily = design;
      });
    } catch (e) {}
  }

  /* BUTTON BACKGROUND (owner, 11/02). One colour for the site's buttons - RSVP,
     Book Now, the gift buttons - chosen in the Colors panel; empty leaves every
     design's buttons as designed. A filled button takes the same colour as its
     outline, and its lettering whichever of the couple's Text1 / Text2 reads
     better on it, so it stays within their palette. Runs after every draw and
     as gift cards render. */
  var _buttonBg = '';
  var BUTTON_TEXT = /^(book( now)?|purchase( this item)?|buy( this)?|contribute|give|send( rsvp)?|submit( rsvp)?|rsvp( now)?|find (my|your) (invitation|name|rsvp)|search|continue|next|add (a )?guest|save|view details)$/i;
  function _buttonColourFromData(d) {
    var c = (d && d.customization) || {};
    if (c.button_color) return c.button_color;
    var m = /--button\s*:\s*(#[0-9a-fA-F]{3,8})/.exec((d && d.custom_css) || '');
    return m ? m[1] : '';
  }
  function _isButton(el) {
    if (!el || el.closest('nav, .top-nav, .mp-mnav-panel, header .nav, .menu-drawer, #mp-dt-nav')) return false;
    if (el.matches('#rsvp button, #rsvp input[type=submit], .rsvp-section button, .travel-cta, .registry-card button, .registry-card a.registry-card-btn, .mp-reg-buy, [data-mp-btn]')) return true;
    var t = (el.textContent || el.value || '').replace(/\s+/g, ' ').trim();
    return el.matches('a, button, input[type=submit]') && t.length <= 30 && BUTTON_TEXT.test(t);
  }
  function _applyButtonColour(scope) {
    try {
      var root = scope || document;
      var els = Array.prototype.filter.call(root.querySelectorAll('a, button, input[type=submit], .travel-cta'), _isButton);
      els.forEach(function (el) {
        if (!_buttonBg) {
          if (el.getAttribute('data-mp-btnbg')) {
            el.style.backgroundColor = ''; el.style.borderColor = ''; el.style.color = ''; el.removeAttribute('data-mp-btnbg');
          }
          return;
        }
        var v = (TEMPLATE_COLOR_VARS[TID] || {}), cs = getComputedStyle(document.documentElement);
        var pickVar = function (x) { if (Array.isArray(x)) x = x[0]; return x ? cs.getPropertyValue(x).trim() : ''; };
        var parse = function (col) { var m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(col) || []; if (m.length) return { r: +m[1], g: +m[2], b: +m[3] };
          var h = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(col).trim()); if (!h) return null; var x = h[1].length === 3 ? h[1].replace(/(.)/g, '$1$1') : h[1];
          return { r: parseInt(x.slice(0, 2), 16), g: parseInt(x.slice(2, 4), 16), b: parseInt(x.slice(4, 6), 16) }; };
        var bg = parse(_buttonBg);
        var t1 = pickVar(v.ink) || '#000000', t2 = pickVar(v.ink2) || '#ffffff';
        var c1 = parse(t1), c2 = parse(t2);
        var text = (bg && c1 && c2) ? (contrastRatio(c1, bg) >= contrastRatio(c2, bg) ? t1 : t2) : '';
        el.style.backgroundColor = _buttonBg;
        el.style.borderColor = _buttonBg;
        if (text) el.style.color = text;
        el.setAttribute('data-mp-btnbg', '1');
      });
    } catch (e) {}
  }

  var _designButtonBgSeen = '';
  window.__mpDesignButtonBg = function () { return _designButtonBg(); };   // diagnostics
  function _designButtonBg() {
    if (_buttonBg && _designButtonBgSeen) return _designButtonBgSeen;
    var all = Array.prototype.filter.call(document.querySelectorAll('a, button, input[type=submit], .travel-cta'), function (e) { return _isButton(e) && e.getClientRects().length && !e.getAttribute('data-mp-btnbg'); });
    /* Gift buttons first, then RSVP, then any: buttons sit on different grounds,
       and these are the ones a couple thinks of as "the buttons". */
    var el = all.filter(function (e) { return e.closest('#registryGrid, .registry-card'); })[0] || all.filter(function (e) { return e.closest('#rsvp, .rsvp-section'); })[0] || all[0];
    if (!el) return _designButtonBgSeen;
    var toHex = function (c) { var m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(c || ''); if (!m || (m[4] !== undefined && +m[4] === 0)) return '';
      return '#' + [m[1], m[2], m[3]].map(function (x) { return ('0' + (+x).toString(16)).slice(-2); }).join(''); };
    var hex = '';
    for (var a = el; a && !hex; a = a.parentElement) hex = toHex(getComputedStyle(a).backgroundColor);
    _designButtonBgSeen = hex || '#ffffff';
    return _designButtonBgSeen;
  }

  function hydrate(d) {
    if (!d) return;
    try { _travelEmptyUndo(); } catch (e) {}
    GAP_FIELDS.forEach(function (f) { if (typeof d[f] === 'string') d[f] = _gapBreaks(d[f]); });
    /* MP-1008 (Firefox). Text saved from Firefox carries sizes as <font size="5">;
       written as the span Chrome would have saved, so a size shows the same
       whichever browser the couple edited in. */
    GAP_FIELDS.forEach(function (f) {
      if (typeof d[f] !== 'string' || d[f].indexOf('<font') === -1) return;
      var KW = { 1: 'x-small', 2: 'small', 3: 'medium', 4: 'large', 5: 'x-large', 6: 'xx-large', 7: 'xxx-large' };
      d[f] = d[f].replace(/<font\b([^>]*)>/gi, function (m, attrs) {
        var st = [], sz = /\bsize\s*=\s*["']?(\d)/i.exec(attrs), co = /\bcolor\s*=\s*["']?([^"'\s>]+)/i.exec(attrs), fa = /\bface\s*=\s*["']([^"']+)["']/i.exec(attrs);
        if (sz && KW[sz[1]]) st.push('font-size:' + KW[sz[1]]);
        if (co) st.push('color:' + co[1]);
        if (fa) st.push('font-family:' + fa[1]);
        return '<span' + (st.length ? ' style="' + st.join(';') + '"' : '') + '>';
      }).replace(/<\/font>/gi, '</span>');
    });
    _cleanPhotoLists(d);   // MP-942: empty entries out before any template reads them
    _switchesBeforeDraw(d); // sections switched back on come back; merged events follow The Wedding
    /* ONE Travel switch. Accommodations and Travel are one section fed by one
       box, and the editor has a single Travel switch that sends both keys - but
       the live site reads them from two record fields, and "Show Accomodations"
       has had no control since the merge, so it is false for many couples.
       Templates gate on one key or the other, and collapseEmptySections hides
       the merged band if EITHER is off: Travel switched on, Travel gone from
       the live site. Travel decides, before any template reads either. */
    try {
      if (d.menu_config && typeof d.menu_config === 'object' && 'travel' in d.menu_config) {
        d.menu_config.accommodations = d.menu_config.travel;
      }
    } catch (e) {}
    /* MP-919. ONE booking link, under the hotel, as in the editor (one box) and
       its preview. A backend that sends it as the flights link as well, or an
       old separate hotel link beside it, drew two Book Now buttons live against
       one in the preview. The couple's link is the hotel's; no flights link. */
    try {
      if (d.travel_url) {
        // Travel URL is where the editor saves the couple's link; an older
        // separate hotel link beside it is stale and gives way.
        d.accommodation_url = d.travel_url;
        d.travel_url = '';
      }
    } catch (e) {}
    if (_designRsvpLine === null) {
      try {
        var _dl0 = document.getElementById('rsvpDeadline');
        _designRsvpLine = _dl0 ? _dl0.innerHTML.trim() : '';
      } catch (e) { _designRsvpLine = ''; }
    }

    // 1. Gate screens first — these never fall through to the template.
    if (d.password_required) { renderPasswordScreen(coupleNames(d), d.password_hint); return; }
    if (d.not_published)     { renderComingSoon(coupleNames(d), d.celebration_date || ''); return; }

    window._weddingSlug = d.slug || _liveSlug || '';

    // Every template and the save-the-date screen read d.couple_names, so
    // normalise it here rather than in ten places.
    d.couple_names = coupleNames(d);

    /* Before markTitles, before any template sees the payload: the two fields
       downstream code reads have to exist by the time it reads them. */
    _splitTravelBlob(d);
    try { markTravelTitles(d); } catch (e) {}
    try { balanceFaqs(d); } catch (e) {}

    /* The couple's event order, taken from the payload before any template
       has had a chance to reshape it. Templates build their own array for the
       RSVP form and several drop everything except id, name and date, which
       is how the events ended up alphabetical with the Welcome Event last.
       Keyed by id and by name so either resolves. */
    _eventOrderFromPayload = {};
    (Array.isArray(d.events) ? d.events : []).forEach(function (ev, i) {
      if (!ev) return;
      var seq = (ev.sort_order != null && String(ev.sort_order).trim() !== '')
        ? Number(ev.sort_order) : (i + 1);
      if (ev.id) _eventOrderFromPayload[String(ev.id)] = seq;
      var nm = String(ev.name || ev.label || '').trim().toLowerCase();
      if (nm) _eventOrderFromPayload[nm] = seq;
    });

    // 2. RSVP entree options must be set before the template builds its blocks.
    if (d.rsvp_config && d.rsvp_config.entreesByEvent && typeof d.rsvp_config.entreesByEvent === 'object') {
      window._rsvpEntreeByEvent = d.rsvp_config.entreesByEvent;
    }
    if (d.rsvp_config && Array.isArray(d.rsvp_config.questions)) {
      window._rsvpQuestions = d.rsvp_config.questions;      // MP-628
    }
    if (d.rsvp_config && Array.isArray(d.rsvp_config.entrees) && d.rsvp_config.entrees.length) {
      window._rsvpEntreeOptions = d.rsvp_config.entrees
        .filter(Boolean)
        .map(function (e) { return { value: e, label: e }; });
    }

    // 3. Custom CSS + font, then hand off to the template's own layout code.
    //
    //    Reuse one element. hydrate() runs again on EVERY payload the editor
    //    posts, so appending appended a fresh <style> per keystroke; a long
    //    editing session left hundreds in the head for the browser to cascade
    //    on each repaint, which is a slow preview for no reason.
    if (d.custom_css) {
      var style = document.getElementById('mp-custom-css');
      if (!style) {
        style = document.createElement('style');
        style.id = 'mp-custom-css';
        document.head.appendChild(style);
      }
      /* The colour tones and flags live in this field as bare "--text2:#xxx;"
         declarations. They are STORAGE KEYS that applyCustomColors reads, not
         CSS the couple wrote: a bare declaration outside any selector is
         invalid and the browser drops the run, which can take a following rule
         with it. Strip them so only the couple's own CSS is injected.

         EVERY key, not a hand-listed five. This pattern matched --text,
         --text2 and --accent2 but not --bg, and not a bare --accent either:
         accent[0-9] REQUIRES a digit. Those two were added as storage keys
         when Site Background and Accent needed a way to reach the live site,
         and they then survived this strip and were injected as loose
         declarations - which did exactly what the comment above warns about.
         A couple opening the colour picker watched a band they had not touched
         go white, with its white text on it, because the rule painting that
         band had been dropped along with the invalid run.

         _STORAGE_KEYS is the one list. Anything written into this field has to
         be in it, and the suite checks that against what the editor writes. */
      var css = String(d.custom_css).replace(_STORAGE_KEY_RE, '').trim();
      if (style.textContent !== css) style.textContent = css;
    }
    // Per-role settings win. custom_font is the older single choice and stays
    // as the fallback so couples who made one keep it.
    if (!applyFontSettings(d)) applyCustomFont(d.custom_font);
    /* Independent of the two above: a couple can set a font on a word without
       ever touching the Design tab, so this must not sit behind either branch. */
    try { loadContentFonts(collectContentFonts(d)); } catch (e) {}
    applyCustomColors(d);

    // Toggling a section on should show something. Templates gate most sections
    // on BOTH the menu toggle and the content field, so a couple who switches
    // one on before writing anything sees nothing happen and reasonably
    // concludes the save failed. Fill any empty field whose section is switched
    // on from the template's own SAMPLE_DATA, and flag that placeholders are
    // showing. Gallery is excluded: photographs can't be substituted.
    try {
      var SAMPLE = window.SAMPLE_DATA || (typeof SAMPLE_DATA !== 'undefined' ? SAMPLE_DATA : null);
      if (SAMPLE && d.menu_config) {
        var FIELD_FOR = {
          story: 'story', wedding: 'weddings_info', other_events: 'events_info',
          accommodations: 'accommodation_info', travel: 'travel_info',
          faqs: 'faqs', things_to_do: 'things_to_do', registry: 'registry_info'
        };
        Object.keys(FIELD_FOR).forEach(function (toggle) {
          var field = FIELD_FOR[toggle];
          var on = d.menu_config[toggle];
          // Only when the field is ABSENT. An empty string is a decision the
          // couple made with the Clear button, and substituting sample copy over
          // it made Clear look broken: the editor emptied and the site did not.
          // The editor warns them a switched-on empty section will render blank.
          var never = d[field] === undefined || d[field] === null;
          if (on && never && SAMPLE[field]) {
            d[field] = SAMPLE[field];
            window.MP_SHOWING_PLACEHOLDERS = true;
          }
        });
      }
    } catch (e) {}

    window.MP_SHOWING_PLACEHOLDERS = window.MP_SHOWING_PLACEHOLDERS || false;

    // Before the template reads it: a first line the couple typed or pasted is
    // as much a title as one that arrived already in bold.
    try { ensureMarkerCss(); } catch (e) {}
    try { markTitles(d); } catch (e) {}

    try {
      /* Fill every hero slot from the couple's own photographs.

         Designs with a fixed row - Modern Minimal's three, Golden Hour's three -
         take hero_images in order and leave any slot they run out for on the
         template's SAMPLE picture. So a couple who uploaded one photo published
         a site with two stock ones beside it, and nothing said so.

         Cycling what they gave us fills every slot with something of theirs:
         one photo appears three times, two alternate, three appear once each.
         Repetition is the couple's own picture, which is theirs to repeat; a
         stock photograph is not licensed for their live site at all.

         Only for designs that declare a fixed count. A carousel takes as many
         as it is given and must not be padded, or it would loop one photo. */
      try {
        var _slots = CFG.heroSlots || 0;
        var _own = (d && Array.isArray(d.hero_images)) ? d.hero_images.filter(Boolean) : [];
        if (_slots > 1 && _own.length && _own.length < _slots) {
          /* MP-942. The first slot is the hero; the others cycle through the
             couple's OTHER photographs, and only fall back on the hero when it
             is the only one. Cycling all of them put the hero straight back
             in the third frame - hero, second, hero - when the second photo was
             right there to repeat instead: now hero, second, second. */
          var _rest = _own.length > 1 ? _own.slice(1) : _own;
          var _filled = [_own[0]];
          for (var _i = 1; _i < _slots; _i++) _filled.push(_rest[(_i - 1) % _rest.length]);
          d = Object.assign({}, d, { hero_images: _filled });
        }
      } catch (e) {}

      /* MP-455. Spots go back to what they held, then the design fills them
         as it always has; the placed photos go on afterwards. */
      _spotRestore();
      d = _spotListData(d);

      if (typeof window.hydrateTemplate === 'function') window.hydrateTemplate(d);
    } catch (err) {
      console.error('[site-runtime] hydrateTemplate failed:', err);
    }

    // Renames run before the mobile nav is built, so the drawer copies the new
    // labels rather than the template's originals.
    purgeSampleImages(d);
    applyPhotoSpots(d);
    try { _heroApplyPositions(); setTimeout(function () { try { _heroApplyPositions(); } catch (e) {} }, 60); } catch (e) {}

    applySectionHeadings(d);

    // After the template has drawn its own grid, so this replaces it rather
    // than racing it.
    try {
      var _gal = (d.gallery_images || []).map(function (g) {
        return typeof g === 'string' ? g : (g && g.url) || '';
      }).filter(Boolean);
      if (_gal.length) buildGalleryCarousel(_gal);
    } catch (e) {}

    // After any rename, so the editor is told what the page ends up saying.
    reportSectionHeadings(d);

    // The template has just written the couple's real names over the sample
    // ones. Anything longer than the sample can overflow, so check now.
    scheduleNameFit();

    // 5. RSVP deadline — one canonical accessor. Templates used to read three
    //    different keys, two of which the backend never sent.
    // ── RSVP deadline ────────────────────────────────────────────────────
    // Treated exactly like every other bit of template copy: the couple's
    // configured deadline replaces it, and until they set one the template's
    // own placeholder line stands.
    //
    // What it never does is derive a date. Falling back to the celebration date
    // produced "RSVP by [the wedding day]", and on records whose celebration
    // date disagrees with the event dates it printed a deadline contradicting
    // the schedule directly above it.
    var deadlineEl = document.getElementById('rsvpDeadline');
    if (deadlineEl) {
      /* Their own sentence wins outright. Each template words this line
         differently and the code below only ever swapped the DATE into that
         wording, so a couple who wanted to say something else could not. */
      /* MARKUP, not text. The RSVP box in the Content tab is the same rich-text
         editor as every other section, so it produces HTML: a typed space is
         &nbsp; and a line break is <br>. Writing it with textContent printed
         those literally - "&nbsp;" visible on the page (MP-909), and a <br>
         left standing in a box the couple had cleared (MP-905).

         _noteHtml strips the editor's trailing filler <br> and reports whether
         anything the couple would call text is left, so a cleared box falls
         through to the deadline and then to the template's own line rather than
         rendering its leftover markup. */
      var note = _noteHtml((d.rsvp_config && d.rsvp_config.note) || '');
      var deadline = (d.rsvp_config && d.rsvp_config.deadline) || d.rsvp_deadline || '';
      if (note) {
        /* NOT a return. This runs inside hydrate, not a helper of its own, so
           returning here would have skipped the mobile drawer, the footer and
           everything after it. */
        deadlineEl.innerHTML = note;
        deadlineEl.style.display = '';
      } else {
        /* The deadline in the design's own phrasing, or the design's line as
           shipped. ALWAYS written, never left: "leave it" meant leaving the
           previous note in the editor preview after the couple cleared it
           (MP-905), and the phrasing was read back off that same stale text. */
        /* The PAGE shows only what the couple has: their note, else the design's
           line with their deadline, else nothing - in the preview as on the live
           site. The "[your RSVP date]" hint is for the Content box alone; the
           report to the editor (reportSectionHeadings) still carries it. */
        var _empty = _rsvpEmptyLineHtml(d, false);
        deadlineEl.innerHTML = _empty;
        /* Nothing to say on the live site: the line goes, rather than leaving
           an empty gap or a sample date. */
        deadlineEl.style.display = _empty ? '' : 'none';
      }
    }

    // 5. Mobile navigation. Built from the links the template just rendered,
    //    so it has to run after hydrateTemplate. Skipped for save-the-date,
    //    where there's nowhere to navigate to.
    /* Before buildMobileNav, which copies the template's menu into the drawer:
       relabel the links to match the section headings and add one for any
       visible section that has none. */
    /* After the names are on the page and before the reveal, so the first
       thing seen is already the right size rather than a large name snapping
       smaller. */
    hideEmptyOptionalSections(d);
    styleThingsToDo(d.menu_config || {});

    fitHeroNames();
    watchHeroNames();

    syncMenuLinks(d);
    _recordSwitchHides(d);                         // which sections this draw hid because their switch is off
    try { _navFollowsSections(); } catch (e) {}   // menu links to sections that are not on the page go
    try { setTimeout(_alignCardTitles, 0); } catch (e) {}   // cards in a row start their text on one line
    try { _buttonBg = _buttonColourFromData(d); setTimeout(function () { _applyButtonColour(); }, 0); } catch (e) {}   // Button Background
    try { setTimeout(function () { window.__mpFontLog = null; }, 1200); setTimeout(_fontDiagnostics, 1000); } catch (e) {}   // [mp-fonts] report
    if (!isSaveTheDate(d) || _isPreview) buildMobileNav();
    /* ...and again once the draw has settled: some sections are put away by a
       later step of the same draw (Black Tie's Need to Knows), after the menus
       were made, which left a phone link to a section no longer there. */
    (function (_d) {
      var again = function () {
        _recordSwitchHides(_d);      // sections put away by a later step of this draw
        try { _navFollowsSections(); } catch (e) {}
        try { if (!isSaveTheDate(_d) || _isPreview) buildMobileNav(); } catch (e) {}
      };
      setTimeout(again, 80); setTimeout(again, 450);
    })(d);

    // 6. Save the Date trims the fully-rendered page down to its hero. It runs
    //    AFTER hydrateTemplate so the announcement uses the template's real
    //    hero — photo, type and colours — rather than a generic card. It is
    //    skipped in the editor (no slug): the mode governs what guests see, not
    //    what the couple can build and preview.
    /* Deliberately NOT in the editor preview. The preview is there to show the
       couple the site they are building; Save the Date hides almost all of it,
       which makes the panel look broken while they are still editing sections
       they cannot see. clearSaveTheDate still runs so that switching the mode
       off on the live site restores everything it hid. */
    if (!_isPreview && isSaveTheDate(d)) applySaveTheDate(d);
    else clearSaveTheDate();

    // 7. Registry links, then the MyPlanning.ai footer.
    wireRegistryLinks(d);
    /* Not in Save the Date. This sets its own section's display from the menu
       toggle, and it runs AFTER the announcement has hidden everything - so on
       a Save the Date page it put Things to Do back on screen underneath the
       announcement (MP-561). Anything below that reads a menu toggle and shows
       a section has to be skipped in this mode for the same reason. */
    if (_isPreview || !isSaveTheDate(d)) hydrateThingsToDo(d);
    hydrateRegistryPreview(d);
    renderBrandFooter();

    // A Book Now with no link behind it is a broken button, and the booking link
    // is optional by design, so any call to action still pointing at nothing is
    // hidden. MP-336.
    //
    // AFTER the registry is wired, not before. The registry title ships as
    // href="#" and only becomes a real link in wireRegistryLinks — running the
    // sweep first hid the couple's registry link on every template, leaving a
    // menu entry pointing at an empty section.
    layOutRegistry();
    _registryHeadingLink(d);   // the heading is the link, with a chevron
    hideDeadCtas();

    /* After the template has built itself, so a section it populated from its
       own markup is still taken down when the couple's copy is empty. */
    collapseEmptySections(d);
    applyPanelToFixedCopy(d);    // MP-910: after the template has drawn the copy

    // Both paths wait for the hero. The preview needs it as much as the live
    // site: its placeholder lifts on the ack, and the ack now comes from
    // reveal(), so it waits for the photograph too.
    revealWhenHeroReady();
  }

  /* ==========================================================================
     LOADING SCREEN
     ========================================================================== */
  function showLoading() {
    var p = CFG.loading || CFG.palette;
    /* Never the generic 'cursive' as the fallback: while the template's script
       face is still downloading, Windows draws 'cursive' as Comic Sans, and a
       password-protected site - which always shows this screen while its data
       is fetched - opened on a large Comic Sans "Your celebration awaits".
       Georgia stands in instead, and the words are held back (below) until
       the real face is ready. */
    var _face = String(CFG.fonts.display || '').replace(/,\s*cursive\s*$/i, '') + ', Georgia, serif';
    document.body.innerHTML =
      '<style>@keyframes mpPulse{0%,100%{opacity:0.35}50%{opacity:1}}' +
      // The motif is static — no rotation, no pulse.
      '@keyframes mpSlide{0%{left:-100%}50%{left:0}100%{left:100%}}' +
      '@media(prefers-reduced-motion:reduce){.mp-motif{animation:none!important}}</style>' +
      '<div style="min-height:100vh;display:flex;flex-direction:column;align-items:center;' +
        'justify-content:center;gap:24px;background:' + p.bg + ';color:' + p.ink + '">' +
        (CFG.loadingImage
          ? '<img class="mp-motif" src="' + CFG.loadingImage + '" alt="" ' +
            'style="width:72px;height:72px;object-fit:contain">'
          : '') +
        '<p id="mp-loading-words" style="font-family:' + _face.replace(/"/g, '&quot;') + ';font-size:1.6rem;margin:0;' +
          'visibility:hidden;animation:mpPulse 2.2s ease-in-out infinite">Your celebration awaits</p>' +
        '<div style="width:120px;height:1px;background:' + p.rule + ';position:relative;overflow:hidden;border-radius:999px">' +
          '<div style="position:absolute;left:-100%;top:0;width:100%;height:100%;background:' + p.accent + ';' +
            'animation:mpSlide 1.8s ease-in-out infinite"></div>' +
        '</div>' +
      '</div>';
    document.body.classList.remove('hydrating');
    document.body.style.visibility = 'visible';
    /* The words appear once the template's own face is loaded - or after
       1.2s, in Georgia - never in a stand-in face first. */
    var _shown = false;
    var _show = function () {
      if (_shown) return; _shown = true;
      var w = document.getElementById('mp-loading-words');
      if (w) w.style.visibility = 'visible';
    };
    setTimeout(_show, 1200);
    try {
      var first = (String(CFG.fonts.display || '').match(/'([^']+)'/) || [])[1];
      if (first && document.fonts && document.fonts.load) {
        document.fonts.load('1.6rem "' + first + '"').then(function (list) {
          if (list && list.length) _show();
        }, function () {});
      } else { _show(); }
    } catch (e) { _show(); }
  }

  /* ==========================================================================
     BOOT
     ========================================================================== */
  /* The site opens at its top - the hero - not wherever a visit last ended.
     A menu link is a plain #anchor, so clicking "The Main Event" put
     #events-primary into the address; reopening or reloading that address,
     from history or a bookmark, then landed on The Main Event, and a reload
     restored the old scroll position on top of that. Menu clicks now scroll
     without writing the anchor into the address, and the browser's own scroll
     restoration is off. A link deliberately made to a section (…/couple#rsvp
     in an invitation) still opens there - only the menu stops leaving them. */
  /* An address that ends in a section the page does not show - a #anchor left
     by an old menu click (Modern Minimal's Travel link pointed at
     #accommodations, a hidden anchor), or one for a section since switched off
     - opened somewhere unrelated: the browser could not land on it and stayed
     wherever it was. Run at reveal, once it is known what is visible: such an
     anchor is dropped and the page opens at its top. A link to a section that
     IS shown is left alone. */
  function dropDeadAnchor() {
    try {
      if (_isPreview || !location.hash || location.hash.length < 2) return;
      var t = null;
      try { t = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (e) {}
      var shown = !!t && t.getClientRects().length > 0 &&
                  getComputedStyle(t).visibility !== 'hidden' && t.getBoundingClientRect().height > 2;
      if (shown) return;
      history.replaceState(history.state, '', location.pathname + location.search);
      window.scrollTo(0, 0);
    } catch (e) {}
  }

  function keepAddressClean() {
    try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) {}
    document.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target && e.target.closest ? e.target.closest('a[href^="#"]') : null;
      if (!a) return;
      var id = (a.getAttribute('href') || '').slice(1);
      if (!id) return;
      var t = document.getElementById(id);
      if (!t) return;
      e.preventDefault();
      try { t.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (err) { t.scrollIntoView(); }
      try { if (location.hash) history.replaceState(history.state, '', location.pathname + location.search); } catch (err) {}
    }, false);
  }

  function boot() {
    keepAddressClean();
    // Editor preview: no slug. Wait for a HYDRATE_TEMPLATE postMessage from the
    // Softr block; fall back to the template's SAMPLE_DATA if none arrives.
    if (_isPreview) {
      // MP-285. reveal() used to run FIRST, so the editor's preview painted the
      // template's built-in sample couple before the real payload arrived and
      // the couple watched someone else's names for a beat. Reveal after the
      // first hydrate instead, and tell the parent when that has happened so it
      // can drop its own placeholder at the same moment.
      //
      // In a finally block on purpose: if hydrate throws we still reveal, so a
      // bad payload shows a sample-data page rather than a permanently blank one.
      var got = false;

      // Ask for the payload NOW. This runs while the document is still parsing,
      // long before load, so the editor can answer before the fallback below
      // has any chance to fire. The editor also still sends on load, which
      // covers a frame that was already up when the listener was attached.
      mpMark('asked');
      try { parent.postMessage({ type: 'MP_PREVIEW_READY' }, '*'); } catch (err) {}

      var settle = function (payload, isPlaceholder) {
        /* MP-313. A template card showing the design's own SAMPLE (the editor
           sends no payload to cards on a desktop) takes the section switches
           the card asks for in its address (?sections=story:0,gallery:1,...):
           the switches picking this design would give - or, for the design
           already chosen, the couple's own - rather than every section the
           sample happens to have. Never applied over a real payload. */
        if (isPlaceholder && payload) {
          try {
            var _spec = new URLSearchParams(location.search).get('sections');
            if (_spec) {
              var _mc = Object.assign({}, payload.menu_config || {});
              _spec.split(',').forEach(function (pair) {
                var kv = pair.split(':'); if (kv.length !== 2 || !kv[0]) return;
                _mc[kv[0]] = kv[1] === '1';
                if (kv[0] === 'travel') _mc.accommodations = kv[1] === '1';
              });
              payload = Object.assign({}, payload, { menu_config: _mc });
            }
          } catch (e) {}
        }
        _previewSampleOnly = !!isPlaceholder;
        mpMark(isPlaceholder ? 'fallback' : 'payload');
        mpMark('hydrated');
        /* MP-310 (preview/thumbnails). This was:
             try { hydrate(payload); } finally { reveal(); }
           and that finally is the preview's copy of the window._reveal bug that
           was just fixed for live. hydrate() ENDS with revealWhenHeroReady(),
           which returns immediately having only registered load handlers — so
           the synchronous reveal() straight after it removed body.hydrating
           before the couple's photograph had arrived. That is the flash.

           Worth being explicit, because I had this wrong at first: the preview
           is NOT uncovered. body.hydrating {visibility:hidden} lives in every
           template's head <style> and applies here exactly as on live; only the
           extra #mp-veil element is live-only. Nothing needed adding. The cover
           was being lifted too early.

           reveal() now runs only on the paths that would otherwise leave a
           permanently blank frame — a hydrate that threw, or a payload hydrate()
           refuses (`if (!d) return`, which reveals nothing). A hydrate that
           succeeded already reveals through revealWhenHeroReady(), which caps
           its own wait at 2.5s so a slow or broken photograph cannot hang it.

           The gate screens (password, Coming Soon, not found) reveal themselves
           via screenShell -> liftVeil + body.className = '', so their early
           returns out of hydrate() are already covered. */
        try {
          if (!payload) {
            /* MP-855. A null payload means "show the template, not their site" -
               the editor sends it when a thumbnail is standing in for the design
               rather than the couple's data. It used to only reveal, and on
               three templates that showed a hero and nothing else.

               Black Tie, Golden Hour and Heirloom Bloom ship nine, eleven and
               nine of their sections as style="display:none", waiting for
               hydrateTemplate to switch on the ones the couple has turned on.
               The other seven ship three or four, so they look complete whether
               hydrate runs or not - which is exactly why only those three were
               reported, and why it reads as a browser bug rather than a missing
               call.

               The template's own SAMPLE_DATA is what a design looks like with
               nothing filled in, and it is already the shape used by the
               backstop below. isPlaceholder, so _previewSampleOnly stays true
               and nothing downstream mistakes a sample for the couple's own. */
            var _sample = window.SAMPLE_DATA;
            if (_sample && typeof window.hydrateTemplate === 'function') {
              _previewSampleOnly = true;
              hydrate(_sample);
            } else {
              reveal();
            }
          }
          else hydrate(payload);
        } catch (err) {
          try { console.warn('[site-runtime] preview hydrate failed:', err); } catch (e) {}
          reveal();
        }
        /* Last-resort backstop. revealWhenHeroReady always settles within 2.5s,
           and the template's own timer only removes #mp-veil — it does not clear
           body.hydrating — so this is the only thing standing between an
           unforeseen stall and a frame the editor never gets to show. */
        setTimeout(reveal, 6000);
      };
      window.addEventListener('message', function (e) {
        if (!e.data) return;
        if (e.data.type === 'HYDRATE_TEMPLATE') {
          got = true;
          settle(e.data.payload);
          return;
        }
        if (e.data.type === 'MP_SECTION_CHANGE') {
          var sk = e.data.section, sl = e.data.label, so = e.data.on;
          // A menu-only toggle changes the navigation, not the page, so there
          // is nothing on screen to outline.
          if (e.data.noteOnly) {
            try { _floatSectionNote(sl, so); } catch (err) {}
            return;
          }
          /* Measure before the hydrate that follows hides it. */
          if (!so) { try { markSection(sk, sl, false); } catch (err) {} }
          else {
            /* Switched on: it may not be in the DOM yet, so wait for the
               payload to land before marking. */
            setTimeout(function () { try { markSection(sk, sl, true); } catch (err) {} }, 260);
          }
          return;
        }
        if (e.data.type === 'MP_HERO_EDIT') {
          try { if (e.data.on) _heroStartEdit(); } catch (err) {}
          return;
        }
        if (e.data.type === 'MP_SPOT_EDIT') {
          try { if (e.data.on) _spotStartEdit(); } catch (err) {}
          return;
        }
        if (e.data.type === 'MP_SPOT_DRAG') {
          try { if (_spotEdit) _spotSetDrag(!!e.data.on); } catch (err) {}
          return;
        }
        /* Chrome does not deliver a drag that began in the editor to this page
           at all (it keeps drags from crossing between sites inside one tab),
           so the editor catches the drag over the preview itself and sends the
           pointer's position here. This page says which spot that is, lights
           it, and scrolls when the pointer nears the top or bottom edge. */
        if (e.data.type === 'MP_SPOT_POINT') {
          try {
            if (!_spotEdit || !_spotDragLive()) return;
            var px = Number(e.data.x), py = Number(e.data.y);
            if (isFinite(py) && py >= 0) {
              var edge = 56, vh = window.innerHeight;
              /* 'instant': the designs set smooth scrolling on the page, and a
                 smooth scroll restarted on every message barely moves at all. */
              var dy = py < edge ? -28 : (py > vh - edge ? 28 : 0);
              if (dy) {
                try { window.scrollBy({ top: dy, left: 0, behavior: 'instant' }); }
                catch (err2) { window.scrollBy(0, dy); }
              }
            }
            var hitP = (isFinite(px) && isFinite(py) && px >= 0 && py >= 0) ? _spotAt(px, py) : null;
            _spotBoxes.forEach(function (b) { b.node.classList.toggle('mp-spot-over', b === hitP); });
            _spotSayOver(hitP && hitP.sp ? hitP.sp : null);
          } catch (err) {}
          return;
        }
        if (e.data.type === 'MP_SCROLL_TO') {
          /* A scroll asked for in the same tick as a toggle would run before the
             section had been shown, and a scroll asked for while the payload is
             still in flight would run before it exists at all. Retry for a
             short while rather than firing once and missing. */
          var key = e.data.section;
          var tries = 0;
          var attempt = function () {
            var done = false;
            try { done = scrollToSection(key); } catch (err) {}
            if (!done && ++tries < 12) setTimeout(attempt, 120);
            else if (window.MP_DEBUG) {
              console.log('[site-runtime] scroll to ' + key + (done ? ' ok' : ' failed: no visible anchor'));
            }
          };
          if (window.requestAnimationFrame) {
            requestAnimationFrame(function () { requestAnimationFrame(attempt); });
          } else {
            setTimeout(attempt, 32);
          }
        }
      });
      // Longer than 800ms: that was routinely beaten by the editor's
      // load-then-post round trip once there were eleven frames on a page, and
      // losing the race meant showing sample data. This is a backstop for a
      // template opened with no editor at all, not part of the normal path.
      /* A template card the editor tells to show its SAMPLE (?sample=1 - desktop
         cards, which are sent no data) draws it at once: it waited the whole
         2.5s for a message that never comes, then up to 2.5s more for the hero
         photo - why the cards loaded slower than the preview (owner, 11/02). */
      var _sampleNow = false;
      try { var _qp = new URLSearchParams(location.search); _sampleNow = _qp.get('thumbnail') === '1' && _qp.get('sample') === '1'; } catch (e) {}
      setTimeout(function () {
        if (!got) settle(window.SAMPLE_DATA || {}, true);
      }, _sampleNow ? 0 : 2500);
      return;
    }

    /* SERVED WITH THE PAGE. /api/site resolves the slug on the server, returns
       the right template, and inlines the payload into its <head> - so there is
       no shell, no redirect, and no round-trip to make here. The address bar is
       the couple's own URL from the first byte rather than reading
       template-pressedpetals.html for the length of the download.

       First, ahead of the stash: if both are present the inlined copy is the
       one that came with this document, and the stash is from an older visit.

       Absent on a gated site even when the rest is served this way - the
       password gate must be passed before the data exists. The fetch below
       still covers that. */
    try {
      if (window.MP_SITE_DATA && typeof window.MP_SITE_DATA === 'object') {
        _trace('boot', 'server-inlined MP_SITE_DATA');
        hydrate(window.MP_SITE_DATA);
        return;
      }
    } catch (e) {}

    // Live site. index.html hands the payload over in sessionStorage to avoid a
    // second round-trip. The key is KEPT rather than deleted so a refresh on a
    // password-protected site doesn't dead-end at the gate.
    //
    // But it was kept for the whole browser session, so once a tab had loaded a
    // site, every later visit in that tab replayed the same payload. A couple
    // who changed their fonts or colours and saved then went to look at the live
    // site and saw the old ones, apparently forever — the changes had saved
    // correctly and were simply never fetched again. MP-354.
    //
    // The handoff is only useful for the moment right after index.html fetched
    // it, so it now expires: fresh enough to skip the duplicate round-trip,
    // stale enough that a later visit asks the server again.
    var STASH_MAX_AGE_MS = 60000;
    var key = 'weddingData_' + _liveSlug;
    var stashed = null;
    try { stashed = sessionStorage.getItem(key); } catch (e) {}

    if (stashed) {
      try {
        var parsed = JSON.parse(stashed);
        var stampedAt = Number(parsed && parsed._mpStashedAt) || 0;

        // No stamp means index.html has just handed this over, one redirect ago.
        // That payload is fresh by definition and is exactly the round-trip the
        // handoff exists to save — my expiry check was discarding it, so every
        // visit refetched and the address stayed on the template file. Use it,
        // then delete the key so it can never be replayed later.
        if (!stampedAt) {
          try { sessionStorage.removeItem(key); } catch (e2) {}
        } else if ((Date.now() - stampedAt) > STASH_MAX_AGE_MS) {
          try { sessionStorage.removeItem(key); } catch (e2) {}
          throw new Error('stale');
        }
        _trace('boot', 'sessionStorage stash');
        hydrate(parsed);
        if (window.location.search.indexOf('slug=') !== -1) {
          try { window.history.replaceState({}, parsed.couple_names || '', '/' + _liveSlug); } catch (e) {}
        }
        return;
      } catch (e) {
        try { sessionStorage.removeItem(key); } catch (e2) {}
      }
    }

    showLoading();
    fetch(API + '/wedding-site/' + encodeURIComponent(_liveSlug) +
          (_pwdParam ? '?password=' + encodeURIComponent(_pwdParam) : ''))
      .then(function (r) {
        if (r.status === 404) throw new Error('not-found');
        if (!r.ok) throw new Error('http-' + r.status);
        return r.json();
      })
      .then(function (d) {
        if (!d.password_required && !d.not_published) {
          try {
            d._mpStashedAt = Date.now();
            sessionStorage.setItem(key, JSON.stringify(d));
          } catch (e) {}
        }
        hydrate(d);
        // Same tidy-up as the handoff path. Without it the address stayed on
        // the template file, which is what the couple sees and shares.
        if (window.location.search.indexOf('slug=') !== -1) {
          try {
            window.history.replaceState({}, d.couple_names || '', '/' + _liveSlug);
          } catch (e) {}
        }
      })
      .catch(function () { renderNotFound(); });
  }

  /* ==========================================================================
     EXPORTS — inline onclick= handlers in the generated RSVP markup need these
     on window, and templates call buildRsvpBlocks from hydrateTemplate.
     ========================================================================== */
  window.buildRsvpBlocks = buildRsvpBlocks;
  window.onNameInput = onNameInput;
  window.checkShowSubmit = checkShowSubmit;
  window.addExtraGuest = addExtraGuest;
  window.submitRSVP = submitRSVP;
  window.lookupGuest = lookupGuest;
  window.lookupGuestById = lookupGuestById;
  window.renderHousehold = renderHousehold;
  window.clearHousehold = clearHousehold;
  window.showAmbiguousMatches = showAmbiguousMatches;
  window.applyCustomFont = applyCustomFont;
  /* Deliberately NOT `reveal`. Eight templates end hydrateTemplate with
     _reveal(), and hydrateTemplate is called from hydrate() at the top — so
     binding this to reveal() lifted the veil mid-hydrate and defeated the whole
     MP-310 hero wait below. It also fired TEMPLATE_HYDRATED early, which made
     the editor drop its placeholder while the photograph was still arriving,
     and it ran before layOutRegistry/hideDeadCtas, so a dead CTA got a frame of
     screen time. Golden Hour and Heirloom Bloom don't call it, which is exactly
     why those two were the only templates not flashing.

     hydrate() always finishes with revealWhenHeroReady(), including when
     hydrateTemplate throws (its call is wrapped), so the template's call is
     redundant rather than load-bearing and is safe to ignore. The head-script
     timer still backstops a runtime that never runs at all.

     Kept as a function, not deleted: the templates call it, and an undefined
     _reveal would throw at the end of every hydrate. */
  window._reveal = function () { /* intentionally a no-op — see above */ };
  window.MP = {
    config: CFG,
    hydrate: hydrate,
    applySaveTheDate: applySaveTheDate,
    clearSaveTheDate: clearSaveTheDate,
    wireRegistryLinks: wireRegistryLinks,
    hydrateRegistryPreview: hydrateRegistryPreview,
    hydrateThingsToDo: hydrateThingsToDo,
    fitCoupleNames: fitCoupleNames,
    scrollToSection: scrollToSection,
    applySectionHeadings: applySectionHeadings,
    buildMobileNav: buildMobileNav,
    renderBrandFooter: renderBrandFooter,
    renderComingSoon: renderComingSoon,
    renderPasswordScreen: renderPasswordScreen,
    renderNotFound: renderNotFound,
    fmtDate: fmtDate,
    coupleNames: coupleNames
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
