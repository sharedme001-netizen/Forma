import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useIsPresent } from 'framer-motion';
import {
  Home,
  MessageSquare,
  Image,
  AudioLines,
  Grid2X2,
  Settings,
  PanelLeftClose,
  ChevronDown,
  Check,
  Search,
  Command,
  X,
  ArrowRight,
  Keyboard,
  CheckCheck,
} from 'lucide-react';
import { useStudio, type View, type Mode } from '../lib/studio';
import { mechanical, reveal, SpringButton, Tooltip, useMotionPreference } from './motion';
export function BrandMark({ size = 25 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="currentColor" aria-hidden>
      <path d="M5 7h22v4H9v6H5zm7 7h15v4H16v7h-4zm-7 6h4v5H5z" />
    </svg>
  );
}
const nav = [
  { id: 'home', name: 'Home', icon: Home },
  { id: 'chat', name: 'Chat', icon: MessageSquare },
  { id: 'visual', name: 'Visual Studio', icon: Image },
  { id: 'audio', name: 'Audio Lab', icon: AudioLines },
  { id: 'assets', name: 'Assets', icon: Grid2X2 },
] as const;
const labels: Record<View, string> = {
  home: 'Home',
  chat: 'Chat',
  visual: 'Visual Studio',
  audio: 'Audio Lab',
  assets: 'Assets',
  settings: 'Settings',
};
export function Dialog({
  children,
  onClose,
  label,
  role = 'dialog',
}: {
  children: ReactNode;
  onClose: () => void;
  label: string;
  role?: 'dialog' | 'alertdialog';
}) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const reduced = useMotionPreference();
  const isPresent = useIsPresent();
  useEffect(() => {
    if (!isPresent) return;
    const before = document.activeElement as HTMLElement | null;
    const node = box.current;
    const focusable = () =>
      [
        ...(node?.querySelectorAll<HTMLElement>(
          'button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex="0"]',
        ) ?? []),
      ].filter((item) => !item.hasAttribute('disabled') && item.getClientRects().length > 0);
    const isTopDialog = () => {
      const dialogs = document.querySelectorAll('[aria-modal="true"]');
      return dialogs[dialogs.length - 1] === node;
    };
    const focusFirst = () => {
      (focusable()[0] ?? node)?.focus();
    };
    focusFirst();
    const containFocus = (e: FocusEvent) => {
      if (isTopDialog() && !node?.contains(e.target as Node)) focusFirst();
    };
    const key = (e: globalThis.KeyboardEvent) => {
      if (!isTopDialog()) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        close.current();
        return;
      }
      if (e.key === 'Tab') {
        const items = focusable();
        const first = items[0],
          last = items[items.length - 1];
        const outsideItems = !items.includes(document.activeElement as HTMLElement);
        if (!items.length) {
          e.preventDefault();
          node?.focus();
        } else if (e.shiftKey && (document.activeElement === first || outsideItems)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (document.activeElement === last || outsideItems)) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', key);
    document.addEventListener('focusin', containFocus);
    return () => {
      window.removeEventListener('keydown', key);
      document.removeEventListener('focusin', containFocus);
      if (before?.isConnected) before.focus();
      else document.getElementById('main-content')?.focus();
    };
  }, [isPresent]);
  return createPortal(
    <motion.div
      className={`modal-backdrop${reduced ? ' reduce-motion' : ''}`}
      initial={reduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={reduced ? { duration: 0 } : mechanical}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        ref={box}
        tabIndex={-1}
        className="command-dialog"
        role={role}
        aria-modal={isPresent ? true : undefined}
        inert={!isPresent}
        aria-label={label}
        initial={reduced ? false : { opacity: 0, y: -12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
        transition={reduced ? { duration: 0 } : reveal}
      >
        {children}
      </motion.div>
    </motion.div>,
    document.body,
  );
}
export function PersistentShell({ children }: { children: ReactNode }) {
  const reduced = useMotionPreference();
  const { view, navigate, state, patch, saveStatus, toast, handoff } = useStudio();
  const [expanded, setExpanded] = useState(false);
  const [command, setCommand] = useState(false);
  const [query, setQuery] = useState('');
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [help, setHelp] = useState(false);
  const workspaceRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setHelp(false);
        setWorkspaceOpen(false);
        setCommand((c) => !c);
      }
      if (e.key === 'Escape') {
        setWorkspaceOpen(false);
        setHelp(false);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  useEffect(() => {
    if (!workspaceOpen) return;
    const close = (e: PointerEvent) => {
      if (!workspaceRef.current?.contains(e.target as Node)) setWorkspaceOpen(false);
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [workspaceOpen]);
  useEffect(() => {
    document.title = `${labels[view]} — FORMA`;
  }, [view]);
  const commandItems = nav.filter((item) => item.name.toLowerCase().includes(query.toLowerCase()));
  const closeCommand = () => {
    setCommand(false);
    setQuery('');
  };
  return (
    <div className={`app-shell ${expanded ? 'rail-expanded' : ''}`}>
      <a
        href="#main-content"
        className="skip-link"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('main-content')?.focus();
        }}
      >
        Skip to workspace
      </a>
      <aside className="nav-rail" aria-label="Workspace navigation">
        <button className="rail-brand" aria-label="FORMA Home" onClick={() => navigate('home')}>
          <BrandMark size={29} />
          {expanded && <span>FORMA</span>}
        </button>
        <nav>
          {nav.map(({ id, name, icon: Icon }) => (
            <Tooltip key={id} label={name}>
              <SpringButton
                className={`nav-item ${view === id ? 'active' : ''}`}
                aria-label={name}
                aria-current={view === id ? 'page' : undefined}
                onClick={() => navigate(id)}
              >
                {view === id && (
                  <motion.span
                    className="nav-active-pill"
                    layoutId={reduced ? undefined : 'nav-active-pill'}
                    transition={reduced ? { duration: 0 } : mechanical}
                  />
                )}
                <Icon size={20} strokeWidth={1.5} />
                {expanded && <span>{name}</span>}
              </SpringButton>
            </Tooltip>
          ))}
        </nav>
        <div className="rail-bottom">
          <Tooltip label="Settings">
            <SpringButton
              className={`nav-item ${view === 'settings' ? 'active' : ''}`}
              aria-label="Settings"
              aria-current={view === 'settings' ? 'page' : undefined}
              onClick={() => navigate('settings')}
            >
              {view === 'settings' && (
                <motion.span
                  className="nav-active-pill"
                  layoutId={reduced ? undefined : 'nav-active-pill'}
                  transition={reduced ? { duration: 0 } : mechanical}
                />
              )}
              <Settings size={20} />
              {expanded && <span>Settings</span>}
            </SpringButton>
          </Tooltip>
          <Tooltip label={expanded ? 'Collapse navigation' : 'Expand navigation'}>
            <SpringButton
              className="nav-item"
              aria-label={expanded ? 'Collapse navigation' : 'Expand navigation'}
              onClick={() => setExpanded((e) => !e)}
            >
              <PanelLeftClose size={18} />
              {expanded && <span>Collapse</span>}
            </SpringButton>
          </Tooltip>
          <button
            className="avatar"
            onClick={() => navigate('settings')}
            aria-label="Your workspace settings"
          >
            JS
          </button>
        </div>
      </aside>
      <header className="topbar">
        <div className="brand-word">FORMA</div>
        <i className="header-divider" />
        <div className="breadcrumbs">
          <span>{state.workspace}</span>
          <ChevronDown size={11} />
          <span className="crumb-slash">/</span>
          <span className="crumb-current">{labels[view]}</span>
          {['chat', 'visual'].includes(view) && (
            <>
              <span className="crumb-slash">/</span>
              <span className="project-crumb">{state.project}</span>
            </>
          )}
        </div>
        <div className="header-actions">
          <span className={`save-status ${saveStatus}`} aria-live="polite">
            <motion.i
              animate={
                !reduced && saveStatus === 'saving'
                  ? { opacity: [0.35, 1, 0.35] }
                  : { opacity: 0.7 }
              }
              transition={
                reduced
                  ? { duration: 0 }
                  : { duration: 1, repeat: saveStatus === 'saving' ? Infinity : 0 }
              }
            />
            {saveStatus === 'saving'
              ? 'Saving changes…'
              : saveStatus === 'saved'
                ? 'All changes saved'
                : 'Session only'}
          </span>
          <SpringButton
            className="shortcut"
            aria-label="Open command menu"
            onClick={() => setCommand(true)}
          >
            ⌘ K
          </SpringButton>
          <button
            className="help-button icon-button"
            aria-label="Keyboard shortcuts"
            onClick={() => setHelp(true)}
          >
            <Keyboard size={16} />
          </button>
          <div className="workspace-menu" ref={workspaceRef}>
            <SpringButton
              className="workspace-trigger"
              aria-expanded={workspaceOpen}
              onClick={() => setWorkspaceOpen((v) => !v)}
            >
              Pro workspace <ChevronDown size={12} />
            </SpringButton>
            <AnimatePresence>
              {workspaceOpen && (
                <motion.div
                  className="popover workspace-popover"
                  initial={reduced ? false : { opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: reduced ? 0 : -4 }}
                  transition={reduced ? { duration: 0 } : mechanical}
                >
                  <div className="eyebrow">WORKSPACES</div>
                  {['Personal workspace', 'Design collective'].map((w) => (
                    <button
                      key={w}
                      onClick={() => {
                        patch({ workspace: w });
                        setWorkspaceOpen(false);
                      }}
                    >
                      {w}
                      {state.workspace === w && <Check size={13} />}
                    </button>
                  ))}
                  <span className="popover-note">Local prototype · one shared project</span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="main-content">
        {children}
      </main>
      <footer className="statusbar">
        <span>
          <i />
          ALL SYSTEMS READY<span className="status-separator">/</span>LOCAL PROTOTYPE
        </span>
        <span>
          FORMA STUDIO <span className="status-separator">/</span>
          <button onClick={() => setCommand(true)}>⌘ K &nbsp; Command menu</button>
        </span>
      </footer>
      <AnimatePresence>
        {toast && (
          <motion.div
            role="status"
            className="toast"
            initial={reduced ? false : { opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: reduced ? 0 : 8 }}
            transition={reduced ? { duration: 0 } : mechanical}
          >
            <CheckCheck size={16} />
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {command && (
          <Dialog key="command" onClose={closeCommand} label="Command menu">
            <div className="command-input">
              <Search size={18} />
              <input
                aria-label="Search commands"
                placeholder="Where would you like to create?"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && commandItems.length) {
                    navigate(commandItems[0].id);
                    closeCommand();
                  }
                }}
              />
              <button className="keycap" onClick={closeCommand}>
                Esc
              </button>
            </div>
            <div className="command-results">
              <span className="eyebrow">WORKSPACES</span>
              {commandItems.map(({ id, name, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => {
                    navigate(id);
                    closeCommand();
                  }}
                >
                  <Icon size={17} />
                  <span>{name}</span>
                  <ArrowRight size={14} />
                </button>
              ))}
              {!commandItems.length && (
                <div className="empty-command">
                  <p>Create from “{query}”</p>
                  {(['chat', 'image', 'video', 'audio'] as Mode[]).map((mode) => (
                    <button
                      key={mode}
                      onClick={() => {
                        handoff(mode, query);
                        closeCommand();
                      }}
                    >
                      {mode}
                      <ArrowRight size={14} />
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="command-footer">
              <Command size={12} /> One space. Every medium.
            </div>
          </Dialog>
        )}
        {help && (
          <Dialog key="help" onClose={() => setHelp(false)} label="Keyboard shortcuts">
            <div className="dialog-title">
              <h2>At your fingertips.</h2>
              <button
                className="icon-button"
                aria-label="Close shortcuts"
                onClick={() => setHelp(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="shortcut-list">
              <p>
                Command menu <kbd>⌘ / Ctrl K</kbd>
              </p>
              <p>
                Play / pause in studios <kbd>Space</kbd>
              </p>
              <p>
                Fine-adjust focused controls <kbd>← ↑ ↓ →</kbd>
              </p>
              <p>
                Adjust rotary dials <kbd>Drag / scroll</kbd>
              </p>
              <p>
                Close a popover <kbd>Esc</kbd>
              </p>
            </div>
          </Dialog>
        )}
      </AnimatePresence>
    </div>
  );
}
