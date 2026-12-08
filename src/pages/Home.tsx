import { useRef, useState, type FormEvent, type PointerEvent } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  AudioLines,
  Command,
  FileText,
  Image as ImageIcon,
  MessageSquare,
  Play,
  Sparkles,
  Video,
} from 'lucide-react';
import {
  FadeIn,
  mechanical,
  SpotlightCard,
  SpringButton,
  useMotionPreference,
} from '../components/motion';
import { Waveform } from '../components/Waveform';
import { formatTime } from '../lib/transport';
import { MEDIA, useStudio, type Mode } from '../lib/studio';
import './home-chat.css';

const modes = [
  {
    id: 'chat',
    label: 'Chat',
    icon: MessageSquare,
    placeholder: 'Describe what you want to create…',
  },
  {
    id: 'image',
    label: 'Image',
    icon: ImageIcon,
    placeholder: 'A place, a texture, a different point of view…',
  },
  {
    id: 'video',
    label: 'Video',
    icon: Video,
    placeholder: 'Set a scene. Give it a little movement…',
  },
  {
    id: 'audio',
    label: 'Audio',
    icon: AudioLines,
    placeholder: 'What does your next idea sound like?',
  },
] as const;
const inspiration = {
  architecture:
    'A quiet architectural light study. Sculptural concrete, long shadows, warm late-afternoon light, soft 35mm grain.',
  video:
    'A slow cinematic journey across wind-sculpted dunes. Amber light, drifting sand, a contemplative camera, and wide negative space.',
  audio:
    'Soft machines: warm analog textures, a restrained pulse, intimate vocals and room to breathe. A minimal score in A minor.',
};

export function Home() {
  const { state, patch, handoff, navigate, notify } = useStudio();
  const input = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<'all' | 'image' | 'video' | 'audio'>('all');
  const [videoProgress, setVideoProgress] = useState(0.32);
  const [videoHover, setVideoHover] = useState(false);
  const [audioHover, setAudioHover] = useState(false);
  const reduceMotion = useMotionPreference();
  const activeMode = modes.find((mode) => mode.id === state.mode) ?? modes[0];

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!state.homePrompt.trim()) {
      notify('Start with a thought, a frame, or a feeling.');
      input.current?.focus();
      return;
    }
    handoff(state.mode, state.homePrompt.trim());
  };
  const suggest = (mode: Mode, prompt: string) => {
    patch({ mode, homePrompt: prompt });
    input.current?.focus();
  };
  const scrubVideo = (event: PointerEvent<HTMLButtonElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    setVideoProgress(Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)));
  };
  const openGallery = (mode: Mode, prompt: string, image?: string) => {
    patch({
      project:
        mode === 'video'
          ? 'Where the wind goes'
          : mode === 'audio'
            ? 'Soft machines'
            : 'Still House',
    });
    handoff(mode, prompt, image);
  };

  return (
    <div className="home-page">
      <section className="home-hero" aria-labelledby="home-heading">
        <FadeIn delay={0.02}>
          <div className="eyebrow home-eyebrow">
            <i />
            ONE SPACE. EVERY MEDIUM.
          </div>
          <h1 id="home-heading">Make room for the extraordinary.</h1>
          <p className="home-subtitle">
            A thought, a frame, a feeling. Give your next idea a place to begin.
          </p>
        </FadeIn>
        <FadeIn delay={0.09} className="home-prompt-wrap">
          <SpotlightCard amber className="home-omnibox">
            <form onSubmit={submit}>
              <div className="home-omni-top">
                <LayoutGroup id="home-mode-selector">
                  <div className="home-modes" role="group" aria-label="Creative mode">
                    {modes.map(({ id, label, icon: Icon }) => (
                      <SpringButton
                        key={id}
                        className={`home-mode ${state.mode === id ? 'is-selected' : ''}`}
                        aria-pressed={state.mode === id}
                        onClick={() => patch({ mode: id })}
                      >
                        {state.mode === id && (
                          <motion.span
                            className="home-mode-selected"
                            layoutId="mode-pill"
                            transition={reduceMotion ? { duration: 0 } : mechanical}
                          />
                        )}
                        <Icon size={14} />
                        <span>{label}</span>
                      </SpringButton>
                    ))}
                  </div>
                </LayoutGroup>
                <span className="home-model-label">
                  <Sparkles size={11} />
                  {state.model}
                </span>
              </div>
              <div className="home-prompt-line">
                <Sparkles size={20} className="home-prompt-symbol" aria-hidden />
                <div className="home-input-wrap">
                  <input
                    ref={input}
                    type="text"
                    aria-label="Creative prompt"
                    value={state.homePrompt}
                    onChange={(event) => patch({ homePrompt: event.target.value })}
                    autoComplete="off"
                  />
                  <AnimatePresence mode="wait" initial={false}>
                    {!state.homePrompt && (
                      <motion.span
                        key={state.mode}
                        className="home-placeholder"
                        aria-hidden
                        initial={reduceMotion ? false : { opacity: 0, filter: 'blur(5px)', y: 3 }}
                        animate={{ opacity: 1, filter: 'blur(0px)', y: 0 }}
                        exit={{
                          opacity: 0,
                          filter: reduceMotion ? 'none' : 'blur(4px)',
                          y: reduceMotion ? 0 : -3,
                        }}
                        transition={{ duration: reduceMotion ? 0 : 0.17 }}
                      >
                        {activeMode.placeholder}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
                <SpringButton type="submit" className="home-create" aria-label="Create from prompt">
                  <ArrowUp size={20} />
                </SpringButton>
              </div>
              <div className="home-omni-hint">
                <span>Every great thing starts with an unfinished thought.</span>
                <span className="home-enter-hint">
                  <kbd>↵</kbd> to create
                </span>
              </div>
            </form>
          </SpotlightCard>
          <div className="home-suggestions" aria-label="Prompt suggestions">
            <button onClick={() => suggest('image', inspiration.architecture)}>
              <ImageIcon size={13} />
              Explore a visual direction
              <ArrowUpRight size={11} />
            </button>
            <button
              onClick={() =>
                suggest(
                  'chat',
                  'Build a visual direction for a quiet architectural film. Warm concrete, late light, and a restrained analog score.',
                )
              }
            >
              <FileText size={13} />
              Turn a thought into a story
              <ArrowUpRight size={11} />
            </button>
            <button onClick={() => suggest('audio', inspiration.audio)}>
              <AudioLines size={13} />
              Find your sound
              <ArrowUpRight size={11} />
            </button>
          </div>
        </FadeIn>
      </section>

      <section className="home-gallery-section" aria-labelledby="home-gallery-title">
        <FadeIn delay={0.16} className="home-gallery-heading">
          <div>
            <h2 id="home-gallery-title">A spark for your next idea</h2>
            <p>Different starting points. Endless possibilities.</p>
          </div>
          <div className="home-gallery-filters" role="group" aria-label="Filter inspiration">
            {(['all', 'image', 'video', 'audio'] as const).map((value) => (
              <button
                key={value}
                aria-pressed={filter === value}
                className={filter === value ? 'is-selected' : ''}
                onClick={() => setFilter(value)}
              >
                {value === 'all' ? 'For you' : `${value[0].toUpperCase()}${value.slice(1)}`}
              </button>
            ))}
          </div>
        </FadeIn>
        <div className={`home-gallery-grid ${filter !== 'all' ? 'home-gallery-filtered' : ''}`}>
          {(filter === 'all' || filter === 'image') && (
            <FadeIn delay={0.21} className="home-gallery-item home-gallery-architecture">
              <SpotlightCard className="home-gallery-card">
                <motion.button
                  className="home-gallery-button"
                  aria-label="Explore The art of stillness"
                  onClick={() => openGallery('image', inspiration.architecture, MEDIA.architecture)}
                  whileTap={reduceMotion ? undefined : { scale: 0.992 }}
                  transition={reduceMotion ? { duration: 0 } : undefined}
                >
                  <img
                    className="home-gallery-cover home-architecture-photo"
                    src={MEDIA.architecture}
                    alt="Sculptural concrete architecture in warm natural light"
                  />
                  <span className="home-card-shade" />
                  <span className="home-card-top">
                    <span className="home-glass-badge">
                      <ImageIcon size={11} />
                      Image
                    </span>
                    <span className="home-card-arrow">
                      <ArrowUpRight size={14} />
                    </span>
                  </span>
                  <span className="home-card-bottom">
                    <span className="home-card-kicker numeric">01 / SPACE & STILLNESS</span>
                    <span className="home-card-title">The art of stillness</span>
                    <span className="home-card-tags">
                      <span>sculptural concrete</span>
                      <span>natural light</span>
                      <span className="numeric">35mm</span>
                    </span>
                  </span>
                </motion.button>
              </SpotlightCard>
            </FadeIn>
          )}
          {(filter === 'all' || filter === 'video') && (
            <FadeIn delay={0.27} className="home-gallery-item home-gallery-video">
              <SpotlightCard className="home-gallery-card">
                <motion.button
                  className={`home-gallery-button home-video-button ${videoHover ? 'is-scrubbing' : ''}`}
                  aria-label="Explore Where the wind goes"
                  onClick={() => openGallery('video', inspiration.video, MEDIA.dunes)}
                  onPointerEnter={() => setVideoHover(true)}
                  onPointerMove={scrubVideo}
                  onPointerLeave={() => setVideoHover(false)}
                  onFocus={() => setVideoHover(true)}
                  onBlur={() => setVideoHover(false)}
                  whileTap={reduceMotion ? undefined : { scale: 0.992 }}
                  transition={reduceMotion ? { duration: 0 } : undefined}
                >
                  <motion.img
                    className="home-gallery-cover home-video-photo"
                    src={MEDIA.dunes}
                    alt="Wind-shaped desert dunes in evening light"
                    animate={{
                      scale: videoHover && !reduceMotion ? 1.075 : 1.015,
                      x: videoHover && !reduceMotion ? (videoProgress - 0.5) * -20 : 0,
                    }}
                    transition={{ duration: reduceMotion ? 0 : 0.35 }}
                  />
                  <span className="home-card-shade" />
                  <span className="home-card-top">
                    <span className="home-glass-badge">
                      <Video size={11} />
                      Video
                    </span>
                    <span className="home-glass-badge numeric">00:12</span>
                  </span>
                  <span className="home-card-play">
                    <Play size={19} fill="currentColor" />
                  </span>
                  <span className="home-card-bottom">
                    <span className="home-card-kicker">MOTION STUDY</span>
                    <span className="home-card-title">Where the wind goes</span>
                    <span className="home-video-progress">
                      <span className="home-video-track">
                        <i style={{ width: `${videoProgress * 100}%` }} />
                      </span>
                      <span className="numeric">{formatTime(videoProgress * 12, true)}</span>
                    </span>
                  </span>
                  <span className="home-scrub-hint">Move to explore</span>
                </motion.button>
              </SpotlightCard>
            </FadeIn>
          )}
          {(filter === 'all' || filter === 'audio') && (
            <FadeIn delay={0.33} className="home-gallery-item home-gallery-audio">
              <SpotlightCard className="home-gallery-card home-audio-card">
                <motion.button
                  className="home-gallery-button"
                  aria-label="Explore Soft machines"
                  onClick={() => openGallery('audio', inspiration.audio)}
                  onPointerEnter={() => setAudioHover(true)}
                  onPointerLeave={() => setAudioHover(false)}
                  onFocus={() => setAudioHover(true)}
                  onBlur={() => setAudioHover(false)}
                  whileTap={reduceMotion ? undefined : { scale: 0.992 }}
                  transition={reduceMotion ? { duration: 0 } : undefined}
                >
                  <span className="home-card-top">
                    <span className="home-glass-badge">
                      <AudioLines size={11} />
                      Audio
                    </span>
                    <span className="home-card-arrow">
                      <ArrowUpRight size={14} />
                    </span>
                  </span>
                  <span className="home-audio-title">
                    <span className="home-card-kicker">TEXTURE, TONE, FEELING</span>
                    <span className="home-card-title">
                      Form follows
                      <br /> feeling.
                    </span>
                  </span>
                  <span className="home-audio-art">
                    <Waveform
                      bars={120}
                      seed={42}
                      progress={0.38}
                      playing={audioHover && !reduceMotion}
                    />
                  </span>
                  <span className="home-audio-footer">
                    <span className="home-audio-play">
                      <Play size={13} fill="currentColor" />
                    </span>
                    <span>
                      <span className="home-audio-track-name">Soft machines</span>
                      <span className="home-audio-meta numeric">120 BPM · A MINOR · 00:32</span>
                    </span>
                  </span>
                </motion.button>
              </SpotlightCard>
            </FadeIn>
          )}
        </div>
        <FadeIn delay={0.39} className="home-recent-session">
          <span className="eyebrow home-recent-label">PICK UP A THREAD</span>
          <img src={state.image} alt="Current project thumbnail" />
          <span className="home-recent-name">
            {state.project}
            <span>Creative direction</span>
          </span>
          <button className="home-continue" onClick={() => navigate('chat')}>
            Continue creating
            <ArrowRight size={13} />
          </button>
        </FadeIn>
      </section>
      <div className="home-bottom-note">
        <Command size={11} />
        <span>A small thought can become a whole world.</span>
      </div>
    </div>
  );
}
