import { useCallback, useEffect, useRef, useState } from 'react';
export function formatTime(seconds: number, frames = false) {
  const s = Math.max(0, seconds);
  const min = String(Math.floor(s / 60)).padStart(2, '0'),
    sec = String(Math.floor(s % 60)).padStart(2, '0');
  return `${min}:${sec}${frames ? `:${String(Math.floor((s % 1) * 24)).padStart(2, '0')}` : ''}`;
}
export function useTransport(duration: number, initialTime = 0) {
  const [time, setTime] = useState(Math.min(initialTime, duration));
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const timeRef = useRef(time);
  timeRef.current = time;
  useEffect(() => {
    setTime((t) => Math.min(t, duration));
  }, [duration]);
  useEffect(() => {
    if (!playing) return;
    let frame = 0,
      last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      const next = timeRef.current + dt;
      if (next >= duration) {
        if (loop) {
          timeRef.current = next % duration;
          setTime(timeRef.current);
        } else {
          timeRef.current = duration;
          setTime(duration);
          setPlaying(false);
          return;
        }
      } else {
        timeRef.current = next;
        setTime(next);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, duration, loop]);
  const seek = useCallback(
    (seconds: number) => {
      const next = Math.max(0, Math.min(duration, seconds));
      timeRef.current = next;
      setTime(next);
    },
    [duration],
  );
  const toggle = useCallback(() => {
    if (timeRef.current >= duration) {
      timeRef.current = 0;
      setTime(0);
    }
    setPlaying((p) => !p);
  }, [duration]);
  return { time, playing, setPlaying, loop, setLoop, seek, toggle, duration };
}
