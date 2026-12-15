'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Search, X } from 'lucide-react';
import { useState, FormEvent } from 'react';

export default function ForumSearchInput() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlQuery = searchParams.get('q') || '';
  const [prevUrlQuery, setPrevUrlQuery] = useState(urlQuery);
  const [query, setQuery] = useState(urlQuery);

  if (urlQuery !== prevUrlQuery) {
    setPrevUrlQuery(urlQuery);
    setQuery(urlQuery);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams(searchParams.toString());
    params.delete('page');
    if (query.trim()) {
      params.set('q', query.trim());
    } else {
      params.delete('q');
    }
    const qs = params.toString();
    router.push(`/forum${qs ? `?${qs}` : ''}`);
  }

  function handleClear() {
    setQuery('');
    const params = new URLSearchParams(searchParams.toString());
    params.delete('q');
    params.delete('page');
    const qs = params.toString();
    router.push(`/forum${qs ? `?${qs}` : ''}`);
  }

  return (
    <form onSubmit={handleSubmit} className="relative w-full md:w-72">
      <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground w-4 h-4 pointer-events-none" />
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="搜尋關鍵字..."
        aria-label="搜尋議題關鍵字"
        className="w-full bg-white dark:bg-[#111111] border border-gray-200 dark:border-gray-800 rounded-full py-3 min-h-[44px] pl-11 pr-12 focus:outline-none focus:border-primary transition-colors text-base sm:text-sm text-foreground"
      />
      {query && (
        <button
          type="button"
          onClick={handleClear}
          aria-label="清除搜尋"
          className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </form>
  );
}
