import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  AudioLines,
  Check,
  ChevronDown,
  Code2,
  Copy,
  FileText,
  Image as ImageIcon,
  Layers3,
  PanelRight,
  Pause,
  Play,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import { BrandMark } from '../components/PersistentShell';
import { mechanical, ScanningState, SpringButton, useMotionPreference } from '../components/motion';
import { ScrubSurface, Waveform } from '../components/Waveform';
import { downloadJson, useStudio } from '../lib/studio';
import { useAttachmentSession, type SessionAttachment } from '../lib/attachments';
import { formatTime, useTransport } from '../lib/transport';

type LocalAttachment = SessionAttachment;
const models = [
  { name: 'Creative model', description: 'Explore ideas across every medium.' },
  { name: 'Reasoning model', description: 'Think through structure and detail.' },
  { name: 'Quick model', description: 'Keep the conversation moving.' },
];
const initialRequest =
  'Build a visual direction for a quiet architectural film. Warm concrete, late light, and a restrained analog score.';

function JsonCode({ value }: { value: unknown }) {
  const text = JSON.stringify(value, null, 2);
  const tokens = text.split(
    /("(?:\\.|[^"\\])*"(?:\s*:)?|\b\d+(?:\.\d+)?\b|[{}\[\],:]|\btrue\b|\bfalse\b|\bnull\b)/g,
  );
  return (
    <pre className="chat-code-content numeric">
      <code>
        {tokens.map((token, index) => (
          <span
            key={index}
            className={
              token.startsWith('"')
                ? token.endsWith(':')
                  ? 'chat-syntax-key'
                  : 'chat-syntax-string'
                : /^\d/.test(token)
                  ? 'chat-syntax-number'
                  : /^[{}\[\],:]$/.test(token)
                    ? 'chat-syntax-punctuation'
                    : undefined
            }
          >
            {token}
          </span>
        ))}
      </code>
    </pre>
  );
}

function CopyIcon({ copied }: { copied: boolean }) {
  const reduceMotion = useMotionPreference();
  return (
    <span className="chat-copy-icon">
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={copied ? 'check' : 'copy'}
          initial={reduceMotion ? false : { opacity: 0, scale: 0.5, rotate: -30 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.6, rotate: 25 }}
          transition={{ duration: reduceMotion ? 0 : 0.15 }}
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

export function Chat() {
  const { state, patch, handoff, notify, sendMessage, replying } = useStudio();
  const reduceMotion = useMotionPreference();
  const [wide, setWide] = useState(() => window.matchMedia('(min-width: 1100px)').matches);
  const [canvasTab, setCanvasTab] = useState<'preview' | 'source'>('preview');
  const [modelOpen, setModelOpen] = useState(false);
  const { attachments, setAttachments, sentPreviews, rememberSent, createPreview, revokePreview } =
    useAttachmentSession();
  const [copied, setCopied] = useState(false);
  const [resizing, setResizing] = useState(false);
  const workspace = useRef<HTMLDivElement>(null);
  const thread = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const modelPopover = useRef<HTMLDivElement>(null);
  const modelTrigger = useRef<HTMLButtonElement>(null);
  const canvasTrigger = useRef<HTMLButtonElement>(null);
  const attachmentRef = useRef<LocalAttachment[]>(attachments);
  attachmentRef.current = attachments;
  const dragActive = useRef(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previousCount = useRef(state.messages.length);
  const transport = useTransport(state.duration, 10);
  const recipe = useMemo(
    () => ({
      scene: state.project,
      material: 'warm concrete',
      light: 'late afternoon',
      motion: 'slow lateral drift',
      lens_mm: 35,
      fps: 24,
      ratio: state.ratio,
    }),
    [state.project, state.ratio],
  );

  useEffect(() => {
    const media = window.matchMedia('(min-width: 1100px)');
    const update = () => setWide(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  useEffect(
    () => () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    },
    [],
  );
  useEffect(() => {
    if (!modelOpen) return;
    const firstChoice =
      modelPopover.current?.querySelector<HTMLButtonElement>(
        '[role="menuitemradio"][aria-checked="true"]',
      ) ?? modelPopover.current?.querySelector<HTMLButtonElement>('[role="menuitemradio"]');
    firstChoice?.focus();
    const close = (event: globalThis.PointerEvent) => {
      if (!modelPopover.current?.contains(event.target as Node)) setModelOpen(false);
    };
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setModelOpen(false);
        modelTrigger.current?.focus();
      }
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', escape);
    };
  }, [modelOpen]);
  useEffect(() => {
    if (state.messages.length || replying || previousCount.current !== state.messages.length) {
      thread.current?.scrollTo({
        top: thread.current.scrollHeight,
        behavior: reduceMotion ? 'instant' : 'smooth',
      });
    }
    previousCount.current = state.messages.length;
  }, [state.messages.length, replying, reduceMotion]);
  useEffect(() => {
    const field = composer.current;
    if (field) {
      field.style.height = 'auto';
      field.style.height = `${Math.min(field.scrollHeight, 126)}px`;
    }
  }, [state.chatDraft]);

  const updateAttachments = (next: LocalAttachment[]) => {
    attachmentRef.current = next;
    setAttachments(next);
  };
  const attachFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = [...(event.target.files ?? [])];
    const next = [...attachmentRef.current];
    let tooMany = false;
    const rejected: string[] = [];
    for (const file of chosen) {
      if (next.length >= 5) {
        tooMany = true;
        continue;
      }
      const supported =
        file.type.startsWith('image/') ||
        file.type.startsWith('text/') ||
        ['application/pdf', 'application/json', 'application/ld+json', 'application/xml'].includes(
          file.type,
        ) ||
        (!file.type && /\.(png|jpe?g|webp|gif|avif|svg|txt|md|csv|json|pdf)$/i.test(file.name));
      if (!supported) {
        rejected.push(`${file.name}: use an image, text file, or PDF`);
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        rejected.push(`${file.name}: exceeds 10 MB`);
        continue;
      }
      const isImage =
        file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|avif|svg)$/i.test(file.name);
      const url = isImage ? createPreview(file) : undefined;
      next.push({
        id: crypto.randomUUID(),
        name: file.name,
        type: file.type,
        ...(url ? { url } : {}),
      });
    }
    updateAttachments(next);
    event.target.value = '';
    if (tooMany || rejected.length)
      notify(
        [tooMany ? 'Attach up to 5 files at a time.' : '', ...rejected].filter(Boolean).join(' '),
      );
  };
  const removeAttachment = (id: string) => {
    const item = attachmentRef.current.find((file) => file.id === id);
    if (item?.url) revokePreview(item.url);
    updateAttachments(attachmentRef.current.filter((file) => file.id !== id));
  };
  const send = () => {
    if (replying || (!state.chatDraft.trim() && !attachmentRef.current.length)) return;
    const files = attachmentRef.current;
    const text = state.chatDraft.trim() || 'Use these references to refine the creative direction.';
    rememberSent(files);
    sendMessage(
      text,
      files.map(({ id, name }) => ({ id, name })),
    );
    updateAttachments([]);
    composer.current?.focus();
  };
  const composerKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send();
    }
  };
  const copyRecipe = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(JSON.stringify(recipe, null, 2));
      setCopied(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      notify('Clipboard access is unavailable. Export the JSON from Live Canvas instead.');
    }
  };
  const exportRecipe = () => {
    downloadJson(
      `${state.project.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'scene'}-recipe.json`,
      recipe,
    );
    notify('Scene recipe exported.');
  };
  const resizeAt = (event: PointerEvent<HTMLDivElement>) => {
    const bounds = workspace.current?.getBoundingClientRect();
    if (bounds)
      patch({
        canvasWidth:
          Math.round(
            Math.max(28, Math.min(52, ((bounds.right - event.clientX) / bounds.width) * 100)) * 10,
          ) / 10,
      });
  };
  const beginResize = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragActive.current = true;
    setResizing(true);
    resizeAt(event);
  };
  const endResize = () => {
    dragActive.current = false;
    setResizing(false);
  };
  const resizeKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const step = event.shiftKey ? 5 : 1;
    patch({
      canvasWidth:
        event.key === 'Home'
          ? 28
          : event.key === 'End'
            ? 52
            : Math.max(
                28,
                Math.min(52, state.canvasWidth + (event.key === 'ArrowLeft' ? step : -step)),
              ),
    });
  };
  const closeCanvas = () => {
    canvasTrigger.current?.focus();
    patch({ canvasOpen: false });
  };
  const menuKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const items = [
      ...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]'),
    ];
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? items.length - 1
          : (current + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items[next]?.focus();
  };
  const tabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next =
      event.key === 'Home'
        ? 'preview'
        : event.key === 'End'
          ? 'source'
          : canvasTab === 'preview'
            ? 'source'
            : 'preview';
    setCanvasTab(next);
    document.getElementById(`chat-${next}-tab`)?.focus();
  };
  const openVisual = () => handoff('video', state.visualPrompt, state.image);
  const openAudio = () => handoff('audio', state.audioPrompt, state.image);
  const refineCanvas = () => {
    patch({
      chatDraft: 'Refine this direction with a more intimate camera and softer evening light.',
    });
    composer.current?.focus();
    if (!wide)
      workspace.current?.scrollTo({ top: 0, behavior: reduceMotion ? 'instant' : 'smooth' });
  };

  return (
    <div className={`chat-page ${resizing ? 'chat-is-resizing' : ''}`}>
      <header className="chat-heading">
        <div className="chat-heading-title">
          <h1>{state.project}</h1>
          <span className="pill">Creative direction</span>
        </div>
        <SpringButton
          ref={canvasTrigger}
          className={`chat-canvas-toggle ${state.canvasOpen ? 'is-active' : ''}`}
          aria-label="Toggle live canvas"
          aria-expanded={state.canvasOpen}
          aria-controls="chat-live-canvas"
          onClick={() => patch({ canvasOpen: !state.canvasOpen })}
        >
          <PanelRight size={16} />
          <span>Live Canvas</span>
          <i />
        </SpringButton>
      </header>
      <div ref={workspace} className="chat-workspace">
        <section className="chat-conversation" aria-label="Conversation">
          <div
            className="chat-thread"
            ref={thread}
            role="log"
            aria-label="Conversation messages"
            aria-live="polite"
            aria-relevant="additions"
          >
            <motion.div
              className="chat-user-message chat-initial-user"
              initial={reduceMotion ? false : { opacity: 0, y: 7 }}
              animate={{ opacity: 1, y: 0 }}
              transition={reduceMotion ? { duration: 0 } : mechanical}
            >
              <div className="chat-user-bubble">
                <p>{initialRequest}</p>
                <span className="chat-message-attachment">
                  <img src={state.image} alt="Architecture reference" />
                  <span>Architecture reference</span>
                  <ImageIcon size={11} />
                </span>
              </div>
              <span className="chat-message-avatar">JS</span>
            </motion.div>
            <motion.article
              className="chat-assistant-message"
              initial={reduceMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={reduceMotion ? { duration: 0 } : { ...mechanical, delay: 0.08 }}
            >
              <div className="chat-assistant-mark">
                <BrandMark size={23} />
              </div>
              <div className="chat-assistant-content">
                <div className="chat-assistant-label">
                  FORMA<span>Prototype reply</span>
                </div>
                <h2>A little less. A little more feeling.</h2>
                <p className="chat-assistant-copy">
                  Let’s give the architecture room to speak. A study in warm concrete, patient
                  movement, and the kind of light that makes you stay a little longer.
                </p>
                <div className="chat-outputs">
                  <button
                    className="chat-image-preview"
                    aria-label="Open architecture preview in Visual Studio"
                    onClick={openVisual}
                  >
                    <img
                      className="photo"
                      src={state.image}
                      alt={`${state.project}: warm architectural light study`}
                    />
                    <span className="home-glass-badge chat-image-badge">
                      <ImageIcon size={10} />
                      Image ready
                    </span>
                    <span className="chat-image-caption">
                      <span>
                        {state.project} · Frame <span className="numeric">01</span>
                      </span>
                      <span className="numeric">
                        {state.ratio} · 4K
                        <ArrowUpRight size={12} />
                      </span>
                    </span>
                  </button>
                  <div className="chat-code-card">
                    <div className="chat-code-header">
                      <span>
                        <Code2 size={12} />
                        Scene recipe
                      </span>
                      <button
                        onClick={copyRecipe}
                        aria-label="Copy JSON"
                        className={copied ? 'is-copied' : ''}
                      >
                        <CopyIcon copied={copied} />
                        <span>{copied ? 'Copied' : 'JSON'}</span>
                      </button>
                    </div>
                    <JsonCode value={recipe} />
                  </div>
                </div>
                <div className="chat-inline-audio">
                  <SpringButton
                    className={`chat-audio-play ${transport.playing ? 'is-playing' : ''}`}
                    aria-label={transport.playing ? 'Pause audio preview' : 'Play audio preview'}
                    onClick={transport.toggle}
                  >
                    {transport.playing ? (
                      <Pause size={13} fill="currentColor" />
                    ) : (
                      <Play size={13} fill="currentColor" />
                    )}
                  </SpringButton>
                  <div className="chat-audio-info">
                    <strong>A slower kind of sound</strong>
                    <span className="numeric">
                      {state.tempo} BPM · {state.key.toUpperCase()}
                    </span>
                  </div>
                  <ScrubSurface
                    time={transport.time}
                    duration={transport.duration}
                    onSeek={transport.seek}
                    label="Audio preview position"
                    className="chat-audio-wave"
                    badge={false}
                  >
                    <Waveform
                      bars={150}
                      seed={39}
                      progress={transport.time / transport.duration}
                      playing={transport.playing && !reduceMotion}
                    />
                  </ScrubSurface>
                  <span className="chat-audio-duration numeric">
                    {formatTime(transport.time)}
                    <span> / {formatTime(transport.duration)}</span>
                  </span>
                  <button
                    className="icon-button chat-audio-open"
                    aria-label="Send to Audio Lab"
                    title="Send to Audio Lab"
                    onClick={openAudio}
                  >
                    <ArrowUpRight size={15} />
                  </button>
                </div>
                <p className="chat-assistant-closing">
                  I’ve brought the direction together in your canvas. We can refine any part from
                  here.
                </p>
                <div className="chat-handoff-actions">
                  <SpringButton className="chat-handoff" onClick={openVisual}>
                    <ImageIcon size={12} />
                    Open in Visual Studio
                    <ArrowUpRight size={12} />
                  </SpringButton>
                  <SpringButton className="chat-handoff" onClick={openAudio}>
                    <AudioLines size={12} />
                    Send to Audio Lab
                    <ArrowUpRight size={12} />
                  </SpringButton>
                </div>
                <span className="chat-artifact-note">
                  <span className="numeric">3</span> artifacts · a starting point for your next idea
                </span>
              </div>
            </motion.article>
            {state.messages.map((message) =>
              message.role === 'user' ? (
                <motion.div
                  key={message.id}
                  className="chat-user-message"
                  initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={reduceMotion ? { duration: 0 } : mechanical}
                >
                  <div className="chat-user-bubble">
                    <p>{message.text}</p>
                    {message.attachments?.map((file) => (
                      <span className="chat-message-attachment" key={file.id}>
                        {sentPreviews[file.id] ? (
                          <img src={sentPreviews[file.id]} alt="Attached reference" />
                        ) : (
                          <FileText size={13} />
                        )}
                        <span>{file.name}</span>
                      </span>
                    ))}
                  </div>
                  <span className="chat-message-avatar">JS</span>
                </motion.div>
              ) : (
                <motion.article
                  key={message.id}
                  className="chat-assistant-message chat-followup-message"
                  initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={reduceMotion ? { duration: 0 } : mechanical}
                >
                  <div className="chat-assistant-mark">
                    <BrandMark size={23} />
                  </div>
                  <div className="chat-assistant-content">
                    <div className="chat-assistant-label">
                      FORMA<span>Prototype reply</span>
                    </div>
                    <p className="chat-assistant-copy">{message.text}</p>
                    <button
                      className="chat-followup-action"
                      onClick={() => {
                        patch({ canvasOpen: true });
                        if (!wide)
                          setTimeout(
                            () =>
                              document.getElementById('chat-live-canvas')?.scrollIntoView({
                                behavior: reduceMotion ? 'instant' : 'smooth',
                                block: 'nearest',
                              }),
                            80,
                          );
                      }}
                    >
                      Review the direction
                      <ArrowRight size={12} />
                    </button>
                  </div>
                </motion.article>
              ),
            )}
            <AnimatePresence>
              {replying && (
                <motion.div
                  className="chat-replying"
                  initial={reduceMotion ? false : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={reduceMotion ? { duration: 0 } : undefined}
                >
                  <BrandMark size={21} />
                  <ScanningState label="Finding the thread in your idea…" />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <div className="chat-input-dock">
            <div className="chat-composer">
              <AnimatePresence initial={false}>
                {attachments.length > 0 && (
                  <motion.div
                    className="chat-attachment-list"
                    initial={reduceMotion ? false : { height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={reduceMotion ? { duration: 0 } : undefined}
                  >
                    {attachments.map((file) => (
                      <div className="chat-draft-attachment" key={file.id}>
                        {file.url ? (
                          <img src={file.url} alt="Selected image preview" />
                        ) : (
                          <FileText size={17} />
                        )}
                        <span title={file.name}>{file.name}</span>
                        <button
                          aria-label={`Remove ${file.name}`}
                          onClick={() => removeAttachment(file.id)}
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
              <textarea
                ref={composer}
                aria-label="Message FORMA"
                placeholder="Refine the light, camera, or sound…"
                value={state.chatDraft}
                onChange={(event) => patch({ chatDraft: event.target.value })}
                onKeyDown={composerKey}
                rows={2}
              />
              <div className="chat-composer-bottom">
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/*,text/*,application/pdf,.md,.csv,.json"
                  multiple
                  className="chat-file-input"
                  aria-label="Attach reference files"
                  onChange={attachFiles}
                />
                <SpringButton
                  className="icon-button chat-attach"
                  aria-label="Attach files"
                  title="Images, text, or PDF · up to 5 files, 10 MB each"
                  onClick={() => fileInput.current?.click()}
                  disabled={attachments.length >= 5}
                >
                  <Plus size={19} />
                </SpringButton>
                <div className="chat-model-picker" ref={modelPopover}>
                  <SpringButton
                    ref={modelTrigger}
                    className="chat-model-trigger"
                    aria-haspopup="menu"
                    aria-expanded={modelOpen}
                    onClick={() => setModelOpen((open) => !open)}
                  >
                    <BrandMark size={12} />
                    <span>{state.model}</span>
                    <ChevronDown size={11} />
                  </SpringButton>
                  <AnimatePresence>
                    {modelOpen && (
                      <motion.div
                        className="chat-model-popover"
                        role="menu"
                        aria-label="Choose a model"
                        onKeyDown={menuKey}
                        initial={reduceMotion ? false : { opacity: 0, y: 6, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.98 }}
                        transition={reduceMotion ? { duration: 0 } : mechanical}
                      >
                        <span className="eyebrow">THINKING TOGETHER</span>
                        {models.map((model) => (
                          <button
                            key={model.name}
                            role="menuitemradio"
                            aria-checked={state.model === model.name}
                            onClick={() => {
                              patch({ model: model.name });
                              setModelOpen(false);
                              modelTrigger.current?.focus();
                            }}
                          >
                            <span>
                              <strong>{model.name}</strong>
                              <small>{model.description}</small>
                            </span>
                            {state.model === model.name && <Check size={14} />}
                          </button>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
                <span className="chat-composer-key">
                  <kbd>↵</kbd> send
                </span>
                <SpringButton
                  className="chat-send"
                  aria-label="Send message"
                  disabled={replying || (!state.chatDraft.trim() && !attachments.length)}
                  onClick={send}
                >
                  <ArrowUp size={17} />
                </SpringButton>
              </div>
            </div>
            <p className="chat-composer-footnote">
              Your ideas stay in your workspace.<span>Shift + Enter for a new line.</span>
            </p>
          </div>
        </section>
        {wide && state.canvasOpen && (
          <div
            className={`chat-canvas-resizer ${resizing ? 'is-dragging' : ''}`}
            role="separator"
            tabIndex={0}
            aria-label="Resize live canvas"
            aria-orientation="vertical"
            aria-valuemin={28}
            aria-valuemax={52}
            aria-valuenow={state.canvasWidth}
            aria-valuetext={`${state.canvasWidth} percent`}
            aria-controls="chat-live-canvas"
            title="Drag to resize. Arrow keys adjust width."
            onPointerDown={beginResize}
            onPointerMove={(event) => {
              if (dragActive.current) resizeAt(event);
            }}
            onPointerUp={endResize}
            onPointerCancel={endResize}
            onLostPointerCapture={endResize}
            onKeyDown={resizeKey}
          >
            <i />
          </div>
        )}
        <motion.aside
          id="chat-live-canvas"
          className="chat-canvas-shell"
          aria-label="Live Canvas"
          aria-hidden={!state.canvasOpen}
          inert={!state.canvasOpen}
          initial={false}
          animate={{
            width: wide ? (state.canvasOpen ? `${state.canvasWidth}%` : '0%') : '100%',
            height: wide ? '100%' : state.canvasOpen ? 'auto' : 0,
            opacity: state.canvasOpen ? 1 : 0,
          }}
          transition={
            reduceMotion || resizing
              ? { duration: 0 }
              : { type: 'spring', stiffness: 300, damping: 32, mass: 0.9 }
          }
        >
          <div className="chat-canvas-panel">
            <div className="chat-canvas-header">
              <span className="chat-live-dot" />
              <strong>Live Canvas</strong>
              <div
                className="chat-canvas-tabs"
                role="tablist"
                aria-label="Canvas view"
                onKeyDown={tabKey}
              >
                <button
                  id="chat-preview-tab"
                  role="tab"
                  aria-selected={canvasTab === 'preview'}
                  aria-controls="chat-canvas-preview"
                  onClick={() => setCanvasTab('preview')}
                >
                  Preview
                </button>
                <button
                  id="chat-source-tab"
                  role="tab"
                  aria-selected={canvasTab === 'source'}
                  aria-controls="chat-canvas-source"
                  onClick={() => setCanvasTab('source')}
                >
                  Source
                </button>
              </div>
              <button className="icon-button" aria-label="Close live canvas" onClick={closeCanvas}>
                <X size={14} />
              </button>
            </div>
            <div className="chat-canvas-scroll">
              {canvasTab === 'preview' ? (
                <article
                  id="chat-canvas-preview"
                  className="chat-canvas-document"
                  role="tabpanel"
                  aria-labelledby="chat-preview-tab"
                >
                  <div className="chat-doc-eyebrow">
                    <FileText size={12} />
                    CREATIVE DIRECTION<span>/</span>
                    <span className="numeric">V.03</span>
                  </div>
                  <h2>{state.project}</h2>
                  <p className="chat-doc-deck">
                    An architectural film about the space between things.
                  </p>
                  <button
                    className="chat-doc-image"
                    aria-label="Open canvas image in Visual Studio"
                    onClick={openVisual}
                  >
                    <img
                      className="photo"
                      src={state.image}
                      alt="Architecture, light, and material reference"
                    />
                    <span className="home-glass-badge numeric">FRAME 01</span>
                    <span className="chat-image-credit numeric">LIGHT / MATERIAL / SILENCE</span>
                  </button>
                  <section className="chat-doc-section">
                    <span className="eyebrow">
                      <span className="numeric">01</span> — THE IDEA
                    </span>
                    <h3>Let the architecture breathe.</h3>
                    <p>
                      A quiet observation of form and light. The camera moves slowly, finding the
                      human warmth in an uncompromising space.
                    </p>
                  </section>
                  <div className="chat-doc-columns">
                    <section>
                      <h4>Look & feel</h4>
                      <p>
                        Sculptural concrete. Soft grain.
                        <br />
                        Long shadows. Late afternoon.
                      </p>
                      <div
                        className="chat-doc-swatches"
                        aria-label="Warm stone, clay, charcoal, and amber color palette"
                      >
                        <i style={{ background: '#b4a99b' }} />
                        <i style={{ background: '#766d60' }} />
                        <i style={{ background: '#39362f' }} />
                        <i style={{ background: '#b57943' }} />
                      </div>
                    </section>
                    <section>
                      <h4>Sound & movement</h4>
                      <p>
                        Warm analog textures.
                        <br />A slow lateral drift.
                      </p>
                      <p className="numeric chat-doc-tech">
                        {state.tempo} BPM · {state.key.toUpperCase()}
                        <br />
                        24 FPS · {state.ratio}
                      </p>
                    </section>
                  </div>
                  {state.messages.length > 0 && (
                    <section className="chat-doc-current">
                      <span className="eyebrow">CURRENT DIRECTION</span>
                      <p>{state.visualPrompt}</p>
                    </section>
                  )}
                  <button className="chat-refine-document" onClick={refineCanvas}>
                    <Sparkles size={12} />
                    Refine this direction
                    <ArrowRight size={12} />
                  </button>
                </article>
              ) : (
                <div
                  id="chat-canvas-source"
                  className="chat-canvas-source"
                  role="tabpanel"
                  aria-labelledby="chat-source-tab"
                >
                  <div className="chat-source-heading">
                    <span>
                      <Code2 size={15} />
                      Scene recipe
                    </span>
                    <button
                      className="btn spring-button"
                      onClick={copyRecipe}
                      aria-label="Copy canvas JSON"
                    >
                      <CopyIcon copied={copied} />
                      {copied ? 'Copied' : 'Copy JSON'}
                    </button>
                  </div>
                  <p>
                    The visual direction, expressed as a small, editable starting point for your
                    next production.
                  </p>
                  <div className="chat-code-card">
                    <JsonCode value={recipe} />
                  </div>
                  <button className="btn spring-button" onClick={exportRecipe}>
                    <ArrowDownToLine size={13} />
                    Export JSON
                  </button>
                  <p className="chat-source-note">
                    Local prototype · the source reflects your current project and aspect ratio.
                  </p>
                </div>
              )}
            </div>
            <div className="chat-canvas-footer">
              <span>
                <Layers3 size={12} />
                Document<span className="chat-footer-dot">·</span>
                <span>Live direction</span>
              </span>
              <button onClick={exportRecipe}>
                Export
                <ArrowDownToLine size={12} />
              </button>
            </div>
          </div>
        </motion.aside>
      </div>
    </div>
  );
}
