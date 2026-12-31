export type LegalDocumentId = 'saas_contract' | 'privacy' | 'terms';

export interface LegalDocumentVersion {
  version: string;
  title: string;
  content: string;
  updatedAt: string;
  updatedBy: string;
  changeNote: string;
}

export interface LegalDocumentRecord {
  id: LegalDocumentId;
  title: string;
  draftBanner: string;
  currentVersion: string;
  content: string;
  updatedAt: string;
  updatedBy: string;
  versions: LegalDocumentVersion[];
}

export type LegalDocumentsMap = Record<LegalDocumentId, LegalDocumentRecord>;

export interface LegalAcceptanceRecord {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  userRole: string;
  clientId: string;
  storeName: string;
  acceptedAt: string;
  privacyVersion: string;
  termsVersion: string;
  deviceSummary: string;
  deviceId: string;
  userAgent: string;
}

export interface ContractTemplateVariables {
  providerName: string;
  providerCommercialReg: string;
  providerAddress: string;
  providerPhone: string;
  providerEmail: string;
  clientStoreName: string;
  clientContactName: string;
  clientPhone: string;
  clientEmail: string;
  clientGovernorate: string;
  clientActivity: string;
  planName: string;
  planPrice: string;
  planCurrency: string;
  planDuration: string;
  maxUsers: string;
  maxBranches: string;
  maxDevices: string;
  startDate: string;
  endDate: string;
  contractDate: string;
  contractNumber: string;
  competentCourt: string;
}

export interface LineDiffEntry {
  type: 'same' | 'added' | 'removed';
  text: string;
  oldLineNo?: number;
  newLineNo?: number;
}
