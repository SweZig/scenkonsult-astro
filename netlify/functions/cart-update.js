// netlify/functions/cart-update.js
// Uppdaterar varukorg — kund kan uppdatera items/notes, admin kan allt
// POST /.netlify/functions/cart-update
// Body (kund):  { token, notes_customer?, action? }  (items endast admin)
// Body (admin): { cart_id, items?, notes_admin?, event_date?, event_location?, status?, total_excl? }

'use strict';
const { supabase, isAdmin, itemsRev, ok, err, preflight, logAudit, rateLimit, htmlWrapper, sendEmail, buildPriceTable, MAIL_FROM, escapeHtml } = require('./_lib');
const Moms = require('../../src/lib/moms.cjs');
const Delbetalning = require('../../src/lib/delbetalning.cjs');
const RESEND_API = 'https://api.resend.com/emails';

async function sendConfirmationEmail(cart) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !cart.customer_email) return;

  const cartUrl = cart.cart_token
    ? `https://scenkonsult.se/order/?cart=${cart.id}&token=${cart.cart_token}`
    : null;

  // Orderbekräftelse visar fakturaavgift
  const tableHtml = buildPriceTable(cart.items, { showFakturaavgift: true, order: cart });

  // Textversion: alla items inkl fakturaavgift
  const allItems = (cart.items || []).filter(i => !i._note && i.name);
  const grandExcl = allItems.reduce((s,i) => s + (i.price||0)*(i.qty||i.quantity||1), 0);
  const grandIncl = Moms.inclOf(grandExcl, cart);
  const _vat = Moms.info(cart);

  const dateStr     = cart.event_date ? `<p style="color:#555;font-size:14px;margin:8px 0;">📅 Eventdatum: <strong>${escapeHtml(cart.event_date)}</strong></p>` : '';
  const locationStr = cart.event_location ? `<p style="color:#555;font-size:14px;margin:8px 0;">📍 Plats: <strong>${escapeHtml(cart.event_location)}</strong></p>` : '';
  // B2B: visa företagsnamn tydligt
  const companyStr  = cart.customer_company ? `<p style="color:#555;font-size:14px;margin:8px 0;">🏢 Företag: <strong>${escapeHtml(cart.customer_company)}</strong></p>` : '';

  // B2B + faktura ej skapad → uppmana till komplettering av fakturauppgifter
  const _isB2B = cart.customer_type === 'b2b' || (!cart.customer_type && cart.customer_company);
  const invoicePromptStr = (_isB2B && !cart.invoice_number && cartUrl) ? `
    <div style="background:#f5f3ff;border:1px solid #c4b5f4;border-radius:10px;padding:14px 18px;margin:0 0 22px;">
      <div style="color:#4a3faa;font-weight:700;font-size:14px;margin:0 0 4px;">🧾 Uppgifter för e-faktura</div>
      <div style="color:#555;font-size:13px;line-height:1.55;margin:0 0 10px;">Komplettera gärna org.nr, fakturareferens, fakturaadress och e-postadress för e-faktura inför faktureringen.</div>
      <a href="${cartUrl}#invoiceSection" style="color:#4a3faa;font-size:13px;font-weight:700;text-decoration:none;">Komplettera dina uppgifter för e-faktura →</a>
    </div>` : '';

  // Kunden har redan klick-bekräftat → ingen påminnelse om signering
  const alreadySigned = !!cart.confirmed_at;
  const signNotice = alreadySigned ? '' : `
    <div style="background:#fff8e6;border:1px solid #fbbf24;border-radius:10px;padding:14px 18px;margin:0 0 22px;">
      <div style="color:#92400e;font-weight:700;font-size:14px;margin:0 0 4px;">⚠ Slutför din bokning</div>
      <div style="color:#78350f;font-size:13px;line-height:1.55;">För att din bokning ska bli bindande behöver du gå in på offertsidan och klicka <strong>"Godkänn order"</strong>. Det tar 10 sekunder.</div>
    </div>`;

  const html = htmlWrapper(`
    <div style="background:#f0fdf4;border:1px solid #86efac;border-radius:10px;padding:16px 20px;margin-bottom:24px;display:flex;align-items:center;gap:12px;">
      <span style="font-size:2rem;">✅</span>
      <div>
        <div style="color:#166534;font-weight:700;font-size:16px;">${alreadySigned ? 'Din order är bekräftad!' : 'Din order är preliminärt bekräftad'}</div>
        <div style="color:#166534;font-size:13px;">Orderreferens: ${cart.id}</div>
      </div>
    </div>
    <h2 style="color:#1e1850;margin:0 0 8px;font-size:20px;">Tack, ${escapeHtml(cart.customer_name || 'kunden')}!</h2>
    <p style="color:#444;font-size:15px;line-height:1.7;margin:0 0 20px;">${alreadySigned
      ? 'Vi bekräftar härmed din order. Vi ses på eventet!'
      : 'Vi har preliminärt bekräftat din order — det enda som återstår är din digitala bekräftelse.'} Frågor? Ring oss på <a href="tel:0724481000" style="color:#4a3faa;">072-448 10 00</a> eller svara på detta mail.</p>
    ${signNotice}
    ${companyStr}${dateStr}${locationStr}
    ${invoicePromptStr}
    <p style="margin:20px 0 8px;color:#888;font-size:12px;text-transform:uppercase;letter-spacing:0.08em;font-weight:600;">Din beställning</p>
    ${tableHtml}
    ${cartUrl ? `<p style="margin:24px 0 0;text-align:center;"><a href="${cartUrl}" style="background:${alreadySigned ? '#332885' : '#c4b5f4'};color:${alreadySigned ? '#fff' : '#0c0a24'};padding:14px 32px;border-radius:8px;text-decoration:none;font-size:15px;font-weight:700;display:inline-block;box-shadow:0 4px 12px rgba(0,0,0,0.15);">${alreadySigned ? 'Se din orderbekräftelse →' : 'Öppna offert &amp; godkänn order →'}</a></p>
    <p style="margin:10px 0 0;color:#888;font-size:12px;text-align:center;">Via länken kan du se alla detaljer och chatta med oss.</p>` : ''}
  `);

  const plain = `${alreadySigned ? 'Din order är bekräftad!' : 'Din order är preliminärt bekräftad — slutför genom att godkänna digitalt!'}\n\nTack, ${cart.customer_name||''}!\n\nOrderreferens: ${cart.id}\n${cart.customer_company?'Företag: '+cart.customer_company+'\n':''}${cart.event_date?'Datum: '+cart.event_date+'\n':''}${cart.event_location?'Plats: '+cart.event_location+'\n':''}${alreadySigned ? '' : '\n⚠ VIKTIGT: För att din bokning ska bli bindande behöver du gå in på offertsidan och klicka "Godkänn order".\n'}\nDin beställning:\n${allItems.map(i=>`${i.name} x${i.qty||1} — ${((i.price||0)*(i.qty||1)).toLocaleString('sv-SE')} kr`).join('\n')}\nTotalt ${_vat.suffix}: ${grandIncl.toLocaleString('sv-SE')} kr${_vat.exempt ? '\n' + _vat.notice.sv : ''}\n${cartUrl?'\n'+(alreadySigned ? 'Orderbekräftelse: ' : 'Öppna och godkänn här: ')+cartUrl:''}\n\nFrågor? Ring 072-448 10 00\n---\nScenkonsult Norden`;

  const res = await fetch(RESEND_API, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from:     MAIL_FROM,
      to:       [cart.customer_email],
      ...(cart.cc_email ? { cc: [cart.cc_email] } : {}),
      reply_to: 'info@scenkonsult.se',
      subject:  `Orderbekräftelse — ${cart.id}`,
      html,
      text: plain,
    })
  });
  if (!res.ok) console.error('CONFIRMATION_MAIL_ERROR:', await res.text());
  else console.log('CONFIRMATION_MAIL_SENT to:', cart.customer_email);
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return preflight();
  if (event.httpMethod !== 'POST') return err('Metod ej tillåten', 405);

  const ip = event.headers['x-forwarded-for']?.split(',')[0] || 'unknown';
  if (rateLimit(ip, 15)) return err('För många förfrågningar', 429);

  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return err('Ogiltig JSON', 400); }

  const admin = isAdmin(event);
  const db = supabase();

  try {
    let cart;

    if (admin) {
      if (!body.cart_id) return err('cart_id krävs', 400);
      const { data, error } = await db.from('carts').select('*').eq('id', body.cart_id).single();
      if (error || !data) return err('Varukorg hittades ej', 404);
      cart = data;
    } else {
      if (!body.token) return err('Token krävs', 400);
      const { data, error } = await db.from('carts').select('*').eq('cart_token', body.token).single();
      if (error || !data) return err('Varukorg hittades ej', 404);
      // Se cart-get.js — TTL gäller enbart 'new', allt annat är permanent giltigt.
      const _ttlExempt = data.confirmed_at || data.status !== 'new';
      if (!_ttlExempt && data.expires_at && new Date(data.expires_at) < new Date()) return err('Varukorgen har gått ut', 410);
      cart = data;
    }

    // ── Bygg uppdateringsobjekt ───────────────────────────────
    const updates = {};

    if (body.items !== undefined) {
      // Bara admin får ändra offertens rader — annars kunde kunden sätta egna
      // priser och sedan godkänna sin egen version.
      if (!admin) return err('Ej behörig att ändra offertens rader', 403);
      if (!Array.isArray(body.items)) return err('items måste vara en array', 400);
      const SVC_IDS_UPDATE = ['lev-standard','lev-skrymmande','lev-lastbil','lev-bakgavel','montering','rigg-teknik','fakturaavgift-49'];
      updates.items = body.items.map(i => ({
        ...i,
        type: i.type || (SVC_IDS_UPDATE.includes(i.id) ? 'service' : 'product'),
        category: i.category || (SVC_IDS_UPDATE.includes(i.id) ? 'Tjänster' : ''),
      }));
    }

    // ── Snabb-action: markera alla kundmeddelanden som lästa ─────────────────
    if (admin && body.action === 'mark_admin_read') {
      const now = new Date().toISOString();
      const supaUrl = process.env.SUPABASE_URL;
      const supaKey = process.env.SUPABASE_SERVICE_KEY;
      // Markera kundmeddelanden som lästa
      const patchRes = await fetch(
        `${supaUrl}/rest/v1/messages?cart_id=eq.${cart.id}&sender=eq.customer&read_at=is.null`,
        {
          method: 'PATCH',
          headers: {
            apikey: supaKey,
            Authorization: `Bearer ${supaKey}`,
            'Content-Type': 'application/json',
            Prefer: 'return=minimal',
          },
          body: JSON.stringify({ read_at: now }),
        }
      );
      if (!patchRes.ok) {
        console.error('MARK_READ_PATCH_ERR:', patchRes.status, await patchRes.text());
      }
      // Uppdatera last_read_admin — icke-blockerande, kolumnen kanske saknas
      db.update('carts', { last_read_admin: now }, 'id', cart.id).catch(e =>
        console.warn('last_read_admin uppdatering misslyckades (kolumn kanske saknas):', e.message)
      );
      return ok({ ok: true, marked_read: true });
    }

    if (admin) {
      if (body.notes_admin      !== undefined) updates.notes_admin      = body.notes_admin;
      if (body.event_date       !== undefined) updates.event_date       = body.event_date || null;
      if (body.event_location   !== undefined) updates.event_location   = body.event_location;
      if (body.total_excl       !== undefined) updates.total_excl       = body.total_excl;
      if (body.customer_name    !== undefined) updates.customer_name    = body.customer_name;
      if (body.customer_email   !== undefined) updates.customer_email   = body.customer_email;
      if (body.customer_phone   !== undefined) updates.customer_phone   = body.customer_phone;
      // Nya fält — kundtyp, adress, faktura
      if (body.customer_type    !== undefined) updates.customer_type    = body.customer_type;
      if (body.customer_address !== undefined) updates.customer_address = body.customer_address;
      if (body.customer_orgnr   !== undefined) updates.customer_orgnr   = body.customer_orgnr;
      if (body.customer_ref     !== undefined) updates.customer_ref     = body.customer_ref;
      if (body.customer_invoice_address !== undefined) updates.customer_invoice_address = body.customer_invoice_address || null;
      if (body.wants_peppol     !== undefined) updates.wants_peppol     = !!body.wants_peppol;
      if (body.peppol_id        !== undefined) updates.peppol_id        = body.peppol_id || null;
      if (body.invoice_date     !== undefined) updates.invoice_date     = body.invoice_date || null;
      if (body.invoice_due_date !== undefined) updates.invoice_due_date = body.invoice_due_date || null;
      if (body.invoice_number   !== undefined) updates.invoice_number   = body.invoice_number;
      if (body.invoice_sent_at  !== undefined) updates.invoice_sent_at  = body.invoice_sent_at;
      if (body.invoice_paid_at  !== undefined) updates.invoice_paid_at  = body.invoice_paid_at;
      // Delbetalningar (src/lib/delbetalning.cjs). Hela listan skickas varje gång.
      if (body.invoice_payments !== undefined) {
        if (!cart.invoice_number) return err('Ingen faktura skapad — inbetalningar kan inte registreras än', 400);
        const fel = Delbetalning.validera(body.invoice_payments);
        if (fel) return err(fel, 400);
        const fore = Delbetalning.norm(cart.invoice_payments);
        const efter = Delbetalning.norm(body.invoice_payments);
        updates.invoice_payments = efter;
        const sum = l => l.reduce((s, r) => s + r.belopp_ore, 0);
        if (sum(fore) !== sum(efter) || fore.length !== efter.length) {
          await logAudit(db, cart.id, 'admin', 'invoice_payment_registered', {
            invoice_number: cart.invoice_number,
            inbetalt_fore_ore: sum(fore), inbetalt_ore: sum(efter), antal: efter.length,
          });
        }
      }
      if (body.payment_terms_days  !== undefined) {
        const t = parseInt(body.payment_terms_days);
        // 0 = Förskott — giltigt värde som inte får falla tillbaka på 5.
        updates.payment_terms_days = Number.isFinite(t) ? t : 5;
      }
      if (body.delivery_time        !== undefined) updates.delivery_time        = body.delivery_time     || '13:00';
      if (body.return_time          !== undefined) updates.return_time          = body.return_time       || '11:00';
      if (body.return_date          !== undefined) updates.return_date          = body.return_date       || null;
      if (body.order_intent         !== undefined) updates.order_intent         = body.order_intent;

      if (body.invoice_email        !== undefined) updates.invoice_email        = body.invoice_email     || null;
      if (body.use_invoice_email    !== undefined) updates.use_invoice_email    = !!body.use_invoice_email;
      if (body.cc_email             !== undefined) updates.cc_email             = body.cc_email          || null;
      if (body.customer_company     !== undefined) updates.customer_company     = body.customer_company  || null;

      // Utländsk företagskund — ej svensk moms (src/lib/moms.cjs).
      // Låst när fakturan är skickad: kredit och påminnelser läser samma fält
      // och måste ha samma momsbehandling som originalfakturan.
      const VAT_KEYS = ['vat_exempt', 'vat_region', 'customer_vat_id', 'customer_country'];
      if (VAT_KEYS.some(k => body[k] !== undefined) || (body.customer_type !== undefined && cart.vat_exempt)) {
        const pick = k => (body[k] !== undefined ? body[k] : cart[k]);
        const next = {
          customer_type:    pick('customer_type'),
          customer_company: pick('customer_company'),
          vat_exempt:       !!pick('vat_exempt'),
          vat_region:       pick('vat_region') || null,
          customer_vat_id:  Moms.normVatId(pick('customer_vat_id')) || null,
          customer_country: pick('customer_country') ? String(pick('customer_country')).trim().toUpperCase().slice(0, 2) : null,
        };
        if (!next.vat_exempt) Object.assign(next, { vat_region: null, customer_vat_id: null, customer_country: null });
        const before = {
          vat_exempt: !!cart.vat_exempt, vat_region: cart.vat_region || null,
          customer_vat_id: cart.customer_vat_id || null, customer_country: cart.customer_country || null,
        };
        const changed = VAT_KEYS.some(k => next[k] !== before[k]) ||
          (cart.vat_exempt && Moms.isB2B(cart) !== Moms.isB2B(next));
        if (changed && cart.invoice_sent_at) {
          return err('Fakturan är redan skickad — momsbehandlingen kan inte ändras. Kreditera och fakturera om.', 409);
        }
        const fel = Moms.validate(next);
        if (fel) return err(fel, 400);
        for (const k of VAT_KEYS) updates[k] = next[k];
        if (changed) await logAudit(db, cart.id, 'admin', 'vat_treatment_change', { from: before, to: { ...next } });
      }

      // Eventinfo från kontaktformuläret
      if (body.guests_count !== undefined) {
        if (body.guests_count === null || body.guests_count === '') updates.guests_count = null;
        else {
          const g = parseInt(body.guests_count, 10);
          updates.guests_count = Number.isFinite(g) && g >= 0 ? g : null;
        }
      }
      if (body.delivery_mode !== undefined) {
        const dm = body.delivery_mode;
        updates.delivery_mode = (dm === 'self_pickup' || dm === 'delivery') ? dm : null;
      }
      if (body.referral_source !== undefined) updates.referral_source = body.referral_source || null;
      if (body.pickup_admin_note !== undefined) updates.pickup_admin_note = body.pickup_admin_note || null;
      if (body.skip_pickup_flow  !== undefined) updates.skip_pickup_flow  = !!body.skip_pickup_flow;

      // Manuell markering "kund har läst offerten" (när admin vet via annan kanal)
      if (body.last_read_customer !== undefined) {
        const v = body.last_read_customer;
        updates.last_read_customer = (v && typeof v === 'string') ? v : null;
      }

      // Statusändring
      if (body.status !== undefined) {
        const ALLOWED = ['new', 'waiting', 'confirmed', 'cancelled', 'fakturerad', 'completed'];
        if (!ALLOWED.includes(body.status)) return err('Ogiltig status', 400);

        const oldStatus = cart.status;
        updates.status = body.status;

        if (body.status === 'confirmed') {
          updates.expires_at = null; // Bekräftad — ingen TTL
          // confirmed_at sätts av kunden vid digital klick-bekräftelse, INTE här
        }

        // Manuell/Peppol-fakturering: när en order flyttas till 'fakturerad'
        // utan att ha gått genom invoice-send (som annars sätter dessa fält),
        // stämpla fakturadatum + skickat-tidpunkt så att ordern behandlas som
        // en riktig faktura överallt (försäljningsstatistik bucketar på
        // invoice_date; gaten kräver invoice_sent_at/fakturerad). Sätts bara om
        // de saknas, så det normala flödet aldrig skrivs över.
        if (body.status === 'fakturerad') {
          const now = new Date().toISOString();
          if (!cart.invoice_date)    updates.invoice_date    = now.slice(0, 10);
          if (!cart.invoice_sent_at) updates.invoice_sent_at = now;
        }

        await logAudit(db, cart.id, 'admin', 'status_change', {
          from: oldStatus,
          to:   body.status
        });
      }
    } else {
      // Kund kan uppdatera sin anteckning eller bekräfta order
      if (body.notes_customer !== undefined) updates.customer_message = body.notes_customer;

      // ── Kund väljer leveranssätt direkt på /order/ ──────────────────
      if (body.action === 'set_delivery_mode') {
        const dm = body.delivery_mode;
        if (dm !== 'self_pickup' && dm !== 'delivery') {
          return err('Ogiltigt leveranssätt', 400);
        }
        updates.delivery_mode = dm;
        await db.update('carts', updates, 'cart_token', body.token);
        await logAudit(db, cart.id, 'customer', 'delivery_mode_set', { delivery_mode: dm });
        return ok({ ok: true, success: true, cart_id: cart.id, delivery_mode: dm });
      }

      // ── B2B: kund kompletterar fakturauppgifter ─────────────────────
      if (body.action === 'update_invoice_details') {
        // Endast B2B (samma logik som _invoice-villkor.js)
        const isB2B = cart.customer_type === 'b2b' || (!cart.customer_type && cart.customer_company);
        if (!isB2B) return err('Fakturauppgifter kan endast kompletteras för företagskunder', 403);

        // Lås redigering så snart faktura är skapad (K-nummer tilldelat)
        if (cart.invoice_number) {
          return err('Fakturan är redan skapad — kontakta oss för ändringar', 409);
        }

        const clean = (v, max = 300) =>
          (typeof v === 'string' ? v.trim().slice(0, max) : '') || null;

        if (body.customer_company !== undefined) updates.customer_company = clean(body.customer_company, 200);
        if (body.customer_orgnr !== undefined) {
          const o = clean(body.customer_orgnr, 20);
          // Lös validering: tillåt siffror, bindestreck, mellanslag (556xxx-xxxx)
          // Utländska företag har andra format — bara längden kontrolleras.
          if (o && !cart.vat_exempt && !/^[0-9][0-9\s-]{8,14}$/.test(o)) {
            return err('Ogiltigt organisationsnummer — använd format 556xxx-xxxx', 400);
          }
          updates.customer_orgnr = o;
        }
        if (body.customer_ref !== undefined) updates.customer_ref = clean(body.customer_ref, 200);
        if (body.customer_invoice_address !== undefined) {
          updates.customer_invoice_address = clean(body.customer_invoice_address, 400);
        }

        // E-faktura via e-post: återanvänder befintliga invoice_email/use_invoice_email
        if (body.invoice_email !== undefined) {
          const em = clean(body.invoice_email, 200);
          if (em && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) {
            return err('Ogiltig e-postadress för e-faktura', 400);
          }
          updates.invoice_email = em;
          updates.use_invoice_email = !!em; // toggla på automatiskt när adress angetts
        }
        if (body.use_invoice_email !== undefined) {
          updates.use_invoice_email = !!body.use_invoice_email;
        }

        // Peppol/EDI: flagga för manuell hantering
        if (body.wants_peppol !== undefined) {
          updates.wants_peppol = !!body.wants_peppol;
          if (!body.wants_peppol) updates.peppol_id = null; // rensa ID om avbockad
        }
        if (body.peppol_id !== undefined) updates.peppol_id = clean(body.peppol_id, 100);

        if (Object.keys(updates).length === 0) {
          return err('Inga giltiga fält att uppdatera', 400);
        }

        await db.update('carts', updates, 'cart_token', body.token);
        await logAudit(db, cart.id, 'customer', 'invoice_details_updated', {
          fields: Object.keys(updates),
          wants_peppol: updates.wants_peppol ?? cart.wants_peppol ?? false,
        });
        return ok({ ok: true, success: true, cart_id: cart.id, updated: Object.keys(updates) });
      }

      // ── Kund tackar nej till offerten (ordersidan) ──────────────────
      // Alltid POST från dialogen på /order/ — aldrig via GET-länk, eftersom
      // mailskannrar öppnar länkar automatiskt.
      if (body.action === 'customer_decline') {
        if (!['waiting', 'confirmed'].includes(cart.status) || cart.confirmed_at) {
          return err('Offerten kan inte längre avböjas här — kontakta oss så hjälper vi dig.', 409);
        }
        if (cart.declined_at) {
          return err('Du har redan tackat nej till offerten.', 409);
        }
        const REASONS = {
          need_changed:      'Mitt behov har förändrats',
          found_alternative: 'Jag hittade en annan lösning som passade bättre',
        };
        const reason = body.reason;
        if (!REASONS[reason]) return err('Välj en anledning', 400);
        const comment = typeof body.comment === 'string' ? body.comment.trim().slice(0, 1000) : '';
        const now = new Date().toISOString();

        await db.update('carts', {
          status:          'cancelled',
          declined_at:     now,
          decline_reason:  reason,
          decline_comment: comment || null,
          // Avbruten order sparas 90 dagar (samma som admin-avbrott nedan)
          expires_at:      new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
        }, 'cart_token', body.token);

        await logAudit(db, cart.id, 'customer', 'customer_declined', {
          from: cart.status, reason, comment: comment || null,
        });

        // Nej-svaret syns även i chatten för båda parter. Best-effort.
        const chatText = `❌ Jag tackar nej till offerten.\nAnledning: ${REASONS[reason]}${comment ? `\nKommentar: ${comment}` : ''}`;
        try {
          await db.insert('messages', {
            cart_id: cart.id, sender: 'customer', body: chatText,
            read_at: null, created_at: now,
          });
        } catch (e) {
          console.warn('DECLINE_CHAT_INSERT_WARN:', e.message);
        }

        // Intern notis till info@. Best-effort — nej-svaret är redan sparat.
        const apiKeyDecline = process.env.RESEND_API_KEY;
        if (apiKeyDecline) {
          const esc = escapeHtml;
          try {
            await sendEmail(apiKeyDecline, {
              from: MAIL_FROM,
              to: ['info@scenkonsult.se'],
              reply_to: cart.customer_email || 'info@scenkonsult.se',
              subject: `❌ Kunden tackade nej — ${cart.customer_name || ''} (${cart.id})`,
              html: htmlWrapper(`
                <div style="background:#fef2f2;border:1px solid #fca5a5;border-radius:10px;padding:14px 18px;margin-bottom:20px;">
                  <div style="color:#991b1b;font-weight:700;font-size:15px;">Kunden tackade nej till offerten</div>
                </div>
                <p style="color:#444;font-size:14px;margin:0 0 10px;"><strong>Kund:</strong> ${esc(cart.customer_name || '–')}${cart.customer_company ? ` (${esc(cart.customer_company)})` : ''}</p>
                <p style="color:#444;font-size:14px;margin:0 0 10px;"><strong>Order:</strong> ${esc(cart.id)}</p>
                ${cart.event_date ? `<p style="color:#444;font-size:14px;margin:0 0 10px;"><strong>Eventdatum:</strong> ${esc(cart.event_date)}</p>` : ''}
                <p style="color:#444;font-size:14px;margin:0 0 10px;"><strong>Anledning:</strong> ${esc(REASONS[reason])}</p>
                ${comment ? `<p style="color:#444;font-size:14px;margin:0 0 10px;"><strong>Kommentar:</strong> ${esc(comment).replace(/\n/g, '<br>')}</p>` : ''}
                <p style="margin:20px 0 0;"><a href="https://scenkonsult.se/admin/" style="background:#332885;color:#fff;padding:10px 20px;border-radius:8px;text-decoration:none;font-size:13px;font-weight:600;display:inline-block;">Gå till adminpanelen →</a></p>
              `),
              text: `Kunden tackade nej till offerten.\n\nKund: ${cart.customer_name || '–'}\nOrder: ${cart.id}\n${cart.event_date ? `Eventdatum: ${cart.event_date}\n` : ''}Anledning: ${REASONS[reason]}\n${comment ? `Kommentar: ${comment}\n` : ''}\nAdminpanel: https://scenkonsult.se/admin/`,
            });
          } catch (e) {
            console.error('DECLINE_NOTIF_ERROR:', e.message);
          }
        }

        return ok({ ok: true, success: true, cart_id: cart.id, declined_at: now, decline_reason: reason });
      }

      // Klick-orderbekräftelse — kund signerar digitalt
      if (body.action === 'customer_confirm') {
        if (!['confirmed', 'waiting'].includes(cart.status)) {
          return err('Order måste vara bekräftad av admin innan kunden kan signera', 400);
        }
        if (cart.confirmed_at) {
          return err('Ordern är redan bekräftad', 409);
        }
        // Kunden får bara godkänna den version som faktiskt är sparad. Har
        // offerten ändrats sedan sidan laddades avvisas godkännandet och
        // ordersidan laddar om. items_rev krävs — ordersidan skickar alltid med den.
        if (!body.items_rev || body.items_rev !== itemsRev(cart.items)) {
          return { statusCode: 409, headers: require('./_lib').corsHeaders,
                   body: JSON.stringify({ error: 'Offerten har uppdaterats sedan du öppnade den. Sidan laddas om så att du ser den senaste versionen.', code: 'stale' }) };
        }
        const ip = event.headers['x-forwarded-for']?.split(',')[0]?.trim()
                || event.headers['x-real-ip']
                || 'unknown';
        const ua = event.headers['user-agent'] || 'unknown';
        updates.confirmed_at           = new Date().toISOString();
        updates.confirmed_ip           = ip;
        updates.confirmed_user_agent   = ua;
        // Avtalstexten byggs av servern ur den sparade offerten — inte av
        // summan kunden råkade ha på skärmen.
        {
          const _rader = (cart.items || []).filter(i => i && !i._note && i.name);
          const _sum = _rader.reduce((s, i) => s + (i.price || 0) * (i.qty || i.quantity || 1), 0);
          updates.confirmation_text = `Order ${cart.id} bekräftad av kund. Hyresvillkor §1–§15 godkända. ` +
            `Totalt ${Math.round(_sum)} kr exkl. moms (${_rader.length} rader, version ${itemsRev(cart.items)}).`;
        }
        updates.status                 = 'confirmed';
        updates.expires_at             = null; // Bekräftad order har ingen TTL — annars dör kundlänken 21 dagar efter offerten skickades

        // Skicka intern notis till info@scenkonsult.se
      const apiKey4confirm = process.env.RESEND_API_KEY;
      if (apiKey4confirm) {
        const confirmNotifHtml = `<!DOCTYPE html><html><head><meta charset="UTF-8"></head>
<body style="margin:0;padding:0;background:#f4f4f7;font-family:'Helvetica Neue',Arial,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f7;padding:32px 16px;">
<tr><td align="center"><table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">
<tr><td style="background:#1e1850;border-radius:12px 12px 0 0;padding:20px 32px;text-align:center;">
  <p style="margin:0;color:#fff;font-size:16px;font-weight:700;">Scenkonsult Norden</p>
</td></tr>
<tr><td style="background:#fff;padding:28px 32px;border-left:1px solid #e0e0e8;border-right:1px solid #e0e0e8;">
  <div style="background:#f0fdf4;border:1px solid #86efac;border-radius:10px;padding:14px 18px;margin-bottom:20px;display:flex;align-items:center;gap:10px;">
    <span style="font-size:1.5rem;">✅</span>
    <div style="color:#166534;font-weight:700;font-size:15px;">Kund har bekräftat order!</div>
  </div>
  <p style="color:#444;font-size:14px;margin:0 0 12px;"><strong>Kund:</strong> ${escapeHtml(cart.customer_name||'–')}</p>
  <p style="color:#444;font-size:14px;margin:0 0 12px;"><strong>E-post:</strong> ${escapeHtml(cart.customer_email||'–')}</p>
  <p style="color:#444;font-size:14px;margin:0 0 12px;"><strong>Order:</strong> ${cart.id}</p>
  ${cart.event_date ? `<p style="color:#444;font-size:14px;margin:0 0 12px;"><strong>Eventdatum:</strong> ${escapeHtml(cart.event_date)}</p>` : ''}
  ${cart.event_location ? `<p style="color:#444;font-size:14px;margin:0 0 12px;"><strong>Plats:</strong> ${escapeHtml(cart.event_location)}</p>` : ''}
  <p style="margin:20px 0 0;"><a href="https://scenkonsult.se/admin/" style="background:#332885;color:#fff;padding:10px 20px;border-radius:8px;text-decoration:none;font-size:13px;font-weight:600;display:inline-block;">Gå till adminpanelen →</a></p>
</td></tr>
<tr><td style="background:#1e1850;border-radius:0 0 12px 12px;padding:14px 32px;text-align:center;">
  <p style="margin:0;color:rgba(255,255,255,0.5);font-size:11px;">Scenkonsult Norden · Grimstagatan 164, 162 58 Vällingby</p>
</td></tr>
</table></td></tr></table>
</body></html>`;
        fetch(RESEND_API, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${apiKey4confirm}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: MAIL_FROM, to: ['info@scenkonsult.se'],
            reply_to: cart.customer_email || 'info@scenkonsult.se',
            subject: `✅ Order bekräftad av kund — ${cart.customer_name||''} (${cart.id})`,
            html: confirmNotifHtml,
            text: `Order bekräftad av kund!\n\nKund: ${cart.customer_name||'–'}\nE-post: ${cart.customer_email||'–'}\nOrder: ${cart.id}\n${cart.event_date?'Datum: '+cart.event_date+'\n':''}\nAdminpanel: https://scenkonsult.se/admin/`,
          })
        }).catch(e => console.error('CONFIRM_NOTIF_ERROR:', e.message));
      }

      await logAudit(db, cart.id, 'customer', 'order_confirmed_by_customer', {
          ip, ua, text: updates.confirmation_text
        });
      }
    }

    if (Object.keys(updates).length === 0) return err('Inga giltiga fält att uppdatera', 400);

    // Uppdatera
    const matchCol = admin ? 'id' : 'cart_token';
    const matchVal = admin ? body.cart_id : body.token;
    await db.update('carts', updates, matchCol, matchVal);

    // Hantera expires_at baserat på ny status.
    // TTL ska ENBART styra obehandlade förfrågningar (status 'new') — så fort
    // en offert skickats (waiting) eller ordern gått vidare ska länken vara
    // giltig permanent tills den avbryts/avslutas, oavsett hur länge kunden
    // dröjer med sitt svar.
    const newStatus = updates.status || cart.status;
    if (newStatus === 'cancelled') {
      // Avbruten order sparas i 90 dagar (för ev. framtida TTL-städning)
      await db.update('carts', {
        expires_at: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString()
      }, 'id', cart.id);
    } else if (newStatus === 'new') {
      // Obehandlad förfrågan — 21 dagars TTL som tidigare
      try { await db.rpc('extend_cart_ttl', { cart_id: cart.id }); } catch (e) {
        // extend_cart_ttl RPC saknas — sätt expires_at direkt
        await db.update('carts', {
          expires_at: new Date(Date.now() + 21 * 24 * 60 * 60 * 1000).toISOString()
        }, 'id', cart.id).catch(() => {});
      }
    } else {
      // waiting/confirmed/completed/fakturerad m.fl. — ingen TTL
      await db.update('carts', { expires_at: null }, 'id', cart.id).catch(() => {});
    }

    // Skicka orderbekräftelsemail om status just satte till confirmed
    if (admin && body.status === 'confirmed') {
      const updatedCart = { ...cart, ...updates };
      await sendConfirmationEmail(updatedCart).catch(e =>
        console.error('CONFIRMATION_MAIL_FAILED:', e.message)
      );
    }

    // Audit
    await logAudit(db, cart.id, admin ? 'admin' : 'customer', 'cart_updated', {
      fields: Object.keys(updates)
    });

    return ok({ ok: true, success: true, cart_id: cart.id });

  } catch (e) {
    console.error('CART_UPDATE_ERROR:', e.message);
    return err('Serverfel', 500);
  }
};
