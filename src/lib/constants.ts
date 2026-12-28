import type {
  CollegeVerificationConfig,
  ItemCondition,
  ListingDraft,
  ListingType,
} from '@/src/types';

export const DEFAULT_CATEGORIES: string[] = [
  'Calculators',
  'Lab coats and aprons',
  'Electronics',
  'Furniture',
  'Mini-fridges and microwaves',
  'Books and stationery',
  'Hostel essentials',
  'Other campus essentials',
];

export const DEFAULT_APPROVED_DOMAINS: string[] = [
  'iitb.ac.in',
  'iitd.ac.in',
  'iitm.ac.in',
  'nitt.edu',
  'bits-pilani.ac.in',
  'du.ac.in',
  'vit.ac.in',
];

export const DEFAULT_COLLEGE_CONFIGS: CollegeVerificationConfig[] = [
  { collegeName: 'IIT Bombay', emailDomain: 'iitb.ac.in', requireManualReview: true },
  { collegeName: 'IIT Delhi', emailDomain: 'iitd.ac.in', requireManualReview: true },
  { collegeName: 'NIT Trichy', emailDomain: 'nitt.edu', requireManualReview: true },
  { collegeName: 'BITS Pilani', emailDomain: 'bits-pilani.ac.in', requireManualReview: true },
];

export const YEAR_OF_STUDY_OPTIONS = [
  '1st Year',
  '2nd Year',
  '3rd Year',
  '4th Year',
  '5th Year',
  'Postgraduate',
  'PhD Scholar',
];

export const CONDITION_LABELS: Record<ItemCondition, string> = {
  new: 'New',
  like_new: 'Like new',
  good: 'Good',
  fair: 'Fair',
};

export const LISTING_TYPE_LABELS: Record<ListingType, string> = {
  sale: 'Buy',
  rent: 'Rent',
  exchange: 'Exchange',
};

export const CATEGORY_IMAGES: Record<string, string> = {
  Calculators: '/src/assets/images/prod_calculator_1798042878118.jpg',
  'Lab coats and aprons': '/src/assets/images/prod_lab_coat_1798042878931.jpg',
  Electronics: '/src/assets/images/prod_electronics_1798042877844.jpg',
  Furniture: '/src/assets/images/prod_furniture_1798042879233.jpg',
  'Books and stationery': '/src/assets/images/prod_books_1798042879659.jpg',
};

export const HERO_IMAGE_PATH = '/src/assets/images/hero_campus_essentials_1798042879280.jpg';

export const REPORT_REASONS = [
  'Misleading description',
  'Prohibited item',
  'Suspected scam or fraud',
  'Wrong price or category',
  'Already sold / spam',
  'Other',
];

export const STARTER_CATALOG_DRAFTS: ListingDraft[] = [
  {
    title: 'Casio fx-991EX ClassWiz Scientific Calculator',
    description:
      'Barely used for two semesters of engineering mathematics. All keys crisp, solar panel working, includes original hard slide cover. Ideal for mid-sems and end-sems.',
    category: 'Calculators',
    listingType: 'sale',
    price: 850,
    rentalUnit: '',
    securityDeposit: 0,
    availableFrom: '',
    availableTo: '',
    exchangeDesired: '',
    condition: 'like_new',
    images: ['/src/assets/images/prod_calculator_1798042878118.jpg'],
    collegeName: 'IIT Bombay',
  },
  {
    title: 'Cotton Lab Coat (Size M) with Safety Goggles',
    description:
      'Freshly laundered heavy-duty white cotton lab coat with chest pocket and clear anti-fog lab goggles. Available to rent for chemistry or biology lab terms.',
    category: 'Lab coats and aprons',
    listingType: 'rent',
    price: 120,
    rentalUnit: 'month',
    securityDeposit: 300,
    availableFrom: '2026-12-23',
    availableTo: '2027-05-30',
    exchangeDesired: '',
    condition: 'good',
    images: ['/src/assets/images/prod_lab_coat_1798042878931.jpg'],
    collegeName: 'NIT Trichy',
  },
  {
    title: 'Wireless ANC Headphones & Aluminum Laptop Stand',
    description:
      'Quiet over-ear headphones with 30-hour battery life bundled with a foldable aluminum laptop riser. Looking to exchange for a good mechanical keyboard or desk monitor.',
    category: 'Electronics',
    listingType: 'exchange',
    price: 0,
    rentalUnit: '',
    securityDeposit: 0,
    availableFrom: '',
    availableTo: '',
    exchangeDesired: 'Compact mechanical keyboard or 24-inch HDMI monitor',
    condition: 'like_new',
    images: ['/src/assets/images/prod_electronics_1798042877844.jpg'],
    collegeName: 'BITS Pilani',
  },
  {
    title: 'Ergonomic Sage Study Chair & White Desk Lamp',
    description:
      'Comfortable padded fabric chair with birch legs paired with an adjustable LED reading lamp. Graduating this semester — pickup from hostel block C.',
    category: 'Furniture',
    listingType: 'sale',
    price: 2900,
    rentalUnit: '',
    securityDeposit: 0,
    availableFrom: '',
    availableTo: '',
    exchangeDesired: '',
    condition: 'good',
    images: ['/src/assets/images/prod_furniture_1798042879233.jpg'],
    collegeName: 'IIT Delhi',
  },
  {
    title: 'First-Year Humanities & Writing Textbook Bundle',
    description:
      'Set of five hardcover reference books plus an unused dot-grid study notebook and matte green pen. Clean pages with minimal pencil notes.',
    category: 'Books and stationery',
    listingType: 'rent',
    price: 250,
    rentalUnit: 'month',
    securityDeposit: 500,
    availableFrom: '2026-12-23',
    availableTo: '2027-06-15',
    exchangeDesired: '',
    condition: 'like_new',
    images: ['/src/assets/images/prod_books_1798042879659.jpg'],
    collegeName: 'Delhi University',
  },
  {
    title: 'Compact 45L Hostel Mini-Fridge',
    description:
      'Energy-efficient silent single-door mini refrigerator suitable for dorm rooms. Keeps beverages and snacks chilled without disturbing roommates.',
    category: 'Mini-fridges and microwaves',
    listingType: 'sale',
    price: 4800,
    rentalUnit: '',
    securityDeposit: 0,
    availableFrom: '',
    availableTo: '',
    exchangeDesired: '',
    condition: 'good',
    images: [],
    collegeName: 'VIT Vellore',
  },
];

export const VALIDATION_LIMITS = {
  TITLE_MIN: 3,
  TITLE_MAX: 120,
  DESC_MIN: 10,
  DESC_MAX: 2000,
  NAME_MIN: 2,
  NAME_MAX: 80,
  COLLEGE_MIN: 2,
  COLLEGE_MAX: 120,
  MESSAGE_MAX: 1200,
  IMAGE_MAX_COUNT: 5,
  IMAGE_MAX_BYTES: 5 * 1024 * 1024,
  ALLOWED_IMAGE_TYPES: ['image/jpeg', 'image/png', 'image/webp'],
};

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function getEmailDomain(email: string): string {
  const parts = email.trim().toLowerCase().split('@');
  return parts.length === 2 ? parts[1] : '';
}

export function isDomainRecognized(domain: string, approvedDomains: string[]): boolean {
  const normalized = domain.trim().toLowerCase();
  if (!normalized) return false;
  return approvedDomains.some((rule) => {
    const clean = rule.trim().toLowerCase().replace(/^\./, '');
    return normalized === clean || normalized.endsWith(`.${clean}`);
  });
}

export function isSafeImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/src/assets/images/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function formatRelativeDate(date?: Date | null): string {
  if (!date) return 'Just now';
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function datesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
