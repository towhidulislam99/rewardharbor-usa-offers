import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_CONFIG } from '../src/config/site.js';
import { allOffers, categoryMeta } from '../src/data/offers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const publicDir = path.join(rootDir, 'public');
const postsDir = path.join(rootDir, 'content', 'posts');

const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (ch) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[ch])
  );

const formatRichText = (value) =>
  esc(value).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

const ensureDir = (dir) => fs.mkdirSync(dir, { recursive: true });

const readCssHref = () => {
  const indexHtmlPath = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexHtmlPath)) return '/src/styles.css';
  const html = fs.readFileSync(indexHtmlPath, 'utf8');
  const match = html.match(/href="(\/assets\/[^"]+\.css)"/i);
  return match ? match[1] : '/src/styles.css';
};

const loadPosts = () => {
  if (!fs.existsSync(postsDir)) return [];
  const files = fs.readdirSync(postsDir).filter((f) => f.endsWith('.json'));
  return files
    .map((file) => {
      const fullPath = path.join(postsDir, file);
      const stat = fs.statSync(fullPath);
      const data = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
      return { ...data, _mtimeMs: stat.mtimeMs };
    })
    .sort((a, b) => {
      const dateCmp = String(b.updatedAt || b.publishedAt).localeCompare(String(a.updatedAt || a.publishedAt));
      return dateCmp !== 0 ? dateCmp : b._mtimeMs - a._mtimeMs;
    });
};

const adsterraScriptSnippet = () => `
  <script>
    (function () {
      var nativeSlots = document.querySelectorAll('.ad-slot[data-ad-provider="adsterra-native"]');
      nativeSlots.forEach(function (slot) {
        var key = slot.getAttribute('data-ad-key');
        var src = slot.getAttribute('data-ad-src');
        var s = document.createElement('script');
        s.async = true;
        s.setAttribute('data-cfasync', 'false');
        s.src = src;
        s.onload = function () {
          slot.setAttribute('data-ad-state', 'loaded');
          setTimeout(function () {
            var c = document.getElementById('container-' + key);
            if (!c || c.children.length === 0) slot.setAttribute('data-ad-state', 'empty');
          }, 4000);
        };
        s.onerror = function () { slot.setAttribute('data-ad-state', 'error'); };
        slot.appendChild(s);
      });

      var slots = document.querySelectorAll('.ad-slot[data-ad-provider="adsterra"]');
      var queue = Promise.resolve();
      slots.forEach(function (slot) {
        queue = queue.then(function () {
          return new Promise(function (resolve) {
            var key = slot.getAttribute('data-ad-key');
            var width = Number(slot.getAttribute('data-ad-width'));
            var height = Number(slot.getAttribute('data-ad-height'));
            var customSrc = slot.getAttribute('data-ad-src');
            var s = document.createElement('script');
            window.atOptions = { key: key, format: 'iframe', height: height, width: width, params: {} };
            s.async = false;
            s.setAttribute('data-cfasync', 'false');
            s.src = customSrc || '${SITE_CONFIG.adsterra.scriptHost}/' + encodeURIComponent(key) + '/invoke.js';
            s.onload = function () {
              slot.setAttribute('data-ad-state', 'loaded');
              setTimeout(function () {
                var c = slot.querySelector('.ad-content');
                var hasAd = Boolean(c && c.querySelector('iframe, ins, img, a'));
                if (!hasAd) slot.setAttribute('data-ad-state', 'empty');
              }, 3500);
              resolve();
            };
            s.onerror = function () {
              slot.setAttribute('data-ad-state', 'error');
              resolve();
            };
            slot.querySelector('.ad-content').appendChild(s);
          });
        });
      });
    })();
  </script>`;

const renderAdSlot = (placement, label, { key, width, height, src = '' }) => `
  <div class="ad-slot ad-slot-${placement}" data-ad-slot="${placement}" data-ad-provider="adsterra" data-ad-key="${key}" data-ad-width="${width}" data-ad-height="${height}"${src ? ` data-ad-src="${esc(src)}"` : ''} aria-label="${esc(label)}">
    <span class="ad-label">Advertisement</span>
    <div class="ad-content" aria-label="${esc(label)}"></div>
  </div>`;

const renderNativeAdSlot = (placement, label, { key, src }) => `
  <div class="ad-slot ad-slot-native ad-slot-${placement}" data-ad-slot="${placement}" data-ad-provider="adsterra-native" data-ad-key="${esc(key)}" data-ad-src="${esc(src)}" aria-label="${esc(label)}">
    <span class="ad-label">Advertisement</span>
    <div class="ad-content" style="width:100%;display:block;"><div id="container-${esc(key)}"></div></div>
  </div>`;

const renderHeader = () => `
  <div class="notice-bar"><span class="notice-dot"></span> Verified USA Reward Directory · Updated December 2026</div>
  <header class="site-header">
    <a class="brand" href="/" aria-label="RewardHarbor home">
      <svg class="brand-emblem" width="38" height="38" viewBox="0 0 38 38" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="rh-navy" x1="0" y1="0" x2="38" y2="38" gradientUnits="userSpaceOnUse"><stop stop-color="#0b1533"/><stop offset="1" stop-color="#172b5e"/></linearGradient>
          <linearGradient id="rh-lux-gold" x1="6" y1="6" x2="32" y2="32" gradientUnits="userSpaceOnUse"><stop stop-color="#fef08a"/><stop offset="0.45" stop-color="#f59e0b"/><stop offset="1" stop-color="#b45309"/></linearGradient>
        </defs>
        <rect x="1" y="1" width="36" height="36" rx="11" fill="url(#rh-navy)" stroke="url(#rh-lux-gold)" stroke-width="1.5"/>
        <path d="M11 25.5V15.5C11 12.1 13.7 9.5 17 9.5H21C24.3 9.5 27 12.1 27 15.5V25.5" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round"/>
        <path d="M12.5 26.5H25.5M14.5 23H23.5" stroke="url(#rh-lux-gold)" stroke-width="2" stroke-linecap="round"/>
        <circle cx="16.5" cy="16" r="2.2" fill="url(#rh-lux-gold)"/>
        <circle cx="22.2" cy="17.2" r="1.7" fill="#10b981"/>
      </svg>
      <span class="brand-name">Reward<span>Harbor</span></span>
    </a>
    <nav class="desktop-nav" aria-label="Primary navigation">
      <a href="/">Home</a>
      <a href="/#popular">Popular offers</a>
      <a href="/offers/gift-cards/">Gift Cards</a>
      <a href="/offers/cash/">Cash Rewards</a>
      <a href="/offers/surveys/">Surveys</a>
      <a href="/blog/">Guides &amp; Blog</a>
    </nav>
    <a class="header-cta" href="/#offers">Browse all offers <span aria-hidden="true">↗</span></a>
  </header>
  <nav class="mobile-quick-nav" aria-label="Mobile quick navigation">
    <a href="/">Home</a>
    <a href="/#popular">Popular</a>
    <a href="/offers/gift-cards/">Gift Cards</a>
    <a href="/offers/cash/">Cash Rewards</a>
    <a href="/offers/surveys/">Surveys</a>
    <a href="/blog/">Guides &amp; Blog</a>
  </nav>`;

const renderFooter = () => `
  <footer class="site-footer enterprise-footer">
    <div class="footer-grid">
      <div class="footer-col-brand">
        <a class="brand footer-brand-light" href="/"><svg class="brand-emblem" width="38" height="38" viewBox="0 0 38 38" fill="none" aria-hidden="true"><rect x="1" y="1" width="36" height="36" rx="11" fill="#111f46" stroke="#f59e0b" stroke-width="1.5"/><path d="M11 25.5V15.5C11 12.1 13.7 9.5 17 9.5H21C24.3 9.5 27 12.1 27 15.5V25.5" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round"/><path d="M12.5 26.5H25.5M14.5 23H23.5" stroke="#fbbf24" stroke-width="2" stroke-linecap="round"/><circle cx="16.5" cy="16" r="2.2" fill="#fbbf24"/><circle cx="22.2" cy="17.2" r="1.7" fill="#10b981"/></svg><span class="brand-name">Reward<span>Harbor</span></span></a>
        <p>An independent USA directory helping consumers compare gift card, cash reward, paid survey, and sample opportunities with upfront terms.</p>
        <span class="footer-region-pill">🇺🇸 Designed for Eligible US Participants (18+)</span>
      </div>
      <div class="footer-col">
        <h4>Offer Categories</h4>
        <a href="/offers/gift-cards/">USA Gift Card Offers</a>
        <a href="/offers/cash/">Cash App &amp; PayPal Rewards</a>
        <a href="/offers/surveys/">Paid Survey Platforms</a>
        <a href="/offers/food/">Food &amp; Dining Rewards</a>
        <a href="/offers/shopping/">Shopping &amp; Retail</a>
        <a href="/offers/samples/">Free Samples</a>
      </div>
      <div class="footer-col">
        <h4>USA Reward Guides</h4>
        <a href="/blog/">All Guides &amp; Reviews</a>
        <a href="/blog/how-to-get-amazon-gift-card-offers-usa-2026/">Amazon $1,000 Offers Guide</a>
        <a href="/blog/cash-app-reward-offers-usa-legit-guide/">Cash App $750–$850 Breakdown</a>
        <a href="/blog/best-usa-paid-survey-sites-2026/">Top USA Paid Surveys 2026</a>
      </div>
      <div class="footer-col">
        <h4>Company &amp; Trust</h4>
        <a href="/about/">About RewardHarbor</a>
        <a href="/editorial-policy/">Editorial Review Policy</a>
        <a href="/contact/">Contact &amp; Support</a>
        <a href="/#faq">Help &amp; FAQs</a>
        <a href="/#terms">Terms of Use</a>
        <a href="/#privacy">Privacy Policy</a>
        <a href="/#advertiser-disclosure">Advertiser Disclosure</a>
        <a href="/sitemap.html">Site Map</a>
      </div>
    </div>
    <div class="footer-bottom">
      <span>© 2026 RewardHarbor. Independent offer directory. Not affiliated with or endorsed by Amazon, Walmart, Cash App, or PayPal.</span>
    </div>
  </footer>`;

const renderStaticOfferCard = (item) => {
  const meta = categoryMeta[item.category] || categoryMeta.promotional;
  return `
  <article class="static-offer-card">
    ${item.image ? `<img src="${esc(item.image)}" alt="${esc(item.title)} — ${esc(meta.label)} (USA)" loading="lazy" decoding="async" />` : ''}
    <div class="static-offer-body">
      <span class="hub-tag">${esc(meta.label)} · ${esc(item.amount)}</span>
      <h3>${esc(item.title)}</h3>
      <div class="static-offer-meta">✓ US Verified · ${esc(item.terms)}</div>
      <a class="static-offer-cta" href="${esc(item.url)}" target="_blank" rel="sponsored nofollow noopener">Check Eligibility <span>↗</span></a>
    </div>
  </article>`;
};

const renderPageShell = ({ title, description, keywords, canonicalPath, ogImage, schemaGraph, cssHref, bodyHtml }) => {
  const canonicalUrl = `${SITE_CONFIG.url}${canonicalPath}`;
  const fullOgImage = ogImage?.startsWith('http') ? ogImage : `${SITE_CONFIG.url}${ogImage || SITE_CONFIG.defaultOgImage}`;
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="${SITE_CONFIG.themeColor}" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="canonical" href="${esc(canonicalUrl)}" />
    <link rel="sitemap" type="application/xml" href="/sitemap.xml" />
    <link rel="alternate" type="application/rss+xml" title="RewardHarbor USA Offer Guides" href="/rss.xml" />
    <meta name="robots" content="index, follow, max-image-preview:large" />
    <meta name="description" content="${esc(description)}" />
    ${keywords ? `<meta name="keywords" content="${esc(keywords)}" />` : ''}
    <meta property="og:title" content="${esc(title)}" />
    <meta property="og:description" content="${esc(description)}" />
    <meta property="og:type" content="article" />
    <meta property="og:url" content="${esc(canonicalUrl)}" />
    <meta property="og:site_name" content="${SITE_CONFIG.name}" />
    <meta property="og:locale" content="${SITE_CONFIG.ogLocale}" />
    <meta property="og:image" content="${esc(fullOgImage)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${esc(title)}" />
    <meta name="twitter:description" content="${esc(description)}" />
    <meta name="twitter:image" content="${esc(fullOgImage)}" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" />
    <link rel="stylesheet" href="${esc(cssHref)}" />
    <title>${esc(title)}</title>
    <script async src="https://www.googletagmanager.com/gtag/js?id=G-HYFQGLXQZP"></script>
    <script>
      window.dataLayer = window.dataLayer || [];
      function gtag(){dataLayer.push(arguments);}
      gtag('js', new Date());
      gtag('config', 'G-HYFQGLXQZP', { anonymize_ip: true });
    </script>
    <script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': schemaGraph })}</script>
  </head>
  <body>
    <div class="site-shell">
      ${renderHeader()}
      <main class="seo-page-main">
        ${bodyHtml}
      </main>
      ${renderFooter()}
    </div>
    ${adsterraScriptSnippet()}
  </body>
</html>`;
};

const main = () => {
  const cssHref = readCssHref();
  const posts = loadPosts();
  const today = new Date().toISOString().slice(0, 10);
  const sitemapUrls = [
    { loc: `${SITE_CONFIG.url}/`, lastmod: today, priority: '1.0', changefreq: 'daily' },
    { loc: `${SITE_CONFIG.url}/blog/`, lastmod: today, priority: '0.9', changefreq: 'daily' },
    { loc: `${SITE_CONFIG.url}/about/`, lastmod: today, priority: '0.6', changefreq: 'monthly' },
    { loc: `${SITE_CONFIG.url}/editorial-policy/`, lastmod: today, priority: '0.6', changefreq: 'monthly' },
    { loc: `${SITE_CONFIG.url}/contact/`, lastmod: today, priority: '0.5', changefreq: 'monthly' },
    { loc: `${SITE_CONFIG.url}/sitemap.html`, lastmod: today, priority: '0.5', changefreq: 'weekly' },
  ];

  const catPillsHtml = `
    <div class="cat-pill-row" aria-label="Browse offer categories">
      <a class="cat-pill active" href="/blog/">All Guides</a>
      ${Object.entries(categoryMeta)
        .map(([slug, m]) => `<a class="cat-pill" href="/offers/${slug}/">${esc(m.icon)} ${esc(m.label)}</a>`)
        .join('')}
    </div>`;

  // 1. Build Premium Horizontal Editorial Feed /blog/index.html
  const blogDir = path.join(distDir, 'blog');
  ensureDir(blogDir);
  const renderHorizontalPostCard = (p, isLatest = false) => `
    <article class="blog-featured-card">
      <div class="blog-featured-media">
        <img src="${esc(p.heroImage || SITE_CONFIG.defaultOgImage)}" alt="${esc(p.title)}" loading="${isLatest ? 'eager' : 'lazy'}" onerror="this.onerror=null;this.src='/assets/banner-images/Cash App $850.webp';" />
      </div>
      <div class="blog-featured-copy">
        <span class="hub-tag">${isLatest ? 'Latest Guide · ' : ''}${esc(categoryMeta[p.category]?.label || 'GUIDE')}</span>
        <h2><a href="/blog/${esc(p.slug)}/">${esc(p.title)}</a></h2>
        <p>${esc(p.description)}</p>
        <div class="blog-meta-line">
          <span>Updated ${esc(p.updatedAt || p.publishedAt)}</span>
          <span>·</span>
          <span>${esc(p.readTime || '5 min read')}</span>
          <span>·</span>
          <span>USA Eligibility Focus</span>
        </div>
        <a class="blog-read-link" href="/blog/${esc(p.slug)}/">Read Full Breakdown <span>→</span></a>
      </div>
    </article>`;

  const [leadPost, ...otherPosts] = posts;
  const featuredLeadHtml = leadPost ? renderHorizontalPostCard(leadPost, true) : '';
  const blogFeedHtml = otherPosts.map((p) => renderHorizontalPostCard(p, false)).join('');

  const blogIndexHtml = renderPageShell({
    title: 'USA Reward Guides, Offer Reviews & Eligibility Tips | RewardHarbor',
    description: 'Read practical guides on USA gift card offers, Cash App rewards, paid survey sites, and advertiser eligibility rules.',
    keywords: 'USA reward guides, gift card offer reviews, Cash App rewards guide, paid surveys USA',
    canonicalPath: '/blog/',
    cssHref,
    schemaGraph: [
      {
        '@type': 'Blog',
        name: 'RewardHarbor USA Reward Guides',
        url: `${SITE_CONFIG.url}/blog/`,
        description: 'Practical guides and eligibility breakdowns for USA reward and promotional offers.',
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_CONFIG.url}/` },
          { '@type': 'ListItem', position: 2, name: 'Guides & Blog', item: `${SITE_CONFIG.url}/blog/` },
        ],
      },
    ],
    bodyHtml: `
      <nav class="seo-breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a> <span>/</span> <span>Guides &amp; Blog</span></nav>
      <section class="seo-hero">
        <div class="eyebrow muted"><span class="eyebrow-icon">✦</span> RewardHarbor Editorial</div>
        <h1>USA Reward Guides &amp; Offer Breakdowns</h1>
        <p>Clear, fact-checked guides explaining how gift card promotions, Cash App rewards, and US survey panels work before you participate.</p>
      </section>
      ${catPillsHtml}
      ${featuredLeadHtml}
      ${renderAdSlot('top-banner', 'Adsterra top banner · 728×90', SITE_CONFIG.adsterra.topBanner)}
      ${renderAdSlot('mobile-banner', 'Adsterra mobile banner · 320×50', SITE_CONFIG.adsterra.mobileBanner)}
      <div class="blog-feed-list">${blogFeedHtml}</div>
    `,
  });
  fs.writeFileSync(path.join(blogDir, 'index.html'), blogIndexHtml, 'utf8');

  // 2. Build Premium /blog/<slug>/index.html
  for (const post of posts) {
    const postDir = path.join(blogDir, post.slug);
    ensureDir(postDir);
    const canonicalPath = `/blog/${post.slug}/`;
    sitemapUrls.push({
      loc: `${SITE_CONFIG.url}${canonicalPath}`,
      lastmod: post.updatedAt || post.publishedAt || today,
      priority: '0.8',
      changefreq: 'weekly',
    });

    const featuredOffers = (post.featuredOfferIds || [])
      .map((id) => allOffers.find((o) => o.id === id))
      .filter(Boolean);

    const topQuickOffersHtml = featuredOffers.slice(0, 2).length
      ? `
      <div class="top-offer-callout">
        <div class="top-offer-callout-head">
          <strong>Top Eligible USA Offers for This Guide</strong>
          <span class="verified-pill">✓ US Verified · Free to Browse</span>
        </div>
        ${featuredOffers
          .slice(0, 2)
          .map(
            (o) => `
          <div class="top-offer-row">
            <div>
              <h4>${esc(o.title)}</h4>
              <span>${esc(o.amount)} · ${esc(o.terms)} · USA residents 18+</span>
            </div>
            <a class="static-offer-cta" href="${esc(o.url)}" target="_blank" rel="sponsored nofollow noopener">Check Eligibility <span>↗</span></a>
          </div>`
          )
          .join('')}
      </div>`
      : '';

    const tocHtml = post.sections?.length
      ? `<nav class="toc-box" aria-label="In this guide">
           <strong>In This Guide</strong>
           <ol>${post.sections
             .map((sec, idx) => `<li><a href="#sec-${idx + 1}">${esc(sec.heading)}</a></li>`)
             .join('')}</ol>
         </nav>`
      : '';

    const sectionsHtml = (post.sections || [])
      .map((sec, idx) => {
        const inlineOfferId = sec.ctaOfferId || (idx === 1 ? featuredOffers[0]?.id : null);
        const inlineOffer = inlineOfferId ? allOffers.find((o) => o.id === inlineOfferId) : null;
        const inlineCtaHtml = inlineOffer
          ? `<div class="inline-offer-cta-box">
               <div>
                 <span class="verified-pill">✓ Verified USA Offer · ${esc(inlineOffer.amount)}</span>
                 <strong>${esc(inlineOffer.title)}</strong>
                 <p>${esc(inlineOffer.terms)} · Open to eligible US residents (18+)</p>
               </div>
               <a class="blog-read-link" href="${esc(inlineOffer.url)}" target="_blank" rel="sponsored nofollow noopener">Claim / Check Eligibility <span>↗</span></a>
             </div>`
          : '';
        const inlineAdHtml = idx === 0
          ? `${renderAdSlot('top-banner', 'Adsterra in-article banner · 728×90', SITE_CONFIG.adsterra.topBanner)}${renderAdSlot('mobile-banner', 'Adsterra mobile banner · 320×50', SITE_CONFIG.adsterra.mobileBanner)}`
          : '';
        const subsectionsHtml = (sec.subsections || [])
          .map(
            (sub) => `
          <h3>${esc(sub.heading)}</h3>
          ${(sub.paragraphs || []).map((p) => `<p>${formatRichText(p)}</p>`).join('')}
          ${sub.list?.length ? `<ul>${sub.list.map((li) => `<li>${formatRichText(li)}</li>`).join('')}</ul>` : ''}`
          )
          .join('');
        return `
        <h2 id="sec-${idx + 1}">${esc(sec.heading)}</h2>
        ${(sec.paragraphs || []).map((p) => `<p>${formatRichText(p)}</p>`).join('')}
        ${sec.list?.length ? `<ul>${sec.list.map((li) => `<li>${formatRichText(li)}</li>`).join('')}</ul>` : ''}
        ${subsectionsHtml}
        ${inlineCtaHtml}
        ${inlineAdHtml}`;
      })
      .join('');

    const faqsHtml = post.faqs?.length
      ? `<h2>Frequently Asked Questions</h2>
         <div class="faq-list">${post.faqs
           .map((f) => `<details open><summary>${esc(f.question)}</summary><p>${esc(f.answer)}</p></details>`)
           .join('')}</div>`
      : '';

    const schemaGraph = [
      {
        '@type': 'Article',
        headline: post.title,
        description: post.description,
        datePublished: post.publishedAt,
        dateModified: post.updatedAt || post.publishedAt,
        author: { '@type': 'Organization', name: post.author || 'RewardHarbor Editorial' },
        publisher: { '@type': 'Organization', name: 'RewardHarbor' },
        mainEntityOfPage: `${SITE_CONFIG.url}${canonicalPath}`,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_CONFIG.url}/` },
          { '@type': 'ListItem', position: 2, name: 'Guides & Blog', item: `${SITE_CONFIG.url}/blog/` },
          { '@type': 'ListItem', position: 3, name: post.title, item: `${SITE_CONFIG.url}${canonicalPath}` },
        ],
      },
    ];
    if (post.faqs?.length) {
      schemaGraph.push({
        '@type': 'FAQPage',
        mainEntity: post.faqs.map((f) => ({
          '@type': 'Question',
          name: f.question,
          acceptedAnswer: { '@type': 'Answer', text: f.answer },
        })),
      });
    }

    const relatedPosts = posts
      .filter((p) => p.slug !== post.slug)
      .sort((a, b) => (a.category === post.category ? -1 : 1) - (b.category === post.category ? -1 : 1))
      .slice(0, 3);
    const relatedPostsHtml = relatedPosts.length
      ? `<section class="related-guides-box" aria-label="Related USA guides" style="margin-top:28px;">
           <h2>Related USA Reward Guides</h2>
           <div class="hub-grid" style="grid-template-columns:repeat(auto-fit,minmax(210px,1fr));">
             ${relatedPosts
               .map(
                 (rp) => `
               <a class="hub-card" href="/blog/${esc(rp.slug)}/">
                 <span class="hub-tag">${esc(categoryMeta[rp.category]?.label || 'GUIDE')}</span>
                 <h3>${esc(rp.title)}</h3>
                 <p>${esc(rp.readTime || '5 min read')} →</p>
               </a>`
               )
               .join('')}
           </div>
         </section>`
      : '';

    const postHtml = renderPageShell({
      title: `${post.title} | RewardHarbor`,
      description: post.description,
      keywords: post.keywords,
      canonicalPath,
      ogImage: post.heroImage,
      cssHref,
      schemaGraph,
      bodyHtml: `
        <nav class="seo-breadcrumb" aria-label="Breadcrumb">
          <a href="/">Home</a> <span>/</span> <a href="/blog/">Guides &amp; Blog</a> <span>/</span> <span>${esc(post.title)}</span>
        </nav>
        <section class="seo-hero">
          <div class="eyebrow muted"><span class="eyebrow-icon">✦</span> ${esc(categoryMeta[post.category]?.label || 'GUIDE')} · ${esc(post.readTime || '4 min read')}</div>
          <h1>${esc(post.title)}</h1>
          <p>${esc(post.description)}</p>
          <div class="author-meta-bar">
            <span>By <b>${esc(post.author || 'RewardHarbor Editorial')}</b></span>
            <span>·</span>
            <span>Updated <b>${esc(post.updatedAt || post.publishedAt)}</b></span>
            <span class="verified-pill">✓ Fact-checked for USA Eligibility</span>
          </div>
        </section>
        <div class="article-layout">
          <article class="article-body">
            ${topQuickOffersHtml}
            ${post.heroImage ? `<img class="article-hero-img" src="${esc(post.heroImage)}" alt="${esc(post.title)}" loading="eager" onerror="this.onerror=null;this.src='/assets/banner-images/Cash App $850.webp';" />` : ''}
            ${
              post.keyTakeaways?.length
                ? `<div class="takeaways-box"><h2>Key Takeaways</h2><ul>${post.keyTakeaways.map((k) => `<li>${esc(k)}</li>`).join('')}</ul></div>`
                : ''
            }
            ${tocHtml}
            ${sectionsHtml}
            ${renderAdSlot('top-banner', 'Adsterra mid-article banner · 728×90', SITE_CONFIG.adsterra.topBanner)}
            ${renderAdSlot('mobile-banner', 'Adsterra mobile banner · 320×50', SITE_CONFIG.adsterra.mobileBanner)}
            ${
              featuredOffers.length
                ? `<h2>All Eligible USA Offers Mentioned in This Guide</h2>
                   <div class="article-offers-grid">${featuredOffers.map(renderStaticOfferCard).join('')}</div>`
                : ''
            }
            ${faqsHtml}
            ${relatedPostsHtml}
            ${renderNativeAdSlot('native-article', 'Adsterra native recommendations', SITE_CONFIG.adsterra.nativeBanner)}
            <section class="top-offer-callout" aria-label="Get new USA offer alerts">
              <div class="top-offer-callout-head">
                <strong>Get Weekly USA Gift Card &amp; Cash Offer Alerts</strong>
                <span class="verified-pill">Free · Unsubscribe Anytime</span>
              </div>
              <form id="blog-email-form" style="display:grid;gap:10px;">
                <div style="display:flex;gap:10px;flex-wrap:wrap;">
                  <input name="email" type="email" required placeholder="Enter your email (e.g. you@example.com)" style="flex:1;min-width:220px;height:44px;padding:0 14px;border:1px solid #cbd5e1;border-radius:10px;font-size:14px;" />
                  <button type="submit" class="blog-read-link" style="margin-top:0;border:0;height:44px;">Get Top Offers →</button>
                </div>
                <label style="display:flex;align-items:flex-start;gap:8px;font-size:12px;color:#475569;cursor:pointer;">
                  <input name="consent" type="checkbox" required style="margin-top:3px;" />
                  <span>I agree to receive occasional RewardHarbor offer updates and can unsubscribe anytime.</span>
                </label>
                <p id="blog-email-status" role="status" aria-live="polite" style="margin:0;font-size:12px;font-weight:600;color:#059669;"></p>
              </form>
              <script>
                (function () {
                  var f = document.getElementById('blog-email-form');
                  var st = document.getElementById('blog-email-status');
                  if (!f || !st) return;
                  f.addEventListener('submit', async function (e) {
                    e.preventDefault();
                    var fd = new FormData(f);
                    st.style.color = '#475569';
                    st.textContent = 'Subscribing...';
                    try {
                      var res = await fetch('/.netlify/functions/subscribe', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ email: fd.get('email'), consent: true, source: 'blog_article' })
                      });
                      if (!res.ok) throw new Error('Failed');
                      f.reset();
                      st.style.color = '#059669';
                      st.textContent = 'You are subscribed! Check your inbox for top USA offers.';
                    } catch (err) {
                      st.style.color = '#dc2626';
                      st.textContent = 'Could not complete signup right now. Please try again later.';
                    }
                  });
                })();
              </script>
            </section>
            <div class="trust-callout">
              <h3>Editorial &amp; Advertiser Transparency</h3>
              <p>RewardHarbor is an independent USA offer directory. We do not issue gift cards or process payouts directly; each participating advertiser sets its own terms, deal tiers, and verification rules. <a href="/editorial-policy/" style="color:#f5b942;text-decoration:underline;">Read our Editorial Policy →</a></p>
            </div>
          </article>
          <aside class="article-sidebar">
            ${
              featuredOffers.length
                ? `<div class="sidebar-box">
                     <h3>Quick Offer Links</h3>
                     ${featuredOffers
                       .slice(0, 3)
                       .map(
                         (o) => `
                       <div class="sidebar-offer-mini">
                         <strong>${esc(o.title)}</strong>
                         <span>${esc(o.amount)} · USA 18+</span>
                         <a class="static-offer-cta" href="${esc(o.url)}" target="_blank" rel="sponsored nofollow noopener">Check Offer <span>↗</span></a>
                       </div>`
                       )
                       .join('')}
                   </div>`
                : ''
            }
            ${renderAdSlot('mid-grid', 'Adsterra sidebar banner · 300×250', SITE_CONFIG.adsterra.rectBanner)}
            <div class="sidebar-box">
              <h3>Browse USA Categories</h3>
              <ul style="margin:0;padding-left:18px;line-height:1.9;font-size:13px;">
                ${Object.entries(categoryMeta)
                  .map(([slug, meta]) => `<li><a style="color:#2563eb;font-weight:600" href="/offers/${slug}/">${esc(meta.title)}</a></li>`)
                  .join('')}
              </ul>
            </div>
            ${renderAdSlot('skyscraper', 'Adsterra sidebar skyscraper · 160×600', SITE_CONFIG.adsterra.skyscraperBanner)}
          </aside>
        </div>
      `,
    });
    fs.writeFileSync(path.join(postDir, 'index.html'), postHtml, 'utf8');
  }

  // 3. Build /offers/<category>/index.html
  for (const [slug, meta] of Object.entries(categoryMeta)) {
    const catDir = path.join(distDir, 'offers', slug);
    ensureDir(catDir);
    const canonicalPath = `/offers/${slug}/`;
    const catOffers = allOffers.filter((o) => o.category === slug && o.region !== 'UK');
    sitemapUrls.push({
      loc: `${SITE_CONFIG.url}${canonicalPath}`,
      lastmod: today,
      priority: '0.85',
      changefreq: 'weekly',
    });

    const catHtml = renderPageShell({
      title: `${meta.title} | RewardHarbor`,
      description: meta.description,
      keywords: `${meta.title}, USA ${slug} offers, RewardHarbor`,
      canonicalPath,
      cssHref,
      schemaGraph: [
        {
          '@type': 'CollectionPage',
          name: meta.title,
          description: meta.description,
          url: `${SITE_CONFIG.url}${canonicalPath}`,
        },
        {
          '@type': 'ItemList',
          itemListElement: catOffers.slice(0, 20).map((o, idx) => ({
            '@type': 'ListItem',
            position: idx + 1,
            name: o.title,
            url: `${SITE_CONFIG.url}${canonicalPath}`,
          })),
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_CONFIG.url}/` },
            { '@type': 'ListItem', position: 2, name: meta.title, item: `${SITE_CONFIG.url}${canonicalPath}` },
          ],
        },
      ],
      bodyHtml: `
        <nav class="seo-breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a> <span>/</span> <span>${esc(meta.title)}</span></nav>
        <section class="seo-hero">
          <div class="eyebrow muted"><span class="eyebrow-icon">${esc(meta.icon)}</span> ${esc(meta.label)} DIRECTORY · ${catOffers.length} OFFERS</div>
          <h1>${esc(meta.title)}</h1>
          <p>${esc(meta.description)}</p>
        </section>
        ${renderAdSlot('top-banner', 'Adsterra top banner · 728×90', SITE_CONFIG.adsterra.topBanner)}
      ${renderAdSlot('mobile-banner', 'Adsterra mobile banner · 320×50', SITE_CONFIG.adsterra.mobileBanner)}
        <div class="article-offers-grid" style="grid-template-columns:repeat(auto-fill,minmax(260px,1fr));">
          ${catOffers.map(renderStaticOfferCard).join('')}
        </div>
      `,
    });
    fs.writeFileSync(path.join(catDir, 'index.html'), catHtml, 'utf8');
  }

  // 4. Build E-E-A-T Trust Pages (/about/, /editorial-policy/, /contact/)
  const trustPages = [
    {
      slug: 'about',
      title: 'About RewardHarbor | Independent USA Reward Directory',
      description: 'Learn how RewardHarbor curates USA gift card, cash reward, survey, and promotional offers with transparent advertiser terms.',
      h1: 'About RewardHarbor',
      eyebrow: 'Who We Are',
      schemaType: 'AboutPage',
      content: `
        <h2>Our Mission</h2>
        <p>RewardHarbor was built to bring clarity to online promotional and reward opportunities in the United States. Instead of overwhelming visitors with misleading promises, we organize verified third-party gift card, cash reward, paid survey, and sample offers in one clean directory.</p>
        <h2>How RewardHarbor Operates</h2>
        <p>RewardHarbor is an independent directory—not a gift card issuer, bank, or sweepstakes sponsor. When you select an offer, you continue directly to the participating advertiser’s website where their official terms, eligibility rules, and fulfillment timelines apply.</p>
        <h2>Compensation Disclosure</h2>
        <p>Browsing RewardHarbor is always free. We may earn a referral commission when eligible US visitors explore or complete partner offers, which helps us keep the directory free and regularly updated.</p>
      `,
    },
    {
      slug: 'editorial-policy',
      title: 'Editorial & Offer Review Policy | RewardHarbor',
      description: 'How RewardHarbor evaluates USA reward programs, checks advertiser disclosures, and keeps offer guides accurate.',
      h1: 'Editorial & Offer Review Policy',
      eyebrow: 'Quality Standards',
      schemaType: 'WebPage',
      content: `
        <h2>How We Select Listed Offers</h2>
        <p>We prioritize promotional campaigns and survey platforms that accept United States participants, display clear terms and privacy policies, and do not charge upfront entry fees.</p>
        <h2>Transparency & No-Hype Standard</h2>
        <ul>
          <li>We never guarantee prize outcomes or claim instant payouts where sponsor deal tiers are required.</li>
          <li>Every guide explains common eligibility requirements (such as age 18+, US residency, and valid email verification).</li>
          <li>All outbound offer links are labeled clearly with advertiser disclosures.</li>
        </ul>
      `,
    },
    {
      slug: 'contact',
      title: 'Contact RewardHarbor | Questions & Partner Inquiries',
      description: 'Get in touch with the RewardHarbor team regarding listed USA offers, broken links, or editorial corrections.',
      h1: 'Contact RewardHarbor',
      eyebrow: 'Get in Touch',
      schemaType: 'ContactPage',
      content: `
        <h2>Directory Support & Corrections</h2>
        <p>If you notice an expired promotion, a broken redirect, or an eligibility update on any listed offer, please reach out so our editorial team can review and update the listing.</p>
        <p><strong>General &amp; Editorial Inquiries:</strong> support@rewardharbor.com</p>
        <p><strong>Important Note:</strong> Because RewardHarbor is an independent directory, we cannot look up individual reward status or payout confirmations—for account-specific questions, please contact the participating advertiser listed on the destination page.</p>
      `,
    },
  ];

  for (const page of trustPages) {
    const dir = path.join(distDir, page.slug);
    ensureDir(dir);
    const html = renderPageShell({
      title: page.title,
      description: page.description,
      canonicalPath: `/${page.slug}/`,
      cssHref,
      schemaGraph: [
        { '@type': page.schemaType, name: page.title, url: `${SITE_CONFIG.url}/${page.slug}/`, description: page.description },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_CONFIG.url}/` },
            { '@type': 'ListItem', position: 2, name: page.h1, item: `${SITE_CONFIG.url}/${page.slug}/` },
          ],
        },
      ],
      bodyHtml: `
        <nav class="seo-breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a> <span>/</span> <span>${esc(page.h1)}</span></nav>
        <section class="seo-hero">
          <div class="eyebrow muted"><span class="eyebrow-icon">✦</span> ${esc(page.eyebrow)}</div>
          <h1>${esc(page.h1)}</h1>
          <p>${esc(page.description)}</p>
        </section>
        <article class="article-body">${page.content}</article>
      `,
    });
    fs.writeFileSync(path.join(dir, 'index.html'), html, 'utf8');
  }

  // 5. Write sitemap.xml & rss.xml & Netlify _redirects / _headers
  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapUrls
  .map(
    (u) => `  <url>
    <loc>${esc(u.loc)}</loc>
    <lastmod>${u.lastmod}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>
`;
  fs.writeFileSync(path.join(distDir, 'sitemap.xml'), sitemapXml, 'utf8');
  fs.writeFileSync(path.join(publicDir, 'sitemap.xml'), sitemapXml, 'utf8');

  const rssXml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${esc(SITE_CONFIG.name)} — USA Reward Guides</title>
    <link>${SITE_CONFIG.url}/blog/</link>
    <description>Guides, reviews, and eligibility breakdowns for USA gift card, cash, and survey offers.</description>
    <language>en-us</language>
${posts
  .map(
    (p) => `    <item>
      <title>${esc(p.title)}</title>
      <link>${SITE_CONFIG.url}/blog/${esc(p.slug)}/</link>
      <guid>${SITE_CONFIG.url}/blog/${esc(p.slug)}/</guid>
      <pubDate>${new Date(p.publishedAt).toUTCString()}</pubDate>
      <description>${esc(p.description)}</description>
    </item>`
  )
  .join('\n')}
  </channel>
</rss>
`;
  fs.writeFileSync(path.join(distDir, 'rss.xml'), rssXml, 'utf8');
  fs.writeFileSync(path.join(publicDir, 'rss.xml'), rssXml, 'utf8');

  const redirects = allOffers.map((o) => `${o.goUrl}  ${o.url}  302`).join('\n') + '\n';
  fs.writeFileSync(path.join(distDir, '_redirects'), redirects, 'utf8');
  fs.writeFileSync(path.join(publicDir, '_redirects'), redirects, 'utf8');

  const headers = `/go/*\n  X-Robots-Tag: noindex, nofollow\n`;
  fs.writeFileSync(path.join(distDir, '_headers'), headers, 'utf8');
  fs.writeFileSync(path.join(publicDir, '_headers'), headers, 'utf8');

  const robotsTxt = `User-agent: *\nAllow: /\n\nSitemap: ${SITE_CONFIG.url}/sitemap.xml\n`;
  fs.writeFileSync(path.join(distDir, 'robots.txt'), robotsTxt, 'utf8');
  fs.writeFileSync(path.join(publicDir, 'robots.txt'), robotsTxt, 'utf8');

  console.log(`SEO generation complete: ${posts.length} blog posts, ${Object.keys(categoryMeta).length} category pages, ${trustPages.length} trust pages, ${sitemapUrls.length} sitemap URLs.`);
};

main();
