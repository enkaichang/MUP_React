import React from 'react';
import { ShieldAlert, Info } from 'lucide-react';

interface PostingTermsNoticeProps {
  variant?: 'card' | 'compact' | 'minimal';
  className?: string;
}

export default function PostingTermsNotice({
  variant = 'card',
  className = '',
}: PostingTermsNoticeProps) {
  if (variant === 'minimal') {
    return (
      <div className={`flex items-start gap-1.5 text-[11px] text-muted-foreground/80 leading-tight ${className}`}>
        <Info className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
        <p>
          發文須知：平台禁止發表仇恨與侵權言論，並有權移除違規內容；發文者言論自負法律責任，與平台無關。
        </p>
      </div>
    );
  }

  if (variant === 'compact') {
    return (
      <div
        className={`bg-amber-500/5 dark:bg-amber-500/10 border border-amber-500/20 dark:border-amber-500/30 rounded-2xl p-3.5 sm:p-4 text-xs text-muted-foreground ${className}`}
      >
        <div className="flex items-center gap-2 mb-1.5 font-bold text-amber-700 dark:text-amber-400">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>發文規範與聲明</span>
        </div>
        <ul className="list-disc list-inside space-y-1 pl-0.5 leading-relaxed text-foreground/80 text-[11px] sm:text-xs">
          <li>平台有權刪除侵害他人權益之言論，平台禁止發表仇恨、侵害他人權利之言論。</li>
          <li>用戶發文僅代表其個人立場，發文者自負法律責任，與平台無關。</li>
        </ul>
      </div>
    );
  }

  // Default 'card' variant
  return (
    <div
      className={`bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900/40 rounded-2xl p-5 text-sm ${className}`}
    >
      <div className="flex items-center gap-2.5 mb-2.5 font-bold text-amber-800 dark:text-amber-300">
        <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
        <span className="text-base tracking-wide font-display">發文守則與免責聲明</span>
      </div>
      <ul className="list-disc list-inside space-y-1.5 pl-1 leading-relaxed text-muted-foreground text-xs sm:text-sm">
        <li>
          <span className="font-semibold text-foreground/90">規範提醒：</span>
          平台有權刪除侵害他人權益之言論，平台禁止發表仇恨、侵害他人權利之言論。
        </li>
        <li>
          <span className="font-semibold text-foreground/90">法律責任：</span>
          用戶發文僅代表其個人立場，發文者自負法律責任，與平台無關。
        </li>
      </ul>
    </div>
  );
}
