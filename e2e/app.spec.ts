import { expect, test, type Page } from '@playwright/test';

let errors: string[];
let foreign: string[];
test.beforeEach(async ({ page }) => {
  errors = [];
  foreign = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('request', (r) => !/^(http:\/\/127\.0\.0\.1:4632\/|data:)/.test(r.url()) && foreign.push(r.url()));
  await page.goto('/');
});
test.afterEach(() => {
  expect(errors).toEqual([]);
  expect(foreign).toEqual([]);
});

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const tap = (page: Page, name: string | RegExp) => button(page, name).tap();
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('hotpot-bbq-tracker')!));
const rate = (page: Page) => tap(page, 'Rate this dinner');
const heading = (page: Page, name: string) => expect(page.getByRole('heading', { name })).toBeVisible();
/** The question for a part is up and takes answers. */
async function on(page: Page, part: string) {
  await heading(page, `How was the ${part.toLowerCase()}?`);
  await page.waitForTimeout(350);
}
/** Answers in order, "Broth 9" or "Meat none" or "Sauce bar skip". */
async function answers(page: Page, ...list: string[]) {
  for (const item of list) {
    const [, part, value] = /^(.*) (\w+)$/.exec(item)!;
    await on(page, part);
    await tap(page, value === 'none' ? 'There was none' : value === 'skip' ? 'Skip' : item);
  }
}
async function keys(page: Page, ...list: string[]) {
  for (const key of list) await tap(page, key);
}
async function typeBill(page: Page, people = 4) {
  await keys(page, '2', '3', '1', '4', '0');
  await expect(page.getByLabel('Bill', { exact: true })).toHaveText('$231.40');
  await tap(page, `${people} people`);
}
async function typeDrinks(page: Page) {
  await tap(page, 'Take off drinks');
  await heading(page, 'Drinks, menu price');
  await keys(page, '3', '6', '00');
}
const each = (page: Page) => page.locator('.result p');
const save = (page: Page) => button(page, /^Save( without a price)?$/);
const whole = ['Broth 9', 'Meat 5', 'Sauce bar 8', 'Service 7'];
const names = (page: Page) => page.locator('.landing li').evaluateAll((rows) => rows.map((r) => (r as HTMLElement).dataset.name));
const tile = (page: Page, part: string) => page.locator('.tile', { hasText: part }).locator('strong');
/** At least 8px between the lowest keys and Save. */
async function apart(page: Page) {
  const lowest = (await button(page, 'Delete').boundingBox())!;
  expect((await save(page).boundingBox())!.y - (lowest.y + lowest.height)).toBeGreaterThanOrEqual(7.9);
}
/** Leave above Skip, 52px and 8px apart, centred, and on top of nothing. */
async function middleClear(page: Page) {
  const [leave, skip] = [(await button(page, 'Leave').boundingBox())!, (await button(page, 'Skip').boundingBox())!];
  expect([leave.width, leave.height, skip.width, skip.height, skip.y - leave.y - leave.height].map(Math.round)).toEqual([52, 52, 52, 52, 8]);
  const size = page.viewportSize()!;
  expect(Math.abs(leave.x + 26 - size.width / 2)).toBeLessThan(1);
  expect(Math.abs((leave.y + skip.y + 52) / 2 - size.height / 2)).toBeLessThan(1);
  for (const other of await page.locator('.face h2, .face button, .face .given').all()) {
    const o = (await other.boundingBox())!;
    for (const m of [leave, skip]) {
      expect(o.x < m.x + m.width && m.x < o.x + o.width && o.y < m.y + m.height && m.y < o.y + o.height, await other.innerText()).toBe(false);
    }
  }
}
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);

test('a whole rating stays after closing and reopening', async ({ page, context }) => {
  await expect(page.getByText('Not rated yet')).toBeVisible();
  await rate(page);
  await answers(page, ...whole);
  await typeBill(page);
  await expect(each(page)).toHaveText('$58 each');
  await tap(page, 'Save');
  await expect(page.getByRole('status')).toHaveText('Saved');
  await expect(page.locator('.end dd')).toHaveText(['9', '5', '8', '7']);
  await expect(page.locator('.each')).toHaveText('$58 each');
  await expect(page.getByText(/^That took \d+ seconds?$/)).toBeVisible();
  await page.getByLabel('For next time').fill('Order the made-up tripe');
  expect((await stored(page)).visits[0]).toMatchObject({
    bill: 23140, people: 4, alcohol: null, tip: 15, currency: 'CAD', who: 'me', type: 'hotpot', note: 'Order the made-up tripe',
    scores: { broth: 9, meat: 5, sauce: 8, service: 7 },
  });
  await page.close();
  const again = await context.newPage();
  await again.goto('/');
  await expect(tile(again, 'Broth')).toHaveText('9');
  await expect(again.locator('.latest')).toContainText('$58 each, ');
  await expect(again.getByText('Next time: Order the made-up tripe')).toBeVisible();
  await expect(again.getByText('Broth 9, meat 5, sauce bar 8, service 7')).toBeVisible();
  await tap(again, 'Delete all test ratings');
  await tap(again, 'Keep');
  await expect(again.locator('li')).toHaveCount(1);
  await tap(again, 'Delete all test ratings');
  await tap(again, 'Delete');
  await expect(again.getByText('Not rated yet')).toBeVisible();
});

test('closed in the middle of question 3 and on the bill, then continued', async ({ page }) => {
  await rate(page);
  await answers(page, 'Broth 9', 'Meat 5');
  await on(page, 'Sauce bar');
  await page.reload();
  await expect(page.getByText('Not saved yet')).toBeVisible();
  await answers(page, 'Sauce bar 8');
  await expect(page.getByText('Not saved yet')).toBeHidden();
  await answers(page, 'Service 7');
  await keys(page, '2', '3', '1', '4', '0');
  await page.waitForTimeout(1100);
  await page.reload();
  await expect(page.getByText('Not saved yet')).toBeVisible();
  await expect(page.getByLabel('Bill', { exact: true })).toHaveText('$231.40');
  expect((await stored(page)).draft).toMatchObject({ step: 4, way: 'me', bill: 23140 });
  expect((await stored(page)).draft.ms).toBeGreaterThan(1000);
});

test('a double tap on a number scores one part only', async ({ page }) => {
  await rate(page);
  await on(page, 'Broth');
  const box = (await button(page, 'Broth 9').boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.touchscreen.tap(x, y);
  await page.touchscreen.tap(x, y);
  await heading(page, 'How was the meat?');
  await page.touchscreen.tap(x, y); // still within the first 300 ms
  await page.waitForTimeout(700);
  expect((await stored(page)).draft).toMatchObject({ step: 1, scores: { broth: 9, meat: null } });
});

test('None, Skip, Next, Back and taking an answer away', async ({ page }) => {
  await rate(page);
  await on(page, 'Broth');
  await tap(page, 'Back');
  expect((await stored(page)).draft).toBeNull();
  await rate(page);
  await answers(page, 'Broth 9', 'Meat none', 'Sauce bar skip');
  await on(page, 'Service');
  await tap(page, 'Back');
  await on(page, 'Sauce bar');
  await tap(page, 'Back');
  await on(page, 'Meat');
  await expect(button(page, 'There was none')).toHaveAttribute('aria-pressed', 'true');
  await tap(page, 'There was none');
  await page.waitForTimeout(500);
  await heading(page, 'How was the meat?');
  await expect(button(page, 'There was none')).toHaveAttribute('aria-pressed', 'false');
  await tap(page, 'Skip');
  await on(page, 'Sauce bar');
  await tap(page, 'Back');
  await on(page, 'Meat');
  await tap(page, 'Back');
  await on(page, 'Broth');
  await tap(page, 'Next');
  await on(page, 'Meat');
  await tap(page, 'Back');
  await on(page, 'Broth');
  await tap(page, 'Broth 9');
  await page.waitForTimeout(500);
  await expect(button(page, 'Skip')).toBeVisible();
  await tap(page, 'Back');
  expect((await stored(page)).draft).toBeNull();
});

test('drinks, tips, nine people, a bill without people', async ({ page }) => {
  await rate(page);
  await answers(page, 'Broth skip', 'Meat skip', 'Sauce bar skip', 'Service skip');
  await expect(button(page, 'Save without a price')).toBeDisabled();
  await expect(page.getByRole('alert')).toHaveText('Nothing to save yet');
  await typeBill(page);
  await expect(each(page)).toHaveText('$58 each');
  await expect(button(page, 'Save')).toBeEnabled();
  await typeDrinks(page);
  await expect(each(page)).toHaveText('$46 each, without drinks');
  await expect(button(page, '15%')).toHaveAttribute('aria-pressed', 'true');
  await tap(page, '0%');
  await expect(each(page)).toHaveText('$48 each, without drinks');
  await keys(page, '00');
  await expect(page.getByRole('alert')).toHaveText('The drinks are more than the bill');
  await expect(each(page)).toHaveText('');
  await expect(button(page, 'Save without a price')).toBeDisabled();
  await keys(page, 'Delete', 'Delete');
  await tap(page, 'Back to the bill');
  for (let i = 0; i < 2; i++) await tap(page, /or more people|^8 people$/);
  await expect(page.getByText('People: 9. Tap again for 10')).toBeVisible();
  for (let i = 0; i < 12; i++) await tap(page, /^([89]|1\d|20) people$/);
  await expect(page.getByText('People: 20', { exact: true })).toBeVisible();
  await tap(page, '1 person');
  await tap(page, '8 or more people');
  await tap(page, '8 people');
  await expect(each(page)).toHaveText('$21 each, without drinks');
  await tap(page, 'Save');
  expect((await stored(page)).visits[0]).toMatchObject({ people: 9, alcohol: 3600, tip: 0 });
  await tap(page, 'Done');
  // The tip used last is offered again; a bill without people is kept.
  await rate(page);
  await answers(page, 'Broth 6', 'Meat skip', 'Sauce bar skip', 'Service skip');
  await keys(page, '8', '0', '00');
  await tap(page, 'Take off drinks');
  await expect(button(page, '0%')).toHaveAttribute('aria-pressed', 'true');
  await tap(page, 'Save without a price');
  await expect(page.locator('.each')).toHaveText('No price');
  expect((await stored(page)).visits[0]).toMatchObject({ bill: 8000, people: null });
});

test('quick taps on Save give one visit, and Undo returns to the filled bill', async ({ page }) => {
  await rate(page);
  await answers(page, ...whole);
  await typeBill(page);
  await typeDrinks(page);
  await page.waitForTimeout(1100);
  const box = (await save(page).boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  for (let i = 0; i < 3; i++) await page.touchscreen.tap(x, y);
  await expect(page.getByRole('status')).toHaveText('Saved');
  expect((await stored(page)).visits).toHaveLength(1);
  await page.getByLabel('For next time').fill('Sit by the window');
  await tap(page, 'Undo');
  await expect(page.getByLabel('Bill', { exact: true })).toHaveText('$231.40');
  await expect(each(page)).toHaveText('$46 each, without drinks');
  await expect(button(page, '4 people')).toHaveAttribute('aria-pressed', 'true');
  const data = await stored(page);
  expect(data.visits).toHaveLength(0);
  expect(data.draft).toMatchObject({ step: 4, drinks: 3600, scores: { broth: 9 } });
  expect(data.draft.ms).toBeGreaterThan(1000);
  await tap(page, 'Save');
  await expect(page.getByLabel('For next time')).toHaveValue('Sit by the window');
  // Closed here, it opens on the place.
  await page.reload();
  await expect(button(page, 'Rate this dinner')).toBeVisible();
});

test('a double tap on Skip or Next passes one question only', async ({ page }) => {
  await rate(page);
  const twice = async (name: string) => {
    const box = (await button(page, name).boundingBox())!;
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.touchscreen.tap(x, y);
    await page.touchscreen.tap(x, y);
    await page.waitForTimeout(500);
  };
  await on(page, 'Broth');
  await twice('Skip');
  expect((await stored(page)).draft.step).toBe(1);
  await tap(page, 'Back');
  await on(page, 'Broth');
  await tap(page, 'Broth 9');
  await on(page, 'Meat');
  await tap(page, 'Back');
  await on(page, 'Broth');
  await twice('Next');
  expect((await stored(page)).draft.step).toBe(1);
});

test('the line for next time survives Undo and then closing the page', async ({ page }) => {
  await rate(page);
  await answers(page, ...whole);
  await tap(page, 'Save without a price');
  await page.getByLabel('For next time').fill('Sit by the window');
  await tap(page, 'Undo');
  expect((await stored(page)).draft.note).toBe('Sit by the window');
  await page.reload();
  await tap(page, 'Save without a price');
  await expect(page.getByLabel('For next time')).toHaveValue('Sit by the window');
  expect((await stored(page)).visits[0].note).toBe('Sit by the window');
});

test('Leave on the panels keeps the draft, and the finger presses nothing on the place', async ({ page, browserName }) => {
  await page.evaluate(() => document.addEventListener('click', (e) => {
    if ((e.target as Element).closest('.place-screen')) document.body.dataset.pressed = 'yes';
  }, true));
  const together = async () => {
    await tap(page, 'Score together');
    await tap(page, 'Start');
  };
  /** A finger that stays down for a while after the place is up. */
  const leave = async () => {
    await page.evaluate(() => delete document.body.dataset.pressed); // "Score together" was on the place
    if (browserName !== 'chromium') return tap(page, 'Leave');
    const cdp = await page.context().newCDPSession(page);
    const b = (await button(page, 'Leave').boundingBox())!;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2, id: 1 }] });
    await expect(page.locator('.place-screen')).toBeVisible();
    await page.waitForTimeout(100);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await together();
  await leave();
  await expect(button(page, 'Rate this dinner')).toBeVisible();
  expect((await stored(page)).draft).toBeNull();
  await together();
  await keys(page, 'Broth 9');
  await leave();
  await expect(button(page, 'Continue rating')).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.locator('.place-screen')).toBeVisible();
  expect(await page.evaluate(() => document.body.dataset.pressed)).toBeUndefined();
  expect((await stored(page)).draft).toMatchObject({ way: 'table', scores: { broth: 9 } });
  await tap(page, 'Continue rating');
  await expect(button(page, 'Broth change')).toBeVisible();
});

test('a draft on the place: continue, throw away and Undo', async ({ page }) => {
  await rate(page);
  await answers(page, 'Broth 9');
  await on(page, 'Meat');
  await tap(page, 'Back');
  await on(page, 'Broth');
  await tap(page, 'Back');
  await expect(button(page, 'Rate this dinner')).toBeHidden();
  const before = (await stored(page)).draft.ms;
  await page.waitForTimeout(1500);
  await tap(page, 'Continue rating');
  await on(page, 'Broth');
  await tap(page, 'Back');
  expect((await stored(page)).draft.ms - before).toBeLessThan(1000);
  await tap(page, 'Throw it away');
  expect((await stored(page)).draft).toBeNull();
  await page.waitForTimeout(600);
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).tap();
  expect((await stored(page)).draft.scores.broth).toBe(9);
  await tap(page, 'Throw it away');
  await expect(page.getByRole('status')).toBeHidden({ timeout: 12_000 });
  await expect(button(page, 'Rate this dinner')).toBeVisible();
});

test('score together: change, Skip, back, and continued after closing', async ({ page }) => {
  await tap(page, 'Score together');
  await expect(page.getByText('Put the phone in the middle of the table.')).toBeVisible();
  await tap(page, 'Back');
  expect((await stored(page))?.draft ?? null).toBeNull();
  await tap(page, 'Score together');
  await tap(page, 'Start');
  await keys(page, 'Broth 9', 'Meat 5', 'Sauce bar none');
  await page.reload();
  await tap(page, 'Continue rating');
  await expect(button(page, 'Broth change')).toBeVisible();
  await keys(page, 'Service 4', 'Service change');
  await page.waitForTimeout(1200); // being changed: the panels stay
  await tap(page, 'Service 7');
  await typeBill(page);
  await tap(page, 'Back');
  await page.waitForTimeout(1200); // back at the panels, nothing changed: they stay
  await expect(button(page, 'Meat change')).toBeVisible();
  await keys(page, 'Meat change', 'Meat 6');
  await expect(page.getByLabel('Bill', { exact: true })).toHaveText('$231.40');
  await page.reload();
  await tap(page, 'Continue rating');
  await expect(page.getByLabel('Bill', { exact: true })).toHaveText('$231.40');
  await tap(page, 'Save');
  await expect(page.locator('.end dd')).toHaveText(['9', '6', '–', '7']);
  expect((await stored(page)).visits[0]).toMatchObject({ who: 'table' });
  await tap(page, 'Done');
  await expect(page.getByText(/scored together$/)).toBeVisible();
  await expect(tile(page, 'Sauce bar')).toHaveText('None');
  await tap(page, 'Score together');
  await tap(page, 'Start');
  await keys(page, 'Broth 8', 'Skip');
  await tap(page, 'Save without a price');
  await expect(page.locator('.end dd')).toHaveText(['8', '?', '?', '?']);
});

test('score together: two fingers at the same moment both count', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'real multi-touch needs CDP');
  await tap(page, 'Score together');
  await tap(page, 'Start');
  const cdp = await page.context().newCDPSession(page);
  const point = async (name: string, id: number) => {
    const b = (await button(page, name).boundingBox())!;
    return { x: b.x + b.width / 2, y: b.y + b.height / 2, id };
  };
  const touchPoints = [await point('Broth 9', 1), await point('Service 7', 2)];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints });
  await expect(button(page, 'Broth change')).toBeVisible();
  await expect(button(page, 'Service change')).toBeVisible();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
});

/** Put there as the next page loads: the page being left writes its own data when hidden. */
async function seed(page: Page, text: string) {
  await page.addInitScript((t) => {
    if (!sessionStorage.getItem('seeded')) localStorage.setItem('hotpot-bbq-tracker', t);
    sessionStorage.setItem('seeded', '1');
  }, text);
  await page.reload();
}
const oldVisit = (scores: object, bill: number | null) => ({
  id: String(Math.random()), savedAt: '2026-12-01T00:00:00Z', date: '2026-12-01', meal: 'lunch', scores,
  bill, people: bill && 1, alcohol: null, tip: 15, currency: 'CAD', who: 'me', type: 'hotpot', note: '', seconds: 30,
});

test('an old draft and old visits', async ({ page }) => {
  await seed(page, JSON.stringify({
    v: 1, tip: 18,
    visits: [oldVisit({ broth: 6, meat: 4, sauce: null, service: null }, 4000)],
    draft: {
      date: '2026-12-26', meal: 'dinner', scores: { broth: 8, meat: null, sauce: null, service: null }, history: [],
      bill: '231.40', people: '4', alcohol: 'x', tip: 12, note: 'old', ms: 5000,
    },
  }));
  await on(page, 'Meat');
  await answers(page, 'Meat 5', 'Sauce bar skip', 'Service skip');
  await expect(page.getByLabel('Bill', { exact: true })).toHaveText('$231.40');
  await tap(page, 'Save');
  await tap(page, 'Done');
  await expect(page.locator('li')).toHaveCount(2);
});

test('the list: several visits, part, limit and any price', async ({ page }) => {
  // A dear dinner earlier, no price on this one: the latest known price stands.
  await seed(page, JSON.stringify({ v: 1, tip: 15, draft: null, visits: [oldVisit({ broth: 3, meat: 6, sauce: null, service: 10 }, 7800)] }));
  await rate(page);
  await answers(page, 'Broth 8', 'Meat skip', 'Sauce bar none', 'Service skip');
  await tap(page, 'Save without a price');
  await expect(page.locator('.landing li', { hasText: 'Copper Crane' })).toHaveCount(0); // $78 is over $60
  await tap(page, '$60');
  await page.getByRole('slider', { name: 'Price limit' }).fill('80');
  await expect(page.locator('.landing h2')).toHaveText('Best broth, any price');
  expect(await names(page)).toEqual(['Old Ferry', 'Copper Crane', 'Snow Lamb', 'Red Lantern']);
  await expect(page.locator('.landing li.this')).toContainText('this dinner');
  await tap(page, 'broth');
  await expect(page.locator('.landing li.this')).not.toContainText('this dinner'); // meat is from before
  await tap(page, 'meat');
  await expect(page.getByText('No sauce bar here')).toBeVisible();
  await page.getByRole('slider', { name: 'Price limit' }).fill('25');
  await expect(page.getByText('Nothing up to $25. Cheapest: Red Lantern, $29')).toBeVisible();
});

test('the list starts at the price of a dear dinner', async ({ page }) => {
  await rate(page);
  await answers(page, 'Broth 8', 'Meat skip', 'Sauce bar skip', 'Service skip');
  await keys(page, '2', '7', '0', '00');
  await tap(page, '4 people'); // $68 each
  await tap(page, 'Save');
  await expect(button(page, '$70')).toBeVisible();
  // The heading and the first row show without scrolling.
  await expect(page.locator('.landing h2')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.landing li').first()).toBeInViewport({ ratio: 1 });
  expect(await names(page)).toEqual(['Old Ferry', 'Copper Crane', 'Snow Lamb', 'Red Lantern']);
});

test('/try.html opens the new screen', async ({ page }) => {
  await page.goto('/try.html');
  await expect(button(page, 'Rate this dinner')).toBeVisible();
  await expect(button(page, 'Score together')).toBeVisible();
});

test('a second tab does not overwrite newer data', async ({ page, context }) => {
  await rate(page);
  await answers(page, 'Broth 5');
  await on(page, 'Meat');
  const other = await context.newPage();
  await other.goto('/');
  await answers(other, 'Meat skip', 'Sauce bar skip', 'Service skip');
  await tap(other, 'Save without a price');
  // The first tab takes the saved visit and leaves its stale draft.
  await expect(page.locator('li')).toHaveCount(1);
  await page.reload();
  await other.reload();
  await expect(page.locator('li')).toHaveCount(1);
  expect((await stored(page)).draft).toBeNull();
});

test('unreadable ratings are kept aside', async ({ page }) => {
  await seed(page, '{oops');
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
  await answers(page, 'Broth 5');
  await expect(page.getByText('This phone did not save it')).toBeVisible();
  await heading(page, 'How was the meat?');
});

test('reduced motion stops the slide', async ({ page }) => {
  const animation = () => page.locator('main').evaluate((e) => getComputedStyle(e).animationName);
  await rate(page);
  await answers(page, 'Broth 5');
  await heading(page, 'How was the meat?');
  expect(await animation()).toBe('slide');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await animation()).toBe('none');
});

for (const height of [664, 553]) {
  test(`no scrolling where it is ruled out at height ${height}`, async ({ page }) => {
    await page.setViewportSize({ width: height === 664 ? 390 : 375, height });
    /** Everything listed is on the screen and large enough to tap. */
    const reachable = async (selector: string, min = 44) => {
      for (const b of await page.locator(selector).all()) {
        await expect(b).toBeInViewport({ ratio: 0.99 }); // 1 fails on subpixel rounding
        const box = (await b.boundingBox())!;
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(min);
      }
    };
    // The tallest place: a full line for next time, two visits' worth of tiles, and a draft.
    await seed(page, JSON.stringify({
      v: 1, tip: 15, draft: null,
      visits: [{ ...oldVisit({ broth: 10, meat: 'none', sauce: null, service: 7 }, 4000), note: 'Wide words for next time '.repeat(5).slice(0, 120) }],
    }));
    const placeFits = async () => {
      await reachable('.actions button');
      for (const selector of ['.title', '.tiles', '.latest', '.next-time']) await expect(page.locator(selector)).toBeInViewport({ ratio: 0.99 });
      for (const t of await page.locator('.tile').all()) expect((await t.boundingBox())!.height).toBeGreaterThanOrEqual(96);
    };
    await placeFits();
    await rate(page);
    for (const part of ['Broth', 'Meat', 'Sauce bar', 'Service']) {
      await on(page, part);
      await fits(page);
      await reachable('.numbers button', 60);
      await reachable('main button:not(.numbers button)');
      await tap(page, `${part} 10`);
    }
    await expect(button(page, 'Take off drinks')).toBeVisible();
    await page.reload(); // with "Not saved yet"
    const billFits = async () => {
      await fits(page);
      await reachable('.bill button:not(.choices button)');
      await reachable('.choices button', 40);
      for (const key of await page.locator('.key').all()) expect((await key.boundingBox())!.height).toBeGreaterThanOrEqual(height < 600 ? 60 : 64);
      await apart(page);
    };
    await billFits();
    await typeDrinks(page);
    await billFits();
  });

  test(`the bill with the line above Save, together, and a draft fit at height ${height}`, async ({ page }) => {
    await page.setViewportSize({ width: height === 664 ? 390 : 375, height });
    await rate(page);
    await answers(page, 'Broth skip', 'Meat skip', 'Sauce bar skip', 'Service skip');
    await expect(page.getByRole('alert')).toBeVisible();
    await fits(page);
    await apart(page);
    await keys(page, '1', '00');
    await page.reload();
    await expect(page.getByText('Not saved yet')).toBeVisible();
    await expect(save(page)).toBeInViewport({ ratio: 0.99 });
    await fits(page);
    await apart(page);
    await tap(page, 'Back');
    for (let i = 0; i < 3; i++) {
      await on(page, ['Service', 'Sauce bar', 'Meat'][i]);
      await tap(page, 'Back');
    }
    await on(page, 'Broth');
    await tap(page, 'Back');
    await expect(button(page, 'Continue rating')).toBeInViewport({ ratio: 1 });
    await tap(page, 'Throw it away');
    await expect(button(page, 'Score together')).toBeInViewport({ ratio: 1 });
    await tap(page, 'Score together');
    await tap(page, 'Start');
    const panelFits = async () => {
      await fits(page);
      for (const b of await page.locator('.panels button').all()) {
        await expect(b).toBeInViewport({ ratio: 0.99 });
        const box = (await b.boundingBox())!;
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.9);
      }
    };
    await panelFits();
    await middleClear(page);
    await keys(page, 'Broth 10', 'Meat none', 'Sauce bar 10');
    await panelFits();
    expect(await page.locator('.face').evaluateAll((faces) => faces.filter((f) => f.scrollHeight > f.clientHeight || f.scrollWidth > f.clientWidth).length)).toBe(0);
  });
}

test('pictures', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'taken once, at deviceScaleFactor 2');
  test.setTimeout(90_000);
  const shot = async (name: string) => {
    await page.waitForTimeout(600);
    await page.screenshot({ path: `check/${name}.png` });
  };
  await shot('01-place-empty');
  await rate(page);
  await on(page, 'Broth');
  await shot('03-question-1');
  await answers(page, ...whole.slice(0, 3));
  await on(page, 'Service');
  await tap(page, 'Back');
  await on(page, 'Sauce bar');
  await tap(page, 'Back');
  await on(page, 'Meat');
  await tap(page, 'Next');
  await on(page, 'Sauce bar');
  await tap(page, 'Next');
  await on(page, 'Service');
  await tap(page, 'Service 7');
  await typeBill(page);
  await shot('05-bill');
  await typeDrinks(page);
  await shot('06-bill-drinks-and-tip');
  await tap(page, 'Back');
  await on(page, 'Service');
  await shot('04-question-with-answer'); // question 4, chosen earlier
  await tap(page, 'Next');
  await tap(page, 'Save');
  await shot('09-saved');
  await page.getByLabel('For next time').fill('Order the made-up tripe');
  await page.getByLabel('For next time').blur();
  await button(page, 'Done').scrollIntoViewIfNeeded();
  await shot('10-saved-scrolled');
  await tap(page, 'Done');
  await tap(page, 'Score together');
  await tap(page, 'Start');
  await shot('07-together-empty');
  await keys(page, 'Broth 8', 'Sauce bar 6');
  await shot('08-together-half');
  await page.setViewportSize({ width: 375, height: 553 });
  await middleClear(page);
  await shot('15-together-375x553');
  await page.setViewportSize({ width: 390, height: 664 });
  await keys(page, 'Meat none', 'Service 9');
  await typeBill(page);
  await tap(page, 'Save');
  await tap(page, 'Done');
  await shot('02-place-two-visits');
  await rate(page);
  await answers(page, 'Broth 7');
  await on(page, 'Meat');
  await tap(page, 'Back');
  await on(page, 'Broth');
  await tap(page, 'Back');
  await shot('11-place-with-draft');

  await page.setViewportSize({ width: 375, height: 553 });
  await shot('12-place-375x553');
  await tap(page, 'Continue rating');
  await on(page, 'Broth');
  await shot('13-question-1-375x553');
  for (const name of ['Next', 'Skip', 'Skip', 'Skip']) {
    await page.waitForTimeout(350);
    await tap(page, name);
  }
  await shot('14-bill-375x553');
});
