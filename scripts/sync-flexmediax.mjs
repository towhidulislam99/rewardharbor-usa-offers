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
const maxNewOffers = Math.max(1, Math.min(10, Number(limitArg ? limitArg.split('=')[1] : process.env.FLEXMEDIAX_LIMIT || 3)));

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

const generateCardImageBase64 = async (offerTitle, apiKey) => {
  if (!apiKey || !offerTitle) return null;
  try {
    const prompt = `Clean modern US promotional reward card graphic for "${offerTitle}", bright studio background, minimalist fintech aesthetic, high contrast, no clutter, 16:9`;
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
  const apiKey = process.env.FLEXMEDIAX_API_KEY;
  if (!apiKey) {
    console.log('FLEXMEDIAX_API_KEY not set; skipping FlexMediaX offer sync.');
    return;
  }

  const baseUrl = process.env.FLEXMEDIAX_API_URL || 'https://flexmediax.com/api/v1/offers';
  const endpoint = `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}api_key=${encodeURIComponent(apiKey)}&country=US`;

  let payload;
  try {
    const res = await fetch(endpoint, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) {
      console.warn(`FlexMediaX API unavailable (${res.status}): ${await res.text().catch(() => '')}`);
      console.warn('Skipping FlexMediaX sync cleanly so the rest of the auto-post pipeline continues.');
      return;
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      console.warn(`FlexMediaX API returned non-JSON (${contentType}); skipping sync cleanly.`);
      return;
    }
    payload = await res.json();
  } catch (err) {
    console.warn(`FlexMediaX API request failed (${err.message}); skipping sync cleanly.`);
    return;
  }
  const rawOffers = Array.isArray(payload?.offers) ? payload.offers : [];
  if (!rawOffers.length) {
    console.log('FlexMediaX returned 0 active US offers.');
    return;
  }

  const existing = fs.existsSync(customOffersPath)
    ? JSON.parse(fs.readFileSync(customOffersPath, 'utf8'))
    : [];
  const seenExternalIds = new Set(existing.map((o) => String(o.flexmediaxId || '')).filter(Boolean));
  const seenTitles = new Set(existing.map((o) => String(o.title || '').toLowerCase()));

  const candidates = rawOffers
    .filter((o) => o && o.name && o.url && !BLOCKED_WORDS.test(o.name))
    .filter((o) => !seenExternalIds.has(String(o.id)) && !seenTitles.has(String(o.name).toLowerCase()))
    .sort((a, b) => Number(b.payout || 0) - Number(a.payout || 0))
    .slice(0, maxNewOffers);

  if (!candidates.length) {
    console.log('No new FlexMediaX US offers to add.');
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
    const { category, theme } = inferCategoryAndTheme(item.name);
    const amount = extractAmountLabel(item.name);
    const slugId = `fmx-${item.id}`;

    let imageUrl = null;
    if (!dryRun && process.env.CLOUDINARY_CLOUD_NAME && process.env.GEMINI_API_KEY) {
      const imgData = await generateCardImageBase64(item.name, process.env.GEMINI_API_KEY);
      imageUrl = await uploadWebpToCloudinary(imgData, slugId);
    }

    const newOffer = {
      id: nextId,
      flexmediaxId: item.id,
      title: String(item.name).trim(),
      url: String(item.url).trim(),
      imageUrl,
      category,
      amount,
      theme,
      region: 'US',
      featured: true,
      payout: Number(item.payout || 0),
      addedAt: today,
    };

    if (dryRun) {
      console.log(`[DRY RUN] Would add FlexMediaX offer #${item.id}: "${newOffer.title}" ($${newOffer.payout})`);
    } else {
      added.push(newOffer);
      topics.unshift({
        keyword: `${newOffer.title} USA Offer: How It Works, Eligibility & Review (2026)`,
        focusKeyword: newOffer.title,
        category,
        primaryOfferId: nextId,
        featuredOfferIds: [nextId],
        source: 'flexmediax-api',
        status: 'pending',
      });
      console.log(`Added FlexMediaX offer #${item.id}: "${newOffer.title}"`);
    }
  }

  if (!dryRun && added.length) {
    const updatedOffers = [...added, ...existing];
    fs.writeFileSync(customOffersPath, JSON.stringify(updatedOffers, null, 2) + '\n', 'utf8');
    fs.writeFileSync(topicsPath, JSON.stringify(topics, null, 2) + '\n', 'utf8');
    console.log(`Saved ${added.length} FlexMediaX offer(s) and queued SEO blog topics.`);
  }
};

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
