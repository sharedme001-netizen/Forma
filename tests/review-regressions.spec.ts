import { test, expect, type Page } from '@playwright/test';

const storageKey = 'forma-studio-v1';
async function open(page: Page, view: string) {
  await page.goto(`/#${view}`);
  await expect(page.locator('.workspace-view')).toHaveCSS('opacity', '1');
  await expect(page.locator('.workspace-loading')).toHaveCount(0);
}
async function nav(page: Page, name: string, selector: string) {
  await page.locator('.nav-rail').getByRole('button', { name, exact: true }).click();
  await expect(page.locator(selector)).toBeVisible();
}
async function saved(page: Page) {
  await expect(page.getByText('All changes saved', { exact: true })).toBeVisible();
}

test('Camera motion covers the canvas at both endpoints across ratios and zooms', async ({
  page,
}) => {
  await open(page, 'visual');
  await page.getByRole('slider', { name: 'Camera Motion', exact: true }).fill('100');
  for (const ratio of ['16:9', '1:1', '9:16', '21:9']) {
    await page.getByRole('button', { name: `Aspect ratio ${ratio}`, exact: true }).click();
    for (const zoom of ['100', '200']) {
      await page.getByRole('combobox', { name: 'Viewport zoom' }).selectOption(zoom);
      for (const endpoint of ['Go to beginning', 'Go to end']) {
        await page.getByRole('button', { name: endpoint, exact: true }).click();
        await expect
          .poll(
            () =>
              page.evaluate(() => {
                const viewport = document.querySelector('.scene-viewport')!.getBoundingClientRect();
                const photo = document.querySelector('.scene-photo')!.getBoundingClientRect();
                return Math.max(
                  photo.left - viewport.left,
                  viewport.right - photo.right,
                  photo.top - viewport.top,
                  viewport.bottom - photo.bottom,
                );
              }),
            { message: `${ratio} at ${zoom}% / ${endpoint} must cover the canvas` },
          )
          .toBeLessThan(1);
      }
    }
  }
});

test('Added keyframes survive workspace navigation and reload', async ({ page }) => {
  await open(page, 'visual');
  await page.getByRole('slider', { name: 'Video timeline', exact: true }).press('End');
  await page.getByRole('button', { name: 'Add keyframe', exact: true }).click();
  await expect(page.locator('.keyframe-lane i')).toHaveCount(5);
  await nav(page, 'Home', '.home-page');
  await nav(page, 'Visual Studio', '.visual-workspace');
  await expect(page.locator('.keyframe-lane i')).toHaveCount(5);
  await saved(page);
  await page.reload();
  await expect(page.locator('.keyframe-lane i')).toHaveCount(5);
  expect(
    await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)!).state.keyframes,
      storageKey,
    ),
  ).toEqual([0.6, 4, 8, 11.5, 12]);
});

test('Restoring an Image take from History stops the hidden video transport', async ({ page }) => {
  await open(page, 'visual');
  await page.locator('.studio-mode').getByRole('button', { name: 'Image', exact: true }).click();
  await page.getByRole('button', { name: 'Generate image', exact: true }).click();
  await expect(page.getByText('Developing preview…', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Generate image', exact: true })).toBeVisible();
  await page.locator('.studio-mode').getByRole('button', { name: 'Video', exact: true }).click();
  await page.getByRole('button', { name: 'Play video preview', exact: true }).click();
  await expect
    .poll(async () =>
      Number(
        await page
          .getByRole('slider', { name: 'Video timeline', exact: true })
          .getAttribute('aria-valuenow'),
      ),
    )
    .toBeGreaterThan(4.2);
  await page.getByRole('button', { name: 'History', exact: true }).click();
  await page
    .locator('.history-popover')
    .getByRole('button', { name: 'Still House · Take 05', exact: true })
    .click();
  await expect(page.locator('.image-review-strip')).toBeVisible();
  await page.locator('#main-content').focus();
  await page.keyboard.press('Space');
  const changes = await page
    .locator('.scene-top .scene-badge')
    .last()
    .evaluate(
      (node) =>
        new Promise<number>((resolve) => {
          let count = 0;
          const observer = new MutationObserver(() => count++);
          observer.observe(node, { childList: true, subtree: true, characterData: true });
          setTimeout(() => {
            observer.disconnect();
            resolve(count);
          }, 650);
        }),
    );
  expect(changes).toBe(0);
  await page.locator('.studio-mode').getByRole('button', { name: 'Video', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Play video preview', exact: true })).toBeVisible();
});

test('Two tabs merge independent changes and synchronize saved fields', async ({
  page,
  context,
}) => {
  await open(page, 'settings');
  const second = await context.newPage();
  await open(second, 'settings');
  const project = page.getByRole('textbox', { name: 'Project name', exact: true });
  const remoteProject = second.getByRole('textbox', { name: 'Project name', exact: true });
  await project.fill('Light House');
  await saved(page);
  await expect(remoteProject).toHaveValue('Light House');
  await second.getByRole('switch', { name: 'Reduce motion', exact: true }).click();
  await saved(second);
  await expect(project).toHaveValue('Light House');
  await expect(page.getByRole('switch', { name: 'Reduce motion', exact: true })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await Promise.all([
    project.fill('Shared Studio'),
    second.getByRole('textbox', { name: 'Workspace name', exact: true }).fill('Collective'),
  ]);
  await Promise.all([saved(page), saved(second)]);
  await expect(remoteProject).toHaveValue('Shared Studio');
  await expect(page.getByRole('textbox', { name: 'Workspace name', exact: true })).toHaveValue(
    'Collective',
  );
  await page.reload();
  await expect(project).toHaveValue('Shared Studio');
  await expect(page.getByRole('textbox', { name: 'Workspace name', exact: true })).toHaveValue(
    'Collective',
  );
  await project.fill('Flushed on reload');
  await page.reload();
  await expect(project).toHaveValue('Flushed on reload');
  await expect(remoteProject).toHaveValue('Flushed on reload');
});

test('Attachment drafts and sent previews survive navigation without persisting file contents', async ({
  page,
}) => {
  await open(page, 'chat');
  const upload = {
    name: 'reference.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="orange"/></svg>',
    ),
  };
  await page.getByLabel('Attach reference files').setInputFiles(upload);
  await page.getByRole('button', { name: 'Send message', exact: true }).click();
  await expect(page.locator('.chat-followup-message')).toHaveCount(1);
  await page.getByLabel('Attach reference files').setInputFiles({ ...upload, name: 'draft.svg' });
  await page
    .getByRole('textbox', { name: 'Message FORMA', exact: true })
    .fill('Keep this reference');
  await nav(page, 'Visual Studio', '.visual-workspace');
  await nav(page, 'Chat', '.chat-page');
  await expect(page.locator('.chat-draft-attachment')).toContainText('draft.svg');
  await expect(page.getByRole('textbox', { name: 'Message FORMA', exact: true })).toHaveValue(
    'Keep this reference',
  );
  const sentImage = page.getByRole('img', { name: 'Attached reference', exact: true });
  await expect(sentImage).toHaveCount(1);
  await expect
    .poll(() => sentImage.evaluate((node) => (node as HTMLImageElement).naturalWidth))
    .toBe(16);
  await expect
    .poll(() =>
      page
        .locator('.chat-draft-attachment img')
        .evaluate((node) => (node as HTMLImageElement).naturalWidth),
    )
    .toBe(16);
  await saved(page);
  const stored = await page.evaluate((key) => localStorage.getItem(key), storageKey);
  expect(stored).toContain('reference.svg');
  expect(stored).not.toContain('blob:');
  expect(stored).not.toContain('draft.svg');
  await page.reload();
  await expect(page.locator('.chat-user-message').last()).toContainText('reference.svg');
  await expect(page.locator('.chat-draft-attachment')).toHaveCount(0);
  await expect(sentImage).toHaveCount(0);
});

test('Command shortcut replaces Help and accepts typing while dialogs animate', async ({
  page,
}) => {
  await open(page, 'home');
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    await page.emulateMedia({ reducedMotion });
    await page.getByRole('button', { name: 'Keyboard shortcuts', exact: true }).click();
    await expect(
      page.getByRole('dialog', { name: 'Keyboard shortcuts', exact: true }),
    ).toBeVisible();
    await page.keyboard.press('Control+k');
    const search = page.getByRole('textbox', { name: 'Search commands', exact: true });
    await expect(search).toBeFocused();
    await page.keyboard.type('Audio');
    await expect(search).toHaveValue('Audio');
    const command = page.getByRole('dialog', { name: 'Command menu', exact: true });
    await expect(command.getByRole('button', { name: 'Audio Lab', exact: true })).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(command.getByRole('button', { name: 'Esc', exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.locator('[aria-modal="true"]')).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Keyboard shortcuts', exact: true }),
    ).toBeFocused();
  }
});
