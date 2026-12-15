'use client';

import { useEffect } from 'react';
import Link from 'next/link';

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Application error boundary:', error);
  }, [error]);

  return (
    <div className="w-full flex-1 flex items-center justify-center px-6 py-20">
      <div className="max-w-lg w-full bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 rounded-[2.5rem] p-8 md:p-12 text-center shadow-sm">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-error/10 text-error text-[10px] font-bold uppercase tracking-[0.2em] mb-6">
          錯誤發生
        </div>
        <h1 className="text-3xl md:text-4xl font-black text-foreground tracking-tight mb-4 font-display">
          頁面載入失敗
        </h1>
        <p className="text-sm md:text-base text-muted-foreground leading-relaxed mb-8">
          系統暫時無法處理您的請求，請重試或返回首頁。
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="min-h-[44px] px-6 py-2.5 rounded-full bg-primary text-white dark:text-slate-950 font-bold text-sm hover:bg-primary/90 transition-colors"
          >
            重試
          </button>
          <Link
            href="/"
            className="min-h-[44px] inline-flex items-center justify-center px-6 py-2.5 rounded-full border border-gray-200 dark:border-gray-800 text-foreground font-bold text-sm hover:bg-muted transition-colors"
          >
            返回首頁
          </Link>
        </div>
      </div>
    </div>
  );
}
