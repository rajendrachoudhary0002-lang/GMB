import fs from 'fs';
import path from 'path';
import type {
  AiConfig,
  AuditLogEntry,
  BusinessProfile,
  CompetitorEntry,
  DataDeletionRequest,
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
  SystemSettings,
  Tenant,
  TenantUsage,
  UserRole,
} from '../src/types.ts';
import { generateId, hashPassword } from './auth.ts';

export interface StoredUser extends SafeUser {
  passwordHash: string;
}

export interface DatabaseState {
  tenants: Tenant[];
  users: StoredUser[];
  googleConnections: GoogleConnection[];
  businessProfiles: BusinessProfile[];
  profileAccessRequests: ProfileAccessRequest[];
  plans: Plan[];
  invoices: SubscriptionInvoice[];
  niches: NicheTemplate[];
  seoAudits: SeoAuditItem[];
  keywords: KeywordEntry[];
  posts: PostItem[];
  reviews: ReviewItem[];
  photos: PhotoItem[];
  competitors: CompetitorEntry[];
  supportTickets: SupportTicket[];
  auditLogs: AuditLogEntry[];
  deletionRequests: DataDeletionRequest[];
  usage: TenantUsage[];
  aiConfig: AiConfig;
  systemSettings: SystemSettings;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'gmb-growth-ai-store.json');

export function currentMonthKey(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
}

function defaultPlans(): Plan[] {
  return [
    {
      id: 'starter',
      name: 'Starter',
      audience: 'For single-location local businesses',
      monthlyPrice: 29,
      yearlyPrice: 290,
      gmbLocations: 1,
      postsPerMonth: 15,
      trackedKeywords: 10,
      aiCreditsMonthly: 100,
      configurable: true,
      features: [
        '1 active Google Business Profile (strict default)',
        '15 AI-assisted post drafts per month',
        '10 tracked local keywords with geo-point history',
        '100 monthly AI credits with hard-cap protection',
        'Draft + human approval workflow enabled by default',
      ],
    },
    {
      id: 'growth',
      name: 'Growth',
      audience: 'For established service teams scaling visibility',
      monthlyPrice: 69,
      yearlyPrice: 690,
      gmbLocations: 1,
      postsPerMonth: 30,
      trackedKeywords: 30,
      aiCreditsMonthly: 350,
      configurable: true,
      features: [
        '1 active Google Business Profile (extra slot requires approval)',
        '30 AI-assisted post drafts & scheduled publishing',
        '30 tracked local keywords & competitor snapshots',
        '350 monthly AI credits & review sentiment triage',
        'Full audit trail and performance report exports',
      ],
    },
    {
      id: 'business',
      name: 'Business',
      audience: 'For high-volume brands with strict compliance needs',
      monthlyPrice: 129,
      yearlyPrice: 1290,
      gmbLocations: 1,
      postsPerMonth: 80,
      trackedKeywords: 50,
      aiCreditsMonthly: 1000,
      configurable: true,
      features: [
        '1 active Google Business Profile + priority add-on review',
        '80 monthly posts & advanced niche prompt controls',
        '50 tracked local keywords across service areas',
        '1,000 monthly AI credits with soft warning alerts',
        'Dedicated support SLA and compliance exports',
      ],
    },
    {
      id: 'agency',
      name: 'Agency',
      audience: 'For sales partners & multi-client operators',
      monthlyPrice: 249,
      yearlyPrice: 2490,
      gmbLocations: 1,
      postsPerMonth: 250,
      trackedKeywords: 150,
      aiCreditsMonthly: 3000,
      configurable: true,
      features: [
        '1 default GMB per tenant* (extra profiles follow Super Admin approval)',
        '250 monthly posts across approved workspace quota',
        '150 tracked local keywords & client reporting',
        '3,000 monthly AI credits with tenant usage metering',
        'Role-isolated client governance and audit logs',
      ],
    },
  ];
}

function defaultNiches(): NicheTemplate[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'healthcare',
      category: 'Healthcare',
      subcategories: ['Clinic', 'Dentist', 'Diagnostic Lab', 'Physiotherapy'],
      services: ['General Consultation', 'Preventive Checkups', 'Diagnostic Screening', 'Appointment Scheduling'],
      keywordSeeds: ['clinic near me', 'dentist appointment', 'diagnostic lab', 'verified specialist'],
      postThemes: ['Preventive health awareness', 'Clinic hours & booking guide', 'Meet our licensed practitioners', 'Hygiene & safety protocols'],
      faqs: ['How do I book an appointment?', 'Do you accept walk-in consultations?', 'What documents should patients bring?'],
      tone: 'Calm, accurate, patient-first, clinically responsible',
      complianceRules: 'No unsupported medical claims, guaranteed cures, or unverified credentials. Cite only verified clinic facts.',
      auditChecklist: [
        'Verify primary & secondary medical specialties match licensing',
        'Publish accurate consultation hours and holiday schedules',
        'List verified appointment booking link',
        'Add exterior, reception, and licensed facility photos',
      ],
      updatedAt: now,
    },
    {
      id: 'food_hospitality',
      category: 'Food & Hospitality',
      subcategories: ['Restaurant', 'Cafe', 'Hotel', 'Bakery'],
      services: ['Dine-In Service', 'Table Reservations', 'Takeaway Orders', 'Private Events'],
      keywordSeeds: ['best cafe near me', 'family restaurant', 'fresh menu', 'table booking'],
      postThemes: ['Seasonal menu highlights', 'Chef specialties & fresh ingredients', 'Weekend ambience & hours', 'Group reservation details'],
      faqs: ['Do you offer vegetarian or allergy-friendly options?', 'Is table reservation required on weekends?', 'Is parking available nearby?'],
      tone: 'Warm, welcoming, descriptive, authentic',
      complianceRules: 'Never invent menu prices, discounts, or certifications not verified in the business profile.',
      auditChecklist: [
        'Ensure menu URL and dining attributes are up to date',
        'Confirm dine-in, takeaway, and delivery options',
        'Add high-resolution interior ambience and signature dish photos',
        'Keep holiday kitchen hours accurate',
      ],
      updatedAt: now,
    },
    {
      id: 'home_services',
      category: 'Home Services',
      subcategories: ['Plumber', 'Electrician', 'AC Repair', 'Appliance Service'],
      services: ['Emergency Repair', 'Routine Maintenance', 'Installation & Inspection', 'Annual Service Plans'],
      keywordSeeds: ['plumber near me', 'electrician service', 'ac repair technician', 'same day home repair'],
      postThemes: ['Seasonal maintenance checklists', 'Safety tips for homeowners', 'Service area coverage updates', 'Transparent dispatch process'],
      faqs: ['Which neighborhoods do you cover?', 'Do you offer emergency dispatch?', 'How are service estimates provided?'],
      tone: 'Dependable, direct, practical, reassuring',
      complianceRules: 'Do not promise arrival times or fixed prices unless explicitly confirmed in profile services.',
      auditChecklist: [
        'Define exact service areas and postal codes',
        'Verify primary phone number for rapid calls',
        'Detail core repair and maintenance services clearly',
        'Upload branded vehicle and technician team photos',
      ],
      updatedAt: now,
    },
    {
      id: 'retail',
      category: 'Retail',
      subcategories: ['Mobile Store', 'Clothing Boutique', 'Furniture Shop', 'Electronics'],
      services: ['In-Store Shopping', 'Product Consultation', 'Local Delivery', 'Warranty Support'],
      keywordSeeds: ['furniture shop near me', 'clothing store', 'mobile showroom', 'store hours'],
      postThemes: ['New seasonal arrivals', 'In-store product care tips', 'Showroom highlights', 'Store hours & directions'],
      faqs: ['What are your showroom timings?', 'Do you offer local delivery?', 'What is your return or exchange policy?'],
      tone: 'Helpful, clear, product-informed, inviting',
      complianceRules: 'Never fabricate discounts, stock counts, or unauthorized brand partnerships.',
      auditChecklist: [
        'Verify storefront address and map pin accuracy',
        'List authorized product categories and brands accurately',
        'Upload well-lit storefront and aisle photography',
        'Keep weekend and festive store hours current',
      ],
      updatedAt: now,
    },
    {
      id: 'professional_services',
      category: 'Professional Services',
      subcategories: ['Chartered Accountant', 'Law Firm', 'Business Consultant', 'Digital Agency'],
      services: ['Advisory Consultation', 'Compliance Filing', 'Audit & Review', 'Ongoing Retainers'],
      keywordSeeds: ['chartered accountant near me', 'business consultant', 'legal advisory', 'tax consultation'],
      postThemes: ['Regulatory deadline reminders', 'Client onboarding overview', 'Frequently asked compliance questions', 'Verified expertise highlights'],
      faqs: ['How do I schedule an initial consultation?', 'Do you work with small businesses remotely?', 'What credentials does the firm hold?'],
      tone: 'Authoritative, transparent, concise, trustworthy',
      complianceRules: 'No guaranteed legal/financial outcomes or unverified credentials. Keep advice informational.',
      auditChecklist: [
        'Confirm exact primary category and professional credentials',
        'Write a clear, jargon-free business description',
        'Publish official website and consultation contact details',
        'Add office exterior and leadership portrait photography',
      ],
      updatedAt: now,
    },
    {
      id: 'automotive',
      category: 'Automotive',
      subcategories: ['Car Repair', 'Tyre Center', 'Detailing Studio', 'Wheel Alignment'],
      services: ['Periodic Servicing', 'Wheel Alignment & Balancing', 'Interior & Exterior Detailing', 'Brake & Battery Check'],
      keywordSeeds: ['car repair workshop', 'tyre shop near me', 'car detailing studio', 'wheel alignment'],
      postThemes: ['Pre-monsoon & highway safety checks', 'Detailing care guides', 'Service bay capabilities', 'Booking your service slot'],
      faqs: ['Which vehicle brands do you service?', 'Can I book a service bay in advance?', 'How long does routine servicing take?'],
      tone: 'Knowledgeable, straightforward, trustworthy',
      complianceRules: 'Only mention vehicle makes, OEM parts, or warranties verified by the workshop.',
      auditChecklist: [
        'Verify workshop entrance directions and parking info',
        'List supported automotive services clearly',
        'Add clean workshop bay and equipment photography',
        'Respond consistently to post-service customer reviews',
      ],
      updatedAt: now,
    },
    {
      id: 'education',
      category: 'Education',
      subcategories: ['Coaching Institute', 'School', 'Skill Training Center', 'Test Prep'],
      services: ['Classroom Batches', 'Workshop Programs', 'Career Counseling', 'Admissions Guidance'],
      keywordSeeds: ['coaching institute near me', 'skill training courses', 'admissions counseling', 'exam preparation'],
      postThemes: ['Upcoming batch schedules', 'Campus facilities spotlight', 'Study tips & student guidance', 'Admissions FAQ overview'],
      faqs: ['When do new batches start?', 'Can parents or students visit the campus?', 'What courses are currently offered?'],
      tone: 'Encouraging, structured, informative, credible',
      complianceRules: 'No guaranteed exam ranks, job placements, or fabricated pass percentages.',
      auditChecklist: [
        'Ensure accurate campus address and reception hours',
        'List active courses and admissions contact links',
        'Upload classroom, library, and faculty photos',
        'Keep admissions FAQ entries current',
      ],
      updatedAt: now,
    },
    {
      id: 'beauty_wellness',
      category: 'Beauty & Wellness',
      subcategories: ['Salon', 'Spa', 'Fitness Gym', 'Wellness Studio'],
      services: ['Hair & Styling', 'Skin & Spa Treatments', 'Personal Training', 'Membership Packages'],
      keywordSeeds: ['salon near me', 'wellness spa', 'fitness gym timings', 'appointment booking'],
      postThemes: ['Self-care & seasonal routines', 'Studio ambience & hygiene standards', 'Appointment scheduling guide', 'Treatment overview'],
      faqs: ['Is prior appointment required?', 'What are your morning and evening timings?', 'Do you offer trial sessions or consultations?'],
      tone: 'Relaxed, refined, warm, welcoming',
      complianceRules: 'No exaggerated transformation promises or unverified cosmetic/medical claims.',
      auditChecklist: [
        'Publish accurate opening hours and appointment URL',
        'List core treatments and wellness services',
        'Add crisp interior, reception, and studio imagery',
        'Maintain timely replies to client feedback',
      ],
      updatedAt: now,
    },
  ];
}

function createInitialState(): DatabaseState {
  const now = new Date();
  const isoNow = now.toISOString();
  const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const monthKey = currentMonthKey();

  const users: StoredUser[] = [];

  // Optional env-configured Super Admin bootstrap (never hardcoded secret)
  const envAdminEmail = (process.env.SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
  const envAdminPassword = (process.env.SUPER_ADMIN_PASSWORD || '').trim();
  if (envAdminEmail && envAdminPassword) {
    users.push({
      id: 'usr_super_env',
      tenantId: null,
      name: 'Platform Owner',
      email: envAdminEmail,
      mobile: '+91 98000 00000',
      role: 'super_admin',
      status: 'active',
      mfaEnabled: true,
      passwordHash: hashPassword(envAdminPassword),
      createdAt: isoNow,
      lastLoginAt: null,
    });
  }

  // Seed 2 realistic sample customer tenants so Super Admin immediately sees a rich multi-tenant workspace upon claiming ownership
  const tenant1Id = 'tnt_apex_dental';
  const tenant2Id = 'tnt_jaipur_smart';

  const tenants: Tenant[] = [
    {
      id: tenant1Id,
      name: 'Apex Dental & Implant Clinic',
      status: 'active',
      planId: 'growth',
      maxActiveGmbProfiles: 1,
      nicheId: 'healthcare',
      city: 'Bengaluru',
      serviceArea: 'Indiranagar, Koramangala, Domlur',
      onboardingCompleted: true,
      onboardingStep: 7,
      automationPaused: false,
      preferences: {
        language: 'English',
        postFrequency: 'twice_weekly',
        approvalMode: 'draft_approval',
        autoReplyOptIn: false,
      },
      createdAt: new Date(now.getTime() - 28 * 86400000).toISOString(),
      renewalAt: nextMonth,
    },
    {
      id: tenant2Id,
      name: 'Metro Cool AC & Home Services',
      status: 'active',
      planId: 'starter',
      maxActiveGmbProfiles: 1,
      nicheId: 'home_services',
      city: 'Jaipur',
      serviceArea: 'Malviya Nagar, Vaishali Nagar, Mansarovar',
      onboardingCompleted: true,
      onboardingStep: 7,
      automationPaused: false,
      preferences: {
        language: 'English + Hinglish',
        postFrequency: 'weekly',
        approvalMode: 'draft_approval',
        autoReplyOptIn: false,
      },
      createdAt: new Date(now.getTime() - 14 * 86400000).toISOString(),
      renewalAt: nextMonth,
    },
  ];

  // Note: seeded sample tenant records exist for Super Admin oversight; customer self-registration creates real password-protected accounts
  const googleConnections: GoogleConnection[] = [
    {
      id: 'gcon_apex_01',
      tenantId: tenant1Id,
      googleSubject: 'google-oauth2|109482716253',
      googleEmail: 'clinic@apexdental.example',
      scopes: ['https://www.googleapis.com/auth/business.manage'],
      status: 'connected',
      connectedAt: new Date(now.getTime() - 27 * 86400000).toISOString(),
      revokedAt: null,
    },
    {
      id: 'gcon_metro_01',
      tenantId: tenant2Id,
      googleSubject: 'google-oauth2|204958172634',
      googleEmail: 'ops@metrocool.example',
      scopes: ['https://www.googleapis.com/auth/business.manage'],
      status: 'connected',
      connectedAt: new Date(now.getTime() - 13 * 86400000).toISOString(),
      revokedAt: null,
    },
  ];

  const businessProfiles: BusinessProfile[] = [
    {
      id: 'prof_apex_01',
      tenantId: tenant1Id,
      googleLocationId: 'locations/98412034812',
      displayName: 'Apex Dental & Implant Clinic — Indiranagar',
      category: 'Dental Clinic',
      address: '100 Feet Road, HAL 2nd Stage, Indiranagar, Bengaluru 560038',
      serviceArea: 'Indiranagar, Koramangala, Domlur',
      phone: '+91 80 4123 8910',
      website: 'https://apexdental.example',
      hours: 'Mon–Sat: 9:30 AM – 8:00 PM · Sun: By Appointment',
      description: 'Licensed dental clinic offering preventive dentistry, root canal therapy, orthodontics, and digital diagnostics in Indiranagar.',
      attributes: ['Wheelchair accessible entrance', 'Appointment recommended', 'Licensed practitioners'],
      services: ['Preventive Dental Checkup', 'Root Canal Therapy', 'Digital X-Ray Diagnostics', 'Orthodontic Consultation'],
      status: 'active',
      isPrimary: true,
      healthScore: 84,
      lastSyncedAt: isoNow,
      createdAt: new Date(now.getTime() - 27 * 86400000).toISOString(),
    },
    {
      id: 'prof_metro_01',
      tenantId: tenant2Id,
      googleLocationId: 'locations/77301948215',
      displayName: 'Metro Cool AC & Home Services — Jaipur',
      category: 'Air Conditioning Repair Service',
      address: 'Tonk Road, Malviya Nagar, Jaipur 302017',
      serviceArea: 'Malviya Nagar, Vaishali Nagar, Mansarovar',
      phone: '+91 141 278 4500',
      website: 'https://metrocool.example',
      hours: 'Mon–Sun: 8:00 AM – 9:00 PM',
      description: 'Residential and commercial AC maintenance, installation, and electrical inspection across Jaipur.',
      attributes: ['On-site service', 'Verified service area'],
      services: ['Split AC Maintenance', 'Gas Refill & Leak Inspection', 'AC Installation', 'Home Electrical Inspection'],
      status: 'active',
      isPrimary: true,
      healthScore: 76,
      lastSyncedAt: isoNow,
      createdAt: new Date(now.getTime() - 13 * 86400000).toISOString(),
    },
  ];

  const profileAccessRequests: ProfileAccessRequest[] = [
    {
      id: 'req_extra_01',
      tenantId: tenant1Id,
      tenantName: 'Apex Dental & Implant Clinic',
      requestedLocationId: 'locations/98412099104',
      requestedLocationName: 'Apex Dental — Whitefield Branch',
      status: 'pending',
      reason: 'Opening our second clinic branch in Whitefield next month and want unified review & post governance under the same workspace.',
      adminNote: null,
      reviewedBy: null,
      reviewedAt: null,
      createdAt: new Date(now.getTime() - 2 * 86400000).toISOString(),
    },
  ];

  const invoices: SubscriptionInvoice[] = [
    {
      id: 'inv_2026_101',
      tenantId: tenant1Id,
      tenantName: 'Apex Dental & Implant Clinic',
      planId: 'growth',
      amount: 69,
      currency: 'USD',
      status: 'paid',
      periodLabel: monthKey,
      issuedAt: new Date(now.getTime() - 5 * 86400000).toISOString(),
    },
    {
      id: 'inv_2026_102',
      tenantId: tenant2Id,
      tenantName: 'Metro Cool AC & Home Services',
      planId: 'starter',
      amount: 29,
      currency: 'USD',
      status: 'paid',
      periodLabel: monthKey,
      issuedAt: new Date(now.getTime() - 3 * 86400000).toISOString(),
    },
  ];

  const supportTickets: SupportTicket[] = [
    {
      id: 'tkt_001',
      tenantId: tenant1Id,
      tenantName: 'Apex Dental & Implant Clinic',
      userEmail: 'clinic@apexdental.example',
      subject: 'Second branch Whitefield quota approval timeline',
      message: 'We submitted our extra GMB location request for Whitefield. Could you confirm add-on pricing once approved?',
      priority: 'medium',
      status: 'open',
      adminReply: null,
      createdAt: new Date(now.getTime() - 1 * 86400000).toISOString(),
      updatedAt: new Date(now.getTime() - 1 * 86400000).toISOString(),
    },
  ];

  const auditLogs: AuditLogEntry[] = [
    {
      id: 'aud_001',
      actorId: 'system',
      actorEmail: 'system@gmbgrowth.local',
      actorRole: 'super_admin',
      tenantId: tenant1Id,
      action: 'gmb.profile.connected',
      metadata: { googleLocationId: 'locations/98412034812', quotaUsed: 1, quotaMax: 1 },
      tokens: 0,
      costUsd: 0,
      createdAt: new Date(now.getTime() - 27 * 86400000).toISOString(),
    },
    {
      id: 'aud_002',
      actorId: 'usr_apex_owner',
      actorEmail: 'clinic@apexdental.example',
      actorRole: 'customer',
      tenantId: tenant1Id,
      action: 'gmb.extra_profile.requested',
      metadata: { requestedLocationId: 'locations/98412099104', reason: 'Second branch opening' },
      tokens: 0,
      costUsd: 0,
      createdAt: new Date(now.getTime() - 2 * 86400000).toISOString(),
    },
  ];

  const usage: TenantUsage[] = [
    { tenantId: tenant1Id, month: monthKey, postsCreated: 12, keywordsTracked: 9, aiCreditsUsed: 84, tokensUsed: 41200 },
    { tenantId: tenant2Id, month: monthKey, postsCreated: 6, keywordsTracked: 5, aiCreditsUsed: 32, tokensUsed: 15800 },
  ];

  return {
    tenants,
    users,
    googleConnections,
    businessProfiles,
    profileAccessRequests,
    plans: defaultPlans(),
    invoices,
    niches: defaultNiches(),
    seoAudits: [],
    keywords: [],
    posts: [],
    reviews: [],
    photos: [],
    competitors: [],
    supportTickets,
    auditLogs,
    deletionRequests: [],
    usage,
    aiConfig: {
      model: 'gemini-4-hydrogen',
      promptVersion: 'v1.4-compliant',
      defaultApprovalRequired: true,
      bannedClaims: [
        'guaranteed #1 rank',
        'top rank guaranteed',
        '100% cure',
        'instant top 3',
        'fake reviews',
        'review incentive',
      ],
      globalMonthlyTokenCap: 5000000,
      systemGuardrailNote:
        'Use verified business facts only. Flag missing details rather than inventing services, prices, credentials, or offers. Never guarantee search rankings.',
    },
    systemSettings: {
      brandName: 'GMB Growth AI',
      supportEmail: 'support@gmbgrowth.local',
      defaultTrialDays: 14,
      enforceOneGmbGlobally: true,
      dataRetentionDays: 365,
    },
  };
}

class StoreManager {
  private state: DatabaseState;
  private txLock: Promise<void> = Promise.resolve();

  constructor() {
    this.state = this.load();
  }

  private load(): DatabaseState {
    try {
      if (fs.existsSync(DATA_FILE)) {
        const raw = fs.readFileSync(DATA_FILE, 'utf8');
        const parsed = JSON.parse(raw) as DatabaseState;
        if (parsed && Array.isArray(parsed.tenants) && Array.isArray(parsed.plans)) {
          return parsed;
        }
      }
    } catch (err) {
      console.error('Failed to read store file, initializing fresh store:', err);
    }
    const fresh = createInitialState();
    this.persistSync(fresh);
    return fresh;
  }

  private persistSync(state: DatabaseState): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tempFile = `${DATA_FILE}.tmp`;
      fs.writeFileSync(tempFile, JSON.stringify(state, null, 2), 'utf8');
      fs.renameSync(tempFile, DATA_FILE);
    } catch (err) {
      console.error('Failed to persist store:', err);
    }
  }

  public getState(): DatabaseState {
    return this.state;
  }

  /**
   * Executes a serialized atomic mutation with rollback on thrown errors.
   * Used for strict server-side One-GMB quota checks and approval transactions.
   */
  public async transaction<T>(fn: (state: DatabaseState) => T | Promise<T>): Promise<T> {
    let release!: () => void;
    const prev = this.txLock;
    this.txLock = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;

    const snapshot = JSON.stringify(this.state);
    try {
      const result = await fn(this.state);
      this.persistSync(this.state);
      return result;
    } catch (err) {
      this.state = JSON.parse(snapshot) as DatabaseState;
      throw err;
    } finally {
      release();
    }
  }

  public getOrCreateUsage(state: DatabaseState, tenantId: string): TenantUsage {
    const month = currentMonthKey();
    let row = state.usage.find((u) => u.tenantId === tenantId && u.month === month);
    if (!row) {
      row = {
        tenantId,
        month,
        postsCreated: 0,
        keywordsTracked: state.keywords.filter((k) => k.tenantId === tenantId).length,
        aiCreditsUsed: 0,
        tokensUsed: 0,
      };
      state.usage.push(row);
    }
    return row;
  }

  public addAudit(
    state: DatabaseState,
    entry: {
      actorId: string;
      actorEmail: string;
      actorRole: UserRole | 'public';
      tenantId: string | null;
      action: string;
      metadata?: Record<string, unknown>;
      tokens?: number;
      costUsd?: number;
    }
  ): AuditLogEntry {
    const record: AuditLogEntry = {
      id: generateId('aud'),
      actorId: entry.actorId,
      actorEmail: entry.actorEmail,
      actorRole: entry.actorRole,
      tenantId: entry.tenantId,
      action: entry.action,
      metadata: entry.metadata ?? {},
      tokens: entry.tokens ?? 0,
      costUsd: entry.costUsd ?? 0,
      createdAt: new Date().toISOString(),
    };
    state.auditLogs.unshift(record);
    if (state.auditLogs.length > 2000) {
      state.auditLogs.length = 2000;
    }
    return record;
  }

  public seedTenantInitialData(state: DatabaseState, tenant: Tenant, profile: BusinessProfile): void {
    const niche = state.niches.find((n) => n.id === tenant.nicheId) || state.niches[0];
    const now = new Date();
    const isoNow = now.toISOString();

    if (!state.seoAudits.some((a) => a.tenantId === tenant.id)) {
      const checklistItems: Array<{
        category: SeoAuditItem['category'];
        title: string;
        recommendation: string;
        priority: SeoAuditItem['priority'];
      }> = [
        {
          category: 'Profile',
          title: 'Confirm service hours & holiday exceptions',
          recommendation: `Verify that ${profile.displayName} lists accurate weekday, weekend, and upcoming public holiday hours.`,
          priority: 'high',
        },
        {
          category: 'Categories',
          title: 'Review primary & secondary categories',
          recommendation: `Keep "${profile.category}" as primary category and validate secondary specialties against ${niche.category} guidelines.`,
          priority: 'high',
        },
        {
          category: 'Services',
          title: 'Add verified service descriptions',
          recommendation: `Document core offerings (${niche.services.slice(0, 3).join(', ')}) with factual details — avoid unverified price claims.`,
          priority: 'medium',
        },
        {
          category: 'Photos',
          title: 'Upload authentic exterior & team photos',
          recommendation: 'Add clear daylight storefront signage and interior photos to improve customer recognition.',
          priority: 'medium',
        },
      ];
      checklistItems.forEach((item) => {
        state.seoAudits.push({
          id: generateId('seo'),
          tenantId: tenant.id,
          profileId: profile.id,
          ...item,
          status: 'pending',
          createdAt: isoNow,
        });
      });
    }

    if (!state.keywords.some((k) => k.tenantId === tenant.id)) {
      const city = tenant.city || 'Local Area';
      niche.keywordSeeds.slice(0, 4).forEach((seed, idx) => {
        const kw = seed.includes('near me') ? `${seed.replace('near me', '').trim()} ${city}`.trim() : `${seed} ${city}`;
        state.keywords.push({
          id: generateId('kw'),
          tenantId: tenant.id,
          profileId: profile.id,
          keyword: kw,
          type: idx === 0 ? 'primary' : idx === 1 ? 'geo' : 'niche',
          groupTag: niche.category,
          geoPoint: `${city} Center (3 km radius)`,
          observedRank: 4 + idx * 2,
          previousRank: 6 + idx * 2,
          dataSource: 'Approved Local Rank API Snapshot (Demo Sandbox)',
          methodology: 'Observed local pack position from fixed city centroid; rankings fluctuate by searcher proximity and personalization.',
          checkedAt: isoNow,
          competitorTop: `${city} Premier ${niche.subcategories[0] || niche.category}`,
        });
      });
    }

    if (!state.reviews.some((r) => r.tenantId === tenant.id)) {
      state.reviews.push(
        {
          id: generateId('rev'),
          tenantId: tenant.id,
          profileId: profile.id,
          reviewerName: 'Ananya Sharma',
          starRating: 5,
          comment: `Clear communication and very organized visit at ${profile.displayName}. Appreciate the transparent guidance from the team.`,
          sentiment: 'positive',
          flaggedSensitive: false,
          replyDraft: null,
          replyStatus: 'unreplied',
          repliedAt: null,
          reviewedAt: new Date(now.getTime() - 2 * 86400000).toISOString(),
          approvedBy: null,
        },
        {
          id: generateId('rev'),
          tenantId: tenant.id,
          profileId: profile.id,
          reviewerName: 'Rohan Mehta',
          starRating: 3,
          comment: 'Service quality was good overall, though I had to wait 20 minutes past my scheduled slot. Better timing updates would help.',
          sentiment: 'neutral',
          flaggedSensitive: true,
          replyDraft: null,
          replyStatus: 'unreplied',
          repliedAt: null,
          reviewedAt: new Date(now.getTime() - 5 * 86400000).toISOString(),
          approvedBy: null,
        },
        {
          id: generateId('rev'),
          tenantId: tenant.id,
          profileId: profile.id,
          reviewerName: 'Priya Nair',
          starRating: 5,
          comment: 'Easy to locate on Maps and accurate opening hours. Would visit again.',
          sentiment: 'positive',
          flaggedSensitive: false,
          replyDraft: `Thank you for sharing your experience, Priya. We are glad you found our ${tenant.city || 'local'} location easily and appreciate your visit.`,
          replyStatus: 'published',
          repliedAt: new Date(now.getTime() - 7 * 86400000).toISOString(),
          reviewedAt: new Date(now.getTime() - 8 * 86400000).toISOString(),
          approvedBy: 'Owner Approved',
        }
      );
    }

    if (!state.photos.some((p) => p.tenantId === tenant.id)) {
      const categories: PhotoItem['category'][] = ['Exterior', 'Interior', 'Team', 'Services', 'Products'];
      categories.forEach((cat, idx) => {
        state.photos.push({
          id: generateId('pho'),
          tenantId: tenant.id,
          profileId: profile.id,
          category: cat,
          caption:
            idx < 2
              ? `${profile.displayName} — ${cat} daylight reference photo`
              : `Recommended: Upload authentic ${cat.toLowerCase()} photography for ${niche.category}`,
          status: idx < 2 ? 'verified' : 'recommended',
          uploadedAt: idx < 2 ? isoNow : null,
        });
      });
    }

    if (!state.competitors.some((c) => c.tenantId === tenant.id)) {
      const city = tenant.city || 'Metro';
      state.competitors.push(
        {
          id: generateId('cmp'),
          tenantId: tenant.id,
          profileId: profile.id,
          name: `${city} Central ${niche.subcategories[0] || niche.category}`,
          primaryCategory: profile.category,
          servicesCount: 11,
          rating: 4.6,
          reviewCount: 148,
          postsPerMonth: 6,
          lastObservedAt: isoNow,
          dataSource: 'Publicly listed profile metadata snapshot',
        },
        {
          id: generateId('cmp'),
          tenantId: tenant.id,
          profileId: profile.id,
          name: `CityCare ${niche.subcategories[1] || niche.category} Hub`,
          primaryCategory: profile.category,
          servicesCount: 8,
          rating: 4.4,
          reviewCount: 92,
          postsPerMonth: 3,
          lastObservedAt: isoNow,
          dataSource: 'Publicly listed profile metadata snapshot',
        }
      );
    }

    const usageRow = this.getOrCreateUsage(state, tenant.id);
    usageRow.keywordsTracked = state.keywords.filter((k) => k.tenantId === tenant.id).length;
  }

  public getEligibleLocationsForTenant(tenant: Tenant): EligibleLocation[] {
    const niche = this.state.niches.find((n) => n.id === tenant.nicheId) || this.state.niches[0];
    const primaryCat = niche.subcategories[0] || niche.category;
    const city = tenant.city || 'Bengaluru';
    const baseSlug = tenant.id.slice(-4).toUpperCase();
    return [
      {
        googleLocationId: `locations/${baseSlug}-PRIMARY-01`,
        displayName: `${tenant.name} — ${city} Main`,
        category: primaryCat,
        address: `Main Commercial Avenue, ${tenant.serviceArea || city}, ${city}`,
        phone: '+91 80 4100 2201',
        website: `https://${tenant.name.toLowerCase().replace(/[^a-z0-9]+/g, '')}.example`,
        verificationState: 'Verified',
      },
      {
        googleLocationId: `locations/${baseSlug}-BRANCH-02`,
        displayName: `${tenant.name} — North Annex`,
        category: primaryCat,
        address: `Sector 4 Business Plaza, ${city}`,
        phone: '+91 80 4100 2202',
        website: `https://${tenant.name.toLowerCase().replace(/[^a-z0-9]+/g, '')}.example/north`,
        verificationState: 'Verified',
      },
      {
        googleLocationId: `locations/${baseSlug}-BRANCH-03`,
        displayName: `${tenant.name} — South Studio`,
        category: primaryCat,
        address: `Ring Road Galleria, ${city}`,
        phone: '+91 80 4100 2203',
        website: `https://${tenant.name.toLowerCase().replace(/[^a-z0-9]+/g, '')}.example/south`,
        verificationState: 'Pending Verification',
      },
    ];
  }

  public getPerformanceSeries(profileId: string): PerformanceDay[] {
    // Deterministic metrics per profile; includes explicit nulls for directionRequests on oldest days to show unavailable metric disclosure
    let seed = 0;
    for (let i = 0; i < profileId.length; i++) seed += profileId.charCodeAt(i);
    const days: PerformanceDay[] = [];
    const now = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86400000);
      const label = d.toISOString().slice(5, 10);
      const wave = Math.round(Math.sin((i + seed) * 0.6) * 22);
      days.push({
        date: label,
        views: 210 + (seed % 50) + wave + (14 - i) * 6,
        searches: 120 + (seed % 35) + Math.round(wave * 0.6) + (14 - i) * 3,
        calls: 11 + ((seed + i) % 9),
        websiteClicks: 24 + ((seed + i * 2) % 15),
        directionRequests: i >= 12 ? null : 16 + ((seed + i * 3) % 11),
      });
    }
    return days;
  }
}

export const store = new StoreManager();
export function toSafeUser(user: StoredUser): SafeUser {
  const { passwordHash: _ignored, ...safe } = user;
  return safe;
}
