import React, { useState } from 'react';
import {
  Activity,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Cpu,
  CreditCard,
  Download,
  FileText,
  HelpCircle,
  Layers,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  Plus,
  RefreshCw,
  Settings,
  Users,
  X,
} from 'lucide-react';
import type {
  AiConfig,
  AuditLogEntry,
  BusinessProfile,
  DataDeletionRequest,
  GoogleConnection,
  NicheTemplate,
  Plan,
  PostItem,
  ProfileAccessRequest,
  SafeUser,
  SubscriptionInvoice,
  SupportTicket,
  SystemSettings,
  Tenant,
  TenantUsage,
} from '../types';
import { apiRequest } from '../lib/api';

export interface AdminOverviewPayload {
  kpis: {
    totalTenants: number;
    activeTenants: number;
    mrrUsd: number;
    pendingRequests: number;
    openTickets: number;
    totalAiCredits: number;
    totalTokens: number;
    activeGmbProfiles: number;
  };
  tenants: Tenant[];
  users: SafeUser[];
  connections: GoogleConnection[];
  profiles: BusinessProfile[];
  accessRequests: ProfileAccessRequest[];
  plans: Plan[];
  invoices: SubscriptionInvoice[];
  niches: NicheTemplate[];
  posts: PostItem[];
  tickets: SupportTicket[];
  deletionRequests: DataDeletionRequest[];
  auditLogs: AuditLogEntry[];
  usage: TenantUsage[];
  aiConfig: AiConfig;
  systemSettings: SystemSettings;
}

type AdminTab =
  | 'overview'
  | 'tenants'
  | 'approvals'
  | 'connections'
  | 'plans'
  | 'ai'
  | 'niches'
  | 'oversight'
  | 'tickets'
  | 'audit'
  | 'settings';

interface SuperAdminPortalProps {
  user: SafeUser;
  data: AdminOverviewPayload;
  onRefresh: () => Promise<void>;
  onSignOut: () => void;
}

const ADMIN_NAV: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Admin Overview', icon: LayoutDashboard },
  { id: 'tenants', label: 'Users & Tenants', icon: Users },
  { id: 'approvals', label: 'Extra Profile Approvals', icon: ClipboardCheck },
  { id: 'connections', label: 'GMB Connections', icon: Link2 },
  { id: 'plans', label: 'Plans & Billing', icon: CreditCard },
  { id: 'ai', label: 'AI & Credit Control', icon: Cpu },
  { id: 'niches', label: 'Niche Templates', icon: Layers },
  { id: 'oversight', label: 'Content Oversight', icon: Activity },
  { id: 'tickets', label: 'Support Tickets', icon: HelpCircle },
  { id: 'audit', label: 'Audit Logs', icon: FileText },
  { id: 'settings', label: 'System Settings', icon: Settings },
];

export const SuperAdminPortal: React.FC<SuperAdminPortalProps> = ({
  user,
  data,
  onRefresh,
  onSignOut,
}) => {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Create Tenant modal
  const [showCreateTenant, setShowCreateTenant] = useState(false);
  const [newTenant, setNewTenant] = useState({
    businessName: '',
    ownerName: '',
    email: '',
    mobile: '',
    password: '',
    planId: data.plans[0]?.id || 'starter',
    nicheId: data.niches[0]?.id || 'healthcare',
    city: '',
  });

  // Approval notes per request
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});

  // Niche create form
  const [newNiche, setNewNiche] = useState({
    category: '',
    subcategories: '',
    services: '',
    keywordSeeds: '',
    postThemes: '',
    tone: '',
    complianceRules: '',
  });

  // AI config state
  const [aiForm, setAiForm] = useState<AiConfig>(data.aiConfig);
  const [bannedClaimsText, setBannedClaimsText] = useState(data.aiConfig.bannedClaims.join(', '));

  // System settings state
  const [sysForm, setSysForm] = useState<SystemSettings>(data.systemSettings);

  // Support ticket replies
  const [ticketReplies, setTicketReplies] = useState<Record<string, string>>({});

  // Audit search filter
  const [auditQuery, setAuditQuery] = useState('');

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

  const handleExportAuditCsv = () => {
    const headers = ['id', 'createdAt', 'actorEmail', 'actorRole', 'tenantId', 'action', 'tokens', 'costUsd'];
    const rows = data.auditLogs.map((l) =>
      [l.id, l.createdAt, l.actorEmail, l.actorRole, l.tenantId || '', l.action, l.tokens, l.costUsd]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'gmb-growth-ai-audit-logs.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredLogs = data.auditLogs.filter((l) => {
    if (!auditQuery.trim()) return true;
    const q = auditQuery.toLowerCase();
    return (
      l.action.toLowerCase().includes(q) ||
      l.actorEmail.toLowerCase().includes(q) ||
      (l.tenantId || '').toLowerCase().includes(q)
    );
  });

  const activeLabel = ADMIN_NAV.find((n) => n.id === tab)?.label || 'Admin Overview';

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#102038] flex">
      {/* Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-[#102038] text-white shrink-0 border-r border-white/10">
        <div className="h-16 px-5 flex items-center border-b border-white/10">
          <span className="font-bold text-base tracking-tight truncate">{data.systemSettings.brandName}</span>
        </div>

        <div className="px-4 py-4 border-b border-white/10">
          <div className="text-xs text-[#94A3B8]">Control Center</div>
          <div className="text-sm font-semibold text-white mt-0.5">Super Admin Owner</div>
          <div className="text-xs text-[#F5A623] font-mono mt-1 tabular-nums">
            Pending Approvals: {data.kpis.pendingRequests}
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active ? 'bg-[#00A699] text-white' : 'text-[#CBD5E1] hover:bg-[#18304E] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'approvals' && data.kpis.pendingRequests > 0 && (
                  <span className="font-mono text-xs font-bold text-[#F5A623] tabular-nums">
                    {data.kpis.pendingRequests}
                  </span>
                )}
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
            className="mt-3 w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#CBD5E1] hover:text-white bg-[#18304E] rounded-lg cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-[#102038] text-white flex flex-col z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
              <span className="font-bold text-base">Super Admin</span>
              <button type="button" onClick={() => setMobileOpen(false)} className="text-white/80 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {ADMIN_NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      setMobileOpen(false);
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

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-[#E2E8F0] px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#102038] cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#64748B] hidden sm:inline">Super Admin</span>
              <span className="text-[#CBD5E1] hidden sm:inline">/</span>
              <span className="font-semibold text-[#102038] truncate">{activeLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => runAction('refresh', async () => {})}
              className="p-2 text-[#475569] hover:text-[#102038] border border-[#E2E8F0] rounded-lg cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${busyKey === 'refresh' ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setShowCreateTenant(true)}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#00A699] hover:bg-[#008F84] rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Create Tenant
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-6xl w-full mx-auto space-y-6">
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

          {/* ADMIN OVERVIEW */}
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
                  <div className="text-xs text-[#64748B]">Active Tenants / Total</div>
                  <div className="font-mono text-2xl font-bold text-[#102038] mt-1 tabular-nums">
                    {data.kpis.activeTenants} / {data.kpis.totalTenants}
                  </div>
                  <div className="text-xs text-[#475569] mt-1">Isolated customer workspaces</div>
                </div>
                <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
                  <div className="text-xs text-[#64748B]">Monthly Recurring Revenue</div>
                  <div className="font-mono text-2xl font-bold text-[#102038] mt-1 tabular-nums">
                    ${data.kpis.mrrUsd}
                  </div>
                  <div className="text-xs text-[#475569] mt-1">Active subscription plans</div>
                </div>
                <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
                  <div className="text-xs text-[#64748B]">Pending Extra GMB Requests</div>
                  <div className="font-mono text-2xl font-bold text-[#B45309] mt-1 tabular-nums">
                    {data.kpis.pendingRequests}
                  </div>
                  <div className="text-xs text-[#475569] mt-1">
                    {data.kpis.activeGmbProfiles} total connected locations
                  </div>
                </div>
                <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
                  <div className="text-xs text-[#64748B]">AI Credits & Tokens</div>
                  <div className="font-mono text-2xl font-bold text-[#102038] mt-1 tabular-nums">
                    {data.kpis.totalAiCredits} cr
                  </div>
                  <div className="text-xs text-[#475569] font-mono mt-1 tabular-nums">
                    {data.kpis.totalTokens.toLocaleString()} tokens · {data.kpis.openTickets} open tickets
                  </div>
                </div>
              </div>

              <div className="grid lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-2xl p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-base font-bold text-[#102038]">Pending Extra Profile Approvals</h2>
                    <button
                      type="button"
                      onClick={() => setTab('approvals')}
                      className="text-xs font-semibold text-[#00A699] cursor-pointer"
                    >
                      Review All
                    </button>
                  </div>
                  {data.accessRequests.filter((r) => r.status === 'pending').length === 0 ? (
                    <p className="text-sm text-[#64748B]">No pending extra-profile requests right now.</p>
                  ) : (
                    <div className="divide-y divide-[#E2E8F0]">
                      {data.accessRequests
                        .filter((r) => r.status === 'pending')
                        .map((req) => (
                          <div key={req.id} className="py-3 flex items-center justify-between gap-4">
                            <div>
                              <div className="text-sm font-semibold text-[#102038]">
                                {req.tenantName} · {req.requestedLocationName}
                              </div>
                              <div className="text-xs text-[#64748B] mt-0.5">{req.reason}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setTab('approvals')}
                              className="px-3 py-1.5 text-xs font-semibold text-white bg-[#102038] rounded-lg whitespace-nowrap cursor-pointer"
                            >
                              Decide
                            </button>
                          </div>
                        ))}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-2xl p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-base font-bold text-[#102038]">Recent Audit Events</h2>
                    <button
                      type="button"
                      onClick={() => setTab('audit')}
                      className="text-xs font-semibold text-[#00A699] cursor-pointer"
                    >
                      Full Log
                    </button>
                  </div>
                  <div className="divide-y divide-[#E2E8F0]">
                    {data.auditLogs.slice(0, 6).map((log) => (
                      <div key={log.id} className="py-2.5 text-xs">
                        <div className="flex justify-between gap-2">
                          <span className="font-mono font-semibold text-[#102038] truncate">{log.action}</span>
                          <span className="font-mono text-[#64748B] shrink-0">
                            {new Date(log.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        <div className="text-[#64748B] truncate">{log.actorEmail}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* USERS & TENANTS TAB */}
          {tab === 'tenants' && (
            <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E2E8F0] text-xs text-[#64748B] bg-[#F7F9FC]">
                  <tr>
                    <th className="px-5 py-3 font-medium">Tenant Workspace</th>
                    <th className="px-4 py-3 font-medium">Plan</th>
                    <th className="px-4 py-3 font-medium text-right">GMB Active / Quota</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {data.tenants.map((t) => {
                    const activeCount = data.profiles.filter(
                      (p) => p.tenantId === t.id && p.status === 'active'
                    ).length;
                    const tenantOwner = data.users.find((u) => u.tenantId === t.id);
                    return (
                      <tr key={t.id} className="hover:bg-[#F7F9FC]/60">
                        <td className="px-5 py-3.5">
                          <div className="font-semibold text-[#102038]">{t.name}</div>
                          <div className="text-xs text-[#64748B]">
                            {tenantOwner ? tenantOwner.email : 'Sample Workspace'} · {t.city || 'No city'} ·{' '}
                            <span className="font-mono">{t.id}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <select
                            value={t.planId}
                            onChange={(e) =>
                              runAction(
                                `plan-${t.id}`,
                                async () => {
                                  await apiRequest(`/api/admin/tenants/${t.id}`, {
                                    method: 'PATCH',
                                    body: { planId: e.target.value },
                                  });
                                },
                                `Plan updated for ${t.name}.`
                              )
                            }
                            className="px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-lg bg-white"
                          >
                            {data.plans.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                          {activeCount} / {t.maxActiveGmbProfiles}
                        </td>
                        <td className="px-4 py-3.5 text-xs font-semibold">
                          <span className={t.status === 'active' ? 'text-[#00A699]' : 'text-red-600'}>
                            {t.status}
                          </span>
                          {t.automationPaused && <span className="text-[#B45309] ml-2">· Auto Paused</span>}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                runAction(
                                  `quota-${t.id}`,
                                  async () => {
                                    await apiRequest(`/api/admin/tenants/${t.id}`, {
                                      method: 'PATCH',
                                      body: { maxActiveGmbProfiles: t.maxActiveGmbProfiles + 1 },
                                    });
                                  },
                                  `GMB quota raised to ${t.maxActiveGmbProfiles + 1} for ${t.name}.`
                                )
                              }
                              className="px-2.5 py-1 text-xs font-medium text-[#102038] border border-[#CBD5E1] rounded-lg hover:bg-[#F7F9FC] cursor-pointer"
                            >
                              +1 GMB Slot
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                runAction(
                                  `susp-${t.id}`,
                                  async () => {
                                    await apiRequest(`/api/admin/tenants/${t.id}`, {
                                      method: 'PATCH',
                                      body: { status: t.status === 'suspended' ? 'active' : 'suspended' },
                                    });
                                  },
                                  `Tenant status updated.`
                                )
                              }
                              className={`px-2.5 py-1 text-xs font-medium rounded-lg cursor-pointer ${
                                t.status === 'suspended'
                                  ? 'text-[#00A699] border border-[#00A699]'
                                  : 'text-red-700 border border-red-200 hover:bg-red-50'
                              }`}
                            >
                              {t.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* EXTRA PROFILE APPROVALS TAB */}
          {tab === 'approvals' && (
            <div className="space-y-4">
              {data.accessRequests.length === 0 ? (
                <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 text-center text-sm text-[#64748B]">
                  No extra-profile access requests have been submitted yet.
                </div>
              ) : (
                data.accessRequests.map((req) => {
                  const tenant = data.tenants.find((t) => t.id === req.tenantId);
                  const note = decisionNotes[req.id] || '';
                  return (
                    <div key={req.id} className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <div className="text-xs font-mono text-[#64748B]">
                            Request {req.id} · Tenant Quota: {tenant?.maxActiveGmbProfiles ?? 1} · Status:{' '}
                            <strong
                              className={
                                req.status === 'approved'
                                  ? 'text-[#00A699]'
                                  : req.status === 'rejected'
                                    ? 'text-red-600'
                                    : 'text-[#B45309]'
                              }
                            >
                              {req.status.replace('_', ' ')}
                            </strong>
                          </div>
                          <h3 className="text-base font-bold text-[#102038] mt-1">
                            {req.tenantName} — {req.requestedLocationName}
                          </h3>
                          <div className="font-mono text-xs text-[#475569] mt-0.5">{req.requestedLocationId}</div>
                        </div>
                        <div className="text-xs font-mono text-[#64748B]">
                          Submitted {new Date(req.createdAt).toLocaleString()}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#E2E8F0] text-sm text-[#334155]">
                        <strong>Customer Reason:</strong> {req.reason}
                      </div>

                      {req.adminNote && (
                        <div className="text-xs text-[#475569]">
                          <strong>Last Admin Note ({req.reviewedBy}):</strong> {req.adminNote}
                        </div>
                      )}

                      {(req.status === 'pending' || req.status === 'clarification_requested') && (
                        <div className="pt-3 border-t border-[#E2E8F0] space-y-3">
                          <input
                            value={note}
                            onChange={(e) => setDecisionNotes({ ...decisionNotes, [req.id]: e.target.value })}
                            placeholder="Enter approval note, clarification question, or mandatory rejection reason..."
                            className="w-full px-3.5 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                runAction(
                                  `approve-${req.id}`,
                                  async () => {
                                    await apiRequest(`/api/admin/requests/${req.id}/approve`, {
                                      method: 'POST',
                                      body: { adminNote: note || 'Approved; +1 GMB slot added.' },
                                    });
                                  },
                                  'Extra GMB request approved and tenant quota incremented.'
                                )
                              }
                              className="px-4 py-2 text-xs font-semibold text-white bg-[#00A699] hover:bg-[#008F84] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              Approve (+1 Quota)
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                runAction(
                                  `clarify-${req.id}`,
                                  async () => {
                                    await apiRequest(`/api/admin/requests/${req.id}/clarify`, {
                                      method: 'POST',
                                      body: { adminNote: note },
                                    });
                                  },
                                  'Returned to customer for clarification.'
                                )
                              }
                              className="px-4 py-2 text-xs font-semibold text-[#92400E] bg-[#FEF3C7] hover:bg-[#FDE68A] rounded-lg cursor-pointer"
                            >
                              Return for Clarification
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                runAction(
                                  `reject-${req.id}`,
                                  async () => {
                                    await apiRequest(`/api/admin/requests/${req.id}/reject`, {
                                      method: 'POST',
                                      body: { adminNote: note },
                                    });
                                  },
                                  'Request rejected and reason logged.'
                                )
                              }
                              className="px-4 py-2 text-xs font-semibold text-red-700 border border-red-200 hover:bg-red-50 rounded-lg cursor-pointer"
                            >
                              Reject with Reason
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* GMB CONNECTIONS TAB */}
          {tab === 'connections' && (
            <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E2E8F0] text-xs text-[#64748B] bg-[#F7F9FC]">
                  <tr>
                    <th className="px-5 py-3 font-medium">Profile Display Name</th>
                    <th className="px-4 py-3 font-medium">Tenant</th>
                    <th className="px-4 py-3 font-medium">Location ID</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Completeness</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {data.profiles.map((p) => {
                    const t = data.tenants.find((x) => x.id === p.tenantId);
                    return (
                      <tr key={p.id}>
                        <td className="px-5 py-3.5 font-medium text-[#102038]">{p.displayName}</td>
                        <td className="px-4 py-3.5 text-xs text-[#475569]">{t?.name || p.tenantId}</td>
                        <td className="px-4 py-3.5 font-mono text-xs text-[#64748B]">{p.googleLocationId}</td>
                        <td className="px-4 py-3.5 text-xs font-semibold">
                          <span className={p.status === 'active' ? 'text-[#00A699]' : 'text-[#64748B]'}>{p.status}</span>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums">{p.healthScore}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* PLANS & BILLING TAB */}
          {tab === 'plans' && (
            <div className="space-y-6">
              <div className="grid md:grid-cols-2 gap-4">
                {data.plans.map((p) => (
                  <div key={p.id} className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-base font-bold text-[#102038]">{p.name}</h3>
                        <p className="text-xs text-[#64748B]">{p.audience}</p>
                      </div>
                      <span className="font-mono text-xs text-[#00A699]">1 GMB default</span>
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <label className="block">
                        <span className="text-[#64748B]">Monthly Price (USD)</span>
                        <input
                          type="number"
                          defaultValue={p.monthlyPrice}
                          onBlur={(e) =>
                            runAction(`plan-price-${p.id}`, async () => {
                              await apiRequest(`/api/admin/plans/${p.id}`, {
                                method: 'PATCH',
                                body: { monthlyPrice: Number(e.target.value) },
                              });
                            })
                          }
                          className="mt-1 w-full px-2.5 py-1.5 border border-[#CBD5E1] rounded-lg font-mono"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[#64748B]">Posts / Month</span>
                        <input
                          type="number"
                          defaultValue={p.postsPerMonth}
                          onBlur={(e) =>
                            runAction(`plan-posts-${p.id}`, async () => {
                              await apiRequest(`/api/admin/plans/${p.id}`, {
                                method: 'PATCH',
                                body: { postsPerMonth: Number(e.target.value) },
                              });
                            })
                          }
                          className="mt-1 w-full px-2.5 py-1.5 border border-[#CBD5E1] rounded-lg font-mono"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[#64748B]">Tracked Keywords</span>
                        <input
                          type="number"
                          defaultValue={p.trackedKeywords}
                          onBlur={(e) =>
                            runAction(`plan-kw-${p.id}`, async () => {
                              await apiRequest(`/api/admin/plans/${p.id}`, {
                                method: 'PATCH',
                                body: { trackedKeywords: Number(e.target.value) },
                              });
                            })
                          }
                          className="mt-1 w-full px-2.5 py-1.5 border border-[#CBD5E1] rounded-lg font-mono"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[#64748B]">AI Credits / Month</span>
                        <input
                          type="number"
                          defaultValue={p.aiCreditsMonthly}
                          onBlur={(e) =>
                            runAction(`plan-ai-${p.id}`, async () => {
                              await apiRequest(`/api/admin/plans/${p.id}`, {
                                method: 'PATCH',
                                body: { aiCreditsMonthly: Number(e.target.value) },
                              });
                            })
                          }
                          className="mt-1 w-full px-2.5 py-1.5 border border-[#CBD5E1] rounded-lg font-mono"
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6">
                <h3 className="text-base font-bold text-[#102038] mb-4">Platform Invoices Ledger</h3>
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E2E8F0] text-xs text-[#64748B]">
                    <tr>
                      <th className="pb-2.5 font-medium">Invoice</th>
                      <th className="pb-2.5 font-medium">Tenant</th>
                      <th className="pb-2.5 font-medium">Plan</th>
                      <th className="pb-2.5 font-medium text-right">Amount</th>
                      <th className="pb-2.5 font-medium text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {data.invoices.map((inv) => (
                      <tr key={inv.id}>
                        <td className="py-3 font-mono text-xs">{inv.id}</td>
                        <td className="py-3 text-sm font-medium">{inv.tenantName}</td>
                        <td className="py-3 text-xs uppercase text-[#64748B]">{inv.planId}</td>
                        <td className="py-3 text-right font-mono tabular-nums">${inv.amount}</td>
                        <td className="py-3 text-right text-xs font-semibold text-[#00A699] uppercase">{inv.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* AI & CREDIT CONTROL TAB */}
          {tab === 'ai' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
                <h2 className="text-lg font-bold text-[#102038]">AI Model, Prompt Safety & Token Budgets</h2>
                <div className="grid sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1">Active Server Model</label>
                    <select
                      value={aiForm.model}
                      onChange={(e) => setAiForm({ ...aiForm, model: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white font-mono"
                    >
                      <option value="gemini-4-hydrogen">gemini-4-hydrogen</option>
                      <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1">Prompt Version Tag</label>
                    <input
                      value={aiForm.promptVersion}
                      onChange={(e) => setAiForm({ ...aiForm, promptVersion: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1">Global Monthly Token Cap</label>
                    <input
                      type="number"
                      value={aiForm.globalMonthlyTokenCap}
                      onChange={(e) => setAiForm({ ...aiForm, globalMonthlyTokenCap: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    Banned Claims Filter (comma-separated)
                  </label>
                  <input
                    value={bannedClaimsText}
                    onChange={(e) => setBannedClaimsText(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">System Guardrail Instruction</label>
                  <textarea
                    rows={3}
                    value={aiForm.systemGuardrailNote}
                    onChange={(e) => setAiForm({ ...aiForm, systemGuardrailNote: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    runAction(
                      'save-ai-cfg',
                      async () => {
                        await apiRequest('/api/admin/ai-config', {
                          method: 'PATCH',
                          body: {
                            ...aiForm,
                            bannedClaims: bannedClaimsText
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean),
                          },
                        });
                      },
                      'AI configuration & safety filters updated.'
                    )
                  }
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-[#00A699] hover:bg-[#008F84] rounded-lg cursor-pointer"
                >
                  Save AI Settings
                </button>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6">
                <h3 className="text-base font-bold text-[#102038] mb-4">Tenant Usage & Credit Metering</h3>
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E2E8F0] text-xs text-[#64748B]">
                    <tr>
                      <th className="pb-2.5 font-medium">Tenant</th>
                      <th className="pb-2.5 font-medium text-right">Posts</th>
                      <th className="pb-2.5 font-medium text-right">Keywords</th>
                      <th className="pb-2.5 font-medium text-right">AI Credits</th>
                      <th className="pb-2.5 font-medium text-right">Tokens</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {data.usage.map((u) => {
                      const t = data.tenants.find((x) => x.id === u.tenantId);
                      return (
                        <tr key={`${u.tenantId}-${u.month}`}>
                          <td className="py-3 font-medium">{t?.name || u.tenantId}</td>
                          <td className="py-3 text-right font-mono tabular-nums">{u.postsCreated}</td>
                          <td className="py-3 text-right font-mono tabular-nums">{u.keywordsTracked}</td>
                          <td className="py-3 text-right font-mono tabular-nums">{u.aiCreditsUsed}</td>
                          <td className="py-3 text-right font-mono tabular-nums">{u.tokensUsed.toLocaleString()}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* NICHE TEMPLATES TAB */}
          {tab === 'niches' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
                <h2 className="text-lg font-bold text-[#102038]">Add New Vertical Niche Template (No Code Release)</h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runAction(
                      'add-niche',
                      async () => {
                        await apiRequest('/api/admin/niches', { method: 'POST', body: newNiche });
                        setNewNiche({
                          category: '',
                          subcategories: '',
                          services: '',
                          keywordSeeds: '',
                          postThemes: '',
                          tone: '',
                          complianceRules: '',
                        });
                      },
                      'New niche template added and available to customers immediately.'
                    );
                  }}
                  className="grid sm:grid-cols-2 gap-3"
                >
                  <input
                    required
                    value={newNiche.category}
                    onChange={(e) => setNewNiche({ ...newNiche, category: e.target.value })}
                    placeholder="Category (e.g., Real Estate & Architecture)"
                    className="px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                  />
                  <input
                    value={newNiche.subcategories}
                    onChange={(e) => setNewNiche({ ...newNiche, subcategories: e.target.value })}
                    placeholder="Subcategories (comma-separated)"
                    className="px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                  />
                  <input
                    value={newNiche.services}
                    onChange={(e) => setNewNiche({ ...newNiche, services: e.target.value })}
                    placeholder="Suggested services (comma-separated)"
                    className="px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                  />
                  <input
                    value={newNiche.keywordSeeds}
                    onChange={(e) => setNewNiche({ ...newNiche, keywordSeeds: e.target.value })}
                    placeholder="Keyword seeds (comma-separated)"
                    className="px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                  />
                  <input
                    value={newNiche.tone}
                    onChange={(e) => setNewNiche({ ...newNiche, tone: e.target.value })}
                    placeholder="Tone (e.g., Consultative, accurate)"
                    className="px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                  />
                  <input
                    value={newNiche.complianceRules}
                    onChange={(e) => setNewNiche({ ...newNiche, complianceRules: e.target.value })}
                    placeholder="Compliance guardrail rule"
                    className="px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                  />
                  <div className="sm:col-span-2 flex justify-end">
                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#00A699] rounded-lg cursor-pointer"
                    >
                      Publish Niche Template
                    </button>
                  </div>
                </form>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                {data.niches.map((n) => (
                  <div key={n.id} className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-bold text-[#102038]">{n.category}</h3>
                      <span className="font-mono text-xs text-[#64748B]">{n.services.length} services</span>
                    </div>
                    <div className="text-xs text-[#475569]">{n.subcategories.join(' · ')}</div>
                    <div className="text-xs text-[#64748B]">Guardrail: {n.complianceRules}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* CONTENT OVERSIGHT TAB */}
          {tab === 'oversight' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6">
                <h2 className="text-base font-bold text-[#102038] mb-4">Tenant Automation Controls</h2>
                <div className="divide-y divide-[#E2E8F0]">
                  {data.tenants.map((t) => (
                    <div key={t.id} className="py-3 flex items-center justify-between gap-4">
                      <div>
                        <div className="text-sm font-semibold text-[#102038]">{t.name}</div>
                        <div className="text-xs text-[#64748B]">
                          Mode: {t.preferences.approvalMode} · Automation:{' '}
                          <strong>{t.automationPaused ? 'Paused' : 'Active'}</strong>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            `pause-${t.id}`,
                            async () => {
                              await apiRequest(`/api/admin/tenants/${t.id}`, {
                                method: 'PATCH',
                                body: { automationPaused: !t.automationPaused },
                              });
                            },
                            `Automation ${t.automationPaused ? 'resumed' : 'paused'} for ${t.name}.`
                          )
                        }
                        className="px-3.5 py-1.5 text-xs font-semibold border border-[#CBD5E1] rounded-lg hover:bg-[#F7F9FC] cursor-pointer"
                      >
                        {t.automationPaused ? 'Resume Automation' : 'Pause Automation'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6">
                <h2 className="text-base font-bold text-[#102038] mb-4">Cross-Tenant Post Queue</h2>
                {data.posts.length === 0 ? (
                  <p className="text-sm text-[#64748B]">No customer posts have been drafted yet.</p>
                ) : (
                  <div className="divide-y divide-[#E2E8F0]">
                    {data.posts.map((p) => (
                      <div key={p.id} className="py-3 text-xs flex justify-between gap-4">
                        <div>
                          <div className="font-semibold text-sm text-[#102038]">{p.title}</div>
                          <div className="text-[#64748B]">
                            Tenant: {p.tenantId} · Status: {p.status} · Prompt: {p.promptVersion}
                          </div>
                          {p.flaggedReason && <div className="text-[#B45309] font-medium mt-0.5">{p.flaggedReason}</div>}
                        </div>
                        <span className="font-mono text-[#64748B] shrink-0">
                          {new Date(p.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SUPPORT TICKETS TAB */}
          {tab === 'tickets' && (
            <div className="space-y-4">
              {data.tickets.map((t) => (
                <div key={t.id} className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-3">
                  <div className="flex flex-wrap justify-between gap-2">
                    <div>
                      <div className="text-xs font-mono text-[#64748B]">
                        {t.id} · {t.tenantName} ({t.userEmail}) · Priority: {t.priority}
                      </div>
                      <h3 className="text-base font-bold text-[#102038] mt-0.5">{t.subject}</h3>
                    </div>
                    <span className="text-xs font-semibold uppercase text-[#00A699]">{t.status}</span>
                  </div>
                  <p className="text-sm text-[#334155]">{t.message}</p>
                  <div className="flex flex-wrap gap-2 pt-2">
                    <input
                      value={ticketReplies[t.id] ?? t.adminReply ?? ''}
                      onChange={(e) => setTicketReplies({ ...ticketReplies, [t.id]: e.target.value })}
                      placeholder="Write support reply..."
                      className="flex-1 min-w-[220px] px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        runAction(
                          `tkt-${t.id}`,
                          async () => {
                            await apiRequest(`/api/admin/tickets/${t.id}`, {
                              method: 'PATCH',
                              body: { adminReply: ticketReplies[t.id] ?? t.adminReply ?? '', status: 'resolved' },
                            });
                          },
                          'Ticket reply saved and marked resolved.'
                        )
                      }
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#00A699] rounded-lg cursor-pointer"
                    >
                      Reply & Resolve
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* AUDIT LOGS TAB */}
          {tab === 'audit' && (
            <div className="space-y-4">
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
                <input
                  value={auditQuery}
                  onChange={(e) => setAuditQuery(e.target.value)}
                  placeholder="Filter audit logs by action, actor email, or tenant ID..."
                  className="flex-1 min-w-[240px] px-3.5 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
                <button
                  type="button"
                  onClick={handleExportAuditCsv}
                  className="px-4 py-2 text-xs font-semibold text-[#102038] border border-[#CBD5E1] hover:bg-[#F7F9FC] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Export Audit CSV
                </button>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E2E8F0] text-[#64748B] bg-[#F7F9FC]">
                    <tr>
                      <th className="px-4 py-3 font-medium">Timestamp</th>
                      <th className="px-4 py-3 font-medium">Action</th>
                      <th className="px-4 py-3 font-medium">Actor</th>
                      <th className="px-4 py-3 font-medium">Tenant</th>
                      <th className="px-4 py-3 font-medium text-right">Tokens / Cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {filteredLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="px-4 py-3 font-mono text-[#64748B] whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-[#102038]">{log.action}</td>
                        <td className="px-4 py-3 text-[#475569]">
                          {log.actorEmail} ({log.actorRole})
                        </td>
                        <td className="px-4 py-3 font-mono text-[#64748B]">{log.tenantId || 'platform'}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#475569]">
                          {log.tokens > 0 ? `${log.tokens} / $${log.costUsd}` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SYSTEM SETTINGS & PRIVACY DELETION TAB */}
          {tab === 'settings' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
                <h2 className="text-lg font-bold text-[#102038]">Platform Branding & System Policies</h2>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1">Configurable Brand Name</label>
                    <input
                      value={sysForm.brandName}
                      onChange={(e) => setSysForm({ ...sysForm, brandName: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1">Support Email</label>
                    <input
                      value={sysForm.supportEmail}
                      onChange={(e) => setSysForm({ ...sysForm, supportEmail: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1">Default Trial Days</label>
                    <input
                      type="number"
                      value={sysForm.defaultTrialDays}
                      onChange={(e) => setSysForm({ ...sysForm, defaultTrialDays: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1">Audit Retention (Days)</label>
                    <input
                      type="number"
                      value={sysForm.dataRetentionDays}
                      onChange={(e) => setSysForm({ ...sysForm, dataRetentionDays: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-lg"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    runAction(
                      'save-sys',
                      async () => {
                        await apiRequest('/api/admin/system-settings', { method: 'PATCH', body: sysForm });
                      },
                      'System settings updated.'
                    )
                  }
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-[#00A699] rounded-lg cursor-pointer"
                >
                  Save System Settings
                </button>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6">
                <h3 className="text-base font-bold text-[#102038] mb-3">Privacy & Data Deletion Requests</h3>
                {data.deletionRequests.length === 0 ? (
                  <p className="text-sm text-[#64748B]">No data deletion requests queued.</p>
                ) : (
                  <div className="divide-y divide-[#E2E8F0]">
                    {data.deletionRequests.map((d) => (
                      <div key={d.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                        <div>
                          <div className="font-semibold text-sm text-[#102038]">{d.email}</div>
                          <div className="text-[#64748B]">{d.reason}</div>
                        </div>
                        <select
                          value={d.status}
                          onChange={(e) =>
                            runAction(`del-req-${d.id}`, async () => {
                              await apiRequest(`/api/admin/deletion-requests/${d.id}`, {
                                method: 'PATCH',
                                body: { status: e.target.value },
                              });
                            })
                          }
                          className="px-2.5 py-1.5 border border-[#CBD5E1] rounded-lg bg-white"
                        >
                          <option value="received">Received</option>
                          <option value="processing">Processing</option>
                          <option value="completed">Completed</option>
                        </select>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Create Tenant Modal */}
      {showCreateTenant && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#102038] flex items-center gap-2">
                <Building2 className="w-5 h-5 text-[#00A699]" />
                Create Customer Tenant Workspace
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateTenant(false)}
                className="text-[#64748B] hover:text-[#102038] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(
                  'create-tenant',
                  async () => {
                    await apiRequest('/api/admin/tenants', { method: 'POST', body: newTenant });
                    setShowCreateTenant(false);
                    setNewTenant({
                      businessName: '',
                      ownerName: '',
                      email: '',
                      mobile: '',
                      password: '',
                      planId: data.plans[0]?.id || 'starter',
                      nicheId: data.niches[0]?.id || 'healthcare',
                      city: '',
                    });
                  },
                  'Customer tenant created with default 1-GMB quota.'
                );
              }}
              className="grid sm:grid-cols-2 gap-3"
            >
              <input
                required
                placeholder="Business Name"
                value={newTenant.businessName}
                onChange={(e) => setNewTenant({ ...newTenant, businessName: e.target.value })}
                className="px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
              <input
                required
                placeholder="Owner Full Name"
                value={newTenant.ownerName}
                onChange={(e) => setNewTenant({ ...newTenant, ownerName: e.target.value })}
                className="px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
              <input
                required
                type="email"
                placeholder="Owner Email"
                value={newTenant.email}
                onChange={(e) => setNewTenant({ ...newTenant, email: e.target.value })}
                className="px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
              <input
                required
                type="password"
                minLength={8}
                placeholder="Temporary Password (8+ chars)"
                value={newTenant.password}
                onChange={(e) => setNewTenant({ ...newTenant, password: e.target.value })}
                className="px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
              <select
                value={newTenant.planId}
                onChange={(e) => setNewTenant({ ...newTenant, planId: e.target.value })}
                className="px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
              >
                {data.plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (${p.monthlyPrice}/mo)
                  </option>
                ))}
              </select>
              <select
                value={newTenant.nicheId}
                onChange={(e) => setNewTenant({ ...newTenant, nicheId: e.target.value })}
                className="px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
              >
                {data.niches.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.category}
                  </option>
                ))}
              </select>
              <input
                placeholder="City"
                value={newTenant.city}
                onChange={(e) => setNewTenant({ ...newTenant, city: e.target.value })}
                className="sm:col-span-2 px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
              <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateTenant(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#475569] border border-[#CBD5E1] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#00A699] rounded-lg cursor-pointer"
                >
                  Create Tenant
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
