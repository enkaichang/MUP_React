import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "數學無法黨",
  description: "數學無法黨官方網站",
  verification: {
    google: "Ed_GP6_7_d_pZKbaqEWbZ1DqeHDPP_OuWug9-FEiu9Y",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="zh-TW"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-screen flex flex-col overflow-x-clip" suppressHydrationWarning>
        <div className="fixed inset-0 z-[-1] pointer-events-none bg-[radial-gradient(ellipse_at_top,_var(--color-primary)_0%,_transparent_70%)] opacity-10 dark:opacity-15"></div>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[200] focus:px-4 focus:py-2.5 focus:rounded-full focus:bg-primary focus:text-white dark:focus:text-slate-950 focus:font-bold focus:text-sm focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-ring"
        >
          跳至主要內容
        </a>
        <Navbar />
        <main id="main-content" className="flex-grow flex flex-col items-center w-full">
          <div className="w-full flex flex-col flex-grow">
            {children}
          </div>
        </main>
        <Footer />
      </body>
    </html>
  );
}
