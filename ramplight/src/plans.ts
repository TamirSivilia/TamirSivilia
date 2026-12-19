export interface Plan {
  id: 'free' | 'freelancer' | 'agency' | 'studio';
  name: string;
  priceMonthly: number;
  priceYearly: number;
  clientSites: number;
  pagesPerScan: number;
  prospectsPerMonth: number;
  monitoring: ('off' | 'weekly' | 'daily')[];
  whiteLabel: boolean;
  tagline: string;
  features: string[];
}

export const PLANS: Record<Plan['id'], Plan> = {
  free: {
    id: 'free',
    name: 'Free',
    priceMonthly: 0,
    priceYearly: 0,
    clientSites: 1,
    pagesPerScan: 10,
    prospectsPerMonth: 3,
    monitoring: ['off'],
    whiteLabel: false,
    tagline: 'Try it on one client site',
    features: ['1 client site, 10 pages per scan', '3 prospect reports a month', 'Fix guidance for every issue', 'Accessibility statement drafts'],
  },
  freelancer: {
    id: 'freelancer',
    name: 'Freelancer',
    priceMonthly: 49,
    priceYearly: 490,
    clientSites: 5,
    pagesPerScan: 50,
    prospectsPerMonth: 20,
    monitoring: ['off', 'weekly'],
    whiteLabel: true,
    tagline: 'For freelancers with a handful of retainers',
    features: ['5 client sites, 50 pages per scan', '20 prospect reports a month', 'Weekly monitoring and regression alerts', 'Your logo and colours on client reports'],
  },
  agency: {
    id: 'agency',
    name: 'Agency',
    priceMonthly: 149,
    priceYearly: 1490,
    clientSites: 25,
    pagesPerScan: 200,
    prospectsPerMonth: 100,
    monitoring: ['off', 'weekly', 'daily'],
    whiteLabel: true,
    tagline: 'For studios selling accessibility retainers',
    features: ['25 client sites, 200 pages per scan', '100 prospect reports a month', 'Daily or weekly monitoring', 'White-label reports and statements', 'Dated evidence log per client'],
  },
  studio: {
    id: 'studio',
    name: 'Studio',
    priceMonthly: 349,
    priceYearly: 3490,
    clientSites: 75,
    pagesPerScan: 500,
    prospectsPerMonth: 300,
    monitoring: ['off', 'weekly', 'daily'],
    whiteLabel: true,
    tagline: 'For agencies with a large maintenance book',
    features: ['75 client sites, 500 pages per scan', '300 prospect reports a month', 'Everything in Agency', 'Priority scanning queue'],
  },
};

export const PAID_PLANS = ['freelancer', 'agency', 'studio'] as const;

export function planFor(user: { plan: string; plan_status: string } | null | undefined): Plan {
  if (!user) return PLANS.free;
  const plan = PLANS[user.plan as Plan['id']];
  if (!plan) return PLANS.free;
  // A lapsed subscription keeps read access but falls back to free limits.
  if (plan.id !== 'free' && !['active', 'trialing'].includes(user.plan_status)) return PLANS.free;
  return plan;
}

export function isPlanId(v: unknown): v is Plan['id'] {
  return typeof v === 'string' && v in PLANS;
}
