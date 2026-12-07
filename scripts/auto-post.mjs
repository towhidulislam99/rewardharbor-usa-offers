import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { SITE_CONFIG } from '../src/config/site.js';
import { allOffers, popularOffers, categoryMeta } from '../src/data/offers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const topicsPath = path.join(rootDir, 'content', 'topics.json');
const postsDir = path.join(rootDir, 'content', 'posts');

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const syncOnly = args.includes('--sync-topics');
const countArg = args.find((a) => a.startsWith('--count='));
const targetCount = Math.max(
  1,
  Math.min(25, Number(countArg ? countArg.split('=')[1] : process.env.POST_COUNT || 5))
);

const slugify = (text) =>
  String(text)
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 75);

/**
 * Ensures every US offer (starting with popularOffers, then remaining allOffers)
 * is queued in content/topics.json after any manually added user topics.
 */
const syncOfferTopics = (existingTopics) => {
  const seenOfferIds = new Set();
  const seenKeywords = new Set();
  for (const t of existingTopics) {
    seenKeywords.add(String(t.keyword || '').toLowerCase());
    if (Array.isArray(t.featuredOfferIds)) {
      t.featuredOfferIds.forEach((id) => seenOfferIds.add(id));
    }
    if (t.primaryOfferId) seenOfferIds.add(t.primaryOfferId);
  }

  const orderedOffers = [
    ...popularOffers,
    ...allOffers.filter((o) => !popularOffers.some((p) => p.id === o.id)),
  ].filter((o) => o.region !== 'UK');

  const added = [];
  for (const offer of orderedOffers) {
    if (seenOfferIds.has(offer.id)) continue;
    const keyword = `${offer.title} USA Offer: How It Works, Eligibility & Review (2026)`;
    if (seenKeywords.has(keyword.toLowerCase())) continue;

    const relatedIds = allOffers
      .filter((o) => o.category === offer.category && o.id !== offer.id && o.region !== 'UK')
      .slice(0, 3)
      .map((o) => o.id);

    added.push({
      keyword,
      focusKeyword: offer.title,
      category: offer.category,
      primaryOfferId: offer.id,
      featuredOfferIds: [offer.id, ...relatedIds],
      source: 'auto-offer',
      status: 'pending',
    });
    seenOfferIds.add(offer.id);
    seenKeywords.add(keyword.toLowerCase());
  }

  return [...existingTopics, ...added];
};

const buildPrompt = (topic, matchedOffers) => {
  const focusKeyword = topic.focusKeyword || topic.keyword;
  const offerList = matchedOffers
    .map((o) => `- ID ${o.id}: ${o.title} (${o.amount}) | Category: ${o.category}`)
    .join('\n');

  return `You are an expert SEO content writer and native American copywriter who writes for U.S.-based blogs and WordPress sites. Your writing sounds 100% human — natural, conversational, emotionally engaging, and impossible to detect as AI-generated.

TARGET KEYWORD / TOPIC: ${topic.keyword}
FOCUS KEYWORD: ${focusKeyword}
CATEGORY: ${topic.category}
VERIFIED OFFERS TO REFERENCE NATURALLY:
${offerList}

TASK: Write a complete, SEO-optimized, RankMath-friendly blog article of approximately 3,000 words on the above keyword, following Google's latest 2026 ranking guidelines (Helpful Content System, E-E-A-T, and Search Generative Experience readiness).

=== WRITING STYLE RULES ===
- Write like a real American writer talking to a friend — warm, relatable, emotional, and conversational tone.
- Use natural sentence rhythm: mix short punchy sentences with longer flowing ones. Avoid robotic, repetitive sentence structures.
- Use contractions (it's, you'll, don't, that's) exactly like real humans do.
- Add personal-sounding touches: rhetorical questions, light humor, relatable analogies, and real-life scenarios.
- Avoid generic AI phrases like "in today's fast-paced world," "in conclusion," "it's important to note," "delve into," "moreover," "furthermore," "unlock the power of."
- Vary paragraph length — some 1-2 sentences, some 4-5 sentences.
- Do NOT sound like a listicle robot. Write like a knowledgeable person sharing genuine advice.
- Add subtle emotional hooks — curiosity, urgency, empathy, and reassurance — the way top-performing American blogs (like NerdWallet, Healthline, or The Spruce style) write.
- Be honest and transparent about advertiser terms: explain that third-party advertisers fund these rewards and require completing sponsor deals or surveys, and never claim guaranteed instant payouts without verification.

=== SEO / RANKMATH ON-PAGE REQUIREMENTS ===
- SEO Title: 50-60 characters, includes the focus keyword near the beginning, emotionally compelling/click-worthy.
- Meta Description: 150-160 characters, includes focus keyword, written to boost CTR with a clear benefit + curiosity hook.
- URL Slug: short, keyword-focused, no stop words.
- Focus keyword must appear in: SEO title, Meta description, first 10% of content (intro), at least one H2 heading, URL slug, image alt text, and naturally throughout the body.
- FOCUS KEYWORD DENSITY (MANDATORY): Total word count target ~3,000 words. Focus keyword (exact match + close natural variations) must appear 25 to 40 times across the full article (0.9% - 1.5% density), distributed evenly across intro, H2s, body sections, and conclusion.
- Use proper heading hierarchy: multiple H2 sections (6-8 rich sections) with H3 subsections under relevant H2s.
- Add 2-3 relevant LSI/secondary keywords naturally throughout.
- Include an FAQ section at the end (4-5 questions) formatted for Featured Snippet and People Also Ask (40-60 words direct answer each).
- Keep average sentence length under 20 words and Grade 7-8 readability.
- Use **bold** markdown around important phrases inside paragraphs/lists for skimmability.

Return ONLY valid JSON (no markdown fences) matching this exact schema:
{
  "title": "50-60 char SEO title with focus keyword",
  "description": "150-160 char meta description with focus keyword",
  "slug": "short-keyword-slug",
  "focusKeyword": "${focusKeyword}",
  "keywords": "focus keyword, secondary keyword 1, secondary keyword 2, secondary keyword 3",
  "readTime": "12 min read",
  "keyTakeaways": ["takeaway 1", "takeaway 2", "takeaway 3", "takeaway 4"],
  "sections": [
    {
      "heading": "H2 heading (include focus keyword in at least one H2)",
      "paragraphs": ["Hook & conversational paragraphs using **bold** for key phrases..."],
      "subsections": [
        {
          "heading": "H3 subheading",
          "paragraphs": ["Detailed helpful paragraphs..."],
          "list": ["optional bullet 1", "optional bullet 2"]
        }
      ],
      "list": ["optional section bullet 1"],
      "ctaOfferId": ${matchedOffers[0]?.id || 'null'}
    }
  ],
  "faqs": [
    { "question": "Question 1?", "answer": "Direct 40-60 word answer." },
    { "question": "Question 2?", "answer": "Direct 40-60 word answer." },
    { "question": "Question 3?", "answer": "Direct 40-60 word answer." },
    { "question": "Question 4?", "answer": "Direct 40-60 word answer." }
  ],
  "keywordDensityReport": {
    "wordCount": 3000,
    "keywordCount": 32,
    "densityPercent": "1.07%"
  },
  "imagePrompts": [
    { "prompt": "Detailed photographic prompt 1", "alt": "Descriptive alt text with focus keyword" },
    { "prompt": "Detailed photographic prompt 2", "alt": "Descriptive alt text with focus keyword" }
  ]
}`;
};

const parseJsonSafely = (raw) => {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .replace(/,\s*([}\]])/g, '$1');
  return JSON.parse(cleaned);
};

const callGemini = async (prompt, apiKey) => {
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.75,
        maxOutputTokens: 8192,
        responseMimeType: 'application/json',
      },
    }),
  });
  if (!res.ok) throw new Error(`Gemini API error ${res.status}: ${await res.text()}`);
  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Empty response from Gemini API');
  return parseJsonSafely(text);
};

const callOpenAI = async (prompt, apiKey) => {
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.75,
      max_tokens: 6000,
      response_format: { type: 'json_object' },
      messages: [{ role: 'user', content: prompt }],
    }),
  });
  if (!res.ok) throw new Error(`OpenAI API error ${res.status}: ${await res.text()}`);
  const data = await res.json();
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error('Empty response from OpenAI API');
  return JSON.parse(text);
};

const generateArticleContent = async (topic, matchedOffers) => {
  const geminiKey = process.env.GEMINI_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;
  const prompt = buildPrompt(topic, matchedOffers);

  if (dryRun) {
    return {
      title: `${topic.focusKeyword || topic.keyword}`.slice(0, 60),
      description: `Learn how ${topic.focusKeyword || topic.keyword} works for eligible US residents, including real requirements and tips.`,
      slug: slugify(topic.focusKeyword || topic.keyword),
      keywords: `${topic.focusKeyword || topic.keyword}, USA reward offers, ${topic.category} rewards`,
      readTime: '12 min read',
      keyTakeaways: [
        'Available to eligible US residents aged 18 and older.',
        'Advertiser terms and sponsor deal requirements apply.',
      ],
      sections: [
        {
          heading: `How ${topic.focusKeyword || topic.keyword} Works`,
          paragraphs: [
            `Dry-run preview for **${topic.keyword}**. Set GEMINI_API_KEY or OPENAI_API_KEY to generate the full ~3,000-word RankMath-optimized guide.`,
          ],
          ctaOfferId: matchedOffers[0]?.id || null,
        },
      ],
      faqs: [
        {
          question: 'Who is eligible for these offers?',
          answer: 'Eligibility varies by advertiser, typically requiring US residency and age 18+.',
        },
      ],
    };
  }

  if (geminiKey) {
    let lastErr;
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        return await callGemini(prompt, geminiKey);
      } catch (err) {
        lastErr = err;
        console.warn(`Gemini attempt ${attempt} failed (${err.message}), retrying...`);
      }
    }
    throw lastErr;
  }
  if (openaiKey) return callOpenAI(prompt, openaiKey);

  throw new Error('Missing API key: set GEMINI_API_KEY or OPENAI_API_KEY (or pass --dry-run to test).');
};

const generateImageBase64 = async (imagePrompt, apiKey) => {
  if (!apiKey || !imagePrompt) return null;
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        instances: [{ prompt: imagePrompt }],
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
  const folder = 'rewardharbor';
  const format = 'webp';
  const transformation = 'c_limit,w_1200,q_auto:good';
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
  if (!res.ok) {
    console.warn(`Cloudinary upload skipped (${res.status}): ${await res.text()}`);
    return null;
  }
  const data = await res.json();
  return data.secure_url || null;
};

const pingIndexNow = async (newUrls) => {
  const key = process.env.INDEXNOW_KEY;
  if (!key || !newUrls.length) return;
  try {
    const host = new URL(SITE_CONFIG.url).host;
    const res = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        host,
        key,
        keyLocation: `${SITE_CONFIG.url}/${key}.txt`,
        urlList: newUrls,
      }),
    });
    console.log(`IndexNow ping status: ${res.status}`);
  } catch (err) {
    console.warn('IndexNow ping skipped:', err.message);
  }
};

const main = async () => {
  fs.mkdirSync(postsDir, { recursive: true });
  const existingTopics = fs.existsSync(topicsPath)
    ? JSON.parse(fs.readFileSync(topicsPath, 'utf8'))
    : [];

  const topics = syncOfferTopics(existingTopics);
  if (topics.length !== existingTopics.length) {
    fs.writeFileSync(topicsPath, JSON.stringify(topics, null, 2) + '\n', 'utf8');
    console.log(`Synced topics.json: ${topics.length - existingTopics.length} new offer topics queued (total: ${topics.length}).`);
  }

  if (syncOnly) return;

  const pending = topics.filter((t) => t.status !== 'published');
  if (!pending.length) {
    console.log('No pending topics in content/topics.json. Add new keywords to topics.json to continue.');
    return;
  }

  const batch = pending.slice(0, targetCount);
  const today = new Date().toISOString().slice(0, 10);
  const createdUrls = [];

  console.log(`Starting AI auto-post (${dryRun ? 'DRY RUN' : 'LIVE'}) for ${batch.length} topic(s)...`);

  for (const topic of batch) {
    const fallbackSlug = slugify(topic.focusKeyword || topic.keyword);
    const matchedOffers = (topic.featuredOfferIds || [])
      .map((id) => allOffers.find((o) => o.id === id))
      .filter(Boolean);

    const fallbackOffers = matchedOffers.length
      ? matchedOffers
      : allOffers.filter((o) => o.category === topic.category && o.region !== 'UK').slice(0, 4);

    let generated;
    try {
      generated = await generateArticleContent(topic, fallbackOffers);
    } catch (err) {
      console.warn(`Skipping topic "${topic.keyword}" after error: ${err.message}`);
      continue;
    }
    const slug = slugify(generated.slug || fallbackSlug);
    const outPath = path.join(postsDir, `${slug}.json`);

    if (fs.existsSync(outPath)) {
      console.log(`Skipping existing post: ${slug}`);
      topic.status = 'published';
      continue;
    }

    let heroImage =
      fallbackOffers.find((o) => o.image)?.image ||
      SITE_CONFIG.defaultOgImage;

    if (!dryRun && process.env.CLOUDINARY_CLOUD_NAME && process.env.GEMINI_API_KEY) {
      const imgPrompt = generated.imagePrompts?.[0]?.prompt || `${topic.focusKeyword || topic.keyword}, modern American lifestyle, clean editorial photography, bright natural lighting`;
      const imgData = await generateImageBase64(imgPrompt, process.env.GEMINI_API_KEY);
      const cloudinaryUrl = await uploadWebpToCloudinary(imgData, slug);
      if (cloudinaryUrl) {
        heroImage = cloudinaryUrl;
        console.log(`Uploaded compressed WebP to Cloudinary: ${cloudinaryUrl}`);
      }
    }

    const postDoc = {
      slug,
      title: generated.title,
      description: generated.description,
      focusKeyword: generated.focusKeyword || topic.focusKeyword || topic.keyword,
      keywords: generated.keywords,
      category: categoryMeta[topic.category] ? topic.category : 'promotional',
      publishedAt: today,
      updatedAt: today,
      readTime: generated.readTime || '12 min read',
      author: 'RewardHarbor Editorial',
      heroImage,
      featuredOfferIds: fallbackOffers.map((o) => o.id),
      keyTakeaways: generated.keyTakeaways || [],
      sections: generated.sections || [],
      faqs: generated.faqs || [],
      keywordDensityReport: generated.keywordDensityReport || null,
      imagePrompts: generated.imagePrompts || [],
    };

    if (dryRun) {
      console.log(`[DRY RUN] Would create: content/posts/${slug}.json — "${postDoc.title}"`);
    } else {
      fs.writeFileSync(outPath, JSON.stringify(postDoc, null, 2) + '\n', 'utf8');
      topic.status = 'published';
      topic.publishedAt = today;
      topic.slug = slug;
      createdUrls.push(`${SITE_CONFIG.url}/blog/${slug}/`);
      console.log(`Published: content/posts/${slug}.json`);
    }
  }

  if (!dryRun && createdUrls.length) {
    fs.writeFileSync(topicsPath, JSON.stringify(topics, null, 2) + '\n', 'utf8');
    console.log('Rebuilding site & updating sitemap.xml / rss.xml...');
    execSync('npm run build', { cwd: rootDir, stdio: 'inherit' });
    await pingIndexNow(createdUrls);
  }

  console.log('Auto-post run finished.');
};

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
