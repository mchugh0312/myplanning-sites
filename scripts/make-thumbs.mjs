// Retakes the ten template pictures the Website editor shows on a computer
// (public/thumbs/<design>.jpg). Run it after a design's look changes:
//
//   npm install --no-save puppeteer
//   node scripts/make-thumbs.mjs                 # all ten
//   node scripts/make-thumbs.mjs goldenhour      # one or more by name
//
// Then commit public/thumbs and bump THUMBS_VERSION in the Website block so
// browsers fetch the new pictures.
//
// Each picture is the design's own sample page, laid out exactly as the editor
// card lays it out (a 552 x 2400 frame), cut to the part a card shows (the top
// 1436), and saved 640 wide.
//
// NOTE: written Dec 30, 2026 to match how the first set was captured by hand.
// It has not been run yet; check the first pictures it makes against the ones
// in public/thumbs before relying on it.
import puppeteer from 'puppeteer';

const BASE = process.env.THUMBS_BASE || 'https://weddings.myplanning.ai';
const STORY_ON = ['pressedpetals', 'modernminimal', 'whimsicalromance', 'regalboho', 'vintagelovestory'];
const ALL = ['pressedpetals', 'heirloombloom', 'modernminimal', 'goldenhour', 'coastalchic',
  'sageandstill', 'blacktietimeless', 'whimsicalromance', 'regalboho', 'vintagelovestory'];
const W = 552, FRAME_H = 2400, SHOW_H = 1436, SCALE = 640 / W;

const sections = (t) =>
  `story:${STORY_ON.includes(t) ? 1 : 0},wedding:1,other_events:1,travel:1,faqs:1,things_to_do:0,` +
  `gallery:${t === 'vintagelovestory' ? 1 : 0},registry:1,rsvp:1`;

const names = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
const browser = await puppeteer.launch();
try {
  for (const t of names) {
    if (!ALL.includes(t)) { console.error('Unknown design: ' + t); continue; }
    const page = await browser.newPage();
    await page.setViewport({ width: W, height: FRAME_H, deviceScaleFactor: SCALE });
    await page.goto(`${BASE}/template-${t}.html?thumbnail=1&sample=1&sections=${encodeURIComponent(sections(t))}`,
      { waitUntil: 'networkidle0', timeout: 60000 });
    // The sample page reveals itself once its top photo has arrived.
    await page.waitForFunction(() => !document.body.classList.contains('hydrating'), { timeout: 30000 }).catch(() => {});
    // A slideshow is stopped on its first slide, so the picture is not caught mid-change.
    await page.evaluate(() => {
      try {
        if (window._carouselTimer) { clearInterval(window._carouselTimer); window._carouselTimer = null; }
        if (typeof window.goToSlide === 'function') window.goToSlide(0, true);
        if (window._carouselTimer) { clearInterval(window._carouselTimer); window._carouselTimer = null; }
      } catch (e) {}
    });
    await new Promise((r) => setTimeout(r, 2500));
    await page.screenshot({
      path: `public/thumbs/${t}.jpg`, type: 'jpeg', quality: 84,
      clip: { x: 0, y: 0, width: W, height: SHOW_H },
    });
    console.log('saved public/thumbs/' + t + '.jpg');
    await page.close();
  }
} finally {
  await browser.close();
}
