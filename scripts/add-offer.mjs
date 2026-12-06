import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const customOffersPath = path.join(rootDir, 'content', 'custom-offers.json');
const topicsPath = path.join(rootDir, 'content', 'topics.json');

const getArg = (name) => {
  const prefix = `--${name}=`;
  const match = process.argv.slice(2).find((a) => a.startsWith(prefix));
  return match ? match.slice(prefix.length) : '';
};

const title = getArg('title').trim();
const url = getArg('url').trim();
const imageUrl = getArg('image').trim();
const category = getArg('category').trim() || 'gift-cards';
const amount = getArg('amount').trim() || 'Explore offer';
const theme = getArg('theme').trim() || 'gold';
const featured = getArg('featured') !== 'false';

if (!title || !url) {
  console.error('Usage: node scripts/add-offer.mjs --title="Target $500 Gift Card" --url="https://..." --image="https://pub-xxx.r2.dev/img.webp" --category="gift-cards" --amount="Up to $500"');
  process.exit(1);
}

const existing = fs.existsSync(customOffersPath)
  ? JSON.parse(fs.readFileSync(customOffersPath, 'utf8'))
  : [];

const nextId = existing.reduce((max, o) => Math.max(max, Number(o.id) || 90000), 90000) + 1;
const newOffer = {
  id: nextId,
  title,
  url,
  imageUrl: imageUrl || null,
  category,
  amount,
  theme,
  region: 'US',
  featured,
  addedAt: new Date().toISOString().slice(0, 10),
};

existing.unshift(newOffer);
fs.writeFileSync(customOffersPath, JSON.stringify(existing, null, 2) + '\n', 'utf8');
console.log(`Added custom offer #${nextId}: "${title}"`);

// Queue a 3,000-word SEO blog topic at the top of topics.json
const topics = fs.existsSync(topicsPath)
  ? JSON.parse(fs.readFileSync(topicsPath, 'utf8'))
  : [];

topics.unshift({
  keyword: `${title} USA Offer: How It Works, Eligibility & Review (2026)`,
  focusKeyword: title,
  category,
  primaryOfferId: nextId,
  featuredOfferIds: [nextId],
  source: 'custom-offer',
  status: 'pending',
});
fs.writeFileSync(topicsPath, JSON.stringify(topics, null, 2) + '\n', 'utf8');
console.log(`Queued SEO blog topic for "${title}" at the top of content/topics.json.`);

execSync('npm run build', { cwd: rootDir, stdio: 'inherit' });
