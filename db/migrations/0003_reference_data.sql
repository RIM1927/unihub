-- Reference data required in every environment (not demo data).
insert into app.roles (code, description, is_scoped) values
  ('platform_admin', 'Platform administrator — all universities', false),
  ('campus_moderator', 'Moderator for one university', true);

insert into app.permissions (code, description) values
  ('verification.review', 'Review student affiliation requests'),
  ('business.review', 'Approve, reject or suspend seller businesses'),
  ('listing.moderate', 'Remove or restore listings'),
  ('review.moderate', 'Hide or restore reviews'),
  ('report.handle', 'Handle reports'),
  ('dispute.resolve', 'Resolve disputes'),
  ('order.oversee', 'View orders and bookings'),
  ('payment.review', 'Confirm or review payments administratively'),
  ('user.manage', 'Suspend or restore users, revoke sessions'),
  ('role.manage', 'Grant or revoke roles'),
  ('university.manage', 'Edit universities, campuses and settings'),
  ('category.manage', 'Edit categories'),
  ('commission.manage', 'Create commission policies'),
  ('settlement.review', 'Confirm or reject commission settlements'),
  ('content.manage', 'Edit founders, hackathon story and site settings'),
  ('audit.read', 'Read audit logs'),
  ('analytics.read', 'Read platform analytics');

insert into app.role_permissions (role_code, permission_code)
select 'platform_admin', code from app.permissions;

insert into app.role_permissions (role_code, permission_code) values
  ('campus_moderator', 'verification.review'),
  ('campus_moderator', 'business.review'),
  ('campus_moderator', 'listing.moderate'),
  ('campus_moderator', 'review.moderate'),
  ('campus_moderator', 'report.handle'),
  ('campus_moderator', 'dispute.resolve'),
  ('campus_moderator', 'order.oversee'),
  ('campus_moderator', 'audit.read'),
  ('campus_moderator', 'analytics.read');

insert into app.categories (slug, name, description, allowed_types, sort_order) values
  ('food-snacks', 'Food & Snacks', 'Home-cooked meals, baked goods and late-night snacks.', '{product,service_request}', 10),
  ('groceries', 'Groceries', 'Bulk buys, essentials and fresh produce runs.', '{product,service_request}', 20),
  ('beauty-nails', 'Beauty & Nails', 'Nail art, lashes, makeup and skincare appointments.', '{service_appointment,product}', 30),
  ('hair-barber', 'Hair & Barber', 'Cuts, fades, trims and styling.', '{service_appointment}', 40),
  ('campus-delivery', 'Campus Delivery', 'Errands, pickups and drop-offs around campus.', '{service_request}', 50),
  ('fashion-accessories', 'Fashion & Accessories', 'Student labels, thrift and accessories.', '{product}', 60),
  ('tutoring', 'Tutoring', 'One-to-one and small-group study sessions.', '{service_appointment,service_request}', 70),
  ('digital-services', 'Digital Services', 'Design, editing, websites and slides.', '{service_request}', 80),
  ('photography', 'Photography', 'Graduation, events and portrait shoots.', '{service_appointment,service_request}', 90),
  ('laundry', 'Laundry', 'Wash, dry and fold.', '{service_request,product}', 100),
  ('handmade', 'Handmade Products', 'Crochet, jewellery, candles and crafts.', '{product,service_request}', 110),
  ('other-services', 'Other Campus Services', 'Anything else students offer students.', '{product,service_appointment,service_request}', 120);

insert into app.universities (slug, name, short_name, state, is_active, is_example) values
  ('aiu', 'Albukhary International University', 'AIU', 'Kedah', true, true),
  ('um', 'Universiti Malaya', 'UM', 'Kuala Lumpur', true, true),
  ('utm', 'Universiti Teknologi Malaysia', 'UTM', 'Johor', true, true),
  ('ukm', 'Universiti Kebangsaan Malaysia', 'UKM', 'Selangor', true, true),
  ('usm', 'Universiti Sains Malaysia', 'USM', 'Pulau Pinang', true, true),
  ('upm', 'Universiti Putra Malaysia', 'UPM', 'Selangor', true, true),
  ('iium', 'International Islamic University Malaysia', 'IIUM', 'Selangor', true, true),
  ('uum', 'Universiti Utara Malaysia', 'UUM', 'Kedah', true, true),
  ('umpsa', 'Universiti Malaysia Pahang Al-Sultan Abdullah', 'UMPSA', 'Pahang', true, true);

insert into app.campuses (university_id, name, city)
select id, 'Main campus', null from app.universities;

insert into app.founder_profiles (slot, portrait_path) values
  (1, '/images/founders/portrait/founder-01-portrait.webp'),
  (2, '/images/founders/portrait/founder-02-portrait.webp'),
  (3, '/images/founders/portrait/founder-03-portrait.webp');

insert into app.app_settings (key, value) values
  ('order_accept_window_hours', '12'),
  ('review_window_days', '7'),
  ('dispute_window_days', '7'),
  ('commission_live', 'false'),
  ('contact', '{"email": null, "phone": null, "address": null}'),
  ('founders_preview_in_production', 'false');
