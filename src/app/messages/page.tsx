export default async function MessagesHome({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <div className="grid min-h-60 place-items-center border border-dashed border-line-strong p-8 text-center">
      {error ? <p className="notice notice-danger" role="alert">{error}</p> : <p className="text-muted">Choose a conversation.</p>}
    </div>
  );
}
