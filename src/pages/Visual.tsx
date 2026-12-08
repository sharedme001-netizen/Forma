import { useEffect, useState, type CSSProperties } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Crop,
  Download,
  Expand,
  Film,
  Grid3X3,
  History,
  Image,
  Layers,
  Maximize,
  MousePointer2,
  Pause,
  Play,
  Plus,
  Redo2,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Video,
  X,
} from 'lucide-react';
import { MEDIA, downloadJson, useStudio } from '../lib/studio';
import { formatTime, useTransport } from '../lib/transport';
import {
  FadeIn,
  mechanical,
  PrecisionSlider,
  ScanningState,
  SpotlightCard,
  SpringButton,
  useMotionPreference,
} from '../components/motion';
import { ScrubSurface } from '../components/Waveform';
import './studios.css';
export function Visual() {
  const reduced = useMotionPreference();
  const transition = reduced ? { duration: 0 } : mechanical;
  const { state, patch, generate, generating, cancelGeneration, notify } = useStudio();
  const transport = useTransport(12, 4);
  const [grid, setGrid] = useState(true);
  const [history, setHistory] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [zoom, setZoom] = useState(100);
  const keyframes = state.keyframes;
  useEffect(() => {
    if (state.visualMode === 'image') transport.setPlaying(false);
  }, [state.visualMode, transport.setPlaying]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        !e.repeat &&
        state.visualMode === 'video' &&
        e.code === 'Space' &&
        !(e.target as HTMLElement).closest(
          'input,textarea,select,button,[role="slider"],[role="dialog"],[role="alertdialog"]',
        )
      ) {
        e.preventDefault();
        transport.toggle();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [transport.toggle, state.visualMode]);
  const selectedRefs = state.references;
  const ratio = state.ratio.replace(':', ' / ');
  const isVideo = state.visualMode === 'video';
  const sceneScale = zoom / 100 + (isVideo ? state.camera / 1400 : 0);
  // CSS scales the translation too; keep the drift inside the available crop margin.
  const driftLimit = Math.min(state.camera / 18, ((sceneScale - 1) / (2 * sceneScale)) * 100);
  const cameraOffset = isVideo ? (transport.time / 6 - 1) * driftLimit : 0;
  const working = generating === 'visual';
  const recipe = {
    project: state.project,
    prompt: state.visualPrompt,
    mode: state.visualMode,
    cameraMotion: state.camera,
    lighting: state.lighting,
    chaos: state.chaos,
    aspectRatio: state.ratio,
    styleReferences: state.references,
    resolution: '4K',
    fps: 24,
    duration: 12,
    take: state.visualTake,
    prototype: true,
  };
  return (
    <div
      className={`visual-workspace ${inspectorOpen ? '' : 'inspector-hidden'} ${isVideo ? '' : 'image-workspace'}`}
    >
      <div className="studio-toolbar">
        <div className="studio-project">
          <Film size={16} />
          <h1>{state.project}</h1>
          <span className="numeric">/ Sequence 01</span>
        </div>
        <LayoutGroup id="visual-mode">
          <div className="studio-mode" aria-label="Visual mode">
            {(['image', 'video'] as const).map((mode) => (
              <SpringButton
                key={mode}
                aria-pressed={state.visualMode === mode}
                onClick={() => {
                  patch({ visualMode: mode });
                  transport.setPlaying(false);
                }}
              >
                {state.visualMode === mode && (
                  <motion.i layoutId="visual-mode-pill" transition={transition} />
                )}
                <span>
                  {mode === 'image' ? <Image size={13} /> : <Video size={13} />}{' '}
                  {mode === 'image' ? 'Image' : 'Video'}
                </span>
              </SpringButton>
            ))}
          </div>
        </LayoutGroup>
        <div className="studio-header-actions">
          <div className="history-menu">
            <SpringButton
              className="btn ghost"
              aria-expanded={history}
              onClick={() => setHistory((h) => !h)}
            >
              <History size={14} />
              <span>History</span>
            </SpringButton>
            <AnimatePresence>
              {history && (
                <motion.div
                  className="popover history-popover"
                  initial={{ opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={transition}
                >
                  <div className="between">
                    <span className="eyebrow">RECENT TAKES</span>
                    <button
                      aria-label="Close history"
                      className="icon-button"
                      onClick={() => setHistory(false)}
                    >
                      <X size={13} />
                    </button>
                  </div>
                  {state.assets
                    .filter((a) => a.kind !== 'audio')
                    .slice(0, 5)
                    .map((asset) => (
                      <button
                        key={asset.id}
                        onClick={() => {
                          patch({
                            visualPrompt: asset.prompt,
                            image: asset.image,
                            visualMode: asset.kind === 'image' ? 'image' : 'video',
                          });
                          setHistory(false);
                          notify('Take context restored.');
                        }}
                      >
                        {asset.title}
                        <Redo2 size={11} />
                      </button>
                    ))}
                  {!state.assets.some((a) => a.kind !== 'audio') && (
                    <p>Generate a take to start your history.</p>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <SpringButton
            className="btn silver"
            onClick={() => {
              downloadJson('forma-scene-recipe.json', recipe);
              notify('Scene recipe exported as JSON.');
            }}
          >
            <Download size={13} />
            <span>Export recipe</span>
          </SpringButton>
          <SpringButton
            className="icon-button inspector-toggle"
            aria-label="Toggle scene controls"
            aria-expanded={inspectorOpen}
            onClick={() => setInspectorOpen((v) => !v)}
          >
            <SlidersHorizontal size={16} />
          </SpringButton>
        </div>
      </div>
      <div className="visual-stage-and-inspector">
        <section className="visual-stage" aria-label="Visual preview">
          <div className="stage-tools">
            <SpringButton
              className="icon-button"
              aria-label="Fit viewport"
              onClick={() => {
                setZoom(100);
                notify('Viewport fitted to canvas.');
              }}
            >
              <MousePointer2 size={16} />
            </SpringButton>
            <SpringButton
              className={`icon-button ${grid ? 'selected' : ''}`}
              aria-label="Toggle composition grid"
              aria-pressed={grid}
              onClick={() => setGrid((g) => !g)}
            >
              <Grid3X3 size={16} />
            </SpringButton>
            <SpringButton
              className="icon-button"
              aria-label="Cycle aspect ratio"
              onClick={() => {
                const choices = ['16:9', '1:1', '9:16', '21:9'];
                patch({ ratio: choices[(choices.indexOf(state.ratio) + 1) % 4] });
              }}
            >
              <Crop size={16} />
            </SpringButton>
          </div>
          <motion.div
            className="scene-viewport"
            layout={!reduced}
            transition={transition}
            style={
              {
                aspectRatio: ratio,
                '--scene-ratio':
                  Number(state.ratio.split(':')[0]) / Number(state.ratio.split(':')[1]),
              } as CSSProperties
            }
          >
            <motion.img
              key={state.image}
              className="scene-photo"
              src={state.image}
              alt="Architectural reference scene"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              style={{
                filter: `saturate(.46) sepia(.13) brightness(${0.48 + state.lighting / 170}) contrast(1.05)`,
                transform: `scale(${sceneScale}) translateX(${cameraOffset}%)`,
              }}
            />
            <div className="scene-vignette" />
            {grid && (
              <div className="thirds-grid" aria-hidden>
                <i />
                <i />
                <i />
                <i />
              </div>
            )}
            <div className="crop-corners" aria-hidden>
              <i />
              <i />
              <i />
              <i />
            </div>
            <div className="scene-top">
              <span className="scene-badge numeric">
                <i />
                CAM 01 · 35MM · 4K · 24FPS
              </span>
              <span className="scene-badge numeric">{formatTime(transport.time, true)}</span>
            </div>
            <div className="scene-bottom">
              <div>
                <h2>{state.project} — light study</h2>
                <p className="numeric">
                  SEQUENCE 01 / TAKE {String(state.visualTake).padStart(2, '0')}
                </p>
              </div>
              <span className="numeric">{state.ratio} · 4K · 24fps</span>
            </div>
            <AnimatePresence>
              {working && (
                <motion.div
                  className="scene-generation"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                >
                  <ScanningState label="Developing your direction…" />
                  <p>Prototype render · your scene stays in view</p>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
          <div className="stage-zoom">
            <SpringButton
              className="icon-button"
              aria-label="Reset zoom"
              onClick={() => setZoom(100)}
            >
              <Expand size={15} />
            </SpringButton>
            <select
              aria-label="Viewport zoom"
              className="numeric"
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
            >
              {[100, 125, 150, 200].map((z) => (
                <option key={z} value={z}>
                  {z}%
                </option>
              ))}
            </select>
          </div>
        </section>
        <AnimatePresence initial={false}>
          {inspectorOpen && (
            <motion.aside
              className="inspector-wrap"
              initial={{ opacity: 0, width: 0 }}
              animate={{ opacity: 1, width: 'var(--inspector-width)' }}
              exit={{ opacity: 0, width: 0 }}
              transition={transition}
            >
              <SpotlightCard className="scene-inspector">
                <div className="between">
                  <h2>Scene controls</h2>
                  <SlidersHorizontal size={16} />
                </div>
                <p className="eyebrow inspector-kicker">
                  {state.visualMode.toUpperCase()} / GENERATION{' '}
                  <span className="numeric">{String(state.visualTake).padStart(2, '0')}</span>
                </p>
                <label className="sr-only" htmlFor="visual-prompt">
                  Scene prompt
                </label>
                <textarea
                  id="visual-prompt"
                  aria-label="Scene prompt"
                  className="scene-prompt"
                  value={state.visualPrompt}
                  onChange={(e) => patch({ visualPrompt: e.target.value })}
                  maxLength={2000}
                />
                <div className="scene-sliders">
                  <PrecisionSlider
                    label="Camera Motion"
                    value={state.camera}
                    onChange={(camera) => patch({ camera })}
                  />
                  <PrecisionSlider
                    label="Lighting"
                    value={state.lighting}
                    onChange={(lighting) => patch({ lighting })}
                  />
                  <PrecisionSlider
                    label="Chaos"
                    value={state.chaos}
                    onChange={(chaos) => patch({ chaos })}
                  />
                </div>
                <div className="inspector-section">
                  <h3>Aspect ratio</h3>
                  <div className="aspect-ratios">
                    {['16:9', '1:1', '9:16', '21:9'].map((r) => (
                      <SpringButton
                        key={r}
                        className={`ratio-tile ${r === state.ratio ? 'active' : ''}`}
                        aria-label={`Aspect ratio ${r}`}
                        aria-pressed={r === state.ratio}
                        onClick={() => patch({ ratio: r })}
                      >
                        <i
                          style={{
                            aspectRatio: r.replace(':', ' / '),
                            height: r === '9:16' ? 18 : r === '1:1' ? 15 : r === '21:9' ? 10 : 12,
                          }}
                        />
                        <span className="numeric">{r}</span>
                      </SpringButton>
                    ))}
                  </div>
                </div>
                <div className="inspector-section">
                  <div className="between">
                    <h3>Style references</h3>
                    <span className="numeric text-muted" style={{ fontSize: 9 }}>
                      {selectedRefs.length} / 3
                    </span>
                  </div>
                  <div className="reference-tiles">
                    {Object.entries(MEDIA).map(([label, url]) => (
                      <SpringButton
                        key={url}
                        className={`reference-tile ${selectedRefs.includes(url) ? 'active' : ''}`}
                        aria-label={`${label} reference`}
                        aria-pressed={selectedRefs.includes(url)}
                        onClick={() =>
                          patch({
                            references: selectedRefs.includes(url)
                              ? selectedRefs.filter((r) => r !== url)
                              : [...selectedRefs, url],
                          })
                        }
                      >
                        <img src={url} alt={`${label} style reference`} />
                        {selectedRefs.includes(url) && (
                          <span>
                            <Check size={10} />
                          </span>
                        )}
                      </SpringButton>
                    ))}
                  </div>
                </div>
                <div className="scene-generate">
                  {working ? (
                    <>
                      <ScanningState label="Developing preview…" />
                      <SpringButton className="generation-cancel" onClick={cancelGeneration}>
                        Cancel
                      </SpringButton>
                    </>
                  ) : (
                    <SpringButton
                      className="btn silver"
                      disabled={!!generating || !state.visualPrompt.trim()}
                      onClick={() => generate('visual')}
                    >
                      <Video size={14} />
                      {isVideo ? 'Generate sequence' : 'Generate image'}
                      <ArrowRight size={14} />
                    </SpringButton>
                  )}
                  <p className="numeric">{isVideo ? '12 SEC · ' : ''}4K · PROTOTYPE PREVIEW</p>
                </div>
              </SpotlightCard>
            </motion.aside>
          )}
        </AnimatePresence>
      </div>
      {isVideo ? (
        <FadeIn className="timeline-shell">
          <SpotlightCard className="video-timeline">
            <div className="timeline-header">
              <span className="timeline-name">
                <Layers size={13} />
                Sequence <span className="numeric">01</span>
                <ChevronDown size={10} />
              </span>
              <div className="timeline-transport">
                <SpringButton
                  className="icon-button"
                  aria-label="Go to beginning"
                  onClick={() => transport.seek(0)}
                >
                  <SkipBack size={13} />
                </SpringButton>
                <SpringButton
                  className="play-button"
                  aria-label={transport.playing ? 'Pause video preview' : 'Play video preview'}
                  onClick={transport.toggle}
                >
                  {transport.playing ? <Pause size={13} /> : <Play size={13} />}
                </SpringButton>
                <SpringButton
                  className="icon-button"
                  aria-label="Go to end"
                  onClick={() => {
                    transport.setPlaying(false);
                    transport.seek(12);
                  }}
                >
                  <SkipForward size={13} />
                </SpringButton>
                <output className="numeric" data-testid="video-timecode">
                  {formatTime(transport.time, true)}
                  <span> / 00:12:00</span>
                </output>
              </div>
              <SpringButton
                className="timeline-keyframe"
                aria-label="Add keyframe"
                onClick={() => {
                  if (keyframes.length >= 12) {
                    notify('Maximum of 12 keyframes reached.');
                    return;
                  }
                  patch((current) => ({
                    keyframes: [...current.keyframes, transport.time].sort((a, b) => a - b),
                  }));
                  notify(`Keyframe added at ${formatTime(transport.time, true)}.`);
                }}
              >
                <Plus size={12} />
                Keyframe
              </SpringButton>
            </div>
            <div className="timeline-body">
              <span className="picture-track-label">
                <Video size={13} />
                Picture
              </span>
              <ScrubSurface
                className="filmstrip-scrubber"
                time={transport.time}
                duration={12}
                onSeek={transport.seek}
                label="Video timeline"
                badge={false}
              >
                <div className="timeline-ruler numeric">
                  {[0, 2, 4, 6, 8, 10, 12].map((n) => (
                    <span key={n}>{formatTime(n)}</span>
                  ))}
                </div>
                <div className="filmstrip">
                  {Array.from({ length: 10 }, (_, i) => (
                    <img
                      draggable={false}
                      src={state.image}
                      alt=""
                      key={i}
                      style={{ objectPosition: `${35 + i * 4}% 55%` }}
                    />
                  ))}
                  <span className="numeric">
                    {state.project.toUpperCase()} / TAKE {String(state.visualTake).padStart(2, '0')}
                  </span>
                </div>
                <div className="keyframe-lane">
                  {keyframes.map((t, i) => (
                    <i
                      key={`${i}-${t}`}
                      style={{ left: `${Math.min(99, (t / 12) * 100)}%` }}
                      className={Math.abs(t - transport.time) < 0.25 ? 'active' : ''}
                    />
                  ))}
                </div>
              </ScrubSurface>
            </div>
          </SpotlightCard>
        </FadeIn>
      ) : (
        <div className="image-review-strip">
          <Image size={15} />
          <span>Image composition</span>
          <span className="numeric">{state.ratio} · 4K</span>
          <SpringButton className="btn ghost" onClick={() => patch({ visualMode: 'video' })}>
            Bring it into motion <ArrowRight size={13} />
          </SpringButton>
          <Maximize size={13} />
        </div>
      )}
    </div>
  );
}
