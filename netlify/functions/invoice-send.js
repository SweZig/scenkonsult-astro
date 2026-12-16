// netlify/functions/invoice-send.js
// POST { cart_id, resend?, expect_peppol?, notify_contact? } + Bearer TOKEN
// 1. Hämtar order från Supabase
// 2. Sätter K-nummer om det saknas
// 3. Genererar PDF med PDFKit
// 4. Skickar via Resend med PDF som bilaga — vem som får den avgörs av
//    src/lib/faktura-mottagare.cjs. Peppol: bara info@, kunden mejlas inte.
// 5. Uppdaterar invoice_sent_at + status → fakturerad

const { isAdmin, escapeHtml, supabase: createSupabase, logAudit, getOrCreateInvoiceNumber, isBookingFee } = require('./_lib');
const { getVillkor, betalvillkor } = require('./_invoice-villkor');
const { daySummary, dayNote, dayCell, itemQty, itemUnitPrice, lineTotalUndiscounted } = require('./_day-display');
const { mottagare } = require('../../src/lib/faktura-mottagare.cjs');
const { skickaBesked } = require('./_bestallar-besked');
const PDFDocument = require('pdfkit');
const MomsPdf = require('./_moms-pdf');
const { Moms } = MomsPdf;
const { PAGE_BOTTOM, CONT_TOP, ensureSpace, drawContinuationLabel } = require('./_pdf-paging');
let QRCode; try { QRCode = require('qrcode'); } catch(e) { QRCode = null; }

const RESEND_API = 'https://api.resend.com/emails';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const FROM       = 'Scenkonsult Norden <hej@scenkonsult.se>';
const LOGO_URL   = 'https://scenkonsult.se/logo-white.png';

function fmtKr(n) {
  return (parseInt(n) || 0).toLocaleString('sv-SE').replace(/\u00A0/g, ' ') + ' kr';
}
function fmtDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('sv-SE');
}

// ── Generera PDF ─────────────────────────────────────────────────────────────
function generatePdfBuffer(cart, invoiceNumber, logoBuffer, swishQrBuffer) {
  return new Promise((resolve, reject) => {
    const today   = new Date().toISOString().slice(0,10);
    const invDate = cart.invoice_date || today;
    // Betalningsvillkor + förfallodag: delad regel med invoice-pdf-download.
    const { terms, isForskott, dueDate } = betalvillkor(cart, invDate);

    const items     = (cart.items || []).filter(i => !i._note && i.name);
    const totalExcl = items.reduce((s,i) => s + ((i.price||0)*(i.qty||1)), 0);
    // Moms enligt orderns momsbehandling (src/lib/moms.cjs) — 0 för utländsk företagskund.
    const _tot      = MomsPdf.totalsRows(totalExcl, cart);

    // Kundtyp (b2b/b2c) — samma källa som hyresvillkoren på sida 2.
    const custType = getVillkor(cart).type;

    const doc    = new PDFDocument({ margin: 50, size: 'A4' });
    const chunks = [];
    doc.on('data', c => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const NAVY  = '#1e1850';
    const LAV   = '#c4b5f4';
    const GRAY  = '#666666';
    const W     = 495; // usable width

    // ── Header ──
    doc.rect(0, 0, 595, 70).fill(NAVY);
    if (logoBuffer) {
      try {
        doc.image(logoBuffer, 50, 12, { height: 46, fit: [120, 46] });
      } catch(e) {
        doc.fillColor('#ffffff').fontSize(16).font('Helvetica-Bold').text('SCENKONSULT NORDEN', 50, 20);
      }
    } else {
      doc.fillColor('#ffffff').fontSize(16).font('Helvetica-Bold').text('SCENKONSULT NORDEN', 50, 20);
    }
    doc.fillColor('rgba(255,255,255,0.6)').fontSize(8).font('Helvetica')
       .text('Grimstagatan 164 · 162 58 Vällingby · 072-448 10 00 · scenkonsult.se', 50, 54);

    doc.moveDown(3);

    // ── FAKTURA rubrik ──
    doc.fillColor(NAVY).fontSize(22).font('Helvetica-Bold').text('FAKTURA', 50, 90);
    MomsPdf.drawVatSubtitle(doc, cart, 50, 114);
    doc.moveDown(0.5);

    // ── Info-kolumner ──
    const infoY = 130;
    doc.fontSize(8).font('Helvetica').fillColor(GRAY).text('Fakturanummer', 50, infoY);
    doc.fontSize(12).font('Helvetica-Bold').fillColor(NAVY).text(invoiceNumber, 50, infoY + 10);

    doc.fontSize(8).font('Helvetica').fillColor(GRAY).text('Fakturadatum', 50, infoY + 30);
    doc.fontSize(10).font('Helvetica').fillColor('#1a1a2e').text(fmtDate(invDate), 50, infoY + 40);

    doc.fontSize(8).font('Helvetica').fillColor(GRAY).text('Förfallodag', 50, infoY + 58);
    doc.fontSize(10).font('Helvetica-Bold').fillColor('#1a1a2e').text(isForskott ? 'Innan eller i samband med utlämning' : fmtDate(dueDate), 50, infoY + 68);

    // Kund (höger kolumn)
    const cx = 300;
    doc.fontSize(8).font('Helvetica').fillColor(GRAY).text('Kund', cx, infoY);
    const displayName = cart.customer_company
      ? cart.customer_name + '\n' + cart.customer_company
      : cart.customer_name || '—';
    doc.fontSize(12).font('Helvetica-Bold').fillColor('#1a1a2e').text(cart.customer_name || '—', cx, infoY + 10);
    let ky = infoY + 26;
    if (cart.customer_company) {
      doc.fontSize(10).font('Helvetica').fillColor('#1a1a2e').text(cart.customer_company, cx, ky);
      ky += 14;
    }
    if (cart.customer_orgnr) {
      doc.fontSize(9).font('Helvetica').fillColor(GRAY).text('Org.nr: ' + cart.customer_orgnr, cx, ky);
      ky += 14;
    }
    // Svensk B2B: momsreg.nr härlett ur org.nr. Momsfri utländsk kund: VAT-nr + land.
    ky = MomsPdf.drawCustomerVat(doc, cart, cx, ky, { b2b: custType === 'b2b' });
    if (cart.customer_address || cart.event_location) {
      doc.fontSize(9).fillColor(GRAY).text(cart.customer_address || cart.event_location, cx, ky);
      ky += 14;
    }
    if (cart.customer_ref) {
      doc.fontSize(9).fillColor(GRAY).text('Er ref: ' + cart.customer_ref, cx, ky);
      ky += 14;
    }
    // Vår referens moved above (before tableY calculation)

    // Vår referens (alltid sist i höger kolumn)
    doc.fontSize(8).font('Helvetica').fillColor(GRAY).text('Vår referens', cx, ky + 4);
    doc.fontSize(9).font('Helvetica').fillColor('#1a1a2e').text(cart.invoice_ref || 'Per S', cx, ky + 16);

    // Eventdatum + hyresperiod — placeras under BÅDA kolumnerna
    const leftBottom  = infoY + 80;        // vänster kolumn slutar ~rad 3 (förfallodag)
    const rightBottom = ky + 32;           // höger kolumn + vår referens + värde
    const minTableY   = Math.max(leftBottom, rightBottom) + 20;
    let tableY = Math.max(minTableY, 260); // absolut minimum 260
    if (cart.event_date) {
      const dlTime = cart.delivery_time || '13:00';
      const rtTime = cart.return_time || '11:00';
      const periodText = `Hyresperiod: utlämning ${fmtDate(cart.event_date)} kl ${dlTime}  ·  återlämning ${fmtDate(cart.return_date || cart.event_date)} kl ${rtTime}`;
      doc.fontSize(9).font('Helvetica').fillColor(GRAY)
         .text(periodText, 50, tableY - 22, { width: W });
    }

    // ── Produkttabell ──
    // Kolumner: Artikelnr | Produkt / Tjänst | Antal | À-pris | Delsumma
    // Två lägen: är varje rad 1 hyresdygn ritas tabellen exakt som förut.
    // Se _day-display.js för varför à-priset visas per dygn i flerdygnsläget.
    const _daySum = daySummary(items);
    const MULTI = _daySum.hasMultiDay;

    const ARTNO_W = MULTI ? 82 : 95;
    const DAY_W   = MULTI ? 34 : 0;
    const QTY_W   = 40;
    const UNIT_W  = MULTI ? 64 : 70;
    const SUM_W   = MULTI ? 74 : 70;
    const NAME_W  = W - ARTNO_W - QTY_W - DAY_W - UNIT_W - SUM_W;

    const colW = MULTI
      ? [ARTNO_W, NAME_W, QTY_W, DAY_W, UNIT_W, SUM_W]
      : [ARTNO_W, NAME_W, QTY_W, UNIT_W, SUM_W];
    const cols = colW.reduce((acc, w, i) => {
      acc.push(i === 0 ? 50 : acc[i - 1] + colW[i - 1]);
      return acc;
    }, []);

    // Tabellhuvud — ritas om överst på varje fortsättningssida
    const TABLE_HEADERS = MULTI
      ? ['Artikelnr', 'Produkt / Tjänst', 'Antal', 'Dygn', 'Pris/dygn', 'Delsumma']
      : ['Artikelnr', 'Produkt / Tjänst', 'Antal', 'À-pris', 'Delsumma'];
    const drawTableHeader = (y) => {
      doc.rect(50, y, W, 20).fill('#f4f4f7');
      doc.fontSize(8).font('Helvetica-Bold').fillColor(GRAY);
      TABLE_HEADERS.forEach((h, i) => {
        const align = i <= 1 ? 'left' : 'right';
        doc.text(h, cols[i] + 4, y + 6, { width: colW[i] - 8, align });
      });
    };
    // Ram runt tabellsegmentet på aktuell sida
    const strokeTableSegment = (top, bottom) => {
      doc.rect(50, top, W, bottom - top).lineWidth(1).stroke('#e0e0e8');
      doc.moveTo(50, top + 20).lineTo(50 + W, top + 20).stroke('#e0e0e8');
    };
    const CONT_LABEL = `Faktura ${invoiceNumber}`;
    drawTableHeader(tableY);

    // Rows
    let ry = tableY + 20;
    let segTop = tableY;   // överkant på tabellsegmentet på aktuell sida
    let stripe = 0;        // zebra räknas om per sida
    items.forEach((item, idx) => {
      const qty  = itemQty(item);
      const sum  = (item.price || 0) * qty;
      const artno = item.artno || item.id || '';
      const note = MULTI ? dayNote(item) : '';
      const full = lineTotalUndiscounted(item);
      const rabatterad = MULTI && full > sum;
      const rowH = note ? 27 : 18;

      // Får inte raden plats: stäng ramen, ny sida, rita tabellhuvudet igen
      if (ry + rowH > PAGE_BOTTOM) {
        strokeTableSegment(segTop, ry);
        doc.addPage();
        drawContinuationLabel(doc, CONT_LABEL, GRAY);
        segTop = CONT_TOP;
        drawTableHeader(segTop);
        ry = segTop + 20;
        stripe = 0;
      }

      if (stripe++ % 2 === 1) doc.rect(50, ry, W, rowH).fill('#fafafa');
      doc.fontSize(8).font('Helvetica').fillColor(GRAY);
      doc.text(artno, cols[0] + 4, ry + 5, { width: colW[0] - 8, align: 'left' });
      doc.fontSize(9).font('Helvetica').fillColor('#1a1a2e');
      doc.text(item.name || '—', cols[1] + 4, ry + 4, { width: colW[1] - 8, align: 'left' });
      if (note) {
        doc.fontSize(7).font('Helvetica').fillColor(GRAY);
        doc.text(note, cols[1] + 4, ry + 15, { width: colW[1] - 8, align: 'left' });
        doc.fontSize(9).font('Helvetica').fillColor('#1a1a2e');
      }

      let c = 2;
      doc.text(String(qty), cols[c] + 4, ry + 4, { width: colW[c] - 8, align: 'right' }); c++;
      if (MULTI) {
        doc.text(dayCell(item), cols[c] + 4, ry + 4, { width: colW[c] - 8, align: 'right' }); c++;
      }
      doc.text(fmtKr(MULTI ? itemUnitPrice(item) : item.price), cols[c] + 4, ry + 4, { width: colW[c] - 8, align: 'right' }); c++;

      if (rabatterad) {
        const txt = fmtKr(full);
        doc.fontSize(7.5).fillColor('#a49dc4');
        doc.text(txt, cols[c] + 4, ry + 3, { width: colW[c] - 8, align: 'right' });
        const tw = doc.widthOfString(txt);
        const x2 = cols[c] + colW[c] - 4;
        doc.moveTo(x2 - tw, ry + 7).lineTo(x2, ry + 7).lineWidth(0.6).stroke('#a49dc4');
        doc.fontSize(9).font('Helvetica-Bold').fillColor('#1a1a2e');
        doc.text(fmtKr(sum), cols[c] + 4, ry + 13, { width: colW[c] - 8, align: 'right' });
        doc.font('Helvetica');
      } else {
        doc.text(fmtKr(sum), cols[c] + 4, ry + 4, { width: colW[c] - 8, align: 'right' });
      }
      ry += rowH;
    });

    // Ram runt sista tabellsegmentet
    strokeTableSegment(segTop, ry);

    // Totals
    ry += 8;
    const totals = [];
    if (MULTI && _daySum.rabatt > 0) {
      totals.push([`Ordinarie pris, ${_daySum.maxDays} dygn`, fmtKr(_daySum.ordinarie), '#a49dc4', 'Helvetica']);
      totals.push(['Flerdygnsrabatt', '-' + fmtKr(_daySum.rabatt), '#2f8f52', 'Helvetica-Bold']);
    }
    totals.push(['Summa exkl. moms', fmtKr(totalExcl), GRAY, 'Helvetica']);
    _tot.rows.forEach(([l, a, c, f]) => totals.push([l, fmtKr(a), c, f]));
    // Hela summablocket (och ev. momsnotis) på samma sida
    const totalsH = totals.reduce((h, t) => h + (t[3] === 'Helvetica-Bold' ? 18 : 14), 0) + MomsPdf.noticeHeight(cart);
    ry = ensureSpace(doc, ry, totalsH, () => drawContinuationLabel(doc, CONT_LABEL, GRAY));
    totals.forEach(([label, amount, color, font]) => {
      doc.fontSize(font === 'Helvetica-Bold' ? 11 : 9).font(font).fillColor(color);
      doc.text(label,  50,   ry, { width: W - 80, align: 'right' });
      doc.text(amount, 50,   ry, { width: W,      align: 'right' });
      ry += font === 'Helvetica-Bold' ? 18 : 14;
    });
    ry = MomsPdf.drawVatNotice(doc, cart, ry, W);

    // Betalningsblock + tackrad (~200 pt med Swish-QR) får inte delas mellan sidor
    ry = ensureSpace(doc, ry, 16 + 10 + (swishQrBuffer ? 170 : 90) + 22,
      () => drawContinuationLabel(doc, CONT_LABEL, GRAY)) ;
    // ── Betalningsinformation + Avsändare (samma höjd) ──
    ry += 16;
    doc.moveTo(50, ry).lineTo(50 + W, ry).lineWidth(1).stroke(LAV);
    ry += 10;
    const payY = ry; // fast startpunkt för båda kolumnerna

    // Vänster: Betalningsinformation
    doc.fontSize(8).font('Helvetica-Bold').fillColor(GRAY).text('Betalningsinformation', 50, payY);
    doc.fontSize(9).font('Helvetica').fillColor('#1a1a2e');
    doc.text('Bankgiro: 5132-0646', 50, payY + 12);
    doc.text('Swish: 123 136 59 07', 50, payY + 24);
    doc.text(isForskott ? 'Betalningsvillkor: Förskott (betalas före utlämning)' : `Betalningsvillkor: ${terms} dagar netto`, 50, payY + 36);

    // Förskottsnotis för privatpersoner och organisationer (B2C) — visas bara
    // när fakturan faktiskt är förskott, så texten inte motsäger ett ev. nettovillkor.
    let payExtra = 0;
    if (custType === 'b2c' && isForskott) {
      doc.fontSize(8).font('Helvetica-Oblique').fillColor(GRAY).text(
        'För privatpersoner och organisationer tillämpar vi förskottsbetalning via Bankgiro, Swish eller kortbetalning.',
        50, payY + 50, { width: 230 }
      );
      payExtra = 22;
    }

    // Swish QR-kod
    if (swishQrBuffer) {
      doc.fontSize(7).font('Helvetica').fillColor(GRAY).text('Betala med Swish', 50, payY + 54 + payExtra);
      doc.image(swishQrBuffer, 50, payY + 64 + payExtra, { width: 72, height: 72 });
    }

    // Höger: Avsändare (exakt samma y-värde)
    doc.fontSize(8).font('Helvetica-Bold').fillColor(GRAY).text('Avsändare', 300, payY);
    doc.fontSize(9).font('Helvetica').fillColor('#1a1a2e')
       .text('Scenkonsult Norden (Sigvardsson Consulting AB)', 300, payY + 12)
       .text(MomsPdf.SELLER_LINE, 300, payY + 24)
       .text('Vinsta Skolgränd 4, 162 70 Vällingby', 300, payY + 36);

    // Footer — direkt under betalningsinfo + QR-kod
    ry = payY + (swishQrBuffer ? 148 + payExtra : Math.max(60, 50 + payExtra));
    doc.moveTo(50, ry).lineTo(50 + W, ry).lineWidth(0.5).stroke('#e0e0e8');
    doc.fontSize(8).font('Helvetica').fillColor(GRAY)
       .text('Tack för ditt förtroende! Frågor? Ring 072-448 10 00 eller maila info@scenkonsult.se',
             50, ry + 8, { width: W, align: 'center' });

    // ── Sida 2: Hyresvillkor — anpassade efter kundtyp (B2C/B2B) ─────────────
    doc.addPage();

    const { villkor, heading, subhead } = getVillkor(cart);

    // Header sida 2
    doc.rect(0, 0, 595, 50).fill(NAVY);
    doc.fillColor('#ffffff').fontSize(13).font('Helvetica-Bold')
       .text(heading, 50, 16);
    doc.fillColor('rgba(255,255,255,0.55)').fontSize(8).font('Helvetica')
       .text(subhead, 50, 34);

    let vy = 68;

    villkor.forEach(([title, text]) => {
      if (vy > 748) return; // Hoppa om vi riskerar att krocka med footer
      // Rubrik
      doc.rect(50, vy, W, 16).fill('#f0eeff');
      doc.fontSize(9).font('Helvetica-Bold').fillColor(NAVY)
         .text(title, 54, vy + 4, { width: W - 8 });
      vy += 18;
      // Brödtext
      doc.fontSize(8).font('Helvetica').fillColor('#333333')
         .text(text, 54, vy, { width: W - 8, lineGap: 1.5 });
      const textHeight = doc.heightOfString(text, { width: W - 8, lineGap: 1.5 });
      vy += textHeight + 8;
    });

    // Footer sida 2 — inom A4 usable area (margin:50 → max y ≈ 791)
    doc.moveTo(50, 762).lineTo(545, 762).lineWidth(0.5).stroke('#c4b5f4');
    doc.fontSize(7.5).font('Helvetica').fillColor(GRAY)
       .text(
         'Scenkonsult Norden (Sigvardsson Consulting AB)  ·  Org.nr 559068-4931  ·  Vinsta Skolgränd 4, 162 70 Vällingby  ·  info@scenkonsult.se',
         50, 770, { width: W, align: 'center' }
       );

    doc.end();
  });
}

// ── Skicka via Resend ─────────────────────────────────────────────────────────
async function sendInvoiceEmail(apiKey, cart, invoiceNumber, pdfBuffer, m) {
  const invoiceToEmail = m.to;
  const ccList = m.cc;
  const items     = (cart.items||[]).filter(i=>!i._note && i.name);
  const totalExcl = items.reduce((s,i)=>s+((i.price||0)*(i.qty||1)),0);
  const totalIncl = Moms.inclOf(totalExcl, cart);
  const _vat      = Moms.info(cart);
  const amountTxt = `${totalIncl.toLocaleString('sv-SE')} kr ${_vat.exempt ? '(ingen svensk moms)' : '(inkl. moms)'}`;

  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"></head>
<body style="margin:0;padding:0;background:#f4f4f7;font-family:'Helvetica Neue',Arial,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f7;padding:32px 16px;">
<tr><td align="center"><table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">
<tr><td style="background:#1e1850;border-radius:12px 12px 0 0;padding:24px 32px;text-align:center;">
  <img src="${LOGO_URL}" alt="Scenkonsult Norden" width="90" style="display:block;margin:0 auto 10px;height:auto;" />
  <p style="margin:0;color:rgba(255,255,255,0.6);font-size:12px;">Scen · Ljud · Bild · Ljus · DJ — Stockholm sedan 1986</p>
</td></tr>
<tr><td style="background:#fff;padding:32px;border-left:1px solid #e0e0e8;border-right:1px solid #e0e0e8;">
  <h2 style="color:#1e1850;margin:0 0 12px;">Faktura ${invoiceNumber}</h2>
  <p style="color:#444;line-height:1.7;margin:0 0 16px;">Hej ${escapeHtml(cart.customer_name || '')}!</p>
  <p style="color:#444;line-height:1.7;margin:0 0 16px;">Tack för att du valde Scenkonsult Norden. Bifogat finner du faktura <strong>${invoiceNumber}</strong>.</p>
  <p style="color:#444;font-size:14px;margin:0 0 4px;"><strong>Att betala:</strong> ${amountTxt}</p>${_vat.exempt ? `\n  <p style="color:#666;font-size:13px;margin:0 0 4px;">${escapeHtml(_vat.notice.sv)}<br><em>${escapeHtml(_vat.notice.en)}</em></p>` : ''}
  <p style="color:#666;font-size:13px;margin:0 0 20px;">Bankgiro 5132-0646 · Swish 123 136 59 07</p>
  <p style="color:#888;font-size:12px;margin:0;">Frågor? Ring <a href="tel:0724481000" style="color:#1e1850;">072-448 10 00</a> eller svara på detta mail.</p>
</td></tr>
<tr><td style="background:#1e1850;border-radius:0 0 12px 12px;padding:16px 32px;text-align:center;">
  <p style="margin:0;color:rgba(255,255,255,0.5);font-size:11px;">Scenkonsult Norden · Grimstagatan 164, 162 58 Vällingby</p>
</td></tr>
</table></td></tr></table>
</body></html>`;

  const plain = `Faktura ${invoiceNumber} från Scenkonsult Norden\n\nHej ${cart.customer_name||''}!\n\nBifogat finner du faktura ${invoiceNumber}.\nAtt betala: ${amountTxt}\n${_vat.exempt ? _vat.notice.sv + '\n' + _vat.notice.en + '\n' : ''}\nFrågor? Ring 072-448 10 00.\n\n---\nScenkonsult Norden`;

  // Skicka till kund — aldrig vid Peppol, då finns ingen mottagare
  const res = m.peppol ? null : await fetch(RESEND_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
    body: JSON.stringify({
      from: FROM, to: [invoiceToEmail],
      ...(ccList.length ? { cc: ccList } : {}),
      reply_to: 'info@scenkonsult.se',
      subject:  `Faktura ${invoiceNumber} — Scenkonsult Norden`,
      html, text: plain,
      attachments: [{
        filename: `Faktura_${invoiceNumber}_Scenkonsult.pdf`,
        content:  pdfBuffer.toString('base64'),
      }],
    }),
  });
  if (res && !res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);

  // Internt filnamn efter kunden (Faktura_K2186_Valter_Meyerhoffer.pdf) så att
  // kopiorna i info-inkorgen går att söka på kund. Kunden får fortfarande
  // Faktura_Kxxxx_Scenkonsult.pdf. ASCII-translitterering: åäö och mellanslag i
  // bilagenamn hanteras olika av mailklienter och Windows.
  const custSlug = (cart.customer_name || cart.customer_company || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/Æ/g, 'AE').replace(/æ/g, 'ae').replace(/Ø/g, 'O').replace(/ø/g, 'o').replace(/ß/g, 'ss')
    .replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60);
  const internalFilename = `Faktura_${invoiceNumber}_${custSlug || 'Scenkonsult'}.pdf`;

  // Offert skapad + ledtid till faktura (för leadtime-statistik)
  const sthlmDate = d => new Date(d).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });
  const quoteCreated = cart.created_at ? sthlmDate(cart.created_at) : null;
  const leadDays = cart.created_at
    ? Math.round((new Date(sthlmDate(Date.now())) - new Date(quoteCreated)) / 86400000)
    : null;

  // Intern kopia med tydlig ämnesrad (fire-and-forget)
  const internalHtml = `<!DOCTYPE html><html><head><meta charset="UTF-8"></head>
<body style="margin:0;padding:0;background:#f4f4f7;font-family:'Helvetica Neue',Arial,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f7;padding:32px 16px;">
<tr><td align="center"><table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">
<tr><td style="background:#1e1850;border-radius:12px 12px 0 0;padding:24px 32px;text-align:center;">
  <img src="${LOGO_URL}" alt="Scenkonsult Norden" width="90" style="display:block;margin:0 auto 10px;height:auto;" />
  <p style="margin:0;color:rgba(255,255,255,0.6);font-size:12px;">Scen · Ljud · Bild · Ljus · DJ — Stockholm sedan 1986</p>
</td></tr>
<tr><td style="background:#fff;padding:32px;border-left:1px solid #e0e0e8;border-right:1px solid #e0e0e8;">
  <h2 style="color:#1e1850;margin:0 0 12px;">Faktura ${invoiceNumber} — ${m.peppol ? 'lägg in i Peppol' : 'skickad'}</h2>
  <p style="color:#444;line-height:1.7;margin:0 0 16px;">${m.peppol ? `Kunden har inte mejlats. Lägg in faktura <strong>${invoiceNumber}</strong> i Peppol till:` : `Faktura <strong>${invoiceNumber}</strong> har skickats till:`}</p>
  <p style="background:#f4f4f7;border-radius:6px;padding:10px 14px;font-size:15px;font-weight:700;color:#1e1850;margin:0 0 20px;">${m.peppol ? escapeHtml(cart.peppol_id || 'Peppol-ID saknas — fråga kunden') : escapeHtml([invoiceToEmail, ...ccList].join(', '))}</p>
  <p style="color:#444;font-size:14px;margin:0 0 4px;"><strong>Kund:</strong> ${escapeHtml(cart.customer_name || '—')}${cart.customer_company ? ' / ' + escapeHtml(cart.customer_company) : ''}</p>
  <p style="color:#444;font-size:14px;margin:0 0 4px;"><strong>Belopp:</strong> ${amountTxt}</p>
  <p style="color:#444;font-size:14px;margin:0 0 4px;"><strong>Cart-ID:</strong> ${cart.id}</p>
  <p style="color:#444;font-size:14px;margin:0;"><strong>Offert skapad:</strong> ${quoteCreated || '—'}${leadDays !== null ? ` <span style="color:#888;font-size:12px">(ledtid ${leadDays} ${leadDays === 1 ? 'dag' : 'dagar'} till faktura)</span>` : ''}</p>
</td></tr>
<tr><td style="background:#1e1850;border-radius:0 0 12px 12px;padding:16px 32px;text-align:center;">
  <p style="margin:0;color:rgba(255,255,255,0.5);font-size:11px;">Scenkonsult Norden · Grimstagatan 164, 162 58 Vällingby</p>
</td></tr>
</table></td></tr></table>
</body></html>`;

  // Intern kopia — 600 ms efter kundmailet (Resends rate limit). Fel loggas
  // men stoppar inte svaret.
  if (!m.peppol) await sleep(600);
  const intern = fetch(RESEND_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
    body: JSON.stringify({
      from: FROM, to: ['info@scenkonsult.se'],
      reply_to: cart.customer_email || 'info@scenkonsult.se',
      subject: m.peppol ? `Lägg in i Peppol: faktura ${invoiceNumber} — ${cart.customer_company || cart.customer_name || cart.id}` : `Faktura ${invoiceNumber} skickad → ${invoiceToEmail}`,
      html: internalHtml,
      text: `Faktura ${invoiceNumber} ${m.peppol ? `ska läggas in i Peppol: ${cart.peppol_id || 'Peppol-ID saknas'} (kunden har inte mejlats)` : `skickad till: ${[invoiceToEmail, ...ccList].join(', ')}`}\nKund: ${cart.customer_name||'—'}\nCart-ID: ${cart.id}\nOffert skapad: ${quoteCreated || '—'}${leadDays !== null ? ` (ledtid ${leadDays} d)` : ''}`,
      attachments: [{
        filename: internalFilename,
        content:  pdfBuffer.toString('base64'),
      }],
    }),
  });
  if (m.peppol) {
    // Enda exemplaret av underlaget — misslyckas det ska fakturan inte
    // markeras som registrerad.
    const r = await intern;
    if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
    return;
  }
  await intern.catch(e => console.error('INVOICE_INTERNAL_COPY_ERROR:', e.message));
}

// ── Handler ───────────────────────────────────────────────────────────────────
exports.handler = async (event) => {
  const headers = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' };
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method not allowed' }) };

  if (!isAdmin(event))
    return { statusCode: 401, headers, body: JSON.stringify({ error: 'Ej behörig' }) };

  let body;
  try { body = JSON.parse(event.body || '{}'); }
  catch { return { statusCode: 400, headers, body: JSON.stringify({ error: 'Ogiltigt JSON' }) }; }

  const { cart_id, resend, override_invoice_number, expect_peppol, notify_contact } = body;
  if (!cart_id) return { statusCode: 400, headers, body: JSON.stringify({ error: 'cart_id krävs' }) };

  // Validera ev. override-nummer
  let overrideNum = null;
  if (override_invoice_number) {
    if (typeof override_invoice_number !== 'string' || !/^K\d+$/.test(override_invoice_number)) {
      return { statusCode: 400, headers, body: JSON.stringify({ error: 'Ogiltigt override_invoice_number (förväntat K + siffror)' }) };
    }
    overrideNum = override_invoice_number;
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { statusCode: 500, headers, body: JSON.stringify({ error: 'RESEND_API_KEY saknas' }) };

  try {
    const db = createSupabase();
    const { data: cart, error } = await db.from('carts').select('*').eq('id', cart_id).single();
    if (error || !cart) return { statusCode: 404, headers, body: JSON.stringify({ error: 'Order hittades inte' }) };
    const m = mottagare(cart);
    // Admin har godkänt ett visst skickesätt i bekräftelserutan. Har ordern
    // ändrats sedan dess: stoppa hellre än att mejla fel personer.
    if (typeof expect_peppol === 'boolean' && expect_peppol !== m.peppol)
      return { statusCode: 409, headers, body: JSON.stringify({ error: 'Skickesättet har ändrats på ordern. Ladda om och försök igen.' }) };
    if (!m.peppol && !m.to) return { statusCode: 400, headers, body: JSON.stringify({ error: 'Kunden saknar e-postadress' }) };
    // Momsfri faktura kräver kompletta uppgifter (VAT-nr för EU, land) — annars
    // blir fakturan felaktig. Stoppa hellre här än skicka den.
    const momsFel = Moms.validate(cart);
    if (momsFel) return { statusCode: 400, headers, body: JSON.stringify({ error: 'Momsuppgifter: ' + momsFel }) };

    let invoiceNumber;
    if (overrideNum) {
      // Admin har valt ett specifikt fakturanummer i dialogen — applicera atomiskt
      await db.update('carts', { invoice_number: overrideNum }, 'id', cart.id);
      await logAudit(db, cart.id, 'admin', 'invoice_number_override', { number: overrideNum, was: cart.invoice_number || null });
      invoiceNumber = overrideNum;
    } else {
      invoiceNumber = await getOrCreateInvoiceNumber(db, cart);
    }
    cart.invoice_number = invoiceNumber;

    // ── Auto-lägg bokningsavgift 49 kr om ingen bokningsavgift finns ─────
    // Regel: har korgen redan någon bokningsavgift-rad (id fakturaavgift-*,
    // SK-TJN-0003*, eller namn "Bokningsavgift"/"Fakturaavgift"), hoppa över.
    // Annars lägg till SK-TJN-0003-49 (49 kr bokningsavgift) och uppdatera DB.
    const existingItems = Array.isArray(cart.items) ? cart.items : [];
    const hasFakturaavgift = existingItems.some(isBookingFee);
    if (!hasFakturaavgift) {
      const feeItem = {
        id:       'fakturaavgift-49',
        name:     'Bokningsavgift',
        price:    49,
        qty:      1,
        type:     'service',
        category: 'Tjänster',
        artno:    'SK-TJN-0003-49',
      };
      cart.items = [...existingItems, feeItem];
      try {
        await db.update('carts', { items: cart.items }, 'id', cart.id);
        await logAudit(db, cart.id, 'system', 'invoice_fee_autoadded', { price: 49 });
        console.log('INVOICE_FEE_AUTOADDED:', cart.id);
      } catch (e) {
        console.error('INVOICE_FEE_AUTOADD_ERROR:', e.message);
        // Fortsätt ändå — fakturan blir korrekt även om DB-uppdateringen misslyckas
      }
    }

    let logoBuffer = null;
    try {
      const logoRes = await fetch('https://scenkonsult.se/logo-white.png');
      if (logoRes.ok) logoBuffer = Buffer.from(await logoRes.arrayBuffer());
    } catch(e) { /* fortsätt utan logo */ }

    // Generera Swish QR — format per Swish C2B spec (avsnitt 6.1):
    // C<nummer>;<belopp med komma>;<meddelande>;<lock_mask>
    let swishQrBuffer = null;
    if (QRCode) {
      try {
        const items     = (cart.items||[]).filter(i=>!i._note&&i.name);
        const totalExcl = items.reduce((s,i)=>s+((i.price||0)*(i.qty||1)),0);
        const totalIncl = Math.ceil(totalExcl * Moms.factor(cart));
        // Belopp med 2 decimaler, komma som decimalseparator
        const amountStr = totalIncl.toFixed(2).replace('.', ',');
        // Meddelande URL-encodat (fakturanummer), lock_mask=0 = inget är redigerbart
        const msg = encodeURIComponent(invoiceNumber);
        const swishContent = `C1231365907;${amountStr};${msg};0`;
        const qrPng = await QRCode.toBuffer(swishContent, { type: 'png', width: 200, margin: 2, errorCorrectionLevel: 'M' });
        swishQrBuffer = qrPng;
      } catch(e) { console.error('SWISH_QR_ERROR:', e.message); }
    }

    const pdfBuffer = await generatePdfBuffer({ ...cart, invoice_number: invoiceNumber }, invoiceNumber, logoBuffer, swishQrBuffer);
    await sendInvoiceEmail(apiKey, cart, invoiceNumber, pdfBuffer, m);

    const now = new Date().toISOString();
    await db.update('carts', { invoice_number: invoiceNumber, invoice_sent_at: now }, 'id', cart_id);
    // Status → fakturerad bara vid första utskick (inte vid omsändning)
    if (!resend) {
      const supaUrl = process.env.SUPABASE_URL;
      const supaKey = process.env.SUPABASE_SERVICE_KEY;
      await fetch(`${supaUrl}/rest/v1/carts?id=eq.${encodeURIComponent(cart_id)}`, {
        method: 'PATCH',
        headers: { apikey: supaKey, Authorization: `Bearer ${supaKey}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ status: 'fakturerad' })
      });
    }
    await logAudit(db, cart_id, 'admin', resend ? 'invoice_resent' : 'invoice_sent', {
      invoice_number: invoiceNumber,
      to: m.peppol ? `Peppol ${cart.peppol_id || '(ID saknas)'}` : [m.to, ...m.cc].join(', '),
    });

    // Besked till beställaren — sist, så att ett fel här aldrig stoppar fakturan
    let notified = null;
    if (notify_contact === true && m.bestallare) {
      try {
        await sleep(600);
        await skickaBesked(apiKey, FROM, m.bestallare, { namn: cart.customer_name, invoiceNumber, peppol: m.peppol, to: m.to });
        notified = m.bestallare;
        await logAudit(db, cart_id, 'admin', 'invoice_contact_notified', { to: notified });
      } catch (e) { console.error('INVOICE_NOTIFY_ERROR:', e.message); }
    }

    console.log('INVOICE_SENT:', JSON.stringify({ cart_id, invoice_number: invoiceNumber }));
    return { statusCode: 200, headers, body: JSON.stringify({ ok: true, invoice_number: invoiceNumber, peppol: m.peppol, to: m.to, notified, notify_failed: notify_contact === true && !!m.bestallare && !notified }) };

  } catch (err) {
    console.error('INVOICE_ERROR:', err.message, err.stack);
    return { statusCode: 500, headers, body: JSON.stringify({ error: err.message }) };
  }
};
