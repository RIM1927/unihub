import Link from 'next/link';
import { q } from '@/lib/db';

export interface Founder { slot: number; full_name: string | null; position: string | null; biography: string | null; contribution: string | null; linkedin_url: string | null; portrait_path: string; alt_text: string | null; is_published: boolean; publication_consent: boolean }

/**
 * Founder portraits are shown publicly only when the profile is published (confirmed details + consent).
 * In local development, unpublished portraits can be previewed (FOUNDERS_PREVIEW=1) with a clear banner,
 * never with invented names.
 */
export async function getFounders(): Promise<{ founders: Founder[]; preview: boolean }> {
  const rows = (await q<Founder>(`select slot, full_name, position, biography, contribution, linkedin_url, portrait_path, alt_text, is_published, publication_consent from app.founder_profiles order by slot`)).rows;
  const published = rows.filter((f) => f.is_published);
  // Local preview only: dev builds by default, or a production build run locally with FOUNDERS_PREVIEW=local-preview. Never set that on a public deployment.
  const preview = (process.env.NODE_ENV !== 'production' && process.env.FOUNDERS_PREVIEW !== '0') || process.env.FOUNDERS_PREVIEW === 'local-preview';
  return { founders: published.length ? published : preview ? rows : [], preview: !published.length && preview };
}

export function FounderGrid({ founders, preview }: { founders: Founder[]; preview: boolean }) {
  return (
    <div>
      {preview && (
        <p className="notice notice-warn mb-8" role="note">
          Local preview only. Founder names, roles and biographies have not been confirmed, and publication consent has not been recorded, so this section is hidden in production until an administrator publishes each profile.
        </p>
      )}
      <ul className="grid gap-10 md:grid-cols-3">
        {founders.map((f) => (
          <li key={f.slot}>
            <figure>
              <div className="aspect-[4/5] overflow-hidden bg-steel">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.portrait_path} alt={f.alt_text ?? (f.full_name ? `Portrait of ${f.full_name}` : `Portrait of UniHub co-founder ${f.slot}`)} className="h-full w-full object-cover object-top" loading="lazy" />
              </div>
              <figcaption className="mt-4 border-t-2 border-navy pt-3">
                <p className="font-display text-xl font-semibold text-navy">{f.full_name ?? `Co-founder ${f.slot}`}</p>
                <p className="text-sm text-muted">{f.position ?? 'Role to be confirmed'}</p>
                {f.biography && <p className="mt-3 text-[0.9375rem]">{f.biography}</p>}
                {f.contribution && <p className="mt-2 text-[0.9375rem]"><span className="font-semibold">At UniHub: </span>{f.contribution}</p>}
                {f.linkedin_url && <a className="link mt-2 inline-block text-sm" href={f.linkedin_url} rel="noopener noreferrer" target="_blank">LinkedIn profile</a>}
              </figcaption>
            </figure>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Homepage founder introduction: only rendered when at least one profile is published. */
export async function FounderStrip() {
  const rows = (await q<Founder>(`select * from app.founder_profiles where is_published order by slot`)).rows;
  if (!rows.length) return null;
  return (
    <section className="wrap mt-24" aria-labelledby="founders-intro">
      <div className="rule-top flex items-baseline justify-between pt-4">
        <h2 id="founders-intro" className="text-2xl md:text-3xl">Built by students, for students</h2>
        <Link href="/founders" className="btn btn-quiet">Meet the founders →</Link>
      </div>
      <div className="mt-6"><FounderGrid founders={rows} preview={false} /></div>
    </section>
  );
}
