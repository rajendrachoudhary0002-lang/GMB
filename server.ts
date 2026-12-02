import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  createSessionToken,
  generateId,
  hashPassword,
  verifyPassword,
  verifySessionToken,
  type TokenPayload,
} from './server/auth.ts';
import { store, toSafeUser, currentMonthKey } from './server/store.ts';
import {
  generateKeywordSuggestions,
  generatePostDraft,
  generateReviewReplyDraft,
  generateSeoAudit,
} from './server/ai.ts';
import type { UserRole } from './src/types.ts';

interface AuthRequest extends Request {
  auth?: TokenPayload;
}

const app = express();
app.use(express.json({ limit: '2mb' }));

function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  const state = store.getState();
  const user = state.users.find((u) => u.id === payload.userId);
  if (!user || user.status === 'suspended') {
    res.status(403).json({ error: 'Account is suspended or unavailable.' });
    return;
  }
  if (user.tenantId) {
    const tenant = state.tenants.find((t) => t.id === user.tenantId);
    if (!tenant || tenant.status === 'suspended') {
      res.status(403).json({ error: 'Workspace is suspended. Contact platform support.' });
      return;
    }
  }
  req.auth = payload;
  next();
}

function requireRoles(roles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.auth || !roles.includes(req.auth.role)) {
      res.status(403).json({ error: 'Forbidden: insufficient role permissions.' });
      return;
    }
    next();
  };
}

function requireTenantContext(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.auth?.tenantId) {
    res.status(403).json({ error: 'Tenant workspace required for this endpoint.' });
    return;
  }
  next();
}

function sanitizeString(val: unknown, maxLen = 500): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

// ---------- PUBLIC ROUTES ----------

app.get('/api/public/bootstrap', (_req, res) => {
  const state = store.getState();
  const hasSuperAdmin = state.users.some((u) => u.role === 'super_admin');
  res.json({
    needsAdminSetup: !hasSuperAdmin,
    brandName: state.systemSettings.brandName,
    supportEmail: state.systemSettings.supportEmail,
    plans: state.plans,
    niches: state.niches,
  });
});

app.post('/api/public/data-deletion', async (req, res) => {
  const email = sanitizeString(req.body?.email, 160).toLowerCase();
  const reason = sanitizeString(req.body?.reason, 600);
  if (!email || !email.includes('@')) {
    res.status(400).json({ error: 'Please provide a valid account email.' });
    return;
  }
  try {
    const record = await store.transaction((state) => {
      const matchedUser = state.users.find((u) => u.email.toLowerCase() === email);
      const item = {
        id: generateId('del'),
        tenantId: matchedUser?.tenantId ?? null,
        email,
        reason: reason || 'User requested account & OAuth data deletion',
        status: 'received' as const,
        createdAt: new Date().toISOString(),
      };
      state.deletionRequests.unshift(item);
      store.addAudit(state, {
        actorId: matchedUser?.id ?? 'public',
        actorEmail: email,
        actorRole: matchedUser?.role ?? 'public',
        tenantId: matchedUser?.tenantId ?? null,
        action: 'privacy.deletion_requested',
        metadata: { deletionId: item.id },
      });
      return item;
    });
    res.status(201).json({ request: record });
  } catch (err) {
    console.error('Data deletion error:', err);
    res.status(500).json({ error: 'Could not submit data deletion request.' });
  }
});

// ---------- AUTH ROUTES ----------

app.post('/api/auth/bootstrap-admin', async (req, res) => {
  const name = sanitizeString(req.body?.name, 100) || 'Platform Owner';
  const email = sanitizeString(req.body?.email, 160).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const mobile = sanitizeString(req.body?.mobile, 30) || '+91 98000 00000';

  if (!email || !email.includes('@')) {
    res.status(400).json({ error: 'Valid email is required.' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters.' });
    return;
  }

  try {
    const result = await store.transaction((state) => {
      const existingAdmin = state.users.find((u) => u.role === 'super_admin');
      if (existingAdmin) {
        const err = new Error('Super Admin has already been initialized. Please sign in.') as Error & {
          status?: number;
        };
        err.status = 409;
        throw err;
      }
      const now = new Date().toISOString();
      const adminUser = {
        id: generateId('usr_admin'),
        tenantId: null,
        name,
        email,
        mobile,
        role: 'super_admin' as const,
        status: 'active' as const,
        mfaEnabled: true,
        passwordHash: hashPassword(password),
        createdAt: now,
        lastLoginAt: now,
      };
      state.users.push(adminUser);
      store.addAudit(state, {
        actorId: adminUser.id,
        actorEmail: adminUser.email,
        actorRole: 'super_admin',
        tenantId: null,
        action: 'admin.bootstrap.claimed',
        metadata: { email },
      });
      const token = createSessionToken({
        userId: adminUser.id,
        tenantId: null,
        email: adminUser.email,
        role: adminUser.role,
      });
      return { token, user: toSafeUser(adminUser), tenant: null };
    });
    res.status(201).json(result);
  } catch (err: unknown) {
    const status = (err as { status?: number })?.status || 500;
    res.status(status).json({ error: (err as Error).message || 'Bootstrap failed.' });
  }
});

app.post('/api/auth/register', async (req, res) => {
  const name = sanitizeString(req.body?.name, 100);
  const businessName = sanitizeString(req.body?.businessName, 140);
  const email = sanitizeString(req.body?.email, 160).toLowerCase();
  const mobile = sanitizeString(req.body?.mobile, 30);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const planId = sanitizeString(req.body?.planId, 40) || 'starter';

  if (!name || !businessName || !email || !email.includes('@')) {
    res.status(400).json({ error: 'Name, business name, and valid email are required.' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters.' });
    return;
  }

  try {
    const session = await store.transaction((state) => {
      if (state.users.some((u) => u.email.toLowerCase() === email)) {
        const err = new Error('An account with this email already exists.') as Error & { status?: number };
        err.status = 409;
        throw err;
      }
      const validPlan = state.plans.find((p) => p.id === planId) || state.plans[0];
      const now = new Date();
      const isoNow = now.toISOString();
      const renewalAt = new Date(
        now.getTime() + state.systemSettings.defaultTrialDays * 86400000
      ).toISOString();

      const tenantId = generateId('tnt');
      const tenant = {
        id: tenantId,
        name: businessName,
        status: 'active' as const,
        planId: validPlan.id,
        maxActiveGmbProfiles: 1, // MANDATORY PRODUCT RULE: always 1 by default
        nicheId: state.niches[0]?.id || 'healthcare',
        city: '',
        serviceArea: '',
        onboardingCompleted: false,
        onboardingStep: 2,
        automationPaused: false,
        preferences: {
          language: 'English',
          postFrequency: 'weekly' as const,
          approvalMode: 'draft_approval' as const,
          autoReplyOptIn: false,
        },
        createdAt: isoNow,
        renewalAt,
      };
      state.tenants.push(tenant);

      const user = {
        id: generateId('usr'),
        tenantId,
        name,
        email,
        mobile,
        role: 'customer' as const,
        status: 'active' as const,
        mfaEnabled: false,
        passwordHash: hashPassword(password),
        createdAt: isoNow,
        lastLoginAt: isoNow,
      };
      state.users.push(user);

      state.invoices.unshift({
        id: generateId('inv'),
        tenantId,
        tenantName: tenant.name,
        planId: validPlan.id,
        amount: validPlan.monthlyPrice,
        currency: 'USD',
        status: 'paid',
        periodLabel: currentMonthKey(),
        issuedAt: isoNow,
      });

      store.getOrCreateUsage(state, tenantId);
      store.addAudit(state, {
        actorId: user.id,
        actorEmail: user.email,
        actorRole: 'customer',
        tenantId,
        action: 'tenant.registered',
        metadata: { planId: validPlan.id, maxActiveGmbProfiles: 1 },
      });

      const token = createSessionToken({
        userId: user.id,
        tenantId,
        email: user.email,
        role: user.role,
      });
      return { token, user: toSafeUser(user), tenant };
    });
    res.status(201).json(session);
  } catch (err: unknown) {
    const status = (err as { status?: number })?.status || 500;
    res.status(status).json({ error: (err as Error).message || 'Registration failed.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const email = sanitizeString(req.body?.email, 160).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  try {
    const session = await store.transaction((state) => {
      const user = state.users.find((u) => u.email.toLowerCase() === email);
      if (!user || !verifyPassword(password, user.passwordHash)) {
        const err = new Error('Invalid email or password.') as Error & { status?: number };
        err.status = 401;
        throw err;
      }
      if (user.status === 'suspended') {
        const err = new Error('This account has been suspended by the platform administrator.') as Error & {
          status?: number;
        };
        err.status = 403;
        throw err;
      }
      const tenant = user.tenantId ? state.tenants.find((t) => t.id === user.tenantId) || null : null;
      if (tenant && tenant.status === 'suspended') {
        const err = new Error('This tenant workspace is suspended.') as Error & { status?: number };
        err.status = 403;
        throw err;
      }
      user.lastLoginAt = new Date().toISOString();
      store.addAudit(state, {
        actorId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        tenantId: user.tenantId,
        action: 'auth.signed_in',
        metadata: { role: user.role },
      });
      const token = createSessionToken({
        userId: user.id,
        tenantId: user.tenantId,
        email: user.email,
        role: user.role,
      });
      return { token, user: toSafeUser(user), tenant };
    });
    res.json(session);
  } catch (err: unknown) {
    const status = (err as { status?: number })?.status || 500;
    res.status(status).json({ error: (err as Error).message || 'Sign-in failed.' });
  }
});

app.post('/api/auth/forgot-password', async (req, res) => {
  const email = sanitizeString(req.body?.email, 160).toLowerCase();
  if (!email || !email.includes('@')) {
    res.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }
  await store.transaction((state) => {
    const matched = state.users.find((u) => u.email.toLowerCase() === email);
    store.addAudit(state, {
      actorId: matched?.id ?? 'public',
      actorEmail: email,
      actorRole: matched?.role ?? 'public',
      tenantId: matched?.tenantId ?? null,
      action: 'auth.password_reset_requested',
      metadata: { accountFound: Boolean(matched) },
    });
  });
  res.json({
    message:
      'If an account matches this email, recovery instructions have been logged for verification. Contact your workspace admin for immediate reset.',
  });
});

app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
  const state = store.getState();
  const user = state.users.find((u) => u.id === req.auth!.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  const tenant = user.tenantId ? state.tenants.find((t) => t.id === user.tenantId) || null : null;
  res.json({ user: toSafeUser(user), tenant });
});

// ---------- CUSTOMER TENANT ROUTES (STRICT TENANT_ID ISOLATION) ----------

app.get('/api/tenant/dashboard', requireAuth, requireTenantContext, (req: AuthRequest, res) => {
  const state = store.getState();
  const tenantId = req.auth!.tenantId!;
  const tenant = state.tenants.find((t) => t.id === tenantId);
  if (!tenant) {
    res.status(404).json({ error: 'Tenant not found.' });
    return;
  }
  const plan = state.plans.find((p) => p.id === tenant.planId) || state.plans[0];
  const niche = state.niches.find((n) => n.id === tenant.nicheId) || state.niches[0];
  const usage = store.getOrCreateUsage(state, tenantId);
  const connection = state.googleConnections.find((c) => c.tenantId === tenantId) || null;
  const profiles = state.businessProfiles.filter((p) => p.tenantId === tenantId);
  const activeProfiles = profiles.filter((p) => p.status === 'active');
  const primaryProfile = activeProfiles[0] || null;
  const eligibleLocations = store.getEligibleLocationsForTenant(tenant);

  res.json({
    tenant,
    plan,
    allPlans: state.plans,
    niche,
    allNiches: state.niches,
    usage,
    connection,
    eligibleLocations,
    profiles,
    activeProfileCount: activeProfiles.length,
    accessRequests: state.profileAccessRequests.filter((r) => r.tenantId === tenantId),
    seoAudits: state.seoAudits.filter((a) => a.tenantId === tenantId),
    keywords: state.keywords.filter((k) => k.tenantId === tenantId),
    posts: state.posts.filter((p) => p.tenantId === tenantId),
    reviews: state.reviews.filter((r) => r.tenantId === tenantId),
    photos: state.photos.filter((p) => p.tenantId === tenantId),
    competitors: state.competitors.filter((c) => c.tenantId === tenantId),
    performance: primaryProfile ? store.getPerformanceSeries(primaryProfile.id) : [],
    invoices: state.invoices.filter((i) => i.tenantId === tenantId),
    tickets: state.supportTickets.filter((t) => t.tenantId === tenantId),
    auditLogs: state.auditLogs.filter((l) => l.tenantId === tenantId).slice(0, 50),
    aiPolicy: {
      model: state.aiConfig.model,
      promptVersion: state.aiConfig.promptVersion,
      defaultApprovalRequired: state.aiConfig.defaultApprovalRequired,
      systemGuardrailNote: state.aiConfig.systemGuardrailNote,
    },
  });
});

app.patch('/api/tenant/onboarding', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  const tenantId = req.auth!.tenantId!;
  try {
    const updated = await store.transaction((state) => {
      const tenant = state.tenants.find((t) => t.id === tenantId);
      if (!tenant) throw new Error('Tenant not found.');

      if (typeof req.body?.nicheId === 'string') {
        const exists = state.niches.some((n) => n.id === req.body.nicheId);
        if (exists) tenant.nicheId = req.body.nicheId;
      }
      if (typeof req.body?.city === 'string') tenant.city = sanitizeString(req.body.city, 80);
      if (typeof req.body?.serviceArea === 'string') tenant.serviceArea = sanitizeString(req.body.serviceArea, 200);
      if (typeof req.body?.onboardingStep === 'number') {
        tenant.onboardingStep = Math.min(7, Math.max(1, Math.floor(req.body.onboardingStep)));
      }
      if (typeof req.body?.onboardingCompleted === 'boolean') {
        tenant.onboardingCompleted = req.body.onboardingCompleted;
      }
      if (req.body?.preferences && typeof req.body.preferences === 'object') {
        const prefs = req.body.preferences;
        if (typeof prefs.language === 'string') tenant.preferences.language = sanitizeString(prefs.language, 40);
        if (['weekly', 'biweekly', 'twice_weekly'].includes(prefs.postFrequency)) {
          tenant.preferences.postFrequency = prefs.postFrequency;
        }
        if (['draft_approval', 'permitted_auto'].includes(prefs.approvalMode)) {
          tenant.preferences.approvalMode = prefs.approvalMode;
        }
        if (typeof prefs.autoReplyOptIn === 'boolean') {
          tenant.preferences.autoReplyOptIn = prefs.autoReplyOptIn;
        }
      }

      store.addAudit(state, {
        actorId: req.auth!.userId,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        tenantId,
        action: 'tenant.preferences.updated',
        metadata: {
          nicheId: tenant.nicheId,
          city: tenant.city,
          onboardingCompleted: tenant.onboardingCompleted,
          approvalMode: tenant.preferences.approvalMode,
          autoReplyOptIn: tenant.preferences.autoReplyOptIn,
        },
      });
      return tenant;
    });
    res.json({ tenant: updated });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Compliant Google OAuth Consent (never requests or stores Google password)
app.post('/api/gmb/oauth-consent', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  const tenantId = req.auth!.tenantId!;
  const googleEmail = sanitizeString(req.body?.googleEmail, 160) || req.auth!.email;
  const scopes = ['https://www.googleapis.com/auth/business.manage'];

  try {
    const result = await store.transaction((state) => {
      const tenant = state.tenants.find((t) => t.id === tenantId);
      if (!tenant) throw new Error('Tenant not found.');

      const existing = state.googleConnections.find((c) => c.tenantId === tenantId);
      const now = new Date().toISOString();
      let conn = existing;
      if (conn) {
        conn.googleEmail = googleEmail;
        conn.scopes = scopes;
        conn.status = 'connected';
        conn.connectedAt = now;
        conn.revokedAt = null;
      } else {
        conn = {
          id: generateId('gcon'),
          tenantId,
          googleSubject: `google-oauth2|${generateId('sub')}`,
          googleEmail,
          scopes,
          status: 'connected',
          connectedAt: now,
          revokedAt: null,
        };
        state.googleConnections.push(conn);
      }

      store.addAudit(state, {
        actorId: req.auth!.userId,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        tenantId,
        action: 'google.oauth.consented',
        metadata: { googleEmail, scopes },
      });
      return { connection: conn, eligibleLocations: store.getEligibleLocationsForTenant(tenant) };
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// CRITICAL BUSINESS RULE: Transactional One-GMB-per-user quota enforcement
app.post('/api/gmb/connect', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  const tenantId = req.auth!.tenantId!;
  const googleLocationId = sanitizeString(req.body?.googleLocationId, 120);

  if (!googleLocationId) {
    res.status(400).json({ error: 'Select an eligible Google Business Profile location.' });
    return;
  }

  try {
    const profile = await store.transaction((state) => {
      // 1. Authorize tenant
      const tenant = state.tenants.find((t) => t.id === tenantId);
      if (!tenant || tenant.status !== 'active') {
        const err = new Error('Tenant workspace is not active.') as Error & { status?: number };
        err.status = 403;
        throw err;
      }

      // 2. Verify OAuth consent scope
      const conn = state.googleConnections.find((c) => c.tenantId === tenantId && c.status === 'connected');
      if (!conn || !conn.scopes.includes('https://www.googleapis.com/auth/business.manage')) {
        const err = new Error('Active Google Business Profile OAuth consent is required before connecting.') as Error & {
          status?: number;
        };
        err.status = 403;
        throw err;
      }

      // 3. Check duplicate location
      const alreadyConnected = state.businessProfiles.find(
        (p) => p.tenantId === tenantId && p.googleLocationId === googleLocationId && p.status === 'active'
      );
      if (alreadyConnected) {
        const err = new Error('This Google Business Profile is already connected to your workspace.') as Error & {
          status?: number;
        };
        err.status = 409;
        throw err;
      }

      // 4. Transactional quota check (max_active_gmb_profiles = 1 by default)
      const activeCount = state.businessProfiles.filter(
        (p) => p.tenantId === tenantId && p.status === 'active'
      ).length;

      if (activeCount >= tenant.maxActiveGmbProfiles) {
        store.addAudit(state, {
          actorId: req.auth!.userId,
          actorEmail: req.auth!.email,
          actorRole: req.auth!.role,
          tenantId,
          action: 'gmb.connect.blocked_quota',
          metadata: {
            activeCount,
            maxActiveGmbProfiles: tenant.maxActiveGmbProfiles,
            attemptedLocationId: googleLocationId,
          },
        });
        const err = new Error(
          'Your plan includes 1 Google Business Profile. Submit a request to the platform admin to connect another location.'
        ) as Error & { status?: number; code?: string };
        err.status = 403;
        err.code = 'GMB_QUOTA_EXCEEDED';
        throw err;
      }

      const eligible = store.getEligibleLocationsForTenant(tenant);
      const loc = eligible.find((l) => l.googleLocationId === googleLocationId);
      const niche = state.niches.find((n) => n.id === tenant.nicheId) || state.niches[0];
      const now = new Date().toISOString();

      const created = {
        id: generateId('prof'),
        tenantId,
        googleLocationId,
        displayName: loc?.displayName || sanitizeString(req.body?.displayName, 140) || tenant.name,
        category: loc?.category || niche.subcategories[0] || niche.category,
        address: loc?.address || `${tenant.serviceArea || tenant.city || 'Local Business District'}`,
        serviceArea: tenant.serviceArea || tenant.city || 'Primary Service Area',
        phone: loc?.phone || '+91 80 4100 2201',
        website: loc?.website || '',
        hours: 'Mon–Sat: 9:30 AM – 7:30 PM',
        description: `${tenant.name} provides verified ${niche.category.toLowerCase()} services in ${tenant.city || 'your local area'}.`,
        attributes: ['Verified OAuth Connection', 'Owner Managed'],
        services: niche.services.slice(0, 4),
        status: 'active' as const,
        isPrimary: activeCount === 0,
        healthScore: 78,
        lastSyncedAt: now,
        createdAt: now,
      };
      state.businessProfiles.push(created);

      store.seedTenantInitialData(state, tenant, created);

      store.addAudit(state, {
        actorId: req.auth!.userId,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        tenantId,
        action: 'gmb.profile.connected',
        metadata: {
          profileId: created.id,
          googleLocationId: created.googleLocationId,
          quotaUsed: activeCount + 1,
          quotaMax: tenant.maxActiveGmbProfiles,
        },
      });
      return created;
    });
    res.status(201).json({ profile });
  } catch (err: unknown) {
    const e = err as Error & { status?: number; code?: string };
    res.status(e.status || 500).json({ error: e.message, code: e.code });
  }
});

// Disconnect frees slot only after revocation / sync cleanup succeeds
app.post('/api/gmb/disconnect/:profileId', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  const tenantId = req.auth!.tenantId!;
  const profileId = req.params.profileId;
  try {
    await store.transaction((state) => {
      const profile = state.businessProfiles.find((p) => p.id === profileId && p.tenantId === tenantId);
      if (!profile) {
        const err = new Error('Profile not found in your workspace.') as Error & { status?: number };
        err.status = 404;
        throw err;
      }
      const now = new Date().toISOString();
      profile.status = 'disconnected';
      profile.isPrimary = false;

      // Cancel scheduled posts for this profile during sync cleanup
      state.posts
        .filter((p) => p.tenantId === tenantId && p.profileId === profileId && p.status === 'scheduled')
        .forEach((p) => {
          p.status = 'draft';
          p.scheduledAt = null;
        });

      const remainingActive = state.businessProfiles.filter(
        (p) => p.tenantId === tenantId && p.status === 'active'
      );
      if (remainingActive.length === 0) {
        const conn = state.googleConnections.find((c) => c.tenantId === tenantId);
        if (conn) {
          conn.status = 'revoked';
          conn.revokedAt = now;
        }
      }

      store.addAudit(state, {
        actorId: req.auth!.userId,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        tenantId,
        action: 'gmb.profile.disconnected_revoked',
        metadata: { profileId, googleLocationId: profile.googleLocationId },
      });
    });
    res.json({ disconnected: true });
  } catch (err: unknown) {
    res.status((err as { status?: number })?.status || 500).json({ error: (err as Error).message });
  }
});

app.patch('/api/gmb/profiles/:profileId', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  const tenantId = req.auth!.tenantId!;
  const profileId = req.params.profileId;
  try {
    const updated = await store.transaction((state) => {
      const profile = state.businessProfiles.find((p) => p.id === profileId && p.tenantId === tenantId);
      if (!profile) {
        const err = new Error('Profile not found in your workspace.') as Error & { status?: number };
        err.status = 404;
        throw err;
      }
      const fields = ['displayName', 'category', 'address', 'serviceArea', 'phone', 'website', 'hours', 'description'] as const;
      for (const f of fields) {
        if (typeof req.body?.[f] === 'string') {
          profile[f] = sanitizeString(req.body[f], f === 'description' ? 750 : 200);
        }
      }
      if (Array.isArray(req.body?.services)) {
        profile.services = req.body.services
          .map((s: unknown) => sanitizeString(s, 80))
          .filter(Boolean)
          .slice(0, 20);
      }
      if (Array.isArray(req.body?.attributes)) {
        profile.attributes = req.body.attributes
          .map((a: unknown) => sanitizeString(a, 80))
          .filter(Boolean)
          .slice(0, 15);
      }

      // Compute transparent profile completeness score from factual fields
      let score = 40;
      if (profile.displayName) score += 8;
      if (profile.category) score += 8;
      if (profile.address) score += 8;
      if (profile.phone) score += 8;
      if (profile.website) score += 7;
      if (profile.hours) score += 7;
      if (profile.description.length >= 60) score += 7;
      if (profile.services.length >= 3) score += 7;
      profile.healthScore = Math.min(100, score);
      profile.lastSyncedAt = new Date().toISOString();

      store.addAudit(state, {
        actorId: req.auth!.userId,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        tenantId,
        action: 'gmb.profile.updated',
        metadata: { profileId, healthScore: profile.healthScore },
      });
      return profile;
    });
    res.json({ profile: updated });
  } catch (err: unknown) {
    res.status((err as { status?: number })?.status || 500).json({ error: (err as Error).message });
  }
});

// Approval endpoints from PDF Page 15
app.post('/api/profile-access-requests', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  const tenantId = req.auth!.tenantId!;
  const requestedLocationId = sanitizeString(req.body?.requestedLocationId, 120);
  const requestedLocationName = sanitizeString(req.body?.requestedLocationName, 160);
  const reason = sanitizeString(req.body?.reason, 500);

  if (!requestedLocationId || !reason) {
    res.status(400).json({ error: 'Location ID and business justification reason are required.' });
    return;
  }

  try {
    const requestRecord = await store.transaction((state) => {
      const tenant = state.tenants.find((t) => t.id === tenantId);
      if (!tenant) throw new Error('Tenant not found.');

      const duplicatePending = state.profileAccessRequests.find(
        (r) =>
          r.tenantId === tenantId &&
          r.requestedLocationId === requestedLocationId &&
          (r.status === 'pending' || r.status === 'clarification_requested')
      );
      if (duplicatePending) {
        const err = new Error('A request for this location is already awaiting admin review.') as Error & {
          status?: number;
        };
        err.status = 409;
        throw err;
      }

      const record = {
        id: generateId('req'),
        tenantId,
        tenantName: tenant.name,
        requestedLocationId,
        requestedLocationName: requestedLocationName || requestedLocationId,
        status: 'pending' as const,
        reason,
        adminNote: null,
        reviewedBy: null,
        reviewedAt: null,
        createdAt: new Date().toISOString(),
      };
      state.profileAccessRequests.unshift(record);

      store.addAudit(state, {
        actorId: req.auth!.userId,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        tenantId,
        action: 'gmb.extra_profile.requested',
        metadata: { requestId: record.id, requestedLocationId, reason },
      });
      return record;
    });
    res.status(201).json({ request: requestRecord });
  } catch (err: unknown) {
    res.status((err as { status?: number })?.status || 500).json({ error: (err as Error).message });
  }
});

app.post('/api/profile-access-requests/:id/cancel', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  const tenantId = req.auth!.tenantId!;
  try {
    const record = await store.transaction((state) => {
      const item = state.profileAccessRequests.find((r) => r.id === req.params.id && r.tenantId === tenantId);
      if (!item) {
        const err = new Error('Request not found.') as Error & { status?: number };
        err.status = 404;
        throw err;
      }
      if (item.status !== 'pending' && item.status !== 'clarification_requested') {
        const err = new Error('Only pending or clarification requests can be cancelled.') as Error & { status?: number };
        err.status = 400;
        throw err;
      }
      item.status = 'cancelled';
      store.addAudit(state, {
        actorId: req.auth!.userId,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        tenantId,
        action: 'gmb.extra_profile.cancelled',
        metadata: { requestId: item.id },
      });
      return item;
    });
    res.json({ request: record });
  } catch (err: unknown) {
    res.status((err as { status?: number })?.status || 500).json({ error: (err as Error).message });
  }
});

// ---------- AI & CUSTOMER WORKFLOW ENDPOINTS ----------

function checkAiCreditsOrThrow(tenantId: string, requiredCredits: number): void {
  const state = store.getState();
  const tenant = state.tenants.find((t) => t.id === tenantId);
  if (!tenant) throw Object.assign(new Error('Tenant not found.'), { status: 404 });
  const plan = state.plans.find((p) => p.id === tenant.planId) || state.plans[0];
  const usage = store.getOrCreateUsage(state, tenantId);
  if (usage.aiCreditsUsed + requiredCredits > plan.aiCreditsMonthly) {
    throw Object.assign(
      new Error(
        `Monthly AI credit cap reached (${usage.aiCreditsUsed}/${plan.aiCreditsMonthly} credits on ${plan.name} plan). Upgrade plan or request credit adjustment.`
      ),
      { status: 429 }
    );
  }
}

app.post('/api/ai/seo-audit', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  const tenantId = req.auth!.tenantId!;
  try {
    checkAiCreditsOrThrow(tenantId, 5);
    const state = store.getState();
    const tenant = state.tenants.find((t) => t.id === tenantId)!;
    const profile = state.businessProfiles.find((p) => p.tenantId === tenantId && p.status === 'active');
    if (!profile) {
      res.status(400).json({ error: 'Connect a Google Business Profile before running an AI Local SEO audit.' });
      return;
    }
    const niche = state.niches.find((n) => n.id === tenant.nicheId) || state.niches[0];
    const generated = await generateSeoAudit({ profile, niche, aiConfig: state.aiConfig });

    const createdItems = await store.transaction((tx) => {
      const now = new Date().toISOString();
      const added = generated.items.map((item) => ({
        id: generateId('seo'),
        tenantId,
        profileId: profile.id,
        ...item,
        status: 'pending' as const,
        createdAt: now,
      }));
      tx.seoAudits.unshift(...added);
      const usage = store.getOrCreateUsage(tx, tenantId);
      usage.aiCreditsUsed += 5;
      usage.tokensUsed += generated.tokens;
      store.addAudit(tx, {
        actorId: req.auth!.userId,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        tenantId,
        action: 'ai.seo_audit.generated',
        metadata: { profileId: profile.id, itemCount: added.length, promptVersion: tx.aiConfig.promptVersion },
        tokens: generated.tokens,
        costUsd: Number((generated.tokens * 0.0000015).toFixed(5)),
      });
      return added;
    });
    res.status(201).json({ items: createdItems });
  } catch (err: unknown) {
    const status = (err as { status?: number })?.status || 500;
    res.status(status).json({ error: (err as Error).message || 'AI Local SEO audit failed.' });
  }
});

app.patch('/api/seo-audits/:id', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  const tenantId = req.auth!.tenantId!;
  const statusVal = req.body?.status;
  if (!['pending', 'approved', 'dismissed', 'applied'].includes(statusVal)) {
    res.status(400).json({ error: 'Invalid audit status.' });
    return;
  }
  try {
    const item = await store.transaction((state) => {
      const found = state.seoAudits.find((a) => a.id === req.params.id && a.tenantId === tenantId);
      if (!found) throw Object.assign(new Error('Audit item not found.'), { status: 404 });
      found.status = statusVal;
      store.addAudit(state, {
        actorId: req.auth!.userId,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        tenantId,
        action: 'seo_audit.status_updated',
        metadata: { auditId: found.id, status: statusVal },
      });
      return found;
    });
    res.json({ item });
  } catch (err: unknown) {
    res.status((err as { status?: number })?.status || 500).json({ error: (err as Error).message });
  }
});

app.post('/api/ai/keywords', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  const tenantId = req.auth!.tenantId!;
  try {
    checkAiCreditsOrThrow(tenantId, 3);
    const state = store.getState();
    const tenant = state.tenants.find((t) => t.id === tenantId)!;
    const plan = state.plans.find((p) => p.id === tenant.planId) || state.plans[0];
    const currentKwCount = state.keywords.filter((k) => k.tenantId === tenantId).length;
    if (currentKwCount >= plan.trackedKeywords) {
      res.status(403).json({
        error: `Keyword quota reached (${currentKwCount}/${plan.trackedKeywords} on ${plan.name} plan).`,
      });
      return;
    }
    const profile = state.businessProfiles.find((p) => p.tenantId === tenantId && p.status === 'active');
    if (!profile) {
      res.status(400).json({ error: 'Connect a Google Business Profile first.' });
      return;
    }
    const niche = state.niches.find((n) => n.id === tenant.nicheId) || state.niches[0];
    const generated = await generateKeywordSuggestions({
      profile,
      niche,
      city: tenant.city || 'Local Area',
      aiConfig: state.aiConfig,
    });

    const added = await store.transaction((tx) => {
      const remaining = Math.max(0, plan.trackedKeywords - tx.keywords.filter((k) => k.tenantId === tenantId).length);
      const existingSet = new Set(
        tx.keywords.filter((k) => k.tenantId === tenantId).map((k) => k.keyword.toLowerCase())
      );
      const now = new Date().toISOString();
      const inserted = [];
      for (const kw of generated.keywords) {
        if (inserted.length >= remaining) break;
        if (existingSet.has(kw.keyword.toLowerCase())) continue;
        existingSet.add(kw.keyword.toLowerCase());
        const entry = {
          id: generateId('kw'),
          tenantId,
          profileId: profile.id,
          keyword: kw.keyword,
          type: kw.type,
          groupTag: kw.groupTag,
          geoPoint: `${tenant.city || 'Local Area'} Center (3 km radius)`,
          observedRank: null,
          previousRank: null,
          dataSource: 'Pending First Scheduled Rank Check',
          methodology: 'Observed local pack position from fixed geo-centroid; no ranking guarantees.',
          checkedAt: now,
          competitorTop: 'Awaiting snapshot',
        };
        tx.keywords.unshift(entry);
        inserted.push(entry);
      }
      const usage = store.getOrCreateUsage(tx, tenantId);
      usage.aiCreditsUsed += 3;
      usage.tokensUsed += generated.tokens;
      usage.keywordsTracked = tx.keywords.filter((k) => k.tenantId === tenantId).length;
      store.addAudit(tx, {
        actorId: req.auth!.userId,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        tenantId,
        action: 'ai.keywords.suggested',
        metadata: { inserted: inserted.length },
        tokens: generated.tokens,
        costUsd: Number((generated.tokens * 0.0000015).toFixed(5)),
      });
      return inserted;
    });
    res.status(201).json({ keywords: added });
  } catch (err: unknown) {
    res.status((err as { status?: number })?.status || 500).json({ error: (err as Error).message });
  }
});

app.post('/api/keywords', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  const tenantId = req.auth!.tenantId!;
  const keyword = sanitizeString(req.body?.keyword, 100);
  const type = ['primary', 'secondary', 'niche', 'geo'].includes(req.body?.type) ? req.body.type : 'secondary';
  const groupTag = sanitizeString(req.body?.groupTag, 60) || 'Custom';
  const geoPoint = sanitizeString(req.body?.geoPoint, 100);
  if (!keyword) {
    res.status(400).json({ error: 'Keyword is required.' });
    return;
  }

  try {
    const entry = await store.transaction((state) => {
      const tenant = state.tenants.find((t) => t.id === tenantId)!;
      const plan = state.plans.find((p) => p.id === tenant.planId) || state.plans[0];
      const count = state.keywords.filter((k) => k.tenantId === tenantId).length;
      if (count >= plan.trackedKeywords) {
        throw Object.assign(
          new Error(`Tracked keyword limit reached (${count}/${plan.trackedKeywords}).`),
          { status: 403 }
        );
      }
      const profile = state.businessProfiles.find((p) => p.tenantId === tenantId && p.status === 'active');
      const created = {
        id: generateId('kw'),
        tenantId,
        profileId: profile?.id || 'unconnected',
        keyword,
        type,
        groupTag,
        geoPoint: geoPoint || `${tenant.city || 'Primary City'} Centroid`,
        observedRank: null,
        previousRank: null,
        dataSource: 'Manual Keyword Entry (Awaiting Approved Provider Check)',
        methodology: 'Geo-point snapshot logged with date and source; local rankings vary by searcher location.',
        checkedAt: new Date().toISOString(),
        competitorTop: 'Pending snapshot',
      };
      state.keywords.unshift(created);
      const usage = store.getOrCreateUsage(state, tenantId);
      usage.keywordsTracked = count + 1;
      return created;
    });
    res.status(201).json({ keyword: entry });
  } catch (err: unknown) {
    res.status((err as { status?: number })?.status || 500).json({ error: (err as Error).message });
  }
});

app.delete('/api/keywords/:id', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  const tenantId = req.auth!.tenantId!;
  await store.transaction((state) => {
    const idx = state.keywords.findIndex((k) => k.id === req.params.id && k.tenantId === tenantId);
    if (idx !== -1) state.keywords.splice(idx, 1);
    const usage = store.getOrCreateUsage(state, tenantId);
    usage.keywordsTracked = state.keywords.filter((k) => k.tenantId === tenantId).length;
  });
  res.json({ deleted: true });
});

app.post('/api/ai/generate-post', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  const tenantId = req.auth!.tenantId!;
  const topic = sanitizeString(req.body?.topic, 200);
  const language = sanitizeString(req.body?.language, 40) || 'English';
  const tone = sanitizeString(req.body?.tone, 60) || 'Professional & Helpful';

  if (!topic) {
    res.status(400).json({ error: 'Enter a post topic or theme.' });
    return;
  }

  try {
    checkAiCreditsOrThrow(tenantId, 4);
    const state = store.getState();
    const tenant = state.tenants.find((t) => t.id === tenantId)!;
    const plan = state.plans.find((p) => p.id === tenant.planId) || state.plans[0];
    const usage = store.getOrCreateUsage(state, tenantId);
    if (usage.postsCreated >= plan.postsPerMonth) {
      res.status(403).json({
        error: `Monthly post quota reached (${usage.postsCreated}/${plan.postsPerMonth} on ${plan.name} plan).`,
      });
      return;
    }
    const profile = state.businessProfiles.find((p) => p.tenantId === tenantId && p.status === 'active');
    if (!profile) {
      res.status(400).json({ error: 'Connect a Google Business Profile before generating posts.' });
      return;
    }
    const niche = state.niches.find((n) => n.id === tenant.nicheId) || state.niches[0];
    const draft = await generatePostDraft({
      profile,
      niche,
      aiConfig: state.aiConfig,
      topic,
      language,
      tone,
    });

    const created = await store.transaction((tx) => {
      const post = {
        id: generateId('post'),
        tenantId,
        profileId: profile.id,
        title: draft.title,
        caption: draft.caption,
        cta: draft.cta,
        imagePrompt: draft.imagePrompt,
        language,
        tone,
        status: 'draft' as const, // ALWAYS default to draft + human approval
        scheduledAt: null,
        publishedAt: null,
        promptVersion: tx.aiConfig.promptVersion,
        approvedBy: null,
        apiResponse: null,
        retryCount: 0,
        flaggedReason: draft.flaggedReason,
        createdAt: new Date().toISOString(),
      };
      tx.posts.unshift(post);
      const u = store.getOrCreateUsage(tx, tenantId);
      u.postsCreated += 1;
      u.aiCreditsUsed += 4;
      u.tokensUsed += draft.tokens;
      store.addAudit(tx, {
        actorId: req.auth!.userId,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        tenantId,
        action: 'ai.post_draft.generated',
        metadata: {
          postId: post.id,
          promptVersion: post.promptVersion,
          flaggedReason: post.flaggedReason,
        },
        tokens: draft.tokens,
        costUsd: Number((draft.tokens * 0.0000015).toFixed(5)),
      });
      return post;
    });
    res.status(201).json({ post: created });
  } catch (err: unknown) {
    res.status((err as { status?: number })?.status || 500).json({ error: (err as Error).message });
  }
});

app.patch('/api/posts/:id', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  const tenantId = req.auth!.tenantId!;
  try {
    const updated = await store.transaction((state) => {
      const tenant = state.tenants.find((t) => t.id === tenantId)!;
      const post = state.posts.find((p) => p.id === req.params.id && p.tenantId === tenantId);
      if (!post) throw Object.assign(new Error('Post not found in your workspace.'), { status: 404 });

      if (typeof req.body?.title === 'string') post.title = sanitizeString(req.body.title, 160);
      if (typeof req.body?.caption === 'string') post.caption = sanitizeString(req.body.caption, 1500);
      if (typeof req.body?.cta === 'string') post.cta = sanitizeString(req.body.cta, 40);

      const action = req.body?.action as string | undefined;
      if (action === 'approve') {
        post.status = 'approved';
        post.approvedBy = req.auth!.email;
        post.flaggedReason = null;
      } else if (action === 'schedule') {
        if (post.status === 'draft' && tenant.preferences.approvalMode === 'draft_approval') {
          throw Object.assign(new Error('Approve the post draft before scheduling.'), { status: 400 });
        }
        if (tenant.automationPaused) {
          throw Object.assign(new Error('Automation is currently paused for this workspace.'), { status: 403 });
        }
        const scheduledAt = sanitizeString(req.body?.scheduledAt, 40);
        if (!scheduledAt) throw Object.assign(new Error('Provide a scheduled date and time.'), { status: 400 });
        post.scheduledAt = scheduledAt;
        post.status = 'scheduled';
        post.approvedBy = post.approvedBy || req.auth!.email;
      } else if (action === 'publish') {
        if (post.status === 'draft') {
          throw Object.assign(new Error('Human approval is required before publishing public content.'), {
            status: 400,
          });
        }
        if (tenant.automationPaused) {
          throw Object.assign(new Error('Automation is paused by admin oversight.'), { status: 403 });
        }
        post.status = 'published';
        post.publishedAt = new Date().toISOString();
        post.approvedBy = post.approvedBy || req.auth!.email;
        post.apiResponse = '200 OK · Queued via authorized Google Business Profile Local Posts API workflow';
      }

      store.addAudit(state, {
        actorId: req.auth!.userId,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        tenantId,
        action: `post.${action || 'edited'}`,
        metadata: { postId: post.id, status: post.status, scheduledAt: post.scheduledAt },
      });
      return post;
    });
    res.json({ post: updated });
  } catch (err: unknown) {
    res.status((err as { status?: number })?.status || 500).json({ error: (err as Error).message });
  }
});

app.post('/api/ai/review-reply/:reviewId', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  const tenantId = req.auth!.tenantId!;
  try {
    checkAiCreditsOrThrow(tenantId, 2);
    const state = store.getState();
    const tenant = state.tenants.find((t) => t.id === tenantId)!;
    const review = state.reviews.find((r) => r.id === req.params.reviewId && r.tenantId === tenantId);
    if (!review) {
      res.status(404).json({ error: 'Review not found in your workspace.' });
      return;
    }
    const profile = state.businessProfiles.find((p) => p.id === review.profileId && p.tenantId === tenantId);
    if (!profile) {
      res.status(400).json({ error: 'Linked business profile is unavailable.' });
      return;
    }
    const niche = state.niches.find((n) => n.id === tenant.nicheId) || state.niches[0];
    const generated = await generateReviewReplyDraft({
      profile,
      niche,
      review,
      language: tenant.preferences.language || 'English',
      aiConfig: state.aiConfig,
    });

    const updated = await store.transaction((tx) => {
      const target = tx.reviews.find((r) => r.id === review.id && r.tenantId === tenantId)!;
      target.replyDraft = generated.replyDraft;
      target.sentiment = generated.sentiment;
      target.flaggedSensitive = generated.flaggedSensitive;
      target.replyStatus = 'draft';
      const u = store.getOrCreateUsage(tx, tenantId);
      u.aiCreditsUsed += 2;
      u.tokensUsed += generated.tokens;
      store.addAudit(tx, {
        actorId: req.auth!.userId,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        tenantId,
        action: 'ai.review_reply.drafted',
        metadata: {
          reviewId: target.id,
          sentiment: target.sentiment,
          flaggedSensitive: target.flaggedSensitive,
        },
        tokens: generated.tokens,
        costUsd: Number((generated.tokens * 0.0000015).toFixed(5)),
      });
      return target;
    });
    res.json({ review: updated });
  } catch (err: unknown) {
    res.status((err as { status?: number })?.status || 500).json({ error: (err as Error).message });
  }
});

app.patch('/api/reviews/:reviewId', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  const tenantId = req.auth!.tenantId!;
  try {
    const updated = await store.transaction((state) => {
      const review = state.reviews.find((r) => r.id === req.params.reviewId && r.tenantId === tenantId);
      if (!review) throw Object.assign(new Error('Review not found.'), { status: 404 });

      if (typeof req.body?.replyDraft === 'string') {
        review.replyDraft = sanitizeString(req.body.replyDraft, 1500);
        if (review.replyStatus === 'unreplied') review.replyStatus = 'draft';
      }
      const action = req.body?.action as string | undefined;
      if (action === 'approve') {
        if (!review.replyDraft) throw Object.assign(new Error('Write or generate a reply draft first.'), { status: 400 });
        review.replyStatus = 'approved';
        review.approvedBy = req.auth!.email;
      } else if (action === 'publish') {
        if (!review.replyDraft) throw Object.assign(new Error('Reply draft is empty.'), { status: 400 });
        if (review.flaggedSensitive && review.replyStatus !== 'approved') {
          throw Object.assign(
            new Error('Sensitive/complaint review replies require explicit human approval before publishing.'),
            { status: 400 }
          );
        }
        review.replyStatus = 'published';
        review.repliedAt = new Date().toISOString();
        review.approvedBy = review.approvedBy || req.auth!.email;
      }

      store.addAudit(state, {
        actorId: req.auth!.userId,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        tenantId,
        action: `review.reply.${action || 'updated'}`,
        metadata: { reviewId: review.id, replyStatus: review.replyStatus },
      });
      return review;
    });
    res.json({ review: updated });
  } catch (err: unknown) {
    res.status((err as { status?: number })?.status || 500).json({ error: (err as Error).message });
  }
});

app.post('/api/photos', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  const tenantId = req.auth!.tenantId!;
  const category = ['Exterior', 'Interior', 'Team', 'Services', 'Products'].includes(req.body?.category)
    ? req.body.category
    : 'Services';
  const caption = sanitizeString(req.body?.caption, 180);
  if (!caption) {
    res.status(400).json({ error: 'Caption is required.' });
    return;
  }
  const photo = await store.transaction((state) => {
    const profile = state.businessProfiles.find((p) => p.tenantId === tenantId && p.status === 'active');
    const item = {
      id: generateId('pho'),
      tenantId,
      profileId: profile?.id || 'unconnected',
      category,
      caption,
      status: 'uploaded' as const,
      uploadedAt: new Date().toISOString(),
    };
    state.photos.unshift(item);
    return item;
  });
  res.status(201).json({ photo });
});

app.post('/api/support-tickets', requireAuth, requireTenantContext, async (req: AuthRequest, res) => {
  const tenantId = req.auth!.tenantId!;
  const subject = sanitizeString(req.body?.subject, 160);
  const message = sanitizeString(req.body?.message, 1500);
  const priority = ['low', 'medium', 'high'].includes(req.body?.priority) ? req.body.priority : 'medium';
  if (!subject || !message) {
    res.status(400).json({ error: 'Subject and message are required.' });
    return;
  }
  const ticket = await store.transaction((state) => {
    const tenant = state.tenants.find((t) => t.id === tenantId)!;
    const now = new Date().toISOString();
    const created = {
      id: generateId('tkt'),
      tenantId,
      tenantName: tenant.name,
      userEmail: req.auth!.email,
      subject,
      message,
      priority,
      status: 'open' as const,
      adminReply: null,
      createdAt: now,
      updatedAt: now,
    };
    state.supportTickets.unshift(created);
    store.addAudit(state, {
      actorId: req.auth!.userId,
      actorEmail: req.auth!.email,
      actorRole: req.auth!.role,
      tenantId,
      action: 'support.ticket.created',
      metadata: { ticketId: created.id, priority },
    });
    return created;
  });
  res.status(201).json({ ticket });
});

app.get('/api/tenant/export', requireAuth, requireTenantContext, (req: AuthRequest, res) => {
  const state = store.getState();
  const tenantId = req.auth!.tenantId!;
  res.json({
    exportedAt: new Date().toISOString(),
    tenant: state.tenants.find((t) => t.id === tenantId),
    profiles: state.businessProfiles.filter((p) => p.tenantId === tenantId),
    keywords: state.keywords.filter((k) => k.tenantId === tenantId),
    posts: state.posts.filter((p) => p.tenantId === tenantId),
    reviews: state.reviews.filter((r) => r.tenantId === tenantId),
    auditLogs: state.auditLogs.filter((l) => l.tenantId === tenantId),
  });
});

// ---------- SUPER ADMIN ROUTES (SERVER-SIDE RBAC ENFORCED) ----------

app.get(
  '/api/admin/overview',
  requireAuth,
  requireRoles(['super_admin', 'support_admin']),
  (_req, res) => {
    const state = store.getState();
    const planMap = new Map(state.plans.map((p) => [p.id, p]));
    const activeTenants = state.tenants.filter((t) => t.status === 'active');
    const mrr = activeTenants.reduce((acc, t) => acc + (planMap.get(t.planId)?.monthlyPrice ?? 0), 0);
    const totalAiCredits = state.usage.reduce((acc, u) => acc + u.aiCreditsUsed, 0);
    const totalTokens = state.usage.reduce((acc, u) => acc + u.tokensUsed, 0);

    res.json({
      kpis: {
        totalTenants: state.tenants.length,
        activeTenants: activeTenants.length,
        mrrUsd: mrr,
        pendingRequests: state.profileAccessRequests.filter((r) => r.status === 'pending').length,
        openTickets: state.supportTickets.filter((t) => t.status !== 'resolved').length,
        totalAiCredits,
        totalTokens,
        activeGmbProfiles: state.businessProfiles.filter((p) => p.status === 'active').length,
      },
      tenants: state.tenants,
      users: state.users.map(toSafeUser),
      connections: state.googleConnections,
      profiles: state.businessProfiles,
      accessRequests: state.profileAccessRequests,
      plans: state.plans,
      invoices: state.invoices,
      niches: state.niches,
      posts: state.posts,
      tickets: state.supportTickets,
      deletionRequests: state.deletionRequests,
      auditLogs: state.auditLogs.slice(0, 200),
      usage: state.usage,
      aiConfig: state.aiConfig,
      systemSettings: state.systemSettings,
    });
  }
);

app.post('/api/admin/tenants', requireAuth, requireRoles(['super_admin']), async (req: AuthRequest, res) => {
  const businessName = sanitizeString(req.body?.businessName, 140);
  const ownerName = sanitizeString(req.body?.ownerName, 100);
  const email = sanitizeString(req.body?.email, 160).toLowerCase();
  const mobile = sanitizeString(req.body?.mobile, 30);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const planId = sanitizeString(req.body?.planId, 40) || 'starter';
  const nicheId = sanitizeString(req.body?.nicheId, 60) || 'healthcare';
  const city = sanitizeString(req.body?.city, 80);

  if (!businessName || !ownerName || !email || password.length < 8) {
    res.status(400).json({ error: 'Business name, owner name, email, and 8+ char password are required.' });
    return;
  }

  try {
    const created = await store.transaction((state) => {
      if (state.users.some((u) => u.email.toLowerCase() === email)) {
        throw Object.assign(new Error('Email already exists.'), { status: 409 });
      }
      const plan = state.plans.find((p) => p.id === planId) || state.plans[0];
      const now = new Date();
      const isoNow = now.toISOString();
      const tenantId = generateId('tnt');
      const tenant = {
        id: tenantId,
        name: businessName,
        status: 'active' as const,
        planId: plan.id,
        maxActiveGmbProfiles: 1, // Strict default even when created by Super Admin
        nicheId,
        city,
        serviceArea: city,
        onboardingCompleted: false,
        onboardingStep: 3,
        automationPaused: false,
        preferences: {
          language: 'English',
          postFrequency: 'weekly' as const,
          approvalMode: 'draft_approval' as const,
          autoReplyOptIn: false,
        },
        createdAt: isoNow,
        renewalAt: new Date(now.getTime() + 30 * 86400000).toISOString(),
      };
      state.tenants.unshift(tenant);

      const user = {
        id: generateId('usr'),
        tenantId,
        name: ownerName,
        email,
        mobile,
        role: 'customer' as const,
        status: 'active' as const,
        mfaEnabled: false,
        passwordHash: hashPassword(password),
        createdAt: isoNow,
        lastLoginAt: null,
      };
      state.users.unshift(user);
      store.getOrCreateUsage(state, tenantId);

      store.addAudit(state, {
        actorId: req.auth!.userId,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        tenantId,
        action: 'admin.tenant.created',
        metadata: { businessName, planId: plan.id, ownerEmail: email },
      });
      return { tenant, user: toSafeUser(user) };
    });
    res.status(201).json(created);
  } catch (err: unknown) {
    res.status((err as { status?: number })?.status || 500).json({ error: (err as Error).message });
  }
});

app.patch('/api/admin/tenants/:tenantId', requireAuth, requireRoles(['super_admin']), async (req: AuthRequest, res) => {
  try {
    const updated = await store.transaction((state) => {
      const tenant = state.tenants.find((t) => t.id === req.params.tenantId);
      if (!tenant) throw Object.assign(new Error('Tenant not found.'), { status: 404 });

      if (['active', 'suspended', 'trial'].includes(req.body?.status)) tenant.status = req.body.status;
      if (typeof req.body?.planId === 'string' && state.plans.some((p) => p.id === req.body.planId)) {
        tenant.planId = req.body.planId;
      }
      if (typeof req.body?.maxActiveGmbProfiles === 'number' && req.body.maxActiveGmbProfiles >= 1) {
        tenant.maxActiveGmbProfiles = Math.min(25, Math.floor(req.body.maxActiveGmbProfiles));
      }
      if (typeof req.body?.automationPaused === 'boolean') {
        tenant.automationPaused = req.body.automationPaused;
      }

      store.addAudit(state, {
        actorId: req.auth!.userId,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        tenantId: tenant.id,
        action: 'admin.tenant.updated',
        metadata: {
          status: tenant.status,
          planId: tenant.planId,
          maxActiveGmbProfiles: tenant.maxActiveGmbProfiles,
          automationPaused: tenant.automationPaused,
        },
      });
      return tenant;
    });
    res.json({ tenant: updated });
  } catch (err: unknown) {
    res.status((err as { status?: number })?.status || 500).json({ error: (err as Error).message });
  }
});

// Super Admin Extra GMB Approval Endpoints (PDF Page 15)
app.post('/api/admin/requests/:id/approve', requireAuth, requireRoles(['super_admin']), async (req: AuthRequest, res) => {
  const adminNote = sanitizeString(req.body?.adminNote, 400) || 'Approved by Super Admin; quota increased by +1 slot.';
  try {
    const result = await store.transaction((state) => {
      const request = state.profileAccessRequests.find((r) => r.id === req.params.id);
      if (!request) throw Object.assign(new Error('Profile access request not found.'), { status: 404 });
      if (request.status === 'approved') {
        throw Object.assign(new Error('Request is already approved.'), { status: 400 });
      }
      const tenant = state.tenants.find((t) => t.id === request.tenantId);
      if (!tenant) throw Object.assign(new Error('Tenant not found.'), { status: 404 });

      const now = new Date().toISOString();
      request.status = 'approved';
      request.adminNote = adminNote;
      request.reviewedBy = req.auth!.email;
      request.reviewedAt = now;

      tenant.maxActiveGmbProfiles += 1;

      store.addAudit(state, {
        actorId: req.auth!.userId,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        tenantId: tenant.id,
        action: 'admin.extra_profile.approved',
        metadata: {
          requestId: request.id,
          requestedLocationId: request.requestedLocationId,
          newMaxActiveGmbProfiles: tenant.maxActiveGmbProfiles,
          adminNote,
        },
      });
      return { request, tenant };
    });
    res.json(result);
  } catch (err: unknown) {
    res.status((err as { status?: number })?.status || 500).json({ error: (err as Error).message });
  }
});

app.post('/api/admin/requests/:id/reject', requireAuth, requireRoles(['super_admin']), async (req: AuthRequest, res) => {
  const adminNote = sanitizeString(req.body?.adminNote, 400);
  if (!adminNote) {
    res.status(400).json({ error: 'A rejection reason is mandatory for customer transparency and audit logs.' });
    return;
  }
  try {
    const request = await store.transaction((state) => {
      const item = state.profileAccessRequests.find((r) => r.id === req.params.id);
      if (!item) throw Object.assign(new Error('Request not found.'), { status: 404 });
      item.status = 'rejected';
      item.adminNote = adminNote;
      item.reviewedBy = req.auth!.email;
      item.reviewedAt = new Date().toISOString();

      store.addAudit(state, {
        actorId: req.auth!.userId,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        tenantId: item.tenantId,
        action: 'admin.extra_profile.rejected',
        metadata: { requestId: item.id, requestedLocationId: item.requestedLocationId, reason: adminNote },
      });
      return item;
    });
    res.json({ request });
  } catch (err: unknown) {
    res.status((err as { status?: number })?.status || 500).json({ error: (err as Error).message });
  }
});

app.post('/api/admin/requests/:id/clarify', requireAuth, requireRoles(['super_admin']), async (req: AuthRequest, res) => {
  const adminNote = sanitizeString(req.body?.adminNote, 400);
  if (!adminNote) {
    res.status(400).json({ error: 'Provide clarification questions for the customer.' });
    return;
  }
  try {
    const request = await store.transaction((state) => {
      const item = state.profileAccessRequests.find((r) => r.id === req.params.id);
      if (!item) throw Object.assign(new Error('Request not found.'), { status: 404 });
      item.status = 'clarification_requested';
      item.adminNote = adminNote;
      item.reviewedBy = req.auth!.email;
      item.reviewedAt = new Date().toISOString();

      store.addAudit(state, {
        actorId: req.auth!.userId,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        tenantId: item.tenantId,
        action: 'admin.extra_profile.clarification_requested',
        metadata: { requestId: item.id, note: adminNote },
      });
      return item;
    });
    res.json({ request });
  } catch (err: unknown) {
    res.status((err as { status?: number })?.status || 500).json({ error: (err as Error).message });
  }
});

app.patch('/api/admin/plans/:planId', requireAuth, requireRoles(['super_admin']), async (req: AuthRequest, res) => {
  try {
    const plan = await store.transaction((state) => {
      const target = state.plans.find((p) => p.id === req.params.planId);
      if (!target) throw Object.assign(new Error('Plan not found.'), { status: 404 });
      if (typeof req.body?.monthlyPrice === 'number' && req.body.monthlyPrice >= 0) {
        target.monthlyPrice = req.body.monthlyPrice;
      }
      if (typeof req.body?.yearlyPrice === 'number' && req.body.yearlyPrice >= 0) {
        target.yearlyPrice = req.body.yearlyPrice;
      }
      if (typeof req.body?.postsPerMonth === 'number' && req.body.postsPerMonth >= 1) {
        target.postsPerMonth = Math.floor(req.body.postsPerMonth);
      }
      if (typeof req.body?.trackedKeywords === 'number' && req.body.trackedKeywords >= 1) {
        target.trackedKeywords = Math.floor(req.body.trackedKeywords);
      }
      if (typeof req.body?.aiCreditsMonthly === 'number' && req.body.aiCreditsMonthly >= 10) {
        target.aiCreditsMonthly = Math.floor(req.body.aiCreditsMonthly);
      }
      store.addAudit(state, {
        actorId: req.auth!.userId,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        tenantId: null,
        action: 'admin.plan.updated',
        metadata: {
          planId: target.id,
          monthlyPrice: target.monthlyPrice,
          postsPerMonth: target.postsPerMonth,
          trackedKeywords: target.trackedKeywords,
          aiCreditsMonthly: target.aiCreditsMonthly,
        },
      });
      return target;
    });
    res.json({ plan });
  } catch (err: unknown) {
    res.status((err as { status?: number })?.status || 500).json({ error: (err as Error).message });
  }
});

app.post('/api/admin/niches', requireAuth, requireRoles(['super_admin']), async (req: AuthRequest, res) => {
  const category = sanitizeString(req.body?.category, 80);
  if (!category) {
    res.status(400).json({ error: 'Category name is required.' });
    return;
  }
  const splitList = (val: unknown) =>
    Array.isArray(val)
      ? val.map((v) => sanitizeString(v, 100)).filter(Boolean)
      : typeof val === 'string'
        ? val.split(',').map((v) => v.trim()).filter(Boolean)
        : [];

  const niche = await store.transaction((state) => {
    const id = category.toLowerCase().replace(/[^a-z0-9]+/g, '_') + '_' + generateId('n').slice(-4);
    const created = {
      id,
      category,
      subcategories: splitList(req.body?.subcategories),
      services: splitList(req.body?.services),
      keywordSeeds: splitList(req.body?.keywordSeeds),
      postThemes: splitList(req.body?.postThemes),
      faqs: splitList(req.body?.faqs),
      tone: sanitizeString(req.body?.tone, 140) || 'Clear, factual, local-first',
      complianceRules:
        sanitizeString(req.body?.complianceRules, 300) ||
        'Use verified business facts only; never invent prices, offers, or credentials.',
      auditChecklist: splitList(req.body?.auditChecklist),
      updatedAt: new Date().toISOString(),
    };
    state.niches.push(created);
    store.addAudit(state, {
      actorId: req.auth!.userId,
      actorEmail: req.auth!.email,
      actorRole: req.auth!.role,
      tenantId: null,
      action: 'admin.niche_template.created',
      metadata: { nicheId: created.id, category: created.category },
    });
    return created;
  });
  res.status(201).json({ niche });
});

app.patch('/api/admin/niches/:nicheId', requireAuth, requireRoles(['super_admin']), async (req: AuthRequest, res) => {
  const splitList = (val: unknown) =>
    Array.isArray(val)
      ? val.map((v) => sanitizeString(v, 120)).filter(Boolean)
      : typeof val === 'string'
        ? val.split(',').map((v) => v.trim()).filter(Boolean)
        : null;

  try {
    const niche = await store.transaction((state) => {
      const target = state.niches.find((n) => n.id === req.params.nicheId);
      if (!target) throw Object.assign(new Error('Niche template not found.'), { status: 404 });
      if (typeof req.body?.category === 'string' && req.body.category.trim()) {
        target.category = sanitizeString(req.body.category, 80);
      }
      if (typeof req.body?.tone === 'string') target.tone = sanitizeString(req.body.tone, 160);
      if (typeof req.body?.complianceRules === 'string') {
        target.complianceRules = sanitizeString(req.body.complianceRules, 360);
      }
      const services = splitList(req.body?.services);
      if (services) target.services = services;
      const keywords = splitList(req.body?.keywordSeeds);
      if (keywords) target.keywordSeeds = keywords;
      const themes = splitList(req.body?.postThemes);
      if (themes) target.postThemes = themes;
      target.updatedAt = new Date().toISOString();

      store.addAudit(state, {
        actorId: req.auth!.userId,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        tenantId: null,
        action: 'admin.niche_template.updated',
        metadata: { nicheId: target.id, category: target.category },
      });
      return target;
    });
    res.json({ niche });
  } catch (err: unknown) {
    res.status((err as { status?: number })?.status || 500).json({ error: (err as Error).message });
  }
});

app.patch('/api/admin/ai-config', requireAuth, requireRoles(['super_admin']), async (req: AuthRequest, res) => {
  const updated = await store.transaction((state) => {
    const allowedModels = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
    if (typeof req.body?.model === 'string' && allowedModels.includes(req.body.model)) {
      state.aiConfig.model = req.body.model;
    }
    if (typeof req.body?.promptVersion === 'string') {
      state.aiConfig.promptVersion = sanitizeString(req.body.promptVersion, 40);
    }
    if (typeof req.body?.defaultApprovalRequired === 'boolean') {
      state.aiConfig.defaultApprovalRequired = req.body.defaultApprovalRequired;
    }
    if (typeof req.body?.globalMonthlyTokenCap === 'number' && req.body.globalMonthlyTokenCap >= 10000) {
      state.aiConfig.globalMonthlyTokenCap = Math.floor(req.body.globalMonthlyTokenCap);
    }
    if (Array.isArray(req.body?.bannedClaims)) {
      state.aiConfig.bannedClaims = req.body.bannedClaims
        .map((c: unknown) => sanitizeString(c, 80))
        .filter(Boolean);
    }
    if (typeof req.body?.systemGuardrailNote === 'string') {
      state.aiConfig.systemGuardrailNote = sanitizeString(req.body.systemGuardrailNote, 500);
    }
    store.addAudit(state, {
      actorId: req.auth!.userId,
      actorEmail: req.auth!.email,
      actorRole: req.auth!.role,
      tenantId: null,
      action: 'admin.ai_config.updated',
      metadata: { model: state.aiConfig.model, promptVersion: state.aiConfig.promptVersion },
    });
    return state.aiConfig;
  });
  res.json({ aiConfig: updated });
});

app.patch('/api/admin/system-settings', requireAuth, requireRoles(['super_admin']), async (req: AuthRequest, res) => {
  const updated = await store.transaction((state) => {
    if (typeof req.body?.brandName === 'string' && req.body.brandName.trim()) {
      state.systemSettings.brandName = sanitizeString(req.body.brandName, 80);
    }
    if (typeof req.body?.supportEmail === 'string' && req.body.supportEmail.includes('@')) {
      state.systemSettings.supportEmail = sanitizeString(req.body.supportEmail, 120);
    }
    if (typeof req.body?.defaultTrialDays === 'number' && req.body.defaultTrialDays >= 0) {
      state.systemSettings.defaultTrialDays = Math.min(90, Math.floor(req.body.defaultTrialDays));
    }
    if (typeof req.body?.dataRetentionDays === 'number' && req.body.dataRetentionDays >= 30) {
      state.systemSettings.dataRetentionDays = Math.min(3650, Math.floor(req.body.dataRetentionDays));
    }
    store.addAudit(state, {
      actorId: req.auth!.userId,
      actorEmail: req.auth!.email,
      actorRole: req.auth!.role,
      tenantId: null,
      action: 'admin.system_settings.updated',
      metadata: { brandName: state.systemSettings.brandName },
    });
    return state.systemSettings;
  });
  res.json({ systemSettings: updated });
});

app.patch(
  '/api/admin/tickets/:id',
  requireAuth,
  requireRoles(['super_admin', 'support_admin']),
  async (req: AuthRequest, res) => {
    try {
      const ticket = await store.transaction((state) => {
        const found = state.supportTickets.find((t) => t.id === req.params.id);
        if (!found) throw Object.assign(new Error('Ticket not found.'), { status: 404 });
        if (['open', 'in_progress', 'resolved'].includes(req.body?.status)) {
          found.status = req.body.status;
        }
        if (typeof req.body?.adminReply === 'string') {
          found.adminReply = sanitizeString(req.body.adminReply, 1500);
        }
        found.updatedAt = new Date().toISOString();
        store.addAudit(state, {
          actorId: req.auth!.userId,
          actorEmail: req.auth!.email,
          actorRole: req.auth!.role,
          tenantId: found.tenantId,
          action: 'admin.support_ticket.updated',
          metadata: { ticketId: found.id, status: found.status },
        });
        return found;
      });
      res.json({ ticket });
    } catch (err: unknown) {
      res.status((err as { status?: number })?.status || 500).json({ error: (err as Error).message });
    }
  }
);

app.patch(
  '/api/admin/deletion-requests/:id',
  requireAuth,
  requireRoles(['super_admin']),
  async (req: AuthRequest, res) => {
    try {
      const item = await store.transaction((state) => {
        const found = state.deletionRequests.find((d) => d.id === req.params.id);
        if (!found) throw Object.assign(new Error('Deletion request not found.'), { status: 404 });
        if (['received', 'processing', 'completed'].includes(req.body?.status)) {
          found.status = req.body.status;
        }
        store.addAudit(state, {
          actorId: req.auth!.userId,
          actorEmail: req.auth!.email,
          actorRole: req.auth!.role,
          tenantId: found.tenantId,
          action: 'admin.privacy_deletion.updated',
          metadata: { deletionId: found.id, status: found.status },
        });
        return found;
      });
      res.json({ request: item });
    } catch (err: unknown) {
      res.status((err as { status?: number })?.status || 500).json({ error: (err as Error).message });
    }
  }
);

// ---------- VITE / STATIC FRONTEND SERVING ----------

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT) || 3000;

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`GMB Growth AI server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
