import React, { useState } from 'react';
import { ArrowLeft, Shield } from 'lucide-react';
import type { AuthSessionResponse, Plan } from '../types';
import { apiRequest } from '../lib/api';

interface AuthViewsProps {
  brandName: string;
  mode: 'login' | 'register' | 'forgot' | 'admin-setup';
  needsAdminSetup: boolean;
  initialPlanId?: string;
  plans: Plan[];
  onSwitchMode: (mode: 'login' | 'register' | 'forgot' | 'admin-setup') => void;
  onBackToLanding: () => void;
  onAuthSuccess: (session: AuthSessionResponse) => void;
}

export const AuthViews: React.FC<AuthViewsProps> = ({
  brandName,
  mode,
  needsAdminSetup,
  initialPlanId,
  plans,
  onSwitchMode,
  onBackToLanding,
  onAuthSuccess,
}) => {
  const [name, setName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [planId, setPlanId] = useState(initialPlanId || plans[0]?.id || 'starter');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        const session = await apiRequest<AuthSessionResponse>('/api/auth/login', {
          method: 'POST',
          body: { email, password },
        });
        onAuthSuccess(session);
      } else if (mode === 'register') {
        const session = await apiRequest<AuthSessionResponse>('/api/auth/register', {
          method: 'POST',
          body: { name, businessName, email, mobile, password, planId },
        });
        onAuthSuccess(session);
      } else if (mode === 'admin-setup') {
        const session = await apiRequest<AuthSessionResponse>('/api/auth/bootstrap-admin', {
          method: 'POST',
          body: { name: name || 'Platform Owner', email, mobile, password },
        });
        onAuthSuccess(session);
      } else if (mode === 'forgot') {
        const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
          method: 'POST',
          body: { email },
        });
        setInfo(res.message);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F9FC] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full mx-auto">
        <button
          type="button"
          onClick={onBackToLanding}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#475569] hover:text-[#102038] mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to {brandName}
        </button>

        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8">
          <div className="mb-6">
            <div className="text-lg font-bold text-[#102038]">{brandName}</div>
            <h1 className="text-2xl font-bold text-[#102038] mt-3">
              {mode === 'login' && 'Sign in to your workspace'}
              {mode === 'register' && 'Create an isolated business workspace'}
              {mode === 'forgot' && 'Account recovery'}
              {mode === 'admin-setup' && 'Initialize Super Admin Owner'}
            </h1>
            <p className="text-sm text-[#475569] mt-1.5">
              {mode === 'login' && 'Access your Customer workspace or Super Admin control center.'}
              {mode === 'register' &&
                'Each new customer account receives an isolated tenant workspace with 1 Google Business Profile slot by default.'}
              {mode === 'forgot' && 'Enter your registered email address to request a verified reset.'}
              {mode === 'admin-setup' &&
                'First-run setup: claim the Platform Owner (Super Admin) account to govern tenants, approvals, plans, and AI policies.'}
            </p>
          </div>

          {needsAdminSetup && mode === 'login' && (
            <div className="mb-5 p-4 rounded-xl bg-[#DCF6F2] text-[#102038] text-xs flex items-start justify-between gap-3">
              <div>
                <div className="font-semibold">First-run setup available</div>
                <p className="mt-0.5 text-[#18304E]">
                  No Super Admin owner has been claimed yet. Initialize the owner account to access the Super Admin
                  console.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSwitchMode('admin-setup')}
                className="px-3 py-1.5 bg-[#102038] text-white font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                Claim Owner
              </button>
            </div>
          )}

          {error && (
            <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>
          )}
          {info && (
            <div className="mb-5 p-3.5 rounded-xl bg-[#DCF6F2] text-[#102038] text-sm font-medium">{info}</div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {(mode === 'register' || mode === 'admin-setup') && (
              <div>
                <label className="block text-sm font-medium text-[#102038] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={mode === 'admin-setup' ? 'Platform Owner' : 'Rajendra Choudhary'}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#00A699]"
                />
              </div>
            )}

            {mode === 'register' && (
              <div>
                <label className="block text-sm font-medium text-[#102038] mb-1">Business Name</label>
                <input
                  type="text"
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Sunrise Dental Clinic"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#00A699]"
                />
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-[#102038] mb-1">Work Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@company.com"
                className="w-full px-3.5 py-2.5 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#00A699]"
              />
            </div>

            {(mode === 'register' || mode === 'admin-setup') && (
              <div>
                <label className="block text-sm font-medium text-[#102038] mb-1">Mobile Number</label>
                <input
                  type="tel"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#00A699]"
                />
              </div>
            )}

            {mode === 'register' && (
              <div>
                <label className="block text-sm font-medium text-[#102038] mb-1">Subscription Plan</label>
                <select
                  value={planId}
                  onChange={(e) => setPlanId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#00A699] bg-white"
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — ${p.monthlyPrice}/mo · 1 GMB · {p.postsPerMonth} posts · {p.aiCreditsMonthly} AI credits
                    </option>
                  ))}
                </select>
              </div>
            )}

            {mode !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-sm font-medium text-[#102038]">Password</label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => onSwitchMode('forgot')}
                      className="text-xs font-medium text-[#00A699] hover:text-[#008F84] cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#00A699]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#00A699] hover:bg-[#008F84] rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
            >
              {loading
                ? 'Processing...'
                : mode === 'login'
                  ? 'Sign In'
                  : mode === 'register'
                    ? 'Create Workspace & Start Onboarding'
                    : mode === 'admin-setup'
                      ? 'Initialize Super Admin Account'
                      : 'Request Password Reset'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#E2E8F0] flex flex-col gap-2 text-xs text-[#475569]">
            {mode !== 'register' && (
              <button
                type="button"
                onClick={() => onSwitchMode('register')}
                className="text-left hover:text-[#102038] cursor-pointer"
              >
                Need a customer business workspace? <span className="font-semibold text-[#00A699]">Sign up here</span>
              </button>
            )}
            {mode !== 'login' && (
              <button
                type="button"
                onClick={() => onSwitchMode('login')}
                className="text-left hover:text-[#102038] cursor-pointer"
              >
                Already have an account? <span className="font-semibold text-[#00A699]">Sign in</span>
              </button>
            )}
            <div className="flex items-center gap-1.5 text-[#64748B] mt-2">
              <Shield className="w-3.5 h-3.5 text-[#00A699] shrink-0" />
              <span>Never enter your Google password here. Google Business Profiles connect strictly via OAuth.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
