import { memo, useId, useMemo, useRef, type KeyboardEvent } from 'react';
import { formatTime } from '../lib/transport';
function amplitudes(count: number, seed: number, variant: string) {
  let state = seed * 98527;
  return Array.from({ length: count }, (_, i) => {
    state = (state * 1664525 + 1013904223) >>> 0;
    const r = state / 4294967296,
      t = i / (count - 1);
    let a =
      (0.2 + 0.8 * r) *
      (0.18 +
        0.45 * Math.sin(t * Math.PI * 3.7 + 0.3) ** 2 +
        0.28 * Math.sin(t * Math.PI * 8.2 + 1.8) ** 4);
    if (variant === 'vocals') a *= 0.38 + 0.62 * Math.sin(t * 26) ** 2;
    if (variant === 'synth') a = (0.32 + 0.5 * r) * (0.3 + 0.7 * Math.sin(t * 16 + 0.5) ** 2);
    if (variant === 'percussion') a = 0.08 + 0.88 * Math.exp(-(i % 18) / 3.5) * (0.4 + 0.6 * r);
    return Math.max(0.01, a * Math.min(1, t * 22, (1 - t) * 22));
  });
}
export const Waveform = memo(function Waveform({
  progress = 0,
  playing = false,
  seed = 79,
  variant = 'master',
  bars = 320,
  muted = false,
}: {
  progress?: number;
  playing?: boolean;
  seed?: number;
  variant?: string;
  bars?: number;
  muted?: boolean;
}) {
  const samples = useMemo(() => amplitudes(bars, seed, variant), [bars, seed, variant]);
  const uid = useId().replace(/:/g, '');
  const barsMarkup = useMemo(
    () =>
      samples.map((a, i) => (
        <path
          key={i}
          d={`M${((i + 0.5) * 1000) / bars} ${(100 - a * 94) / 2}v${a * 94}`}
          strokeWidth={Math.max(0.7, (1000 / bars) * 0.44)}
          strokeLinecap="round"
        />
      )),
    [samples, bars],
  );
  return (
    <svg
      className={`waveform-svg ${playing ? 'playing' : ''} ${muted ? 'muted' : ''}`}
      viewBox="0 0 1000 100"
      preserveAspectRatio="none"
      aria-hidden
    >
      <defs>
        <clipPath id={`played-${uid}`}>
          <rect x="0" y="0" width={progress * 1000} height="100" />
        </clipPath>
      </defs>
      <g className="wave-bars" stroke="currentColor">
        {barsMarkup}
      </g>
      <g className="wave-bars played-bars" stroke="#FF6B00" clipPath={`url(#played-${uid})`}>
        {barsMarkup}
      </g>
    </svg>
  );
});
export function ScrubSurface({
  children,
  time,
  duration,
  onSeek,
  label,
  className = '',
  badge = true,
}: {
  children: React.ReactNode;
  time: number;
  duration: number;
  onSeek: (time: number) => void;
  label: string;
  className?: string;
  badge?: boolean;
}) {
  const active = useRef(false);
  const seekAt = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onSeek(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * duration);
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) {
      e.preventDefault();
      onSeek(
        e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? duration
            : time + (['ArrowRight', 'PageUp'].includes(e.key) ? 1 : -1) * (e.shiftKey ? 5 : 0.5),
      );
    }
  };
  return (
    <div
      className={`scrub-surface ${className}`}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={duration}
      aria-valuenow={Number(time.toFixed(2))}
      aria-valuetext={`${formatTime(time)} of ${formatTime(duration)}`}
      onKeyDown={key}
      onDragStart={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.focus();
        e.currentTarget.setPointerCapture(e.pointerId);
        active.current = true;
        seekAt(e);
      }}
      onPointerMove={(e) => {
        if (active.current) seekAt(e);
      }}
      onPointerUp={() => {
        active.current = false;
      }}
      onPointerCancel={() => {
        active.current = false;
      }}
      onLostPointerCapture={() => {
        active.current = false;
      }}
    >
      {children}
      <div className="playhead" style={{ left: `${Math.min(99.85, (time / duration) * 100)}%` }}>
        {badge && (
          <span className="playhead-badge numeric">
            {formatTime(time)}.{Math.floor((time % 1) * 10)}
          </span>
        )}
      </div>
    </div>
  );
}
export function LevelMeter({
  playing,
  muted = false,
  index = 0,
}: {
  playing: boolean;
  muted?: boolean;
  index?: number;
}) {
  return (
    <span
      className={`level-meter ${playing && !muted ? 'playing' : ''} ${muted ? 'muted' : ''}`}
      aria-label={muted ? 'Muted' : playing ? 'Signal active' : 'Playback paused'}
    >
      {Array.from({ length: 12 }, (_, i) => (
        <i
          key={i}
          style={{ animationDelay: `${(i + index * 3) * -0.12}s`, height: `${7 + i * 0.65}px` }}
        />
      ))}
    </span>
  );
}
