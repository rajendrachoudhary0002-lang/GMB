import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  FileCheck2,
  Lock,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import type { NicheTemplate, Plan } from '../types';
import { apiRequest } from '../lib/api';

interface PublicPagesProps {
  brandName: string;
  supportEmail: string;
  plans: Plan[];
  niches: NicheTemplate[];
  needsAdminSetup: boolean;
  activeSubPage: 'landing' | 'terms' | 'deletion';
  onNavigateSubPage: (page: 'landing' | 'terms' | 'deletion') => void;
  onOpenAuth: (mode: 'login' | 'register' | 'admin-setup', planId?: string) => void;
}

export const PublicPages: React.FC<PublicPagesProps> = ({
  brandName,
  supportEmail,
  plans,
  niches,
  needsAdminSetup,
  activeSubPage,
  onNavigateSubPage,
  onOpenAuth,
}) => {
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [selectedNicheId, setSelectedNicheId] = useState<string>(niches[0]?.id || 'healthcare');
  const [delEmail, setDelEmail] = useState('');
  const [delReason, setDelReason] = useState('');
  const [delStatus, setDelStatus] = useState<string | null>(null);
  const [delError, setDelError] = useState<string | null>(null);
  const [delLoading, setDelLoading] = useState(false);

  const selectedNiche = niches.find((n) => n.id === selectedNicheId) || niches[0];

  const handleDeletionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDelError(null);
    setDelStatus(null);
    setDelLoading(true);
    try {
      await apiRequest('/api/public/data-deletion', {
        method: 'POST',
        body: { email: delEmail, reason: delReason },
      });
      setDelStatus(
        'Your data deletion and OAuth revocation request has been logged in our compliance queue. You will receive confirmation at the provided email.'
      );
      setDelEmail('');
      setDelReason('');
    } catch (err) {
      setDelError((err as Error).message);
    } finally {
      setDelLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F9FC] text-[#102038]">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => onNavigateSubPage('landing')}
            className="text-lg font-bold tracking-tight text-[#102038] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {brandName}
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#475569]">
            <a
              href="#platform"
              onClick={() => onNavigateSubPage('landing')}
              className="hover:text-[#102038] transition-colors whitespace-nowrap shrink-0"
            >
              Platform
            </a>
            <a
              href="#governance"
              onClick={() => onNavigateSubPage('landing')}
              className="hover:text-[#102038] transition-colors whitespace-nowrap shrink-0"
            >
              One-GMB Rule
            </a>
            <a
              href="#niches"
              onClick={() => onNavigateSubPage('landing')}
              className="hover:text-[#102038] transition-colors whitespace-nowrap shrink-0"
            >
              Niches
            </a>
            <a
              href="#pricing"
              onClick={() => onNavigateSubPage('landing')}
              className="hover:text-[#102038] transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
            <button
              type="button"
              onClick={() => onNavigateSubPage('terms')}
              className="hover:text-[#102038] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Compliance
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#00A699] hover:bg-[#008F84] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          </div>
        </div>
      </header>

      {activeSubPage === 'terms' && (
        <main className="flex-1 max-w-4xl mx-auto w-full px-6 py-16">
          <button
            type="button"
            onClick={() => onNavigateSubPage('landing')}
            className="text-sm font-medium text-[#00A699] hover:text-[#008F84] mb-6 cursor-pointer"
          >
            Back to overview
          </button>
          <h1 className="text-3xl font-bold tracking-tight text-[#102038] mb-4">
            Terms of Service, Privacy & Google API Compliance
          </h1>
          <p className="text-sm text-[#475569] mb-10">
            Effective Date: December 2026 · Tenant Isolation & OAuth Policy
          </p>

          <div className="space-y-8 bg-white border border-[#E2E8F0] rounded-2xl p-8">
            <section>
              <h2 className="text-lg font-semibold text-[#102038] mb-2">01. No Guaranteed Search Rankings</h2>
              <p className="text-sm leading-relaxed text-[#475569]">
                {brandName} provides structured Google Business Profile completeness audits, niche-aligned content
                drafting, review response workflows, and observed local metrics. We never guarantee #1 rankings or fixed
                positions on Google Search or Google Maps.
              </p>
            </section>
            <section className="pt-6 border-t border-[#E2E8F0]">
              <h2 className="text-lg font-semibold text-[#102038] mb-2">
                02. Google OAuth Consent & Credential Security
              </h2>
              <p className="text-sm leading-relaxed text-[#475569]">
                Business owners authorize profile access strictly via OAuth 2.0 scopes. {brandName} never requests,
                collects, or stores Google account passwords. Customers may disconnect a profile and revoke OAuth access
                at any time from the Business Profile screen; quota slots release only after revocation and sync cleanup
                complete.
              </p>
            </section>
            <section className="pt-6 border-t border-[#E2E8F0]">
              <h2 className="text-lg font-semibold text-[#102038] mb-2">
                03. Human-in-the-Loop AI & Anti-Manipulation Policy
              </h2>
              <p className="text-sm leading-relaxed text-[#475569]">
                Public posts and review replies default to Draft + Human Approval. Fake reviews, review gating,
                prohibited incentives, impersonation, and automated Maps scraping are strictly forbidden across all
                tenant workspaces. Every AI prompt, approval, and publish action is logged with actor and timestamp.
              </p>
            </section>
            <section className="pt-6 border-t border-[#E2E8F0]">
              <h2 className="text-lg font-semibold text-[#102038] mb-2">
                04. Tenant Data Isolation, Export & Deletion
              </h2>
              <p className="text-sm leading-relaxed text-[#475569] mb-4">
                Every customer workspace is isolated by tenant identifier across APIs, analytics, billing, and OAuth
                tokens. Customers may export workspace records in JSON format at any time or submit a formal data
                deletion request.
              </p>
              <button
                type="button"
                onClick={() => onNavigateSubPage('deletion')}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#102038] hover:bg-[#18304E] rounded-lg transition-colors cursor-pointer"
              >
                Open Data Deletion Request Form
              </button>
            </section>
          </div>
        </main>
      )}

      {activeSubPage === 'deletion' && (
        <main className="flex-1 max-w-2xl mx-auto w-full px-6 py-16">
          <button
            type="button"
            onClick={() => onNavigateSubPage('landing')}
            className="text-sm font-medium text-[#00A699] hover:text-[#008F84] mb-6 cursor-pointer"
          >
            Back to overview
          </button>
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8">
            <h1 className="text-2xl font-bold text-[#102038] mb-2">Data Deletion & OAuth Revocation Request</h1>
            <p className="text-sm text-[#475569] mb-6">
              Submit your account email to request permanent deletion of workspace data, generated drafts, audit
              references, and OAuth connection records.
            </p>
            {delStatus && (
              <div className="mb-6 p-4 rounded-xl bg-[#DCF6F2] text-[#102038] text-sm font-medium">{delStatus}</div>
            )}
            {delError && (
              <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
                {delError}
              </div>
            )}
            <form onSubmit={handleDeletionSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[#102038] mb-1.5">Account Email</label>
                <input
                  type="email"
                  required
                  value={delEmail}
                  onChange={(e) => setDelEmail(e.target.value)}
                  placeholder="owner@business.com"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#00A699]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#102038] mb-1.5">Deletion Scope / Notes</label>
                <textarea
                  rows={4}
                  value={delReason}
                  onChange={(e) => setDelReason(e.target.value)}
                  placeholder="Specify workspace name or confirm full account & OAuth token removal..."
                  className="w-full px-3.5 py-2.5 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#00A699]"
                />
              </div>
              <button
                type="submit"
                disabled={delLoading}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-[#102038] hover:bg-[#18304E] rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
              >
                {delLoading ? 'Submitting Request...' : 'Submit Deletion Request'}
              </button>
            </form>
          </div>
        </main>
      )}

      {activeSubPage === 'landing' && (
        <main className="flex-1">
          {/* Hero Section */}
          <section id="platform" className="bg-[#102038] text-white">
            <div className="max-w-7xl mx-auto px-6 py-20 lg:py-24 grid lg:grid-cols-12 gap-12 items-stretch">
              <div className="lg:col-span-7 flex flex-col justify-center">
                <p className="text-sm font-medium text-[#5EEAD4] mb-4">
                  Multi-Tenant Local SEO SaaS · Approval-First AI · Strict One-GMB Governance
                </p>
                <h1 className="text-4xl lg:text-[52px] font-bold tracking-tight leading-[1.08] text-white mb-6 max-w-2xl">
                  Govern every Google Business Profile with isolated workspaces and verifiable AI workflows.
                </h1>
                <p className="text-base lg:text-lg text-[#CBD5E1] leading-relaxed max-w-xl mb-8">
                  Built for platform owners operating local SEO SaaS at scale. Enforce one active profile per customer
                  by default, route extra locations through Super Admin approval, and draft niche-accurate posts and
                  review replies with human control.
                </p>

                <div className="flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => onOpenAuth('register', 'starter')}
                    className="px-6 py-3 text-sm font-semibold text-white bg-[#00A699] hover:bg-[#008F84] rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                  >
                    Create Customer Workspace
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAuth(needsAdminSetup ? 'admin-setup' : 'login')}
                    className="px-5 py-3 text-sm font-semibold text-white bg-[#18304E] hover:bg-[#234168] border border-white/15 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {needsAdminSetup ? 'Initialize Super Admin Owner' : 'Super Admin Console'}
                  </button>
                </div>

                <div className="mt-10 pt-8 border-t border-white/10 grid sm:grid-cols-3 gap-6 text-sm">
                  <div>
                    <div className="font-mono text-xl font-semibold text-white tabular-nums">1 Profile</div>
                    <div className="text-[#94A3B8] mt-1">Default tenant quota enforced transactionally</div>
                  </div>
                  <div>
                    <div className="font-mono text-xl font-semibold text-white tabular-nums">8 Verticals</div>
                    <div className="text-[#94A3B8] mt-1">Admin-editable niche templates & guardrails</div>
                  </div>
                  <div>
                    <div className="font-mono text-xl font-semibold text-white tabular-nums">100% Audited</div>
                    <div className="text-[#94A3B8] mt-1">Approvals, prompts, tokens & OAuth events</div>
                  </div>
                </div>
              </div>

              {/* Architectural Product Preview Panel */}
              <div className="lg:col-span-5 flex flex-col">
                <div className="bg-[#18304E] border border-white/10 rounded-2xl p-6 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between pb-4 border-b border-white/10">
                      <span className="text-sm font-semibold text-white">Quota & Approval Engine</span>
                      <span className="font-mono text-xs text-[#5EEAD4]">Server-Enforced Policy</span>
                    </div>

                    <div className="mt-5 space-y-4">
                      <div className="p-4 rounded-xl bg-[#102038] border border-white/10">
                        <div className="flex items-center justify-between text-xs text-[#94A3B8] mb-1">
                          <span>Tenant Workspace Quota</span>
                          <span className="font-mono text-[#5EEAD4] tabular-nums">1 / 1 Active</span>
                        </div>
                        <div className="text-sm font-semibold text-white">Apex Dental — Indiranagar</div>
                        <div className="text-xs text-[#CBD5E1] mt-1">
                          OAuth Scope: business.manage · Connected · Draft + Approval Mode
                        </div>
                      </div>

                      <div className="p-4 rounded-xl bg-[#102038] border border-[#F5A623]/40">
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="text-[#F5A623] font-semibold">Second Profile Attempt Blocked</span>
                          <span className="font-mono text-[#CBD5E1]">HTTP 403</span>
                        </div>
                        <p className="text-xs text-[#CBD5E1] leading-relaxed">
                          &ldquo;Your plan includes 1 Google Business Profile. Submit a request to the platform admin to
                          connect another location.&rdquo;
                        </p>
                      </div>

                      <div className="p-4 rounded-xl bg-[#102038] border border-white/10">
                        <div className="flex items-center justify-between text-xs text-[#94A3B8] mb-1">
                          <span>Super Admin Review Queue</span>
                          <span className="font-mono text-[#F5A623]">Pending Decision</span>
                        </div>
                        <div className="text-sm font-medium text-white">
                          Whitefield Branch Request · Audit Trail Armed
                        </div>
                        <div className="mt-3 flex items-center gap-3 text-xs font-medium">
                          <span className="text-[#5EEAD4]">Approve (+1 Slot)</span>
                          <span className="text-white/30">·</span>
                          <span className="text-[#F5A623]">Request Clarification</span>
                          <span className="text-white/30">·</span>
                          <span className="text-red-300">Reject with Reason</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-[#94A3B8] mt-6 pt-4 border-t border-white/10">
                    Compliance notice: Never promises #1 rankings. All AI copy relies solely on verified profile facts.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Governance & Mechanism-to-Outcome Section */}
          <section id="governance" className="max-w-7xl mx-auto px-6 py-20">
            <div className="max-w-2xl mb-12">
              <p className="text-sm font-semibold text-[#00A699] mb-2">Non-Negotiable Architecture</p>
              <h2 className="text-3xl font-bold tracking-tight text-[#102038] mb-3">
                Built around tenant isolation, quota discipline, and owner approval.
              </h2>
              <p className="text-base text-[#475569]">
                Every permission is enforced in server-side APIs and transaction locks—never just hidden in the UI.
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6">
                <Lock className="w-5 h-5 text-[#00A699] mb-4" />
                <h3 className="text-lg font-semibold text-[#102038] mb-2">01. One-GMB Quota Enforcement</h3>
                <p className="text-sm text-[#475569] leading-relaxed">
                  Each customer account starts at <span className="font-mono text-[#102038]">max_active_gmb_profiles = 1</span>.
                  Connecting a second location is blocked server-side until Super Admin reviews and approves the request.
                </p>
              </div>
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6">
                <Sparkles className="w-5 h-5 text-[#00A699] mb-4" />
                <h3 className="text-lg font-semibold text-[#102038] mb-2">02. Guardrailed AI Content Engine</h3>
                <p className="text-sm text-[#475569] leading-relaxed">
                  Gemini drafts local SEO checklists, posts, keywords, and review replies strictly from verified
                  business fields. Banned claims are flagged automatically, and sensitive reviews require human review.
                </p>
              </div>
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6">
                <ShieldCheck className="w-5 h-5 text-[#00A699] mb-4" />
                <h3 className="text-lg font-semibold text-[#102038] mb-2">03. Super Admin Control Center</h3>
                <p className="text-sm text-[#475569] leading-relaxed">
                  Manage tenants, configure plan quotas, approve extra GMB requests, edit niche templates without code
                  releases, monitor AI token costs, and inspect immutable audit logs.
                </p>
              </div>
            </div>

            {/* Workflow States Strip */}
            <div className="mt-10 bg-white border border-[#E2E8F0] rounded-2xl p-6">
              <div className="flex items-center justify-between flex-wrap gap-2 mb-5">
                <h3 className="text-base font-semibold text-[#102038]">One-GMB Approval Workflow States</h3>
                <span className="text-xs text-[#475569]">Backend transaction + tenant quota check + audit log</span>
              </div>
              <div className="grid sm:grid-cols-5 gap-4">
                {[
                  { step: '01', title: 'No Profile', desc: 'OAuth consent & connect 1 eligible location' },
                  { step: '02', title: '1 Active Profile', desc: 'Second connect blocked automatically' },
                  { step: '03', title: 'Request Pending', desc: 'Customer submits location ID & reason' },
                  { step: '04', title: 'Approved', desc: 'Super Admin increments quota & logs actor' },
                  { step: '05', title: 'Rejected / Clarify', desc: 'Reason shown to customer; slot unchanged' },
                ].map((item) => (
                  <div key={item.step} className="p-4 rounded-xl bg-[#F7F9FC] border border-[#E2E8F0]">
                    <div className="font-mono text-xs font-semibold text-[#00A699] mb-1">{item.step}</div>
                    <div className="text-sm font-semibold text-[#102038]">{item.title}</div>
                    <p className="text-xs text-[#475569] mt-1 leading-relaxed">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Interactive Niche Verticals Section */}
          <section id="niches" className="bg-white border-y border-[#E2E8F0] py-20">
            <div className="max-w-7xl mx-auto px-6">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
                <div>
                  <p className="text-sm font-semibold text-[#00A699] mb-2">Vertical Templates</p>
                  <h2 className="text-3xl font-bold tracking-tight text-[#102038]">
                    Niche-driven onboarding & AI compliance rules
                  </h2>
                </div>
                <p className="text-sm text-[#475569] max-w-md">
                  Super Admins can add or update vertical templates live—instantly shaping onboarding checklists,
                  keyword seeds, post themes, and tone.
                </p>
              </div>

              <div className="grid lg:grid-cols-12 gap-8">
                <div className="lg:col-span-4 flex flex-col gap-2">
                  {niches.map((niche) => (
                    <button
                      key={niche.id}
                      type="button"
                      onClick={() => setSelectedNicheId(niche.id)}
                      className={`text-left px-4 py-3 rounded-xl border transition-colors cursor-pointer ${
                        selectedNiche?.id === niche.id
                          ? 'bg-[#102038] text-white border-[#102038]'
                          : 'bg-[#F7F9FC] text-[#102038] border-[#E2E8F0] hover:border-[#CBD5E1]'
                      }`}
                    >
                      <div className="text-sm font-semibold">{niche.category}</div>
                      <div
                        className={`text-xs mt-0.5 truncate ${
                          selectedNiche?.id === niche.id ? 'text-[#CBD5E1]' : 'text-[#475569]'
                        }`}
                      >
                        {niche.subcategories.join(' · ')}
                      </div>
                    </button>
                  ))}
                </div>

                {selectedNiche && (
                  <div className="lg:col-span-8 bg-[#F7F9FC] border border-[#E2E8F0] rounded-2xl p-8">
                    <div className="flex flex-wrap items-baseline justify-between gap-4 pb-5 border-b border-[#E2E8F0]">
                      <div>
                        <h3 className="text-2xl font-bold text-[#102038]">{selectedNiche.category}</h3>
                        <p className="text-sm text-[#475569] mt-1">
                          Tone: {selectedNiche.tone}
                        </p>
                      </div>
                      <span className="text-xs font-medium text-[#00A699]">Admin-Configurable Template</span>
                    </div>

                    <div className="grid md:grid-cols-2 gap-6 mt-6">
                      <div>
                        <h4 className="text-sm font-semibold text-[#102038] mb-2.5 flex items-center gap-2">
                          <Building2 className="w-4 h-4 text-[#00A699]" />
                          Suggested Services
                        </h4>
                        <ul className="space-y-1.5 text-sm text-[#475569]">
                          {selectedNiche.services.map((s) => (
                            <li key={s}>· {s}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <h4 className="text-sm font-semibold text-[#102038] mb-2.5 flex items-center gap-2">
                          <SlidersHorizontal className="w-4 h-4 text-[#00A699]" />
                          Post Themes & Keyword Seeds
                        </h4>
                        <ul className="space-y-1.5 text-sm text-[#475569]">
                          {selectedNiche.postThemes.map((t) => (
                            <li key={t}>· {t}</li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div className="mt-6 pt-5 border-t border-[#E2E8F0]">
                      <div className="text-xs font-semibold text-[#102038] mb-1 flex items-center gap-1.5">
                        <FileCheck2 className="w-4 h-4 text-[#F5A623]" />
                        Mandatory AI Guardrail
                      </div>
                      <p className="text-sm text-[#475569]">{selectedNiche.complianceRules}</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Pricing Section */}
          <section id="pricing" className="max-w-7xl mx-auto px-6 py-20">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
              <div>
                <p className="text-sm font-semibold text-[#00A699] mb-2">SaaS Commercials</p>
                <h2 className="text-3xl font-bold tracking-tight text-[#102038]">
                  Predictable quotas, configurable by Super Admin
                </h2>
                <p className="text-sm text-[#475569] mt-2">
                  Every plan includes 1 active Google Business Profile by default. Additional profiles always follow the
                  admin approval workflow.
                </p>
              </div>

              <div className="inline-flex items-center p-1 bg-white border border-[#E2E8F0] rounded-lg self-start">
                <button
                  type="button"
                  onClick={() => setBillingCycle('monthly')}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    billingCycle === 'monthly' ? 'bg-[#102038] text-white' : 'text-[#475569] hover:text-[#102038]'
                  }`}
                >
                  Monthly Billing
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('yearly')}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    billingCycle === 'yearly' ? 'bg-[#102038] text-white' : 'text-[#475569] hover:text-[#102038]'
                  }`}
                >
                  Annual (2 Months Free)
                </button>
              </div>
            </div>

            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
              {plans.map((plan) => {
                const price = billingCycle === 'monthly' ? plan.monthlyPrice : Math.round(plan.yearlyPrice / 12);
                const isPopular = plan.id === 'growth';
                return (
                  <div
                    key={plan.id}
                    className={`rounded-2xl p-6 flex flex-col justify-between border ${
                      isPopular
                        ? 'bg-[#102038] text-white border-[#102038]'
                        : 'bg-white text-[#102038] border-[#E2E8F0]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <h3 className="text-lg font-bold">{plan.name}</h3>
                        {isPopular && <span className="text-xs font-semibold text-[#5EEAD4]">Recommended</span>}
                      </div>
                      <p className={`text-xs mb-5 ${isPopular ? 'text-[#CBD5E1]' : 'text-[#475569]'}`}>
                        {plan.audience}
                      </p>

                      <div className="flex items-baseline gap-1 mb-6">
                        <span className="font-mono text-3xl font-bold tabular-nums">${price}</span>
                        <span className={`text-xs ${isPopular ? 'text-[#94A3B8]' : 'text-[#64748B]'}`}>/month</span>
                      </div>

                      <dl
                        className={`space-y-2.5 text-xs pb-5 mb-5 border-b ${
                          isPopular ? 'border-white/10' : 'border-[#E2E8F0]'
                        }`}
                      >
                        <div className="flex justify-between">
                          <dt className={isPopular ? 'text-[#CBD5E1]' : 'text-[#475569]'}>GMB Locations</dt>
                          <dd className="font-mono font-semibold tabular-nums">
                            {plan.gmbLocations} default{plan.id === 'agency' ? '*' : ''}
                          </dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className={isPopular ? 'text-[#CBD5E1]' : 'text-[#475569]'}>Posts / Month</dt>
                          <dd className="font-mono font-semibold tabular-nums">{plan.postsPerMonth}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className={isPopular ? 'text-[#CBD5E1]' : 'text-[#475569]'}>Tracked Keywords</dt>
                          <dd className="font-mono font-semibold tabular-nums">{plan.trackedKeywords}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className={isPopular ? 'text-[#CBD5E1]' : 'text-[#475569]'}>Monthly AI Credits</dt>
                          <dd className="font-mono font-semibold tabular-nums">{plan.aiCreditsMonthly}</dd>
                        </div>
                      </dl>

                      <ul className="space-y-2.5 mb-8">
                        {plan.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-2 text-xs leading-relaxed">
                            <Check
                              className={`w-4 h-4 shrink-0 mt-0.5 ${isPopular ? 'text-[#5EEAD4]' : 'text-[#00A699]'}`}
                            />
                            <span className={isPopular ? 'text-[#E2E8F0]' : 'text-[#334155]'}>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenAuth('register', plan.id)}
                      className={`w-full py-2.5 px-4 text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                        isPopular
                          ? 'bg-[#00A699] hover:bg-[#008F84] text-white'
                          : 'bg-[#F7F9FC] hover:bg-[#E2E8F0] text-[#102038] border border-[#CBD5E1]'
                      }`}
                    >
                      Start {plan.name} Workspace
                    </button>
                  </div>
                );
              })}
            </div>
            <p className="text-xs text-[#64748B] mt-4">
              * Agency workspaces may request custom multi-location quotas; every additional profile still requires Super
              Admin approval and audit logging.
            </p>
          </section>
        </main>
      )}

      {/* Quiet Footer */}
      <footer className="bg-white border-t border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#64748B]">
          <div>
            <span className="font-semibold text-[#102038]">{brandName}</span> · Multi-Tenant Google Business Profile
            SaaS · {supportEmail}
          </div>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => onNavigateSubPage('terms')}
              className="hover:text-[#102038] transition-colors cursor-pointer"
            >
              Terms & Privacy
            </button>
            <button
              type="button"
              onClick={() => onNavigateSubPage('deletion')}
              className="hover:text-[#102038] transition-colors cursor-pointer"
            >
              Data Deletion Request
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth(needsAdminSetup ? 'admin-setup' : 'login')}
              className="hover:text-[#102038] transition-colors cursor-pointer"
            >
              {needsAdminSetup ? 'Claim Super Admin' : 'Sign In'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
