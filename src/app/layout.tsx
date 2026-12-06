import type { Metadata, Viewport } from 'next';
import './globals.css';
import 'leaflet/dist/leaflet.css';

export const metadata: Metadata = {
  title: 'AapdaSetu — Disaster Control-Room Triage & Action Queue',
  description:
    'Explainable, zero-hallucination, human-verifiable AI triage queue for Hindi, Bengali & English disaster reports. Decision-support prototype — not an emergency service.',
  robots: { index: true, follow: true },
  icons: { icon: '/icon.svg' },
  manifest: '/manifest.webmanifest',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#070b14',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
