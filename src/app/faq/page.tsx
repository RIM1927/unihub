import { PageHeader } from '@/components/ui';

export const metadata = { title: 'FAQ' };

const faqs: [string, string][] = [
  ['Who can use UniHub?', 'Anyone can browse. To order, book, message or sell at a university, you need a verified student affiliation with that university.'],
  ['How do I verify that I’m a student?', 'From Account → Student verification. If your university’s email domain is set up, you get a 6-digit code at your student email. Otherwise upload a student ID or offer letter; a campus moderator reviews it, usually within two working days.'],
  ['What happens to my student ID document?', 'It’s stored privately, only campus moderators and administrators can open it, every access goes through UniHub’s permission checks, and the file is deleted 30 days after the decision.'],
  ['How do I pay?', 'In cash to the seller, or by scanning the seller’s own DuitNow QR. Payments go straight to the seller. You can send your transaction reference in UniHub; the order shows “Payment confirmed” when the seller confirms receipt.'],
  ['Is UniHub connected to DuitNow or my bank?', 'No. UniHub shows the seller’s QR and records what both sides confirm. It can’t see bank transfers, and it never treats a screenshot as proof that money arrived.'],
  ['What if something goes wrong with an order?', 'Message the seller first. If that doesn’t solve it, open a dispute on the order or appointment page. A campus moderator reviews the order history, messages and payment record, and can record a refund.'],
  ['Can I cancel?', 'Orders can be cancelled before the seller starts preparing. Appointments can be cancelled or rescheduled before they start; cancelling inside the seller’s notice window is recorded as late.'],
  ['How do reviews work?', 'Only the buyer of a completed order or appointment can review it, once, within 7 days. Moderators can hide reviews that break the guidelines.'],
  ['What does it cost sellers?', 'UniHub plans to charge a commission on completed, paid transactions. The rate hasn’t been set yet and will be published on the Become a Seller page before it applies.'],
  ['What does “Demo data” mean?', 'Development and demonstration builds include clearly labelled synthetic businesses, listings and reviews. They are not real people or businesses.'],
];

export default function Faq() {
  return (
    <div className="wrap max-w-3xl py-10">
      <PageHeader eyebrow="Help" title="Frequently asked questions" />
      <div className="border-t-2 border-navy">
        {faqs.map(([q, a]) => (
          <details key={q} className="group border-b border-line">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-display text-lg font-semibold text-navy">
              {q}<span aria-hidden="true" className="text-2xl transition-transform group-open:rotate-45">+</span>
            </summary>
            <p className="pb-5 text-[0.9375rem] leading-relaxed">{a}</p>
          </details>
        ))}
      </div>
    </div>
  );
}
