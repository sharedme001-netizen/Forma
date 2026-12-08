import {
  Component,
  Suspense,
  lazy,
  useSyncExternalStore,
  type ErrorInfo,
  type ReactNode,
} from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { StudioProvider, useStudio } from './lib/studio';
import { PersistentShell } from './components/PersistentShell';
import { MotionPreferences, ScanningState, reveal } from './components/motion';
const reducedMotionQuery = '(prefers-reduced-motion: reduce)';
function subscribeToReducedMotion(onChange: () => void) {
  const media = window.matchMedia(reducedMotionQuery);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}
function getSystemReducedMotion() {
  return window.matchMedia(reducedMotionQuery).matches;
}
const Home = lazy(() => import('./pages/Home').then((m) => ({ default: m.Home })));
const Chat = lazy(() => import('./pages/Chat').then((m) => ({ default: m.Chat })));
const Visual = lazy(() => import('./pages/Visual').then((m) => ({ default: m.Visual })));
const Audio = lazy(() => import('./pages/Audio').then((m) => ({ default: m.Audio })));
const Assets = lazy(() => import('./pages/Utilities').then((m) => ({ default: m.Assets })));
const Settings = lazy(() => import('./pages/Utilities').then((m) => ({ default: m.Settings })));
class ErrorBoundary extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('FORMA render error', error, info.componentStack);
  }
  render() {
    if (this.state.error)
      return (
        <div className="error-page">
          <h1>Let's find our footing.</h1>
          <p>The workspace hit an unexpected issue. Your saved project is still on this device.</p>
          <button onClick={() => location.reload()}>Reload workspace</button>
        </div>
      );
    return this.props.children;
  }
}
function Workspace() {
  const { view, state } = useStudio();
  const systemReduced = useSyncExternalStore(
    subscribeToReducedMotion,
    getSystemReducedMotion,
    () => false,
  );
  const reduced = Boolean(systemReduced || state.reduceMotion);
  const views = {
    home: Home,
    chat: Chat,
    visual: Visual,
    audio: Audio,
    assets: Assets,
    settings: Settings,
  };
  const Page = views[view];
  return (
    <MotionPreferences reduced={reduced}>
      <MotionConfig
        reducedMotion={reduced ? 'always' : 'never'}
        transition={reduced ? { duration: 0 } : reveal}
      >
        <div className={reduced ? 'reduce-motion' : ''}>
          <PersistentShell>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                className="workspace-view"
                key={view}
                initial={reduced ? false : { opacity: 0, scale: 0.985, filter: 'blur(4px)' }}
                animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.99, filter: 'blur(3px)' }}
                transition={reduced ? { duration: 0 } : reveal}
              >
                <ErrorBoundary>
                  <Suspense
                    fallback={
                      <div className="workspace-loading">
                        <ScanningState label="Opening workspace…" />
                      </div>
                    }
                  >
                    <Page />
                  </Suspense>
                </ErrorBoundary>
              </motion.div>
            </AnimatePresence>
          </PersistentShell>
        </div>
      </MotionConfig>
    </MotionPreferences>
  );
}
export default function App() {
  return (
    <StudioProvider>
      <Workspace />
    </StudioProvider>
  );
}
