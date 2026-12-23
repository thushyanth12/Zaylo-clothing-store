// Run with node tests/store.cjs after installing playwright-core and its browsers.
const pw = require('playwright-core');
const assert = require('node:assert/strict');
const url = require('node:url').pathToFileURL(__dirname + '/../index.html').href;

async function test(engine) {
  const browser = await pw[engine].launch();
  const p = await browser.newPage({
    viewport: { width: 320, height: 568 },
    timezoneId: 'America/New_York',
    hasTouch: true,
    reducedMotion: 'reduce',
  });
  const errors = [];
  const $ = (sel) => p.locator(sel).first();
  const click = (sel) => $(sel).click();
  const contains = async (sel, value) =>
    assert.ok(
      (await $(sel).innerText()).includes(value),
      sel + ' expected ' + value + ' in ' + (await $(sel).innerText()),
    );
  p.on('pageerror', (e) => errors.push(e.message));
  p.setDefaultTimeout(5000);
  try {
    await p.clock.setFixedTime(new Date('2026-12-20T06:30:00Z'));
    await p.goto(url);
    await p.evaluate(() => document.fonts.ready);
    assert.equal(await p.locator('main > section').count(), 10);
    assert.equal(await p.locator('.product-card').count(), 14);
    assert.ok(await $('#heroSecondaryCta').evaluate(el =>
      el.getBoundingClientRect().bottom <= document.querySelector('.mobile-bottom-nav').getBoundingClientRect().top));
    await click('#heroSecondaryCta');
    await p.waitForSelector('[data-nav="catalogue"].is-active');
    await click('.brand-mark');
    await p.waitForSelector('[data-nav="hero"].is-active');
    await click('#mobileMenuBtn');
    await click('#mobileDrawer a[href="#fitting"]');
    assert.equal(await $('#mobileDrawer').isVisible(), false);
    for (const width of [
      320, 359, 360, 375, 380, 381, 390, 412, 430, 480, 481, 540, 640, 641, 720, 768, 769, 900, 1024, 1025,
      1180, 1181, 1280, 1366, 1440, 1536, 1920, 2560,
    ]) {
      const heights = { 641: 480, 769: 480, 900: 600, 1025: 690, 1180: 590,
        1280: 720, 1366: 768, 1536: 695, 1920: 1080, 2560: 1440 };
      await p.setViewportSize({ width, height: heights[width] || 844 });
      await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      const issues = await p.evaluate(() => {
        const failures = [];
        if (document.documentElement.scrollWidth > innerWidth) failures.push('overflow');
        const visible = selector => !!document.querySelector(selector).getClientRects().length;
        const mobile = matchMedia('(max-width: 768px)').matches;
        const hasDrawer = matchMedia('(max-width: 1024px)').matches;
        if (visible('#mobileWishlistBtn') === hasDrawer || visible('#mobileMenuBtn') !== hasDrawer) failures.push('header wishlist');
        if (visible('#heroOfferCard') === mobile) failures.push('hero offer');
        const rect = selector => document.querySelector(selector).getBoundingClientRect();
        const gutter = rect('.catalogue-section .section-heading').left;
        if (mobile) {
          const photo = document.querySelector('#heroStage').getBoundingClientRect();
          const title = document.querySelector('#heroTitle').getBoundingClientRect();
          if (title.top < photo.bottom || visible('#heroPrimaryCta') || !visible('#heroSecondaryCta'))
            failures.push('mobile hero');
          for (const sel of ['.sets-header', '.strips-track', '.reel-top', '.lookbook-header',
            '.compare-frame', '.showroom-section', '.fitting-card', '.footer-grid']) {
            if (Math.abs(rect(sel).left - gutter) > 1) failures.push(sel + ' inset');
          }
          if (rect('.reel-section').bottom - rect('.reel-progress-bar').bottom > 50)
            failures.push('fabric guide bottom spacing');
          if (document.querySelector('.night-card.is-loop-copy')?.getClientRects().length)
            failures.push('repeated mobile events');
          if (matchMedia('(max-width: 640px)').matches) {
            for (const selector of ['#dateChips', '#timeChips']) {
              const chips = [...document.querySelector(selector).children];
              if (chips.some(chip => chip.offsetHeight !== chips[0].offsetHeight ||
                chip.scrollWidth > chip.clientWidth + 1 || chip.scrollHeight > chip.clientHeight + 1))
                failures.push(selector + ' sizing');
            }
          }
        } else {
          for (const sel of ['.workshop-content', '.sets-header', '.strips-track', '.reel-top',
            '.reel-viewport', '.offer-card', '.fitting-card', '.footer-grid']) {
            if (Math.abs(rect(sel).left - gutter) > 1) failures.push(sel + ' desktop inset');
          }
          if (!hasDrawer && rect('.catalogue-filters').height > innerHeight - 88)
            failures.push('filter panel too tall');
          if (visible('.book-container') && rect('.book-container').top < rect('.lookbook-header').bottom)
            failures.push('book overlaps chapter controls');
          const track = document.querySelector('.showroom-track');
          const period = parseFloat(track.style.getPropertyValue('--loop-distance'));
          if (!period || track.offsetWidth - period < rect('.showroom-marquee').width)
            failures.push('gap at end of events');
          const cards = [...document.querySelectorAll('.reel-card')];
          const limit = rect('.reel-viewport').right;
          if (!cards.some(card => Math.abs(card.getBoundingClientRect().right - limit) < 1))
            failures.push('fabric guide edge');
        }
        const boxes = [
          '.site-header',
          '.catalogue-toolbar',
          '.sort-select',
          '.filter-toggle-btn',
          '.card-add-btn',
          '.hero-offer-card',
          '.mobile-bottom-nav',
        ];
        for (const el of document.querySelectorAll(boxes.join(','))) {
          const r = el.getBoundingClientRect();
          if (r.left < -1 || r.right > innerWidth + 1) failures.push(el.className);
        }
        const rows = new Map();
        for (const el of document.querySelectorAll('.product-card')) {
          const y = Math.round(el.getBoundingClientRect().y);
          const pos = ['.product-card-title', '.product-card-price', '.card-add-btn'].map(
            (s) => el.querySelector(s).getBoundingClientRect().top,
          );
          if (rows.has(y) && pos.some((v, i) => Math.abs(v - rows.get(y)[i]) > 2))
            failures.push('card alignment');
          rows.set(y, pos);
        }
        return failures;
      });
      assert.deepEqual(issues, [], engine + ' ' + width + 'px ' + issues.join(', '));
    }
    await p.setViewportSize({ width: 390, height: 844 });
    await click('#filterToggleBtn');
    await p.getByRole('button', { name: 'XL', exact: true }).click();
    await click('#filterDrawerClose');
    await click('.card-add-btn');
    await click('#cartPopupViewBag');
    await contains('#bagSheetList', 'Size XL');
    await click('.bag-dec');
    await click('#bagSheetClose');
    await click('#filterToggleBtn');
    await click('#filterResetBtn');
    await click('#filterDrawerClose');
    await click('.product-wishlist-btn');
    await click('#mobileMenuBtn');
    await contains('#drawerWishlistCount', '1');
    await click('#drawerWishlistBtn');
    assert.equal(await $('#mobileDrawer').isVisible(), false);
    assert.equal(await $('#mobileMenuBtn').getAttribute('aria-expanded'), 'false');
    await click('#wishlistSheetList img');
    assert.equal(await p.locator('.bottom-sheet-backdrop:visible').count(), 1);
    await contains('#sheetProductTitle', 'Waxed Canvas');
    await p.keyboard.press('Escape');
    assert.ok(await $('#wishlistSheetBackdrop').isVisible());
    await click('#wishlistSheetClose');
    assert.equal(await p.getByRole('button', { name: 'Add to cart', exact: true }).count(), 14);
    await click('.card-add-btn');
    assert.equal(await $('#productSheetBackdrop').isVisible(), false);
    await contains('#headerBagCount', '1');
    await click('#cartPopupViewBag');
    await contains('#bagSheetList', 'Size not selected');
    await click('.bag-inc');
    await click('.bag-size-edit');
    await p.locator('.sheet-size-chip').nth(1).click();
    await click('#sheetAddToBagBtn');
    await contains('#bagSheetList', 'Size M');
    await contains('#headerBagCount', '2');
    await click('.bag-dec');
    await click('.bag-dec');
    await click('#bagSheetClose');
    await click('.product-card-media img');
    await click('#sheetAddToBagBtn');
    await contains('#headerBagCount', '0');
    await p.locator('.sheet-size-chip').nth(1).click();
    await click('#sheetAddToBagBtn');
    await click('#cartPopupViewBag');
    await contains('#bagSheetList', 'Size M');
    await click('.bag-dec');
    await click('#bagSheetClose');
    for (const [i, sizes, amount] of [
      [0, ['XL'], '2,199'],
      [1, ['M', '32'], '2,399'],
      [2, ['L', 'S'], '1,799'],
      [3, ['M', 'L'], '3,899'],
    ]) {
      await p.locator('.set-bottom button').nth(i).click();
      for (const [j, size] of sizes.entries())
        await p.locator('.size-group').nth(j).getByRole('button', { name: size, exact: true }).click();
      await click('#sheetAddToBagBtn');
      await click('#cartPopupViewBag');
      await contains('#mobileBarTotal', amount);
      if (i === 0) {
        await contains('#bagSheetList', 'Waffle Knit Wool Scarf');
        await click('.bag-inc');
        await contains('#mobileBarTotal', '4,398');
        await contains('#headerBagCount', '4');
        await click('.bag-dec');
      }
      await click('.bag-dec');
      await click('#bagSheetClose');
    }
    await click('#dateChips button');
    assert.equal(await p.locator('#timeChips button:enabled').count(), 3);
    assert.ok(await p.locator('#timeChips button').last().isDisabled());
    await click('#timeChips button:enabled');
    await click('.zone-card');
    await click('#fittingForm button[type=submit]');
    await contains('#formSuccess', 'No appointment');
    await click('#guestPlus');
    assert.equal(await $('#formSuccess').isVisible(), false);
    await p.setViewportSize({ width: 641, height: 480 });
    await click('#chapterChips button:nth-child(3)');
    await contains('.mobile-lookbook-card', 'Knitwear');
    await p.setViewportSize({ width: 1440, height: 900 });
    for (let i = 0; i < 4; i++) await click('#reelNext');
    assert.ok(await $('#reelNext').isDisabled());
    await contains('#reelCounter', '05–08 / 08');
    await p.waitForFunction(() => Math.abs(
      document.querySelector('.reel-card:last-child').getBoundingClientRect().right -
      document.querySelector('.reel-viewport').getBoundingClientRect().right
    ) < 1);
    await $('#catalogSearchInput').fill('scarf');
    await click('#chapterChips button:nth-child(3)');
    await p.waitForFunction(
      () =>
        document.querySelector('.chapter-chip.is-active')?.textContent === 'Knitwear' &&
        document.querySelector('.book-leaf').style.transform.includes('-180'),
    );
    assert.deepEqual(errors, []);
    console.log(engine, 'PASS');
  } catch (e) {
    console.error(engine, errors, e);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}
Promise.all(['chromium', 'webkit', 'firefox'].map(test));
