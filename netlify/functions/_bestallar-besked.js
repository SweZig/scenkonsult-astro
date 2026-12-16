// netlify/functions/_bestallar-besked.js
// Kort besked till beställaren om att fakturan gått någon annanstans.
// Ingen bilaga, inget belopp och inga betaluppgifter — det ska inte kunna
// förväxlas med en faktura. Skickas bara när admin kryssat i det.
'use strict';
const { escapeHtml } = require('./_lib');

function byggBesked({ namn, invoiceNumber, peppol, to }) {
  const fornamn = String(namn || '').trim().split(/\s+/)[0] || '';
  const vart = peppol ? 'som e-faktura via Peppol' : `till ${to}`;
  const rader = [
    `Faktura ${invoiceNumber} för er order hos oss är på väg ${vart}.`,
    'Det här är bara ett besked till dig som beställare. Du behöver inte göra något.',
    'Stämmer inte uppgifterna? Svara på det här mejlet så rättar vi det.',
  ];
  return {
    subject: 'Er faktura är på väg — du behöver inte göra något',
    text: `Hej${fornamn ? ' ' + fornamn : ''}!\n\n${rader.join('\n\n')}\n\nVänliga hälsningar\nScenkonsult Norden`,
    html: `<!DOCTYPE html><html><head><meta charset="UTF-8"></head>
<body style="margin:0;padding:0;background:#f4f4f7;font-family:'Helvetica Neue',Arial,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f7;padding:32px 16px;"><tr><td align="center">
<table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">
<tr><td style="background:#1e1850;border-radius:12px 12px 0 0;padding:24px 32px;text-align:center;">
  <img src="https://scenkonsult.se/logo-white.png" alt="Scenkonsult Norden" width="90" style="display:block;margin:0 auto;height:auto;" />
</td></tr>
<tr><td style="background:#fff;padding:32px;border:1px solid #e0e0e8;border-top:0;border-radius:0 0 12px 12px;">
  <p style="color:#444;line-height:1.7;margin:0 0 16px;">Hej${fornamn ? ' ' + escapeHtml(fornamn) : ''}!</p>
  ${rader.map(r => `<p style="color:#444;line-height:1.7;margin:0 0 16px;">${escapeHtml(r)}</p>`).join('\n  ')}
  <p style="color:#444;line-height:1.7;margin:0;">Vänliga hälsningar<br><strong>Scenkonsult Norden</strong></p>
</td></tr></table></td></tr></table></body></html>`,
  };
}

async function skickaBesked(apiKey, from, till, data) {
  const m = byggBesked(data);
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ from, to: [till], reply_to: 'info@scenkonsult.se', subject: m.subject, html: m.html, text: m.text }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
}
module.exports = { byggBesked, skickaBesked };
