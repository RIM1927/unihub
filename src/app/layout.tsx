import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/manrope';
import '@fontsource-variable/space-grotesk';
import './globals.css';
import { SiteHeader } from '@/components/site-header';
import { SiteFooter } from '@/components/site-footer';

export const metadata: Metadata = {
  title: { default: 'UniHub — Big ideas. Right on campus.', template: '%s · UniHub' },
  description: 'A marketplace connecting student entrepreneurs with students on Malaysian university campuses: food, beauty, barbers, tutoring, handmade goods and campus services.',
  icons: { icon: [{ url: '/favicon.svg', type: 'image/svg+xml' }, { url: '/favicon.ico' }], apple: '/brand/apple-touch-icon.png' },
};
export const viewport: Viewport = { themeColor: '#101D42' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-MY">
      <body className="min-h-screen antialiased">
        <SiteHeader />
        <main id="main">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
