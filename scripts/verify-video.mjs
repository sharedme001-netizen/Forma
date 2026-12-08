import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const encoder = process.env.FORMA_FFMPEG || 'ffmpeg';
const file = `${root}evidence/demo/forma-interactions.mp4`;
const recording = JSON.parse(await readFile(`${root}evidence/demo/chapters.json`, 'utf8'));
if (recording.status !== 'passed' || !recording.chapters?.length)
  throw new Error('A complete successful recording is required');
const result = {
  status: 'running',
  fullDecode: null,
  browser: null,
  bytes: (await stat(file)).size,
};
let browser;
try {
  result.fullDecode = await new Promise((resolve, reject) => {
    const child = spawn(encoder, [
      '-hide_banner',
      '-nostdin',
      '-v',
      'error',
      '-xerror',
      '-i',
      file,
      '-map',
      '0:v:0',
      '-f',
      'null',
      '-',
    ]);
    let stderr = '';
    child.stderr.on('data', (data) => {
      stderr += data;
    });
    child.on('error', reject);
    child.on('close', (code) =>
      code === 0
        ? resolve({ status: 'passed', exitCode: code, stderr })
        : reject(new Error(`Decode failed (${code}): ${stderr}`)),
    );
  });
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.goto(pathToFileURL(file).href);
  result.browser = await page.evaluate(async (recording) => {
    const video = document.querySelector('video');
    if (!video) throw new Error('Browser did not create a video player');
    const event = (name) =>
      new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error(`Timed out awaiting ${name}`)), 15000);
        video.addEventListener(
          name,
          () => {
            clearTimeout(timeout);
            resolve();
          },
          { once: true },
        );
        video.addEventListener(
          'error',
          () => {
            clearTimeout(timeout);
            reject(new Error(`Media error ${video.error?.code}`));
          },
          { once: true },
        );
      });
    if (video.readyState < 1) await event('loadedmetadata');
    video.pause();
    if (
      video.videoWidth !== recording.viewport.width ||
      video.videoHeight !== recording.viewport.height
    )
      throw new Error('Incorrect video size');
    if (Math.abs(video.duration - recording.timing.endSeconds) > 5)
      throw new Error(`Incorrect duration ${video.duration}`);
    const metadata = {
      width: video.videoWidth,
      height: video.videoHeight,
      durationSeconds: video.duration,
      seeks: [],
    };
    for (const chapter of recording.chapters) {
      const time = Math.min(video.duration - 1, (chapter.startSeconds + chapter.endSeconds) / 2);
      const ready = event('seeked');
      video.currentTime = time;
      await ready;
      if (video.error) throw new Error(`Media error at ${time}`);
      metadata.seeks.push({
        requested: time,
        actual: video.currentTime,
        readyState: video.readyState,
      });
    }
    const start = video.currentTime;
    video.muted = true;
    await video.play();
    await new Promise((resolve) => setTimeout(resolve, 500));
    video.pause();
    if (video.currentTime <= start) throw new Error('Playback did not advance');
    return { status: 'passed', ...metadata, playbackAdvanced: true };
  }, recording);
  result.status = 'passed';
} catch (error) {
  result.status = 'failed';
  result.error = error.message;
  process.exitCode = 1;
} finally {
  await browser?.close();
  await writeFile(
    `${root}evidence/demo/video-validation.json`,
    `${JSON.stringify(result, null, 2)}\n`,
  );
  console.log(JSON.stringify(result, null, 2));
}
