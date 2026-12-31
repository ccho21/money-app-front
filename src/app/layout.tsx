import type { Metadata, Viewport } from 'next';
import { Geist } from 'next/font/google';
import { Toaster } from '@/components/ui/sonner';
import './globals.css';

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] });

export const metadata: Metadata = {
  title: '가계 지출 정리',
  appleWebApp: { capable: true, title: '가계부' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover', // 이게 있어야 아이폰이 시계와 홈 막대의 높이(safe-area-inset)를 알려준다.
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#09090b' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang='ko'>
      <body className={`${geistSans.variable} font-sans`}>
        {children}
        <Toaster
          position='top-center'
          mobileOffset={{ top: 'calc(1rem + env(safe-area-inset-top))' }}
        />
      </body>
    </html>
  );
}
