const TOP_OFFERS = [
  {
    title: 'American Prizes — Amazon $1,000',
    note: 'Up to $1,000 · Eligible US residents 18+',
    url: 'https://exoticlead.com/track.php?offer_id=31&aff_id=4342',
  },
  {
    title: 'Cash App $850',
    note: 'Up to $850 · Eligible US residents 18+',
    url: 'https://exoticlead.com/track.php?offer_id=2&aff_id=4342',
  },
  {
    title: 'Survey Junkie (US Paid Surveys)',
    note: 'US-only survey panel · Free to join',
    url: 'https://exoticlead.com/track.php?offer_id=73&aff_id=4342',
  },
];

export default async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' },
    });
  }

  if (req.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 });
  }

  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) {
    return Response.json({ error: 'BREVO_API_KEY is not configured' }, { status: 503 });
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const email = String(body?.email || '').trim().toLowerCase();
  if (!email || !email.includes('@') || !body?.consent) {
    return Response.json({ error: 'Valid email and consent are required' }, { status: 400 });
  }

  const listId = Number(process.env.BREVO_LIST_ID || 0);
  const contactPayload = {
    email,
    updateEnabled: true,
    attributes: {
      SOURCE: String(body.source || 'rewardharbor_website'),
      CONSENT_AT: String(body.consentTimestamp || new Date().toISOString()),
    },
    ...(listId > 0 ? { listIds: [listId] } : {}),
  };

  const contactRes = await fetch('https://api.brevo.com/v3/contacts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'api-key': apiKey },
    body: JSON.stringify(contactPayload),
  });

  if (!contactRes.ok && contactRes.status !== 204) {
    const errText = await contactRes.text();
    return Response.json({ error: 'Brevo contact error', details: errText }, { status: 502 });
  }

  // Send instant Welcome Email with top 3 USA offers if BREVO_SENDER_EMAIL is configured
  const senderEmail = process.env.BREVO_SENDER_EMAIL;
  if (senderEmail) {
    const offerRows = TOP_OFFERS.map(
      (o) => `<li style="margin-bottom:12px;"><strong>${o.title}</strong> (${o.note})<br><a href="${o.url}" style="color:#059669;font-weight:bold;">Check Eligibility &rarr;</a></li>`
    ).join('');

    await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'api-key': apiKey },
      body: JSON.stringify({
        sender: { name: 'RewardHarbor USA', email: senderEmail },
        to: [{ email }],
        subject: 'Your Top 3 Eligible USA Reward Offers Inside',
        htmlContent: `
          <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#16213d;">
            <h2 style="color:#0b1533;">Welcome to RewardHarbor!</h2>
            <p>Thanks for subscribing. Here are 3 popular USA reward opportunities you can explore right now:</p>
            <ul>${offerRows}</ul>
            <p style="font-size:12px;color:#64748b;">RewardHarbor is an independent offer directory. Advertiser terms and US eligibility rules apply.</p>
          </div>`,
      }),
    }).catch(() => {});
  }

  return Response.json({ ok: true }, { status: 200 });
};
