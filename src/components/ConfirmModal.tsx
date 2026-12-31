import React from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { InteractiveIconButton } from './InteractiveIconButton';
import { useI18n } from '../i18n';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger = true,
  onConfirm,
  onCancel,
}) => {
  const { t } = useI18n();
  const resolvedConfirm = confirmLabel ?? (danger ? t('confirm.deleteTitle') : t('confirm.defaultConfirm'));
  const resolvedCancel = cancelLabel ?? t('confirm.defaultCancel');
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-blue-100 shadow-2xl w-full max-w-md overflow-hidden">
        <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span
              className={`w-7 h-7 rounded-lg inline-flex items-center justify-center ${
                danger ? 'bg-rose-100 text-rose-600' : 'bg-blue-100 text-blue-600'
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
            </span>
            <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          </div>
          <InteractiveIconButton
            onClick={onCancel}
            className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
          >
            <X className="w-4 h-4" />
          </InteractiveIconButton>
        </div>

        <div className="p-5 text-xs text-slate-700 leading-relaxed">{message}</div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            {resolvedCancel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 text-xs font-bold text-white rounded-lg shadow-xs cursor-pointer ${
              danger
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {resolvedConfirm}
          </button>
        </div>
      </div>
    </div>
  );
};
