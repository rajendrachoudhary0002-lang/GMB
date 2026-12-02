export type UserRole = 'super_admin' | 'support_admin' | 'customer' | 'agency';
export type TenantStatus = 'active' | 'suspended' | 'trial';
export type ProfileRequestStatus = 'pending' | 'approved' | 'rejected' | 'clarification_requested' | 'cancelled';
export type PostStatus = 'draft' | 'approved' | 'scheduled' | 'published' | 'failed';
export type ReplyStatus = 'unreplied' | 'draft' | 'approved' | 'published';

export interface TenantPreferences {
  language: string;
  postFrequency: 'weekly' | 'biweekly' | 'twice_weekly';
  approvalMode: 'draft_approval' | 'permitted_auto';
  autoReplyOptIn: boolean;
}

export interface Tenant {
  id: string;
  name: string;
  status: TenantStatus;
  planId: string;
  maxActiveGmbProfiles: number;
  nicheId: string;
  city: string;
  serviceArea: string;
  onboardingCompleted: boolean;
  onboardingStep: number;
  automationPaused: boolean;
  preferences: TenantPreferences;
  createdAt: string;
  renewalAt: string;
}

export interface SafeUser {
  id: string;
  tenantId: string | null;
  name: string;
  email: string;
  mobile: string;
  role: UserRole;
  status: 'active' | 'suspended';
  mfaEnabled: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface GoogleConnection {
  id: string;
  tenantId: string;
  googleSubject: string;
  googleEmail: string;
  scopes: string[];
  status: 'connected' | 'revoked' | 'expired';
  connectedAt: string;
  revokedAt: string | null;
}

export interface EligibleLocation {
  googleLocationId: string;
  displayName: string;
  category: string;
  address: string;
  phone: string;
  website: string;
  verificationState: 'Verified' | 'Pending Verification';
}

export interface BusinessProfile {
  id: string;
  tenantId: string;
  googleLocationId: string;
  displayName: string;
  category: string;
  address: string;
  serviceArea: string;
  phone: string;
  website: string;
  hours: string;
  description: string;
  attributes: string[];
  services: string[];
  status: 'active' | 'disconnected';
  isPrimary: boolean;
  healthScore: number;
  lastSyncedAt: string;
  createdAt: string;
}

export interface ProfileAccessRequest {
  id: string;
  tenantId: string;
  tenantName: string;
  requestedLocationId: string;
  requestedLocationName: string;
  status: ProfileRequestStatus;
  reason: string;
  adminNote: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface Plan {
  id: string;
  name: string;
  audience: string;
  monthlyPrice: number;
  yearlyPrice: number;
  gmbLocations: number;
  postsPerMonth: number;
  trackedKeywords: number;
  aiCreditsMonthly: number;
  configurable: boolean;
  features: string[];
}

export interface SubscriptionInvoice {
  id: string;
  tenantId: string;
  tenantName: string;
  planId: string;
  amount: number;
  currency: string;
  status: 'paid' | 'pending' | 'overdue';
  periodLabel: string;
  issuedAt: string;
}

export interface NicheTemplate {
  id: string;
  category: string;
  subcategories: string[];
  services: string[];
  keywordSeeds: string[];
  postThemes: string[];
  faqs: string[];
  tone: string;
  complianceRules: string;
  auditChecklist: string[];
  updatedAt: string;
}

export interface SeoAuditItem {
  id: string;
  tenantId: string;
  profileId: string;
  category: 'Profile' | 'Categories' | 'Services' | 'Description' | 'Photos';
  title: string;
  recommendation: string;
  priority: 'high' | 'medium' | 'low';
  status: 'pending' | 'approved' | 'dismissed' | 'applied';
  createdAt: string;
}

export interface KeywordEntry {
  id: string;
  tenantId: string;
  profileId: string;
  keyword: string;
  type: 'primary' | 'secondary' | 'niche' | 'geo';
  groupTag: string;
  geoPoint: string;
  observedRank: number | null;
  previousRank: number | null;
  dataSource: string;
  methodology: string;
  checkedAt: string;
  competitorTop: string;
}

export interface PostItem {
  id: string;
  tenantId: string;
  profileId: string;
  title: string;
  caption: string;
  cta: string;
  imagePrompt: string;
  language: string;
  tone: string;
  status: PostStatus;
  scheduledAt: string | null;
  publishedAt: string | null;
  promptVersion: string;
  approvedBy: string | null;
  apiResponse: string | null;
  retryCount: number;
  flaggedReason: string | null;
  createdAt: string;
}

export interface ReviewItem {
  id: string;
  tenantId: string;
  profileId: string;
  reviewerName: string;
  starRating: number;
  comment: string;
  sentiment: 'positive' | 'neutral' | 'negative';
  flaggedSensitive: boolean;
  replyDraft: string | null;
  replyStatus: ReplyStatus;
  repliedAt: string | null;
  reviewedAt: string;
  approvedBy: string | null;
}

export interface PhotoItem {
  id: string;
  tenantId: string;
  profileId: string;
  category: 'Exterior' | 'Interior' | 'Team' | 'Services' | 'Products';
  caption: string;
  status: 'recommended' | 'uploaded' | 'verified';
  uploadedAt: string | null;
}

export interface CompetitorEntry {
  id: string;
  tenantId: string;
  profileId: string;
  name: string;
  primaryCategory: string;
  servicesCount: number;
  rating: number;
  reviewCount: number;
  postsPerMonth: number;
  lastObservedAt: string;
  dataSource: string;
}

export interface PerformanceDay {
  date: string;
  views: number;
  searches: number;
  calls: number;
  websiteClicks: number;
  directionRequests: number | null; // Demonstrates clearly handling unavailable metrics
}

export interface SupportTicket {
  id: string;
  tenantId: string;
  tenantName: string;
  userEmail: string;
  subject: string;
  message: string;
  priority: 'low' | 'medium' | 'high';
  status: 'open' | 'in_progress' | 'resolved';
  adminReply: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  actorEmail: string;
  actorRole: UserRole | 'public';
  tenantId: string | null;
  action: string;
  metadata: Record<string, unknown>;
  tokens: number;
  costUsd: number;
  createdAt: string;
}

export interface DataDeletionRequest {
  id: string;
  tenantId: string | null;
  email: string;
  reason: string;
  status: 'received' | 'processing' | 'completed';
  createdAt: string;
}

export interface AiConfig {
  model: string;
  promptVersion: string;
  defaultApprovalRequired: boolean;
  bannedClaims: string[];
  globalMonthlyTokenCap: number;
  systemGuardrailNote: string;
}

export interface SystemSettings {
  brandName: string;
  supportEmail: string;
  defaultTrialDays: number;
  enforceOneGmbGlobally: boolean;
  dataRetentionDays: number;
}

export interface TenantUsage {
  tenantId: string;
  month: string;
  postsCreated: number;
  keywordsTracked: number;
  aiCreditsUsed: number;
  tokensUsed: number;
}

export interface AuthSessionResponse {
  token: string;
  user: SafeUser;
  tenant: Tenant | null;
}

export interface BootstrapStatus {
  needsAdminSetup: boolean;
  brandName: string;
}
