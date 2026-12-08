import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import {
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValue,
  type HTMLMotionProps,
} from 'framer-motion';
const MotionPreferenceContext = createContext(false);
export function MotionPreferences({
  reduced,
  children,
}: {
  reduced: boolean;
  children: ReactNode;
}) {
  return (
    <MotionPreferenceContext.Provider value={reduced}>{children}</MotionPreferenceContext.Provider>
  );
}
export function useMotionPreference(): boolean {
  return useContext(MotionPreferenceContext);
}
export const mechanical = { type: 'spring' as const, stiffness: 420, damping: 32, mass: 0.8 };
export const reveal = { type: 'spring' as const, stiffness: 280, damping: 24 };
export function SpringButton({
  className = '',
  children,
  whileTap = { scale: 0.97 },
  whileHover,
  transition = mechanical,
  ...props
}: HTMLMotionProps<'button'>) {
  const reduced = useMotionPreference();
  return (
    <motion.button
      type="button"
      {...props}
      whileTap={reduced ? undefined : whileTap}
      whileHover={reduced ? undefined : whileHover}
      transition={reduced ? { duration: 0 } : transition}
      className={`spring-button ${className}`}
    >
      {children}
    </motion.button>
  );
}
export function SpotlightCard({
  children,
  className = '',
  amber = false,
  ...props
}: Omit<HTMLMotionProps<'div'>, 'children'> & { amber?: boolean; children?: ReactNode }) {
  const reduced = useMotionPreference();
  const x = useMotionValue(-300),
    y = useMotionValue(-300);
  const color = amber ? 'rgba(255,107,0,.4)' : 'rgba(226,232,240,.3)';
  const background = useMotionTemplate`radial-gradient(380px circle at ${x}px ${y}px, ${color}, transparent 70%)`;
  return (
    <motion.div
      {...props}
      whileTap={reduced ? undefined : props.whileTap}
      whileHover={reduced ? undefined : props.whileHover}
      transition={reduced ? { duration: 0 } : props.transition}
      className={`spotlight-card ${className}`}
      onPointerMove={(e) => {
        if (reduced) return;
        const r = e.currentTarget.getBoundingClientRect();
        x.set(e.clientX - r.left);
        y.set(e.clientY - r.top);
      }}
      onPointerLeave={() => {
        x.set(-300);
        y.set(-300);
      }}
    >
      <motion.div
        aria-hidden
        className="spotlight-border"
        style={{ background: reduced ? undefined : background }}
      />
      {children}
    </motion.div>
  );
}
export function Tooltip({ label, children }: { label: string; children: ReactNode }) {
  const reduced = useMotionPreference();
  const [show, setShow] = useState(false);
  return (
    <div
      className="tooltip-wrap"
      onMouseEnter={() => setShow(true)}
      onMouseLeave={() => setShow(false)}
      onFocus={() => setShow(true)}
      onBlur={() => setShow(false)}
    >
      {children}
      <AnimatePresence>
        {show && (
          <motion.span
            className="tooltip"
            role="tooltip"
            initial={reduced ? false : { opacity: 0, x: -5 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: reduced ? 0 : -3 }}
            transition={reduced ? { duration: 0 } : mechanical}
          >
            {label}
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  );
}
export function PrecisionSlider({
  label,
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  unit = '%',
  compact = false,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  compact?: boolean;
}) {
  const reduced = useMotionPreference();
  const id = useId();
  const [active, setActive] = useState(false);
  const p = ((value - min) / (max - min)) * 100;
  return (
    <div className={`precision-control ${compact ? 'compact' : ''} ${active ? 'is-active' : ''}`}>
      <div className="slider-label">
        <label htmlFor={id}>{label}</label>
        <output className="numeric" htmlFor={id}>
          {step < 1 ? value.toFixed(1) : value}
          {unit}
        </output>
      </div>
      <div className="slider-track" style={{ '--progress': `${p}%` } as CSSProperties}>
        <div className="slider-fill" />
        <motion.div
          className="slider-thumb"
          style={{ left: `${p}%` }}
          animate={{ scale: !reduced && active ? 1.2 : 1 }}
          transition={reduced ? { duration: 0 } : mechanical}
        />
        <input
          id={id}
          type="range"
          aria-label={label}
          aria-valuetext={`${value}${unit}`}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          onPointerDown={() => setActive(true)}
          onPointerUp={() => setActive(false)}
          onPointerCancel={() => setActive(false)}
          onBlur={() => setActive(false)}
        />
      </div>
    </div>
  );
}
function polar(r: number, a: number) {
  const angle = (a * Math.PI) / 180;
  return { x: 54 + r * Math.cos(angle), y: 54 + r * Math.sin(angle) };
}
export function RotaryDial({
  label,
  value,
  min,
  max,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  onChange: (n: number) => void;
}) {
  const reduced = useMotionPreference();
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ y: number; value: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const latest = useRef({ value, onChange });
  latest.current = { value, onChange };
  const uid = useId().replace(/:/g, '');
  const progress = (value - min) / (max - min),
    angle = 135 + progress * 270;
  const clamp = (n: number) => Math.round(Math.min(max, Math.max(min, n)));
  const pos = polar(46, angle),
    begin = polar(46, 135);
  useEffect(() => {
    const node = root.current;
    if (!node) return;
    const wheel = (e: WheelEvent) => {
      if (document.activeElement !== node) return;
      e.preventDefault();
      latest.current.onChange(
        Math.round(Math.min(max, Math.max(min, latest.current.value + (e.deltaY < 0 ? 1 : -1)))),
      );
    };
    node.addEventListener('wheel', wheel, { passive: false });
    return () => node.removeEventListener('wheel', wheel);
  }, [min, max]);
  return (
    <div className="rotary-control">
      <motion.div
        ref={root}
        className={`rotary-knob ${dragging ? 'dragging' : ''}`}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={`${value} ${unit}`}
        aria-orientation="vertical"
        title="Drag vertically or focus and scroll. Arrow keys adjust."
        whileTap={reduced ? undefined : { scale: 0.98 }}
        transition={reduced ? { duration: 0 } : undefined}
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.focus();
          e.currentTarget.setPointerCapture(e.pointerId);
          start.current = { y: e.clientY, value };
          setDragging(true);
        }}
        onPointerMove={(e) => {
          if (start.current)
            onChange(
              clamp(start.current.value + ((start.current.y - e.clientY) * (max - min)) / 160),
            );
        }}
        onPointerUp={() => {
          start.current = null;
          setDragging(false);
        }}
        onPointerCancel={() => {
          start.current = null;
          setDragging(false);
        }}
        onLostPointerCapture={() => {
          start.current = null;
          setDragging(false);
        }}
        onKeyDown={(e) => {
          const amount = e.shiftKey ? 10 : 1;
          if (['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'Home', 'End'].includes(e.key)) {
            e.preventDefault();
            onChange(
              e.key === 'Home'
                ? min
                : e.key === 'End'
                  ? max
                  : clamp(value + (['ArrowUp', 'ArrowRight'].includes(e.key) ? amount : -amount)),
            );
          }
        }}
      >
        <svg viewBox="0 0 108 108" aria-hidden>
          <defs>
            <radialGradient id={`dial-${uid}`} cx="35%" cy="22%">
              <stop stopColor="#3b3b43" />
              <stop offset="1" stopColor="#1b1b20" />
            </radialGradient>
            <linearGradient id={`rim-${uid}`} x2="1" y2="1">
              <stop stopColor="#71717d" />
              <stop offset=".4" stopColor="#303038" />
              <stop offset=".8" stopColor="#0e0e11" />
              <stop offset="1" stopColor="#414149" />
            </linearGradient>
          </defs>
          {Array.from({ length: 31 }, (_, i) => {
            const a = polar(51, 135 + i * 9),
              b = polar(i % 5 === 0 ? 46 : 48, 135 + i * 9);
            return (
              <path
                key={i}
                d={`M${a.x} ${a.y}L${b.x} ${b.y}`}
                stroke={i / 30 <= progress ? '#aa794f' : '#44444d'}
                strokeWidth="1"
              />
            );
          })}
          {progress > 0 && (
            <path
              d={`M${begin.x} ${begin.y} A46 46 0 ${progress > 2 / 3 ? 1 : 0} 1 ${pos.x} ${pos.y}`}
              fill="none"
              stroke="#FF6B00"
              strokeWidth="1.4"
              className="dial-arc"
            />
          )}
          <circle cx="54" cy="57" r="37" fill="#0008" />
          <circle cx="54" cy="54" r="37" fill={`url(#rim-${uid})`} />
          <circle cx="54" cy="54" r="35.5" fill={`url(#dial-${uid})`} />
          <circle cx="54" cy="54" r="30" fill="none" stroke="#ffffff06" />
          <motion.g
            animate={{ rotate: angle - 270 }}
            style={{ transformOrigin: '54px 54px' }}
            transition={reduced || dragging ? { duration: 0 } : mechanical}
          >
            <path d="M54 22v8" stroke="#E2E8F0" strokeWidth="2.3" strokeLinecap="round" />
          </motion.g>
          <circle cx="54" cy="54" r="2" fill="#17171b" />
        </svg>
      </motion.div>
      <span className="dial-label">{label}</span>
      <output className="dial-readout numeric">
        {value}
        <small>{unit}</small>
      </output>
    </div>
  );
}
export function ScanningState({ label = 'Rendering preview' }: { label?: string }) {
  const reduced = useMotionPreference();
  return (
    <div className="scanning-state" role="status">
      <div className="scan-track" aria-hidden>
        {reduced ? (
          <i style={{ width: '100%', background: '#ff6b001a' }} />
        ) : (
          <motion.i
            initial={{ x: '-100%' }}
            animate={{ x: '400%' }}
            transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
          />
        )}
      </div>
      <span>{label}</span>
    </div>
  );
}
export function FadeIn({
  children,
  delay = 0,
  className = '',
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const reduced = useMotionPreference();
  return (
    <motion.div
      className={className}
      initial={reduced ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduced ? { duration: 0 } : { ...reveal, delay }}
    >
      {children}
    </motion.div>
  );
}
