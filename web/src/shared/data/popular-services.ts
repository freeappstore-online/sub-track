import type { BillingCycle, Currency, SubscriptionCategory } from '../types/models';

export interface PopularService {
  slug: string;
  name: string;
  category: SubscriptionCategory;
  overlapGroup?: string;
  typicalPrice: number;
  currency: Currency;
  billingCycle: BillingCycle;
  cancelUrl?: string;
}

export const POPULAR_SERVICES: PopularService[] = [
  { slug: 'netflix', name: 'Netflix', category: 'streaming', overlapGroup: 'video-streaming', typicalPrice: 18.99, currency: 'AUD', billingCycle: 'monthly', cancelUrl: 'https://www.netflix.com/cancelplan' },
  { slug: 'stan', name: 'Stan', category: 'streaming', overlapGroup: 'video-streaming', typicalPrice: 17.0, currency: 'AUD', billingCycle: 'monthly', cancelUrl: 'https://www.stan.com.au/my-account' },
  { slug: 'binge', name: 'Binge', category: 'streaming', overlapGroup: 'video-streaming', typicalPrice: 19.0, currency: 'AUD', billingCycle: 'monthly', cancelUrl: 'https://binge.com.au/account' },
  { slug: 'kayo', name: 'Kayo Sports', category: 'streaming', overlapGroup: 'sports-streaming', typicalPrice: 25.0, currency: 'AUD', billingCycle: 'monthly', cancelUrl: 'https://kayosports.com.au/my-account' },
  { slug: 'disney-plus', name: 'Disney+', category: 'streaming', overlapGroup: 'video-streaming', typicalPrice: 15.99, currency: 'AUD', billingCycle: 'monthly', cancelUrl: 'https://www.disneyplus.com/account' },
  { slug: 'amazon-prime', name: 'Amazon Prime', category: 'streaming', overlapGroup: 'video-streaming', typicalPrice: 9.99, currency: 'AUD', billingCycle: 'monthly', cancelUrl: 'https://www.amazon.com.au/mc' },
  { slug: 'apple-tv', name: 'Apple TV+', category: 'streaming', overlapGroup: 'video-streaming', typicalPrice: 12.99, currency: 'AUD', billingCycle: 'monthly', cancelUrl: 'https://tv.apple.com' },
  { slug: 'paramount-plus', name: 'Paramount+', category: 'streaming', overlapGroup: 'video-streaming', typicalPrice: 10.99, currency: 'AUD', billingCycle: 'monthly', cancelUrl: 'https://www.paramountplus.com/account/' },
  { slug: 'youtube-premium', name: 'YouTube Premium', category: 'streaming', overlapGroup: 'video-streaming', typicalPrice: 16.99, currency: 'AUD', billingCycle: 'monthly', cancelUrl: 'https://www.youtube.com/paid_memberships' },
  { slug: 'spotify', name: 'Spotify', category: 'music', overlapGroup: 'music-streaming', typicalPrice: 13.99, currency: 'AUD', billingCycle: 'monthly', cancelUrl: 'https://www.spotify.com/account/' },
  { slug: 'apple-music', name: 'Apple Music', category: 'music', overlapGroup: 'music-streaming', typicalPrice: 12.99, currency: 'AUD', billingCycle: 'monthly', cancelUrl: 'https://music.apple.com' },
  { slug: 'audible', name: 'Audible', category: 'music', overlapGroup: 'audiobooks', typicalPrice: 16.45, currency: 'AUD', billingCycle: 'monthly', cancelUrl: 'https://www.audible.com.au/account' },
  { slug: 'icloud-plus', name: 'iCloud+', category: 'software', overlapGroup: 'cloud-storage', typicalPrice: 4.49, currency: 'AUD', billingCycle: 'monthly' },
  { slug: 'google-one', name: 'Google One', category: 'software', overlapGroup: 'cloud-storage', typicalPrice: 3.49, currency: 'AUD', billingCycle: 'monthly', cancelUrl: 'https://one.google.com/settings' },
  { slug: 'dropbox', name: 'Dropbox Plus', category: 'software', overlapGroup: 'cloud-storage', typicalPrice: 18.69, currency: 'AUD', billingCycle: 'monthly', cancelUrl: 'https://www.dropbox.com/account/plan' },
  { slug: 'microsoft-365', name: 'Microsoft 365', category: 'software', overlapGroup: 'office-suite', typicalPrice: 159.0, currency: 'AUD', billingCycle: 'yearly', cancelUrl: 'https://account.microsoft.com/services' },
  { slug: 'adobe-cc', name: 'Adobe Creative Cloud', category: 'software', overlapGroup: 'design-suite', typicalPrice: 87.99, currency: 'AUD', billingCycle: 'monthly', cancelUrl: 'https://account.adobe.com/plans' },
  { slug: 'canva-pro', name: 'Canva Pro', category: 'software', overlapGroup: 'design-suite', typicalPrice: 19.99, currency: 'AUD', billingCycle: 'monthly', cancelUrl: 'https://www.canva.com/settings/billing-and-teams' },
  { slug: 'figma', name: 'Figma Professional', category: 'software', overlapGroup: 'design-suite', typicalPrice: 15.0, currency: 'USD', billingCycle: 'monthly', cancelUrl: 'https://www.figma.com/settings' },
  { slug: 'chatgpt-plus', name: 'ChatGPT Plus', category: 'software', overlapGroup: 'ai-assistants', typicalPrice: 20.0, currency: 'USD', billingCycle: 'monthly', cancelUrl: 'https://chatgpt.com/#settings/Subscription' },
  { slug: 'claude-pro', name: 'Claude Pro', category: 'software', overlapGroup: 'ai-assistants', typicalPrice: 20.0, currency: 'USD', billingCycle: 'monthly', cancelUrl: 'https://claude.ai/settings/billing' },
  { slug: 'github-copilot', name: 'GitHub Copilot', category: 'software', overlapGroup: 'ai-assistants', typicalPrice: 10.0, currency: 'USD', billingCycle: 'monthly', cancelUrl: 'https://github.com/settings/copilot' },
  { slug: '1password', name: '1Password', category: 'software', overlapGroup: 'security-vpn', typicalPrice: 35.88, currency: 'USD', billingCycle: 'yearly', cancelUrl: 'https://my.1password.com/profile' },
  { slug: 'nordvpn', name: 'NordVPN', category: 'software', overlapGroup: 'security-vpn', typicalPrice: 119.0, currency: 'AUD', billingCycle: 'yearly', cancelUrl: 'https://my.nordaccount.com' },
  { slug: 'ps-plus', name: 'PlayStation Plus', category: 'software', overlapGroup: 'gaming-pass', typicalPrice: 95.95, currency: 'AUD', billingCycle: 'yearly' },
  { slug: 'xbox-game-pass', name: 'Xbox Game Pass', category: 'software', overlapGroup: 'gaming-pass', typicalPrice: 19.95, currency: 'AUD', billingCycle: 'monthly' },
  { slug: 'smh-age', name: 'SMH / The Age Digital', category: 'news', overlapGroup: 'news-digital', typicalPrice: 24.0, currency: 'AUD', billingCycle: 'monthly' },
  { slug: 'afr', name: 'Australian Financial Review', category: 'news', overlapGroup: 'news-digital', typicalPrice: 59.0, currency: 'AUD', billingCycle: 'monthly' },
  { slug: 'nytimes', name: 'New York Times', category: 'news', overlapGroup: 'news-digital', typicalPrice: 8.0, currency: 'USD', billingCycle: 'monthly' },
  { slug: 'anytime-fitness', name: 'Anytime Fitness', category: 'fitness', overlapGroup: 'gym-membership', typicalPrice: 44.0, currency: 'AUD', billingCycle: 'fortnightly' },
  { slug: 'classpass', name: 'ClassPass', category: 'fitness', overlapGroup: 'gym-membership', typicalPrice: 79.0, currency: 'AUD', billingCycle: 'monthly' },
  { slug: 'strava', name: 'Strava', category: 'fitness', overlapGroup: 'fitness-app', typicalPrice: 99.99, currency: 'AUD', billingCycle: 'yearly' },
  { slug: 'telstra-mobile', name: 'Telstra Mobile / NBN', category: 'utilities', overlapGroup: 'telecom', typicalPrice: 65.0, currency: 'AUD', billingCycle: 'monthly' },
  { slug: 'optus-mobile', name: 'Optus Mobile / NBN', category: 'utilities', overlapGroup: 'telecom', typicalPrice: 55.0, currency: 'AUD', billingCycle: 'monthly' },
  { slug: 'bupa-health', name: 'Bupa Health Insurance', category: 'insurance', overlapGroup: 'health-insurance', typicalPrice: 145.0, currency: 'AUD', billingCycle: 'monthly' },
  { slug: 'medibank', name: 'Medibank Private', category: 'insurance', overlapGroup: 'health-insurance', typicalPrice: 140.0, currency: 'AUD', billingCycle: 'monthly' },
  { slug: 'nrma-insurance', name: 'NRMA Insurance', category: 'insurance', overlapGroup: 'general-insurance', typicalPrice: 110.0, currency: 'AUD', billingCycle: 'monthly' },
];

export const CATEGORY_LABELS: Record<SubscriptionCategory, string> = {
  streaming: 'Streaming',
  music: 'Music & Audio',
  software: 'Software & Cloud',
  news: 'News & Media',
  fitness: 'Fitness',
  utilities: 'Utilities & Telco',
  insurance: 'Insurance',
  other: 'Other',
};

export const CATEGORY_LIST: SubscriptionCategory[] = [
  'streaming',
  'music',
  'software',
  'news',
  'fitness',
  'utilities',
  'insurance',
  'other',
];
