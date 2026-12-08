# FORMA — Precision Dark Workstation

An interactive multimodal creative studio built with **Vite, React, TypeScript, Tailwind CSS, Framer Motion, and Lucide**. This repository contains the complete standalone SPA.

## Run locally

Use Node.js 22 LTS and npm.

```sh
git clone https://github.com/sharedme001-netizen/Forma.git
cd Forma
npm ci
npm run dev
```

Open **http://localhost:5173/**. The port is strict: if it is already occupied by the production preview, stop that preview before starting development.

For the production bundle:

```sh
npm run build
npm run preview
```

The static output is `dist/`. Hash routes work on any static host without a route fallback: `/#home`, `/#chat`, `/#visual`, `/#audio`, `/#assets`, and `/#settings`.

## Explore the prototype

- **Home:** choose Chat, Image, Video, or Audio; enter a direction or select a suggestion; submit to carry the prompt into its studio. The inspiration cards open with their own context. Move over the video card to scrub its preview.
- **Chat + Live Canvas:** add reference files, send simulated messages, copy the highlighted scene recipe, play or scrub the inline waveform, and hand context to Visual Studio or Audio Lab. Collapse the canvas or drag its divider; a focused divider also accepts arrows, Home, and End. The canvas stacks below the conversation on narrower screens.
- **Visual Studio:** switch Image/Video, edit the prompt, drag the Camera Motion, Lighting, and Chaos controls, choose an aspect ratio and references, or change zoom and composition grid. Drag the video timeline, add keyframes, and use the transport. Camera framing follows the playhead and remains in place when paused. Generate a take to populate History and Assets; export its JSON recipe.
- **Audio Lab:** drag the Tempo/Energy dials vertically, use arrow keys, or focus a dial and scroll. Scrub the master waveform or any stem; all tracks share a playhead. Adjust volume, mute, and solo, choose a key/duration, generate a take, and export the mix recipe.
- **Assets + Settings:** search and filter curated references and generated take metadata, open a direction, remove a local take, rename the workspace/project, toggle reduced motion, or export local project data.

Use **Cmd/Ctrl K** for the command menu and **Space** to toggle playback in the video or audio studio when focus is outside an input or control. Escape closes dialogs. Dialogs contain keyboard focus and restore the opening control. Rotary dials and scrub surfaces support arrow keys and Home/End; Shift makes larger changes.

## What is simulated

Generation, assistant responses, and playback are frontend simulations. Playback moves waveforms, meters, and the playhead; **it produces no audible sound**. Visual generation creates take metadata around curated reference photography, and audio generation creates a new deterministic waveform seed. It does not create image, video, or audio files. Export buttons download JSON recipes or workspace metadata.

No API key or backend is required. Prompts and attachments are not sent to an external model. Settings, prompts, messages, mixer controls, keyframes, and take metadata are saved in browser localStorage after a short debounce. Tabs on the same origin merge independently edited top-level fields and receive saved updates; normal autosaves use Web Locks when available. Editing the same field in two tabs uses the last saved value rather than collaborative conflict resolution. Pending changes also flush when the page becomes hidden or unloads. Playback positions and temporary view controls reset when leaving a studio. Attachment drafts and sent image previews survive workspace navigation within the current app session; a reload discards file contents and previews, while sent attachment names remain saved. Private browsing or restricted storage can leave the project session-only, which is shown in the shell.

A future service integration can replace the simulated operations in `src/lib/studio.tsx`, keeping the UI controls and transport contracts intact.

## Architecture and design

- `src/App.tsx`: lazy workspace routing, error/loading boundaries, persistent shell, and reactive OS/application motion preference.
- `src/lib/studio.tsx`: typed shared project state, debounced field-merge persistence and tab synchronization, prompt handoffs, simulated jobs, and export helpers.
- `src/lib/attachments.tsx`: app-session attachment drafts and preview URL ownership, independent of workspace navigation.
- `src/lib/transport.ts`: one requestAnimationFrame transport per active player, bounded seeking and looping.
- `src/components/motion/`: reusable mechanical springs, spotlight borders, buttons, tooltips, precision sliders, rotary dials, scanning feedback, and reveal primitives.
- `src/components/Waveform.tsx`: deterministic SVG waveforms, accessible pointer/keyboard scrubbing, and signal meters.
- `src/pages/`: the four workspaces plus Assets and Settings.
- `src/styles.css`: Tailwind v4 tokens, local fonts, hairline surfaces, noise texture, shell, controls, and reduced-motion rules.

The palette uses obsidian `#0A0A0C`, carbon `#121215`, gunmetal `#1A1A1F`, alabaster `#F4F4F6`, muted steel `#8E8E96`, and Signal Amber `#FF6B00`. Inter carries the interface; IBM Plex Mono and tabular figures keep changing values steady. Lucide strokes are 1.5px. The shell stays mounted during spring/blur workspace transitions, and active navigation/mode indicators use shared layout IDs. Reduced motion applies immediately without resetting workspace state.

## Verification

The completed verification run passed strict type checking, the production build, formatting, all **17 Chromium interaction tests**, and all **16 responsive layout checks**. See [VERIFICATION.md](./VERIFICATION.md) for coverage, evidence, and scope.

```sh
npx tsc --noEmit
npm run build
npm run test:e2e
```

The Playwright suite expects the production preview at `http://127.0.0.1:5173`. Start `npm run preview` in a separate terminal, or override the address with `FORMA_TEST_URL`. On a fresh workstation, install Chromium and its required system libraries:

```sh
npx playwright install --with-deps chromium
npm run test:e2e
```

Tests exercise prompt routing, persistent navigation, Chat/Canvas controls and attachments, copy/download actions, dials, sliders, timeline/waveform seeking, simulated playback/generation, state persistence, modal focus, delayed replies, and reduced motion. Responsive checks cover 1920×1080, 1440×900, 1024×768, and 390×844. Results and screenshots are written to `evidence/`; open the HTML report with `npx playwright show-report evidence/report`.

## Interaction video

The review walkthrough covers Home, Chat/Live Canvas, Visual Studio, Audio Lab, Assets, commands, and reduced motion in about **4 minutes 18 seconds** at **1920×1080**. It uses real browser interactions with a visible pointer and chapter cues. All eight chapters and 34 recorded steps passed with no browser errors.

The recorded files are generated artifacts and are excluded from Git. To create them locally, follow [Recording reproduction notes](./docs/RECORDING.md). The recorder writes `evidence/demo/forma-interactions.webm`; the optional MP4 conversion writes `evidence/demo/forma-interactions.mp4`. The [Chinese review and chapter guide](./REVIEW-AND-DEMO.md) documents the verified recording.

The recording is silent; Audio Lab playback is a visual simulation. Run `node scripts/record-demo.mjs --preflight` to check the recording environment, then `node scripts/record-demo.mjs` to record. Run recording separately from the browser test suite to avoid CPU contention.

## Reference assets

Local copies keep the prototype independent of a live image/font CDN:

- [Architecture photograph](https://images.unsplash.com/photo-1511818966892-d7d671e672a2?auto=format&fit=crop&w=6000&q=95)
- [Architectural detail photograph](https://images.unsplash.com/photo-1518005020951-eccb494ad742?auto=format&fit=crop&w=3000&q=92)
- [Desert dunes photograph](https://images.unsplash.com/photo-1509316785289-025f5b846b35?auto=format&fit=crop&w=4000&q=94)
- [Unsplash license](https://unsplash.com/license)
- [Inter](https://fonts.google.com/specimen/Inter) and [IBM Plex Mono](https://fonts.google.com/specimen/IBM+Plex+Mono), licensed under the SIL Open Font License

The photographs are reference creative content, not AI-generated media. Waveforms, layouts, controls, and brand geometry are built in the frontend.
