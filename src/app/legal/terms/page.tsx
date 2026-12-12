import { LegalDraftBanner, PageHeader } from '@/components/ui';

export const metadata = { title: 'Terms of service (draft)' };

export default function Terms() {
  return (
    <article className="wrap max-w-3xl py-10 [&_h2]:mt-10 [&_h2]:text-2xl [&_li]:mt-1 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-6">
      <PageHeader eyebrow="Legal · Draft" title="Terms of service" />
      <LegalDraftBanner />
      <h2>1. What UniHub is</h2>
      <p>UniHub is a platform where students list products and services and other students buy or book them. UniHub is not the seller of any listing and is not a party to the sale between buyer and seller.</p>
      <h2>2. Accounts and verification</h2>
      <ul>
        <li>You must give accurate information and keep your password secure.</li>
        <li>Transacting at a university requires a verified affiliation with that university. We may refuse or revoke verification.</li>
        <li>[Minimum age and guardian consent for users under 18: to be decided.]</li>
      </ul>
      <h2>3. Payments</h2>
      <ul>
        <li>Buyers pay sellers directly, in cash or through the seller’s own DuitNow QR. UniHub does not receive, hold or transfer these funds and is not a payment service provider.</li>
        <li>A payment is recorded as confirmed only when the seller (or an authorised UniHub reviewer) confirms it was received.</li>
        <li>Refunds are made by the seller to the buyer and recorded in UniHub.</li>
      </ul>
      <h2>4. Seller obligations and commission</h2>
      <ul>
        <li>Sellers are responsible for their listings, prices, product safety (including food handling), and any registration or tax obligations of their business.</li>
        <li>Sellers owe UniHub a commission on eligible completed and paid transactions, at the published rate, and settle it through Business Studio. [Rate, invoicing and late-payment terms pending founder and legal approval.]</li>
      </ul>
      <h2>5. Conduct</h2>
      <p>You must follow the Community Guidelines. We may remove content, suspend businesses or accounts, and keep records needed to investigate reports and disputes.</p>
      <h2>6. Disputes</h2>
      <p>UniHub may review disputes and record outcomes, but decisions are made in good faith on the information available. [Liability limits and governing law: to be drafted by counsel.]</p>
    </article>
  );
}
