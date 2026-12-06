import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { allOffers } from '../src/data/offers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const topicsPath = path.join(rootDir, 'content', 'topics.json');

const RSS_FEEDS = [
  {
    name: 'Google News USA Gift Cards',
    url: 'https://news.google.com/rss/search?q=%22gift+card%22+rewards+OR+giveaway+USA&hl=en-US&gl=US&ceid=US:en',
    defaultCategory: 'gift-cards',
  },
  {
    name: 'Google News USA Paid Surveys & Cash Apps',
    url: 'https://news.google.com/rss/search?q=%22paid+surveys%22+OR+%22cash+rewards+app%22+USA&hl=en-US&gl=US&ceid=US:en',
    defaultCategory: 'surveys',
  },
  {
    name: 'Google News USA Free Samples & Deals',
    url: 'https://news.google.com/rss/search?q=%22free+samples%22+OR+%22fast+food+rewards%22+USA&hl=en-US&gl=US&ceid=US:en',
    defaultCategory: 'samples',
  },
];

const inferCategory = (text, fallback) => {
  const t = text.toLowerCase();
  if (/survey|opinion|poll/.test(t)) return 'surveys';
  if (/cash app|paypal|venmo|cashback|cash reward|gas/.test(t)) return 'cash';
  if (/mcdonald|starbucks|chick-fil-a|burger|kfc|food|dining/.test(t)) return 'food';
  if (/sample|mystery box|freebie/.test(t)) return 'samples';
  if (/shein|nike|sephora|shopping|fashion/.test(t)) return 'shopping';
  if (/gift card|amazon|walmart|visa|costco|target/.test(t)) return 'gift-cards';
  return fallback || 'promotional';
};

const extractRssTitles = (xml) => {
  const titles = [];
  const itemMatches = xml.matchAll(/<item>([\s\S]*?)<\/item>/gi);
  for (const match of itemMatches) {
    const titleMatch = match[1].match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
    if (!titleMatch) continue;
    // Strip trailing " - Publisher Name" from Google News titles
    const clean = titleMatch[1]
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+-\s+[^-]+$/, '')
      .trim();
    if (clean.length >= 20 && clean.length <= 95) titles.push(clean);
  }
  return titles;
};

const main = async () => {
  const existing = fs.existsSync(topicsPath)
    ? JSON.parse(fs.readFileSync(topicsPath, 'utf8'))
    : [];
  const seen = new Set(existing.map((t) => String(t.keyword || '').toLowerCase()));
  const newTopics = [];

  for (const feed of RSS_FEEDS) {
    try {
      const res = await fetch(feed.url, {
        headers: { 'User-Agent': 'RewardHarborTrendBot/1.0 (+https://rewardharbor-usa-offers.netlify.app)' },
      });
      if (!res.ok) {
        console.warn(`Feed skipped (${res.status}): ${feed.name}`);
        continue;
      }
      const xml = await res.text();
      const titles = extractRssTitles(xml).slice(0, 4);
      for (const rawTitle of titles) {
        const keyword = `${rawTitle}: USA Guide & Eligible Alternatives (2026)`;
        if (seen.has(keyword.toLowerCase())) continue;
        seen.add(keyword.toLowerCase());

        const category = inferCategory(rawTitle, feed.defaultCategory);
        const matchedOffers = allOffers
          .filter((o) => o.category === category && o.region !== 'UK')
          .slice(0, 4)
          .map((o) => o.id);

        newTopics.push({
          keyword,
          focusKeyword: rawTitle.slice(0, 55),
          category,
          featuredOfferIds: matchedOffers,
          source: 'usa-trends-rss',
          status: 'pending',
        });
      }
    } catch (err) {
      console.warn(`Failed to fetch ${feed.name}:`, err.message);
    }
  }

  if (newTopics.length) {
    const updated = [...existing, ...newTopics.slice(0, 10)];
    fs.writeFileSync(topicsPath, JSON.stringify(updated, null, 2) + '\n', 'utf8');
    console.log(`Added ${Math.min(10, newTopics.length)} trending USA topics to content/topics.json.`);
  } else {
    console.log('No new unique trend topics added.');
  }
};

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
