import type { ReactNode } from 'react';
import { MEDIA_SLOTS, type MediaSlot } from '@/lib/media-slots';
import { VideoPlayer } from './video';

/** Image served through /media/[id] (access-checked for private media). */
export function MediaImage({ id, alt, className = '', sizes }: { id: string; alt: string; className?: string; sizes?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/media/${id}`} alt={alt} loading="lazy" decoding="async" className={className} sizes={sizes} />;
}

/**
 * Editorial media slot. Renders the licensed asset configured in src/lib/media-slots.ts when its file
 * exists; otherwise renders an honest typographic plate. No stock photo is shown unless its licence is
 * recorded in docs/MEDIA_MANIFEST.md.
 */
export function Slot({ name, className = '', children }: { name: keyof typeof MEDIA_SLOTS; className?: string; children?: ReactNode }) {
  const slot: MediaSlot = MEDIA_SLOTS[name];
  if (slot.video) {
    return <VideoPlayer src={slot.video.src} poster={slot.video.poster} label={slot.alt} className={className} />;
  }
  if (slot.image) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={slot.image} alt={slot.alt} className={`h-full w-full object-cover ${className}`} loading="lazy" />;
  }
  return (
    <div className={`plate ${slot.tone === 'navy' ? 'plate-navy' : ''} ${className}`} role="img" aria-label={slot.alt}>
      {children ?? (
        <>
          <span className="eyebrow p-5 !text-current opacity-80">{slot.kicker}</span>
          <span className="p-5 font-display text-[clamp(1.75rem,1rem+3vw,3.5rem)] font-semibold leading-[0.95] tracking-[-0.03em]">{slot.words}</span>
        </>
      )}
    </div>
  );
}
