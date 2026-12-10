# UniHub Master Prompt and Phase 0 Brief (as supplied)

Authoritative project specification, copied from the supplied file. Only whitespace was normalised (trailing spaces and repeated blank lines removed). Do not edit; record changes in docs/PRODUCT_REQUIREMENTS.md and docs/OPEN_DECISIONS.md.

```text
UNIHUB — MASTER PRODUCT & ENGINEERING PROMPT
1. Your role
Act as a senior software architect, full-stack engineer, UI/UX designer, product manager, database engineer, security engineer and quality assurance lead.

Your mission is to design, develop, test and document UniHub from scratch as a commercially credible, production-oriented campus marketplace for Malaysian universities.

Do not build a generic student assignment, static prototype or superficial frontend demonstration.

Build a functional, scalable, maintainable product with a distinctive visual identity.

2. Product identity
Product name: UniHub

Tagline: Big ideas. Right on campus.

Product description: A platform that connects student entrepreneurs with students looking for services within their campus community.

Mission: Empower student entrepreneurs by making campus commerce more accessible, organized, trustworthy and convenient.

Vision: Become a leading student-powered marketplace connecting university communities across Malaysia.

Target audience:

University students.

Student entrepreneurs.

Student-owned businesses.

Freelancers and service providers.

Campus delivery providers.

University community administrators.

The platform must support both physical products and appointment-based services.

3. Problem statement
Student businesses currently depend heavily on WhatsApp groups, Instagram stories, personal messages and informal payment arrangements.

This creates fragmented communication, lost contact information, inconsistent pricing, scheduling conflicts, limited business visibility, payment disputes and inefficient order management.

UniHub must centralize discovery, communication, ordering, appointments, payment records and business management into one trusted campus platform.

4. Competitive research
Study the following real platforms before implementing the design:

https://aiumarket.com/

https://campuscollective.site/

https://unixgo.my/

https://www.fresha.com/

https://www.depop.com/

https://www.carousell.com.my/

https://www.shopify.com/

Analyze their accessible interfaces, navigation, onboarding, marketplace functionality, booking experiences, business management and mobile layouts.

Document which features and design principles are relevant to UniHub.

Do not copy their branding, proprietary assets, source code or entire layouts.

If a website cannot be accessed, explicitly document that limitation instead of inventing findings.

5. Mandatory visual identity
Use the following approved colour palette:

Deep Navy: #101D42

Soft Steel Blue: #DCE5F0

Warm Ivory: #F8F7F4

Pure White: #FFFFFF

Primary Text: #171717

Use deep navy as the primary brand colour.

Do not use cobalt blue, purple, bright blue gradients or generic pastel palettes.

Typography:

Display and headings: Space Grotesk.

Body and interface: Manrope.

Create a distinctive custom UniHub wordmark and matching favicon.

The visual direction should combine premium editorial design with a practical commercial marketplace.

Use strong typography, intentional spacing, asymmetrical editorial compositions, restrained borders, photography-led layouts and a consistent spacing system.

Marketplace and dashboard pages must prioritize usability over decorative experimentation.

Avoid:

Generic AI-generated website aesthetics.

Excessively rounded cards.

Excessive pill-shaped elements.

Glassmorphism.

Gradient backgrounds.

Repetitive bento grids.

Unnecessary decorative icons.

Oversized empty hero sections.

Fake statistics.

Fake testimonials.

Artificially generated people.

Generic AI illustrations.

Repeated stock photographs.

Excessive animations.

Emoji-based branding.

Template-like SaaS layouts.

Use motion only when it improves navigation, feedback or storytelling.

Respect reduced-motion preferences.

6. Photography and video direction
Use authentic photography and real video footage.

Research visual references through:

Pinterest: https://www.pinterest.com/

Unsplash: https://unsplash.com/

Pexels: https://www.pexels.com/

Pexels Videos: https://www.pexels.com/videos/

Mixkit: https://mixkit.co/free-stock-video/

Coverr: https://coverr.co/

Pinterest is an inspiration source, not automatic permission to reproduce images.

Verify the usage rights of every production asset. Do not download copyrighted Pinterest media without permission.

Select authentic photography showing:

Homemade food and baked goods.

Grocery products and campus deliveries.

Nail art and beauty services.

Haircuts and barber services.

Handmade accessories.

Student-owned clothing businesses.

Tutoring and creative services.

Real small-business operations.

Malaysian campus life where suitable licensed footage exists.

Use natural lighting, realistic compositions and editorial-quality photography.

Avoid overly staged group photographs of smiling students holding laptops.

Video requirements
Integrate short, professionally edited videos into:

Homepage editorial hero or storytelling section.

Become a Seller page.

About UniHub page.

Selected category campaigns.

Optional seller-uploaded promotional videos.

Videos must be relevant rather than decorative filler.

Use muted playback, inline playback, optimized poster images and accessible playback controls.

Avoid autoplay with sound.

Do not autoplay videos for users with reduced-motion or data-saving preferences.

Lazy-load noncritical media.

Optimize assets for mobile connections.

Store approved media locally or in controlled object storage rather than relying on fragile third-party hotlinks.

Create a media manifest containing the source URL, creator, licence, permitted usage, local filename and attribution requirements.

Never fabricate media sources or licence information.

7. Founder profiles
Three original founder photographs are supplied in the project assets package:

founder-01.jpeg

founder-02.png

founder-03.png

Create a professional Meet the Founders section on the About page.

Preserve the original identities and facial features.

Use consistent portrait proportions and tasteful cropping.

Do not generate replacement faces or apply artificial facial modifications.

Each founder profile must support:

Full name.

Position.

Biography.

LinkedIn URL.

Original portrait.

Professional contribution to UniHub.

Names, positions, biographies and LinkedIn URLs are pending confirmation.

Store them in an editable configuration or database.

Do not invent names, qualifications, awards or professional achievements.

Create an editable hackathon journey section. Publish specific awards only after they are verified.

8. University architecture
UniHub must support multiple universities throughout Malaysia.

Do not hardcode the platform to one university.

Support university registration, campus selection, university-specific marketplace visibility and campus-level administration.

Allow users to browse their selected campus.

Use a verified university affiliation for campus-restricted transactions.

Include a configurable university directory.

AIU, UM, UTM, UKM, USM, UPM, IIUM, UUM and UMPSA may be used as initial directory examples, but do not imply official partnerships or endorsements.

Use Malaysia Time, Asia/Kuala_Lumpur, and Malaysian Ringgit (MYR).

9. User roles
Implement:

Guest.

Verified student.

Buyer.

Seller.

Campus moderator.

Platform administrator.

A verified student can be both a buyer and seller using one account.

Use role-based access control enforced on the server.

Never rely solely on frontend visibility for authorization.

10. Authentication and verification
Implement secure registration, login, logout, email verification, password reset and session management.

Allow students to submit university affiliation verification.

Support institutional email verification where appropriate and manual verification as a fallback.

Separate email verification from university affiliation verification.

Protect verification documents and restrict access to authorized reviewers.

Implement account suspension, account recovery, profile editing and session revocation.

Provide clear pending, approved and rejected verification states.

11. Marketplace
Create a functional marketplace supporting:

Campus selection.

Product and service discovery.

Search.

Category filters.

Price filters.

Availability filters.

Seller ratings.

Sorting.

Favourites.

Recently viewed listings.

Product detail pages.

Service detail pages.

Seller storefronts.

Related listings.

Reporting inappropriate listings.

Initial categories:

Food & Snacks.

Groceries.

Beauty & Nails.

Hair & Barber.

Campus Delivery.

Fashion & Accessories.

Tutoring.

Digital Services.

Photography.

Laundry.

Handmade Products.

Other Campus Services.

Support different listing types, including physical products, appointment-based services and request-based services.

Do not force every listing into the same purchasing workflow.

12. Buyer experience
Implement a buyer dashboard containing:

Profile.

Orders.

Appointments.

Messages.

Saved businesses.

Favourites.

Payment history.

Reviews.

Notifications.

Support requests.

Account settings.

Provide clear order timelines and meaningful status updates.

13. Seller Business Studio
Build a dedicated seller workspace inspired by professional commerce platforms.

Include:

Business onboarding.

Store profile management.

Product and service creation.

Image and video uploads.

Product variants.

Pricing.

Stock management.

Service duration.

Availability calendar.

Appointment management.

Order management.

Customer messages.

Sales history.

Revenue analytics.

Commission records.

Outstanding balances.

Business settings.

Seller analytics must use actual database transactions rather than hardcoded chart values.

Provide useful sales, revenue, order volume, average order value and product-performance reports.

Allow sellers to export their transaction records.

14. Orders and inventory
Implement a real transactional order engine.

Support shopping carts, quantity changes, checkout, order confirmation, seller acceptance, preparation, collection, delivery, completion and cancellation.

Support campus pickup and seller-managed delivery.

Define valid order-state transitions.

Prevent overselling, duplicate orders and unauthorized status changes.

Use database transactions for inventory and order updates.

Calculate all monetary totals on the server.

Store monetary values using integer minor units or an appropriate fixed-precision decimal representation.

Never use floating-point arithmetic for financial calculations.

15. Booking engine
Implement a functional appointment system.

Support:

Service duration.

Seller availability.

Working hours.

Breaks.

Blocked dates.

Appointment slots.

Booking confirmation.

Rescheduling.

Cancellation.

Completion.

No-show management.

Prevent overlapping appointments using server-side validation and transactional database constraints.

Do not rely on frontend calendar validation alone.

16. Payments and commissions
Initial payment methods:

Cash.

DuitNow QR.

For DuitNow QR, support seller-provided authorized payment QR codes and an auditable payment-confirmation workflow.

Allow buyers to submit a payment reference or proof of payment where appropriate.

Require seller confirmation or authorized administrative review before marking manually verified payments as confirmed.

Do not treat a screenshot or QR scan as automatic proof of successful settlement.

Do not claim direct integration with DuitNow or a bank unless an authorized payment-provider integration actually exists.

Keep payment status separate from order status.

Support failed, pending, confirmed, disputed and refunded payment states.

Implement a configurable platform commission per completed eligible transaction.

The commission percentage is pending founder approval.

Track gross order amount, discounts, refunds, commission, seller net earnings, outstanding commission and settlement records.

For cash and direct-to-seller QR payments, track commission owed by sellers and provide an auditable settlement workflow.

Do not pretend UniHub automatically deducts commissions from funds it never receives.

Implement idempotency, financial reconciliation and audit records.

Provide a future payment-provider adapter interface without simulating real financial settlement.

17. Messaging and notifications
Implement authenticated buyer-seller messaging.

Support conversation history, unread counts, order-linked conversations, safe attachment uploads, reporting and blocking.

Enforce conversation membership on the server.

Implement in-app notifications for orders, bookings, payment confirmations, messages and administrative decisions.

Add optional email notifications when an email provider is configured.

18. Ratings and trust
Allow reviews only from eligible completed transactions.

Prevent duplicate reviews for the same transaction.

Support seller ratings, review moderation, listing reports, seller reports and dispute handling.

Clearly distinguish verified students from verified businesses.

Never fabricate real customer reviews.

Demo reviews must be explicitly identified as synthetic data.

19. Administration
Build a protected administration dashboard with:

User management.

University management.

Verification review.

Seller management.

Listing moderation.

Order oversight.

Booking oversight.

Payment disputes.

Commission configuration.

Settlement records.

Reports.

Audit logs.

Platform analytics.

Content management.

Campus moderators must only access authorized campus records.

Sensitive administrative actions require explicit permission checks and audit records.

20. Required pages
Public:

Homepage.

Marketplace.

Category pages.

Product details.

Service details.

Seller storefront.

About UniHub.

Meet the Founders.

Become a Seller.

How It Works.

FAQ.

Contact.

Privacy Policy.

Terms of Service.

Community Guidelines.

Authentication:

Sign up.

Sign in.

Verify email.

Verify student affiliation.

Forgot password.

Reset password.

Authenticated:

Buyer dashboard.

Cart and checkout.

Orders.

Bookings.

Messages.

Notifications.

Favourites.

Settings.

Seller Business Studio.

Administration dashboard.

Legal content must be clearly marked for professional review before commercial launch.

21. Recommended technical architecture
Use a modular full-stack architecture.

Recommended stack:

Next.js with App Router.

TypeScript in strict mode.

Tailwind CSS with a custom design system.

PostgreSQL.

Supabase for authentication, database, storage and realtime capabilities where suitable.

Zod for runtime validation.

React Hook Form.

Recharts or an equivalent accessible charting library.

Vitest for unit and integration tests.

Playwright for end-to-end tests.

GitHub Actions for continuous integration.

Vercel or another suitable deployment platform.

Verify compatible package versions before implementation.

Use maintained dependencies and lockfiles.

Document architectural decisions and deviations.

Do not introduce unnecessary microservices or complex infrastructure without justification.

22. Database design
Create a normalized relational schema covering:

Universities.

Campuses.

Users and profiles.

University memberships.

Verification requests.

Roles and permissions.

Seller businesses.

Categories.

Listings.

Product variants.

Inventory.

Services.

Availability schedules.

Booking slots.

Bookings.

Carts.

Orders.

Order items.

Payments.

Payment evidence.

Refunds.

Commission policies.

Commission records.

Settlements.

Conversations.

Messages.

Reviews.

Favourites.

Notifications.

Reports.

Disputes.

Media assets.

Founder profiles.

Audit logs.

Use foreign keys, unique constraints, appropriate indexes, timestamps and ownership constraints.

Enforce campus boundaries and resource ownership.

Create migrations and reproducible synthetic seed data.

Do not use localStorage as the primary database.

23. Security and privacy
Implement:

Server-side authorization.

Row-level security where appropriate.

Secure session handling.

Input validation.

Rate limiting.

CSRF protection where applicable.

XSS prevention.

Parameterized database access.

Safe file uploads.

Private storage for sensitive documents.

Signed URLs where appropriate.

Secret management.

Audit logging.

Tenant isolation.

Dependency vulnerability checks.

Never expose service-role keys or secrets to the browser.

Never commit credentials.

Provide an .env.example file.

Consider Malaysian personal data protection requirements and document matters requiring legal review.

24. Responsive design and accessibility
Support mobile, tablet and desktop.

Implement keyboard navigation, semantic HTML, visible focus indicators, sufficient contrast, meaningful alternative text, accessible forms and reduced-motion support.

Target WCAG 2.2 AA.

Optimize loading performance, images, video delivery and database queries.

Provide loading, empty, success and error states for every major workflow.

25. Testing and acceptance
Every major workflow must have appropriate automated tests.

Test:

Registration and authentication.

Student verification.

Role enforcement.

Cross-campus access isolation.

Seller onboarding.

Listing creation.

Search and filtering.

Checkout.

Inventory concurrency.

Booking concurrency.

Payment confirmation.

Commission calculations.

Refunds.

Messaging authorization.

Reviews.

Administrative actions.

Mobile responsiveness.

Accessibility.

Do not report tests as passed unless they were executed successfully.

Do not mark incomplete functionality as implemented.

26. GitHub workflow
Initialize the repository and maintain meaningful Git history.

Use separate implementation branches for each major phase.

Protect the main branch from incomplete changes.

Do not merge unverified changes.

Never overwrite unrelated existing work.

If a remote repository is unavailable, continue locally and document the blocker.

Do not claim changes were pushed unless Git confirms the remote operation.

Maintain:

README.md

CLAUDE.md

docs/PRODUCT_REQUIREMENTS.md

docs/COMPETITOR_RESEARCH.md

docs/DESIGN_SYSTEM.md

docs/ARCHITECTURE.md

docs/DATABASE.md

docs/MEDIA_MANIFEST.md

docs/SECURITY.md

docs/TESTING.md

docs/DEPLOYMENT.md

docs/IMPLEMENTATION_STATUS.md

27. Execution rules
Implement the project in controlled phases.

Before each phase, inspect the existing repository and accepted requirements.

After each phase:

Run relevant tests.

Review security and functionality.

Update documentation.

Commit verified changes.

Record remaining limitations.

Do not substitute placeholders, static dashboards or fake success messages for real functionality.

Do not use fabricated analytics, testimonials, integrations or founder information.

Proceed autonomously within the approved scope.

Only request clarification for genuine blockers, credentials, legal approvals, external costs or irreversible actions.

Begin with Phase 0: competitive research, product requirements, visual direction, technical planning and repository initialization.

Do not begin substantive feature implementation until the architecture and design direction are documented.

The final result must be a working, demonstrable application with a clear distinction between completed functionality, demo functionality and external integrations requiring production credentials.

UNIHUB — PHASE 0: PRODUCT DISCOVERY & ARCHITECTURE
Using the approved UniHub Master Prompt as the authoritative project specification, begin Phase 0.

Act as the founding technical architect of UniHub.

Complete the following deliverables:

Research AIU Market, Campus Collective, UnixGo, Fresha, Depop, Carousell and Shopify using accessible public sources.

Produce a competitor analysis identifying opportunities for UniHub to differentiate itself within Malaysian universities.

Define the complete product requirements, user journeys, user roles, marketplace workflows and business rules.

Develop the approved deep-navy visual identity and a distinctive design direction that avoids generic AI-generated aesthetics.

Research Pinterest for visual inspiration and identify suitable real photographs and videos from licensed media sources. Document actual URLs and usage rights.

Inspect the supplied founder photographs and prepare their integration into the About page without altering facial features.

Define the technical architecture, database relationships, authentication strategy, university isolation model, booking engine, order engine, payment verification and commission settlement workflows.

Establish the Git repository and project documentation.

Create a detailed implementation roadmap with dependencies and measurable acceptance criteria for every phase.

Identify production requirements, external credentials, security risks, legal considerations and unresolved business decisions.

Do not invent competitor findings, media licences, founder details or financial integrations.

Save all approved requirements in persistent repository documentation, including CLAUDE.md, so future Claude Code sessions can continue without losing project context.

Commit the completed Phase 0 deliverables.

Do not begin Phase 1 until Phase 0 has been reviewed.

Provide one comprehensive handover report containing completed deliverables, research sources, architectural decisions, unresolved requirements, repository status and commit information.

```
