/**
 * AdminAccessNotice
 * Spec 017 — Aviso reutilizable de alcance del rol en el panel administrativo.
 * Compatible con Modo Claro y Modo Oscuro mediante tokens `--admin-*` y contraste WCAG AA.
 */

import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

export interface AdminAccessNoticeProps {
  children: ReactNode;
  tone?: 'info' | 'neutral';
  className?: string;
}

export function AdminAccessNotice({ children, tone = 'info', className }: AdminAccessNoticeProps) {
  return (
    <output
      aria-live="polite"
      className={cn(
        'flex items-start gap-3 rounded-xl border px-4 py-3 text-xs leading-relaxed',
        tone === 'info'
          ? 'border-[#0055AA]/30 bg-[var(--admin-primary-soft)] text-[var(--admin-text)]'
          : 'border-[var(--admin-border)] bg-[var(--admin-surface-muted)] text-[var(--admin-text-secondary)]',
        className,
      )}
    >
      <svg
        aria-hidden="true"
        className="w-4 h-4 mt-0.5 shrink-0 text-[var(--admin-primary-text)]"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="10" />
        <line x1="12" y1="16" x2="12" y2="12" />
        <line x1="12" y1="8" x2="12.01" y2="8" />
      </svg>
      <span className="min-w-0 flex-1 block">{children}</span>
    </output>
  );
}
