/* src/lib/faktura-mottagare.cjs
 * Vem får fakturan? EN regel för admin (bekräftelserutan) och servern
 * (invoice-send, invoice-credit), så att rutan alltid visar det som skickas.
 *
 *   1. Peppol (wants_peppol): kunden mejlas ingen faktura. PDF:en går bara till
 *      info@ som underlag — fakturan läggs in i Peppol för hand.
 *   2. Egen fakturaadress (use_invoice_email + invoice_email): bara dit.
 *      Beställaren får INTE längre en kopia — det skapade frågor om varför de
 *      fått en faktura (2026-12-16).
 *   3. Annars: beställarens e-post.
 * En kopieadress som admin själv lagt in (cc_email) gäller i fall 2 och 3.
 *
 * `bestallare` är adressen som kan få ett kort besked utan faktura. Den är null
 * när beställaren redan får själva fakturan.
 *
 * Betalningspåminnelser följer inte regeln: admin väljer mottagare i rutan
 * "Påminn om betalning". paminnelseAdresser() ger valen; förvalt är både
 * fakturaadressen och beställaren, även för Peppol-kunder.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SkFakturaMottagare = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function ren(v) { return typeof v === 'string' ? v.trim() : ''; }
  function samma(a, b) { return a.toLowerCase() === b.toLowerCase(); }

  function mottagare(cart) {
    cart = cart || {};
    var kund = ren(cart.customer_email);
    var kopia = ren(cart.cc_email);
    if (cart.wants_peppol) {
      return { peppol: true, to: null, cc: [], bestallare: kund || null };
    }
    var faktura = cart.use_invoice_email ? ren(cart.invoice_email) : '';
    var to = faktura || kund || null;
    var cc = kopia && to && !samma(kopia, to) ? [kopia] : [];
    var farRedan = !kund || [to].concat(cc).some(function (a) { return a && samma(a, kund); });
    return { peppol: false, to: to, cc: cc, bestallare: farRedan ? null : kund };
  }

  var EPOST = /^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$/;
  function arEpost(v) { return EPOST.test(ren(v)); }

  /** Adresserna på ordern, utan dubbletter: [{ adress, roll, vald }]. Fakturaadressen först. */
  function paminnelseAdresser(cart) {
    cart = cart || {};
    var ut = [];
    [[cart.invoice_email, 'Fakturaadress', !!cart.use_invoice_email],
     [cart.customer_email, 'Beställare', true],
     [cart.cc_email, 'Kopieadress', true]].forEach(function (r) {
      var a = ren(r[0]);
      if (!a) return;
      var fanns = ut.filter(function (x) { return samma(x.adress, a); })[0];
      if (fanns) { fanns.vald = fanns.vald || r[2]; return; }
      ut.push({ adress: a, roll: r[1], vald: r[2] });
    });
    return ut;
  }

  /** Svenskt Peppol-ID ur organisationsnumret: 0007:5560123456. Tomt om numret inte har tio siffror. */
  function peppolIdAvOrgnr(orgnr) {
    var s = String(orgnr || '').replace(/\D/g, '');
    return s.length === 10 ? '0007:' + s : '';
  }
  return { mottagare: mottagare, peppolIdAvOrgnr: peppolIdAvOrgnr, paminnelseAdresser: paminnelseAdresser, arEpost: arEpost };
});
