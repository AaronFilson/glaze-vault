// Screenshots for the App Store and Google Play listings (docs/mobile-releasing.md), taken from the
// preview page (ui/preview/: the app's own screens with sample records and a fake core) in the
// installed Google Chrome, at the sizes each store asks for. Run `npm run store:screenshots`; it
// writes store-screenshots/<set>/<nn>-<shot>.png, which git ignores. `-- --only iphone` takes one
// set (iphone, ipad, android-phone, android-tablet). Set CHROME_PATH to use another Chrome.
//
// The screens are the app's, but drawn by Chrome on this computer: its fonts and form controls,
// not the phone's WebKit or Android's WebView.
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const ROOT = join(import.meta.dirname, '..');
const OUT = join(ROOT, 'store-screenshots');

/** A sample recipe, firing or mix in a list, by its name. */
const entry = (page, name) => page.locator('.list .entry-name').getByText(name, { exact: true }).first();

/** Scrolls the page, or the pane it is in, until `locator` sits at the top, below `margin` pixels. */
async function toTop(locator, margin = 12) {
  await locator.evaluate((el, margin) => {
    el.style.scrollMarginTop = `${margin}px`;
    el.scrollIntoView({ block: 'start' });
  }, margin);
}

async function openRecipe(page, name) {
  await entry(page, name).click();
  await page.locator('.list [aria-current="true"] .entry-name').getByText(name, { exact: true }).waitFor();
}

async function compareWithCone6(page) {
  await page.getByLabel(/compare with/i).selectOption({ label: 'Cone 6 (Digitalfire)' });
}

async function bodyFirings(page) {
  await openRecipe(page, 'Cone 6 Porcelain Body');
  await page.getByRole('button', { name: /^Firings \(\d+\)$/ }).click();
  await page.locator('figure.vitrification').waitFor();
}

/** On a phone: one column, the bottom bar, the shop-floor screens. Not the vitrification chart,
 * which scrolls sideways in its card there. */
const PHONE_SHOTS = [
  {
    name: 'recipe',
    async steps(page) {
      await openRecipe(page, 'Cone 6 Shino');
      await toTop(page.locator('.editor-head'), 0);
    }
  },
  {
    name: 'unity-formula',
    async steps(page) {
      await openRecipe(page, 'Cone 6 Clear Gloss');
      await compareWithCone6(page);
      await toTop(page.getByRole('heading', { name: 'Unity formula' }));
    }
  },
  { name: 'recipes', async steps() {} },
  {
    name: 'test-bar',
    async steps(page) {
      await page.getByRole('button', { name: 'Firing log' }).click();
      await entry(page, 'Cone 6 Porcelain Body').click();
      await toTop(page.getByText('Test bar and drying disk'));
    }
  },
  {
    name: 'mix',
    async steps(page) {
      await page.getByRole('button', { name: 'Mix log' }).click();
      await entry(page, 'Cone 6 Shino').click();
      await toTop(page.locator('.editor-head'), 0);
    }
  },
  {
    name: 'unlock',
    query: { screen: 'unlock' },
    async steps(page) {
      await page.getByLabel('Password').fill('a long passphrase');
    }
  }
];

/** On a tablet, as on a computer: the list, the record and its chemistry side by side. */
const TABLET_SHOTS = [
  {
    name: 'recipe',
    async steps(page) {
      await openRecipe(page, 'Cone 6 Clear Gloss');
      await compareWithCone6(page);
    }
  },
  { name: 'clay-body', steps: (page) => openRecipe(page, 'Cone 6 Porcelain Body') },
  { name: 'vitrification', steps: bodyFirings },
  {
    name: 'blend',
    async steps(page) {
      await openRecipe(page, 'Cone 6 Shino');
      await page.getByRole('button', { name: /^Blend/ }).click();
      await page.getByRole('heading', { name: 'Line blend' }).waitFor();
    }
  },
  {
    name: 'batch-sheet',
    query: { team: '1' },
    async steps(page) {
      await page.getByRole('button', { name: 'Batch sheets' }).click();
      await entry(page, 'Cone 6 Clear Gloss').click();
    }
  },
  {
    name: 'unlock',
    query: { screen: 'unlock' },
    async steps(page) {
      await page.getByLabel('Password').fill('a long passphrase');
    }
  }
];

// Sizes from App Store Connect's and Play Console's screenshot rules: an iPhone 6.9" and an iPad 13"
// display, a phone at 9:16 and a tablet at 16:9 for Play (1080 px or more for its promotions).
const SETS = [
  { name: 'iphone', platform: 'ios', size: [440, 956], scale: 3, phone: true, shots: PHONE_SHOTS },
  { name: 'ipad', platform: 'ios', size: [1376, 1032], scale: 2, phone: false, shots: TABLET_SHOTS },
  { name: 'android-phone', platform: 'android', size: [432, 768], scale: 2.5, phone: true, shots: PHONE_SHOTS },
  { name: 'android-tablet', platform: 'android', size: [1600, 900], scale: 1.6, phone: false, shots: TABLET_SHOTS }
];

/** A PNG's width, height and whether it has an alpha channel (its IHDR chunk). */
function pngInfo(file) {
  const bytes = readFileSync(file);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), alpha: bytes[25] === 4 || bytes[25] === 6 };
}

const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;
const sets = SETS.filter((set) => !only || set.name === only);
if (!sets.length) {
  console.error(`No set named ${only}: ${SETS.map((s) => s.name).join(', ')}`);
  process.exit(2);
}

const server = await createServer({
  root: ROOT,
  configFile: join(ROOT, 'vite.config.ts'),
  server: { port: 1431, strictPort: false },
  logLevel: 'warn'
});
await server.listen();
const base = new URL('ui/preview/', server.resolvedUrls.local[0]);

let browser;
try {
  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
} catch (error) {
  await server.close();
  console.error(`Could not start Google Chrome (install it, or set CHROME_PATH): ${error.message.split('\n')[0]}`);
  process.exit(1);
}

let failed = false;
try {
  for (const set of sets) {
    const dir = join(OUT, set.name);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    const [width, height] = set.size;
    const expected = [Math.round(width * set.scale), Math.round(height * set.scale)];
    for (const [index, shot] of set.shots.entries()) {
      const context = await browser.newContext({
        viewport: { width, height },
        deviceScaleFactor: set.scale,
        isMobile: true,
        hasTouch: true,
        locale: 'en-US',
        timezoneId: 'America/Los_Angeles',
        colorScheme: 'light',
        reducedMotion: 'reduce'
      });
      const page = await context.newPage();
      page.setDefaultTimeout(10_000);
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      const url = new URL(base);
      url.search = new URLSearchParams({ platform: set.platform, ...shot.query }).toString();
      const file = join(dir, `${String(index + 1).padStart(2, '0')}-${shot.name}.png`);
      try {
        await page.goto(url.href);
        await page.locator('#root main').first().waitFor();
        await page.waitForLoadState('networkidle');
        await shot.steps(page);
        // Nothing left hovered or mid-transition, and the fonts drawn.
        await page.mouse.move(0, 0);
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(400);
        await page.screenshot({ path: file, animations: 'disabled', caret: 'hide' });
        const info = pngInfo(file);
        const sized = info.width === expected[0] && info.height === expected[1];
        if (!sized || errors.length) {
          failed = true;
          console.error(
            `${set.name}/${shot.name}: ${sized ? '' : `${info.width}×${info.height}, not ${expected.join('×')}. `}${errors.join(' ')}`
          );
        } else console.log(`${set.name}/${shot.name}: ${info.width}×${info.height}${info.alpha ? ' (alpha)' : ''}`);
      } catch (error) {
        failed = true;
        console.error(`${set.name}/${shot.name}: ${error.message.split('\n')[0]}`);
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
  await server.close();
}
console.log(`\n${failed ? 'Some screenshots failed; the rest are' : 'Screenshots are'} in ${OUT}`);
process.exit(failed ? 1 : 0);
