'use client';
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="wrap py-24">
      <p className="eyebrow">Something went wrong</p>
      <h1 className="display-l mt-3 max-w-[18ch]">We couldn’t load this page.</h1>
      <p className="mt-4 text-muted">Please try again. If it keeps happening, contact us.</p>
      <button onClick={reset} className="btn btn-primary mt-8">Try again</button>
    </div>
  );
}
