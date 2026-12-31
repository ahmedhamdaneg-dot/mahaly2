import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { LEGAL_DRAFT_NOTICE } from '../utils/legal';

export interface LegalDraftBannerProps {
  text?: string;
  compact?: boolean;
  className?: string;
}

export const LegalDraftBanner: React.FC<LegalDraftBannerProps> = ({
  text = LEGAL_DRAFT_NOTICE,
  compact = false,
  className = '',
}) => {
  return (
    <div
      role="note"
      data-testid="legal-draft-banner"
      className={`flex items-start sm:items-center gap-2.5 rounded-xl border border-amber-300 dark:border-amber-700/80 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 ${
        compact ? 'px-3 py-2 text-xs' : 'px-4 py-3 text-xs sm:text-sm'
      } ${className}`}
    >
      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
      <span className="font-extrabold leading-6">{text}</span>
    </div>
  );
};
