// Editorial media placements. Each slot shows a licensed image/video once a file is placed in
// public/media/ AND its row is recorded in docs/MEDIA_MANIFEST.md. Until then the typographic
// fallback (kicker + words) renders — an intentional design element, not a fake photo.
//
// Phase-time blocker: this build environment could not reach Unsplash, Pexels, Mixkit or Coverr,
// so no stock files are bundled. See docs/KNOWN_LIMITATIONS.md.
export interface MediaSlot {
  alt: string;
  kicker: string;
  words: string;
  tone?: 'navy' | 'steel';
  image?: string;                                   // e.g. '/media/home-hero.webp'
  video?: { src: { mp4?: string; webm?: string }; poster: string };
}

export const MEDIA_SLOTS = {
  homeHero: { alt: 'Student-run food business at work', kicker: 'Thursday 8 p.m. · Block C', words: 'Brownies, fades, gel sets, calculus.', tone: 'navy' },
  homeStory: { alt: 'Packing an order for campus pickup', kicker: 'Made on campus', words: 'Every order here is a student’s business.', tone: 'steel' },
  sellerHero: { alt: 'Student entrepreneur preparing orders', kicker: 'Business Studio', words: 'Orders, bookings and earnings in one place.', tone: 'navy' },
  aboutStory: { alt: 'Campus life', kicker: 'Why UniHub', words: 'Out of the group chat.', tone: 'steel' },
  campaignFood: { alt: 'Homemade baked goods', kicker: 'Food & Snacks', words: 'Baked tonight, collected tomorrow.', tone: 'navy' },
  campaignBeauty: { alt: 'Nail art appointment', kicker: 'Beauty & Nails', words: 'Book the slot, skip the DMs.', tone: 'steel' },
} satisfies Record<string, MediaSlot>;
