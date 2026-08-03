'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Search } from 'lucide-react';
import { useState, FormEvent } from 'react';

export default function ForumSearchInput() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(searchParams.get('q') || '');

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams(searchParams.toString());
    if (query.trim()) {
      params.set('q', query.trim());
    } else {
      params.delete('q');
    }
    router.push(`/forum?${params.toString()}`);
  }

  return (
    <form onSubmit={handleSubmit} className="relative w-full md:w-72">
      <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground w-4 h-4" />
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="搜尋關鍵字..."
        className="w-full bg-white dark:bg-[#111111] border border-gray-200 dark:border-gray-800 rounded-full py-3 pl-11 pr-4 focus:outline-none focus:border-primary transition-colors text-sm text-foreground"
      />
    </form>
  );
}
