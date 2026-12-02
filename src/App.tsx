import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest, setAuthToken } from './lib/api';
import type { AuthSessionResponse, NicheTemplate, Plan, SafeUser } from './types';
import { PublicPages } from './components/PublicPages';
import { AuthViews } from './components/AuthViews';
import { OnboardingWizard } from './components/OnboardingWizard';
import { CustomerPortal, type CustomerDashboardPayload } from './components/CustomerPortal';
import { SuperAdminPortal, type AdminOverviewPayload } from './components/SuperAdminPortal';

interface BootstrapPayload {
  needsAdminSetup: boolean;
  brandName: string;
  supportEmail: string;
  plans: Plan[];
  niches: NicheTemplate[];
}

export default function App() {
  const [bootstrap, setBootstrap] = useState<BootstrapPayload | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);

  const [view, setView] = useState<'public' | 'auth' | 'app'>('public');
  const [publicSubPage, setPublicSubPage] = useState<'landing' | 'terms' | 'deletion'>('landing');
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'forgot' | 'admin-setup'>('login');
  const [selectedPlanId, setSelectedPlanId] = useState<string | undefined>(undefined);

  const [user, setUser] = useState<SafeUser | null>(null);
  const [customerData, setCustomerData] = useState<CustomerDashboardPayload | null>(null);
  const [adminData, setAdminData] = useState<AdminOverviewPayload | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);

  const loadBootstrap = useCallback(async () => {
    try {
      const res = await apiRequest<BootstrapPayload>('/api/public/bootstrap');
      setBootstrap(res);
      setBootError(null);
    } catch (err) {
      setBootError((err as Error).message || 'Could not reach application server.');
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  const loadWorkspace = useCallback(async (activeUser: SafeUser) => {
    setLoadingWorkspace(true);
    try {
      if (activeUser.role === 'super_admin' || activeUser.role === 'support_admin') {
        const res = await apiRequest<AdminOverviewPayload>('/api/admin/overview');
        setAdminData(res);
        setCustomerData(null);
      } else {
        const res = await apiRequest<CustomerDashboardPayload>('/api/tenant/dashboard');
        setCustomerData(res);
        setAdminData(null);
      }
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  const handleAuthSuccess = async (session: AuthSessionResponse) => {
    setAuthToken(session.token);
    setUser(session.user);
    setView('app');
    await Promise.all([loadWorkspace(session.user), loadBootstrap()]);
  };

  const handleSignOut = () => {
    setAuthToken(null);
    setUser(null);
    setCustomerData(null);
    setAdminData(null);
    setView('public');
    setPublicSubPage('landing');
    loadBootstrap();
  };

  if (bootError) {
    return (
      <div className="min-h-screen bg-[#F7F9FC] flex items-center justify-center p-6">
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 max-w-md w-full text-center space-y-4">
          <h1 className="text-xl font-bold text-[#102038]">Unable to load GMB Growth AI</h1>
          <p className="text-sm text-[#475569]">{bootError}</p>
          <button
            type="button"
            onClick={loadBootstrap}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#00A699] rounded-lg cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!bootstrap) {
    return (
      <div className="min-h-screen bg-[#F7F9FC] flex items-center justify-center">
        <div className="text-sm font-medium text-[#475569]">Loading GMB Growth AI...</div>
      </div>
    );
  }

  if (view === 'public') {
    return (
      <PublicPages
        brandName={bootstrap.brandName}
        supportEmail={bootstrap.supportEmail}
        plans={bootstrap.plans}
        niches={bootstrap.niches}
        needsAdminSetup={bootstrap.needsAdminSetup}
        activeSubPage={publicSubPage}
        onNavigateSubPage={setPublicSubPage}
        onOpenAuth={(mode, planId) => {
          setAuthMode(mode);
          setSelectedPlanId(planId);
          setView('auth');
        }}
      />
    );
  }

  if (view === 'auth') {
    return (
      <AuthViews
        brandName={bootstrap.brandName}
        mode={authMode}
        needsAdminSetup={bootstrap.needsAdminSetup}
        initialPlanId={selectedPlanId}
        plans={bootstrap.plans}
        onSwitchMode={setAuthMode}
        onBackToLanding={() => setView('public')}
        onAuthSuccess={handleAuthSuccess}
      />
    );
  }

  if (!user || (loadingWorkspace && !customerData && !adminData)) {
    return (
      <div className="min-h-screen bg-[#F7F9FC] flex items-center justify-center">
        <div className="text-sm font-medium text-[#475569]">Loading isolated workspace...</div>
      </div>
    );
  }

  if ((user.role === 'super_admin' || user.role === 'support_admin') && adminData) {
    return (
      <SuperAdminPortal
        user={user}
        data={adminData}
        onRefresh={async () => {
          await Promise.all([loadWorkspace(user), loadBootstrap()]);
        }}
        onSignOut={handleSignOut}
      />
    );
  }

  if (customerData) {
    if (!customerData.tenant.onboardingCompleted) {
      return (
        <OnboardingWizard
          brandName={bootstrap.brandName}
          tenant={customerData.tenant}
          niches={customerData.allNiches}
          connection={customerData.connection}
          eligibleLocations={customerData.eligibleLocations}
          profiles={customerData.profiles}
          seoAudits={customerData.seoAudits}
          onRefresh={() => loadWorkspace(user)}
          onSignOut={handleSignOut}
        />
      );
    }

    return (
      <CustomerPortal
        brandName={bootstrap.brandName}
        user={user}
        data={customerData}
        onRefresh={() => loadWorkspace(user)}
        onSignOut={handleSignOut}
      />
    );
  }

  return null;
}
