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
  if (/survey|opinion|poll|swagbucks|junkie/.test(t)) return { category: 'surveys', theme: 'violet' };
  if (/cash app|paypal|venmo|cash deposit|bank|gas card|money/.test(t)) return { category: 'cash', theme: 'emerald' };
  if (/mcdonald|starbucks|chick-fil-a|burger|kfc|food|dining|grocery|aldi|costco/.test(t)) return { category: 'food', theme: 'coral' };
  if (/sample|mystery box|freebie/.test(t)) return { category: 'samples', theme: 'mint' };
  if (/shein|nike|sephora|iphone|samsung|shopping|fashion/.test(t)) return { category: 'shopping', theme: 'violet' };
  if (/gift card|amazon|walmart|visa|target|ebay|xbox|google play|apple/.test(t)) return { category: 'gift-cards', theme: 'gold' };
  return { category: 'promotional', theme: 'blue' };
};

const extractAmountLabel = (name) => {
  const match = String(name || '').match(/\$[\d,]+(?:\.\d{1,2})?/);
  return match ? `Up to ${match[0]}` : 'Explore offer';
};

const getHighResFallbackImage = (title, category) => {
  const t = String(title || '').toLowerCase();
  if (/walmart/.test(t)) return '/assets/banner-images/Walmart Rewards $1,000.webp';
  if (/amazon/.test(t)) return '/assets/banner-images/Amazon $1,000 Gift Card.webp';
  if (/visa/.test(t)) return '/assets/banner-images/Visa Gift Card $1,000.webp';
  if (/paypal/.test(t)) return '/assets/offer-images/ad_20780_6ab6a15740858-ezgif.com-png-to-webp-converter.webp';
  if (/cash app|cash/.test(t) || category === 'cash') return '/assets/banner-images/Cash App $850.webp';
  if (category === 'surveys') return '/assets/offer-images/ad_14071_6aa03170291c8-ezgif.com-png-to-webp-converter.webp';
  return '/assets/banner-images/Amazon $1,000 Gift Card.webp';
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
  const added = [];
  const today = new Date().toISOString().slice(0, 10);

  for (const item of candidates) {
    nextId += 1;
    const { category, theme } = inferCategoryAndTheme(item.title);
    const amount = extractAmountLabel(item.title);
    const slugId = `abm-${nextId}`;

    let imageUrl = null;
    if (!dryRun && process.env.CLOUDINARY_CLOUD_NAME && process.env.GEMINI_API_KEY) {
      const imgData = await generateCardImageBase64(item.title, process.env.GEMINI_API_KEY);
      imageUrl = await uploadWebpToCloudinary(imgData, slugId);
    }
    if (!imageUrl) {
      imageUrl = getHighResFallbackImage(item.title, category);
    }

    const newOffer = {
      id: nextId,
      source: 'adbluemedia',
      title: item.title,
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
