import { expect, test, type Page } from '@playwright/test';

let errors: string[];
let foreign: string[];
test.beforeEach(async ({ page }) => {
  errors = [];
  foreign = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('request', (r) => !/^(http:\/\/127\.0\.0\.1:4632\/|data:)/.test(r.url()) && foreign.push(r.url()));
  await page.goto('/try.html');
});
test.afterEach(() => {
  expect(errors).toEqual([]);
  expect(foreign).toEqual([]);
});

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const tap = (page: Page, name: string) => button(page, name).tap();
const open = (page: Page, way: number) => page.getByRole('button', { name: new RegExp(`^${way}\\.`) }).tap();
const scores = (page: Page) => page.locator('.end dd').allTextContents();
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
const heading = (page: Page, name: string) => expect(page.getByRole('heading', { name })).toBeVisible();

async function typeBill(page: Page) {
  for (const key of ['2', '3', '1', '4', '0']) await tap(page, key);
  await expect(page.getByLabel('Bill', { exact: true })).toHaveText('$231.40');
  await tap(page, '4 people');
  await expect(page.locator('.result p')).toHaveText('$58 each');
}
async function typeDrinks(page: Page) {
  await tap(page, 'Take off drinks');
  await heading(page, 'Drinks, menu price');
  for (const key of ['3', '6', '00']) await tap(page, key);
  await expect(page.locator('.result p')).toHaveText('$46 each, without drinks');
}
/** Everything on the bill is reachable without scrolling and large enough. */
async function billFits(page: Page) {
  await fits(page);
  for (const b of await page.locator('.bill button').all()) {
    await expect(b).toBeInViewport({ ratio: 0.99 }); // 1 fails on subpixel rounding
    const box = (await b.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(40);
    expect(box.height).toBeGreaterThanOrEqual((await b.getAttribute('class')) === 'key' ? 64 : 44);
  }
}

test('way 1: a whole dinner, with slides, None and the drinks', async ({ page }) => {
  await open(page, 1);
  await tap(page, 'Broth 9');
  await tap(page, 'Meat 4');
  await tap(page, 'Meat 5');
  await tap(page, 'Sauce bar 3');
  await tap(page, 'Sauce bar 3');
  await expect(button(page, 'Sauce bar 3')).toHaveAttribute('aria-pressed', 'false');
  await tap(page, 'Sauce bar none');
  await expect(button(page, 'Sauce bar none')).toHaveAttribute('aria-pressed', 'true');
  // A slide along the row: a real touch in Chromium, the mouse in WebKit.
  const from = (await button(page, 'Service 2').boundingBox())!;
  const to = (await button(page, 'Service 7').boundingBox())!;
  const point = (b: typeof from) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
  if (page.context().browser()!.browserType().name() === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(from)] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point(to)] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.mouse.move(point(from).x, point(from).y);
    await page.mouse.down();
    await page.mouse.move(point(to).x, point(to).y, { steps: 5 });
    await page.mouse.up();
  }
  await expect(button(page, 'Service 7')).toHaveAttribute('aria-pressed', 'true');
  // The first tap after the slide must count.
  await page.getByRole('button', { name: /^Bill and people/ }).tap();
  await typeBill(page);
  await tap(page, 'OK');
  await expect(page.getByRole('button', { name: /^Bill and people/ })).toContainText('$58 each');
  await tap(page, 'Done');
  expect(await scores(page)).toEqual(['9', '5', '–', '7']);
  await expect(page.locator('.each')).toHaveText('$58 each');
  await expect(page.getByText(/^That took \d+ seconds?$/)).toBeVisible();
  await tap(page, 'Do it again');
  await expect(button(page, 'Broth 9')).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: /^Bill and people/ }).tap();
  await typeBill(page);
  await typeDrinks(page);
  await tap(page, 'Back to the bill');
  await tap(page, 'OK');
  await tap(page, 'Done');
  await expect(page.locator('.each')).toHaveText('$46 each, without drinks');
  expect(await scores(page)).toEqual(['?', '?', '?', '?']);
  await tap(page, 'Try the next way');
  await heading(page, 'How was the broth?');
  await page.goBack();
  await expect(page.getByRole('button', { name: /^1\..*seconds?$/ })).toBeVisible();
});

test('way 2: a whole dinner, back keeps the answer', async ({ page }) => {
  await open(page, 2);
  await tap(page, 'Broth 9');
  await heading(page, 'How was the meat?');
  await tap(page, 'Back');
  await expect(button(page, 'Broth 9')).toHaveAttribute('aria-pressed', 'true');
  await tap(page, 'Broth 9');
  await tap(page, 'Meat 5');
  await heading(page, 'How was the sauce bar?');
  await tap(page, 'There was none');
  await heading(page, 'How was the service?');
  await tap(page, 'Service 7');
  await typeBill(page);
  await typeDrinks(page);
  await tap(page, 'Back to the bill');
  await tap(page, 'Done');
  expect(await scores(page)).toEqual(['9', '5', '–', '7']);
  await expect(page.locator('.each')).toHaveText('$46 each, without drinks');
  await tap(page, 'Do it again');
  for (const part of ['Broth', 'Meat', 'Sauce bar', 'Service']) await tap(page, `${part} 8`);
  await typeBill(page);
  await tap(page, 'Done');
  await expect(page.locator('.each')).toHaveText('$58 each');
});

test('way 3: a whole dinner by comparison, None, back and too many drinks', async ({ page }) => {
  await open(page, 3);
  // Broth 8: better than Snow Lamb, worse than Old Ferry.
  await tap(page, 'Better');
  await heading(page, 'Old Ferry');
  await tap(page, 'Back');
  await heading(page, 'Snow Lamb');
  await tap(page, 'Better');
  await tap(page, 'Worse');
  await tap(page, 'Broth 8'); // a tap skips the wait
  // Meat 5: its 7 is Red Lantern; worse, then the same as Old Ferry, its 5.
  await expect(page.getByText('Was the meat better than at')).toBeVisible();
  await heading(page, 'Red Lantern');
  await tap(page, 'Worse');
  await heading(page, 'Old Ferry');
  await tap(page, 'About the same');
  await expect(page.getByText('Was the sauce bar better than at')).toBeVisible();
  await tap(page, 'Back');
  await expect(page.getByText('Was the meat better than at')).toBeVisible();
  await tap(page, 'Worse');
  await tap(page, 'About the same');
  await expect(page.getByText('Was the sauce bar better than at')).toBeVisible();
  await tap(page, 'There was none');
  await expect(page.getByText('Was the service better than at')).toBeVisible();
  await tap(page, 'About the same');
  await typeBill(page);
  await tap(page, 'Done');
  expect(await scores(page)).toEqual(['8', '5', '–', '7']);
  await expect(page.locator('.each')).toHaveText('$58 each');
  await tap(page, 'Do it again');
  for (let i = 0; i < 4; i++) await tap(page, 'There was none');
  await typeBill(page);
  await tap(page, 'Take off drinks');
  for (const key of ['9', '9', '9', '00']) await tap(page, key);
  await expect(page.locator('.result p')).toHaveText('The drinks are more than the bill');
  await tap(page, 'Skip the bill');
  await expect(page.locator('.each')).toHaveText('No price');
  await tap(page, 'Try the next way');
  await expect(button(page, 'Start')).toBeVisible();
});

for (const height of [664, 553]) {
  test(`the three ways do not scroll at height ${height}`, async ({ page }) => {
    await page.setViewportSize({ width: height === 664 ? 390 : 375, height });
    await fits(page);
    await open(page, 1);
    await fits(page);
    await expect(button(page, 'Done')).toBeInViewport({ ratio: 1 });
    expect((await button(page, 'Broth 1').boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.getByRole('button', { name: /^Bill and people/ }).tap();
    await page.waitForTimeout(300);
    const sheetFits = () => page.locator('.sheet').evaluate((e) => e.scrollHeight - e.clientHeight);
    await billFits(page);
    expect(await sheetFits()).toBeLessThanOrEqual(0);
    await typeBill(page);
    await typeDrinks(page);
    await billFits(page);
    expect(await sheetFits()).toBeLessThanOrEqual(0);

    await page.goto('/try.html#2');
    for (const part of ['Broth', 'Meat', 'Sauce bar', 'Service']) {
      await heading(page, `How was the ${part.toLowerCase()}?`);
      await page.waitForTimeout(300);
      await fits(page);
      const box = (await button(page, `${part} 10`).boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(60);
      await expect(button(page, 'There was none')).toBeInViewport({ ratio: 1 });
      await tap(page, `${part} 10`);
    }
    await page.waitForTimeout(300);
    await billFits(page);
    await tap(page, 'Take off drinks');
    await tap(page, '00');
    await billFits(page);

    await page.goto('/try.html#3');
    for (let i = 0; i < 4; i++) {
      await fits(page);
      await expect(button(page, 'There was none')).toBeInViewport({ ratio: 1 });
      await tap(page, 'There was none');
    }
    await billFits(page);

    await page.goto('/try.html#4');
    await fits(page);
    await tap(page, 'Start');
    await page.waitForTimeout(100);
    const panelFits = async () => {
      await fits(page);
      for (const b of await page.locator('.panels button').all()) {
        await expect(b).toBeInViewport({ ratio: 0.99 });
        const box = (await b.boundingBox())!;
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.9);
      }
    };
    await panelFits();
    // No button is under Skip.
    const skip = (await button(page, 'Skip').boundingBox())!;
    for (const b of await page.locator('.panel button').all()) {
      const box = (await b.boundingBox())!;
      const apart = box.x + box.width <= skip.x || box.x >= skip.x + skip.width || box.y + box.height <= skip.y || box.y >= skip.y + skip.height;
      expect(apart).toBe(true);
    }
    for (const name of ['Broth 10', 'Meat none', 'Sauce bar 10']) await tap(page, name);
    await panelFits();
    // Nothing is cut off inside a panel.
    expect(await page.locator('.face').evaluateAll((faces) => faces.filter((f) => f.scrollHeight > f.clientHeight || f.scrollWidth > f.clientWidth).length)).toBe(0);
    await tap(page, 'Skip');
    await billFits(page);
  });
}

test('way 4: a whole dinner, change, Skip and back', async ({ page }) => {
  await open(page, 4);
  await expect(page.getByText('Put the phone in the middle of the table.')).toBeVisible();
  await tap(page, 'Start');
  await tap(page, 'Broth 9');
  await tap(page, 'Meat 5');
  await tap(page, 'Sauce bar none');
  await tap(page, 'Service 4');
  await tap(page, 'Service change');
  await page.waitForTimeout(1200); // being changed: the panels stay
  await expect(button(page, 'Service 4')).toHaveAttribute('aria-pressed', 'true');
  await tap(page, 'Service 7');
  await typeBill(page);
  await tap(page, 'Back');
  await page.waitForTimeout(1200); // back at the panels, nothing changed: they stay
  await tap(page, 'Meat change');
  await tap(page, 'Meat 5');
  await typeDrinks(page);
  await tap(page, 'Back to the bill');
  await tap(page, 'Done');
  expect(await scores(page)).toEqual(['9', '5', '–', '7']);
  await expect(page.locator('.each')).toHaveText('$46 each, without drinks');
  await tap(page, 'Do it again');
  await tap(page, 'Start');
  await tap(page, 'Broth 8');
  await tap(page, 'Skip');
  await typeBill(page);
  await tap(page, 'Done');
  expect(await scores(page)).toEqual(['8', '?', '?', '?']);
  await expect(page.locator('.each')).toHaveText('$58 each');
  await tap(page, 'Back to the four ways');
  await heading(page, 'Four ways to rate');
});

test('way 4: two panels touched at the same moment both count', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'real multi-touch needs CDP');
  await open(page, 4);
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

test('the end list follows the part and the price', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await open(page, 4);
  await tap(page, 'Start');
  for (const name of ['Broth 8', 'Meat 6', 'Sauce bar none', 'Service 10']) await tap(page, name);
  await typeBill(page);
  await tap(page, 'Done');
  const names = () => page.locator('.landing li').evaluateAll((rows) => rows.map((r) => (r as HTMLElement).dataset.name));
  // The sentence and the first row show without scrolling.
  await expect(page.locator('.landing h2')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.landing li').first()).toBeInViewport({ ratio: 1 });
  expect(await names()).toEqual(['Copper Crane', 'Snow Lamb', 'Red Lantern']);
  await expect(page.locator('.landing li.this')).toContainText('this dinner');
  await expect(page.getByText('$6 over: Old Ferry, broth 9 instead of 8')).toBeVisible();
  await tap(page, 'broth');
  expect(await names()).toEqual(['Snow Lamb', 'Red Lantern', 'Copper Crane']);
  await tap(page, 'meat');
  await expect(page.getByText('No sauce bar here')).toBeVisible();
  expect(await names()).toEqual(['Red Lantern', 'Snow Lamb']);
  await tap(page, '$60');
  await page.getByRole('slider', { name: 'Price limit' }).fill('80');
  expect(await names()).toEqual(['Red Lantern', 'Old Ferry', 'Snow Lamb']);
  await page.getByRole('slider', { name: 'Price limit' }).fill('25');
  await expect(page.getByText('Nothing up to $25. Cheapest: Red Lantern, $29')).toBeVisible();
});

test('screenshots of the four ways', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'taken once, at 390 x 664 and deviceScaleFactor 2');
  const shot = async (name: string) => {
    await page.waitForTimeout(400);
    await page.screenshot({ path: `check/try/${name}.png` });
  };
  await shot('start');
  await open(page, 1);
  await tap(page, 'Broth 9');
  await tap(page, 'Sauce bar none');
  await shot('way1-half');
  await page.getByRole('button', { name: /^Bill and people/ }).tap();
  await typeBill(page);
  await shot('way1-bill');
  await tap(page, 'OK');
  await tap(page, 'Meat 5');
  await tap(page, 'Service 7');
  await tap(page, 'Done');
  await shot('way1-end');
  await tap(page, 'Try the next way');
  await shot('way2-question1');
  for (const name of ['Broth 9', 'Meat 5', 'Sauce bar 8']) await tap(page, name);
  await heading(page, 'How was the service?');
  await shot('way2-question4');
  await tap(page, 'Service 7');
  await typeBill(page);
  await shot('way2-bill');
  await tap(page, 'Done');
  await shot('way2-end');
  await tap(page, 'Try the next way');
  await shot('way3-question1');
  await tap(page, 'Better');
  await tap(page, 'Worse');
  await page.screenshot({ path: 'check/try/way3-result.png' });
  for (let i = 0; i < 3; i++) await tap(page, 'About the same');
  await typeBill(page);
  await shot('way3-bill');
  await tap(page, 'Done');
  await shot('way3-end');
  await tap(page, 'Try the next way');
  await tap(page, 'Start');
  await shot('way4-empty');
  await tap(page, 'Broth 9');
  await tap(page, 'Sauce bar 8');
  await shot('way4-half');
  await tap(page, 'Meat 5');
  await tap(page, 'Service 7');
  await typeBill(page);
  await tap(page, 'Done');
  await shot('way4-end');
});
