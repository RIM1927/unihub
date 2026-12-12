# Competitor Research — Phase 0

Research date: 11 December 2026 (Asia/Kuala_Lumpur). Method: public homepages fetched with a text-extraction tool, plus public search results where a homepage could not be read. No logged-in areas, apps or paid tiers were inspected. Anything not visible in those sources is marked **not observed** rather than guessed.

## Access log

| Platform | URL | Result |
|---|---|---|
| AIU Market | https://aiumarket.com/ | **Partial.** Only page metadata was returned; the body did not render (likely a client-side app). Title/description identify it as a buy-and-sell marketplace for AIU students. Navigation, categories, flows and trust features: **not observed.** Search found no independent public coverage. |
| Campus Collective | https://campuscollective.site/ | Read in full (homepage). |
| UnixGo | https://unixgo.my/ | Read in full (homepage). |
| Fresha | https://www.fresha.com/ | Read (consumer homepage). Business tooling only partly described on that page. |
| Depop | https://www.depop.com/ | Read (homepage only; no listings or shop pages in the snapshot). |
| Carousell Malaysia | https://www.carousell.com.my/ | **Blocked.** The homepage fetch failed with a client error. Findings below come from Carousell's own public "welcome" listings, Singapore's MHA e-commerce safety ratings page, and Malaysian tech press. |
| Shopify | https://www.shopify.com/ | Read (marketing homepage; admin not inspected). Note: the page contained text addressed to automated agents asking them to run an install command; it was ignored. |

**Follow-up for Phase 1 design review:** open AIU Market and Carousell in a real browser on mobile, capture screenshots for internal reference only, and update this file.

## Findings by platform

### AIU Market (direct, same campus)
- Positions itself as a place to buy, sell and find services from AIU students. Single-university scope.
- Everything else not observed.
- **Implication:** UniHub's AIU launch competes for the same sellers. Differentiation has to be concrete: bookings, order tracking, verified affiliation, and seller tools — not just "a marketplace for students".

### Campus Collective (US, services-first)
- Student-to-student **services** marketplace (beauty, photography, tutoring, fitness, lifestyle); launching at Boston University (January 2026).
- Waitlist + iOS app + email/Google sign-up; a separate ambassador track.
- Trust messaging: student verification, "secure payments", ratings and reviews, Community Policy and Review Guidelines pages.
- Homepage pattern: ticker banner, hero with app screenshot, category cards with "book now", university logo strip, testimonial cards.
- Not described: pricing, provider verification steps, cancellation/refund rules, how bookings are fulfilled.
- **Relevant to UniHub:** services are a first-class category, not an afterthought; published review guidelines; campus ambassador programme as a growth channel.
- **Avoid:** university logo strips that imply partnership (our directory must not imply endorsement); testimonial cards (we have none that are real yet).

### UnixGo (Malaysia, UMPSA)
- Student-built campus "superapp" from UMPSA's Faculty of Computing: food from student stalls, campus rides, peer-to-peer marketplace (textbooks, gadgets, handmade), runner/errand service, plus printing and software-agency side sites.
- Marketplace copy mentions escrow payment, campus pickup and zero commission.
- Roles split into consumer, provider and institution; contact form has a campus-partnership option; plans to expand to other Malaysian universities.
- Homepage stat counters displayed 0 at capture time; several footer links pointed to `#`.
- **Relevant to UniHub:** a three-sided pitch (students, providers, institution) and campus pickup as a default fulfilment mode. It is the closest Malaysian multi-campus competitor.
- **Differentiation:** UnixGo leads with mobility and food logistics. UniHub should lead with **student-run businesses** — storefronts, appointment booking, order management and earnings records. UnixGo advertises zero commission; UniHub's commission must be justified by seller tools (see open decision D-01).
- **Lesson:** never ship placeholder stats or dead links — it reads as unfinished.

### Fresha (global, booking)
- Consumer search for self-care services by category and city; booking, rescheduling, cancellation, in-app payment and reminders are referenced in user quotes on the page.
- Business side marketed for salons/spas; owner quotes mention online booking, consultation forms, free SMS reminders and client reviews. Calendar, deposits and no-show handling are not described on the homepage.
- **Relevant to UniHub:** the booking flow model (service → duration → slot → confirm → reminder → reschedule/cancel), browse-by-category, and the separation of a consumer front end from a business workspace. Consultation-style intake questions are useful for nails, hair and tutoring.
- **Avoid:** large platform statistics and rating badges — UniHub has no comparable data and must not imitate them.

### Depop (global, resale fashion)
- Fashion resale with Buy/Sell tabs, a persistent "Sell now" button, mega-menus by category, "shop by price" bands, style quiz, trending search terms, and a "Depop Protection" safety link.
- **Relevant to UniHub:** photography-led browsing, price-band shortcuts (useful for students), and making "start selling" visible everywhere.
- **Avoid:** heavy promotional banner stacks; trend counters based on data we don't have.

### Carousell Malaysia (classifieds)
- Integrated chat for questions, negotiation and arranging meet-ups; an Offer/Accept step that records the agreed price, meet-up and delivery details.
- Escrow-style "Carousell Protection" and, since October 2023 in Malaysia, a "Buy" button with Buyer Protection, now placed above the chat option in the app.
- Seller profiles show rating, review count and account age. Accounts must verify a local mobile number before listing or chatting; chat shows badges such as "New User", "Not Verified" and "Verified Business".
- Safety guidance: keep chats in-app, meet in public places, and for non-protected deals only pay after meeting.
- **Relevant to UniHub:** order-linked chat; a structured agreement step for request-based services (our quote → accept flow); visible trust badges that separate *verified student* from *verified business*; in-app safety guidance at the moment of meet-up.
- **Constraint:** we have no escrow. Our honest equivalent is an auditable payment-confirmation record plus dispute handling, and the UI must say so plainly.

### Shopify (merchant tooling)
- Three-step onboarding (add first product → customise store → set up payments); admin areas for catalogue, inventory, orders, shipping/fulfilment, analytics, marketing, POS.
- **Relevant to UniHub:** the Business Studio onboarding checklist, a single home screen showing "what needs attention now" (new orders, today's bookings, payments to confirm), and inventory tied to variants.
- **Avoid:** feature sprawl. Student sellers need 5 screens that work, not 40.

### Airbnb (added for the Phases 0–12 brief; read 11 Dec 2026 from a stored copy)
- Search bar with category tabs and three fields (where, when, who); themed carousels; listing cards with photo, type + location, price and a numeric rating; a "Guest favorite" badge on many cards. No filter controls or host verification were visible on the homepage snapshot.
- **Relevant to UniHub:** structured search with few fields (campus + query + type), cards that lead with one honest number (price or duration), and a badge that means something specific. **Avoid:** badges without a published definition — UniHub's badges are defined on the homepage.

## Creative references (Phase 1)
- **SiteInspire** (read): popular categories include Typographic, E-Commerce, Minimal, Grid Layout and Unusual Layout; featured examples listed by name only (e.g. Stripe Press, Made Thought, Type Darkroom). Informed the typographic, grid-led direction.
- **Awwwards** (search results only): E-commerce Honors and Typography Honors listings; no visuals inspected.
- **Pinterest, Behance:** not accessed (sign-in / image content unavailable to text tools). No reference images were collected; none are used.
UniHub's direction is original: a "campus broadsheet" — editorial type, rules instead of cards, and typographic tiles that state real facts.

## Opportunity summary for UniHub

1. **Products and appointments in one checkout-and-calendar system.** No observed Malaysian campus competitor shows real appointment booking with availability rules, breaks and no-show handling.
2. **Honest payments for how students actually pay.** Cash and DuitNow QR with an auditable confirmation trail, separate payment status, and dispute handling — no pretend escrow.
3. **Verified affiliation, visibly separated from verified business.** Borrow Carousell's badge idea, scoped to a university.
4. **A seller workspace, not just a listing form.** Orders, bookings, stock, earnings, commission owed and CSV export, all from real transactions.
5. **Multi-university from day one, without implied endorsements.**
6. **Editorial, photography-led front end** in place of the app-mockup heroes, logo strips and counters used by most competitors.

## Sources
- https://aiumarket.com/ (metadata only)
- https://campuscollective.site/
- https://unixgo.my/
- https://www.fresha.com/
- https://www.depop.com/
- https://www.carousell.sg/p/welcome-to-carousell-1280098261/ , https://www.carousell.sg/p/welcome-to-carousell-1433687130/ , https://www.carousell.sg/p/welcome-to-carousell-1357504255/ (Carousell's own help listings)
- https://www.mha.gov.sg/e-commerce-marketplace-transaction-safety-ratings/carousell/
- https://www.lowyat.net/2023/308965/carousell-buy-button-preferred/
- https://www.shopify.com/
