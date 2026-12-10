export default function Loading() {
  return (
    <div className="wrap py-16" role="status" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="h-10 w-2/3 max-w-lg animate-pulse bg-steel" />
      <div className="mt-6 grid grid-cols-2 gap-5 md:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <div key={i} className="aspect-[4/5] animate-pulse bg-steel-sunk" />)}</div>
    </div>
  );
}
