import Link from 'next/link';
import { PageHeader } from '@/components/ui';

export const metadata = { title: 'How it works' };

const flows = [
  { k: 'Products', t: 'Buy something ready-made', steps: ['Add items from one seller to your cart.', 'Choose campus pickup or the seller’s delivery, and cash or DuitNow QR.', 'The seller accepts, prepares, then marks it ready or out for delivery.', 'Collect, pay if you haven’t, and the seller confirms payment.', 'Leave a review within 7 days.'] },
  { k: 'Appointments', t: 'Book a service', steps: ['Pick a date and see only genuinely open times.', 'Book instantly, or send a request the seller approves.', 'Reschedule or cancel from your account (late cancellations are recorded).', 'Attend, pay, and the seller marks it complete.', 'Review your appointment.'] },
  { k: 'Requests', t: 'Ask for custom work', steps: ['Describe what you need and when.', 'The seller sends a written quote in UniHub.', 'Accept it to turn it into an order — or withdraw.', 'Then it follows the normal order steps.'] },
];

export default function HowItWorks() {
  return (
    <div className="wrap py-10">
      <PageHeader eyebrow="How it works" title="Three ways to buy, one clear record">Every step is recorded, so buyers and sellers can always see where things stand.</PageHeader>
      <div className="grid gap-12 lg:grid-cols-3">
        {flows.map((f) => (
          <section key={f.k} aria-labelledby={`f-${f.k}`}>
            <p className="eyebrow">{f.k}</p>
            <h2 id={`f-${f.k}`} className="mt-2 text-2xl">{f.t}</h2>
            <ol className="mt-5 space-y-3 border-l-2 border-navy pl-5">
              {f.steps.map((s, i) => <li key={i} className="text-[0.9375rem]"><span className="mr-2 font-display font-semibold text-navy tabular">{i + 1}.</span>{s}</li>)}
            </ol>
          </section>
        ))}
      </div>
      <section className="mt-20 grid gap-10 border-t-2 border-navy pt-8 lg:grid-cols-2">
        <div>
          <h2 className="text-2xl">Payments: what UniHub does and doesn’t do</h2>
          <ul className="mt-4 space-y-3 text-[0.9375rem]">
            <li>✓ Shows the seller’s own DuitNow QR at checkout and records the reference you send.</li>
            <li>✓ Keeps the payment status separate from the order status, with a receipt number once the seller confirms.</li>
            <li>✓ Records refunds and lets you open a dispute that a campus moderator reviews.</li>
            <li>✕ Doesn’t hold your money, connect to banks or DuitNow, or treat a screenshot as proof of payment.</li>
          </ul>
        </div>
        <div>
          <h2 className="text-2xl">Who can do what</h2>
          <ul className="mt-4 space-y-3 text-[0.9375rem]">
            <li><strong>Anyone</strong> can browse campus marketplaces.</li>
            <li><strong>Verified students</strong> can order, book, message sellers and review — at their own university.</li>
            <li><strong>Sellers</strong> are verified students whose business a moderator has approved.</li>
            <li><strong>Campus moderators</strong> review verifications, businesses, reports and disputes for their university only.</li>
          </ul>
          <div className="mt-6 flex gap-3"><Link href="/sign-up" className="btn btn-primary">Create an account</Link><Link href="/faq" className="btn btn-secondary">FAQ</Link></div>
        </div>
      </section>
    </div>
  );
}
