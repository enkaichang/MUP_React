'use client';

import { useEffect } from 'react';
import Link from 'next/link';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Global error boundary:', error);
  }, [error]);

  return (
    <html lang="zh-TW">
      <body className="min-h-screen flex items-center justify-center bg-white text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100 px-6 py-20 font-sans antialiased">
        <div className="max-w-lg w-full border border-neutral-200 dark:border-neutral-800 rounded-[2.5rem] p-8 md:p-12 text-center shadow-sm">
          <div className="inline-flex items-center px-3 py-1 rounded-full bg-red-500/10 text-red-600 dark:text-red-400 text-[10px] font-bold uppercase tracking-[0.2em] mb-6">
            系統錯誤
          </div>
          <h1 className="text-3xl md:text-4xl font-black tracking-tight mb-4">
            發生非預期錯誤
          </h1>
          <p className="text-sm md:text-base text-neutral-600 dark:text-neutral-400 leading-relaxed mb-8">
            系統暫時無法回應，請重新載入或返回首頁。
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => reset()}
              className="min-h-[44px] px-6 py-2.5 rounded-full bg-[#3A7CA5] text-white font-bold text-sm hover:opacity-90 transition-opacity"
            >
              重新載入
            </button>
            <Link
              href="/"
              className="min-h-[44px] inline-flex items-center justify-center px-6 py-2.5 rounded-full border border-neutral-200 dark:border-neutral-800 font-bold text-sm hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors"
            >
              返回首頁
            </Link>
          </div>
        </div>
      </body>
    </html>
  );
}
