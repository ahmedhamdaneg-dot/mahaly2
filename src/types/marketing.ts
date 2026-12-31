import { PrimaryAccentColor } from './store';
import { LicensePlan } from './platform';

export type MarketingSectionKey =
  | 'hero'
  | 'problems'
  | 'features'
  | 'activities'
  | 'gallery'
  | 'pricing'
  | 'steps'
  | 'faq'
  | 'testimonials';

export interface MarketingPlanItem {
  id: string;
  name: string;
  subtitle: string;
  price: number;
  currency: string;
  durationLabel: string;
  durationDays: number;
  licensePlan: LicensePlan;
  maxUsers: string;
  maxBranches: string;
  features: string[];
  popular: boolean;
  ctaLabel: string;
  active: boolean;
}

export interface MarketingProblemSolutionItem {
  id: string;
  problemTitle: string;
  problemDesc: string;
  solutionTitle: string;
  solutionDesc: string;
}

export interface MarketingGalleryItem {
  id: string;
  title: string;
  caption: string;
  imageUrl: string;
  category: string;
}

export interface MarketingFaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface MarketingTestimonialItem {
  id: string;
  name: string;
  role: string;
  storeName: string;
  quote: string;
  metric: string;
}

export interface MarketingSiteConfig {
  id: string;
  brandName: string;
  brandTagline: string;
  heroTitle: string;
  heroSubtitle: string;
  heroImageUrl: string;
  primaryCtaLabel: string;
  secondaryCtaLabel: string;
  accentColor: PrimaryAccentColor;
  contactPhone: string;
  contactWhatsapp: string;
  contactEmail: string;
  contactAddress: string;
  copyrightText: string;
  privacyTitle: string;
  privacyContent: string;
  privacyUpdatedAt: string;
  termsTitle: string;
  termsContent: string;
  termsUpdatedAt: string;
  sections: Record<MarketingSectionKey, boolean>;
  problemSolutions: MarketingProblemSolutionItem[];
  gallery: MarketingGalleryItem[];
  plans: MarketingPlanItem[];
  faqs: MarketingFaqItem[];
  testimonials: MarketingTestimonialItem[];
  updatedAt: string;
}

export type SubscriptionRequestStatus =
  | 'new'
  | 'contacted'
  | 'trial_active'
  | 'subscribed'
  | 'rejected';

export interface SubscriptionRequestRecord {
  id: string;
  requestNumber: string;
  storeName: string;
  contactName: string;
  phone: string;
  whatsapp: string;
  email: string;
  governorate: string;
  activity: string;
  expectedUsers: number;
  planId: string;
  planName: string;
  notes: string;
  consentAccepted: boolean;
  status: SubscriptionRequestStatus;
  ownerNotes: string;
  convertedClientId: string;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionRequestInput {
  storeName: string;
  contactName: string;
  phone: string;
  whatsapp: string;
  email: string;
  governorate: string;
  activity: string;
  expectedUsers: number;
  planId: string;
  planName: string;
  notes: string;
  consentAccepted: boolean;
  websiteTrap?: string; // Honeypot field (must stay empty)
}

export type SaaSClientStatus = 'trial' | 'active' | 'suspended';

export type ClientApprovalStatus = 'pending' | 'approved' | 'blocked';

export type ApprovalStartMode = 'from_approval' | 'from_creation';

export interface SubscriptionHistoryEntry {
  id: string;
  date: string;
  actor: string;
  action:
    | 'extend'
    | 'reduce'
    | 'manual_date'
    | 'plan_change'
    | 'grace_change'
    | 'approval_start'
    | 'undo';
  previousStartDate: string;
  previousEndDate: string;
  newStartDate: string;
  newEndDate: string;
  previousPlan: LicensePlan;
  newPlan: LicensePlan;
  previousGraceDays: number;
  newGraceDays: number;
  reason?: string;
  undone?: boolean;
  undoneAt?: string;
}

export interface SaaSClientRecord {
  id: string;
  requestId: string;
  requestNumber: string;
  storeName: string;
  contactName: string;
  phone: string;
  whatsapp: string;
  email: string;
  governorate: string;
  activity: string;
  planId: string;
  planName: string;
  licensePlan: LicensePlan;
  maxUsers: number;
  maxBranches: number;
  trialDays: number;
  startDate: string;
  endDate: string;
  graceDays?: number;
  status: SaaSClientStatus;
  approvalStatus?: ClientApprovalStatus;
  approvalStartMode?: ApprovalStartMode;
  approvedAt?: string;
  approvedBy?: string;
  blockedAt?: string;
  blockedReason?: string;
  archived?: boolean;
  archivedAt?: string;
  subscriptionHistory?: SubscriptionHistoryEntry[];
  credentialsUpdatedBySupportAt?: string;
  credentialsUpdatedNoticeSeenAt?: string;
  businessProfileId?: string;
  notes: string;
  createdAt: string;
  updatedAt?: string;
}

export interface TenantStatusProjection {
  tenantId: string;
  approvalStatus: ClientApprovalStatus;
  blockedReason?: string;
  licensePlan?: LicensePlan;
  startDate?: string;
  endDate?: string;
  graceDays?: number;
  suspended?: boolean;
  archived?: boolean;
  credentialsUpdatedBySupportAt?: string;
  updatedAt: string;
}
