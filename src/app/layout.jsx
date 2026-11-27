import './globals.css';
import Navbar from '../components/Navbar';
import Providers from '../components/Providers';
import ToastHost from '../components/ToastHost';
import ConfirmHost from '../components/ConfirmHost';
import MaintenanceScreen from '../components/MaintenanceScreen';

// Maintenance mode is enabled by default for this live upgrade deployment.
// Set NEXT_PUBLIC_MAINTENANCE_MODE=false in Vercel Environment Variables to reopen the marketplace without code edits.
const MAINTENANCE_MODE = process.env.NEXT_PUBLIC_MAINTENANCE_MODE !== 'false';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://xrpharbor.com';
const SITE_NAME = 'XRPHarbor';
const TITLE = MAINTENANCE_MODE
  ? 'XRPHarbor — Upgrading the Harbor'
  : 'XRPHarbor - The Creator Marketplace on the XRP Ledger';
const DESCRIPTION = MAINTENANCE_MODE
  ? 'XRPHarbor is currently docked for our V2 upgrade. All on-chain XRP & RLUSD escrows remain 100% safe on the XRP Ledger.'
  : 'The creator marketplace on the XRP Ledger. Buy and sell 3D models, shaders, UI kits, templates, indie tools, audio, and digital assets with 0% fees and on-chain XRPL escrow.';

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: TITLE, template: '%s | ' + SITE_NAME },
  description: DESCRIPTION,
  keywords: ['XRP', 'XRPL', 'creator marketplace', '3D models', 'shaders', 'UI kits', 'templates', 'indie tools', 'audio', 'digital assets', 'RLUSD', 'escrow'],
  authors: [{ name: SITE_NAME }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  formatDetection: { email: false, address: false, telephone: false },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: SITE_URL,
    siteName: SITE_NAME,
    title: TITLE,
    description: DESCRIPTION,
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 },
  },
  alternates: { canonical: SITE_URL },
};

export const viewport = {
  themeColor: MAINTENANCE_MODE ? '#FDF9E2' : '#060911',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({ children }) {
  if (MAINTENANCE_MODE) {
    return (
      <html lang="en">
        <body style={{ margin: 0, padding: 0, background: '#FDF9E2', color: '#18181B' }}>
          <MaintenanceScreen />
        </body>
      </html>
    );
  }

  return (
    <html lang="en" data-theme="dark">
      <body style={{ margin: 0, padding: 0, background: 'var(--bg)', color: 'var(--text)' }}>
        <script dangerouslySetInnerHTML={{ __html: "try{var t=localStorage.getItem('xrph-theme');if(t==='dark'||t==='light')document.documentElement.setAttribute('data-theme',t);}catch(e){}" }} />
        <Providers>
          <Navbar />
          <main className="w-full max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-6 pb-12">
            {children}
          </main>
          <ToastHost />
          <ConfirmHost />
        </Providers>
      </body>
    </html>
  );
}
