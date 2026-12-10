import { notFound } from 'next/navigation';
import { q } from '@/lib/db';
import { formatDateTime } from '@/lib/time';
import { emailProviderConfigured } from '@/server/email';

/**
 * Development mail viewer: shows queued emails when no email provider is configured.
 * Disabled in production and whenever a real provider is configured.
 */
export default async function DevMail() {
  if (process.env.NODE_ENV === 'production' || emailProviderConfigured()) notFound();
  const rows = (await q(`select id, to_email, subject, body_text, created_at, sent_at from app.email_outbox order by id desc limit 50`)).rows;
  return (
    <div className="wrap py-10">
      <p className="notice notice-warn mb-6">Development only. No email provider is configured, so these messages were <strong>not sent</strong>. This page returns 404 in production.</p>
      <h1 className="mb-6 text-3xl">Outbox</h1>
      <ul className="space-y-4">{rows.map((m) => (
        <li key={m.id} className="panel panel-pad">
          <p className="text-sm text-muted">To {m.to_email} · {formatDateTime(m.created_at)} · {m.sent_at ? 'sent' : 'not sent'}</p>
          <p className="font-semibold">{m.subject}</p>
          <pre className="mt-2 whitespace-pre-wrap break-all font-sans text-sm">{m.body_text}</pre>
        </li>))}</ul>
    </div>
  );
}
