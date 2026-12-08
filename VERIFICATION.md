# FORMA verification

The standalone FORMA prototype was verified at **http://127.0.0.1:5173/** from the production Vite output. The results below describe the completed implementation review.

## Results

| Check                    | Result                                                          |
| ------------------------ | --------------------------------------------------------------- |
| `npx tsc --noEmit`       | Passed; strict TypeScript with unused locals/parameters checked |
| `npm run build`          | Passed; production Vite build with lazy workspace chunks        |
| `npm run format:check`   | Passed; all source, tests, and configuration formatted          |
| `npm run test:e2e`       | **17 passed**, Chromium, one worker, zero retries               |
| Responsive layout checks | **16 passed**: four primary workspaces at four viewport sizes   |

The browser run completed in 3.4 minutes. The responsive checks found no document or main-workspace horizontal overflow, no broken images, no missing Inter/Plex fonts, and no captured page errors at **1920×1080**, **1440×900**, **1024×768**, or **390×844**.

## Interaction coverage

1. Home sends all four prompt modes to their workspaces and opens every inspiration card while the navigation shell retains its DOM identity and position.
2. Chat supports direct entry, recipe copying, keyboard canvas resizing, collapse/reopen, model choice, reference attachment, simulated reply, and visual/audio handoffs.
3. Visual controls update lighting, camera motion, aspect ratio, and reference selection. Dragging the timeline moves time; playback advances it; keyframes and generation work; export creates the recipe download and Assets receives the new take.
4. Audio dials respond to drag, wheel, and keyboard. Volume, mute, and solo work; all stem waveforms stay synchronized. Playback advances time; duration/key/generation update; master volume survives navigation and reload.
5. Paused video scrubbing changes camera pose. Pausing preserves time and pose. Image mode ignores the video playback shortcut.
6. A delayed assistant reply preserves visual and audio prompts edited after the message was sent.
7. Command-menu focus survives the pending autosave completing.
8. Asset removal contains keyboard focus, restores the trigger on Escape, preserves a take with Keep, and removes it with Remove.
9. Reduced motion disables tap scaling on the existing shell button immediately and restores it when cleared, without remounting the shell.
10. Command routing, browser back navigation, workspace naming, persisted motion preference, and cancelled generation work.
11. Responsive layout checks verify the four main pages, reference media, fonts, scene dimensions, and page errors, then capture screenshots.
12. Maximum camera motion keeps the image covering the canvas at both timeline endpoints, across four aspect ratios and 100%/200% zoom.
13. Added keyframes survive navigation and reload, with the expected values in localStorage.
14. Restoring an Image take from History stops the hidden video transport; pressing Space does not advance its timecode.
15. Two tabs preserve independently edited fields, synchronize saved settings, and flush edits during immediate reload.
16. Attachment drafts and sent image previews remain decoded after navigation. Reload clears their memory-only contents, while saved message filenames remain and storage contains no blob URLs.
17. Ctrl/Cmd K replaces Help and accepts search typing with both normal and reduced motion, containing focus and restoring the original trigger.

## Evidence

Reports, screenshots, recordings, and raw audit data are generated locally and excluded from Git. Run the suite to recreate:

- `evidence/report/index.html`: Playwright HTML report
- `evidence/playwright-results.json`: machine-readable browser results
- `evidence/layout-report.json`: responsive measurements
- `evidence/{home,chat,visual,audio}-{1920,1440,1024,390}.png`: workspace captures

## Recorded walkthrough

The successful recording completed **8 chapters and 34 asserted actions**, with **zero browser errors or warnings**, at **1920×1080 / 25fps**. The original WebM lasts **258.96 seconds**. It covers normal pointer motion, button feedback, selection, file attachment, typing, copy, resizing, sliders, rotary controls, wheel input, scrubbing, playback, generation, filters, dialogs, commands, and reactive reduced motion.

The delivered H.264 MP4 is **19,704,427 bytes**, **1920×1080**, and **258.96 seconds**, with eight embedded chapters and faststart metadata. A full decode completed with exit code 0 and no errors. Chromium successfully sought to eight positions spanning all chapters (including 256 seconds near the end) and advanced playback. The generated validation record is `evidence/demo/video-validation.json`. See the [Chinese review guide](./REVIEW-AND-DEMO.md) and [recording instructions](./docs/RECORDING.md).

The recording uses a fresh isolated session and an in-memory clipboard adapter. Clipboard integration itself is covered by the browser test suite. It is a silent recording of the prototype's visual playback. Chapter cues are approximate elapsed times, not frame-accurate edit points.

## Scope

Verification used Chromium browser interactions and DOM measurements. Screenshots were captured as review artifacts; direct image inspection was unavailable in the agent runtime. Firefox, Safari, real touch hardware, and assistive-technology audits were not part of this run.

This is a frontend prototype. Generation and replies are simulated, photographs are curated references, playback is visual with no audible output, and exports are JSON metadata. There is no backend, authentication, cloud synchronization, or real model inference.

See [README](./README.md) for setup, keyboard controls, architecture, storage behavior, media sources, and reproduction commands.
