export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="wrap grid gap-12 py-12 lg:grid-cols-[1fr_1.1fr] lg:py-20">
      <div className="hidden lg:block">
        <p className="eyebrow">UniHub</p>
        <p className="display-l mt-4 max-w-[14ch]">Your campus, minus the group-chat chaos.</p>
        <ul className="mt-8 max-w-sm space-y-3 text-[0.9375rem]">
          <li className="border-l-2 border-navy pl-3">One account to buy and to sell.</li>
          <li className="border-l-2 border-navy pl-3">Verify once with your university email or student ID.</li>
          <li className="border-l-2 border-navy pl-3">Every order, booking and payment kept on record.</li>
        </ul>
      </div>
      <div className="w-full max-w-md lg:justify-self-end">{children}</div>
    </div>
  );
}
