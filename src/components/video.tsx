'use client';
import { useEffect, useRef, useState } from 'react';

/**
 * Muted inline video with a visible play/pause control. Never autoplays when the user prefers reduced
 * motion or has Save-Data on; never plays sound automatically. Lazy: the source loads only near view.
 */
export function VideoPlayer({ src, poster, label, className = '' }: { src: { mp4?: string; webm?: string }; poster: string; label: string; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [load, setLoad] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        setLoad(true);
        if (!reduce && !saveData) el.play().then(() => setPlaying(true)).catch(() => {});
      } else if (!el.paused) { el.pause(); setPlaying(false); }
    }, { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const toggle = () => {
    const el = ref.current; if (!el) return;
    if (el.paused) { setLoad(true); el.play().then(() => setPlaying(true)).catch(() => {}); } else { el.pause(); setPlaying(false); }
  };
  return (
    <div className={`relative overflow-hidden bg-navy ${className}`}>
      <video ref={ref} muted playsInline loop preload="none" poster={poster} aria-label={label} className="h-full w-full object-cover">
        {load && src.webm && <source src={src.webm} type="video/webm" />}
        {load && src.mp4 && <source src={src.mp4} type="video/mp4" />}
      </video>
      <button type="button" onClick={toggle} className="btn btn-light btn-sm absolute bottom-3 left-3" aria-pressed={playing}>
        {playing ? 'Pause video' : 'Play video'}
      </button>
    </div>
  );
}
