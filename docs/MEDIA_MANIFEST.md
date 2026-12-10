# Media Manifest

> **Status 11 Dec 2026:** no stock photo or video is bundled. The build environment's network policy blocks images.unsplash.com, unsplash.com, images.pexels.com, assets.mixkit.co and coverr.co, so no candidate could be downloaded or its licence re-verified at download time. The site uses typographic media slots (`src/lib/media-slots.ts`) instead. Every slot lists its intended usage location below.

| Slot | Usage location | Intended subject | Status |
|---|---|---|---|
| `homeHero` | Homepage opening | Student food business at work | Fallback (typographic) |
| `homeStory` | Homepage seller band | Packing an order for pickup | Fallback |
| `sellerHero` | Become a Seller | Student entrepreneur preparing orders | Fallback |
| `aboutStory` | About UniHub | Campus life | Fallback |
| `campaignFood` | Food & Snacks category | Homemade baked goods (video preferred) | Fallback |
| `campaignBeauty` | Beauty & Nails category | Nail art appointment (video preferred) | Fallback |
| Founder portraits | About, Founders | Supplied originals (4:5 crops) | Local preview only until consent |


Every photo, video or graphic used in production must have a row here **before** it ships. No hotlinking: approved files are downloaded, checked, optimised and stored in our own storage under `public/media/` or the `public-media` bucket.

Status meanings: **Candidate** = found and licence read on the source page, not yet downloaded or approved. **Approved** = founder-approved, downloaded, stored locally, alt text written. **Rejected** = do not use.

## Licence terms checked (11 Dec 2026)

| Source | Terms page | Commercial web use | Attribution | Key restrictions |
|---|---|---|---|---|
| Unsplash (free images only) | https://unsplash.com/license | Yes, no permission needed | Not required (credit appreciated) | Can't compile images to build a similar or competing service. **Unsplash+ images are a separate paid licence — excluded.** |
| Pexels (photos & videos) | https://www.pexels.com/license/ | Yes | Not required | Identifiable people not shown in a bad light; no implied endorsement; no selling unaltered copies; no use as trademark/business name. |
| Coverr | https://coverr.co/license | Yes (websites, ads) | Not required for downloads | No re-uploading raw files to stock sites; library mixes real and **AI-generated** clips — **AI-labelled clips are excluded** under our "no AI imagery" rule. Sponsored Shutterstock/iStock results are not covered. |
| Mixkit | https://mixkit.co/license/ | Per item: "Stock Video Free" vs "Restricted" licence | Read per item | The index page lists licence types only; check each clip's licence before approval. |
| Pinterest | https://policy.pinterest.com/en/terms-of-service | **No reuse rights.** Pinners keep rights in their content; scraping is prohibited. | — | **Mood/inspiration only. Never download or publish Pinterest media.** |

Pinterest note: mood references were not collected in this session (Pinterest search requires a signed-in browser). Phase 1 task: founders build a private board around "editorial food photography natural light", "student small business packaging", "nail art close-up", "barber hands at work", "Malaysian campus street food" and share the link; it stays internal.

## Founder portraits (supplied by UniHub)

| File | Source | Rights | Processing | Status |
|---|---|---|---|---|
| `public/images/founders/original/founder-01.jpeg` | Founder assets package (UniHub_Founder_Assets.zip) | Supplied by the founders; written consent to publish to be recorded (L-05) | None — original kept byte-for-byte | Supplied |
| `public/images/founders/original/founder-02.png` | same | same | None | Supplied |
| `public/images/founders/original/founder-03.png` | same | same | None | Supplied |

SHA-256 of the originals (to prove they are unaltered):
```
316d9faacce4350020a88d32b7fd561f580c41d1e9ecb151c15a17ab8a1b6db1  founder-01.jpeg  1024×1280
82dbf229822499b0458cdc87218bd137addd2fd72c1a1a0009908de400fb8e0a  founder-02.png   843×1129
6631a8c5616a85f72823c8da4b8a49ec4e0ffacb93ee917faaf61ba4f6a096c7  founder-03.png   1254×1008
```
| `public/images/founders/portrait/founder-0N-portrait.{jpg,webp}` | Derived | same | Crop to 4:5 + resize to 800×1000 only. No retouching, colour change or background edits. | Ready for About page |

Founder-03's original is framed much tighter (head at the top edge, landscape) than founders 01–02. A wider original would give consistent proportions; cropping cannot recreate missing headroom and we will not generate it.

## Brand assets (created by UniHub)

| File | Status |
|---|---|
| `public/brand/unihub-mark.svg`, `public/favicon.svg`, `public/favicon.ico`, `public/brand/favicon-{16,32,48}.png`, `public/brand/apple-touch-icon.png` | Original work, Phase 0 draft |
| `public/brand/unihub-wordmark.svg` | Draft — text must be outlined before launch |

## Photography candidates (not downloaded)

All rows below showed "Free to use under the Unsplash License" (or "Download free", which is only shown for non-plus images) on the source page when found. Re-confirm on the page at download time and record the date.

| # | Category / use | Source URL | Creator | Licence | Notes | Status |
|---|---|---|---|---|---|---|
| P1 | Hair & Barber | https://unsplash.com/photos/a-man-getting-his-hair-cut-by-a-hair-stylist-PDDvMlScofU | Redd Francisco (@reddfrancisco) | Unsplash License | Published 2 Jan 2023 | Candidate |
| P2 | Hair & Barber | https://unsplash.com/photos/a-man-cutting-a-womans-hair-in-front-of-a-mirror-cUglfI6MW6Q | Hair Spies (@hairspies) | Unsplash License | Published 17 Oct 2021 | Candidate |
| P3 | Hair & Barber | https://unsplash.com/photos/a-man-getting-his-hair-cut-by-a-barber-ydd_DCROCTA | Hair Spies (@hairspies) | Unsplash License ("Download free") | | Candidate |
| P4 | Hair & Barber (monochrome editorial) | https://unsplash.com/photos/grayscale-photo-of-barber-trimming-mans-beard-I2qtMgu8IJA | Adam Sherez (@mr_sherez) | Unsplash License ("Download free") | Black and white suits the navy/ivory palette | Candidate |
| P5 | Beauty & Nails | https://unsplash.com/photos/person-doing-manicure-Xa8fX8bQCgs | To confirm on page | Unsplash License | Published 14 Mar 2016; backstage fashion-week context — check fit | Candidate |
| P6 | Beauty & Nails | https://unsplash.com/photos/persons-feet-and-hands-5OXE3KjDEfI | Billie (@billiebodybrand) | Unsplash License | Published 26 Jun 2018 | Candidate |
| P7 | Food & Snacks | https://unsplash.com/photos/a-white-plate-topped-with-meat-and-veggies-next-to-a-bowl-of-sauce-qCmoHnvA94o | K Azwan (@kazwann) | Unsplash License | Published 4 Oct 2023 | Candidate |
| P8 | Food & Snacks (Malaysia) | https://unsplash.com/photos/cooked-dishes-on-plates-zbE7u3TdL2o | Damia Mustafa (@batrisyiadamiaaa_) | Unsplash License ("free HD photo") | Kuala Terengganu | Candidate |
| P9 | Food & Snacks / small business (Malaysia) | https://unsplash.com/photos/man-in-red-t-shirt-cooking-food-fe6Fbc3nDYo | Esperanza Doronila (@edoronila) | Unsplash License | Published 6 Apr 2021; tagged Malaysia, local business | Candidate |
| P10 | Food & Snacks (Malaysia) | https://unsplash.com/photos/a-bowl-of-noodles-and-asparagus-on-a-table-K5r_kpfhLIM | To confirm on page | Unsplash License | Hokkien mee; published 26 Sep 2021 | Candidate |
| P11 | Handmade / Accessories | https://unsplash.com/photos/assortment-of-intricate-wooden-laser-cut-earrings-47h4o-KNVpk | Валентина Вехкалахти (@vvehkalahti) | Unsplash License | Published 21 Dec 2025 | Candidate |
| P12 | Handmade / Accessories | https://unsplash.com/photos/womans-wrist-adorned-with-two-beaded-bracelets-chxchUQDeQE | Sahil Kumar (@royalsnapstudio12) | Unsplash License | Published 9 Apr 2025 | Candidate |
| P13 | Campus life (Malaysia) | https://unsplash.com/photos/a-large-white-building-with-a-clock-on-the-top-of-it-QPejqBT8e4Q | Alicja Ziajowska (@alicja_photos) | Unsplash License ("free HD photo") | Shows University of Nottingham Malaysia — **only use where it can't read as a partnership claim**, or reject | Candidate (caution) |

### Rejected during research
| Source URL | Reason |
|---|---|
| https://unsplash.com/photos/a-close-up-of-a-bunch-of-beads-on-a-table-eKTpQ7vSB7A | Unsplash+ (paid licence) |
| https://unsplash.com/photos/top-view-close-up-of-nail-artist-and-female-foot-during-procedures-with-hand-instruments-and-gel-polish-0k-RjZZ8PaQ | Unsplash+ / Getty |
| https://unsplash.com/photos/a-womans-hand-with-silver-nails-and-a-ring-fyfv68S5338 | Page did not show a free licence — treat as Unsplash+ until confirmed |
| Getty, iStock, Adobe Stock, Envato, Storyblocks, Depositphotos results | Paid licences; out of budget scope unless founders approve |

## Video candidates

| # | Use | Source URL | Creator | Licence | Notes | Status |
|---|---|---|---|---|---|---|
| V1 | Food & Snacks campaign | https://mixkit.co/free-stock-video/mom-and-girl-baking-cookies-together-101170/ | Mixkit (confirm creator on page) | Mixkit Stock Video Free License (per page) | 11 s, 24 fps. Shows a child — **weak fit** for a student audience | Candidate (low fit) |

**Gap:** no Pexels or Coverr clip with a confirmed page URL, creator and licence was found in this session for the homepage, Become a Seller or About videos. Phase 1 task: shortlist 2–3 clips per placement (small-business packing, baking/food prep close-ups, nail or barber hands at work, Malaysian campus walkways), recording URL, creator, licence and download date here before use.

## Required fields for every approved row
Source URL · creator · licence name and URL · permitted usage notes · attribution text (if any) · local filename · dimensions/duration · file size after optimisation · alt text or caption · approved by · approval date.
