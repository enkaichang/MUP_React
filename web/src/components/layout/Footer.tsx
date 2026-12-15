import Link from 'next/link'

export default function Footer() {
  return (
    <footer className="w-full border-t border-t-gray-200 dark:border-t-gray-800 p-8 flex flex-col items-center justify-center gap-3 text-center text-sm text-gray-600 dark:text-gray-400 mt-auto">
      <nav aria-label="頁尾連結" className="flex flex-wrap items-center justify-center gap-4 sm:gap-6">
        <Link href="/about" className="min-h-[44px] inline-flex items-center px-2 hover:text-gray-900 dark:hover:text-gray-200 transition-colors">
          關於
        </Link>
        <Link href="/benefits" className="min-h-[44px] inline-flex items-center px-2 hover:text-gray-900 dark:hover:text-gray-200 transition-colors">
          黨員福利
        </Link>
        <Link href="/privacy-policy" className="min-h-[44px] inline-flex items-center px-2 hover:text-gray-900 dark:hover:text-gray-200 transition-colors">
          隱私權聲明
        </Link>
      </nav>
      <p>
        &copy; {new Date().getFullYear()} 數學無法黨. All rights reserved.
      </p>
    </footer>
  )
}
