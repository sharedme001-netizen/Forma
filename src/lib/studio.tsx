import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
export type View = 'home' | 'chat' | 'visual' | 'audio' | 'assets' | 'settings';
export type Mode = 'chat' | 'image' | 'video' | 'audio';
export type Attachment = { id: string; name: string; url?: string };
export type Message = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  attachments?: Attachment[];
};
export type Stem = { name: string; volume: number; muted: boolean; solo: boolean };
export type Asset = {
  id: string;
  kind: 'image' | 'video' | 'audio';
  title: string;
  prompt: string;
  image: string;
  created: string;
};
export type StudioState = {
  project: string;
  mode: Mode;
  homePrompt: string;
  chatDraft: string;
  visualPrompt: string;
  audioPrompt: string;
  image: string;
  visualMode: 'image' | 'video';
  camera: number;
  lighting: number;
  chaos: number;
  ratio: string;
  references: string[];
  tempo: number;
  energy: number;
  masterVolume: number;
  moods: string[];
  key: string;
  duration: number;
  stems: Stem[];
  messages: Message[];
  model: string;
  canvasOpen: boolean;
  canvasWidth: number;
  visualTake: number;
  keyframes: number[];
  audioTake: number;
  assets: Asset[];
  workspace: string;
  reduceMotion: boolean;
};
export const MEDIA = {
  architecture: '/media/architecture.jpg',
  detail: '/media/architecture-detail.jpg',
  dunes: '/media/dunes.jpg',
};
export const initialState: StudioState = {
  project: 'Still House',
  mode: 'chat',
  homePrompt: '',
  chatDraft: '',
  visualPrompt:
    'Warm concrete. Long shadows. A slow camera drift through an architecture of stillness.',
  audioPrompt:
    'A warm analog pulse for a quiet architectural film. Intimate vocals, soft percussion, and room to breathe.',
  image: MEDIA.architecture,
  visualMode: 'video',
  camera: 24,
  lighting: 68,
  chaos: 12,
  ratio: '16:9',
  references: [MEDIA.architecture],
  tempo: 120,
  energy: 64,
  masterVolume: 88,
  moods: ['Warm', 'Minimal'],
  key: 'A minor',
  duration: 32,
  stems: [
    { name: 'Vocals', volume: -6, muted: false, solo: false },
    { name: 'Analog Synth', volume: -3.5, muted: false, solo: false },
    { name: 'Percussion', volume: -8, muted: false, solo: false },
  ],
  messages: [],
  model: 'Creative model',
  canvasOpen: true,
  canvasWidth: 39,
  visualTake: 4,
  keyframes: [0.6, 4, 8, 11.5],
  audioTake: 4,
  assets: [],
  workspace: 'Personal workspace',
  reduceMotion: false,
};
const STORAGE_KEY = 'forma-studio-v1';
const views: View[] = ['home', 'chat', 'visual', 'audio', 'assets', 'settings'];
function readView(): View {
  const v = location.hash.slice(1);
  return views.includes(v as View) ? (v as View) : 'home';
}
function readState(): StudioState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return initialState;
    const saved = JSON.parse(raw);
    if (saved.version !== 1 || !saved.state || typeof saved.state !== 'object') return initialState;
    const s = { ...initialState, ...saved.state };
    for (const key of [
      'project',
      'homePrompt',
      'chatDraft',
      'visualPrompt',
      'audioPrompt',
      'image',
      'ratio',
      'model',
      'workspace',
      'key',
    ] as const)
      if (typeof s[key] !== 'string') s[key] = initialState[key];
    for (const key of [
      'camera',
      'lighting',
      'chaos',
      'tempo',
      'energy',
      'masterVolume',
      'duration',
      'canvasWidth',
      'visualTake',
      'audioTake',
    ] as const)
      if (!Number.isFinite(s[key])) s[key] = initialState[key];
    s.camera = Math.max(0, Math.min(100, s.camera));
    s.lighting = Math.max(0, Math.min(100, s.lighting));
    s.chaos = Math.max(0, Math.min(100, s.chaos));
    s.tempo = Math.max(60, Math.min(180, s.tempo));
    s.energy = Math.max(0, Math.min(100, s.energy));
    s.masterVolume = Math.max(0, Math.min(100, s.masterVolume));
    s.canvasWidth = Math.max(28, Math.min(52, s.canvasWidth));
    if (![16, 32, 64].includes(s.duration)) s.duration = 32;
    if (!['16:9', '1:1', '9:16', '21:9'].includes(s.ratio)) s.ratio = '16:9';
    if (!['image', 'video'].includes(s.visualMode)) s.visualMode = 'video';
    if (!['chat', 'image', 'video', 'audio'].includes(s.mode)) s.mode = 'chat';
    s.messages = Array.isArray(s.messages)
      ? s.messages
          .filter(
            (m: Message) =>
              m && typeof m.text === 'string' && ['user', 'assistant'].includes(m.role),
          )
          .slice(-40)
      : [];
    s.assets = Array.isArray(s.assets)
      ? s.assets.filter(
          (a: Asset) =>
            a &&
            typeof a.prompt === 'string' &&
            typeof a.title === 'string' &&
            ['image', 'video', 'audio'].includes(a.kind),
        )
      : [];
    s.stems = initialState.stems.map((stem, i) => {
      const savedStem = s.stems?.[i];
      return {
        ...stem,
        ...(savedStem && typeof savedStem.volume === 'number'
          ? {
              volume: Math.max(-48, Math.min(6, savedStem.volume)),
              muted: !!savedStem.muted,
              solo: !!savedStem.solo,
            }
          : {}),
      };
    });
    s.references = Array.isArray(s.references)
      ? s.references.filter((r: unknown) => typeof r === 'string')
      : initialState.references;
    s.moods = Array.isArray(s.moods)
      ? s.moods.filter((r: unknown) => typeof r === 'string')
      : initialState.moods;
    s.keyframes = Array.isArray(s.keyframes)
      ? s.keyframes
          .filter((n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 12)
          .slice(0, 12)
          .sort((a: number, b: number) => a - b)
      : initialState.keyframes;
    s.canvasOpen = typeof s.canvasOpen === 'boolean' ? s.canvasOpen : true;
    s.reduceMotion = !!s.reduceMotion;
    return s;
  } catch {
    return initialState;
  }
}
type StudioContextType = {
  state: StudioState;
  patch: (values: Partial<StudioState> | ((s: StudioState) => Partial<StudioState>)) => void;
  view: View;
  navigate: (view: View) => void;
  handoff: (mode: Mode, prompt: string, image?: string) => void;
  notify: (message: string) => void;
  toast: string;
  saveStatus: 'saved' | 'saving' | 'unavailable';
  generating: 'visual' | 'audio' | null;
  generate: (kind: 'visual' | 'audio') => void;
  cancelGeneration: () => void;
  sendMessage: (text: string, attachments?: Attachment[]) => void;
  replying: boolean;
};
const StudioContext = createContext<StudioContextType | null>(null);
export function StudioProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<StudioState>(readState);
  const [view, setView] = useState<View>(readView);
  const [toast, setToast] = useState('');
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'unavailable'>('saved');
  const [generating, setGenerating] = useState<'visual' | 'audio' | null>(null);
  const generationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const replyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [replying, setReplying] = useState(false);
  const stateRef = useRef(state);
  const pendingChanges = useRef<Partial<StudioState>>({});
  const patch = useCallback(
    (values: Partial<StudioState> | ((s: StudioState) => Partial<StudioState>)) => {
      const changes = typeof values === 'function' ? values(stateRef.current) : values;
      pendingChanges.current = { ...pendingChanges.current, ...changes };
      stateRef.current = { ...stateRef.current, ...changes };
      setState(stateRef.current);
      setSaveStatus('saving');
    },
    [],
  );
  const notify = useCallback((message: string) => setToast(message), []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 3400);
    return () => clearTimeout(timer);
  }, [toast]);
  const savePending = useCallback(() => {
    if (!Object.keys(pendingChanges.current).length) return;
    try {
      // Merge only fields edited here into the latest disk state. A stale tab must not
      // replace a project name or mixer setting saved by another tab.
      const merged = { ...readState(), ...pendingChanges.current };
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          version: 1,
          state: {
            ...merged,
            messages: merged.messages.map((m) => ({
              ...m,
              attachments: m.attachments?.map((a) => ({ id: a.id, name: a.name })),
            })),
          },
        }),
      );
      pendingChanges.current = {};
      stateRef.current = merged;
      setState(merged);
      setSaveStatus('saved');
    } catch {
      setSaveStatus('unavailable');
    }
  }, []);
  useEffect(() => {
    if (!Object.keys(pendingChanges.current).length) return;
    const timer = setTimeout(() => {
      if (navigator.locks) {
        void navigator.locks.request(STORAGE_KEY, savePending).catch(() => savePending());
      } else {
        savePending();
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [state, savePending]);
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.storageArea !== localStorage || event.key !== STORAGE_KEY) return;
      // Keep unsaved local fields while adopting saved changes from other tabs.
      const merged = { ...readState(), ...pendingChanges.current };
      stateRef.current = merged;
      setState(merged);
    };
    const flushWhenHidden = () => {
      if (document.visibilityState === 'hidden') savePending();
    };
    window.addEventListener('storage', sync);
    window.addEventListener('pagehide', savePending);
    document.addEventListener('visibilitychange', flushWhenHidden);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('pagehide', savePending);
      document.removeEventListener('visibilitychange', flushWhenHidden);
    };
  }, [savePending]);
  useEffect(() => {
    const onHash = () => setView(readView());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const navigate = useCallback((next: View) => {
    setView(next);
    if (location.hash !== `#${next}`) location.hash = next;
  }, []);
  const handoff = useCallback(
    (mode: Mode, prompt: string, image?: string) => {
      patch({
        mode,
        ...(mode === 'chat'
          ? { chatDraft: prompt }
          : mode === 'audio'
            ? { audioPrompt: prompt }
            : { visualPrompt: prompt, visualMode: mode }),
        ...(image ? { image } : {}),
      });
      navigate(mode === 'chat' ? 'chat' : mode === 'audio' ? 'audio' : 'visual');
    },
    [navigate, patch],
  );
  const cancelGeneration = useCallback(() => {
    if (generationTimer.current) clearTimeout(generationTimer.current);
    generationTimer.current = null;
    setGenerating(null);
    notify('Generation cancelled. Your settings are preserved.');
  }, [notify]);
  const generate = useCallback(
    (kind: 'visual' | 'audio') => {
      if (generationTimer.current) return;
      const snapshot = stateRef.current;
      const prompt = kind === 'visual' ? snapshot.visualPrompt : snapshot.audioPrompt;
      if (!prompt.trim()) {
        notify('Add a prompt to begin.');
        return;
      }
      setGenerating(kind);
      generationTimer.current = setTimeout(() => {
        const nextTake = (kind === 'visual' ? snapshot.visualTake : snapshot.audioTake) + 1;
        const asset: Asset = {
          id: crypto.randomUUID(),
          kind: kind === 'visual' ? snapshot.visualMode : 'audio',
          title: `${kind === 'visual' ? snapshot.project : 'Soft machines'} · Take ${String(nextTake).padStart(2, '0')}`,
          prompt,
          image: snapshot.image,
          created: new Date().toISOString(),
        };
        patch((s) => ({
          ...(kind === 'visual' ? { visualTake: nextTake } : { audioTake: nextTake }),
          assets: [asset, ...s.assets].slice(0, 80),
        }));
        generationTimer.current = null;
        setGenerating(null);
        notify(
          `Take ${String(nextTake).padStart(2, '0')} ready — added to Assets. Prototype preview.`,
        );
      }, 2200);
    },
    [notify, patch],
  );
  const sendMessage = useCallback(
    (text: string, attachments: Attachment[] = []) => {
      if (!text.trim() || replyTimer.current) return;
      // A reply may arrive after the user has moved to a studio and edited its prompt.
      const snapshot = stateRef.current;
      patch((s) => ({
        chatDraft: '',
        messages: [
          ...s.messages,
          { id: crypto.randomUUID(), role: 'user', text: text.trim(), attachments },
        ],
      }));
      setReplying(true);
      replyTimer.current = setTimeout(() => {
        patch((s) => ({
          messages: [
            ...s.messages,
            {
              id: crypto.randomUUID(),
              role: 'assistant',
              text: `A direction for “${text.trim().slice(0, 170)}”: keep the composition deliberate, let light reveal the material, and use a restrained analog score. Your canvas is ready to refine.`,
            },
          ],
          ...(s.visualPrompt === snapshot.visualPrompt ? { visualPrompt: text.trim() } : {}),
          ...(s.audioPrompt === snapshot.audioPrompt
            ? { audioPrompt: `An understated score for: ${text.trim()}` }
            : {}),
        }));
        replyTimer.current = null;
        setReplying(false);
      }, 1300);
    },
    [patch],
  );
  useEffect(
    () => () => {
      if (generationTimer.current) clearTimeout(generationTimer.current);
      if (replyTimer.current) clearTimeout(replyTimer.current);
    },
    [],
  );
  return (
    <StudioContext.Provider
      value={{
        state,
        patch,
        view,
        navigate,
        handoff,
        notify,
        toast,
        saveStatus,
        generating,
        generate,
        cancelGeneration,
        sendMessage,
        replying,
      }}
    >
      {children}
    </StudioContext.Provider>
  );
}
export function useStudio() {
  const context = useContext(StudioContext);
  if (!context) throw new Error('StudioProvider is required');
  return context;
}
export function downloadJson(name: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
