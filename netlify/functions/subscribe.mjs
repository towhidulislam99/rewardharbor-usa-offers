export default async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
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

  // Send a personal, plain-text-style Welcome Email for higher Primary Inbox deliverability
  const senderEmail = process.env.BREVO_SENDER_EMAIL;
  if (senderEmail) {
    const siteUrl = process.env.URL || 'https://rewardharbor-usa-offers.netlify.app';
    const textContent = [
      'Hi there,',
      '',
      'Thanks for joining RewardHarbor. Whenever we verify new US gift card, cash reward, or survey programs, we share them here.',
      '',
      'You can browse our latest curated US listings anytime here:',
      `${siteUrl}/#popular`,
      '',
      'And if you want to see how advertiser eligibility and deal tiers work before starting, check our latest guides:',
      `${siteUrl}/blog/`,
      '',
      'Best,',
      'RewardHarbor Team',
      '',
      '---',
      'You received this email because you subscribed on RewardHarbor. Reply to this email anytime to unsubscribe.',
    ].join('\n');

    await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'api-key': apiKey },
      body: JSON.stringify({
        sender: { name: 'RewardHarbor', email: senderEmail },
        to: [{ email }],
        subject: 'Welcome to RewardHarbor — quick note',
        textContent,
      }),
    }).catch(() => {});
  }

  return Response.json({ ok: true }, { status: 200 });
};
