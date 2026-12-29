export const LEGAL_PAGES = [
  { slug: 'terms', path: '/terms', title: 'Terms of Service' },
  { slug: 'privacy', path: '/privacy', title: 'Privacy Policy' },
  { slug: 'refund-policy', path: '/refund-policy', title: 'Refund and Cancellation Policy' },
  { slug: 'shipping-policy', path: '/shipping-policy', title: 'Shipping and Delivery Policy' },
  { slug: 'contact', path: '/contact', title: 'Contact us' },
  { slug: 'about', path: '/about', title: 'About GranthanAI' },
] as const

export type LegalSlug = (typeof LEGAL_PAGES)[number]['slug']

export const SHORT_TITLES: Record<LegalSlug, string> = {
  terms: 'Terms',
  privacy: 'Privacy',
  'refund-policy': 'Refunds',
  'shipping-policy': 'Shipping',
  contact: 'Contact',
  about: 'About',
}
