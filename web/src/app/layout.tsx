import type { Metadata } from "next";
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
      <body className="min-h-screen flex flex-col" suppressHydrationWarning>
        <div className="fixed inset-0 z-[-1] pointer-events-none bg-[radial-gradient(ellipse_at_top,_var(--color-primary)_0%,_transparent_70%)] opacity-10 dark:opacity-15"></div>
        <Navbar />
        <main className="flex-grow flex flex-col items-center w-full">
          <div className="w-full flex flex-col flex-grow">
            {children}
          </div>
        </main>
        <Footer />
      </body>
    </html>
  );
}
