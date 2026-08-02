# Layouts

## Root Layout
Path: `web/src/app/layout.tsx`
Description: Main application shell including Navbar and Footer.
```tsx
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "數學無法黨",
  description: "數學無法黨官方網站",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-TW" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-grow flex flex-col items-center">
          <div className="w-full max-w-5xl flex flex-col p-4 flex-grow">
            {children}
          </div>
        </main>
        <Footer />
      </body>
    </html>
  );
}
```

## Navbar
Path: `web/src/components/layout/Navbar.tsx`
Description: Top navigation bar.
```tsx
import Link from 'next/link'
import { NotificationDropdown } from '@/components/NotificationDropdown'
import { createClient } from '@/utils/supabase/server'
import { logout } from '@/app/actions/auth'

export default async function Navbar() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  return (
    <nav className="w-full flex justify-center border-b border-b-gray-200 h-16">
      <div className="w-full max-w-5xl flex justify-between items-center p-3 text-sm">
        <Link href="/" className="font-bold text-xl">數學無法黨</Link>
        <div className="flex gap-4 items-center">
          <Link href="/forum" className="hover:underline">論壇</Link>
          <Link href="/debate" className="hover:underline">辯論</Link>
          <NotificationDropdown />
          {user ? (
            <form action={logout}>
              <button type="submit" className="bg-red-600 text-white px-4 py-2 rounded-md hover:bg-red-700 transition-colors">登出</button>
            </form>
          ) : (
            <Link href="/login" className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 transition-colors">登入</Link>
          )}
        </div>
      </div>
    </nav>
  )
}
```

## Footer
Path: `web/src/components/layout/Footer.tsx`
Description: Standard page footer.
```tsx
export default function Footer() {
  return (
    <footer className="w-full border-t border-t-gray-200 p-8 flex justify-center text-center text-sm text-gray-600 mt-auto">
      <p>&copy; {new Date().getFullYear()} 數學無法黨. All rights reserved.</p>
    </footer>
  )
}
```
