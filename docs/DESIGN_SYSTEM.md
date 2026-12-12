# UniHub Design System

Status: Phase 0 direction. Tokens live in `design/tokens.css`. Brand files live in `public/brand/`.

## 1. Direction: "campus broadsheet"

UniHub should feel like a well-edited student newspaper that also happens to be a shop: confident type, real photographs of real work, generous but deliberate whitespace, thin rules instead of boxes. Public storytelling pages (Home, About, Become a Seller, category campaigns) are editorial. Marketplace, Business Studio and Admin are calm, dense and utilitarian — **usability beats decoration there**.

Three ideas carry the identity:
1. **Type does the heavy lifting.** Large Space Grotesk headlines with tight tracking, set against Manrope body copy. Headlines may break the grid (hang into the margin, span unequal columns).
2. **Photography is the colour.** The palette is near-monochrome navy/ivory, so product and service photos supply warmth. Never tint photos blue; never put gradients over them.
3. **Rules, not cards.** Sections are divided by 1px steel rules and column structure. Cards appear only where an object is clickable (a listing, a booking), with 4px maximum radius and no drop shadow at rest.

### Explicitly avoided
Glassmorphism, gradient backgrounds, cobalt/bright blue, purple, pastel palettes, pill-shaped everything, oversized empty heroes, repetitive bento grids, decorative icon rows, emoji branding, fake statistics, fake testimonials, AI-generated people or illustrations, repeated stock photos, and template SaaS layouts (centred hero + three feature cards + logo strip + pricing table).

## 2. Colour

| Token | Hex | Use |
|---|---|---|
| `--uh-navy` | #101D42 | Brand, primary buttons, headlines on light, footer and dark editorial bands |
| `--uh-steel` | #DCE5F0 | Quiet surfaces, dividers, selected rows, text on navy |
| `--uh-ivory` | #F8F7F4 | Page background |
| `--uh-white` | #FFFFFF | Inputs, listing cards, dashboard panels |
| `--uh-ink` | #171717 | Body text |
| `--uh-muted` | #5B6478 | Secondary text |
| `--uh-border-strong` | #727C93 | Borders of inputs and controls |
| `--uh-success / warning / danger` | #1F6B3A / #8A5A00 / #B42318 | Status text and icons (always with a word) |

### Measured contrast (WCAG 2.2, computed 11 Dec 2026)

| Pair | Ratio | Allowed for |
|---|---|---|
| Ink on ivory | 16.73 | All text |
| Ink on white | 17.93 | All text |
| Navy on ivory | 15.36 | All text |
| White on navy | 16.45 | All text |
| Ivory on navy | 15.36 | All text |
| Steel on navy | 12.93 | All text |
| Ink on steel | 14.09 | All text |
| Muted on ivory / white | 5.54 / 5.93 | Body-size secondary text |
| Border-strong on ivory / white / steel | 3.90 / 4.18 / 3.29 | Control boundaries (≥3:1) |
| Steel on ivory / white | 1.19 / 1.27 | **Decoration only** — never text, never a control's only boundary |
| Danger / success / warning on ivory | 6.14 / 6.08 / 5.53 | Status text |

## 3. Typography

- **Display & headings:** Space Grotesk 500–700, tracking −0.02em, leading 1.1.
- **Body & interface:** Manrope 400–700, 16px base, leading 1.6; tables and dashboards 14px.
- **Labels/eyebrows:** Manrope 600, 13px, uppercase, tracking 0.06em, muted colour.
- **Numerals:** Manrope with `font-variant-numeric: tabular-nums` for prices, totals and tables.
- **Prices:** always `RM` prefix, two decimals: `RM 12.50`. Formatting is done from integer sen by one shared function.
- Fonts are self-hosted through `next/font` (no runtime Google Fonts request). Both are licensed under the SIL Open Font License; confirm at implementation.

## 4. Layout and spacing
- 4px base scale (`--uh-space-*`). Section rhythm on editorial pages: 96–128px desktop, 64px mobile.
- 12-column grid, max 1280px, fluid gutter. Editorial compositions use **asymmetric splits** (7/5, 8/4, 5/7) and offset images; marketplace pages use regular 2/3/4-column listing grids.
- Reading width max 672px for long text.
- Breakpoints: 640, 768, 1024, 1280. Design mobile first; Business Studio is fully usable at 375px wide.

## 5. Shape, borders, elevation
- Radius 2px for inputs/buttons/tags, 4px for cards and dialogs. Nothing fully rounded except avatars.
- Status tags are rectangular (2px radius) with a leading glyph and a word — not pills.
- One shadow token, for overlays (menus, dialogs, toasts) only.

## 6. Brand mark
- `public/brand/unihub-mark.svg` — a **U and H sharing one stem**: the U's bowl rises into the left side of an H, read as "Uni" flowing into "Hub". Ivory on navy; the H's right stem in steel adds depth without a gradient. Square, 3/32 corner radius.
- `public/brand/unihub-wordmark.svg` — mark + "UniHub" in Space Grotesk (Uni 600, Hub 700). **Draft:** before launch, outline the text to paths and kern by eye.
- Favicons: `public/favicon.svg`, `public/favicon.ico` (16/32/48), `public/brand/apple-touch-icon.png` (180).
- Clear space = height of the mark's crossbar ×2. Minimum size 16px (mark), 96px wide (wordmark). Never recolour outside navy/ivory/white/steel.

## 7. Components (Phase 1 build list)
Button (primary navy, secondary outline, quiet text, danger) · Input / Select / Textarea / Checkbox / Radio / Switch with visible labels and error text · Price · Status tag · Listing card (photo 4:5 or 1:1, title, seller, price, rating, campus) · Service slot picker · Cart line · Order timeline · Data table with sort/filter/empty/loading states · Dialog · Toast · Tabs · Pagination · Empty state (text + action, no illustration) · Skeletons · Media (image with focal point, video with poster and controls).

Every major workflow ships with loading, empty, success and error states.

## 8. Page patterns
- **Home:** text-led opening (headline, one sentence, campus selector, two actions) beside a single real photograph or short muted video — not a full-bleed empty hero. Then: category index set as a typographic list with small photos; "how it works" as a numbered three-column broadsheet strip; a seller story band on navy; Become a Seller invitation. No counters, no testimonials until real.
- **Marketplace:** filter column (desktop) / filter sheet (mobile), results grid, sort, active filter chips (squared), pagination.
- **Listing detail:** gallery left, purchase panel right (sticky on desktop), seller block with badges, reviews, related.
- **Business Studio:** left navigation; home shows "Needs attention" (orders to accept, bookings today, payments to confirm, commission due), then plain charts.
- **About / Founders:** editorial; founder portraits at identical 4:5 size in a 3-column row, name/position/bio below each. Hidden until founder content is confirmed.

## 9. Imagery
- Real photographs of the categories UniHub serves, natural light, hands-at-work and product close-ups over posed groups. No "smiling students with laptops".
- Every production asset must be listed in `docs/MEDIA_MANIFEST.md` with source, creator, licence and local filename, and stored in our own storage — no hotlinking.
- Founder portraits: supplied originals only; crop and resize only; no retouching, background replacement or face edits.

## 10. Motion
- Only for feedback (button press, toast), orientation (sheet slide, tab change) or a single storytelling moment. 120–320ms, `--uh-ease`.
- `prefers-reduced-motion: reduce` → durations zero, no parallax, videos do not autoplay.
- Videos: muted, `playsinline`, poster image, visible play/pause control, no autoplay with sound, no autoplay on reduced-motion or `Save-Data`, lazy-loaded below the fold.

## 11. Accessibility (target WCAG 2.2 AA)
Semantic landmarks and headings; skip link; visible focus ring (`--uh-focus-ring`) on every interactive element; minimum target 24×24 CSS px (44×44 for primary mobile actions); labels on every input; errors announced and linked with `aria-describedby`; colour never the only signal; alt text describes the product or service shown; keyboard-operable slot picker and dialogs with focus trapping; respects zoom to 200% without loss.

## 12. Voice
Plain, warm, specific. "Your order is ready at Block C lobby" not "Your order status has been updated." Name money and time precisely. Never promise protection we don't provide.
