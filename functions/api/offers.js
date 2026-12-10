const BLOCKED_WORDS = /\b(adult|dating|hookup|casino|betting|gambling|slots|poker|nsfw|18\+|escort|viagra)\b/i;

const inferCategoryAndTheme = (name) => {
  const t = String(name || '').toLowerCase();
  if (/mcdonald|starbucks|chick-fil-a|burger|kfc|food|meal|dining|grocery|aldi|costco|restaurant|pizza/.test(t)) return { category: 'food', theme: 'coral' };
  if (/cash app|paypal|venmo|cash deposit|bank|gas card|money/.test(t)) return { category: 'cash', theme: 'emerald' };
  if (/sample|mystery box|freebie/.test(t)) return { category: 'samples', theme: 'mint' };
  if (/shein|nike|sephora|iphone|samsung|shopping|fashion/.test(t)) return { category: 'shopping', theme: 'violet' };
  if (/gift card|amazon|walmart|visa|target|ebay|xbox|google play|apple/.test(t)) return { category: 'gift-cards', theme: 'gold' };
  if (/survey|opinion|poll|swagbucks|junkie|answers/.test(t)) return { category: 'surveys', theme: 'violet' };
  return { category: 'promotional', theme: 'blue' };
};

const extractAmountLabel = (name) => {
  const match = String(name || '').match(/(?:\$|£|€)[\d,]+(?:\.\d{1,2})?/);
  return match ? `Up to ${match[0]}` : 'Explore offer';
};

const cleanOfferTitle = (rawTitle, category, amount) => {
  const raw = String(rawTitle || '').replace(/\s+/g, ' ').trim();
  const amtMatch = raw.match(/(?:\$|£|€)[\d,]+(?:\.\d{1,2})?/);
  const amt = amtMatch ? amtMatch[0] : '';
  const lower = raw.toLowerCase();

  const brands = [
    { re: /amazon/, label: 'Amazon' },
    { re: /walmart/, label: 'Walmart' },
    { re: /visa/, label: 'Visa' },
    { re: /paypal/, label: 'PayPal' },
    { re: /cash\s*app/, label: 'Cash App' },
    { re: /mcdonald/, label: "McDonald's" },
    { re: /starbucks/, label: 'Starbucks' },
    { re: /costco/, label: 'Costco' },
    { re: /target/, label: 'Target' },
    { re: /ebay/, label: 'eBay' },
    { re: /xbox/, label: 'Xbox' },
    { re: /google\s*play/, label: 'Google Play' },
    { re: /apple/, label: 'Apple' },
  ];
  const matchedBrand = brands.find((b) => b.re.test(lower));
  if (matchedBrand && amt) return `${matchedBrand.label} ${amt} Reward`;
  if (/free meal|meal/.test(lower)) return amt ? `Free Meal ${amt} Reward` : 'Free Meal & Dining Reward';

  let cleaned = raw
    .split(/\s+[-–—]\s+/)[0]
    .replace(/\b(see here if you have a chance|fill in your personal.*|complete short survey.*)\b/gi, '')
    .replace(/[?!.]+$/, '')
    .trim();

  if (cleaned.length > 42) cleaned = `${cleaned.slice(0, 39).trim()}…`;
  if (cleaned.length >= 8) return cleaned;

  const fallbackByCategory = {
    food: 'Dining & Grocery Reward',
    cash: 'Instant Cash Reward',
    surveys: 'Paid Opinion Reward',
    samples: 'Free Samples & Mystery Box',
    shopping: 'Shopping Gift Card Offer',
    'gift-cards': 'Digital Gift Card Offer',
  };
  return fallbackByCategory[category] || (amount && amount !== 'Explore offer' ? `${amount} Reward` : 'Featured Local Reward');
};

const CATEGORY_IMAGE_POOLS = {
  food: [
    '/assets/offer-images/$250 McDonald Rewards.webp',
    '/assets/offer-images/Grocery_rewards_campaign_promoti_2K_20261007134842-ezgif.com-png-to-webp-converter.webp',
    '/assets/offer-images/Shopper_checking_grocery_gift_card_2K_20261007141316-ezgif.com-png-to-webp-converter.webp',
    '/assets/offer-images/Costco $100.webp',
  ],
  cash: [
    '/assets/banner-images/Cash App $850.webp',
    '/assets/offer-images/$1000 Cash Deposit.webp',
    '/assets/offer-images/Rewards US - Cash $750.webp',
    '/assets/offer-images/Auto Money Decoded.webp',
  ],
  surveys: [
    '/assets/offer-images/Consumer_using_smartphone_for_su_2K_20261007140129-ezgif.com-png-to-webp-converter.webp',
    '/assets/offer-images/Firefly_gpt-image_CreateapremiummodernpromotionaladvertisementforaU.S.-focusedsurveyandrewa173162-ezgif.com-png-to-webp-converter.webp',
    '/assets/offer-images/Adult_using_smartphone_for_rewards_2K_20261007142510-ezgif.com-png-to-webp-converter.webp',
  ],
  samples: [
    '/assets/offer-images/CreateapremiummodernpromotionalimageforaU.S.-focusedcampaigntitled--SUPERSAMPLES--.__-ezgif.com-png-to-webp-converter.webp',
    '/assets/offer-images/CreateapremiummodernpromotionaladvertisementforaU.S.-focusedcampaigntitled--PERKPANTRY-ezgif.com-png-to-webp-converter.webp',
  ],
  shopping: [
    '/assets/offer-images/Shopper_pushing_grocery_cart_2K_20261007140412-ezgif.com-png-to-webp-converter.webp',
    '/assets/offer-images/Shopper_checking_grocery_rewards_2K_20261007142149-ezgif.com-png-to-webp-converter.webp',
  ],
  'gift-cards': [
    '/assets/banner-images/Amazon $1,000 Gift Card.webp',
    '/assets/banner-images/Walmart Rewards $1,000.webp',
    '/assets/banner-images/Visa Gift Card $1,000.webp',
    '/assets/offer-images/Ultra Gift Card 100$.webp',
  ],
  promotional: [
    '/assets/offer-images/People_celebrating_sweepstakes_c_2K_20261007135247-ezgif.com-png-to-webp-converter.webp',
    '/assets/offer-images/Consumer_checking_rewards_eligib_2K_20261007143022-ezgif.com-png-to-webp-converter.webp',
    '/assets/offer-images/Firefly_gpt-image_CreateapremiummodernpromotionaladvertisementforaU.S.-focuseddigitalrewards173162-ezgif.com-png-to-webp-converter.webp',
  ],
};

const pickDistinctImage = (title, category, usedImages) => {
  const t = String(title || '').toLowerCase();
  let pool = CATEGORY_IMAGE_POOLS[category] || CATEGORY_IMAGE_POOLS.promotional;
  if (/walmart/.test(t)) pool = ['/assets/banner-images/Walmart Rewards $1,000.webp', '/assets/offer-images/Walmart $1,000.webp'];
  else if (/amazon/.test(t)) pool = ['/assets/banner-images/Amazon $1,000 Gift Card.webp', '/assets/banner-images/American Prizes — Amazon $1,000.webp'];
  else if (/visa/.test(t)) pool = ['/assets/banner-images/Visa Gift Card $1,000.webp', '/assets/offer-images/Ultra Gift Card 100$.webp'];
  else if (/paypal/.test(t)) pool = ['/assets/offer-images/ad_20780_6ab6a15740858-ezgif.com-png-to-webp-converter.webp', '/assets/banner-images/Cash App $850.webp'];
  else if (/mcdonald/.test(t)) pool = ['/assets/offer-images/$250 McDonald Rewards.webp', '/assets/offer-images/$250 McDonald Gift Card.webp'];

  const chosen = pool.find((img) => !usedImages.has(img)) || pool[usedImages.size % pool.length];
  usedImages.add(chosen);
  return chosen;
};

export async function onRequestGet(context) {
  const { request, env } = context;
  const country = String(request.cf?.country || 'US').toUpperCase();
  const userId = env.ADBLUE_USER_ID;
  const apiKey = env.ADBLUE_API_KEY;

  if (!userId || !apiKey) {
    return Response.json({ ok: false, country, offers: [], reason: 'not_configured' }, { status: 200 });
  }

  const cache = caches?.default;
  const cacheKey = new Request(`https://rewardharbor-geo-cache.internal/api/offers?country=${encodeURIComponent(country)}`);
  if (cache) {
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
  }

  const ip = request.headers.get('CF-Connecting-IP') || '';
  const userAgent = request.headers.get('User-Agent') || 'Mozilla/5.0';
  const params = new URLSearchParams({
    user_id: userId,
    api_key: apiKey,
    s1: 'rewardharbor',
    s2: `geo_${country}`,
  });
  if (ip) params.set('ip', ip);
  if (userAgent) params.set('user_agent', userAgent);

  try {
    const res = await fetch(`https://d3r33tlb373kwk.cloudfront.net/public/offers/feed.php?${params.toString()}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      return Response.json({ ok: false, country, offers: [], reason: `upstream_${res.status}` }, { status: 200 });
    }

    const raw = await res.json();
    const list = Array.isArray(raw) ? raw : Array.isArray(raw?.offers) ? raw.offers : [];

    const usedImages = new Set();
    const seenTitles = new Set();
    const offers = list
      .map((o) => ({
        rawTitle: String(o.anchor || o.name || o.title || '').trim(),
        url: String(o.url || '').trim(),
        payout: Number(o.payout || o.epc || 0),
        id: Number(o.id || o.offer_id || 0),
      }))
      .filter((o) => o.rawTitle && o.url && !BLOCKED_WORDS.test(o.rawTitle))
      .sort((a, b) => b.payout - a.payout)
      .reduce((acc, item, idx) => {
        if (acc.length >= 6) return acc;
        const { category, theme } = inferCategoryAndTheme(item.rawTitle);
        const amount = extractAmountLabel(item.rawTitle);
        const title = cleanOfferTitle(item.rawTitle, category, amount);
        if (seenTitles.has(title.toLowerCase())) return acc;
        seenTitles.add(title.toLowerCase());
        const image = pickDistinctImage(item.rawTitle, category, usedImages);
        acc.push({
          id: item.id || 95000 + idx,
          title,
          url: item.url,
          image,
          category,
          amount,
          theme,
          region: country,
          terms: 'Offer terms apply',
          isLiveGeo: true,
        });
        return acc;
      }, []);

    const response = Response.json(
      { ok: true, country, offers },
      {
        status: 200,
        headers: {
          'Cache-Control': 'public, max-age=600',
          'Vary': 'CF-IPCountry',
        },
      }
    );
    if (cache && offers.length) {
      context.waitUntil(cache.put(cacheKey, response.clone()));
    }
    return response;
  } catch {
    return Response.json({ ok: false, country, offers: [], reason: 'fetch_error' }, { status: 200 });
  }
}
