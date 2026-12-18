'use client';

import DOMPurify from 'isomorphic-dompurify';

interface SanitizedContentProps {
  content: string;
  className?: string;
}

const ALLOWED_TAGS = [
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'del',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'ul',
  'ol',
  'li',
  'blockquote',
  'pre',
  'code',
  'a',
  'img',
  'hr',
  'span',
  'div',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
];

const ALLOWED_ATTR = ['href', 'target', 'rel', 'src', 'alt', 'title', 'class'];

const ALLOWED_URI_REGEXP =
  /^(?:(?:https?|mailto):|\/(?!\/)|data:image\/(?:png|jpeg|jpg|gif|webp);base64,)/i;

const SAFE_LINK_URI_REGEXP = /^(?:(?:https?|mailto):|\/(?!\/))/i;

let linkHookRegistered = false;

function ensureSafeLinkHook() {
  if (linkHookRegistered) return;
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') {
      const href = node.getAttribute('href');
      if (href && !SAFE_LINK_URI_REGEXP.test(href.trim())) {
        node.removeAttribute('href');
      }
      if (node.getAttribute('target') === '_blank') {
        node.setAttribute('rel', 'noopener noreferrer');
      }
    }
    if (node.tagName === 'IMG') {
      const src = node.getAttribute('src');
      if (src && !ALLOWED_URI_REGEXP.test(src.trim())) {
        node.removeAttribute('src');
      }
    }
  });
  linkHookRegistered = true;
}

export function SanitizedContent({ content, className }: SanitizedContentProps) {
  ensureSafeLinkHook();
  const sanitizedHtml = content
    ? DOMPurify.sanitize(content, {
        ALLOWED_TAGS,
        ALLOWED_ATTR,
        ADD_URI_SAFE_ATTR: ['target', 'rel'],
        ALLOW_DATA_ATTR: false,
        ALLOWED_URI_REGEXP,
      })
    : '';

  return (
    <div
      className={`break-words [overflow-wrap:anywhere] [&_table]:block [&_table]:overflow-x-auto [&_table]:max-w-full [&_pre]:overflow-x-auto [&_pre]:max-w-full [&_img]:max-w-full [&_img]:h-auto ${className || ''}`}
      dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
    />
  );
}

