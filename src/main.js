import './styles.css';
import { track } from './analytics.js';
import { setupRetention } from './retention.js';
import { SITE_CONFIG } from './config/site.js';
import {
  carouselImages,
  allOffers,
  popularOffers,
  categoryLabels,
  categoryMeta,
} from './data/offers.js';
const state = { query: '', category: 'all', sort: 'popular', allVisible: false };
const ctaVariants = { control: 'Get This Offer', eligibility: 'Check Eligibility', details: 'View Offer Details' };
const ctaMicrocopy = {
  control: 'Advertiser terms apply',
  eligibility: 'Eligibility requirements may apply',
  details: 'Continue to advertiser website',
};

const getVisitorProfile = () => {
  const userAgent = navigator.userAgent || '';
  const locale = navigator.language || 'en-US';
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  const isMobile = /Mobi|Android|iPhone|iPad|Mobile/i.test(userAgent) || window.matchMedia('(max-width: 760px)').matches;
  const likelyUsVisitor = /en-US|en_US/.test(locale) || /America|New_York|Los_Angeles|Chicago|Denver|Houston|Phoenix|Dallas|Seattle|Atlanta|Miami|Toronto/i.test(timezone) || /US|USA|United States/i.test(locale);
  return { isMobile, likelyUsVisitor };
};

const chooseCtaVariant = (category = 'all') => {
  try {
    const saved = window.localStorage.getItem('rewardharbor_cta_variant');
    if (saved && ctaVariants[saved]) return saved;

    const profile = getVisitorProfile();
    const categoryBias = {
      'gift-cards': 'eligibility',
      cash: 'eligibility',
      surveys: 'details',
      food: 'details',
      shopping: 'details',
      samples: 'details',
      promotional: 'control',
      all: 'control',
    };

    const categoryPreferred = categoryBias[category] || 'control';
    const mobileBias = profile.isMobile ? { control: 0.34, eligibility: 0.46, details: 0.20 } : { control: 0.5, eligibility: 0.25, details: 0.25 };
    const weighted = profile.likelyUsVisitor ? {
      control: categoryPreferred === 'control' ? 0.58 : mobileBias.control,
      eligibility: categoryPreferred === 'eligibility' ? 0.52 : mobileBias.eligibility,
      details: categoryPreferred === 'details' ? 0.42 : mobileBias.details,
    } : { control: mobileBias.control * 0.7, eligibility: mobileBias.eligibility * 0.8, details: mobileBias.details * 1.2 };

    const roll = Math.random();
    let selected = 'control';
    const sorted = Object.entries(weighted).sort((a, b) => b[1] - a[1]);
    let threshold = 0;
    for (const [variant, probability] of sorted) {
      threshold += probability;
      if (roll <= threshold) {
        selected = variant;
        break;
      }
    }

    window.localStorage.setItem('rewardharbor_cta_variant', selected);
    return selected;
  } catch {
    return 'control';
  }
};
const ctaVariant = chooseCtaVariant();
const ctaLabel = ctaVariants[ctaVariant];
const ctaMicrocopyText = ctaMicrocopy[ctaVariant] || ctaMicrocopy.control;

const getOfferCtaVariant = (category = 'all') => {
  const profile = getVisitorProfile();
  const categoryMap = {
    'gift-cards': 'eligibility',
    cash: 'eligibility',
    surveys: 'details',
    food: 'details',
    shopping: 'details',
    samples: 'details',
    promotional: profile.likelyUsVisitor ? 'eligibility' : 'control',
    all: 'control',
  };
  const preferred = categoryMap[category] || 'control';
  const weighted = { control: 0.32, eligibility: 0.42, details: 0.26 };
  if (profile.isMobile) {
    weighted.eligibility += 0.12;
    weighted.control -= 0.06;
    weighted.details -= 0.06;
  }
  if (preferred === 'eligibility') {
    weighted.eligibility += 0.34;
    weighted.control -= 0.12;
    weighted.details -= 0.22;
  }
  if (preferred === 'details') {
    weighted.details += 0.34;
    weighted.control -= 0.12;
    weighted.eligibility -= 0.22;
  }
  if (preferred === 'control') {
    weighted.control += 0.22;
    weighted.eligibility -= 0.12;
    weighted.details -= 0.1;
  }

  let total = 0;
  const entries = Object.entries(weighted).sort((a, b) => b[1] - a[1]);
  let variant = 'control';
  const roll = Math.random();
  for (const [key, value] of entries) {
    total += value;
    if (roll <= total) {
      variant = key;
      break;
    }
  }
  return variant;
};

const esc = (value) => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[char]));

const cardVisual = (item) => {
  const meta = categoryMeta[item.category] || categoryMeta.promotional;
  const regionText = item.region === 'US' ? 'USA' : item.region;
  return `
  <div class="offer-visual ${esc(item.theme)}${item.image ? ' has-image' : ''}">
    ${item.image ? `
      <img class="offer-visual-image" src="${esc(item.image)}" alt="${esc(item.title)} — ${esc(meta.label)} (${esc(regionText)})" loading="lazy" decoding="async">
      <span class="visual-value-pill">${esc(item.amount)}</span>
    ` : `
      <div class="visual-glow"></div>
      <div class="visual-ticket">
        <span class="ticket-mark">${esc(meta.icon || '✦')}</span>
        <span class="ticket-type">${esc(meta.label || 'OFFER')}</span>
        <strong>${esc(item.amount.replace('Up to ', ''))}</strong>
      </div>
      <span class="visual-spark spark-one">✦</span>
      <span class="visual-spark spark-two">✧</span>
    `}
  </div>`;
};

const adSlot = (placement, label, key, width, height, customSrc = '') => `
  <div class="ad-slot ad-slot-${placement}" data-ad-slot="${placement}" data-ad-provider="adsterra" data-ad-key="${key}" data-ad-width="${width}" data-ad-height="${height}"${customSrc ? ` data-ad-src="${esc(customSrc)}"` : ''} aria-label="${esc(label)}">
    <span class="ad-label">Advertisement</span>
    <div class="ad-content" aria-label="${esc(label)}"></div>
    <span class="ad-status" role="status" aria-live="polite"></span>
  </div>`;

const adSlotNative = (placement, label, key, src) => `
  <div class="ad-slot ad-slot-native ad-slot-${placement}" data-ad-slot="${placement}" data-ad-provider="adsterra-native" data-ad-key="${key}" data-ad-src="${esc(src)}" aria-label="${esc(label)}">
    <span class="ad-label">Advertisement</span>
    <div class="ad-content" style="width:100%;display:block;"><div id="container-${esc(key)}"></div></div>
    <span class="ad-status" role="status" aria-live="polite"></span>
  </div>`;

const offerCard = (item) => {
  const meta = categoryMeta[item.category] || categoryMeta.promotional;
  const regionText = item.region === 'US' ? 'USA offer' : `${item.region} offer`;
  const variant = getOfferCtaVariant(item.category);
  const label = ctaVariants[variant] || ctaLabel;
  const microcopy = ctaMicrocopy[variant] || ctaMicrocopyText;
  return `
    <article class="offer-card" data-category="${esc(item.category)}" data-offer-id="${item.id}">
      ${cardVisual(item)}
      <div class="offer-info ${esc(item.theme)}">
        <div class="offer-badge"><span>${esc(meta.icon)}</span>${esc(meta.label)}</div>
        <h3>${esc(item.title)}</h3>
        <p class="offer-copy">Explore this real opportunity and review the advertiser requirements.</p>
        <div class="offer-meta"><span>✓ ${esc(regionText)}</span><span>${esc(item.terms)}</span></div>
        <a class="offer-cta" href="${esc(item.url)}" target="_blank" rel="sponsored nofollow noopener" data-offer-click="${item.id}" data-cta-variant="${variant}">${label} <span aria-hidden="true">↗</span></a>
        <div class="offer-microcopy">${esc(microcopy)}</div>
      </div>
    </article>`;
};

const filterOffers = (source) => source.filter((item) => {
  const matchesCategory = state.category === 'all' || item.category === state.category;
  const search = state.query.trim().toLowerCase();
  const matchesQuery = !search || `${item.title} ${item.category} ${item.amount}`.toLowerCase().includes(search);
  return matchesCategory && matchesQuery && (item.isLiveGeo || item.region !== 'UK');
});

const sortedOffers = (source) => {
  const list = [...source];
  if (state.sort === 'value') list.sort((a, b) => b.amount.localeCompare(a.amount));
  if (state.sort === 'az') list.sort((a, b) => a.title.localeCompare(b.title));
  return list;
};

const renderCards = (items, emptyText) => items.length ? items.map(offerCard).join('') : `<div class="empty-state"><strong>No matching offers yet.</strong><span>${emptyText}</span></div>`;

const app = document.querySelector('#app');

app.innerHTML = `
  <div class="site-shell">
    <div class="notice-bar"><span class="notice-dot"></span> Verified USA Reward Directory · Updated December 2026</div>
    <header class="site-header">
      <a class="brand" href="#top" aria-label="RewardHarbor home">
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
        <a href="#top">Home</a>
        <a href="#popular">Popular offers</a>
        <a href="#offers">Browse all</a>
        <a href="/blog/">Guides &amp; Blog</a>
        <a href="#how-it-works">How it works</a>
        <a href="#faq">FAQ</a>
      </nav>
      <a class="header-cta" href="#offers">Browse offers <span aria-hidden="true">↗</span></a>
    </header>
    <nav class="mobile-quick-nav" aria-label="Mobile quick navigation">
      <a href="#top">Home</a>
      <a href="#popular">Popular</a>
      <a href="/offers/gift-cards/">Gift Cards</a>
      <a href="/offers/cash/">Cash Rewards</a>
      <a href="/offers/surveys/">Surveys</a>
      <a href="/blog/">Guides &amp; Blog</a>
    </nav>

    <main id="top">
      <section class="hero-section" aria-labelledby="hero-title">
        <div class="hero-copy">
          <div class="eyebrow"><span class="eyebrow-icon">✦</span> Verified USA Rewards · Updated December 2026</div>
          <h1 id="hero-title">Earn $25 to $1,000+ in <em>USA Rewards.</em></h1>
          <p class="hero-lede">Explore popular gift card, Cash App, PayPal, and paid survey offers funded by US consumer brands. Free to browse—check advertiser eligibility in seconds.</p>
          <div class="hero-actions"><a class="primary-button" href="#popular">Explore Top Offers <span>↗</span></a><a class="text-button" href="#how-it-works">How it works <span>↓</span></a></div>
          <div class="hero-trust"><span><b>✓</b> Clear offer context</span><span><b>✓</b> Terms shown upfront</span><span><b>✓</b> USA-focused browsing</span></div>
          <div class="trust-badge-row" aria-label="RewardHarbor trust signals"><span class="trust-badge"><b>✓</b><strong>Secure browsing</strong><small>HTTPS experience</small></span><span class="trust-badge"><b>US</b><strong>USA-focused</strong><small>Eligible offers vary</small></span><span class="trust-badge"><b>↗</b><strong>Independent directory</strong><small>Third-party advertisers</small></span><span class="trust-badge"><b>$0</b><strong>Free to browse</strong><small>No payment to explore</small></span></div>
        </div>
        <div class="hero-art" aria-hidden="true">
          <div class="art-orbit orbit-one"></div><div class="art-orbit orbit-two"></div>
          <div class="art-card art-card-back"><span>REWARD</span><strong>EXPLORE</strong></div>
          <div class="art-card art-card-front"><span class="art-star">✦</span><small>POPULAR OFFER</small><strong>YOUR NEXT<br /><em>FIND</em></strong><div class="art-card-foot"><span>USA</span><span>TERMS APPLY</span></div></div>
          <span class="float-spark float-one">✦</span><span class="float-spark float-two">✧</span><span class="float-spark float-three">•</span>
        </div>
      </section>

      <div class="brand-trust-strip" aria-label="Featured US reward categories">
        <span class="brand-strip-label">Popular US Brands Covered</span>
        <div class="brand-strip-items">
          <span>Amazon</span><span>Walmart</span><span>Cash App</span><span>PayPal</span><span>Visa</span><span>Survey Junkie</span><span>McDonald’s</span><span>Starbucks</span>
        </div>
      </div>

      <section class="spotlight-section" aria-labelledby="spotlight-title">
        <div class="spotlight-heading"><div><div class="eyebrow muted"><span class="eyebrow-icon">✦</span> Featured right now</div><h2 id="spotlight-title">A few worth a closer look</h2></div><div class="carousel-controls"><button class="carousel-arrow" id="carousel-prev" aria-label="Previous featured offer">←</button><div class="carousel-dots" id="carousel-dots"></div><button class="carousel-arrow" id="carousel-next" aria-label="Next featured offer">→</button></div></div>
        <div class="spotlight-viewport" id="spotlight-viewport"><div class="spotlight-track" id="spotlight-track"></div></div>
      </section>

      ${adSlot('top-banner', 'Adsterra top banner · 728×90', SITE_CONFIG.adsterra.topBanner.key, 728, 90, SITE_CONFIG.adsterra.topBanner.src)}
      ${adSlot('mobile-banner', 'Adsterra mobile banner · 320×50', SITE_CONFIG.adsterra.mobileBanner.key, 320, 50, SITE_CONFIG.adsterra.mobileBanner.src)}

      <section class="section-block popular-section" id="popular" aria-labelledby="popular-title">
        <div class="section-heading"><div><div class="eyebrow muted"><span class="eyebrow-icon">✦</span> Curated for a quicker browse</div><h2 id="popular-title">Popular offers</h2></div><span class="section-count" id="popular-count">${popularOffers.length} featured</span></div>
        <p class="section-intro" id="popular-intro">Start with verified USA opportunities. Filter by category or review each advertiser’s terms before continuing.</p>
        <div class="cat-pill-row" id="popular-category-pills" aria-label="Filter popular offers by category">
          ${Object.entries(categoryLabels)
            .map(([val, lbl]) => `<button type="button" class="cat-pill${val === 'all' ? ' active' : ''}" data-popular-cat="${esc(val)}">${esc(lbl)}</button>`)
            .join('')}
        </div>
        <div class="offer-grid popular-grid" id="popular-grid"></div>
        <div class="browse-bridge"><div><span class="eyebrow muted">More ways to explore</span><h3>Looking for something different?</h3></div><button class="secondary-button" id="browse-all-button">Browse all offers <span>↗</span></button></div>
      </section>

      <section class="section-block all-section" id="offers" aria-labelledby="offers-title" hidden>
        <div class="section-heading"><div><div class="eyebrow muted"><span class="eyebrow-icon">✦</span> Full offer directory</div><h2 id="offers-title">Browse all offers</h2></div><span class="section-count" id="all-count">0 offers</span></div>
        <div class="directory-controls"><label class="search-box"><span aria-hidden="true">⌕</span><input id="offer-search" type="search" placeholder="Search offers" aria-label="Search offers" /></label><label class="select-box"><span>Category</span><select id="category-filter" aria-label="Filter by category"></select></label><label class="select-box"><span>Sort</span><select id="sort-filter" aria-label="Sort offers"><option value="popular">Featured order</option><option value="az">A–Z</option><option value="value">Reward value</option></select></label></div>
        <div class="offer-grid all-grid" id="all-grid"></div>
        <div class="all-ad-wrap">${adSlot('directory-banner', 'Adsterra directory banner · 300×250', SITE_CONFIG.adsterra.rectBanner.key, 300, 250, SITE_CONFIG.adsterra.rectBanner.src)}</div>
      </section>

      <section class="how-section" id="how-it-works" aria-labelledby="how-title">
        <div class="how-heading"><div class="eyebrow"><span class="eyebrow-icon">✦</span> Keep it simple</div><h2 id="how-title">How it works</h2><p>RewardHarbor is a directory. When you select an offer, you’ll continue to the participating advertiser to review and complete its requirements.</p></div>
        <div class="steps"><div class="step"><span>01</span><h3>Choose an offer</h3><p>Start with a card that matches what you’re looking for.</p></div><div class="step"><span>02</span><h3>Review the details</h3><p>Check eligibility, terms and participation requirements.</p></div><div class="step"><span>03</span><h3>Continue to the advertiser</h3><p>Use the CTA to open the external offer page in a new tab.</p></div></div>
      </section>

      <section class="trust-section" aria-labelledby="trust-title"><div class="trust-panel"><div class="eyebrow"><span class="eyebrow-icon">✦</span> Honest transparency</div><h2 id="trust-title">So what’s the catch?<br /><em>Here’s how brands pay.</em></h2><p>Major US brands, apps, and market research firms pay promotional networks to introduce new users to their products—instead of spending all their budget on TV or banner ads. Eligible participants who complete the stated sponsor deals or surveys earn the listed gift card or cash reward.</p><div class="trust-points"><span><b>01</b> $0 to browse</span><span><b>02</b> Advertiser-funded rewards</span><span><b>03</b> Clear terms shown upfront</span></div></div><div class="trust-quote"><span class="quote-mark">“</span><p>Brands pay for new user trials. You review the deal requirements first and keep the reward.</p><span class="quote-rule"></span><small>HOW REWARDHARBOR WORKS</small></div></section>

      <section class="section-block guides-hub-section" id="guides" aria-labelledby="guides-title">
        <div class="section-heading">
          <div>
            <div class="eyebrow muted"><span class="eyebrow-icon">✦</span> USA reward guides &amp; categories</div>
            <h2 id="guides-title">Explore by category &amp; guide</h2>
          </div>
          <a class="secondary-button" href="/blog/">Read all guides <span>↗</span></a>
        </div>
        <p class="section-intro">Browse dedicated USA category hubs and step-by-step reward guides to understand advertiser eligibility before you participate.</p>
        <div class="hub-grid">
          <a class="hub-card" href="/offers/gift-cards/"><span class="hub-tag">Category</span><h3>USA Gift Card Offers</h3><p>Amazon, Walmart, Visa, Costco &amp; retail gift card promotions.</p></a>
          <a class="hub-card" href="/offers/cash/"><span class="hub-tag">Category</span><h3>Cash App &amp; PayPal Rewards</h3><p>Direct cash reward opportunities for eligible US residents.</p></a>
          <a class="hub-card" href="/offers/surveys/"><span class="hub-tag">Category</span><h3>Paid Survey Platforms</h3><p>Compare Survey Junkie, Surveys2Cash &amp; US opinion panels.</p></a>
          <a class="hub-card" href="/offers/food/"><span class="hub-tag">Category</span><h3>Food &amp; Dining Rewards</h3><p>McDonald’s, Chick-fil-A, Starbucks &amp; restaurant gift cards.</p></a>
          <a class="hub-card" href="/blog/how-to-get-amazon-gift-card-offers-usa-2026/"><span class="hub-tag">Guide</span><h3>How $1,000 Amazon Offers Work</h3><p>Eligibility rules, sponsor deal tiers &amp; safety checklist.</p></a>
          <a class="hub-card" href="/blog/cash-app-reward-offers-usa-legit-guide/"><span class="hub-tag">Guide</span><h3>Cash App $750–$850 Breakdown</h3><p>How verification works and tips to qualify cleanly.</p></a>
        </div>
      </section>

      ${adSlotNative('native-home', 'Adsterra native banner', SITE_CONFIG.adsterra.nativeBanner.key, SITE_CONFIG.adsterra.nativeBanner.src)}

      <section class="faq-section section-block" id="faq" aria-labelledby="faq-title"><div class="section-heading"><div><div class="eyebrow muted"><span class="eyebrow-icon">✦</span> Good to know</div><h2 id="faq-title">Frequently asked questions</h2></div></div><div class="faq-list"><details open><summary>Is RewardHarbor the advertiser or gift card issuer?</summary><p>No. RewardHarbor is an independent directory. Selecting an offer takes you to a third-party advertiser, and that advertiser’s terms control participation and any reward.</p></details><details><summary>Do all offers have the same requirements?</summary><p>No. Requirements, eligibility, availability and reward details vary by offer. Review the destination page carefully before taking action.</p></details><details><summary>Why do I see an advertisement on the page?</summary><p>RewardHarbor may display clearly labeled advertising to support the directory. Ads are separate from offer cards and are not endorsements of any specific offer.</p></details><details><summary>Are the offers available in every state?</summary><p>Not necessarily. Offer eligibility can vary by state, age and other advertiser rules. Check the offer page for the current requirements.</p></details></div></section>

      <section class="disclosure-section" aria-labelledby="disclosure-title"><div><div class="eyebrow muted"><span class="eyebrow-icon">✦</span> Before you continue</div><h2 id="disclosure-title">Offer disclosure</h2></div><p>Browsing RewardHarbor is free. RewardHarbor may receive compensation when a visitor selects or completes an offer. This does not change the advertiser’s terms. Reward details, eligibility and participation requirements vary by advertiser. Some offers may require additional steps, registration, a purchase or a subscription; review all terms carefully.</p><div class="legal-links"><a href="#faq">Offer eligibility &amp; FAQs</a><a href="#terms">Terms</a><a href="#privacy">Privacy</a><a href="#advertiser-disclosure">Advertiser disclosure</a></div></section>
      <section class="retention-section" aria-labelledby="retention-title">
        <div class="retention-heading"><div class="eyebrow muted"><span class="eyebrow-icon">✦</span> Stay in the loop</div><h2 id="retention-title">Optional updates, on your terms.</h2><p>Sign up for occasional RewardHarbor updates, or enable browser notifications. Email signup requires your consent. No data is sent until a secure provider endpoint is configured.</p></div>
        <div class="retention-options">
          <form class="retention-panel" id="retention-email-form">
            <h3>Email updates</h3><label class="retention-email-label" for="retention-email">Email address</label><input id="retention-email" name="email" type="email" autocomplete="email" placeholder="you@example.com" required />
            <label class="retention-consent"><input name="consent" type="checkbox" value="yes" required /><span>I agree to receive occasional RewardHarbor email updates. I understand I can unsubscribe using the instructions in any email.</span></label>
            <p class="retention-provider-note">For production, configure your email provider to include a working unsubscribe link in every message.</p>
            <button class="retention-button" type="submit">Subscribe to email updates</button><p class="retention-status" id="retention-email-status" role="status" aria-live="polite"></p>
          </form>
          <div class="retention-panel push-panel">
            <h3>Browser notifications</h3><p>Choose whether this browser may show RewardHarbor notifications. You can change permission later in browser settings.</p><button class="retention-button secondary" id="enable-push" type="button">Enable browser notifications</button><p class="retention-status" id="retention-push-status" role="status" aria-live="polite"></p>
          </div>
        </div>
      </section>
      <section class="legal-section" aria-labelledby="legal-title"><div class="legal-section-heading"><div class="eyebrow muted"><span class="eyebrow-icon">✦</span> Clear, accessible information</div><h2 id="legal-title">Know the experience before you continue.</h2><p>These plain-language summaries help explain how RewardHarbor works. They do not replace the official rules or terms on an advertiser’s website.</p></div><div class="legal-grid"><article id="privacy" class="legal-card"><span class="legal-card-icon">⌁</span><h3>Privacy Policy</h3><p>Analytics and offer measurement may be used for site operations. Email addresses and consent are sent to the configured email provider only after submission; push subscription data is sent only after permission and provider configuration. With no provider endpoint configured, demo email entries are not sent or saved.</p><a href="#privacy">Read privacy details <span>↗</span></a></article><article id="terms" class="legal-card"><span class="legal-card-icon">▤</span><h3>Terms of Use</h3><p>RewardHarbor is an independent offer directory. Browsing is free. Eligibility, requirements, availability and fulfillment are controlled by each participating advertiser.</p><a href="#terms">Read terms <span>↗</span></a></article><article id="advertiser-disclosure" class="legal-card"><span class="legal-card-icon">◎</span><h3>Advertiser Disclosure</h3><p>Some links are compensated. Selecting an offer may take you to a third-party website; an advertiser’s terms and privacy policy apply there.</p><a href="#advertiser-disclosure">Read disclosure <span>↗</span></a></article></div></section>
    </main>

    <footer class="site-footer enterprise-footer">
      <div class="footer-grid">
        <div class="footer-col-brand">
          <a class="brand footer-brand-light" href="#top"><svg class="brand-emblem" width="38" height="38" viewBox="0 0 38 38" fill="none" aria-hidden="true"><rect x="1" y="1" width="36" height="36" rx="11" fill="#111f46" stroke="#f59e0b" stroke-width="1.5"/><path d="M11 25.5V15.5C11 12.1 13.7 9.5 17 9.5H21C24.3 9.5 27 12.1 27 15.5V25.5" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round"/><path d="M12.5 26.5H25.5M14.5 23H23.5" stroke="#fbbf24" stroke-width="2" stroke-linecap="round"/><circle cx="16.5" cy="16" r="2.2" fill="#fbbf24"/><circle cx="22.2" cy="17.2" r="1.7" fill="#10b981"/></svg><span class="brand-name">Reward<span>Harbor</span></span></a>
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
          <a href="#faq">Help &amp; FAQs</a>
          <a href="#terms">Terms of Use</a>
          <a href="#privacy">Privacy Policy</a>
          <a href="#advertiser-disclosure">Advertiser Disclosure</a>
          <a href="/sitemap.html">Site Map</a>
        </div>
      </div>
      <div class="footer-bottom">
        <span>© 2026 RewardHarbor. Independent offer directory. Not affiliated with or endorsed by Amazon, Walmart, Cash App, or PayPal.</span>
      </div>
    </footer>
    <div class="mobile-sticky-cta" id="mobile-sticky-cta" hidden><a href="#offers" class="sticky-cta-button" data-mobile-sticky-cta>Check Eligibility <span>↗</span></a></div>
    <div class="intent-backdrop" id="exit-intent" role="dialog" aria-modal="true" aria-labelledby="exit-intent-title" hidden><div class="intent-modal"><button class="intent-close" type="button" aria-label="Close offer reminder">×</button><div class="eyebrow muted"><span class="eyebrow-icon">✦</span> Before you go</div><h2 id="exit-intent-title">Still comparing your options?</h2><p>Browse more USA-focused offers and review each advertiser’s requirements before continuing.</p><a class="intent-cta" href="#offers" data-intent-action="exit_intent">Browse all offers <span>↗</span></a><small>Offer eligibility and terms vary by advertiser.</small></div></div>
    <aside class="scroll-sheet" id="scroll-sheet" aria-labelledby="scroll-sheet-title" hidden><button class="intent-close" type="button" aria-label="Close offer reminder">×</button><div><div class="eyebrow muted"><span class="eyebrow-icon">✦</span> More to explore</div><h2 id="scroll-sheet-title">Looking for more reward options?</h2><p>Open the full directory to compare categories and offers.</p></div><a class="intent-cta" href="#offers" data-intent-action="scroll_depth">Explore all offers <span>↗</span></a></aside>
  </div>`;
document.documentElement.classList.remove('js-loading');

setupRetention();

const popularGrid = document.querySelector('#popular-grid');
const allGrid = document.querySelector('#all-grid');
const allSection = document.querySelector('#offers');
const allCount = document.querySelector('#all-count');
const searchInput = document.querySelector('#offer-search');
const categoryFilter = document.querySelector('#category-filter');
const sortFilter = document.querySelector('#sort-filter');
const spotlightTrack = document.querySelector('#spotlight-track');
const spotlightViewport = document.querySelector('#spotlight-viewport');
const carouselDots = document.querySelector('#carousel-dots');
const getSpotlightOffers = () => {
  const newestCustom = popularOffers.filter((o) => o.id >= 90000).slice(0, 3);
  const topPopular = popularOffers.filter((o) => o.id < 90000);
  return [...newestCustom, ...topPopular].slice(0, 5);
};
const carouselOffers = getSpotlightOffers();
const exitIntent = document.querySelector('#exit-intent');
const scrollSheet = document.querySelector('#scroll-sheet');
const mobileStickyCta = document.querySelector('#mobile-sticky-cta');
let carouselIndex = 0;
let carouselTimer;
let adLoadingQueue = Promise.resolve();

const loadAdSlots = (root = document) => {
  const nativeSlots = [...root.querySelectorAll('.ad-slot[data-ad-provider="adsterra-native"]:not([data-ad-state])')]
    .filter((slot) => !slot.closest('[hidden]'));
  for (const slot of nativeSlots) {
    slot.dataset.adState = 'loading';
    const key = slot.dataset.adKey;
    const src = slot.dataset.adSrc;
    const script = document.createElement('script');
    script.async = true;
    script.dataset.cfasync = 'false';
    script.src = src;
    script.onload = () => {
      slot.dataset.adState = 'loaded';
      window.setTimeout(() => {
        const c = document.getElementById(`container-${key}`);
        if (!c || c.children.length === 0) slot.dataset.adState = 'empty';
      }, 4000);
    };
    script.onerror = () => { slot.dataset.adState = 'error'; };
    slot.append(script);
  }

  const slots = [...root.querySelectorAll('.ad-slot[data-ad-provider="adsterra"]:not([data-ad-state])')]
    .filter((slot) => !slot.closest('[hidden]'));
  for (const slot of slots) {
    slot.dataset.adState = 'loading';
    adLoadingQueue = adLoadingQueue.then(() => new Promise((resolve) => {
      const key = slot.dataset.adKey;
      const width = Number(slot.dataset.adWidth);
      const height = Number(slot.dataset.adHeight);
      const customSrc = slot.dataset.adSrc;
      const script = document.createElement('script');
      const status = slot.querySelector('.ad-status');
      window.atOptions = { key, format: 'iframe', height, width, params: {} };
      script.async = false;
      script.dataset.cfasync = 'false';
      script.src = customSrc || `https://eatingjudgelos.com/${encodeURIComponent(key)}/invoke.js`;
      script.onload = () => {
        slot.dataset.adState = 'loaded';
        window.setTimeout(() => {
          const content = slot.querySelector('.ad-content');
          const hasVisibleAd = Boolean(content && content.querySelector('iframe, ins, img, a'));
          if (!hasVisibleAd) slot.dataset.adState = 'empty';
        }, 3500);
        resolve();
      };
      script.onerror = () => {
        slot.dataset.adState = 'error';
        if (status) status.textContent = '';
        resolve();
      };
      slot.querySelector('.ad-content').append(script);
    }));
  }
};

const showAllOffers = () => {
  state.allVisible = true;
  allSection.hidden = false;
  loadAdSlots(allSection);
  allSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (window.location.hash !== '#offers') window.history.replaceState(null, '', '#offers');
  if (mobileStickyCta) mobileStickyCta.hidden = true;
};

const syncStickyCta = () => {
  if (!mobileStickyCta) return;
  const profile = getVisitorProfile();
  const shouldShow = !state.allVisible && profile.likelyUsVisitor && window.innerWidth <= 760 && (window.scrollY > 220 || performance.now() > 18000);
  mobileStickyCta.hidden = !shouldShow;
};

const maybeTriggerDelayedOfferPrompt = () => {
  if (state.allVisible || !getVisitorProfile().likelyUsVisitor || safeSessionGet('rewardharbor_time_prompt')) return;
  safeSessionSet('rewardharbor_time_prompt');
  openIntentSurface(scrollSheet, 'time_prompt_view');
};

let liveGeoOffers = [];
const mergeGeoOffers = (baseList) => {
  if (!liveGeoOffers.length) return baseList;
  const seenUrls = new Set(liveGeoOffers.map((o) => String(o.url || '').toLowerCase()));
  const seenTitles = new Set(liveGeoOffers.map((o) => String(o.title || '').toLowerCase()));
  const rest = baseList.filter(
    (o) => !seenUrls.has(String(o.url || '').toLowerCase()) && !seenTitles.has(String(o.title || '').toLowerCase())
  );
  return [...liveGeoOffers, ...rest];
};

let popularCategory = 'all';
const renderPopular = () => {
  const merged = mergeGeoOffers(popularOffers);
  const popularCount = document.querySelector('#popular-count');
  if (popularCount) popularCount.textContent = `${merged.length} featured`;
  const list = popularCategory === 'all'
    ? merged
    : merged.filter((item) => item.category === popularCategory);
  if (popularCategory === 'all' && list.length > 16) {
    const firstBatch = list.slice(0, 16).map(offerCard).join('');
    const secondBatch = list.slice(16).map(offerCard).join('');
    popularGrid.innerHTML = `${firstBatch}<div class="grid-ad-slot">${adSlot('top-banner', 'Adsterra mid-grid banner · 728×90', SITE_CONFIG.adsterra.topBanner.key, 728, 90, SITE_CONFIG.adsterra.topBanner.src)}${adSlot('mobile-banner', 'Adsterra mobile banner · 320×50', SITE_CONFIG.adsterra.mobileBanner.key, 320, 50, SITE_CONFIG.adsterra.mobileBanner.src)}</div>${secondBatch}`;
  } else {
    popularGrid.innerHTML = renderCards(list, 'No popular offers in this category yet.');
  }
  loadAdSlots(popularGrid);
};

document.querySelector('#popular-category-pills')?.addEventListener('click', (event) => {
  const pill = event.target.closest('[data-popular-cat]');
  if (!pill) return;
  popularCategory = pill.dataset.popularCat;
  document.querySelectorAll('#popular-category-pills .cat-pill').forEach((btn) => {
    btn.classList.toggle('active', btn === pill);
  });
  renderPopular();
});
const renderAll = () => {
  const filtered = sortedOffers(filterOffers(mergeGeoOffers(allOffers)));
  allGrid.innerHTML = renderCards(filtered, 'Try another search or category.');
  allCount.textContent = `${filtered.length} ${filtered.length === 1 ? 'offer' : 'offers'}`;
};

const hydrateGeoOffers = async () => {
  try {
    const res = await fetch('/api/offers', { headers: { Accept: 'application/json' } });
    if (!res.ok) return;
    const data = await res.json();
    if (!data?.ok || !Array.isArray(data.offers) || !data.offers.length) return;
    liveGeoOffers = data.offers;
    const intro = document.querySelector('#popular-intro');
    if (intro && data.country && data.country !== 'US') {
      intro.textContent = `Showing live verified offers available for ${data.country}, alongside curated opportunities.`;
    }
    renderPopular();
    renderAll();
    track('geo_offers_loaded', { country: data.country, count: data.offers.length });
  } catch {
    /* keep static fallback offers */
  }
};
const renderCarousel = () => {
  spotlightTrack.innerHTML = carouselOffers.map((item) => {
    const image = carouselImages[item.title];
    const carouselItem = image
      ? { ...item, image: `/assets/banner-images/${encodeURIComponent(image).replace(/%24/g, '$').replace(/%2C/g, ',')}` }
      : item;
    return `
    <article class="spotlight-slide ${esc(item.theme)}" style="--spotlight-image: url('${esc(carouselItem.image || '')}')" aria-label="Featured offer: ${esc(item.title)}">
      ${cardVisual(carouselItem)}
      <div class="spotlight-copy"><span class="offer-badge"><span>${esc(categoryMeta[item.category]?.icon || '✦')}</span>${esc(categoryMeta[item.category]?.label || 'OFFER')}</span><h3>${esc(item.title)}</h3><p>Review the details and participation requirements from the advertiser.</p><a href="${esc(item.url)}" target="_blank" rel="sponsored nofollow noopener" data-offer-click="${item.id}" data-cta-variant="${ctaVariant}">${ctaLabel} <span>↗</span></a></div>
    </article>`;
  }).join('');
  carouselDots.innerHTML = carouselOffers.map((item, index) => `<button class="carousel-dot ${index === carouselIndex ? 'active' : ''}" data-carousel-index="${index}" aria-label="Show featured offer ${index + 1}"></button>`).join('');
  spotlightTrack.style.transform = `translateX(-${carouselIndex * 100}%)`;
};
const showCarouselSlide = (index) => { carouselIndex = (index + carouselOffers.length) % carouselOffers.length; renderCarousel(); };
const startCarousel = () => { window.clearInterval(carouselTimer); carouselTimer = window.setInterval(() => showCarouselSlide(carouselIndex + 1), 4800); };
const resetToHome = (event) => {
  event.preventDefault();
  state.allVisible = false; state.query = ''; state.category = 'all'; state.sort = 'popular';
  searchInput.value = ''; categoryFilter.value = 'all'; sortFilter.value = 'popular';
  allSection.hidden = true; exitIntent.hidden = true; scrollSheet.hidden = true; window.history.replaceState(null, '', '#top');
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

Object.entries(categoryLabels).forEach(([value, label]) => {
  const option = document.createElement('option'); option.value = value; option.textContent = label; categoryFilter.append(option);
});

renderPopular();
renderAll();
renderCarousel();
hydrateGeoOffers();
loadAdSlots(document.querySelector('main'));
track('cta_experiment_assignment', { cta_variant: ctaVariant });

document.querySelectorAll('.brand[href="#top"], .desktop-nav a[href="#top"]').forEach((homeLink) => homeLink.addEventListener('click', (event) => { track('home_navigation'); resetToHome(event); }));
document.querySelectorAll('a[href="#popular"]').forEach((popularLink) => popularLink.addEventListener('click', () => { allSection.hidden = true; state.allVisible = false; syncStickyCta(); }));
document.querySelectorAll('a[href="#offers"]').forEach((offerLink) => offerLink.addEventListener('click', (event) => {
  event.preventDefault();
  showAllOffers();
  track('browse_all_offers');
}));
document.querySelectorAll('[data-mobile-sticky-cta]').forEach((stickyLink) => stickyLink.addEventListener('click', (event) => {
  event.preventDefault();
  track('mobile_sticky_cta_click');
  showAllOffers();
}));
document.querySelector('#carousel-prev').addEventListener('click', () => { showCarouselSlide(carouselIndex - 1); startCarousel(); });
document.querySelector('#carousel-next').addEventListener('click', () => { showCarouselSlide(carouselIndex + 1); startCarousel(); });
carouselDots.addEventListener('click', (event) => { const dot = event.target.closest('[data-carousel-index]'); if (!dot) return; showCarouselSlide(Number(dot.dataset.carouselIndex)); startCarousel(); });
spotlightViewport.addEventListener('mouseenter', () => window.clearInterval(carouselTimer));
spotlightViewport.addEventListener('mouseleave', startCarousel);
spotlightViewport.addEventListener('focusin', () => window.clearInterval(carouselTimer));
spotlightViewport.addEventListener('focusout', startCarousel);
startCarousel();

document.querySelector('#browse-all-button').addEventListener('click', () => {
  track('browse_all_offers');
  showAllOffers();
});

const safeSessionGet = (key) => { try { return window.sessionStorage.getItem(key); } catch { return null; } };
const safeSessionSet = (key) => { try { window.sessionStorage.setItem(key, '1'); } catch { /* private browsing */ } };
const closeIntentSurface = (surface) => { surface.hidden = true; };
const openIntentSurface = (surface, eventName) => {
  if (state.allVisible || !surface || safeSessionGet(surface.id)) return;
  safeSessionSet(surface.id); surface.hidden = false; track(eventName); surface.querySelector('.intent-close')?.focus();
};
exitIntent.querySelector('.intent-close').addEventListener('click', () => { closeIntentSurface(exitIntent); track('exit_intent_dismiss'); });
scrollSheet.querySelector('.intent-close').addEventListener('click', () => { closeIntentSurface(scrollSheet); track('scroll_sheet_dismiss'); });
document.querySelectorAll('[data-intent-action]').forEach((link) => link.addEventListener('click', () => {
  track('intent_cta_click', { surface: link.dataset.intentAction });
  closeIntentSurface(exitIntent); closeIntentSurface(scrollSheet);
  allSection.hidden = false; state.allVisible = true; window.history.replaceState(null, '', '#offers');
}));
document.addEventListener('mouseout', (event) => {
  if (window.matchMedia('(max-width: 760px)').matches || event.clientY > 8 || event.relatedTarget) return;
  const profile = getVisitorProfile();
  if (profile.likelyUsVisitor) {
    openIntentSurface(exitIntent, 'exit_intent_view');
  }
});
let scrollCheckQueued = false;
window.addEventListener('scroll', () => {
  syncStickyCta();
  if (scrollCheckQueued) return;
  scrollCheckQueued = true;
  window.requestAnimationFrame(() => {
    scrollCheckQueued = false;
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    const profile = getVisitorProfile();
    const triggerDepth = profile.isMobile ? 0.68 : 0.76;
    if (maxScroll > 0 && window.scrollY / maxScroll >= triggerDepth && profile.likelyUsVisitor) openIntentSurface(scrollSheet, 'scroll_sheet_view');
  });
}, { passive: true });
window.addEventListener('resize', syncStickyCta);
window.setTimeout(() => {
  syncStickyCta();
  if (window.matchMedia('(max-width: 760px)').matches && !state.allVisible) {
    maybeTriggerDelayedOfferPrompt();
  }
}, 18000);

searchInput.addEventListener('input', (event) => { state.query = event.target.value; renderAll(); });
categoryFilter.addEventListener('change', (event) => { state.category = event.target.value; renderAll(); });
sortFilter.addEventListener('change', (event) => { state.sort = event.target.value; renderAll(); });

document.addEventListener('click', (event) => {
  const link = event.target.closest('[data-offer-click]');
  if (!link) return;
  const clicks = Number(localStorage.getItem('rewardharbor_offer_clicks') || 0) + 1;
  localStorage.setItem('rewardharbor_offer_clicks', String(clicks));
  track('offer_click', { offer_id: link.dataset.offerClick, cta_variant: link.dataset.ctaVariant || ctaVariant });
});

if (window.location.hash === '#offers') { window.history.replaceState(null, '', '#top'); }
