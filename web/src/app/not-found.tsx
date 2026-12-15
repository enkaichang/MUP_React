import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="w-full flex-1 flex items-center justify-center px-6 py-20">
      <div className="max-w-lg w-full bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 rounded-[2.5rem] p-8 md:p-12 text-center shadow-sm">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-[10px] font-bold uppercase tracking-[0.25em] mb-6">
          404 Not Found
        </div>
        <h1 className="text-3xl md:text-4xl font-black text-foreground tracking-tight mb-4 font-display">
          找不到此頁面
        </h1>
        <p className="text-sm md:text-base text-muted-foreground leading-relaxed mb-8">
          您尋找的頁面可能已被移除、更名或暫時無法使用。
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="min-h-[44px] inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-primary text-white dark:text-slate-950 font-bold text-sm hover:bg-primary/90 transition-colors"
          >
            返回首頁
          </Link>
          <Link
            href="/forum"
            className="min-h-[44px] inline-flex items-center justify-center px-6 py-2.5 rounded-full border border-gray-200 dark:border-gray-800 text-foreground font-bold text-sm hover:bg-muted transition-colors"
          >
            前往論壇
          </Link>
        </div>
      </div>
    </div>
  );
}
