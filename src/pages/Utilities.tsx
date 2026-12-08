import { useState } from 'react';
import { AudioLines, ArrowUpRight, Check, Download, Image, Search, Video, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useStudio, MEDIA, downloadJson, type Asset } from '../lib/studio';
import {
  FadeIn,
  mechanical,
  SpotlightCard,
  SpringButton,
  useMotionPreference,
} from '../components/motion';
import { Dialog } from '../components/PersistentShell';
import { Waveform } from '../components/Waveform';
import './utilities.css';
const references: Asset[] = [
  {
    id: 'ref-image',
    kind: 'image',
    title: 'The art of stillness',
    prompt: 'Sculptural concrete, natural light, 35mm. A quiet architectural study.',
    image: MEDIA.architecture,
    created: '',
  },
  {
    id: 'ref-video',
    kind: 'video',
    title: 'Where the wind goes',
    prompt: 'A cinematic drift over warm desert dunes. Deliberate movement and afternoon light.',
    image: MEDIA.dunes,
    created: '',
  },
  {
    id: 'ref-audio',
    kind: 'audio',
    title: 'Soft machines',
    prompt: 'A warm analog pulse. Intimate vocals, minimal percussion, and room to breathe.',
    image: MEDIA.architecture,
    created: '',
  },
];
export function Assets() {
  const { state, handoff, patch, notify } = useStudio();
  const [filter, setFilter] = useState('All');
  const [query, setQuery] = useState('');
  const [pendingRemove, setPendingRemove] = useState<string | null>(null);
  const all = [...state.assets, ...references];
  const items = all.filter(
    (a) =>
      (filter === 'All' || a.kind === filter.toLowerCase()) &&
      `${a.title} ${a.prompt}`.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <div className="utilities-page">
      <FadeIn>
        <div className="utility-heading">
          <div>
            <span className="eyebrow">YOUR CREATIVE LIBRARY</span>
            <h1>Everything, in its place.</h1>
            <p>Directions worth keeping. Ready for what comes next.</p>
          </div>
          <SpringButton
            className="btn"
            onClick={() => {
              downloadJson('forma-asset-library.json', state.assets);
              notify('Asset metadata exported as JSON.');
            }}
          >
            <Download size={14} />
            Export library
          </SpringButton>
        </div>
        <div className="library-tools">
          <div className="library-filters">
            {['All', 'Image', 'Video', 'Audio'].map((f) => (
              <SpringButton
                key={f}
                className={`pill ${filter === f ? 'active' : ''}`}
                onClick={() => setFilter(f)}
              >
                {f}
              </SpringButton>
            ))}
          </div>
          <div className="library-search">
            <Search size={14} />
            <input
              aria-label="Search assets"
              placeholder="Search your library"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>
        <div className="library-grid">
          {items.map((asset, i) => {
            const Icon =
              asset.kind === 'audio' ? AudioLines : asset.kind === 'video' ? Video : Image;
            return (
              <FadeIn delay={Math.min(i * 0.035, 0.2)} key={asset.id}>
                <SpotlightCard className="library-card">
                  <button
                    className="library-card-open"
                    aria-label={`Open ${asset.title}`}
                    onClick={() => handoff(asset.kind, asset.prompt, asset.image)}
                  >
                    <div className={`library-art ${asset.kind === 'audio' ? 'audio-art' : ''}`}>
                      {asset.kind === 'audio' ? (
                        <>
                          <span>
                            Form follows
                            <br />
                            feeling.
                          </span>
                          <Waveform progress={0.5} seed={42} />
                        </>
                      ) : (
                        <img src={asset.image} className="photo" alt={asset.title} />
                      )}
                      <span className="media-tag">
                        <Icon size={11} />
                        {asset.kind}
                      </span>
                      <span className="library-open-icon">
                        <ArrowUpRight size={17} />
                      </span>
                    </div>
                    <div className="library-card-body">
                      <h2>{asset.title}</h2>
                      <p>{asset.prompt}</p>
                      <span className="eyebrow">
                        {asset.created ? 'PROTOTYPE TAKE' : 'CURATED REFERENCE'}
                      </span>
                    </div>
                  </button>
                  {asset.created && (
                    <button
                      className="library-remove icon-button"
                      aria-label={`Remove ${asset.title}`}
                      onClick={() => setPendingRemove(asset.id)}
                    >
                      <X size={12} />
                    </button>
                  )}
                </SpotlightCard>
              </FadeIn>
            );
          })}
        </div>
        {!items.length && (
          <div className="empty-library">
            <Search size={25} />
            <h2>No matching directions.</h2>
            <p>Try another search or create a new take in a studio.</p>
            <SpringButton
              className="btn"
              onClick={() => {
                setQuery('');
                setFilter('All');
              }}
            >
              Clear filters
            </SpringButton>
          </div>
        )}
      </FadeIn>
      <AnimatePresence>
        {pendingRemove && (
          <Dialog
            role="alertdialog"
            label="Remove local asset"
            onClose={() => setPendingRemove(null)}
          >
            <div className="remove-confirm">
              <p>Remove this take from your local library?</p>
              <div className="remove-confirm-actions">
                <SpringButton className="btn" onClick={() => setPendingRemove(null)}>
                  Keep
                </SpringButton>
                <SpringButton
                  className="btn silver"
                  onClick={() => {
                    patch((s) => ({ assets: s.assets.filter((a) => a.id !== pendingRemove) }));
                    setPendingRemove(null);
                    notify('Take removed from the local library.');
                  }}
                >
                  Remove
                </SpringButton>
              </div>
            </div>
          </Dialog>
        )}
      </AnimatePresence>
    </div>
  );
}
export function Settings() {
  const reduced = useMotionPreference();
  const { state, patch, saveStatus, notify } = useStudio();
  return (
    <div className="utilities-page settings-page">
      <FadeIn>
        <div className="utility-heading">
          <div>
            <span className="eyebrow">MAKE IT YOURS</span>
            <h1>Your workspace. Your rhythm.</h1>
            <p>A few considered settings for a quieter creative process.</p>
          </div>
        </div>
        <SpotlightCard className="settings-card">
          <div className="settings-section-heading">
            <h2>Workspace</h2>
            <span className="pill">Pro</span>
          </div>
          <label className="setting-field">
            Workspace name
            <input
              aria-label="Workspace name"
              value={state.workspace}
              maxLength={40}
              onChange={(e) => patch({ workspace: e.target.value })}
              onBlur={() => {
                if (!state.workspace.trim()) patch({ workspace: 'Personal workspace' });
              }}
            />
          </label>
          <label className="setting-field">
            Project name
            <input
              aria-label="Project name"
              value={state.project}
              maxLength={60}
              onChange={(e) => patch({ project: e.target.value })}
              onBlur={() => {
                if (!state.project.trim()) patch({ project: 'Still House' });
              }}
            />
          </label>
        </SpotlightCard>
        <SpotlightCard className="settings-card">
          <div className="settings-section-heading">
            <h2>Appearance & movement</h2>
          </div>
          <div className="setting-row">
            <div>
              <h3>Precision Dark</h3>
              <p>Matte surfaces. Signal amber. Always dark.</p>
            </div>
            <span className="theme-swatch">
              <i />
              <Check size={13} />
            </span>
          </div>
          <div className="setting-row">
            <div>
              <h3>Reduce motion</h3>
              <p>Minimize animation. System preferences are always respected.</p>
            </div>
            <button
              className={`toggle-switch ${state.reduceMotion ? 'on' : ''}`}
              role="switch"
              aria-label="Reduce motion"
              aria-checked={state.reduceMotion}
              onClick={() => patch({ reduceMotion: !state.reduceMotion })}
            >
              <motion.span
                animate={{ x: state.reduceMotion ? 16 : 0 }}
                transition={reduced ? { duration: 0 } : mechanical}
              />
            </button>
          </div>
        </SpotlightCard>
        <SpotlightCard className="settings-card">
          <div className="settings-section-heading">
            <h2>Data & prototype</h2>
            <span className="pill">
              {saveStatus === 'unavailable' ? 'Session only' : 'Saved on this device'}
            </span>
          </div>
          <p className="prototype-note">
            This frontend prototype simulates generation, conversation, and playback. No prompts or
            files are sent to an AI service. Images are curated photographic references. Playback is
            visual; it does not produce audible sound.
          </p>
          <p className="prototype-note">
            Project settings, messages, and take metadata are saved in this browser. Attached file
            content stays in the current session.
          </p>
          <SpringButton
            className="btn"
            onClick={() => {
              downloadJson('forma-workspace.json', {
                version: 1,
                ...state,
                messages: state.messages.map((m) => ({
                  ...m,
                  attachments: m.attachments?.map((a) => ({ name: a.name })),
                })),
              });
              notify('Workspace exported as JSON.');
            }}
          >
            <Download size={14} />
            Export workspace
          </SpringButton>
        </SpotlightCard>
      </FadeIn>
    </div>
  );
}
