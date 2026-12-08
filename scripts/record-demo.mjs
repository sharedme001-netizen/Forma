#!/usr/bin/env node
/**
 * Standalone FORMA interaction recording. Run from any directory:
 *   node scripts/record-demo.mjs
 * No persistent profile, test runner, source-code changes, or external encoders.
 */
import { chromium, expect as baseExpect } from '@playwright/test';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { performance } from 'node:perf_hooks';

const args = process.argv.slice(2);
if (args.includes('--help')) {
  console.log(`Usage: node scripts/record-demo.mjs [--preflight]
BASE_URL=http://127.0.0.1:5173 (optional)
Default: record the complete demo at 1920x1080 (duration depends on browser throughput).
--preflight: check Home, fresh storage, media and overlay; no recording or files.
Outputs: evidence/demo/{forma-interactions.webm,poster.png,chapters.json,action-log.json,errors.json}
Native recordings are retained under evidence/demo/raw/<run-id>/.`);
} else if (args.some((arg) => arg !== '--preflight')) {
  console.error(`Unknown arguments: ${args.join(' ')}. Use --help.`);
  process.exitCode = 2;
} else {
  await main(args.includes('--preflight')).catch((error) => {
    console.error('[FORMA recorder] fatal:', error.stack ?? error);
    process.exitCode ||= 1;
  });
}

async function main(preflight) {
  const expect = baseExpect.configure({ timeout: 12_000 });
  const root = fileURLToPath(new URL('../', import.meta.url));
  const outputDir = path.join(root, 'evidence/demo');
  const runId = new Date().toISOString().replace(/[:.]/g, '-');
  const rawDir = path.join(outputDir, 'raw', runId);
  const outputs = Object.fromEntries(
    ['forma-interactions.webm', 'poster.png', 'chapters.json', 'action-log.json', 'errors.json'].map(
      (name) => [name, path.join(outputDir, name)],
    ),
  );
  const baseURL = new URL(process.env.BASE_URL || 'http://127.0.0.1:5173');
  if (!['http:', 'https:'].includes(baseURL.protocol)) throw new Error('BASE_URL must be HTTP(S).');
  baseURL.hash = 'home';
  const viewport = { width: 1920, height: 1080 };
  const chapters = [];
  const actions = [];
  const errors = [];
  let browser, context, page, video, rawVideoPath, initialStorage, overlayPlacement;
  let origin = performance.now();
  let pageCreationMs = null;
  let endedAtSeconds = null;
  let currentChapter = null;
  let interrupted = null;
  let failed = false;
  let posterSaved = false;
  let videoSaved = false;
  let pointer = { x: 960, y: 90 };
  const now = () => Number(((performance.now() - origin) / 1000).toFixed(3));
  const abort = (signal) => {
    interrupted ??= signal;
    process.exitCode = signal === 'SIGINT' ? 130 : 143;
    console.error(`[FORMA recorder] ${signal}: stopping at the next safe checkpoint.`);
  };
  const onInterrupt = () => abort('SIGINT');
  const onTerminate = () => abort('SIGTERM');
  process.on('SIGINT', onInterrupt);
  process.on('SIGTERM', onTerminate);

  function recordError(kind, error, details = {}, severity = 'error') {
    const entry = {
      atSeconds: now(), chapter: currentChapter?.id ?? null, kind, severity,
      message: error instanceof Error ? error.message : String(error),
      ...(error instanceof Error ? { stack: error.stack } : {}), ...details,
    };
    errors.push(entry);
    if (severity === 'error') failed = true;
    return entry;
  }
  function checkAbort() {
    if (interrupted) throw new Error(`Recording interrupted by ${interrupted}`);
  }
  // These small waits control presentation pace only. Application readiness uses expect below.
  async function hold(ms) {
    const until = performance.now() + ms;
    while (performance.now() < until) {
      checkAbort();
      await new Promise((resolve) => setTimeout(resolve, Math.min(120, until - performance.now())));
    }
  }
  async function step(label, operation) {
    checkAbort();
    const entry = { label, chapter: currentChapter?.id ?? null, startSeconds: now(), status: 'running' };
    actions.push(entry);
    console.log(`[${entry.startSeconds.toFixed(1)}s] ${label}`);
    try {
      const evidence = await operation();
      entry.status = 'passed';
      if (evidence !== undefined) entry.evidence = evidence;
      return evidence;
    } catch (error) {
      entry.status = 'failed';
      entry.error = error.message;
      throw error;
    } finally {
      entry.endSeconds = now();
      entry.durationSeconds = Number((entry.endSeconds - entry.startSeconds).toFixed(3));
    }
  }
  async function cue(text) {
    overlayPlacement = await page.evaluate((title) => window.__formaDemo.setCaption(title), text);
    currentChapter?.cues.push({ atSeconds: now(), text });
  }
  async function chapter(id, title, minimumSeconds, operation) {
    const started = performance.now();
    currentChapter = { id, title, startSeconds: now(), endSeconds: null, status: 'running', cues: [] };
    chapters.push(currentChapter);
    await cue(title);
    try {
      await operation();
      const remaining = minimumSeconds * 1000 - (performance.now() - started);
      if (remaining > 0) await step('Reading pause', () => hold(remaining));
      currentChapter.status = 'passed';
    } catch (error) {
      currentChapter.status = 'failed';
      throw error;
    } finally {
      currentChapter.endSeconds = now();
    }
  }
  async function moveTo(x, y, duration = 550) {
    const start = { ...pointer };
    // Keep real pointer events bounded; the overlay interpolates between them.
    // High-frequency CDP input can stall 1080p capture on a shared CPU.
    const frames = Math.max(2, Math.ceil(duration / 125));
    const started = performance.now();
    for (let i = 1; i <= frames; i++) {
      checkAbort();
      const t = i / frames;
      const eased = t * t * (3 - 2 * t);
      await page.mouse.move(start.x + (x - start.x) * eased, start.y + (y - start.y) * eased);
      await hold(Math.max(0, duration * t - (performance.now() - started)));
    }
    pointer = { x, y };
  }
  async function box(locator) {
    await expect(locator).toBeVisible();
    await locator.scrollIntoViewIfNeeded();
    const bounds = await locator.boundingBox();
    if (!bounds) throw new Error(`Missing interaction target: ${locator}`);
    return bounds;
  }
  async function pointAt(locator, fx = 0.5, fy = 0.5, duration = 550) {
    const b = await box(locator);
    await moveTo(b.x + b.width * fx, b.y + b.height * fy, duration);
    return b;
  }
  async function click(locator, dwell = 350) {
    await expect(locator).toBeEnabled();
    await pointAt(locator);
    // Locator click retains Playwright's stability/hit-target checks; movement is already visible.
    await locator.click({ delay: 100 });
    await hold(dwell);
  }
  async function type(locator, value) {
    await click(locator, 100);
    await locator.fill('');
    await locator.pressSequentially(value, { delay: 28 });
    await expect(locator).toHaveValue(value);
  }
  async function drag(locator, fromX, fromY, toX, toY, duration = 1000) {
    const b = await pointAt(locator, fromX, fromY);
    await page.mouse.down();
    try {
      await hold(140);
      await moveTo(b.x + b.width * toX, b.y + b.height * toY, duration);
    } finally {
      await page.mouse.up();
    }
    await hold(350);
  }
  async function scrub(locator, fraction) {
    const max = Number(await locator.getAttribute('aria-valuemax'));
    const before = Number(await locator.getAttribute('aria-valuenow'));
    await drag(locator, Math.max(0.03, Math.min(0.97, before / max)), 0.5, fraction, 0.5);
    await expect.poll(async () => Number(await locator.getAttribute('aria-valuenow'))).toBeCloseTo(max * fraction, 1);
  }
  async function range(locator, target) {
    const details = await locator.evaluate((node) => ({
      min: Number(node.min || 0), max: Number(node.max || 100), value: Number(node.value),
    }));
    const b = await box(locator);
    // Chromium's native range thumb is 16px wide. Use its usable travel, then verify real input state.
    const position = (value) => (8 + ((value - details.min) / (details.max - details.min)) * (b.width - 16)) / b.width;
    await drag(locator, position(details.value), 0.5, position(target), 0.5);
    // Finish with real keyboard increments if native thumb rounding differs by a step.
    for (let i = 0; i < 4; i++) {
      const value = Number(await locator.inputValue());
      if (value === target) break;
      await locator.press(value < target ? 'ArrowRight' : 'ArrowLeft');
    }
    await expect(locator).toHaveValue(String(target));
  }
  const views = {
    Home: ['home', '.home-page'], Chat: ['chat', '.chat-page'],
    'Visual Studio': ['visual', '.visual-workspace'], 'Audio Lab': ['audio', '.audio-workspace'],
    Assets: ['assets', '.utilities-page'], Settings: ['settings', '.settings-page'],
  };
  async function ready(name) {
    const [hash, selector] = views[name];
    await expect(page).toHaveURL(new RegExp(`#${hash}$`));
    await expect(page.locator(selector)).toBeVisible();
    await expect(page.locator('.workspace-view').filter({ has: page.locator(selector) })).toHaveCSS('opacity', '1');
    if (name === 'Assets') await expect(page.getByRole('heading', { name: 'Everything, in its place.', exact: true })).toBeVisible();
    if (name === 'Settings') await expect(page.getByRole('heading', { name: 'Your workspace. Your rhythm.', exact: true })).toBeVisible();
    await expect.poll(() => page.evaluate(() => [...document.images].every((image) => image.complete && image.naturalWidth > 0))).toBe(true);
    if (await page.locator('#forma-recording-overlay').count()) {
      await expect(page.locator('#forma-recording-overlay')).toHaveAttribute('data-run', runId);
      await page.evaluate(() => window.__formaDemo.placeCaption());
    }
  }
  async function nav(name) {
    await step(`Navigate by rail: ${name}`, async () => {
      await click(page.locator('.nav-rail').getByRole('button', { name, exact: true }));
      await ready(name);
    });
  }
  const button = (name) => page.getByRole('button', { name, exact: true });
  const slider = (name) => page.getByRole('slider', { name, exact: true });

  try {
    if (!preflight) await mkdir(rawDir, { recursive: true });
    browser = await chromium.launch({ headless: true });
    context = await browser.newContext({
      viewport, screen: viewport, deviceScaleFactor: 1, colorScheme: 'dark',
      reducedMotion: 'no-preference', locale: 'en-US', timezoneId: 'UTC',
      storageState: { cookies: [], origins: [] },
      ...(preflight ? {} : { recordVideo: { dir: rawDir, size: viewport } }),
    });
    context.setDefaultTimeout(12_000);
    context.setDefaultNavigationTimeout(30_000);
    // In-memory clipboard prevents Copy JSON from changing the user's OS clipboard.
    // This intentionally tests the copy handler/feedback, not the OS clipboard integration.
    await context.addInitScript(() => {
      let copiedText = '';
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: Object.freeze({
          writeText: async (text) => { copiedText = String(text); },
          readText: async () => copiedText,
        }),
      });
      try {
        window.__formaDemoInitialStorage = {
          localStorageKeys: Object.keys(localStorage), sessionStorageKeys: Object.keys(sessionStorage),
          cookies: document.cookie,
        };
      } catch { /* about:blank has no storage origin */ }
    });
    origin = performance.now();
    page = await context.newPage();
    pageCreationMs = Number((performance.now() - origin).toFixed(1));
    video = page.video();
    page.on('pageerror', (error) => recordError('pageerror', error));
    page.on('console', (message) => {
      if (message.type() === 'error') recordError('console', message.text(), { location: message.location() });
    });
    page.on('requestfailed', (request) => {
      const reason = request.failure()?.errorText ?? 'Unknown request failure';
      recordError('requestfailed', reason, { url: request.url() }, reason.includes('ERR_ABORTED') ? 'warning' : 'error');
    });
    page.on('response', (response) => {
      if (response.status() >= 400) recordError('http', `HTTP ${response.status()}`, { url: response.url() });
    });
    await step('Load Home with empty browser storage', async () => {
      const response = await page.goto(baseURL.href, { waitUntil: 'domcontentloaded' });
      expect(response?.ok(), 'Home HTTP response').toBe(true);
      await ready('Home');
      await page.evaluate(() => document.fonts.ready);
      initialStorage = await page.evaluate(() => window.__formaDemoInitialStorage);
      expect(initialStorage).toEqual({ localStorageKeys: [], sessionStorageKeys: [], cookies: '' });
      expect(await context.cookies()).toEqual([]);
      expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(false);
      await expect(page.locator('.reduce-motion')).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Make room for the extraordinary.', exact: true })).toBeVisible();
      await expect(page.getByRole('group', { name: 'Creative mode' }).getByRole('button')).toHaveCount(4);
    });
    await page.evaluate(installOverlay, { runId });
    await cue('FORMA · Interaction walkthrough');
    await page.mouse.move(pointer.x, pointer.y);
    if (preflight) {
      await expect(page.locator('#forma-recording-overlay')).toHaveCSS('pointer-events', 'none');
      await expect(page.getByRole('textbox', { name: 'Creative prompt', exact: true })).toBeVisible();
      await hold(400);
    } else {
      await chapter('home', '01 Home · Modes and references', 22, async () => {
        await hold(1200);
        await step('Save 1920x1080 Home poster', async () => {
          await page.screenshot({ path: outputs['poster.png'], fullPage: false, animations: 'allow' });
          posterSaved = true;
        });
        await step('Cycle Image, Video, Audio and Chat modes', async () => {
          const modes = page.getByRole('group', { name: 'Creative mode' });
          for (const name of ['Image', 'Video', 'Audio', 'Chat']) {
            const mode = modes.getByRole('button', { name, exact: true });
            await click(mode, 550);
            await expect(mode).toHaveAttribute('aria-pressed', 'true');
          }
        });
        await step('Move across the Home spotlight', async () => {
          const border = page.locator('.home-omnibox .spotlight-border');
          const before = await border.evaluate((node) => getComputedStyle(node).backgroundImage);
          await pointAt(page.locator('.home-omnibox'), 0.12, 0.25);
          await pointAt(page.locator('.home-omnibox'), 0.88, 0.75, 1000);
          await expect.poll(() => border.evaluate((node) => getComputedStyle(node).backgroundImage)).not.toBe(before);
        });
        await step('Hover and scrub the dunes preview', async () => {
          const card = button('Explore Where the wind goes');
          await pointAt(card, 0.18, 0.55);
          await expect(card).toHaveClass(/is-scrubbing/);
          await pointAt(card, 0.8, 0.55, 1700);
          await expect.poll(() => card.locator('.home-video-track i').evaluate((node) => parseFloat(node.style.width))).toBeGreaterThan(75);
          await hold(700);
        });
        await cue('01 Home · Submit a direction');
        await step('Submit a Home prompt into Chat', async () => {
          const prompt = 'A quiet architectural film with soft light and a slow camera.';
          await type(page.getByRole('textbox', { name: 'Creative prompt', exact: true }), prompt);
          await click(button('Create from prompt'));
          // The required submit demonstrates the app's own handoff; all later navigation uses the rail.
          await ready('Chat');
          await expect(page.getByRole('textbox', { name: 'Message FORMA', exact: true })).toHaveValue(prompt);
        });
      });
      await chapter('chat', '02 Chat · References and conversation', 30, async () => {
        await step('Select the Reasoning model', async () => {
          await click(page.locator('.chat-model-trigger'));
          await expect(page.getByRole('menu', { name: 'Choose a model', exact: true })).toBeVisible();
          await hold(700);
          await click(page.getByRole('menuitemradio', { name: /Reasoning model/ }));
          await expect(page.locator('.chat-model-trigger')).toContainText('Reasoning model');
        });
        await step('Attach an in-memory text reference', async () => {
          const chooser = page.waitForEvent('filechooser');
          await click(button('Attach files'), 100);
          await (await chooser).setFiles({ name: 'direction.txt', mimeType: 'text/plain', buffer: Buffer.from('Softer light. Slower camera. Keep the analog score restrained.') });
          await expect(page.locator('.chat-draft-attachment')).toContainText('direction.txt');
          await hold(1000);
        });
        await step('Send the direction and await the simulated reply', async () => {
          await type(page.getByRole('textbox', { name: 'Message FORMA', exact: true }), 'Make the light softer and the camera slower.');
          await click(button('Send message'), 80);
          await expect(page.getByText('Finding the thread in your idea…', { exact: true })).toBeVisible();
          await expect(page.locator('.chat-followup-message')).toHaveCount(1);
          await expect(page.locator('.chat-user-message').last()).toContainText('direction.txt');
          await expect(page.getByRole('textbox', { name: 'Message FORMA', exact: true })).toHaveValue('');
          await hold(1700);
        });
        await cue('02 Chat · Copy and resize the canvas');
        await step('Copy the canvas recipe into the isolated clipboard', async () => {
          await click(page.getByRole('tab', { name: 'Source', exact: true }));
          await expect(page.getByRole('tabpanel', { name: 'Source', exact: true })).toBeVisible();
          await click(button('Copy canvas JSON'), 150);
          await expect(button('Copy canvas JSON')).toContainText('Copied');
          const copied = await page.evaluate(() => navigator.clipboard.readText());
          expect(JSON.parse(copied).scene).toBe('Still House');
          await hold(900);
          await click(page.getByRole('tab', { name: 'Preview', exact: true }));
          await expect(page.getByRole('tabpanel', { name: 'Preview', exact: true })).toBeVisible();
        });
        await step('Drag the Live Canvas divider', async () => {
          const divider = page.getByRole('separator', { name: 'Resize live canvas', exact: true });
          const before = Number(await divider.getAttribute('aria-valuenow'));
          const b = await pointAt(divider);
          await page.mouse.down();
          try { await moveTo(b.x + b.width / 2 - 145, b.y + b.height / 2, 1400); }
          finally { await page.mouse.up(); }
          await expect.poll(async () => Number(await divider.getAttribute('aria-valuenow'))).toBeGreaterThan(before + 4);
          await hold(1000);
        });
        await step('Collapse and restore Live Canvas', async () => {
          await click(button('Close live canvas'));
          await expect(button('Toggle live canvas')).toHaveAttribute('aria-expanded', 'false');
          await expect(page.getByRole('separator', { name: 'Resize live canvas', exact: true })).toHaveCount(0);
          await hold(700);
          await click(button('Toggle live canvas'));
          await expect(button('Toggle live canvas')).toHaveAttribute('aria-expanded', 'true');
          await expect(page.getByRole('separator', { name: 'Resize live canvas', exact: true })).toBeVisible();
        });
      });
      await chapter('visual', '03 Visual · Scene controls', 32, async () => {
        await nav('Visual Studio');
        await expect(button('Play video preview')).toBeVisible();
        await step('Drag lighting, camera motion and chaos sliders', async () => {
          await range(slider('Lighting'), 84);
          await range(slider('Camera Motion'), 48);
          await range(slider('Chaos'), 28);
          await expect.poll(() => page.locator('.scene-photo').evaluate((node) => getComputedStyle(node).filter)).toContain('brightness(');
        });
        await step('Change aspect ratio and add a style reference', async () => {
          await click(button('Aspect ratio 1:1'));
          await expect(button('Aspect ratio 1:1')).toHaveAttribute('aria-pressed', 'true');
          await expect.poll(async () => {
            const b = await page.locator('.scene-viewport').boundingBox();
            return b ? Math.abs(b.width - b.height) : 1000;
          }).toBeLessThan(2);
          await hold(650);
          await click(button('Aspect ratio 16:9'));
          await expect(button('Aspect ratio 16:9')).toHaveAttribute('aria-pressed', 'true');
          await click(button('detail reference'));
          await expect(button('detail reference')).toHaveAttribute('aria-pressed', 'true');
        });
        await cue('03 Visual · Timeline and prototype take');
        await step('Scrub the timeline and add a keyframe', async () => {
          const before = await page.locator('.scene-photo').evaluate((node) => getComputedStyle(node).transform);
          await scrub(slider('Video timeline'), 0.55);
          await expect.poll(() => page.locator('.scene-photo').evaluate((node) => getComputedStyle(node).transform)).not.toBe(before);
          await click(button('Add keyframe'));
          await expect(page.locator('.keyframe-lane i')).toHaveCount(5);
        });
        await step('Play, observe time advance, then pause video', async () => {
          const timeline = slider('Video timeline');
          const before = Number(await timeline.getAttribute('aria-valuenow'));
          await click(button('Play video preview'), 100);
          await expect(button('Pause video preview')).toBeVisible();
          await expect.poll(async () => Number(await timeline.getAttribute('aria-valuenow'))).toBeGreaterThan(before + 0.3);
          await hold(2000);
          await click(button('Pause video preview'));
          await expect(button('Play video preview')).toBeVisible();
          const stopped = await timeline.getAttribute('aria-valuenow');
          await hold(450);
          await expect(timeline).toHaveAttribute('aria-valuenow', stopped);
        });
        await step('Generate a prototype visual take', async () => {
          await click(button('Generate sequence'), 80);
          await expect(page.getByText('Developing preview…', { exact: true })).toBeVisible();
          await expect(button('Generate sequence')).toBeVisible();
          await expect(page.locator('.inspector-kicker')).toContainText('05');
          await hold(1400);
        });
      });
      await chapter('audio', '04 Audio · Dial and waveform controls', 34, async () => {
        await nav('Audio Lab');
        await step('Drag Tempo, then fine-adjust with the wheel', async () => {
          const tempo = slider('Tempo');
          const b = await pointAt(tempo);
          await page.mouse.down();
          try { await moveTo(b.x + b.width / 2, b.y + b.height / 2 - 32, 1200); }
          finally { await page.mouse.up(); }
          await expect(tempo).toHaveAttribute('aria-valuenow', '144');
          await pointAt(tempo);
          await expect(tempo).toBeFocused();
          await page.mouse.wheel(0, -120);
          await expect(tempo).toHaveAttribute('aria-valuenow', '145');
          await hold(800);
        });
        await step('Drag the Energy dial', async () => {
          const energy = slider('Energy');
          const b = await pointAt(energy);
          await page.mouse.down();
          try { await moveTo(b.x + b.width / 2, b.y + b.height / 2 - 24, 1000); }
          finally { await page.mouse.up(); }
          await expect(energy).toHaveAttribute('aria-valuenow', '79');
        });
        await step('Scrub master waveform and verify synchronized stems', async () => {
          await scrub(slider('Master audio waveform'), 0.6);
          for (const stem of ['Vocals', 'Analog Synth', 'Percussion']) {
            await expect.poll(async () => Number(await slider(`${stem} waveform`).getAttribute('aria-valuenow'))).toBeCloseTo(19.2, 1);
          }
        });
        await cue('04 Audio · Mixer and visual playback');
        await step('Mute, solo, and adjust stem and master volume', async () => {
          await click(button('Mute Vocals'));
          await expect(button('Mute Vocals')).toHaveAttribute('aria-pressed', 'true');
          await expect(page.locator('.stem-row').nth(0)).toHaveClass(/is-muted/);
          await click(button('Solo Analog Synth'));
          await expect(button('Solo Analog Synth')).toHaveAttribute('aria-pressed', 'true');
          await expect(page.locator('.stem-row').nth(2)).toHaveClass(/is-muted/);
          await range(slider('Analog Synth volume'), -12.5);
          await range(slider('Master volume'), 64);
        });
        await step('Play and pause the silent waveform simulation', async () => {
          const master = slider('Master audio waveform');
          const before = Number(await master.getAttribute('aria-valuenow'));
          await click(button('Play audio preview'), 100);
          await expect.poll(async () => Number(await master.getAttribute('aria-valuenow'))).toBeGreaterThan(before + 0.3);
          await expect(page.locator('.level-meter.playing')).toHaveCount(1);
          await hold(2200);
          await click(button('Pause audio preview'));
          await expect(button('Play audio preview')).toBeVisible();
          const stopped = await master.getAttribute('aria-valuenow');
          await hold(400);
          await expect(master).toHaveAttribute('aria-valuenow', stopped);
        });
        await step('Generate a prototype audio take', async () => {
          await click(button('Generate sound'), 80);
          await expect(page.getByText('Finding your frequency…', { exact: true })).toBeVisible();
          await expect(button('Generate sound')).toBeVisible();
          await expect(page.locator('.master-wave-header')).toContainText('05');
          await hold(1400);
        });
      });
      await chapter('assets', '05 Assets · Local prototype library', 14, async () => {
        await nav('Assets');
        await step('Find the generated visual and audio takes', async () => {
          await expect(button('Open Still House · Take 05')).toBeVisible();
          await expect(button('Open Soft machines · Take 05')).toBeVisible();
          await click(page.locator('.library-filters').getByRole('button', { name: 'Audio', exact: true }));
          await expect(button('Open Still House · Take 05')).toHaveCount(0);
          await expect(button('Open Soft machines · Take 05')).toBeVisible();
          await hold(700);
          await click(page.locator('.library-filters').getByRole('button', { name: 'All', exact: true }));
          await type(page.getByRole('textbox', { name: 'Search assets', exact: true }), 'Take 05');
          await expect(page.locator('.library-card-open')).toHaveCount(2);
        });
        await step('Inspect removal confirmation and keep the local take', async () => {
          await click(button('Remove Still House · Take 05'));
          const dialog = page.getByRole('alertdialog', { name: 'Remove local asset', exact: true });
          await expect(dialog).toBeVisible();
          await expect(dialog.getByRole('button', { name: 'Keep', exact: true })).toBeFocused();
          await hold(900);
          await click(dialog.getByRole('button', { name: 'Keep', exact: true }));
          await expect(dialog).toHaveCount(0);
          await expect(button('Open Still House · Take 05')).toBeVisible();
        });
      });
      await chapter('command', '06 Command · Search workspaces', 8, async () => {
        await step('Open the command menu, search and close', async () => {
          await click(button('Open command menu'));
          const dialog = page.getByRole('dialog', { name: 'Command menu', exact: true });
          await expect(dialog).toBeVisible();
          const search = dialog.getByRole('textbox', { name: 'Search commands', exact: true });
          await expect(search).toBeFocused();
          await type(search, 'Audio');
          await expect(dialog.getByRole('button', { name: 'Audio Lab', exact: true })).toBeVisible();
          await expect(dialog.getByRole('button', { name: 'Home', exact: true })).toHaveCount(0);
          await pointAt(dialog.getByRole('button', { name: 'Audio Lab', exact: true }));
          await hold(1200);
          await page.keyboard.press('Escape');
          await expect(dialog).toHaveCount(0);
          await expect(button('Open command menu')).toBeFocused();
          await expect(page).toHaveURL(/#assets$/);
        });
      });
      await chapter('motion', '07 Settings · Reduced motion', 14, async () => {
        await nav('Settings');
        const preference = page.getByRole('switch', { name: 'Reduce motion', exact: true });
        const mountedSettings = page.locator('.nav-rail').getByRole('button', { name: 'Settings', exact: true });
        const pressScale = async (reduced) => {
          await pointAt(mountedSettings);
          await page.mouse.down();
          try {
            const scale = () => mountedSettings.evaluate((node) => new DOMMatrixReadOnly(getComputedStyle(node).transform).a);
            if (reduced) await expect.poll(scale).toBeCloseTo(1, 3);
            else await expect.poll(scale).toBeLessThan(0.99);
            await hold(450);
            return { reduced, heldScale: await scale() };
          } finally { await page.mouse.up(); }
        };
        await step('Observe a normal button spring', async () => {
          await expect(preference).toHaveAttribute('aria-checked', 'false');
          return pressScale(false);
        });
        await step('Enable Reduce motion and verify the existing button stops scaling', async () => {
          await click(preference);
          await expect(preference).toHaveAttribute('aria-checked', 'true');
          await expect(page.locator('.reduce-motion .app-shell')).toBeVisible();
          return pressScale(true);
        });
        await step('Restore normal motion and verify the spring resumes', async () => {
          await click(preference);
          await expect(preference).toHaveAttribute('aria-checked', 'false');
          await expect(page.locator('.reduce-motion')).toHaveCount(0);
          return pressScale(false);
        });
        await expect(page.getByText('All changes saved', { exact: true })).toBeVisible();
      });
      await chapter('closing', 'FORMA · Prototype / visual playback only', 4, async () => {
        await nav('Home');
        await moveTo(980, 92, 700);
        await hold(900);
      });
    }
    if (errors.some((entry) => entry.severity === 'error')) throw new Error('Browser errors were captured; inspect errors.json.');
  } catch (error) {
    recordError(interrupted ? 'interrupted' : 'recording', error);
    console.error('[FORMA recorder] failed:', error.stack ?? error);
    process.exitCode ||= 1;
  } finally {
    // Closing the context first is required for Playwright's native WebM to finish writing.
    endedAtSeconds = now();
    if (context) {
      try { await context.close(); }
      catch (error) { recordError('context-close', error); }
    }
    if (video && !preflight) {
      try {
        rawVideoPath = await video.path();
        await video.saveAs(outputs['forma-interactions.webm']);
        expect((await stat(outputs['forma-interactions.webm'])).size).toBeGreaterThan(0);
        videoSaved = true;
      } catch (error) { recordError('video-save', error); }
    }
    if (browser) {
      try { await browser.close(); }
      catch (error) { recordError('browser-close', error); }
    }
    process.off('SIGINT', onInterrupt);
    process.off('SIGTERM', onTerminate);
    if (failed) process.exitCode ||= 1;
    const timing = {
      basis: 'Monotonic elapsed seconds measured during this run, zero immediately before context.newPage().',
      note: 'Native WebM first-frame startup is not exposed by Playwright; chapter times are wall-clock cues, not frame-accurate edit points.',
      pageCreationMs, endSeconds: endedAtSeconds,
    };
    if (!preflight) {
      const documents = {
        'chapters.json': { schemaVersion: 1, runId, baseURL: baseURL.href, status: failed ? 'failed' : 'passed', viewport, timing, chapters },
        'action-log.json': { schemaVersion: 1, runId, timing, initialStorage, clipboard: 'in-memory adapter; no OS clipboard access', actions },
        'errors.json': { schemaVersion: 1, runId, failed, errors },
      };
      // Keep attempting the other evidence files if one write fails; preserve the original exit code.
      for (const [name, data] of Object.entries(documents)) {
        try { await writeFile(outputs[name], `${JSON.stringify(data, null, 2)}\n`); }
        catch (error) { failed = true; process.exitCode ||= 1; console.error(`[FORMA recorder] Cannot write ${name}:`, error.message); }
      }
    }
    console.log(JSON.stringify({
      mode: preflight ? 'preflight (no recording/files)' : 'recording',
      status: failed ? 'failed' : 'passed', exitCode: process.exitCode || 0, runId,
      elapsedSeconds: endedAtSeconds, viewport, chaptersCompleted: chapters.filter((item) => item.status === 'passed').length,
      actionsPassed: actions.filter((item) => item.status === 'passed').length,
      errorCount: errors.filter((item) => item.severity === 'error').length,
      warningCount: errors.filter((item) => item.severity === 'warning').length,
      ...(preflight ? { initialStorage, overlayPlacement } : { videoSaved, posterSaved, rawVideoPath, outputs }),
    }, null, 2));
  }
}

// Runs only inside the fresh recording page. Shadow DOM isolates recording UI from app CSS.
function installOverlay({ runId }) {
  if (document.getElementById('forma-recording-overlay')) throw new Error('Overlay already installed.');
  const host = document.createElement('div');
  host.id = 'forma-recording-overlay';
  host.dataset.run = runId;
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none;';
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `
    <style>
      :host, :host * { pointer-events:none !important; user-select:none !important; box-sizing:border-box; }
      .caption { position:fixed; height:46px; padding:6px 16px; border:1px solid #ffffff19;
        border-radius:9px; background:#111116f2; color:#eeedf0; text-align:center;
        font:500 13px/17px Inter,Arial,sans-serif; letter-spacing:.15px; }
      .caption small { display:block; color:#b9b5b2; font:400 10px/15px Inter,Arial,sans-serif; }
      .cursor { position:fixed; left:0; top:0; width:24px; height:29px;
        filter:drop-shadow(0 2px 3px #000c); will-change:transform; transition:transform .12s linear; }
      .cursor svg { display:block; width:24px; height:29px; transform-origin:2px 2px; }
      .cursor[data-down=true] svg { transform:scale(.9); }
      .ring { position:fixed; width:20px; height:20px; border-radius:50%; border:2px solid #ffad68;
        background:#ff8c2c22; margin:-10px 0 0 -10px; }
    </style>
    <div class="caption"><span></span><small>Prototype / visual playback only</small></div>
    <div class="cursor"><svg viewBox="0 0 24 29"><path d="M2 2 L2 23 L7.6 18 L12 27 L16 25 L11.5 16.5 L20 16 Z" fill="#f7f4ed" stroke="#18181d" stroke-width="1.5" stroke-linejoin="round"/></svg></div>`;
  document.body.appendChild(host);
  const caption = shadow.querySelector('.caption');
  const cursor = shadow.querySelector('.cursor');
  const placeCaption = () => {
    const bar = document.querySelector('.topbar')?.getBoundingClientRect();
    const crumbs = document.querySelector('.breadcrumbs')?.getBoundingClientRect();
    const actions = document.querySelector('.header-actions')?.getBoundingClientRect();
    if (!bar || !crumbs || !actions) throw new Error('Cannot locate the topbar caption gap.');
    const left = crumbs.right + 24;
    const available = actions.left - 24 - left;
    if (available < 340 || bar.height < 50) throw new Error('No safe caption space: refusing to cover controls.');
    const width = Math.min(440, available);
    const placement = { x: left + (available - width) / 2, y: bar.top + (bar.height - 46) / 2, width, height: 46 };
    Object.assign(caption.style, { left: `${placement.x}px`, top: `${placement.y}px`, width: `${width}px` });
    return placement;
  };
  const setCaption = (text) => {
    caption.querySelector('span').textContent = text;
    return placeCaption();
  };
  const follow = (event) => { cursor.style.transform = `translate3d(${event.clientX}px,${event.clientY}px,0)`; };
  const ripple = (event, wheel = false) => {
    follow(event);
    const ring = document.createElement('div');
    ring.className = 'ring';
    ring.style.left = `${event.clientX}px`;
    ring.style.top = `${event.clientY}px`;
    if (wheel) ring.style.borderColor = '#e2e8f0';
    shadow.appendChild(ring);
    const animation = ring.animate([
      { transform: 'scale(.6)', opacity: 1 },
      { transform: `scale(${wheel ? 1.6 : 2.5})`, opacity: 0 },
    ], { duration: wheel ? 300 : 500, easing: 'ease-out' });
    animation.finished.then(() => ring.remove(), () => ring.remove());
  };
  document.addEventListener('mousemove', follow, { capture: true, passive: true });
  document.addEventListener('pointerdown', (event) => { cursor.dataset.down = 'true'; ripple(event); }, { capture: true, passive: true });
  const release = () => { cursor.dataset.down = 'false'; };
  document.addEventListener('pointerup', release, { capture: true, passive: true });
  document.addEventListener('pointercancel', release, { capture: true, passive: true });
  document.addEventListener('wheel', (event) => ripple(event, true), { capture: true, passive: true });
  window.addEventListener('resize', placeCaption);
  window.__formaDemo = Object.freeze({ setCaption, placeCaption });
  placeCaption();
}
