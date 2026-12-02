import React, { useState } from 'react';
import { Check, Lock, ShieldCheck } from 'lucide-react';
import type {
  BusinessProfile,
  EligibleLocation,
  GoogleConnection,
  NicheTemplate,
  SeoAuditItem,
  Tenant,
} from '../types';
import { apiRequest } from '../lib/api';

interface OnboardingWizardProps {
  brandName: string;
  tenant: Tenant;
  niches: NicheTemplate[];
  connection: GoogleConnection | null;
  eligibleLocations: EligibleLocation[];
  profiles: BusinessProfile[];
  seoAudits: SeoAuditItem[];
  onRefresh: () => Promise<void>;
  onSignOut: () => void;
}

const STEPS = [
  '01. Account Created',
  '02. Choose Niche',
  '03. Connect GMB',
  '04. One-Profile Check',
  '05. Profile Audit',
  '06. Set Preferences',
  '07. Enter Dashboard',
];

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({
  brandName,
  tenant,
  niches,
  connection,
  eligibleLocations,
  profiles,
  seoAudits,
  onRefresh,
  onSignOut,
}) => {
  const [step, setStep] = useState<number>(Math.max(2, tenant.onboardingStep || 2));
  const [nicheId, setNicheId] = useState<string>(tenant.nicheId || niches[0]?.id || 'healthcare');
  const [city, setCity] = useState<string>(tenant.city || '');
  const [serviceArea, setServiceArea] = useState<string>(tenant.serviceArea || '');
  const [oauthEmail, setOauthEmail] = useState<string>('');
  const [selectedLocId, setSelectedLocId] = useState<string>(eligibleLocations[0]?.googleLocationId || '');
  const [language, setLanguage] = useState<string>(tenant.preferences.language || 'English');
  const [postFrequency, setPostFrequency] = useState<'weekly' | 'biweekly' | 'twice_weekly'>(
    tenant.preferences.postFrequency || 'weekly'
  );
  const [approvalMode, setApprovalMode] = useState<'draft_approval' | 'permitted_auto'>(
    tenant.preferences.approvalMode || 'draft_approval'
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blockedMsg, setBlockedMsg] = useState<string | null>(null);

  const activeProfiles = profiles.filter((p) => p.status === 'active');
  const selectedNiche = niches.find((n) => n.id === nicheId) || niches[0];

  const handleSaveNiche = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await apiRequest('/api/tenant/onboarding', {
        method: 'PATCH',
        body: { nicheId, city, serviceArea, onboardingStep: 3 },
      });
      await onRefresh();
      setStep(3);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleOAuthConsent = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ eligibleLocations: EligibleLocation[] }>('/api/gmb/oauth-consent', {
        method: 'POST',
        body: { googleEmail: oauthEmail },
      });
      if (res.eligibleLocations[0]) {
        setSelectedLocId(res.eligibleLocations[0].googleLocationId);
      }
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleConnectLocation = async (locId: string) => {
    setError(null);
    setBlockedMsg(null);
    setBusy(true);
    try {
      await apiRequest('/api/gmb/connect', {
        method: 'POST',
        body: { googleLocationId: locId },
      });
      await apiRequest('/api/tenant/onboarding', {
        method: 'PATCH',
        body: { onboardingStep: 4 },
      });
      await onRefresh();
      setStep(4);
    } catch (err: unknown) {
      const msg = (err as Error).message;
      if (msg.includes('1 Google Business Profile')) {
        setBlockedMsg(msg);
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleFinishPreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await apiRequest('/api/tenant/onboarding', {
        method: 'PATCH',
        body: {
          preferences: {
            language,
            postFrequency,
            approvalMode,
            autoReplyOptIn: false,
          },
          onboardingStep: 7,
          onboardingCompleted: true,
        },
      });
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#102038] flex flex-col">
      <header className="bg-[#102038] text-white border-b border-white/10">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-bold text-base whitespace-nowrap">{brandName}</span>
            <span className="text-white/30">/</span>
            <span className="text-sm text-[#CBD5E1] truncate">{tenant.name} · Onboarding</span>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="text-xs font-medium text-[#CBD5E1] hover:text-white cursor-pointer whitespace-nowrap"
          >
            Sign Out
          </button>
        </div>
      </header>

      <div className="max-w-5xl mx-auto w-full px-6 py-10 flex-1 grid lg:grid-cols-12 gap-8">
        {/* Left Progress Rail */}
        <aside className="lg:col-span-4">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6">
            <h2 className="text-sm font-semibold text-[#102038] mb-4">Customer Onboarding Journey</h2>
            <ol className="space-y-3">
              {STEPS.map((label, idx) => {
                const num = idx + 1;
                const isDone = num < step;
                const isCurrent = num === step;
                return (
                  <li key={label} className="flex items-center gap-3 text-sm">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center font-mono text-xs font-semibold shrink-0 ${
                        isDone
                          ? 'bg-[#00A699] text-white'
                          : isCurrent
                            ? 'bg-[#102038] text-white'
                            : 'bg-[#F1F5F9] text-[#64748B]'
                      }`}
                    >
                      {isDone ? <Check className="w-3.5 h-3.5" /> : num}
                    </span>
                    <span className={isCurrent ? 'font-semibold text-[#102038]' : 'text-[#475569]'}>{label}</span>
                  </li>
                );
              })}
            </ol>
            <div className="mt-6 pt-5 border-t border-[#E2E8F0] text-xs text-[#64748B] flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#00A699] shrink-0 mt-0.5" />
              <span>OAuth 2.0 only. We never ask for your Google password.</span>
            </div>
          </div>
        </aside>

        {/* Right Step Canvas */}
        <section className="lg:col-span-8">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8">
            {error && (
              <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>
            )}

            {step === 2 && (
              <form onSubmit={handleSaveNiche} className="space-y-5">
                <div>
                  <h1 className="text-2xl font-bold text-[#102038]">02. Choose your business niche & service area</h1>
                  <p className="text-sm text-[#475569] mt-1">
                    Your niche controls suggested services, local keyword seeds, post themes, tone, and compliance
                    guardrails.
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  {niches.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => setNicheId(n.id)}
                      className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                        nicheId === n.id
                          ? 'border-[#00A699] bg-[#DCF6F2]/50'
                          : 'border-[#E2E8F0] hover:border-[#CBD5E1] bg-white'
                      }`}
                    >
                      <div className="text-sm font-semibold text-[#102038]">{n.category}</div>
                      <div className="text-xs text-[#475569] mt-1 truncate">{n.subcategories.join(' · ')}</div>
                    </button>
                  ))}
                </div>

                {selectedNiche && (
                  <div className="p-4 rounded-xl bg-[#F7F9FC] border border-[#E2E8F0] text-xs text-[#475569]">
                    <span className="font-semibold text-[#102038]">Niche compliance rule: </span>
                    {selectedNiche.complianceRules}
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-[#102038] mb-1">Primary City</label>
                    <input
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Bengaluru, Jaipur, Austin..."
                      className="w-full px-3.5 py-2.5 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#00A699]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#102038] mb-1">Neighborhoods / Service Area</label>
                    <input
                      type="text"
                      required
                      value={serviceArea}
                      onChange={(e) => setServiceArea(e.target.value)}
                      placeholder="Indiranagar, Koramangala..."
                      className="w-full px-3.5 py-2.5 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#00A699]"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-5 py-2.5 text-sm font-semibold text-white bg-[#00A699] hover:bg-[#008F84] rounded-lg transition-colors cursor-pointer"
                  >
                    {busy ? 'Saving...' : 'Save Niche & Continue to Google OAuth'}
                  </button>
                </div>
              </form>
            )}

            {step === 3 && (
              <div className="space-y-6">
                <div>
                  <h1 className="text-2xl font-bold text-[#102038]">03. Connect Google Business Profile via OAuth</h1>
                  <p className="text-sm text-[#475569] mt-1">
                    Authorize read/manage access with scope{' '}
                    <span className="font-mono text-xs text-[#102038]">business.manage</span>, then choose exactly ONE
                    eligible location.
                  </p>
                </div>

                {!connection || connection.status !== 'connected' ? (
                  <div className="p-6 rounded-xl bg-[#F7F9FC] border border-[#E2E8F0] space-y-4">
                    <div className="text-sm font-semibold text-[#102038]">Google OAuth 2.0 Consent Authorization</div>
                    <p className="text-xs text-[#475569] leading-relaxed">
                      Confirm the Google account email that owns or manages your Google Business Profile. No password is
                      requested; only scoped OAuth authorization is recorded.
                    </p>
                    <input
                      type="email"
                      value={oauthEmail}
                      onChange={(e) => setOauthEmail(e.target.value)}
                      placeholder="google-owner@business.com (optional, defaults to account email)"
                      className="w-full px-3.5 py-2.5 text-sm border border-[#CBD5E1] rounded-lg bg-white focus:outline-none focus:border-[#00A699]"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleOAuthConsent}
                      className="px-5 py-2.5 text-sm font-semibold text-white bg-[#102038] hover:bg-[#18304E] rounded-lg transition-colors cursor-pointer"
                    >
                      {busy ? 'Authorizing OAuth...' : 'Grant Google Business Profile OAuth Consent'}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="p-4 rounded-xl bg-[#DCF6F2] text-xs text-[#102038] flex items-center justify-between">
                      <span>
                        OAuth Authorized for <strong>{connection.googleEmail}</strong> · Scope: business.manage
                      </span>
                      <span className="font-mono font-semibold tabular-nums">
                        Quota: {activeProfiles.length} / {tenant.maxActiveGmbProfiles}
                      </span>
                    </div>

                    <div className="space-y-3">
                      {eligibleLocations.map((loc) => {
                        const isSelected = selectedLocId === loc.googleLocationId;
                        return (
                          <div
                            key={loc.googleLocationId}
                            onClick={() => setSelectedLocId(loc.googleLocationId)}
                            className={`p-4 rounded-xl border transition-colors cursor-pointer ${
                              isSelected ? 'border-[#00A699] bg-[#DCF6F2]/40' : 'border-[#E2E8F0] hover:border-[#CBD5E1]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-semibold text-[#102038]">{loc.displayName}</span>
                              <span className="font-mono text-xs text-[#475569]">{loc.verificationState}</span>
                            </div>
                            <div className="text-xs text-[#475569] mt-1">
                              {loc.category} · {loc.address}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <button
                        type="button"
                        onClick={() => setStep(2)}
                        className="text-sm font-medium text-[#475569] hover:text-[#102038] cursor-pointer"
                      >
                        Back
                      </button>
                      <button
                        type="button"
                        disabled={busy || !selectedLocId}
                        onClick={() => handleConnectLocation(selectedLocId)}
                        className="px-5 py-2.5 text-sm font-semibold text-white bg-[#00A699] hover:bg-[#008F84] rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {busy ? 'Connecting...' : 'Connect Selected Location (1 of 1)'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {step === 4 && (
              <div className="space-y-6">
                <div>
                  <h1 className="text-2xl font-bold text-[#102038]">04. One-Profile Quota Verification</h1>
                  <p className="text-sm text-[#475569] mt-1">
                    Your primary location is active. Additional locations are blocked at the server layer until approved
                    by the Super Admin.
                  </p>
                </div>

                {activeProfiles[0] && (
                  <div className="p-5 rounded-xl bg-[#DCF6F2]/50 border border-[#00A699]/30">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-[#102038]">{activeProfiles[0].displayName}</span>
                      <span className="font-mono text-xs font-semibold text-[#00A699]">
                        Active · Slot 1 / {tenant.maxActiveGmbProfiles}
                      </span>
                    </div>
                    <p className="text-xs text-[#475569] mt-1">
                      {activeProfiles[0].category} · {activeProfiles[0].address}
                    </p>
                  </div>
                )}

                <div className="p-5 rounded-xl bg-[#F7F9FC] border border-[#E2E8F0] space-y-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#102038]">
                    <Lock className="w-4 h-4 text-[#F5A623]" />
                    Verify Backend Quota Guard
                  </div>
                  <p className="text-xs text-[#475569]">
                    Attempting to connect a second branch directly is rejected by the backend transaction lock.
                  </p>
                  {blockedMsg && (
                    <div className="p-3 rounded-lg bg-[#FEF3C7] text-[#92400E] text-xs font-medium">{blockedMsg}</div>
                  )}
                  {eligibleLocations[1] && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleConnectLocation(eligibleLocations[1].googleLocationId)}
                      className="px-4 py-2 text-xs font-semibold text-[#102038] bg-white border border-[#CBD5E1] hover:bg-[#F1F5F9] rounded-lg cursor-pointer"
                    >
                      Test Connecting Second Branch ({eligibleLocations[1].displayName})
                    </button>
                  )}
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setStep(5)}
                    className="px-5 py-2.5 text-sm font-semibold text-white bg-[#00A699] hover:bg-[#008F84] rounded-lg transition-colors cursor-pointer"
                  >
                    Continue to Initial Profile Audit
                  </button>
                </div>
              </div>
            )}

            {step === 5 && (
              <div className="space-y-6">
                <div>
                  <h1 className="text-2xl font-bold text-[#102038]">05. Synced Profile Health Checklist</h1>
                  <p className="text-sm text-[#475569] mt-1">
                    Initial profile fields were synced and checked against your{' '}
                    <strong>{selectedNiche?.category}</strong> niche checklist.
                  </p>
                </div>

                <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-xl">
                  {seoAudits.map((item) => (
                    <div key={item.id} className="p-4 flex items-start justify-between gap-4">
                      <div>
                        <div className="text-sm font-semibold text-[#102038]">{item.title}</div>
                        <p className="text-xs text-[#475569] mt-1">{item.recommendation}</p>
                      </div>
                      <span className="font-mono text-xs text-[#64748B] whitespace-nowrap">
                        {item.category} · {item.priority}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setStep(6)}
                    className="px-5 py-2.5 text-sm font-semibold text-white bg-[#00A699] hover:bg-[#008F84] rounded-lg transition-colors cursor-pointer"
                  >
                    Continue to Preferences
                  </button>
                </div>
              </div>
            )}

            {step >= 6 && (
              <form onSubmit={handleFinishPreferences} className="space-y-5">
                <div>
                  <h1 className="text-2xl font-bold text-[#102038]">06. Set Content & Approval Preferences</h1>
                  <p className="text-sm text-[#475569] mt-1">
                    Draft + Human Approval is active by default so you remain in full control of public posts and review
                    replies.
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-[#102038] mb-1">Content Language</label>
                    <select
                      value={language}
                      onChange={(e) => setLanguage(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                    >
                      <option value="English">English</option>
                      <option value="English + Hinglish">English + Hinglish</option>
                      <option value="Hindi">Hindi</option>
                      <option value="Spanish">Spanish</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#102038] mb-1">Posting Cadence</label>
                    <select
                      value={postFrequency}
                      onChange={(e) => setPostFrequency(e.target.value as 'weekly' | 'biweekly' | 'twice_weekly')}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                    >
                      <option value="weekly">Weekly (4 posts/month)</option>
                      <option value="twice_weekly">Twice Weekly (8 posts/month)</option>
                      <option value="biweekly">Bi-Weekly (2 posts/month)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#102038] mb-2">Approval Control Mode</label>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setApprovalMode('draft_approval')}
                      className={`text-left p-4 rounded-xl border cursor-pointer ${
                        approvalMode === 'draft_approval'
                          ? 'border-[#00A699] bg-[#DCF6F2]/40'
                          : 'border-[#E2E8F0] bg-white'
                      }`}
                    >
                      <div className="text-sm font-semibold text-[#102038]">Draft + Human Approval (Recommended)</div>
                      <p className="text-xs text-[#475569] mt-1">
                        Every AI post and reply requires explicit owner sign-off before scheduling or publishing.
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setApprovalMode('permitted_auto')}
                      className={`text-left p-4 rounded-xl border cursor-pointer ${
                        approvalMode === 'permitted_auto'
                          ? 'border-[#00A699] bg-[#DCF6F2]/40'
                          : 'border-[#E2E8F0] bg-white'
                      }`}
                    >
                      <div className="text-sm font-semibold text-[#102038]">Permitted Automation Opt-In</div>
                      <p className="text-xs text-[#475569] mt-1">
                        Allow scheduling for verified non-sensitive drafts; complaints remain flagged for human review.
                      </p>
                    </button>
                  </div>
                </div>

                <div className="flex justify-end pt-3">
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-6 py-2.5 text-sm font-semibold text-white bg-[#00A699] hover:bg-[#008F84] rounded-lg transition-colors cursor-pointer"
                  >
                    {busy ? 'Finalizing Workspace...' : 'Complete Onboarding & Enter Dashboard'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
