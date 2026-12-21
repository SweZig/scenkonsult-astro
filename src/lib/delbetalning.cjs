/* src/lib/delbetalning.cjs
 * Delbetalningar på en faktura. EN regel för admin (Faktura-fliken och rutan
 * "Påminn om betalning") och servern (cart-update, invoice-reminder-send),
 * så att påminnelsen alltid gäller det belopp som faktiskt är kvar.
 *
 * Inbetalningarna står i carts.invoice_payments (JSONB):
 *   [{ belopp_ore, datum: 'YYYY-MM-DD', notering, registrerad: ISO }]
 * Belopp i öre som heltal — en delbetalning kan vara 1 234,50 kr.
 *
 * Kvar att betala = fakturabelopp (inkl. moms, som på fakturan)
 *                 + påminnelse-/inkassoavgifter
 *                 − inbetalt.
 * Inbetalningar dras alltså av från hela skulden; avgifterna ligger kvar
 * ovanpå så länge något är obetalt.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SkDelbetalning = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_RADER = 50;

  /** "1 234,50" / "1234.5" / 1234.5 → 123450 öre. Ogiltigt → NaN. */
  function tillOre(v) {
    if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 100) : NaN;
    var s = String(v == null ? '' : v).replace(/[\s\u00a0]/g, '').replace(/kr$/i, '').replace(',', '.');
    if (!/^-?\d+(\.\d{1,2})?$/.test(s)) return NaN;
    return Math.round(parseFloat(s) * 100);
  }

  /** 123450 → "1 234,50 kr", 120000 → "1 200 kr". Vanligt mellanslag (PDF-säkert). */
  function kr(ore) {
    var o = Math.round(Number(ore) || 0);
    var neg = o < 0; o = Math.abs(o);
    var hel = Math.floor(o / 100), rest = o % 100;
    var s = String(hel).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return (neg ? '-' : '') + s + (rest ? ',' + (rest < 10 ? '0' : '') + rest : '') + ' kr';
  }

  function arDatum(d) {
    if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
    var t = new Date(d + 'T00:00:00Z');
    return !isNaN(t) && t.toISOString().slice(0, 10) === d;
  }

  /** En rad i rätt form, eller null. */
  function normRad(r) {
    if (!r || typeof r !== 'object') return null;
    var ore = r.belopp_ore !== undefined ? Math.round(Number(r.belopp_ore)) : tillOre(r.belopp);
    if (!Number.isFinite(ore) || ore <= 0) return null;
    if (!arDatum(r.datum)) return null;
    return {
      belopp_ore: ore,
      datum: r.datum,
      notering: typeof r.notering === 'string' ? r.notering.trim().slice(0, 200) : '',
      registrerad: typeof r.registrerad === 'string' ? r.registrerad : new Date().toISOString(),
    };
  }

  /** Hela listan normaliserad, sorterad på datum. Ogiltiga rader tas bort. */
  function norm(list) {
    if (!Array.isArray(list)) return [];
    return list.map(normRad).filter(Boolean)
      .sort(function (a, b) { return a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : 0; });
  }

  /** Felmeddelande för en lista som admin skickat, eller ''. */
  function validera(list) {
    if (!Array.isArray(list)) return 'Inbetalningarna måste vara en lista';
    if (list.length > MAX_RADER) return 'Högst ' + MAX_RADER + ' inbetalningar per faktura';
    for (var i = 0; i < list.length; i++) {
      var r = list[i] || {};
      var ore = r.belopp_ore !== undefined ? Number(r.belopp_ore) : tillOre(r.belopp);
      if (!Number.isFinite(ore) || ore <= 0) return 'Inbetalning ' + (i + 1) + ': beloppet måste vara större än 0';
      if (!arDatum(r.datum)) return 'Inbetalning ' + (i + 1) + ': ogiltigt datum';
    }
    return '';
  }

  /** Summa inbetalt i öre. */
  function inbetaltOre(cart) {
    return norm(cart && cart.invoice_payments).reduce(function (s, r) { return s + r.belopp_ore; }, 0);
  }

  /**
   * Läget för en faktura.
   * fakturaKr: fakturans "att betala" i hela kronor (Moms.inclOf), avgiftOre: ackumulerade avgifter.
   */
  function lage(cart, fakturaKr, avgiftOre) {
    var faktura = Math.round((Number(fakturaKr) || 0) * 100);
    var avgift = Math.round(Number(avgiftOre) || 0);
    var inbetalt = inbetaltOre(cart);
    var kvar = faktura + avgift - inbetalt;
    return {
      fakturaOre: faktura,
      avgiftOre: avgift,
      inbetaltOre: inbetalt,
      kvarOre: kvar > 0 ? kvar : 0,
      overskottOre: kvar < 0 ? -kvar : 0,
      delbetald: inbetalt > 0 && kvar > 0,
      fullbetald: inbetalt > 0 && kvar <= 0,
    };
  }

  return { tillOre: tillOre, kr: kr, norm: norm, validera: validera, inbetaltOre: inbetaltOre, lage: lage, arDatum: arDatum };
});
