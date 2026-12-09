import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const customOffersPath = path.join(rootDir, 'content', 'custom-offers.json');
const topicsPath = path.join(rootDir, 'content', 'topics.json');

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const limitArg = args.find((a) => a.startsWith('--limit='));
const maxNewOffers = Math.max(1, Math.min(5, Number(limitArg ? limitArg.split('=')[1] : process.env.ADBLUE_LIMIT || 2)));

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
  const match = String(name || '').match(/\$[\d,]+(?:\.\d{1,2})?/);
  return match ? `Up to ${match[0]}` : 'Explore offer';
};

const cleanOfferTitle = (rawTitle, category, amount) => {
  const raw = String(rawTitle || '').replace(/\s+/g, ' ').trim();
  const dollarMatch = raw.match(/\$[\d,]+(?:\.\d{1,2})?/);
  const amt = dollarMatch ? dollarMatch[0] : '';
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
  if (matchedBrand && amt) {
    return `${matchedBrand.label} ${amt} Reward`;
  }
  if (/free meal|meal/.test(lower)) {
    return amt ? `Free Meal ${amt} Reward` : 'Free Meal & Dining Reward';
  }

  let cleaned = raw
    .split(/\s+[-–—]\s+/)[0]
    .replace(/\b(see here if you have a chance|fill in your personal.*|complete short survey.*)\b/gi, '')
    .replace(/[?!.]+$/, '')
    .trim();

  if (cleaned.length > 42) {
    cleaned = `${cleaned.slice(0, 39).trim()}...`;
  }
  if (cleaned.length >= 8) return cleaned;
  const fallbackByCategory = {
    food: 'Dining & Grocery Reward',
    cash: 'Instant Cash Reward',
    surveys: 'Paid Opinion Reward',
    samples: 'Free Samples & Mystery Box',
    shopping: 'Shopping Gift Card Offer',
    'gift-cards': 'Digital Gift Card Offer',
  };
  return fallbackByCategory[category] || (amount && amount !== 'Explore offer' ? `${amount} USA Reward` : 'USA Featured Reward');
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

const pickDistinctImage = (candidates, usedImages) => {
  const unused = candidates.find((img) => !usedImages.has(img));
  const chosen = unused || candidates[usedImages.size % candidates.length];
  usedImages.add(chosen);
  return chosen;
};

const getHighResFallbackImage = (title, category, usedImages = new Set()) => {
  const t = String(title || '').toLowerCase();
  if (/walmart/.test(t)) return pickDistinctImage(['/assets/banner-images/Walmart Rewards $1,000.webp', '/assets/offer-images/Walmart $1,000.webp', '/assets/offer-images/Walmart_rewards_campaign_adverti_2K_20261007142642-ezgif.com-png-to-webp-converter.webp'], usedImages);
  if (/amazon/.test(t)) return pickDistinctImage(['/assets/banner-images/Amazon $1,000 Gift Card.webp', '/assets/banner-images/American Prizes — Amazon $1,000.webp', '/assets/offer-images/Get Amazon $1000 .webp'], usedImages);
  if (/visa/.test(t)) return pickDistinctImage(['/assets/banner-images/Visa Gift Card $1,000.webp', '/assets/offer-images/Ultra Gift Card 100$.webp'], usedImages);
  if (/paypal/.test(t)) return pickDistinctImage(['/assets/offer-images/ad_20780_6ab6a15740858-ezgif.com-png-to-webp-converter.webp', '/assets/banner-images/Cash App $850.webp'], usedImages);
  if (/mcdonald/.test(t)) return pickDistinctImage(['/assets/offer-images/$250 McDonald Rewards.webp', '/assets/offer-images/$250 McDonald Gift Card.webp'], usedImages);
  if (/costco/.test(t)) return pickDistinctImage(['/assets/offer-images/Costco $100.webp', '/assets/offer-images/Grocery_rewards_campaign_promoti_2K_20261007134842-ezgif.com-png-to-webp-converter.webp'], usedImages);
  const pool = CATEGORY_IMAGE_POOLS[category] || CATEGORY_IMAGE_POOLS.promotional;
  return pickDistinctImage(pool, usedImages);
};

const generateCardImageBase64 = async (offerTitle, apiKey) => {
  if (!apiKey || !offerTitle) return null;
  try {
    const prompt = `Ultra-sharp commercial advertising photography for a US consumer reward promotion "${offerTitle}", crisp modern studio lighting, sleek gift card or smartphone mockup on clean dark-navy and gold desk, editorial quality, no blurry text, 16:9`;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        instances: [{ prompt }],
        parameters: { sampleCount: 1, aspectRatio: '16:9' },
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const b64 = data.predictions?.[0]?.bytesBase64Encoded;
    return b64 ? { base64: b64, mimeType: data.predictions?.[0]?.mimeType || 'image/png' } : null;
  } catch {
    return null;
  }
};

const uploadWebpToCloudinary = async (imageObj, publicId) => {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret || !imageObj?.base64) return null;

  const timestamp = Math.floor(Date.now() / 1000);
  const folder = 'rewardharbor/offers';
  const format = 'webp';
  const transformation = 'c_limit,w_800,q_auto:good';
  const paramsToSign = `folder=${folder}&format=${format}&public_id=${publicId}&timestamp=${timestamp}&transformation=${transformation}${apiSecret}`;
  const signature = crypto.createHash('sha1').update(paramsToSign).digest('hex');

  const form = new FormData();
  form.append('file', `data:${imageObj.mimeType};base64,${imageObj.base64}`);
  form.append('api_key', apiKey);
  form.append('timestamp', String(timestamp));
  form.append('signature', signature);
  form.append('folder', folder);
  form.append('public_id', publicId);
  form.append('format', format);
  form.append('transformation', transformation);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`, {
    method: 'POST',
    body: form,
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data.secure_url || null;
};

const main = async () => {
  const userId = process.env.ADBLUE_USER_ID;
  const apiKey = process.env.ADBLUE_API_KEY;
  if (!userId || !apiKey) {
    console.log('ADBLUE_USER_ID or ADBLUE_API_KEY not set; skipping AdBlueMedia offer sync.');
    return;
  }

  const endpoint = `https://d3r33tlb373kwk.cloudfront.net/public/offers/feed.php?user_id=${encodeURIComponent(userId)}&api_key=${encodeURIComponent(apiKey)}&s1=rewardharbor&s2=organic`;

  let rawOffers;
  try {
    const res = await fetch(endpoint, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) {
      console.warn(`AdBlueMedia feed unavailable (${res.status}); skipping cleanly.`);
      return;
    }
    rawOffers = await res.json();
  } catch (err) {
    console.warn(`AdBlueMedia request failed (${err.message}); skipping cleanly.`);
    return;
  }

  const list = Array.isArray(rawOffers) ? rawOffers : Array.isArray(rawOffers?.offers) ? rawOffers.offers : [];
  if (!list.length) {
    console.log('AdBlueMedia returned 0 offers.');
    return;
  }

  const existing = fs.existsSync(customOffersPath)
    ? JSON.parse(fs.readFileSync(customOffersPath, 'utf8'))
    : [];
  const seenUrls = new Set(existing.map((o) => String(o.url || '').toLowerCase()));
  const seenTitles = new Set(existing.map((o) => String(o.title || '').toLowerCase()));

  const candidates = list
    .map((o) => ({
      title: String(o.anchor || o.name || o.title || '').trim(),
      url: String(o.url || '').trim(),
      image: o.network_icon && /^https?:\/\//i.test(o.network_icon) ? o.network_icon : null,
      payout: Number(o.payout || o.epc || 0),
    }))
    .filter((o) => o.title && o.url && !BLOCKED_WORDS.test(o.title))
    .filter((o) => !seenUrls.has(o.url.toLowerCase()) && !seenTitles.has(o.title.toLowerCase()))
    .slice(0, maxNewOffers);

  if (!candidates.length) {
    console.log('No new AdBlueMedia offers to add.');
    return;
  }

  const topics = fs.existsSync(topicsPath)
    ? JSON.parse(fs.readFileSync(topicsPath, 'utf8'))
    : [];

  let nextId = existing.reduce((max, o) => Math.max(max, Number(o.id) || 90000), 90000);
  const usedImages = new Set(existing.map((o) => o.imageUrl).filter(Boolean));
  const added = [];
  const today = new Date().toISOString().slice(0, 10);

  for (const item of candidates) {
    nextId += 1;
    const { category, theme } = inferCategoryAndTheme(item.title);
    const amount = extractAmountLabel(item.title);
    const shortTitle = cleanOfferTitle(item.title, category, amount);
    if (seenTitles.has(shortTitle.toLowerCase())) continue;
    seenTitles.add(shortTitle.toLowerCase());
    const slugId = `abm-${nextId}`;

    let imageUrl = null;
    if (!dryRun && process.env.CLOUDINARY_CLOUD_NAME && process.env.GEMINI_API_KEY) {
      const imgData = await generateCardImageBase64(shortTitle, process.env.GEMINI_API_KEY);
      imageUrl = await uploadWebpToCloudinary(imgData, slugId);
    }
    if (!imageUrl) {
      imageUrl = getHighResFallbackImage(item.title, category, usedImages);
    }

    const newOffer = {
      id: nextId,
      source: 'adbluemedia',
      title: shortTitle,
      url: item.url,
      imageUrl,
      category,
      amount,
      theme,
      region: 'US',
      featured: true,
      payout: item.payout,
      addedAt: today,
    };

    if (dryRun) {
      console.log(`[DRY RUN] Would add AdBlueMedia offer: "${newOffer.title}"`);
    } else {
      added.push(newOffer);
      topics.unshift({
        keyword: `${newOffer.title} USA Offer: How It Works, Eligibility & Review (2026)`,
        focusKeyword: newOffer.title,
        category,
        primaryOfferId: nextId,
        featuredOfferIds: [nextId],
        source: 'adbluemedia-feed',
        status: 'pending',
      });
      console.log(`Added AdBlueMedia offer: "${newOffer.title}"`);
    }
  }

  if (!dryRun && added.length) {
    const updatedOffers = [...added, ...existing];
    fs.writeFileSync(customOffersPath, JSON.stringify(updatedOffers, null, 2) + '\n', 'utf8');
    fs.writeFileSync(topicsPath, JSON.stringify(topics, null, 2) + '\n', 'utf8');
    console.log(`Saved ${added.length} AdBlueMedia offer(s) and queued SEO blog topics.`);
  }
};

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
