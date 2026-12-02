import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  CalendarDays,
  Check,
  CreditCard,
  Download,
  FileSearch,
  HelpCircle,
  Image as ImageIcon,
  KeyRound,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  MessageSquareText,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AuditLogEntry,
  BusinessProfile,
  CompetitorEntry,
  EligibleLocation,
  GoogleConnection,
  KeywordEntry,
  NicheTemplate,
  PerformanceDay,
  PhotoItem,
  Plan,
  PostItem,
  ProfileAccessRequest,
  ReviewItem,
  SafeUser,
  SeoAuditItem,
  SubscriptionInvoice,
  SupportTicket,
  Tenant,
  TenantUsage,
} from '../types';
import { apiRequest } from '../lib/api';

export interface CustomerDashboardPayload {
  tenant: Tenant;
  plan: Plan;
  allPlans: Plan[];
  niche: NicheTemplate;
  allNiches: NicheTemplate[];
  usage: TenantUsage;
  connection: GoogleConnection | null;
  eligibleLocations: EligibleLocation[];
  profiles: BusinessProfile[];
  activeProfileCount: number;
  accessRequests: ProfileAccessRequest[];
  seoAudits: SeoAuditItem[];
  keywords: KeywordEntry[];
  posts: PostItem[];
  reviews: ReviewItem[];
  photos: PhotoItem[];
  competitors: CompetitorEntry[];
  performance: PerformanceDay[];
  invoices: SubscriptionInvoice[];
  tickets: SupportTicket[];
  auditLogs: AuditLogEntry[];
  aiPolicy: {
    model: string;
    promptVersion: string;
    defaultApprovalRequired: boolean;
    systemGuardrailNote: string;
  };
}

type CustomerTab =
  | 'overview'
  | 'profile'
  | 'niche'
  | 'seo'
  | 'keywords'
  | 'posts'
  | 'reviews'
  | 'photos'
  | 'competitors'
  | 'reports'
  | 'subscription'
  | 'support';

interface CustomerPortalProps {
  brandName: string;
  user: SafeUser;
  data: CustomerDashboardPayload;
  onRefresh: () => Promise<void>;
  onSignOut: () => void;
}

const NAV_ITEMS: Array<{ id: CustomerTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'profile', label: 'Business Profile', icon: Building2 },
  { id: 'niche', label: 'Niche & Services', icon: Layers },
  { id: 'seo', label: 'AI Local SEO', icon: FileSearch },
  { id: 'keywords', label: 'Keywords & Ranks', icon: KeyRound },
  { id: 'posts', label: 'AI Posts & Calendar', icon: CalendarDays },
  { id: 'reviews', label: 'Reviews & Replies', icon: MessageSquareText },
  { id: 'photos', label: 'Photos & Media', icon: ImageIcon },
  { id: 'competitors', label: 'Competitors', icon: Users },
  { id: 'reports', label: 'Performance Reports', icon: BarChart3 },
  { id: 'subscription', label: 'Subscription & Usage', icon: CreditCard },
  { id: 'support', label: 'Help & Support', icon: HelpCircle },
];

export const CustomerPortal: React.FC<CustomerPortalProps> = ({
  brandName,
  user,
  data,
  onRefresh,
  onSignOut,
}) => {
  const [tab, setTab] = useState<CustomerTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const activeProfiles = useMemo(
    () => data.profiles.filter((p) => p.status === 'active'),
    [data.profiles]
  );
  const primaryProfile = activeProfiles[0] || null;
  const atQuota = activeProfiles.length >= data.tenant.maxActiveGmbProfiles;

  // Profile editor state
  const [profileForm, setProfileForm] = useState<Partial<BusinessProfile> | null>(null);
  const [showProfilePreview, setShowProfilePreview] = useState(false);

  // Extra GMB request modal state
  const [showExtraModal, setShowExtraModal] = useState(false);
  const [reqLocId, setReqLocId] = useState('');
  const [reqLocName, setReqLocName] = useState('');
  const [reqReason, setReqReason] = useState('');

  // Keyword manual form
  const [newKeyword, setNewKeyword] = useState('');
  const [newKwType, setNewKwType] = useState<'primary' | 'secondary' | 'niche' | 'geo'>('secondary');

  // AI Post generator
  const [postTopic, setPostTopic] = useState('');
  const [postLang, setPostLang] = useState(data.tenant.preferences.language || 'English');
  const [postTone, setPostTone] = useState(data.niche.tone || 'Professional & Helpful');
  const [scheduleInputs, setScheduleInputs] = useState<Record<string, string>>({});

  // Review draft edits
  const [reviewEdits, setReviewEdits] = useState<Record<string, string>>({});

  // Photo upload form
  const [photoCat, setPhotoCat] = useState<'Exterior' | 'Interior' | 'Team' | 'Services' | 'Products'>('Exterior');
  const [photoCaption, setPhotoCaption] = useState('');

  // Support ticket form
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [ticketPriority, setTicketPriority] = useState<'low' | 'medium' | 'high'>('medium');

  const runAction = async (key: string, fn: () => Promise<void>, successText?: string) => {
    setBusyKey(key);
    setNotice(null);
    try {
      await fn();
      await onRefresh();
      if (successText) setNotice({ type: 'ok', text: successText });
    } catch (err) {
      setNotice({ type: 'err', text: (err as Error).message });
    } finally {
      setBusyKey(null);
    }
  };

  const openProfileEditor = () => {
    if (!primaryProfile) return;
    setProfileForm({ ...primaryProfile });
    setShowProfilePreview(false);
  };

  const handleSaveProfile = async () => {
    if (!primaryProfile || !profileForm) return;
    await runAction(
      'save-profile',
      async () => {
        await apiRequest(`/api/gmb/profiles/${primaryProfile.id}`, {
          method: 'PATCH',
          body: profileForm,
        });
        setProfileForm(null);
        setShowProfilePreview(false);
      },
      'Business profile updated and synced.'
    );
  };

  const handleConnectLocation = async (locId: string) => {
    await runAction(
      `connect-${locId}`,
      async () => {
        await apiRequest('/api/gmb/connect', {
          method: 'POST',
          body: { googleLocationId: locId },
        });
      },
      'Google Business Profile connected.'
    );
  };

  const handleRequestExtraProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAction(
      'req-extra',
      async () => {
        await apiRequest('/api/profile-access-requests', {
          method: 'POST',
          body: {
            requestedLocationId: reqLocId,
            requestedLocationName: reqLocName || reqLocId,
            reason: reqReason,
          },
        });
        setShowExtraModal(false);
        setReqLocId('');
        setReqLocName('');
        setReqReason('');
      },
      'Extra profile request submitted to Super Admin for review.'
    );
  };

  const handleExportWorkspace = async () => {
    try {
      const payload = await apiRequest<Record<string, unknown>>('/api/tenant/export');
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${data.tenant.id}-export.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setNotice({ type: 'err', text: (err as Error).message });
    }
  };

  const pendingApprovalsCount =
    data.posts.filter((p) => p.status === 'draft').length +
    data.reviews.filter((r) => r.replyStatus === 'draft' || r.replyStatus === 'unreplied').length;

  const creditPct = Math.min(100, Math.round((data.usage.aiCreditsUsed / Math.max(1, data.plan.aiCreditsMonthly)) * 100));
  const activeTabLabel = NAV_ITEMS.find((n) => n.id === tab)?.label || 'Overview';

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#102038] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-[#102038] text-white shrink-0 border-r border-white/10">
        <div className="h-16 px-5 flex items-center border-b border-white/10">
          <span className="font-bold text-base tracking-tight whitespace-nowrap truncate">{brandName}</span>
        </div>

        <div className="px-4 py-4 border-b border-white/10">
          <div className="text-xs text-[#94A3B8]">Customer Workspace</div>
          <div className="text-sm font-semibold text-white truncate mt-0.5">{data.tenant.name}</div>
          <div className="text-xs text-[#5EEAD4] font-mono mt-1 tabular-nums">
            {data.plan.name} · GMB {activeProfiles.length}/{data.tenant.maxActiveGmbProfiles}
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active ? 'bg-[#00A699] text-white' : 'text-[#CBD5E1] hover:bg-[#18304E] hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10">
          <div className="text-xs text-[#CBD5E1] truncate">{user.name}</div>
          <div className="text-xs text-[#94A3B8] truncate">{user.email}</div>
          <button
            type="button"
            onClick={onSignOut}
            className="mt-3 w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#CBD5E1] hover:text-white bg-[#18304E] rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileNavOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-[#102038] text-white flex flex-col z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
              <span className="font-bold text-base">{brandName}</span>
              <button type="button" onClick={() => setMobileNavOpen(false)} className="text-white/80 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium cursor-pointer ${
                      tab === item.id ? 'bg-[#00A699] text-white' : 'text-[#CBD5E1] hover:bg-[#18304E]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/10">
              <button
                type="button"
                onClick={onSignOut}
                className="w-full py-2 text-xs font-semibold bg-[#18304E] text-white rounded-lg cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-[#E2E8F0] px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#102038] cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#64748B] hidden sm:inline truncate">{data.tenant.name}</span>
              <span className="text-[#CBD5E1] hidden sm:inline">/</span>
              <span className="font-semibold text-[#102038] truncate">{activeTabLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => runAction('refresh', async () => {})}
              className="p-2 text-[#475569] hover:text-[#102038] border border-[#E2E8F0] rounded-lg transition-colors cursor-pointer"
              title="Refresh workspace data"
            >
              <RefreshCw className={`w-4 h-4 ${busyKey === 'refresh' ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setTab('posts')}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#00A699] hover:bg-[#008F84] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              New AI Post Draft
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-6xl w-full mx-auto space-y-6">
          {data.tenant.automationPaused && (
            <div className="p-4 rounded-xl bg-[#FEF3C7] border border-[#F5A623] text-[#92400E] text-sm flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>
                Automation is currently paused by platform oversight. You can continue drafting and editing content;
                scheduling and publishing are temporarily held.
              </span>
            </div>
          )}

          {notice && (
            <div
              className={`p-4 rounded-xl text-sm flex items-center justify-between gap-4 ${
                notice.type === 'ok'
                  ? 'bg-[#DCF6F2] text-[#102038] font-medium'
                  : 'bg-red-50 border border-red-200 text-red-700'
              }`}
            >
              <span>{notice.text}</span>
              <button type="button" onClick={() => setNotice(null)} className="text-xs underline cursor-pointer">
                Dismiss
              </button>
            </div>
          )}

          {/* OVERVIEW TAB */}
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
                  <div className="text-xs text-[#64748B]">Active GMB Profiles</div>
                  <div className="font-mono text-2xl font-bold text-[#102038] mt-1 tabular-nums">
                    {activeProfiles.length} / {data.tenant.maxActiveGmbProfiles}
                  </div>
                  <div className="text-xs text-[#475569] mt-1">
                    {atQuota ? 'Quota full · Admin approval for extra' : '1 slot available to connect'}
                  </div>
                </div>
                <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
                  <div className="text-xs text-[#64748B]">Profile Completeness</div>
                  <div className="font-mono text-2xl font-bold text-[#102038] mt-1 tabular-nums">
                    {primaryProfile ? `${primaryProfile.healthScore}%` : '—'}
                  </div>
                  <div className="text-xs text-[#475569] mt-1">
                    {primaryProfile ? primaryProfile.category : 'Connect profile to audit'}
                  </div>
                </div>
                <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
                  <div className="text-xs text-[#64748B]">Items Awaiting Approval</div>
                  <div className="font-mono text-2xl font-bold text-[#102038] mt-1 tabular-nums">
                    {pendingApprovalsCount}
                  </div>
                  <div className="text-xs text-[#475569] mt-1">Draft + human approval active</div>
                </div>
                <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
                  <div className="text-xs text-[#64748B]">Monthly AI Credits</div>
                  <div className="font-mono text-2xl font-bold text-[#102038] mt-1 tabular-nums">
                    {data.usage.aiCreditsUsed} / {data.plan.aiCreditsMonthly}
                  </div>
                  <div className="text-xs text-[#475569] mt-1">{creditPct}% of {data.plan.name} cap used</div>
                </div>
              </div>

              <div className="grid lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-2xl p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-base font-bold text-[#102038]">Prioritized Local SEO Checklist</h2>
                    <button
                      type="button"
                      onClick={() => setTab('seo')}
                      className="text-xs font-semibold text-[#00A699] hover:text-[#008F84] cursor-pointer"
                    >
                      Open AI Local SEO
                    </button>
                  </div>
                  {data.seoAudits.length === 0 ? (
                    <p className="text-sm text-[#64748B]">
                      Connect your Google Business Profile and run an AI Local SEO audit to generate prioritized tasks.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#E2E8F0]">
                      {data.seoAudits.slice(0, 4).map((item) => (
                        <div key={item.id} className="py-3 flex items-start justify-between gap-4">
                          <div>
                            <div className="text-sm font-semibold text-[#102038]">{item.title}</div>
                            <div className="text-xs text-[#64748B] mt-0.5">
                              {item.category} · Priority: {item.priority} · Status: {item.status}
                            </div>
                          </div>
                          {item.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() =>
                                runAction(`audit-${item.id}`, async () => {
                                  await apiRequest(`/api/seo-audits/${item.id}`, {
                                    method: 'PATCH',
                                    body: { status: 'approved' },
                                  });
                                })
                              }
                              className="px-3 py-1.5 text-xs font-semibold text-[#00A699] border border-[#00A699] rounded-lg hover:bg-[#DCF6F2]/40 whitespace-nowrap cursor-pointer"
                            >
                              Approve
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-2xl p-6">
                  <h2 className="text-base font-bold text-[#102038] mb-4">Recent Workspace Audit Trail</h2>
                  <div className="divide-y divide-[#E2E8F0]">
                    {data.auditLogs.slice(0, 6).map((log) => (
                      <div key={log.id} className="py-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-medium text-[#102038] truncate">{log.action}</span>
                          <span className="font-mono text-[#64748B] shrink-0">
                            {new Date(log.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        <div className="text-[#64748B] mt-0.5 truncate">
                          Actor: {log.actorEmail}
                          {log.tokens > 0 ? ` · ${log.tokens} tokens` : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* BUSINESS PROFILE TAB (One-GMB Quota & Approval Workflow) */}
          {tab === 'profile' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-[#102038]">Google Business Profile Connection & Quota</h2>
                  <p className="text-xs text-[#475569] mt-1">
                    OAuth Status:{' '}
                    <strong className="text-[#102038]">
                      {data.connection?.status === 'connected'
                        ? `Connected (${data.connection.googleEmail})`
                        : 'Not Connected / Revoked'}
                    </strong>{' '}
                    · Active Slots:{' '}
                    <span className="font-mono font-semibold text-[#102038] tabular-nums">
                      {activeProfiles.length} / {data.tenant.maxActiveGmbProfiles}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {(!data.connection || data.connection.status !== 'connected') && (
                    <button
                      type="button"
                      onClick={() =>
                        runAction(
                          'oauth-reauth',
                          async () => {
                            await apiRequest('/api/gmb/oauth-consent', {
                              method: 'POST',
                              body: { googleEmail: user.email },
                            });
                          },
                          'Google OAuth consent granted.'
                        )
                      }
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#102038] hover:bg-[#18304E] rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      Authorize Google OAuth
                    </button>
                  )}

                  {atQuota ? (
                    <button
                      type="button"
                      onClick={() => {
                        const unconn = data.eligibleLocations.find(
                          (l) => !activeProfiles.some((p) => p.googleLocationId === l.googleLocationId)
                        );
                        setReqLocId(unconn?.googleLocationId || '');
                        setReqLocName(unconn?.displayName || '');
                        setShowExtraModal(true);
                      }}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#18304E] hover:bg-[#102038] rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      Request Another Profile
                    </button>
                  ) : (
                    data.connection?.status === 'connected' &&
                    data.eligibleLocations
                      .filter((l) => !activeProfiles.some((p) => p.googleLocationId === l.googleLocationId))
                      .slice(0, 1)
                      .map((loc) => (
                        <button
                          key={loc.googleLocationId}
                          type="button"
                          onClick={() => handleConnectLocation(loc.googleLocationId)}
                          className="px-4 py-2 text-xs font-semibold text-white bg-[#00A699] hover:bg-[#008F84] rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          Connect Available Slot ({loc.displayName})
                        </button>
                      ))
                  )}
                </div>
              </div>

              {atQuota && (
                <div className="p-4 rounded-xl bg-[#F7F9FC] border border-[#CBD5E1] text-xs text-[#334155]">
                  <strong>One-GMB Policy Active:</strong> Your plan includes {data.tenant.maxActiveGmbProfiles} active
                  Google Business Profile slot(s). Connecting an additional location is blocked at the server layer
                  until approved by the Super Admin.
                </div>
              )}

              {/* Active Connected Profiles */}
              {activeProfiles.map((prof) => (
                <div key={prof.id} className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
                    <div>
                      <h3 className="text-lg font-bold text-[#102038]">{prof.displayName}</h3>
                      <div className="text-xs text-[#64748B] mt-1 font-mono">
                        {prof.googleLocationId} · Synced {new Date(prof.lastSyncedAt).toLocaleString()} · Completeness{' '}
                        {prof.healthScore}%
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={openProfileEditor}
                        className="px-3.5 py-2 text-xs font-semibold text-[#102038] border border-[#CBD5E1] hover:bg-[#F7F9FC] rounded-lg cursor-pointer"
                      >
                        Edit Supported Fields
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            `disc-${prof.id}`,
                            async () => {
                              await apiRequest(`/api/gmb/disconnect/${prof.id}`, { method: 'POST' });
                            },
                            'Profile disconnected and OAuth sync cleaned up; slot freed.'
                          )
                        }
                        className="px-3.5 py-2 text-xs font-semibold text-red-700 border border-red-200 hover:bg-red-50 rounded-lg cursor-pointer"
                      >
                        Disconnect & Revoke
                      </button>
                    </div>
                  </div>

                  <dl className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
                    <div>
                      <dt className="text-xs text-[#64748B]">Primary Category</dt>
                      <dd className="font-medium text-[#102038] mt-0.5">{prof.category}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#64748B]">Phone</dt>
                      <dd className="font-mono text-[#102038] mt-0.5">{prof.phone}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#64748B]">Website</dt>
                      <dd className="text-[#102038] mt-0.5 truncate">{prof.website || 'Not set'}</dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-[#64748B]">Address</dt>
                      <dd className="text-[#102038] mt-0.5">{prof.address}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#64748B]">Business Hours</dt>
                      <dd className="text-[#102038] mt-0.5">{prof.hours}</dd>
                    </div>
                    <div className="sm:col-span-3">
                      <dt className="text-xs text-[#64748B]">Verified Description</dt>
                      <dd className="text-[#334155] mt-0.5 leading-relaxed">{prof.description}</dd>
                    </div>
                    <div className="sm:col-span-3">
                      <dt className="text-xs text-[#64748B]">Listed Services</dt>
                      <dd className="text-[#334155] mt-0.5">{prof.services.join(' · ')}</dd>
                    </div>
                  </dl>
                </div>
              ))}

              {/* Preview-Before-Change Profile Editor */}
              {profileForm && (
                <div className="bg-white border border-[#00A699] rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-[#102038]">
                      {showProfilePreview ? 'Preview Profile Changes Before Sync' : 'Edit Supported Profile Fields'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setProfileForm(null)}
                      className="text-xs text-[#64748B] hover:text-[#102038] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>

                  {!showProfilePreview ? (
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-[#475569] mb-1">Display Name</label>
                        <input
                          value={profileForm.displayName || ''}
                          onChange={(e) => setProfileForm({ ...profileForm, displayName: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#475569] mb-1">Primary Category</label>
                        <input
                          value={profileForm.category || ''}
                          onChange={(e) => setProfileForm({ ...profileForm, category: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#475569] mb-1">Phone</label>
                        <input
                          value={profileForm.phone || ''}
                          onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#475569] mb-1">Website</label>
                        <input
                          value={profileForm.website || ''}
                          onChange={(e) => setProfileForm({ ...profileForm, website: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-[#475569] mb-1">Business Hours</label>
                        <input
                          value={profileForm.hours || ''}
                          onChange={(e) => setProfileForm({ ...profileForm, hours: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-[#475569] mb-1">
                          Description (verified facts only)
                        </label>
                        <textarea
                          rows={3}
                          value={profileForm.description || ''}
                          onChange={(e) => setProfileForm({ ...profileForm, description: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-[#475569] mb-1">
                          Services (comma-separated)
                        </label>
                        <input
                          value={(profileForm.services || []).join(', ')}
                          onChange={(e) =>
                            setProfileForm({
                              ...profileForm,
                              services: e.target.value.split(',').map((s) => s.trim()),
                            })
                          }
                          className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-2 flex justify-end">
                        <button
                          type="button"
                          onClick={() => setShowProfilePreview(true)}
                          className="px-4 py-2 text-xs font-semibold text-white bg-[#102038] rounded-lg cursor-pointer"
                        >
                          Preview Before Saving
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="p-4 rounded-xl bg-[#F7F9FC] border border-[#E2E8F0] text-sm space-y-1.5">
                        <div className="font-bold text-[#102038]">{profileForm.displayName}</div>
                        <div className="text-xs text-[#475569]">
                          {profileForm.category} · {profileForm.phone} · {profileForm.hours}
                        </div>
                        <p className="text-xs text-[#334155] pt-1">{profileForm.description}</p>
                        <div className="text-xs text-[#64748B]">
                          Services: {(profileForm.services || []).filter(Boolean).join(' · ')}
                        </div>
                      </div>
                      <div className="flex justify-end gap-3">
                        <button
                          type="button"
                          onClick={() => setShowProfilePreview(false)}
                          className="px-4 py-2 text-xs font-semibold text-[#475569] border border-[#CBD5E1] rounded-lg cursor-pointer"
                        >
                          Back to Edit
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === 'save-profile'}
                          onClick={handleSaveProfile}
                          className="px-4 py-2 text-xs font-semibold text-white bg-[#00A699] hover:bg-[#008F84] rounded-lg cursor-pointer"
                        >
                          Confirm & Sync Supported Fields
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Extra Profile Access Requests Status Table */}
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6">
                <h3 className="text-base font-bold text-[#102038] mb-4">Extra GMB Profile Access Requests</h3>
                {data.accessRequests.length === 0 ? (
                  <p className="text-sm text-[#64748B]">
                    No additional profile requests submitted. Use &ldquo;Request Another Profile&rdquo; if you need a
                    second location approved by the Super Admin.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-[#E2E8F0] text-xs text-[#64748B]">
                        <tr>
                          <th className="pb-2.5 font-medium">Requested Location</th>
                          <th className="pb-2.5 font-medium">Status</th>
                          <th className="pb-2.5 font-medium">Reason & Admin Decision</th>
                          <th className="pb-2.5 font-medium text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {data.accessRequests.map((req) => (
                          <tr key={req.id}>
                            <td className="py-3 pr-4">
                              <div className="font-medium text-[#102038]">{req.requestedLocationName}</div>
                              <div className="font-mono text-xs text-[#64748B]">{req.requestedLocationId}</div>
                            </td>
                            <td className="py-3 pr-4 text-xs font-semibold whitespace-nowrap">
                              <span
                                className={
                                  req.status === 'approved'
                                    ? 'text-[#00A699]'
                                    : req.status === 'rejected'
                                      ? 'text-red-600'
                                      : 'text-[#B45309]'
                                }
                              >
                                {req.status.replace('_', ' ')}
                              </span>
                            </td>
                            <td className="py-3 pr-4 text-xs text-[#475569]">
                              <div>{req.reason}</div>
                              {req.adminNote && (
                                <div className="mt-1 text-[#102038] font-medium">
                                  Admin ({req.reviewedBy}): {req.adminNote}
                                </div>
                              )}
                            </td>
                            <td className="py-3 text-right">
                              {(req.status === 'pending' || req.status === 'clarification_requested') && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    runAction(`cancel-${req.id}`, async () => {
                                      await apiRequest(`/api/profile-access-requests/${req.id}/cancel`, {
                                        method: 'POST',
                                      });
                                    })
                                  }
                                  className="text-xs font-medium text-red-600 hover:underline cursor-pointer"
                                >
                                  Cancel
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* NICHE & SERVICES TAB */}
          {tab === 'niche' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6">
                <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
                  <div>
                    <h2 className="text-lg font-bold text-[#102038]">Active Business Niche Template</h2>
                    <p className="text-xs text-[#475569] mt-1">
                      Changing your niche updates AI prompt tone, keyword seeds, post themes, FAQs, and audit checklist.
                    </p>
                  </div>
                  <select
                    value={data.tenant.nicheId}
                    onChange={(e) =>
                      runAction(
                        'switch-niche',
                        async () => {
                          await apiRequest('/api/tenant/onboarding', {
                            method: 'PATCH',
                            body: { nicheId: e.target.value },
                          });
                        },
                        'Workspace niche template updated.'
                      )
                    }
                    className="px-3.5 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                  >
                    {data.allNiches.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.category}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid md:grid-cols-2 gap-6 pt-4 border-t border-[#E2E8F0] text-sm">
                  <div>
                    <h3 className="font-semibold text-[#102038] mb-2">Suggested Services</h3>
                    <ul className="space-y-1.5 text-[#475569]">
                      {data.niche.services.map((s) => (
                        <li key={s}>· {s}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="font-semibold text-[#102038] mb-2">Recommended Post Themes</h3>
                    <ul className="space-y-1.5 text-[#475569]">
                      {data.niche.postThemes.map((t) => (
                        <li key={t}>· {t}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="font-semibold text-[#102038] mb-2">Customer FAQs</h3>
                    <ul className="space-y-1.5 text-[#475569]">
                      {data.niche.faqs.map((f) => (
                        <li key={f}>· {f}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="font-semibold text-[#102038] mb-2">Tone & Mandatory Guardrails</h3>
                    <p className="text-[#475569] mb-2">Tone: {data.niche.tone}</p>
                    <p className="text-xs p-3 rounded-lg bg-[#F7F9FC] border border-[#E2E8F0] text-[#334155]">
                      {data.niche.complianceRules}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* AI LOCAL SEO TAB */}
          {tab === 'seo' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-[#102038]">AI Local SEO Profile Audit</h2>
                  <p className="text-xs text-[#475569] mt-1">
                    Powered by Gemini ({data.aiPolicy.model} · {data.aiPolicy.promptVersion}) · 5 AI credits per audit ·
                    No ranking guarantees; verified facts only.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyKey === 'run-seo-audit'}
                  onClick={() =>
                    runAction(
                      'run-seo-audit',
                      async () => {
                        await apiRequest('/api/ai/seo-audit', { method: 'POST' });
                      },
                      'AI Local SEO audit completed with prioritized actions.'
                    )
                  }
                  className="px-4 py-2.5 text-xs font-semibold text-white bg-[#00A699] hover:bg-[#008F84] rounded-lg inline-flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4" />
                  {busyKey === 'run-seo-audit' ? 'Analyzing Profile...' : 'Run AI Local SEO Audit'}
                </button>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-2xl divide-y divide-[#E2E8F0]">
                {data.seoAudits.length === 0 ? (
                  <div className="p-8 text-center text-sm text-[#64748B]">
                    No audit items yet. Run an AI Local SEO audit to inspect categories, description, services, and
                    photo completeness.
                  </div>
                ) : (
                  data.seoAudits.map((item) => (
                    <div key={item.id} className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div>
                        <div className="text-xs text-[#64748B] mb-1">
                          {item.category} · Priority: {item.priority} · Status: {item.status}
                        </div>
                        <div className="text-sm font-semibold text-[#102038]">{item.title}</div>
                        <p className="text-sm text-[#475569] mt-1 leading-relaxed">{item.recommendation}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {item.status !== 'applied' && (
                          <button
                            type="button"
                            onClick={() =>
                              runAction(`seo-apply-${item.id}`, async () => {
                                await apiRequest(`/api/seo-audits/${item.id}`, {
                                  method: 'PATCH',
                                  body: { status: 'applied' },
                                });
                              })
                            }
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-[#00A699] rounded-lg cursor-pointer"
                          >
                            Mark Applied
                          </button>
                        )}
                        {item.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() =>
                              runAction(`seo-dis-${item.id}`, async () => {
                                await apiRequest(`/api/seo-audits/${item.id}`, {
                                  method: 'PATCH',
                                  body: { status: 'dismissed' },
                                });
                              })
                            }
                            className="px-3 py-1.5 text-xs font-medium text-[#64748B] border border-[#CBD5E1] rounded-lg cursor-pointer"
                          >
                            Dismiss
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* KEYWORDS & RANK TRACKING TAB */}
          {tab === 'keywords' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold text-[#102038]">Keyword Manager & Local Rank Snapshots</h2>
                    <p className="text-xs text-[#475569] mt-1 font-mono tabular-nums">
                      Tracked: {data.keywords.length} / {data.plan.trackedKeywords} ({data.plan.name} plan)
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyKey === 'ai-kw'}
                    onClick={() =>
                      runAction(
                        'ai-kw',
                        async () => {
                          await apiRequest('/api/ai/keywords', { method: 'POST' });
                        },
                        'AI keyword suggestions added to your tracker.'
                      )
                    }
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#00A699] hover:bg-[#008F84] rounded-lg inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="w-4 h-4" />
                    {busyKey === 'ai-kw' ? 'Generating...' : 'AI Suggest Keywords (3 Credits)'}
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newKeyword.trim()) return;
                    runAction(
                      'add-kw',
                      async () => {
                        await apiRequest('/api/keywords', {
                          method: 'POST',
                          body: { keyword: newKeyword, type: newKwType },
                        });
                        setNewKeyword('');
                      },
                      'Keyword added.'
                    );
                  }}
                  className="flex flex-wrap gap-3 pt-3 border-t border-[#E2E8F0]"
                >
                  <input
                    value={newKeyword}
                    onChange={(e) => setNewKeyword(e.target.value)}
                    placeholder="Add local keyword (e.g., dental implant specialist indiranagar)"
                    className="flex-1 min-w-[220px] px-3.5 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                  />
                  <select
                    value={newKwType}
                    onChange={(e) => setNewKwType(e.target.value as 'primary' | 'secondary' | 'niche' | 'geo')}
                    className="px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                  >
                    <option value="primary">Primary</option>
                    <option value="secondary">Secondary</option>
                    <option value="niche">Niche</option>
                    <option value="geo">City / Geo</option>
                  </select>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#102038] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Add Keyword
                  </button>
                </form>

                {/* Methodology & Limits Disclosure (PDF Page 8 & 19) */}
                <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#E2E8F0] text-xs text-[#475569]">
                  <strong>Methodology & Limits Disclosure:</strong> Observed rank snapshots are recorded from fixed
                  geo-centroid checks via approved rank-provider APIs. Local pack positions vary by user GPS distance,
                  time of day, and search personalization. No #1 ranking position is guaranteed.
                </div>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E2E8F0] text-xs text-[#64748B] bg-[#F7F9FC]">
                    <tr>
                      <th className="px-5 py-3 font-medium">Keyword</th>
                      <th className="px-4 py-3 font-medium">Geo Point</th>
                      <th className="px-4 py-3 font-medium text-right">Observed Rank</th>
                      <th className="px-4 py-3 font-medium">Data Source & Checked Date</th>
                      <th className="px-4 py-3 font-medium text-right">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {data.keywords.map((kw) => (
                      <tr key={kw.id} className="hover:bg-[#F7F9FC]/70">
                        <td className="px-5 py-3.5">
                          <div className="font-semibold text-[#102038]">{kw.keyword}</div>
                          <div className="text-xs text-[#64748B]">
                            {kw.type} · {kw.groupTag} · Top observed: {kw.competitorTop}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#475569]">{kw.geoPoint}</td>
                        <td className="px-4 py-3.5 text-right font-mono font-semibold text-[#102038] tabular-nums">
                          {kw.observedRank ? `#${kw.observedRank}` : 'Pending'}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#475569]">
                          <div>{kw.dataSource}</div>
                          <div className="font-mono text-[#64748B]">
                            {new Date(kw.checkedAt).toLocaleString()}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              runAction(`del-kw-${kw.id}`, async () => {
                                await apiRequest(`/api/keywords/${kw.id}`, { method: 'DELETE' });
                              })
                            }
                            className="p-1.5 text-[#64748B] hover:text-red-600 cursor-pointer"
                            aria-label="Delete keyword"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* AI POSTS & CALENDAR TAB */}
          {tab === 'posts' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-[#102038]">AI Content Engine & Approval Queue</h2>
                  <p className="text-xs text-[#475569] mt-1 font-mono tabular-nums">
                    Monthly Posts: {data.usage.postsCreated} / {data.plan.postsPerMonth} · Default Mode: Draft + Human
                    Approval · 4 AI Credits / Draft
                  </p>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!postTopic.trim()) return;
                    runAction(
                      'gen-post',
                      async () => {
                        await apiRequest('/api/ai/generate-post', {
                          method: 'POST',
                          body: { topic: postTopic, language: postLang, tone: postTone },
                        });
                        setPostTopic('');
                      },
                      'AI post draft created and queued for owner approval.'
                    );
                  }}
                  className="grid md:grid-cols-12 gap-3"
                >
                  <input
                    required
                    value={postTopic}
                    onChange={(e) => setPostTopic(e.target.value)}
                    placeholder={`Topic (e.g., ${data.niche.postThemes[0] || 'Seasonal service update'})`}
                    className="md:col-span-6 px-3.5 py-2.5 text-sm border border-[#CBD5E1] rounded-lg"
                  />
                  <select
                    value={postLang}
                    onChange={(e) => setPostLang(e.target.value)}
                    className="md:col-span-2 px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                  >
                    <option value="English">English</option>
                    <option value="English + Hinglish">Hinglish</option>
                    <option value="Hindi">Hindi</option>
                    <option value="Spanish">Spanish</option>
                  </select>
                  <input
                    value={postTone}
                    onChange={(e) => setPostTone(e.target.value)}
                    placeholder="Tone"
                    className="md:col-span-2 px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-lg"
                  />
                  <button
                    type="submit"
                    disabled={busyKey === 'gen-post'}
                    className="md:col-span-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#00A699] hover:bg-[#008F84] rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    {busyKey === 'gen-post' ? 'Drafting...' : 'Generate Draft'}
                  </button>
                </form>
              </div>

              <div className="space-y-4">
                {data.posts.length === 0 ? (
                  <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 text-center text-sm text-[#64748B]">
                    No posts drafted yet. Enter a topic above to draft a compliant Google Business Profile post using
                    your verified business facts.
                  </div>
                ) : (
                  data.posts.map((post) => (
                    <div key={post.id} className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="text-xs font-mono text-[#64748B]">
                            Status: <strong className="text-[#102038] uppercase">{post.status}</strong> · CTA:{' '}
                            {post.cta} · {post.language} · Prompt {post.promptVersion}
                          </div>
                          <h3 className="text-base font-bold text-[#102038] mt-1">{post.title}</h3>
                        </div>
                        <div className="text-xs text-[#64748B] font-mono">
                          {post.scheduledAt
                            ? `Scheduled: ${new Date(post.scheduledAt).toLocaleString()}`
                            : post.publishedAt
                              ? `Published: ${new Date(post.publishedAt).toLocaleString()}`
                              : `Created: ${new Date(post.createdAt).toLocaleDateString()}`}
                        </div>
                      </div>

                      {post.flaggedReason && (
                        <div className="p-3 rounded-lg bg-[#FEF3C7] text-[#92400E] text-xs font-medium flex items-center gap-2">
                          <ShieldAlert className="w-4 h-4 shrink-0" />
                          <span>Policy check: {post.flaggedReason}. Review and edit before approving.</span>
                        </div>
                      )}

                      <p className="text-sm text-[#334155] leading-relaxed whitespace-pre-line">{post.caption}</p>
                      <div className="text-xs text-[#64748B]">
                        Suggested image brief: {post.imagePrompt}
                      </div>

                      {post.apiResponse && (
                        <div className="text-xs font-mono text-[#00A699] pt-1">{post.apiResponse}</div>
                      )}

                      <div className="pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
                        <div className="text-xs text-[#64748B]">
                          {post.approvedBy ? `Approved by ${post.approvedBy}` : 'Awaiting owner approval'}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {post.status === 'draft' && (
                            <button
                              type="button"
                              onClick={() =>
                                runAction(
                                  `approve-post-${post.id}`,
                                  async () => {
                                    await apiRequest(`/api/posts/${post.id}`, {
                                      method: 'PATCH',
                                      body: { action: 'approve' },
                                    });
                                  },
                                  'Post approved.'
                                )
                              }
                              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#00A699] hover:bg-[#008F84] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Approve Draft
                            </button>
                          )}
                          {(post.status === 'approved' || post.status === 'scheduled') && (
                            <>
                              <input
                                type="datetime-local"
                                value={scheduleInputs[post.id] || ''}
                                onChange={(e) =>
                                  setScheduleInputs({ ...scheduleInputs, [post.id]: e.target.value })
                                }
                                className="px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-lg"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    `sched-post-${post.id}`,
                                    async () => {
                                      const dt =
                                        scheduleInputs[post.id] ||
                                        new Date(Date.now() + 86400000).toISOString().slice(0, 16);
                                      await apiRequest(`/api/posts/${post.id}`, {
                                        method: 'PATCH',
                                        body: { action: 'schedule', scheduledAt: new Date(dt).toISOString() },
                                      });
                                    },
                                    'Post scheduled in calendar queue.'
                                  )
                                }
                                className="px-3.5 py-1.5 text-xs font-semibold text-[#102038] border border-[#CBD5E1] hover:bg-[#F7F9FC] rounded-lg cursor-pointer"
                              >
                                Schedule
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    `pub-post-${post.id}`,
                                    async () => {
                                      await apiRequest(`/api/posts/${post.id}`, {
                                        method: 'PATCH',
                                        body: { action: 'publish' },
                                      });
                                    },
                                    'Post published via authorized API workflow.'
                                  )
                                }
                                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#102038] hover:bg-[#18304E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Send className="w-3.5 h-3.5" />
                                Publish Now
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* REVIEWS & REPLIES TAB */}
          {tab === 'reviews' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-[#102038]">Customer Reviews & AI Reply Assistant</h2>
                  <p className="text-xs text-[#475569] mt-1">
                    Complaints and 1–3 star reviews are automatically flagged for mandatory human review. No fake
                    reviews or incentives permitted.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#102038] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={data.tenant.preferences.autoReplyOptIn}
                    onChange={(e) =>
                      runAction(
                        'toggle-autoreply',
                        async () => {
                          await apiRequest('/api/tenant/onboarding', {
                            method: 'PATCH',
                            body: {
                              preferences: {
                                ...data.tenant.preferences,
                                autoReplyOptIn: e.target.checked,
                              },
                            },
                          });
                        },
                        'Review auto-reply opt-in preference updated.'
                      )
                    }
                    className="rounded border-[#CBD5E1]"
                  />
                  Explicit opt-in: allow auto-publish for non-sensitive 5-star drafts
                </label>
              </div>

              <div className="space-y-4">
                {data.reviews.map((rev) => {
                  const currentDraft = reviewEdits[rev.id] ?? rev.replyDraft ?? '';
                  return (
                    <div key={rev.id} className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-semibold text-sm text-[#102038]">{rev.reviewerName}</span>
                          <span className="text-xs text-[#64748B] ml-2 font-mono">
                            {rev.starRating}.0 / 5.0 · Sentiment: {rev.sentiment} · Status: {rev.replyStatus}
                          </span>
                        </div>
                        {rev.flaggedSensitive && (
                          <span className="text-xs font-semibold text-[#B45309]">
                            Sensitive / Complaint · Human Review Required
                          </span>
                        )}
                      </div>

                      <p className="text-sm text-[#334155] leading-relaxed">&ldquo;{rev.comment}&rdquo;</p>

                      {rev.replyStatus !== 'published' ? (
                        <div className="space-y-3 pt-3 border-t border-[#E2E8F0]">
                          <textarea
                            rows={3}
                            value={currentDraft}
                            onChange={(e) => setReviewEdits({ ...reviewEdits, [rev.id]: e.target.value })}
                            placeholder="Generate an AI draft or write your owner reply..."
                            className="w-full px-3.5 py-2.5 text-sm border border-[#CBD5E1] rounded-lg"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <button
                              type="button"
                              disabled={busyKey === `ai-rev-${rev.id}`}
                              onClick={() =>
                                runAction(
                                  `ai-rev-${rev.id}`,
                                  async () => {
                                    const res = await apiRequest<{ review: ReviewItem }>(
                                      `/api/ai/review-reply/${rev.id}`,
                                      { method: 'POST' }
                                    );
                                    setReviewEdits({ ...reviewEdits, [rev.id]: res.review.replyDraft || '' });
                                  },
                                  'AI review reply drafted.'
                                )
                              }
                              className="px-3.5 py-2 text-xs font-semibold text-[#00A699] border border-[#00A699] hover:bg-[#DCF6F2]/40 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              {busyKey === `ai-rev-${rev.id}` ? 'Drafting...' : 'AI Draft Reply (2 Credits)'}
                            </button>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    `app-rev-${rev.id}`,
                                    async () => {
                                      await apiRequest(`/api/reviews/${rev.id}`, {
                                        method: 'PATCH',
                                        body: { replyDraft: currentDraft, action: 'approve' },
                                      });
                                    },
                                    'Reply draft approved.'
                                  )
                                }
                                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#00A699] rounded-lg cursor-pointer"
                              >
                                Approve Reply
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    `pub-rev-${rev.id}`,
                                    async () => {
                                      await apiRequest(`/api/reviews/${rev.id}`, {
                                        method: 'PATCH',
                                        body: { replyDraft: currentDraft, action: 'publish' },
                                      });
                                    },
                                    'Reply published and recorded in audit log.'
                                  )
                                }
                                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#102038] rounded-lg cursor-pointer"
                              >
                                Publish Reply
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="p-4 rounded-xl bg-[#F7F9FC] border border-[#E2E8F0] text-sm">
                          <div className="text-xs font-semibold text-[#00A699] mb-1">
                            Published Owner Reply · Approved by {rev.approvedBy}
                          </div>
                          <p className="text-[#334155]">{rev.replyDraft}</p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* PHOTOS & MEDIA TAB */}
          {tab === 'photos' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
                <h2 className="text-lg font-bold text-[#102038]">Photos & Visual Authenticity Checklist</h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!photoCaption.trim()) return;
                    runAction(
                      'add-photo',
                      async () => {
                        await apiRequest('/api/photos', {
                          method: 'POST',
                          body: { category: photoCat, caption: photoCaption },
                        });
                        setPhotoCaption('');
                      },
                      'Photo metadata added to media log.'
                    );
                  }}
                  className="flex flex-wrap gap-3"
                >
                  <select
                    value={photoCat}
                    onChange={(e) =>
                      setPhotoCat(e.target.value as 'Exterior' | 'Interior' | 'Team' | 'Services' | 'Products')
                    }
                    className="px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                  >
                    <option value="Exterior">Exterior</option>
                    <option value="Interior">Interior</option>
                    <option value="Team">Team</option>
                    <option value="Services">Services</option>
                    <option value="Products">Products</option>
                  </select>
                  <input
                    value={photoCaption}
                    onChange={(e) => setPhotoCaption(e.target.value)}
                    placeholder="Photo description (e.g., Front signage daylight shot)"
                    className="flex-1 min-w-[220px] px-3.5 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#00A699] rounded-lg cursor-pointer"
                  >
                    Log Media Asset
                  </button>
                </form>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {data.photos.map((p) => (
                  <div key={p.id} className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
                    <div className="text-xs font-mono text-[#64748B] mb-1">
                      {p.category} · {p.status}
                    </div>
                    <div className="text-sm font-medium text-[#102038]">{p.caption}</div>
                    <div className="text-xs text-[#64748B] mt-2">
                      {p.uploadedAt ? `Logged ${new Date(p.uploadedAt).toLocaleDateString()}` : 'Pending upload'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* COMPETITORS TAB */}
          {tab === 'competitors' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6">
                <h2 className="text-lg font-bold text-[#102038]">Public Profile Competitor Comparison</h2>
                <p className="text-xs text-[#475569] mt-1">
                  Publicly available business profile metadata only. Automated Google Maps scraping is strictly
                  prohibited.
                </p>
                <div className="mt-5 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[#E2E8F0] text-xs text-[#64748B]">
                      <tr>
                        <th className="pb-3 font-medium">Business Profile</th>
                        <th className="pb-3 font-medium">Primary Category</th>
                        <th className="pb-3 font-medium text-right">Services</th>
                        <th className="pb-3 font-medium text-right">Rating / Reviews</th>
                        <th className="pb-3 font-medium text-right">Posts / Mo</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {primaryProfile && (
                        <tr className="bg-[#DCF6F2]/30">
                          <td className="py-3 font-semibold text-[#102038]">{primaryProfile.displayName} (You)</td>
                          <td className="py-3 text-[#475569]">{primaryProfile.category}</td>
                          <td className="py-3 text-right font-mono tabular-nums">{primaryProfile.services.length}</td>
                          <td className="py-3 text-right font-mono tabular-nums">4.7 / {data.reviews.length}</td>
                          <td className="py-3 text-right font-mono tabular-nums">{data.posts.length}</td>
                        </tr>
                      )}
                      {data.competitors.map((c) => (
                        <tr key={c.id}>
                          <td className="py-3 font-medium text-[#102038]">{c.name}</td>
                          <td className="py-3 text-[#475569]">{c.primaryCategory}</td>
                          <td className="py-3 text-right font-mono tabular-nums">{c.servicesCount}</td>
                          <td className="py-3 text-right font-mono tabular-nums">
                            {c.rating.toFixed(1)} / {c.reviewCount}
                          </td>
                          <td className="py-3 text-right font-mono tabular-nums">{c.postsPerMonth}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* PERFORMANCE REPORTS TAB */}
          {tab === 'reports' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-[#102038]">Google Business Profile Insights & Reports</h2>
                  <p className="text-xs text-[#475569] mt-1">
                    Displays Google-provided performance metrics where available. Unavailable fields (such as older
                    direction request buckets) are explicitly marked rather than estimated.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportWorkspace}
                  className="px-4 py-2 text-xs font-semibold text-[#102038] border border-[#CBD5E1] hover:bg-[#F7F9FC] rounded-lg inline-flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Export Workspace JSON
                </button>
              </div>

              {data.performance.length === 0 ? (
                <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 text-center text-sm text-[#64748B]">
                  Connect your Google Business Profile to view profile views, searches, calls, and website clicks.
                </div>
              ) : (
                <div className="grid lg:grid-cols-2 gap-6">
                  <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6">
                    <h3 className="text-sm font-bold text-[#102038] mb-4">Profile Views & Search Impressions (14d)</h3>
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={data.performance}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                          <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                          <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                          <Tooltip />
                          <Area type="monotone" dataKey="views" stroke="#102038" fill="#102038" fillOpacity={0.12} name="Views" />
                          <Area type="monotone" dataKey="searches" stroke="#00A699" fill="#00A699" fillOpacity={0.18} name="Searches" />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                  <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6">
                    <h3 className="text-sm font-bold text-[#102038] mb-4">Customer Actions: Calls, Website Clicks & Directions</h3>
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data.performance}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                          <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                          <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                          <Tooltip />
                          <Bar dataKey="websiteClicks" fill="#00A699" name="Website Clicks" />
                          <Bar dataKey="calls" fill="#18304E" name="Calls" />
                          <Bar dataKey="directionRequests" fill="#F5A623" name="Directions (null = unavailable)" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    <p className="text-xs text-[#64748B] mt-3">
                      Note: Direction request counts for the earliest 2 days are reported as unavailable by the API
                      snapshot and left blank rather than interpolated.
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SUBSCRIPTION & USAGE TAB */}
          {tab === 'subscription' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold text-[#102038]">{data.plan.name} Plan</h2>
                    <p className="text-xs text-[#475569] mt-1">
                      ${data.plan.monthlyPrice}/month · Renewal:{' '}
                      <span className="font-mono">{new Date(data.tenant.renewalAt).toLocaleDateString()}</span> · Hard
                      caps enforced server-side.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowExtraModal(true)}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#102038] rounded-lg cursor-pointer"
                  >
                    Request Extra GMB Add-On
                  </button>
                </div>

                <div className="grid sm:grid-cols-4 gap-4 pt-4 border-t border-[#E2E8F0]">
                  {[
                    {
                      label: 'GMB Locations',
                      used: activeProfiles.length,
                      max: data.tenant.maxActiveGmbProfiles,
                    },
                    { label: 'Posts / Month', used: data.usage.postsCreated, max: data.plan.postsPerMonth },
                    { label: 'Tracked Keywords', used: data.keywords.length, max: data.plan.trackedKeywords },
                    { label: 'AI Credits', used: data.usage.aiCreditsUsed, max: data.plan.aiCreditsMonthly },
                  ].map((m) => {
                    const pct = Math.min(100, Math.round((m.used / Math.max(1, m.max)) * 100));
                    return (
                      <div key={m.label} className="p-4 rounded-xl bg-[#F7F9FC] border border-[#E2E8F0]">
                        <div className="text-xs text-[#64748B]">{m.label}</div>
                        <div className="font-mono text-lg font-bold text-[#102038] mt-1 tabular-nums">
                          {m.used} / {m.max}
                        </div>
                        <div className="h-1.5 bg-[#E2E8F0] rounded-full mt-2 overflow-hidden">
                          <div
                            className={`h-full ${pct >= 90 ? 'bg-[#F5A623]' : 'bg-[#00A699]'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6">
                <h3 className="text-base font-bold text-[#102038] mb-4">Invoices & Payment History</h3>
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E2E8F0] text-xs text-[#64748B]">
                    <tr>
                      <th className="pb-2.5 font-medium">Invoice ID</th>
                      <th className="pb-2.5 font-medium">Period</th>
                      <th className="pb-2.5 font-medium">Plan</th>
                      <th className="pb-2.5 font-medium text-right">Amount</th>
                      <th className="pb-2.5 font-medium text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {data.invoices.map((inv) => (
                      <tr key={inv.id}>
                        <td className="py-3 font-mono text-xs text-[#102038]">{inv.id}</td>
                        <td className="py-3 font-mono text-xs text-[#475569]">{inv.periodLabel}</td>
                        <td className="py-3 text-xs uppercase text-[#475569]">{inv.planId}</td>
                        <td className="py-3 text-right font-mono font-semibold tabular-nums">${inv.amount}</td>
                        <td className="py-3 text-right text-xs font-semibold text-[#00A699] uppercase">{inv.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* HELP & SUPPORT TAB */}
          {tab === 'support' && (
            <div className="grid lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-2xl p-6">
                <h2 className="text-base font-bold text-[#102038] mb-4">Open Support Ticket</h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runAction(
                      'create-ticket',
                      async () => {
                        await apiRequest('/api/support-tickets', {
                          method: 'POST',
                          body: { subject: ticketSubject, message: ticketMessage, priority: ticketPriority },
                        });
                        setTicketSubject('');
                        setTicketMessage('');
                      },
                      'Support ticket submitted to platform team.'
                    );
                  }}
                  className="space-y-4"
                >
                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1">Subject</label>
                    <input
                      required
                      value={ticketSubject}
                      onChange={(e) => setTicketSubject(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1">Priority</label>
                    <select
                      value={ticketPriority}
                      onChange={(e) => setTicketPriority(e.target.value as 'low' | 'medium' | 'high')}
                      className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1">Details</label>
                    <textarea
                      required
                      rows={4}
                      value={ticketMessage}
                      onChange={(e) => setTicketMessage(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 text-xs font-semibold text-white bg-[#00A699] hover:bg-[#008F84] rounded-lg cursor-pointer"
                  >
                    Submit Ticket
                  </button>
                </form>

                <div className="mt-6 pt-5 border-t border-[#E2E8F0]">
                  <div className="text-xs font-semibold text-[#102038] mb-2">Privacy & Data Portability</div>
                  <button
                    type="button"
                    onClick={handleExportWorkspace}
                    className="text-xs font-semibold text-[#00A699] hover:underline cursor-pointer"
                  >
                    Download full workspace JSON export
                  </button>
                </div>
              </div>

              <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-2xl p-6">
                <h2 className="text-base font-bold text-[#102038] mb-4">Your Support Tickets</h2>
                {data.tickets.length === 0 ? (
                  <p className="text-sm text-[#64748B]">No support tickets opened yet.</p>
                ) : (
                  <div className="divide-y divide-[#E2E8F0]">
                    {data.tickets.map((t) => (
                      <div key={t.id} className="py-4 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm text-[#102038]">{t.subject}</span>
                          <span className="font-mono text-xs text-[#475569] uppercase">
                            {t.priority} · {t.status}
                          </span>
                        </div>
                        <p className="text-xs text-[#475569]">{t.message}</p>
                        {t.adminReply && (
                          <div className="p-3 rounded-lg bg-[#DCF6F2]/50 text-xs text-[#102038] mt-2">
                            <strong>Support Reply:</strong> {t.adminReply}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Request Another Profile Modal */}
      {showExtraModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#102038]">Request Additional Google Business Profile</h3>
              <button
                type="button"
                onClick={() => setShowExtraModal(false)}
                className="text-[#64748B] hover:text-[#102038] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#475569] leading-relaxed">
              Your plan includes {data.tenant.maxActiveGmbProfiles} active Google Business Profile. Submit a request to
              the Super Admin with your target location ID and business justification.
            </p>
            <form onSubmit={handleRequestExtraProfile} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">Select Eligible Location or Enter ID</label>
                <select
                  value={reqLocId}
                  onChange={(e) => {
                    setReqLocId(e.target.value);
                    const found = data.eligibleLocations.find((l) => l.googleLocationId === e.target.value);
                    if (found) setReqLocName(found.displayName);
                  }}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                >
                  <option value="">-- Choose an unconnected eligible location --</option>
                  {data.eligibleLocations
                    .filter((l) => !activeProfiles.some((p) => p.googleLocationId === l.googleLocationId))
                    .map((loc) => (
                      <option key={loc.googleLocationId} value={loc.googleLocationId}>
                        {loc.displayName} ({loc.googleLocationId})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">Google Location ID</label>
                <input
                  required
                  value={reqLocId}
                  onChange={(e) => setReqLocId(e.target.value)}
                  placeholder="locations/98412099104"
                  className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">Business Justification Reason</label>
                <textarea
                  required
                  rows={3}
                  value={reqReason}
                  onChange={(e) => setReqReason(e.target.value)}
                  placeholder="Explain why your organization needs an additional GMB location..."
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowExtraModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#475569] border border-[#CBD5E1] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyKey === 'req-extra'}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#00A699] hover:bg-[#008F84] rounded-lg cursor-pointer"
                >
                  Submit Approval Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
