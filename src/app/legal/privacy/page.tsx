import { LegalDraftBanner, PageHeader } from '@/components/ui';

export const metadata = { title: 'Privacy policy (draft)' };

export default function Privacy() {
  return (
    <article className="wrap max-w-3xl py-10 [&_h2]:mt-10 [&_h2]:text-2xl [&_li]:mt-1 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-6">
      <PageHeader eyebrow="Legal · Draft" title="Privacy policy" />
      <LegalDraftBanner />
      <p>This draft explains what personal data UniHub processes and why. It is written with Malaysia’s Personal Data Protection Act 2010 and its 2024 amendments in mind, but it has not been reviewed by a lawyer and must not be relied on as final.</p>
      <h2>What we collect</h2>
      <ul>
        <li>Account data: name, email address, password (stored only as a salted hash), optional phone number.</li>
        <li>Student verification: the university you choose, your university email address or a document you upload, and the moderator’s decision.</li>
        <li>Marketplace activity: listings, orders, bookings, requests, messages, reviews, reports and disputes.</li>
        <li>Payment records: the method, amount, status, references and screenshots you choose to submit. UniHub does not receive card or bank account details.</li>
        <li>Technical data: session identifiers, device description, and hashed network addresses used for rate limiting.</li>
      </ul>
      <h2>Why we use it</h2>
      <ul>
        <li>To run the marketplace: show listings, process orders and bookings, and let buyers and sellers communicate.</li>
        <li>To keep it safe: verify student affiliation, prevent abuse, investigate reports and disputes.</li>
        <li>To keep records: payment confirmations, refunds, commission and audit logs.</li>
      </ul>
      <h2>Who sees it</h2>
      <ul>
        <li>Sellers see the name, order details and messages of buyers who transact with them, and vice versa.</li>
        <li>Campus moderators see records for their own university only; platform administrators see records platform-wide. Their access is logged.</li>
        <li>Service providers that host the platform. [To be completed: hosting and email providers, their locations, and cross-border transfer basis.]</li>
      </ul>
      <h2>How long we keep it</h2>
      <ul>
        <li>Verification documents: deleted 30 days after the decision (the decision itself is kept).</li>
        <li>Orders, payments and commission records: [retention period to be confirmed with legal and tax advice].</li>
        <li>Messages: while your account is active. [To be confirmed.]</li>
      </ul>
      <h2>Your rights</h2>
      <p>You can access and correct your data, ask for a copy, withdraw consent and ask for your account to be deleted, subject to records we must keep. [Contact route and response times to be confirmed.]</p>
      <h2>Data breaches</h2>
      <p>If a breach affects your personal data in a way that is likely to cause significant harm, we will notify the Personal Data Protection Commissioner and you as required by law. [Procedure to be confirmed.]</p>
    </article>
  );
}
