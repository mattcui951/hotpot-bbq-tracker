import { expect, test, type Page } from '@playwright/test';
import { POT_ART } from '../src/art';

type Part = 'broth' | 'meat' | 'sauce' | 'service';
const DIR = { broth: [-1, -1], meat: [1, -1], sauce: [-1, 1], service: [1, 1] } as const;

let errors: string[];
let foreign: string[];
test.beforeEach(async ({ page }) => {
  errors = [];
  foreign = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('request', (r) => !/^(http:\/\/127\.0\.0\.1:4631\/|data:)/.test(r.url()) && foreign.push(r.url()));
  await page.goto('/');
});
test.afterEach(() => {
  expect(errors).toEqual([]);
  expect(foreign).toEqual([]);
});

/** The screen point `distance` inner radii from the centre, on the diagonal of a quarter. */
async function at(page: Page, part: Part, distance: number) {
  const box = (await page.getByTestId('pot-surface').boundingBox())!;
  const d = (distance * POT_ART.radius * box.width) / Math.SQRT2;
  return { x: box.x + POT_ART.centerX * box.width + DIR[part][0] * d, y: box.y + POT_ART.centerY * box.height + DIR[part][1] * d };
}
async function touch(page: Page, part: Part, distance: number) {
  const p = await at(page, part, distance);
  await page.touchscreen.tap(p.x, p.y);
}
/** A real touch slide in Chromium (CDP). Playwright's WebKit can only tap, so it slides with the mouse. */
async function finger(page: Page, part: Part, from: number) {
  const chromium = page.context().browser()!.browserType().name() === 'chromium';
  const cdp = chromium ? await page.context().newCDPSession(page) : null;
  let p = await at(page, part, from);
  if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] });
  else {
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
  }
  return {
    async move(distance: number) {
      p = await at(page, part, distance);
      if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] });
      else await page.mouse.move(p.x, p.y, { steps: 4 });
    },
    async lift() {
      if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      else await page.mouse.up();
    },
  };
}
async function slide(page: Page, part: Part, from: number, to: number) {
  const f = await finger(page, part, from);
  await f.move(to);
  await f.lift();
}
const value = (page: Page, name: string) => expect(page.getByRole('slider', { name }));
const rate = (page: Page) => page.getByRole('button', { name: 'Rate' }).tap();
const save = (page: Page) => page.getByRole('button', { name: 'Save' });
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('hotpot-bbq-tracker')!));

async function fillMoney(page: Page) {
  await page.getByLabel('Bill total').fill('231.40');
  await page.getByLabel('People').fill('4');
  await page.getByRole('button', { name: /^More/ }).tap();
  await page.getByLabel('Alcohol on the bill').fill('36.00');
  await page.getByLabel('For next time').fill('Order the made-up tripe');
}

test('a whole rating stays after reload', async ({ page }) => {
  await expect(page.getByText('Not rated yet')).toBeVisible();
  await rate(page);
  await expect(save(page)).toBeDisabled();
  await slide(page, 'broth', 0.2, 0.85);
  await value(page, 'Broth').toHaveAttribute('aria-valuetext', '9 out of 10');
  await touch(page, 'meat', 0.45);
  await value(page, 'Meat').toHaveAttribute('aria-valuetext', '5 out of 10');
  await page.getByRole('button', { name: 'Sauce bar: none' }).tap();
  await slide(page, 'service', 0.3, 0.65);
  await fillMoney(page);
  await expect(page.locator('output')).toHaveText('$46 each');
  await expect(page.getByText('Alcohol $36.00, tip 15%, Order the made-up tripe')).toBeVisible();
  await save(page).tap();
  await expect(page.getByRole('status')).toContainText('Saved');
  await page.reload();
  await expect(page.getByText('Broth 9, meat 5, sauce bar none, service 7')).toBeVisible();
  await expect(page.locator('.price')).toHaveText('$46 each');
  await expect(page.getByText('Order the made-up tripe')).toBeVisible();
  await expect(page.getByText(/^This rating took \d+ seconds?$/)).toBeVisible();
  expect((await stored(page)).visits[0]).toMatchObject({
    bill: 23140, people: 4, alcohol: 3600, tip: 15, currency: 'CAD', who: 'me', type: 'hotpot',
    scores: { broth: 9, meat: 5, sauce: 'none', service: 7 },
  });
  await page.getByRole('button', { name: 'Delete all test ratings' }).tap();
  await page.getByRole('button', { name: 'Keep' }).tap();
  await expect(page.locator('li')).toHaveCount(1);
  await page.getByRole('button', { name: 'Delete all test ratings' }).tap();
  await page.getByRole('button', { name: 'Delete', exact: true }).tap();
  await expect(page.getByText('Not rated yet')).toBeVisible();
});

test('a draft survives reload, and back keeps it', async ({ page }) => {
  await rate(page);
  await touch(page, 'broth', 0.75);
  await page.getByLabel('Bill total').fill('80');
  await page.waitForTimeout(1200);
  await page.reload();
  await expect(page.getByText('Not saved yet')).toBeVisible();
  await value(page, 'Broth').toHaveAttribute('aria-valuenow', '8');
  await expect(page.getByLabel('Bill total')).toHaveValue('80');
  expect((await stored(page)).draft.ms).toBeGreaterThan(1000);
  await page.getByRole('button', { name: 'Back' }).tap();
  await rate(page);
  await value(page, 'Broth').toHaveAttribute('aria-valuenow', '8');
  await save(page).tap();
  await expect(page.locator('.price')).toHaveText('No price yet');
});

test('a filled quarter only moves from the edge of its filling', async ({ page }) => {
  await rate(page);
  await touch(page, 'broth', 0.45);
  await touch(page, 'broth', 0.9);
  await slide(page, 'broth', 0.1, 0.9);
  await value(page, 'Broth').toHaveAttribute('aria-valuenow', '5');
  await slide(page, 'broth', 0.55, 0.75);
  await value(page, 'Broth').toHaveAttribute('aria-valuenow', '8');
  // 9 and 10 can also be taken anywhere between the edge and the rim.
  await touch(page, 'meat', 0.85);
  await touch(page, 'meat', 0.99);
  await value(page, 'Meat').toHaveAttribute('aria-valuenow', '10');
});

test('None, Clear, Undo and the keyboard', async ({ page }) => {
  await rate(page);
  const undo = page.getByRole('button', { name: 'Undo' });
  await expect(undo).toBeDisabled();
  await page.getByRole('button', { name: 'Meat: none' }).tap();
  await value(page, 'Meat').toHaveAttribute('aria-valuetext', 'none');
  await expect(save(page)).toBeEnabled();
  await page.getByRole('button', { name: 'Meat: clear' }).tap();
  await value(page, 'Meat').toHaveAttribute('aria-valuetext', 'not scored');
  await expect(save(page)).toBeDisabled();
  await undo.tap();
  await value(page, 'Meat').toHaveAttribute('aria-valuetext', 'none');
  await undo.tap();
  await value(page, 'Meat').toHaveAttribute('aria-valuetext', 'not scored');
  await expect(undo).toBeDisabled();
  const broth = page.getByRole('slider', { name: 'Broth' });
  await broth.press('End');
  await broth.press('ArrowDown');
  await value(page, 'Broth').toHaveAttribute('aria-valuenow', '9');
  await broth.press('Home');
  await value(page, 'Broth').toHaveAttribute('aria-valuenow', '1');
  await broth.press('Delete');
  await value(page, 'Broth').toHaveAttribute('aria-valuetext', 'not scored');
});

test('money: note alone and too much alcohol keep Save inactive', async ({ page }) => {
  await rate(page);
  await page.getByRole('button', { name: /^More/ }).tap();
  await page.getByLabel('For next time').fill('Sit by the window');
  await expect(save(page)).toBeDisabled();
  await page.getByLabel('Bill total').fill('40');
  await page.getByLabel('People').fill('2');
  await expect(save(page)).toBeEnabled();
  await page.getByLabel('Alcohol on the bill').fill('36');
  await expect(page.getByRole('alert')).toHaveText('The alcohol is more than the bill');
  await expect(page.locator('output')).toHaveText('-');
  await expect(save(page)).toBeDisabled();
});

test('Undo after saving reopens the draft, and two fast taps give one visit', async ({ page }) => {
  await rate(page);
  await touch(page, 'broth', 0.75);
  await fillMoney(page);
  await page.waitForTimeout(1100);
  await save(page).tap();
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click({ delay: 0, timeout: 3000, trial: true });
  await page.waitForTimeout(600);
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).tap();
  await value(page, 'Broth').toHaveAttribute('aria-valuenow', '8');
  await expect(page.getByLabel('Bill total')).toHaveValue('231.40');
  await expect(page.getByLabel('People')).toHaveValue('4');
  let data = await stored(page);
  expect(data.visits).toHaveLength(0);
  expect(data.draft).toMatchObject({ alcohol: '36.00', note: 'Order the made-up tripe' });
  expect(data.draft.ms).toBeGreaterThan(1000);
  await save(page).scrollIntoViewIfNeeded();
  const box = (await save(page).boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.touchscreen.tap(x, y);
  await page.touchscreen.tap(x, y);
  data = await stored(page);
  expect(data.visits).toHaveLength(1);
  expect(data.draft).toBeNull();
  await expect(page.getByRole('status')).toBeHidden({ timeout: 12_000 });
});

test('unreadable ratings are kept aside', async ({ page }) => {
  // Put there as the next page loads: the page being left writes its own data when hidden.
  await page.addInitScript(() => localStorage.setItem('hotpot-bbq-tracker', '{oops'));
  await page.reload();
  await expect(page.getByText('The saved ratings could not be read. A copy was kept.')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('hotpot-bbq-tracker.unreadable'))).toBe('{oops');
});

test('a failed write says so and keeps the screen', async ({ page }) => {
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new Error('full');
    };
  });
  await rate(page);
  await touch(page, 'broth', 0.45);
  await expect(page.getByText('This phone did not save it')).toBeVisible();
  await value(page, 'Broth').toHaveAttribute('aria-valuenow', '5');
});

test('invalid text is kept, explained after the field, and blocks Save', async ({ page }) => {
  await rate(page);
  await touch(page, 'broth', 0.45);
  const bill = page.getByLabel('Bill total');
  const amount = page.getByText('Type an amount like 231.40');
  const whole = page.getByText('Type a whole number, 1 to 99');
  await bill.fill('23x');
  await expect(save(page)).toBeDisabled();
  await expect(amount).toBeHidden();
  await page.getByLabel('People').focus();
  await expect(amount).toBeVisible();
  await page.getByLabel('People').fill('100');
  await expect(whole).toBeHidden();
  await save(page).tap({ force: true });
  await expect(whole).toBeVisible();
  expect((await stored(page)).visits).toHaveLength(0);
  await bill.fill('80');
  await page.getByLabel('People').fill('2');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.locator('output')).toHaveText('$40 each');
  await page.getByRole('button', { name: /^More/ }).tap();
  await page.getByLabel('Alcohol on the bill').fill('3x');
  await expect(page.locator('output')).toHaveText('-');
  await expect(save(page)).toBeDisabled();
  await page.getByRole('button', { name: /^More/ }).tap();
  await expect(amount).toBeVisible();
  await page.reload();
  await expect(amount).toBeVisible();
  await page.getByRole('button', { name: /^More/ }).tap();
  await expect(page.getByLabel('Alcohol on the bill')).toHaveValue('3x');
  await page.getByLabel('Alcohol on the bill').fill('');
  await expect(save(page)).toBeEnabled();
});

test('the Saved bar does not cover Rate at 390 x 664', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await rate(page);
  await touch(page, 'broth', 0.45);
  await fillMoney(page);
  await save(page).tap();
  const rateBox = (await page.getByRole('button', { name: 'Rate' }).boundingBox())!;
  const bar = (await page.getByRole('status').boundingBox())!;
  expect((await page.locator('.pot').boundingBox())!.width).toBe(300);
  expect(rateBox.y + rateBox.height).toBeLessThanOrEqual(bar.y);
});

test('time stops on Place, an unchanged draft goes on Back, and Delete all takes the draft', async ({ page }) => {
  const back = () => page.getByRole('button', { name: 'Back' }).tap();
  await rate(page);
  await back();
  expect((await stored(page)).draft).toBeNull();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Rate' })).toBeVisible();
  await rate(page);
  await touch(page, 'broth', 0.45);
  await back();
  const before = (await stored(page)).draft.ms;
  await page.waitForTimeout(1500);
  await rate(page);
  await back();
  expect((await stored(page)).draft.ms - before).toBeLessThan(1000);
  await page.getByRole('button', { name: 'Delete all test ratings' }).tap();
  await page.getByRole('button', { name: 'Delete', exact: true }).tap();
  expect(await stored(page)).toMatchObject({ visits: [], draft: null, tip: 15 });
});

test('a second tab does not overwrite newer data', async ({ page, context }) => {
  await rate(page);
  await touch(page, 'broth', 0.45);
  const other = await context.newPage();
  await other.goto('/');
  await value(other, 'Broth').toHaveAttribute('aria-valuenow', '5');
  await save(other).tap();
  // The first tab takes the saved visit and leaves its stale draft.
  await expect(page.locator('li')).toHaveCount(1);
  // Leaving both pages (the hidden write) keeps it.
  await page.reload();
  await other.reload();
  await expect(page.locator('li')).toHaveCount(1);
  expect((await stored(page)).draft).toBeNull();
  await rate(other);
  await touch(other, 'meat', 0.45);
  await rate(page);
  await value(page, 'Meat').toHaveAttribute('aria-valuenow', '5');
});

test('reduced motion stops the drift and the rim flash', async ({ page }) => {
  const animation = (selector: string) => page.locator(selector).first().evaluate((e) => getComputedStyle(e).animationName);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await rate(page);
  await touch(page, 'broth', 0.99);
  expect(await animation('.liquid')).toBe('drift');
  expect(await animation('.flash')).toBe('flash');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await touch(page, 'meat', 0.99);
  expect(await animation('.liquid')).toBe('none');
  expect(await animation('.flash')).toBe('none');
  await expect(page.locator('.flash')).toHaveCSS('opacity', '0');
});

test('a second finger is ignored and a cancelled touch restores the value', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'real multi-touch and cancel need CDP');
  await rate(page);
  const cdp = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', ...touchPoints: { x: number; y: number; id: number }[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const first = async (d: number) => ({ ...(await at(page, 'broth', d)), id: 1 });
  const second = async (d: number) => ({ ...(await at(page, 'meat', d)), id: 2 });
  const number = page.getByTestId('finger-number');

  await send('touchStart', await first(0.45));
  await send('touchStart', await first(0.45), await second(0.85));
  await send('touchMove', await first(0.45), await second(0.95));
  await expect(number).toHaveText('5');
  await value(page, 'Meat').toHaveAttribute('aria-valuetext', 'not scored');
  await send('touchEnd');
  await value(page, 'Broth').toHaveAttribute('aria-valuenow', '5');
  await value(page, 'Meat').toHaveAttribute('aria-valuetext', 'not scored');

  await send('touchStart', await first(0.5));
  await send('touchMove', await first(0.85));
  await expect(number).toHaveText('9');
  await send('touchCancel');
  await expect(number).toBeHidden();
  await value(page, 'Broth').toHaveAttribute('aria-valuenow', '5');
  // Neither made an undo step: one Undo empties the pot.
  await page.getByRole('button', { name: 'Undo' }).tap();
  await value(page, 'Broth').toHaveAttribute('aria-valuetext', 'not scored');
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
});

for (const height of [664, 553]) {
  test(`the rating screen does not scroll at height ${height}`, async ({ page }) => {
    await page.setViewportSize({ width: height === 664 ? 390 : 375, height });
    const overflow = () => page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    await rate(page);
    await expect(save(page)).toBeInViewport({ ratio: 1 });
    expect(await overflow()).toBeLessThanOrEqual(0);
    // The tallest case: "Not saved yet", a full summary line and the alcohol warning.
    await touch(page, 'broth', 0.45);
    await page.getByRole('button', { name: /^More/ }).tap();
    await page.getByLabel('Bill total').fill('10');
    await page.getByLabel('Alcohol on the bill').fill('36');
    await page.getByRole('button', { name: /^More/ }).tap();
    await page.reload();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(save(page)).toBeInViewport({ ratio: 1 });
    expect(await overflow()).toBeLessThanOrEqual(0);
    await page.getByLabel('Bill total').fill('1x');
    await page.getByLabel('People').fill('0');
    await page.getByRole('button', { name: /^More/ }).tap();
    await page.getByLabel('Alcohol on the bill').fill('3x');
    await page.getByRole('button', { name: /^More/ }).tap();
    await page.reload();
    await expect(page.getByRole('alert')).toHaveCount(2);
    await expect(save(page)).toBeInViewport({ ratio: 1 });
    expect(await overflow()).toBeLessThanOrEqual(0);
    for (const target of await page.locator('button, input:not([type=radio])').all()) {
      const box = (await target.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    }
  });
}

test('screenshots', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'taken once, at 390 x 664 and deviceScaleFactor 2');
  const shot = async (name: string) => {
    await page.waitForTimeout(600);
    await page.screenshot({ path: `check/${name}.png` });
  };
  await shot('1-place-before');
  await rate(page);
  await shot('2-rate-before');
  await touch(page, 'broth', 0.85);
  const f = await finger(page, 'meat', 0.3);
  await f.move(0.45);
  await shot('3-rate-half-finger-down');
  await f.lift();
  await touch(page, 'sauce', 0.75);
  await touch(page, 'service', 0.65);
  await shot('6-rate-full');
  await fillMoney(page);
  await page.getByLabel('For next time').blur();
  await shot('4-rate-more-open');
  await save(page).tap();
  await shot('5-place-saved');
  await rate(page);
  await touch(page, 'broth', 0.85);
  await touch(page, 'meat', 0.45);
  await page.getByRole('button', { name: 'Sauce bar: none' }).tap();
  await shot('7-rate-none-and-not-scored');
});
