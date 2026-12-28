import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'TACC Worship & Services (PAW)',
  description:
    'Scheduling, Run-of-Show, and Music & Rehearsal Hub for the TACC Worship & Services ministry.',
  manifest: '/manifest.webmanifest',
};

export const viewport: Viewport = {
  themeColor: '#121214',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
