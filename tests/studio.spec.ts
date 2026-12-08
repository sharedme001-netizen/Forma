import { test, expect, type Page, type Locator } from '@playwright/test';
import fs from 'node:fs/promises';
const pageRoots: Record<string, string> = {
  home: '.home-page',
  chat: '.chat-page',
  visual: '.visual-workspace',
  audio: '.audio-workspace',
  assets: '.utilities-page',
  settings: '.utilities-page',
};
const navigationViews: Record<string, string> = {
  Home: 'home',
  Chat: 'chat',
  'Visual Studio': 'visual',
  'Audio Lab': 'audio',
  Assets: 'assets',
  Settings: 'settings',
};
async function ready(page: Page, view: string) {
  const root = pageRoots[view];
  if (!root) throw new Error(`Unknown workspace: ${view}`);
  await expect(page).toHaveURL(new RegExp(`#${view}$`));
  await expect(page.locator(root)).toBeVisible();
  if (view === 'assets')
    await expect(
      page.getByRole('heading', { name: 'Everything, in its place.', exact: true }),
    ).toBeVisible();
  if (view === 'settings')
    await expect(
      page.getByRole('heading', { name: 'Your workspace. Your rhythm.', exact: true }),
    ).toBeVisible();
  await expect(page.locator('.workspace-view').filter({ has: page.locator(root) })).toHaveCSS(
    'opacity',
    '1',
  );
}
async function open(page: Page, view = 'home') {
  await page.goto(`/#${view}`);
  await ready(page, view);
  await page.evaluate(() => document.fonts.ready);
}
async function nav(page: Page, name: string, { clockPaused = false } = {}) {
  const view = navigationViews[name];
  if (!view) throw new Error(`Unknown navigation item: ${name}`);
  await page.locator('.nav-rail').getByRole('button', { name, exact: true }).click();
  if (clockPaused) await page.clock.runFor(100);
  await ready(page, view);
}
async function openWithPausedClock(page: Page, view: string, warmRoutes: string[] = []) {
  const start = new Date('2026-01-01T12:00:00Z');
  await page.clock.install({ time: start });
  await open(page, view);
  // Resolve lazy modules before freezing time; Suspense uses timers when committing a new page.
  for (const name of warmRoutes) await nav(page, name);
  // Finish startup animations and autosave, then hold application timers for the interaction under test.
  await page.clock.pauseAt(new Date(start.getTime() + 60_000));
}
async function scrub(page: Page, locator: Locator, pct: number) {
  const b = await locator.boundingBox();
  if (!b) throw new Error('Missing scrub surface');
  await page.mouse.move(b.x + b.width * 0.1, b.y + b.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * pct, b.y + b.height * 0.5, { steps: 8 });
  await page.mouse.up();
}
async function expectValue(locator: Locator, min: number, max: number) {
  await expect
    .poll(async () => Number(await locator.getAttribute('aria-valuenow')))
    .toBeGreaterThanOrEqual(min);
  await expect
    .poll(async () => Number(await locator.getAttribute('aria-valuenow')))
    .toBeLessThanOrEqual(max);
}
test('Home routes each prompt mode and gallery card while the shell persists', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  await expect(
    page.getByRole('heading', { name: 'Make room for the extraordinary.' }),
  ).toBeVisible();
  const rail = await page.locator('.nav-rail').evaluate((node) => {
    (node as HTMLElement).dataset.persistence = 'kept';
    const r = node.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width };
  });
  for (const [mode, destination, field] of [
    ['Image', 'visual', 'Scene prompt'],
    ['Video', 'visual', 'Scene prompt'],
    ['Audio', 'audio', 'Audio prompt'],
    ['Chat', 'chat', 'Message FORMA'],
  ]) {
    await nav(page, 'Home');
    await page
      .getByRole('group', { name: 'Creative mode' })
      .getByRole('button', { name: mode, exact: true })
      .click();
    await page
      .getByRole('textbox', { name: 'Creative prompt' })
      .fill(`${mode} handoff: quiet architecture`);
    await page.getByRole('button', { name: 'Create from prompt' }).click();
    await ready(page, destination);
    await expect(page.getByRole('textbox', { name: field, exact: true })).toHaveValue(
      `${mode} handoff: quiet architecture`,
    );
    expect(await page.locator('.nav-rail').getAttribute('data-persistence')).toBe('kept');
    expect(
      await page.locator('.nav-rail').evaluate((node) => {
        const r = node.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width };
      }),
    ).toEqual(rail);
  }
  for (const [name, route] of [
    ['Explore The art of stillness', 'visual'],
    ['Explore Where the wind goes', 'visual'],
    ['Explore Soft machines', 'audio'],
  ]) {
    await nav(page, 'Home');
    await page.getByRole('button', { name, exact: true }).click();
    await ready(page, route);
  }
  expect(errors).toEqual([]);
});
test('Chat: direct entry, copy, canvas resize, attachment and simulated message', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page, 'chat');
  await expect(page.locator('.chat-page')).toHaveCSS('display', 'flex');
  await page.getByRole('button', { name: 'Copy JSON', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Copy JSON', exact: true })).toContainText(
    'Copied',
  );
  expect(JSON.parse(await page.evaluate(() => navigator.clipboard.readText())).scene).toBe(
    'Still House',
  );
  const resize = page.getByRole('separator', { name: 'Resize live canvas' });
  await resize.focus();
  await resize.press('ArrowLeft');
  await expect(resize).toHaveAttribute('aria-valuenow', '40');
  await page.getByRole('button', { name: 'Close live canvas' }).click();
  await expect(page.getByRole('button', { name: 'Toggle live canvas' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await page.getByRole('button', { name: 'Toggle live canvas' }).click();
  await expect(page.getByRole('separator', { name: 'Resize live canvas' })).toBeVisible();
  await page.locator('.chat-model-trigger').click();
  await page.getByRole('menuitemradio', { name: /Reasoning model/ }).click();
  await expect(page.locator('.chat-model-trigger')).toContainText('Reasoning model');
  await page.getByLabel('Attach reference files').setInputFiles({
    name: 'direction.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Make the light softer.'),
  });
  await expect(page.locator('.chat-draft-attachment')).toContainText('direction.txt');
  await page
    .getByRole('textbox', { name: 'Message FORMA' })
    .fill('Make the light softer and camera slower.');
  await page.getByRole('button', { name: 'Send message', exact: true }).click();
  await expect(page.locator('.chat-followup-message')).toHaveCount(1);
  await expect(page.locator('.chat-user-message').last()).toContainText('direction.txt');
  await expect(page.getByRole('textbox', { name: 'Message FORMA' })).toHaveValue('');
  await page.getByRole('button', { name: 'Open in Visual Studio', exact: true }).click();
  await ready(page, 'visual');
  await expect(page.getByRole('textbox', { name: 'Scene prompt' })).toHaveValue(
    'Make the light softer and camera slower.',
  );
  await nav(page, 'Chat');
  await page.getByRole('button', { name: 'Send to Audio Lab', exact: true }).last().click();
  await ready(page, 'audio');
  await expect(page.getByRole('textbox', { name: 'Audio prompt' })).toHaveValue(
    'An understated score for: Make the light softer and camera slower.',
  );
});
test('Visual parameters, aspect, scrubbing, playback, generation and export work', async ({
  page,
}) => {
  await open(page, 'visual');
  const lighting = page.getByRole('slider', { name: 'Lighting', exact: true });
  await lighting.fill('85');
  await expect(lighting).toHaveValue('85');
  await expect(page.locator('.scene-photo')).toHaveCSS('filter', /brightness\(0\.98\)/);
  const camera = page.getByRole('slider', { name: 'Camera Motion', exact: true });
  await camera.focus();
  await camera.press('ArrowRight');
  await expect(camera).toHaveValue('25');
  await page.getByRole('button', { name: 'Aspect ratio 1:1', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Aspect ratio 1:1', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect
    .poll(async () => {
      const b = await page.locator('.scene-viewport').boundingBox();
      return b ? Math.abs(b.width - b.height) : 100;
    })
    .toBeLessThan(2);
  await page.getByRole('button', { name: 'detail reference', exact: true }).click();
  await expect(page.getByRole('button', { name: 'detail reference', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const timeline = page.getByRole('slider', { name: 'Video timeline', exact: true });
  await scrub(page, timeline, 0.7);
  await expectValue(timeline, 8.2, 8.6);
  await page.getByRole('button', { name: 'Add keyframe' }).click();
  await expect(page.locator('.keyframe-lane i')).toHaveCount(5);
  const before = Number(await timeline.getAttribute('aria-valuenow'));
  await page.getByRole('button', { name: 'Play video preview' }).click();
  await expect
    .poll(async () => Number(await timeline.getAttribute('aria-valuenow')))
    .toBeGreaterThan(before + 0.25);
  await page.getByRole('button', { name: 'Pause video preview' }).click();
  await page.getByRole('button', { name: 'Generate sequence', exact: false }).click();
  await expect(page.getByText('Developing preview…')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Generate sequence', exact: false })).toBeVisible({
    timeout: 10000,
  });
  await expect(page.locator('.inspector-kicker')).toContainText('05');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export recipe', exact: true }).click();
  expect((await download).suggestedFilename()).toBe('forma-scene-recipe.json');
  await nav(page, 'Assets');
  await expect(
    page.getByRole('button', { name: 'Open Still House · Take 05', exact: true }),
  ).toBeVisible();
});
test('Audio dials support drag, keyboard and wheel; mixer and waveform synchronize', async ({
  page,
}) => {
  await open(page, 'audio');
  const tempo = page.getByRole('slider', { name: 'Tempo', exact: true });
  await tempo.focus();
  await tempo.press('ArrowUp');
  await expect(tempo).toHaveAttribute('aria-valuenow', '121');
  const b = await tempo.boundingBox();
  if (!b) throw new Error('No tempo');
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 - 40, { steps: 10 });
  await page.mouse.up();
  await expect(tempo).toHaveAttribute('aria-valuenow', '151');
  await page.mouse.wheel(0, -120);
  await expect(tempo).toHaveAttribute('aria-valuenow', '152');
  const energy = page.getByRole('slider', { name: 'Energy', exact: true });
  await energy.focus();
  await energy.press('End');
  await expect(energy).toHaveAttribute('aria-valuenow', '100');
  await energy.press('Home');
  await expect(energy).toHaveAttribute('aria-valuenow', '0');
  await page.getByRole('button', { name: 'Mute Vocals', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Mute Vocals' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('.stem-row').nth(0)).toHaveClass(/is-muted/);
  await page.getByRole('button', { name: 'Solo Analog Synth' }).click();
  await expect(page.locator('.stem-row').nth(2)).toHaveClass(/is-muted/);
  await page.getByRole('slider', { name: 'Analog Synth volume', exact: true }).fill('-12.5');
  await expect(page.getByRole('slider', { name: 'Analog Synth volume', exact: true })).toHaveValue(
    '-12.5',
  );
  const master = page.getByRole('slider', { name: 'Master audio waveform' });
  await scrub(page, master, 0.6);
  await expectValue(master, 19, 19.4);
  for (const stem of ['Vocals', 'Analog Synth', 'Percussion'])
    await expectValue(
      page.getByRole('slider', { name: `${stem} waveform`, exact: true }),
      19,
      19.4,
    );
  await page.getByRole('button', { name: 'Play audio preview', exact: true }).click();
  await expect
    .poll(async () => Number(await master.getAttribute('aria-valuenow')))
    .toBeGreaterThan(19.6);
  await expect(page.locator('.level-meter.playing')).toHaveCount(1);
  await page.getByRole('button', { name: 'Pause audio preview', exact: true }).click();
  await page.getByRole('combobox', { name: 'Audio duration' }).selectOption('16');
  await expect(master).toHaveAttribute('aria-valuemax', '16');
  await expectValue(master, 0, 16);
  await page.getByRole('combobox', { name: 'Musical key' }).selectOption('D minor');
  await page.getByRole('button', { name: 'Generate sound', exact: false }).click();
  await expect(page.getByText('Finding your frequency…')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Generate sound', exact: false })).toBeVisible();
  await expect(page.locator('.master-wave-header')).toContainText('05');
  const volume = page.getByRole('slider', { name: 'Master volume', exact: true });
  await volume.fill('31');
  await expect(volume).toHaveValue('31');
  await expect(page.getByText('All changes saved', { exact: true })).toBeVisible();
  await nav(page, 'Home');
  await nav(page, 'Audio Lab');
  await expect(volume).toHaveValue('31');
  await page.reload();
  await ready(page, 'audio');
  await expect(volume).toHaveValue('31');
});
test('Paused video scrubbing changes the pose, and Image mode ignores playback shortcuts', async ({
  page,
}) => {
  await openWithPausedClock(page, 'visual');
  const timeline = page.getByRole('slider', { name: 'Video timeline', exact: true });
  const photo = page.locator('.scene-photo');
  const pose = () => photo.evaluate((node) => getComputedStyle(node).transform);
  const frame = async () => ({
    time: await timeline.getAttribute('aria-valuenow'),
    timecode: await page.getByTestId('video-timecode').textContent(),
    pose: await pose(),
  });
  await expect(page.getByRole('button', { name: 'Play video preview', exact: true })).toBeVisible();
  const initialPose = await pose();
  await scrub(page, timeline, 0.7);
  await expectValue(timeline, 8.2, 8.6);
  await page.clock.runFor(64);
  await expect.poll(pose).not.toBe(initialPose);
  const scrubbed = await frame();
  await page.clock.runFor(750);
  expect(await frame()).toEqual(scrubbed);
  await page.getByRole('button', { name: 'Play video preview', exact: true }).click();
  await page.clock.runFor(750);
  await expect
    .poll(async () => Number(await timeline.getAttribute('aria-valuenow')))
    .toBeGreaterThan(Number(scrubbed.time) + 0.25);
  await page.getByRole('button', { name: 'Pause video preview', exact: true }).click();
  const paused = await frame();
  await page.clock.runFor(750);
  expect(await frame()).toEqual(paused);
  await page.locator('.studio-mode').getByRole('button', { name: 'Image', exact: true }).click();
  await page.clock.runFor(64);
  await expect(timeline).toHaveCount(0);
  const imageTimecode = page.locator('.scene-top .scene-badge').last();
  const stillTime = await imageTimecode.textContent();
  const stillPose = await pose();
  await page.locator('#main-content').focus();
  await page.keyboard.press('Space');
  await page.clock.runFor(1000);
  await expect(imageTimecode).toHaveText(stillTime!);
  expect(await pose()).toBe(stillPose);
  await page.locator('.studio-mode').getByRole('button', { name: 'Video', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Play video preview', exact: true })).toBeVisible();
  await expect(timeline).toHaveAttribute('aria-valuenow', paused.time!);
});
test('A delayed chat reply preserves newer edits in both studios', async ({ page }) => {
  await openWithPausedClock(page, 'chat', ['Visual Studio', 'Audio Lab', 'Chat']);
  await page
    .getByRole('textbox', { name: 'Message FORMA', exact: true })
    .fill('An earlier direction with stark light and a brisk score.');
  await page.getByRole('button', { name: 'Send message', exact: true }).click();
  await expect(page.getByText('Finding the thread in your idea…', { exact: true })).toBeVisible();
  await expect(page.locator('.chat-followup-message')).toHaveCount(0);
  await nav(page, 'Visual Studio', { clockPaused: true });
  const visualPrompt = 'Newer visual edit: soft amber light and a still camera.';
  await page.getByRole('textbox', { name: 'Scene prompt', exact: true }).fill(visualPrompt);
  await nav(page, 'Audio Lab', { clockPaused: true });
  const audioPrompt = 'Newer audio edit: sparse piano with no percussion.';
  await page.getByRole('textbox', { name: 'Audio prompt', exact: true }).fill(audioPrompt);
  await page.clock.runFor(1500);
  await page.clock.resume();
  await expect(page.getByRole('textbox', { name: 'Audio prompt', exact: true })).toHaveValue(
    audioPrompt,
  );
  await nav(page, 'Chat');
  await expect(page.locator('.chat-followup-message')).toHaveCount(1);
  await page.getByRole('button', { name: 'Open in Visual Studio', exact: true }).click();
  await ready(page, 'visual');
  await expect(page.getByRole('textbox', { name: 'Scene prompt', exact: true })).toHaveValue(
    visualPrompt,
  );
  await nav(page, 'Chat');
  await page.getByRole('button', { name: 'Send to Audio Lab', exact: true }).last().click();
  await ready(page, 'audio');
  await expect(page.getByRole('textbox', { name: 'Audio prompt', exact: true })).toHaveValue(
    audioPrompt,
  );
});
test('Command menu preserves keyboard focus when a pending save finishes', async ({ page }) => {
  await openWithPausedClock(page, 'settings');
  await page
    .getByRole('textbox', { name: 'Project name', exact: true })
    .fill('Focus continuity study');
  await expect(page.getByText('Saving changes…', { exact: true })).toBeVisible();
  const trigger = page.getByRole('button', { name: 'Open command menu', exact: true });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Command menu', exact: true });
  const search = dialog.getByRole('textbox', { name: 'Search commands', exact: true });
  await expect(search).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Esc', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  const selected = dialog.getByRole('button', { name: 'Home', exact: true });
  await expect(selected).toBeFocused();
  await page.clock.runFor(500);
  await expect(page.getByText('All changes saved', { exact: true })).toBeVisible();
  await expect(selected).toBeFocused();
  await page.keyboard.press('Escape');
  await page.clock.runFor(100);
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});
test('Generated asset removal traps focus, restores it on Escape, and supports Keep and Remove', async ({
  page,
}) => {
  await open(page, 'visual');
  await page.getByRole('button', { name: 'Generate sequence', exact: false }).click();
  // This test targets the removal dialog; wait for the durable result rather than
  // sampling the short loading state, which is covered by the generation test.
  await expect(page.locator('.inspector-kicker')).toContainText('05');
  await nav(page, 'Assets');
  const asset = page.getByRole('button', { name: 'Open Still House · Take 05', exact: true });
  await expect(asset).toBeVisible();
  const trigger = page.getByRole('button', { name: 'Remove Still House · Take 05', exact: true });
  const dialog = page.getByRole('alertdialog', { name: 'Remove local asset', exact: true });
  const keep = dialog.getByRole('button', { name: 'Keep', exact: true });
  const remove = dialog.getByRole('button', { name: 'Remove', exact: true });
  await trigger.click();
  await expect(dialog).toBeVisible();
  await expect(keep).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(remove).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(keep).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(asset).toBeVisible();
  await trigger.click();
  await keep.click();
  await expect(dialog).toHaveCount(0);
  await expect(asset).toBeVisible();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await remove.click();
  await expect(dialog).toHaveCount(0);
  await expect(asset).toHaveCount(0);
  await expect(trigger).toHaveCount(0);
  await expect(
    page.getByRole('status').filter({ hasText: 'Take removed from the local library.' }),
  ).toBeVisible();
});
test.describe('Live motion preferences', () => {
  test.use({ reducedMotion: 'no-preference' });
  test('An existing shell button stops scaling when Reduce motion is toggled and resumes when cleared', async ({
    page,
  }) => {
    await openWithPausedClock(page, 'settings');
    const button = page.locator('.nav-rail').getByRole('button', { name: 'Settings', exact: true });
    const mountedButton = await button.elementHandle();
    if (!mountedButton) throw new Error('Missing persistent Settings button');
    const preference = page.getByRole('switch', { name: 'Reduce motion', exact: true });
    const heldScale = async () => {
      await button.hover();
      await page.mouse.down();
      try {
        await page.clock.runFor(400);
        return await button.evaluate(
          (node) => new DOMMatrixReadOnly(getComputedStyle(node).transform).a,
        );
      } finally {
        await page.mouse.up();
        await page.clock.runFor(400);
      }
    };
    await expect(preference).toHaveAttribute('aria-checked', 'false');
    expect(await heldScale()).toBeLessThan(0.99);
    await preference.click();
    await page.clock.runFor(100);
    await expect(preference).toHaveAttribute('aria-checked', 'true');
    expect(await button.evaluate((node, mounted) => node === mounted, mountedButton)).toBe(true);
    expect(await heldScale()).toBeCloseTo(1, 4);
    await preference.click();
    await page.clock.runFor(100);
    await expect(preference).toHaveAttribute('aria-checked', 'false');
    expect(await button.evaluate((node, mounted) => node === mounted, mountedButton)).toBe(true);
    expect(await heldScale()).toBeLessThan(0.99);
  });
});
test('Command palette, browser history, settings, persistence and cancellation', async ({
  page,
}) => {
  await open(page);
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('dialog', { name: 'Command menu' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Search commands' }).fill('Audio');
  await page.getByRole('dialog').getByRole('button', { name: 'Audio Lab' }).click();
  await ready(page, 'audio');
  await page.goBack();
  await ready(page, 'home');
  await nav(page, 'Settings');
  await page.getByRole('textbox', { name: 'Project name' }).fill('Evening study');
  await page.getByRole('switch', { name: 'Reduce motion' }).click();
  await expect(page.getByRole('switch', { name: 'Reduce motion' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expect(page.getByText('All changes saved')).toBeVisible();
  await page.reload();
  await ready(page, 'settings');
  await expect(page.getByRole('textbox', { name: 'Project name' })).toHaveValue('Evening study');
  await expect(page.getByRole('switch', { name: 'Reduce motion' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await nav(page, 'Visual Studio');
  await page.getByRole('button', { name: 'Generate sequence', exact: false }).click();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Generate sequence', exact: false })).toBeVisible();
  await expect(page.locator('.inspector-kicker')).toContainText('04');
});
test('Responsive layouts load without overflow or runtime errors, with screenshots', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const results: unknown[] = [];
  for (const [width, height] of [
    [1920, 1080],
    [1440, 900],
    [1024, 768],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    for (const view of ['home', 'chat', 'visual', 'audio']) {
      await open(page, view);
      await page.evaluate(async () => {
        await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
      });
      const metrics = await page.evaluate(() => {
        const main = document.querySelector('.main-content')!;
        const badImages = [...document.images]
          .filter((i) => !i.complete || !i.naturalWidth)
          .map((i) => i.src);
        const scene = document.querySelector('.scene-viewport')?.getBoundingClientRect();
        const doc = document.documentElement;
        return {
          windowWidth: innerWidth,
          docWidth: doc.scrollWidth,
          mainWidth: main.clientWidth,
          mainScrollWidth: main.scrollWidth,
          badImages,
          scene: scene ? { width: scene.width, height: scene.height } : null,
          fonts: {
            inter: document.fonts.check('14px Inter'),
            plex: document.fonts.check('12px Plex'),
          },
        };
      });
      expect(metrics.docWidth, `${view} document at ${width}`).toBeLessThanOrEqual(width);
      expect(metrics.mainScrollWidth, `${view} main overflow at ${width}`).toBeLessThanOrEqual(
        metrics.mainWidth + 1,
      );
      expect(metrics.badImages).toEqual([]);
      expect(metrics.fonts).toEqual({ inter: true, plex: true });
      if (view === 'visual') {
        expect(metrics.scene!.width).toBeGreaterThan(100);
        expect(metrics.scene!.height).toBeGreaterThan(80);
      }
      results.push({ view, width, height, ...metrics });
      await page.screenshot({ path: `evidence/${view}-${width}.png`, fullPage: false });
    }
  }
  await fs.writeFile('evidence/layout-report.json', JSON.stringify({ errors, results }, null, 2));
  expect(errors).toEqual([]);
});
