'use client';

import { useEffect, useState } from 'react';

interface SanitizedContentProps {
  content: string;
  className?: string;
}

export function SanitizedContent({ content, className }: SanitizedContentProps) {
  const [sanitizedHtml, setSanitizedHtml] = useState<string>(content);

  useEffect(() => {
    if (!content) return;
    import('isomorphic-dompurify').then((DOMPurify) => {
      const clean = DOMPurify.default.sanitize(content);
      setSanitizedHtml(clean);
    });
  }, [content]);

  return (
    <div
      className={className}
      dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
    />
  );
}
