import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  AudioLines,
  ChevronDown,
  Download,
  History,
  Layers,
  Pause,
  Play,
  Repeat2,
  SkipBack,
  SkipForward,
  Volume2,
  X,
} from 'lucide-react';
import { downloadJson, useStudio } from '../lib/studio';
import { formatTime, useTransport } from '../lib/transport';
import {
  FadeIn,
  mechanical,
  PrecisionSlider,
  RotaryDial,
  ScanningState,
  SpotlightCard,
  SpringButton,
  useMotionPreference,
} from '../components/motion';
import { LevelMeter, ScrubSurface, Waveform } from '../components/Waveform';
import './studios.css';
export function Audio() {
  const reduced = useMotionPreference();
  const transition = reduced ? { duration: 0 } : mechanical;
  const { state, patch, generate, generating, cancelGeneration, notify } = useStudio();
  const transport = useTransport(state.duration, 12.8);
  const master = state.masterVolume;
  const setMaster = (masterVolume: number) => patch({ masterVolume });
  const [historyOpen, setHistoryOpen] = useState(false);
  const working = generating === 'audio';
  const anySolo = state.stems.some((s) => s.solo);
  const progress = transport.time / state.duration;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        !e.repeat &&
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
  }, [transport.toggle]);
  const updateStem = (i: number, values: Partial<(typeof state.stems)[0]>) =>
    patch((s) => ({
      stems: s.stems.map((stem, index) => (i === index ? { ...stem, ...values } : stem)),
    }));
  const audioRecipe = {
    prompt: state.audioPrompt,
    tempo: state.tempo,
    energy: state.energy,
    moods: state.moods,
    key: state.key,
    duration: state.duration,
    stems: state.stems,
    masterVolume: master,
    take: state.audioTake,
    sampleRate: 48000,
    bitDepth: 24,
    prototype: true,
  };
  return (
    <div className="audio-workspace">
      <div className="studio-toolbar">
        <div className="studio-project">
          <h1>Soft machines</h1>
          <span className="numeric">SESSION 003</span>
        </div>
        <div className="audio-toolbar-note numeric">48 kHz / 24-bit</div>
        <SpringButton
          className="btn silver"
          onClick={() => {
            downloadJson('forma-mix-recipe.json', audioRecipe);
            notify('Mix settings exported as JSON.');
          }}
        >
          <Download size={14} />
          Export mix recipe
        </SpringButton>
      </div>
      <div className="audio-body">
        <FadeIn className="audio-module-wrap">
          <SpotlightCard className="audio-module" amber>
            <div className="eyebrow">
              <i className="signal-dot" />
              PROMPT TO AUDIO
            </div>
            <h2>
              Give your idea
              <br />a frequency.
            </h2>
            <div className="audio-prompt-wrap">
              <label htmlFor="audio-prompt" className="sr-only">
                Audio prompt
              </label>
              <textarea
                id="audio-prompt"
                aria-label="Audio prompt"
                value={state.audioPrompt}
                onChange={(e) => patch({ audioPrompt: e.target.value })}
                maxLength={500}
              />
              <span className="numeric">{state.audioPrompt.length} / 500</span>
            </div>
            <div className="mood-controls">
              <span>Mood & texture</span>
              <div>
                {['Warm', 'Minimal', 'Cinematic'].map((mood) => (
                  <SpringButton
                    key={mood}
                    className={`pill ${state.moods.includes(mood) ? 'active' : ''}`}
                    aria-pressed={state.moods.includes(mood)}
                    onClick={() =>
                      patch({
                        moods: state.moods.includes(mood)
                          ? state.moods.filter((m) => m !== mood)
                          : [...state.moods, mood],
                      })
                    }
                  >
                    {mood}
                  </SpringButton>
                ))}
              </div>
            </div>
            <div className="audio-dials">
              <RotaryDial
                label="Tempo"
                value={state.tempo}
                min={60}
                max={180}
                unit="BPM"
                onChange={(tempo) => patch({ tempo })}
              />
              <RotaryDial
                label="Energy"
                value={state.energy}
                min={0}
                max={100}
                unit="%"
                onChange={(energy) => patch({ energy })}
              />
            </div>
            <div className="audio-selects">
              <label>
                <span>KEY</span>
                <select
                  aria-label="Musical key"
                  value={state.key}
                  onChange={(e) => patch({ key: e.target.value })}
                >
                  {['A minor', 'C major', 'D minor', 'E minor', 'F major', 'G major'].map((key) => (
                    <option key={key}>{key}</option>
                  ))}
                </select>
                <ChevronDown size={10} />
              </label>
              <label>
                <span>DURATION</span>
                <select
                  className="numeric"
                  aria-label="Audio duration"
                  value={state.duration}
                  onChange={(e) => {
                    transport.setPlaying(false);
                    patch({ duration: Number(e.target.value) });
                  }}
                >
                  {[16, 32, 64].map((d) => (
                    <option key={d} value={d}>
                      {formatTime(d)}
                    </option>
                  ))}
                </select>
                <ChevronDown size={10} />
              </label>
            </div>
            <div className="audio-generate">
              {working ? (
                <>
                  <ScanningState label="Finding your frequency…" />
                  <SpringButton className="generation-cancel" onClick={cancelGeneration}>
                    Cancel
                  </SpringButton>
                </>
              ) : (
                <SpringButton
                  className="btn amber"
                  disabled={!!generating || !state.audioPrompt.trim()}
                  onClick={() => generate('audio')}
                >
                  <AudioLines size={15} />
                  Generate sound
                  <ArrowRight size={14} />
                </SpringButton>
              )}
              <p className="numeric">STUDIO MODEL · PROTOTYPE PREVIEW</p>
            </div>
          </SpotlightCard>
          <div className="audio-session-history">
            <SpringButton aria-expanded={historyOpen} onClick={() => setHistoryOpen((v) => !v)}>
              <History size={12} />
              <span className="numeric">{state.audioTake}</span> takes in this session
            </SpringButton>
            {historyOpen && (
              <motion.div
                className="popover audio-history"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={transition}
              >
                <div className="between">
                  <span className="eyebrow">SESSION TAKES</span>
                  <button
                    className="icon-button"
                    aria-label="Close take history"
                    onClick={() => setHistoryOpen(false)}
                  >
                    <X size={12} />
                  </button>
                </div>
                {state.assets
                  .filter((a) => a.kind === 'audio')
                  .slice(0, 4)
                  .map((a) => (
                    <button
                      key={a.id}
                      onClick={() => {
                        patch({ audioPrompt: a.prompt });
                        setHistoryOpen(false);
                        notify('Audio prompt restored.');
                      }}
                    >
                      {a.title}
                      <ArrowRight size={12} />
                    </button>
                  ))}
                {!state.assets.some((a) => a.kind === 'audio') && (
                  <p>Create a new take to build your session history.</p>
                )}
              </motion.div>
            )}
          </div>
        </FadeIn>
        <div className="audio-main">
          <SpotlightCard className="master-wave-panel">
            <div className="master-wave-header">
              <div>
                <span className="eyebrow">MASTER WAVEFORM</span>
                <h2>
                  Soft machines{' '}
                  <span>
                    / Take <b className="numeric">{String(state.audioTake).padStart(2, '0')}</b>
                  </span>
                </h2>
              </div>
              <div className="wave-format numeric">
                <span>{state.key.toUpperCase()}</span>
                <i>/</i>
                <span>{state.tempo} BPM</span>
                <i>/</i>
                <span>STEREO</span>
              </div>
            </div>
            <ScrubSurface
              className="master-scrubber"
              label="Master audio waveform"
              time={transport.time}
              duration={state.duration}
              onSeek={transport.seek}
            >
              <div className="wave-centerline" />
              <div
                className="master-wave-level"
                style={{ transform: `scaleY(${(master / 100) * (0.75 + state.energy / 400)})` }}
              >
                <Waveform
                  progress={progress}
                  playing={transport.playing}
                  seed={75 + state.audioTake}
                  bars={520}
                />
              </div>
            </ScrubSurface>
            <div className="master-ruler numeric">
              {Array.from({ length: 9 }, (_, i) => (
                <span key={i}>{formatTime((state.duration * i) / 8)}</span>
              ))}
            </div>
          </SpotlightCard>
          <section className="stem-mixer" aria-label="Stem mixer">
            <div className="stem-mixer-heading">
              <h2>
                <Layers size={14} />
                Stem mixer<span className="numeric">3 STEMS</span>
              </h2>
              <span className="eyebrow">AUTO-ALIGNED</span>
            </div>
            <div className="stem-bar-ruler numeric">
              {Array.from({ length: 9 }, (_, i) => (
                <span key={i}>{i * 2 + 1}</span>
              ))}
            </div>
            {state.stems.map((stem, i) => {
              const silent = stem.muted || (anySolo && !stem.solo);
              return (
                <motion.div
                  key={stem.name}
                  className={`stem-row ${stem.solo ? 'soloed' : ''} ${silent ? 'is-muted' : ''}`}
                  animate={{ opacity: silent ? 0.5 : 1 }}
                  transition={transition}
                >
                  <div className="stem-controls">
                    <div className="stem-heading">
                      <span className="stem-number numeric">0{i + 1}</span>
                      <h3>{stem.name}</h3>
                      <div className="mute-solo">
                        <SpringButton
                          aria-label={`Mute ${stem.name}`}
                          aria-pressed={stem.muted}
                          className={stem.muted ? 'active' : ''}
                          onClick={() => updateStem(i, { muted: !stem.muted })}
                        >
                          M
                        </SpringButton>
                        <SpringButton
                          aria-label={`Solo ${stem.name}`}
                          aria-pressed={stem.solo}
                          className={stem.solo ? 'active' : ''}
                          onClick={() => updateStem(i, { solo: !stem.solo })}
                        >
                          S
                        </SpringButton>
                      </div>
                    </div>
                    <div className="stem-level">
                      <PrecisionSlider
                        label={`${stem.name} volume`}
                        value={stem.volume}
                        min={-48}
                        max={6}
                        step={0.5}
                        unit=" dB"
                        compact
                        onChange={(volume) => updateStem(i, { volume })}
                      />
                      <LevelMeter
                        playing={transport.playing}
                        muted={silent || stem.volume <= -48}
                        index={i}
                      />
                    </div>
                  </div>
                  <ScrubSurface
                    className={`stem-wave-clip stem-${i}`}
                    label={`${stem.name} waveform`}
                    time={transport.time}
                    duration={state.duration}
                    onSeek={transport.seek}
                    badge={false}
                  >
                    <span className="stem-clip-label numeric">
                      {stem.name.toUpperCase()} / TAKE {String(state.audioTake).padStart(2, '0')}
                    </span>
                    <div
                      className="stem-wave-level"
                      style={{ transform: `scaleY(${Math.max(0.05, (stem.volume + 50) / 55)})` }}
                    >
                      <Waveform
                        progress={progress}
                        playing={transport.playing && !silent}
                        seed={i * 12 + state.audioTake}
                        variant={['vocals', 'synth', 'percussion'][i]}
                        muted={silent}
                        bars={260}
                      />
                    </div>
                  </ScrubSurface>
                </motion.div>
              );
            })}
          </section>
          <SpotlightCard className="audio-transport">
            <div className="audio-transport-meta numeric">
              <span>
                {state.tempo.toFixed(2)} <small>BPM</small>
              </span>
              <span>4/4</span>
              <i />
              <span>{state.key.toUpperCase().replace('INOR', 'IN').replace('AJOR', 'AJ')}</span>
            </div>
            <div className="audio-playback-controls">
              <SpringButton
                className={`icon-button ${transport.loop ? 'loop-active' : ''}`}
                aria-label="Loop audio"
                aria-pressed={transport.loop}
                onClick={() => transport.setLoop(!transport.loop)}
              >
                <Repeat2 size={15} />
              </SpringButton>
              <SpringButton
                className="icon-button"
                aria-label="Restart audio"
                onClick={() => transport.seek(0)}
              >
                <SkipBack size={14} />
              </SpringButton>
              <SpringButton
                className="audio-play-button"
                aria-label={transport.playing ? 'Pause audio preview' : 'Play audio preview'}
                onClick={transport.toggle}
              >
                {transport.playing ? <Pause size={16} /> : <Play size={16} />}
              </SpringButton>
              <SpringButton
                className="icon-button"
                aria-label="Skip to audio end"
                onClick={() => {
                  transport.setPlaying(false);
                  transport.seek(state.duration);
                }}
              >
                <SkipForward size={14} />
              </SpringButton>
              <output className="audio-time numeric" data-testid="audio-timecode">
                {formatTime(transport.time)}
                <span>.{String(Math.floor((transport.time % 1) * 1000)).padStart(3, '0')}</span>
              </output>
            </div>
            <div className="master-volume">
              <Volume2 size={16} />
              <PrecisionSlider
                label="Master volume"
                value={master}
                min={0}
                max={100}
                onChange={setMaster}
                compact
              />
            </div>
          </SpotlightCard>
          <p className="playback-note">Playback simulation · visual preview</p>
        </div>
      </div>
    </div>
  );
}
