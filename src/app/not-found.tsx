import Link from 'next/link';
export default function NotFound() {
  return (
    <div className="wrap py-24">
      <p className="eyebrow">404</p>
      <h1 className="display-l mt-3 max-w-[16ch]">That page isn’t here.</h1>
      <p className="mt-4 text-muted">It may have moved, or you may not have access to it.</p>
      <div className="mt-8 flex gap-3"><Link href="/" className="btn btn-primary">Home</Link><Link href="/marketplace" className="btn btn-secondary">Marketplace</Link></div>
    </div>
  );
}
