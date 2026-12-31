import React from 'react';
import {
  InvoiceHeaderConfig,
  InvoiceHeaderLayout,
  InvoiceLogoSize,
  InvoiceTemplate,
  StoreSettings,
} from '../types/store';
import { StoreLogo } from './StoreLogo';

export interface InvoiceHeaderBlockProps {
  template: InvoiceTemplate;
  settings: StoreSettings;
  logoUrl?: string;
  allowLogo?: boolean;
  isCompact?: boolean;
  invLang?: 'ar' | 'en' | 'bilingual';
  invoiceTypeBadge?: string | null;
}

export function resolveInvoiceHeaderConfig(
  cfg?: InvoiceHeaderConfig
): Required<
  Pick<
    InvoiceHeaderConfig,
    | 'layout'
    | 'logoSize'
    | 'showStoreName'
    | 'showSubtitle'
    | 'showHeaderText'
    | 'showAddress'
    | 'showPhone'
    | 'showTaxNumber'
  >
> &
  Pick<
    InvoiceHeaderConfig,
    | 'storeNameOverride'
    | 'subtitleOverride'
    | 'addressOverride'
    | 'phoneOverride'
    | 'taxNumberOverride'
  > {
  return {
    layout: cfg?.layout || 'centered',
    logoSize: cfg?.logoSize || 'md',
    showStoreName: cfg?.showStoreName !== false,
    showSubtitle: cfg?.showSubtitle !== false,
    showHeaderText: cfg?.showHeaderText !== false,
    showAddress: cfg?.showAddress !== false,
    showPhone: cfg?.showPhone !== false,
    showTaxNumber: cfg?.showTaxNumber !== false,
    storeNameOverride: cfg?.storeNameOverride,
    subtitleOverride: cfg?.subtitleOverride,
    addressOverride: cfg?.addressOverride,
    phoneOverride: cfg?.phoneOverride,
    taxNumberOverride: cfg?.taxNumberOverride,
  };
}

function getLogoClasses(size: InvoiceLogoSize, isCompact: boolean): string {
  if (isCompact) {
    if (size === 'sm') return 'w-7 h-7';
    if (size === 'lg') return 'w-12 h-12';
    return 'w-9 h-9';
  }
  if (size === 'sm') return 'w-9 h-9';
  if (size === 'lg') return 'w-16 h-16';
  return 'w-12 h-12';
}

export const InvoiceHeaderBlock: React.FC<InvoiceHeaderBlockProps> = ({
  template,
  settings,
  logoUrl,
  allowLogo = true,
  isCompact = false,
  invLang = 'ar',
  invoiceTypeBadge = null,
}) => {
  const cfg = resolveInvoiceHeaderConfig(template.headerConfig);
  const layout: InvoiceHeaderLayout = cfg.layout;
  const effectiveLogo = logoUrl ?? settings.logoUrl;
  const shouldShowLogo = template.showLogo && allowLogo;
  const logoClass = getLogoClasses(cfg.logoSize, isCompact);

  const lbl = (ar: string, en: string) => {
    if (invLang === 'en') return en;
    if (invLang === 'bilingual') return `${ar} / ${en}`;
    return ar;
  };

  const storeName = cfg.storeNameOverride?.trim() || settings.storeName;
  const subtitle = cfg.subtitleOverride?.trim() || settings.storeSubtitle;
  const address = cfg.addressOverride?.trim() || settings.address;
  const phone = cfg.phoneOverride?.trim() || settings.phone;
  const taxNumber = cfg.taxNumberOverride?.trim() || settings.taxNumber;
  const headerText = template.headerText;

  const contactLine = [
    cfg.showAddress && address ? address : null,
    cfg.showPhone && phone ? (
      <span key="phone" className="tabular-nums">
        {lbl('ت', 'Tel')}: <span dir="ltr">{phone}</span>
      </span>
    ) : null,
  ].filter(Boolean);

  const hasTaxLine = Boolean(cfg.showTaxNumber && taxNumber);
  const metaSize = `${Math.max(9, template.fontSize - 2)}px`;
  const subSize = `${Math.max(9, template.fontSize - 1)}px`;
  const titleSize = `${template.fontSize + (isCompact ? 3 : 5)}px`;

  if (layout === 'banner') {
    return (
      <div
        className={`rounded-xl text-white ${isCompact ? 'p-3' : 'p-4'}`}
        style={{ backgroundColor: template.primaryColor }}
      >
        <div
          className={`flex ${
            isCompact ? 'flex-col items-center text-center gap-2' : 'items-center justify-between gap-4'
          }`}
        >
          <div
            className={`flex items-center gap-3 min-w-0 ${
              isCompact ? 'flex-col text-center' : 'text-start'
            }`}
          >
            {shouldShowLogo && (
              <div className="bg-white rounded-xl p-1.5 shadow-xs shrink-0 inline-flex items-center justify-center">
                <StoreLogo className={logoClass} logoUrl={effectiveLogo} />
              </div>
            )}
            <div className="min-w-0 space-y-0.5">
              {cfg.showStoreName && storeName && (
                <div className="flex flex-wrap items-center gap-2 justify-center sm:justify-start">
                  <h2 className="font-extrabold leading-tight" style={{ fontSize: titleSize }}>
                    {storeName}
                  </h2>
                  {invoiceTypeBadge && (
                    <span className="px-2 py-0.5 rounded-md bg-white/20 text-white font-bold text-[10px] border border-white/30">
                      {invoiceTypeBadge}
                    </span>
                  )}
                </div>
              )}
              {cfg.showSubtitle && subtitle && (
                <p className="opacity-90 leading-snug" style={{ fontSize: subSize }}>
                  {subtitle}
                </p>
              )}
              {cfg.showHeaderText && headerText && (
                <p className="font-bold opacity-95" style={{ fontSize: subSize }}>
                  {headerText}
                </p>
              )}
            </div>
          </div>

          {(contactLine.length > 0 || hasTaxLine) && (
            <div
              className={`space-y-0.5 opacity-95 shrink-0 ${
                isCompact ? 'text-center border-t border-white/25 pt-2 w-full' : 'text-end'
              }`}
              style={{ fontSize: metaSize }}
            >
              {cfg.showAddress && address && <div>{address}</div>}
              {cfg.showPhone && phone && (
                <div className="tabular-nums">
                  {lbl('ت', 'Tel')}: <span dir="ltr">{phone}</span>
                </div>
              )}
              {hasTaxLine && (
                <div className="font-semibold tabular-nums">
                  {lbl('الرقم الضريبي', 'Tax No.')}: {taxNumber}
                  {settings.taxActivityCode
                    ? ` · ${lbl('كود النشاط', 'Activity')}: ${settings.taxActivityCode}`
                    : ''}
                  {settings.branchTaxCode
                    ? ` · ${lbl('فرع', 'Branch')}: ${settings.branchTaxCode}`
                    : ''}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (layout === 'split') {
    return (
      <div
        className={`border-b-2 pb-3 flex gap-3 ${isCompact ? 'flex-col' : 'flex-row items-center justify-between'}`}
        style={{ borderColor: template.primaryColor }}
      >
        <div className="flex items-center gap-3 min-w-0 text-start">
          {shouldShowLogo && (
            <div className="shrink-0 inline-flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-1.5">
              <StoreLogo className={logoClass} logoUrl={effectiveLogo} />
            </div>
          )}
          <div className="min-w-0 space-y-0.5">
            {cfg.showStoreName && storeName && (
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  className="font-extrabold leading-tight"
                  style={{ color: template.primaryColor, fontSize: titleSize }}
                >
                  {storeName}
                </h2>
                {invoiceTypeBadge && (
                  <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-bold text-[10px] border border-blue-200">
                    {invoiceTypeBadge}
                  </span>
                )}
              </div>
            )}
            {cfg.showSubtitle && subtitle && (
              <p className="opacity-75 leading-snug" style={{ fontSize: subSize }}>
                {subtitle}
              </p>
            )}
            {cfg.showHeaderText && headerText && (
              <p
                className="font-bold"
                style={{ color: template.primaryColor, fontSize: subSize }}
              >
                {headerText}
              </p>
            )}
          </div>
        </div>

        {(contactLine.length > 0 || hasTaxLine) && (
          <div
            className={`space-y-0.5 opacity-80 ${isCompact ? 'text-start' : 'text-end shrink-0'}`}
            style={{ fontSize: metaSize }}
          >
            {cfg.showAddress && address && <div>{address}</div>}
            {cfg.showPhone && phone && (
              <div className="tabular-nums">
                {lbl('ت', 'Tel')}: <span dir="ltr">{phone}</span>
              </div>
            )}
            {hasTaxLine && (
              <div className="font-semibold tabular-nums" style={{ color: template.primaryColor }}>
                {lbl('الرقم الضريبي', 'Tax No.')}: {taxNumber}
                {settings.taxActivityCode
                  ? ` · ${lbl('كود النشاط', 'Activity')}: ${settings.taxActivityCode}`
                  : ''}
                {settings.branchTaxCode
                  ? ` · ${lbl('فرع', 'Branch')}: ${settings.branchTaxCode}`
                  : ''}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  if (layout === 'compact') {
    return (
      <div
        className="border-b border-slate-300 pb-2.5 space-y-1 text-start"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {shouldShowLogo && (
              <StoreLogo className={logoClass} logoUrl={effectiveLogo} />
            )}
            <div className="min-w-0">
              {cfg.showStoreName && storeName && (
                <h2
                  className="font-extrabold leading-tight break-words"
                  style={{ color: template.primaryColor, fontSize: `${template.fontSize + 2}px` }}
                >
                  {storeName}
                </h2>
              )}
              {cfg.showHeaderText && headerText && (
                <p className="font-bold opacity-80 break-words" style={{ fontSize: metaSize }}>
                  {headerText}
                </p>
              )}
            </div>
          </div>
          {invoiceTypeBadge && (
            <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-bold text-[10px] border border-blue-200 shrink-0">
              {invoiceTypeBadge}
            </span>
          )}
        </div>
        {cfg.showSubtitle && subtitle && (
          <p className="opacity-70" style={{ fontSize: metaSize }}>
            {subtitle}
          </p>
        )}
        {(contactLine.length > 0 || hasTaxLine) && (
          <div
            className="flex flex-wrap items-center gap-x-2 gap-y-0.5 opacity-75 tabular-nums"
            style={{ fontSize: metaSize }}
          >
            {cfg.showAddress && address && <span>{address}</span>}
            {cfg.showPhone && phone && (
              <span>
                {lbl('ت', 'Tel')}: <span dir="ltr">{phone}</span>
              </span>
            )}
            {hasTaxLine && (
              <span className="font-semibold">
                {lbl('الرقم الضريبي', 'Tax No.')}: {taxNumber}
                {settings.taxActivityCode ? ` · ${lbl('كود النشاط', 'Activity')}: ${settings.taxActivityCode}` : ''}
                {settings.branchTaxCode ? ` · ${lbl('فرع', 'Branch')}: ${settings.branchTaxCode}` : ''}
              </span>
            )}
          </div>
        )}
      </div>
    );
  }

  // Default: 'centered'
  return (
    <div
      className="text-center border-b border-dashed pb-3"
      style={{ borderColor: template.primaryColor }}
    >
      {shouldShowLogo && (
        <div className="inline-flex items-center justify-center mb-1.5">
          <StoreLogo className={logoClass} logoUrl={effectiveLogo} />
        </div>
      )}
      {cfg.showStoreName && storeName && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <h2
            className="font-extrabold"
            style={{
              color: template.primaryColor,
              fontSize: titleSize,
            }}
          >
            {storeName}
          </h2>
          {invoiceTypeBadge && (
            <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-bold text-[10px] border border-blue-200">
              {invoiceTypeBadge}
            </span>
          )}
        </div>
      )}
      {cfg.showSubtitle && subtitle && (
        <p className="opacity-75" style={{ fontSize: subSize }}>
          {subtitle}
        </p>
      )}
      {cfg.showHeaderText && headerText && (
        <p
          className="font-bold mt-1"
          style={{
            color: template.primaryColor,
            fontSize: subSize,
          }}
        >
          {headerText}
        </p>
      )}
      {contactLine.length > 0 && (
        <p className="opacity-75 mt-1 tabular-nums" style={{ fontSize: metaSize }}>
          {cfg.showAddress && address ? address : null}
          {cfg.showAddress && address && cfg.showPhone && phone ? ' · ' : null}
          {cfg.showPhone && phone ? (
            <>
              {lbl('ت', 'Tel')}: <span dir="ltr">{phone}</span>
            </>
          ) : null}
        </p>
      )}
      {hasTaxLine && (
        <p
          className="opacity-80 tabular-nums font-semibold"
          style={{ fontSize: metaSize }}
        >
          {lbl('الرقم الضريبي', 'Tax No.')}: {taxNumber}
          {settings.taxActivityCode
            ? ` · ${lbl('كود النشاط', 'Activity Code')}: ${settings.taxActivityCode}`
            : ''}
          {settings.branchTaxCode
            ? ` · ${lbl('فرع', 'Branch')}: ${settings.branchTaxCode}`
            : ''}
        </p>
      )}
    </div>
  );
};
