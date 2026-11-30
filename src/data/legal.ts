/**
 * Details the legal pages depend on. Fill these in, have the pages reviewed,
 * then set `reviewed: true` to remove the draft notice from all three pages.
 */
export const legal = {
  /** Trading or legal name of the person or company running the site. null = not provided yet. */
  operator: null as string | null,
  /** Country whose law governs the Terms. null = not provided yet. */
  country: null as string | null,
  contactEmail: 'hello@utuberadar.com',
  /** Days after purchase in which an unused item can be refunded. Owner decision. */
  refundWindowDays: 14,
  lastUpdated: '2026-11-20',
  reviewed: false,
};

export const operatorName = () => legal.operator ?? 'the operator of Utube Radar';
