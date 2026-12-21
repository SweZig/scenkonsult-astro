// test/delbetalning.test.cjs
// Delbetalningar: regeln i src/lib/delbetalning.cjs, att cart-update sparar och
// validerar listan, och att den riktiga invoice-reminder-send påminner om
// restbeloppet — inte hela fakturan.
'use strict';
const path = require('path');
const ROOT = path.join(__dirname, '..');
Object.assign(process.env, { SUPABASE_URL: 'https://stub.supabase.local', SUPABASE_SERVICE_KEY: 'stub', ADMIN_TOKEN: 'admin-test', RESEND_API_KEY: 'stub' });
const D = require(path.join(ROOT, 'src/lib/delbetalning.cjs'));

let ok = 0, fel = 0;
function t(namn, fick, vantat) {
  const a = JSON.stringify(fick), b = JSON.stringify(vantat);
  if (a === b) { ok++; console.log(`  ✓ ${namn}`); }
  else { fel++; console.log(`  ✗ ${namn}\n      fick    ${a}\n      väntade ${b}`); }
}

// ── 1. Regeln ─────────────────────────────────────────────────
t('belopp tolkas i öre', ['1 234,50', '1234.5', '800', 800, '12,345', 'abc', ''].map(D.tillOre), [123450, 123450, 80000, 80000, NaN, NaN, NaN]);
t('kronor skrivs ut', [D.kr(123450), D.kr(120000), D.kr(5), D.kr(0)], ['1 234,50 kr', '1 200 kr', '0,05 kr', '0 kr']);
t('ogiltiga rader tas bort, listan sorteras på datum',
  D.norm([{ belopp: '500', datum: '2026-12-10' }, { belopp: '0', datum: '2026-12-01' }, { belopp: '100', datum: '2026-13-01' }, { belopp: '200', datum: '2026-12-02' }]).map(r => [r.belopp_ore, r.datum]),
  [[20000, '2026-12-02'], [50000, '2026-12-10']]);
t('validera: belopp och datum', [D.validera([{ belopp: '-5', datum: '2026-12-01' }]), D.validera([{ belopp: '5', datum: 'igår' }]), D.validera('x'), D.validera([])],
  ['Inbetalning 1: beloppet måste vara större än 0', 'Inbetalning 1: ogiltigt datum', 'Inbetalningarna måste vara en lista', '']);
const betalt = (...o) => ({ invoice_payments: o.map((x, i) => ({ belopp_ore: x, datum: '2026-12-1' + i })) });
t('kvar = faktura + avgifter − inbetalt', D.lage(betalt(40000), 1311, 6000), { fakturaOre: 131100, avgiftOre: 6000, inbetaltOre: 40000, kvarOre: 97100, overskottOre: 0, delbetald: true, fullbetald: false });
t('fullt inbetalt', [D.lage(betalt(100000, 31100), 1311, 0).kvarOre, D.lage(betalt(100000, 31100), 1311, 0).fullbetald], [0, true]);
t('överbetalt syns', D.lage(betalt(140000), 1311, 0).overskottOre, 8900);
t('utan inbetalningar: hela beloppet, inte delbetald', [D.lage({}, 1311, 0).kvarOre, D.lage({}, 1311, 0).delbetald], [131100, false]);

// ── 2. Funktionerna på riktigt ────────────────────────────────
// Faktura: 1 000 + 49 kr exkl. → 1 311 kr inkl. moms.
const BAS = { id: 'SK-T', customer_name: 'Anna Ek', customer_type: 'b2b', customer_email: 'anna@kund.se', invoice_number: 'K3001',
  status: 'fakturerad', invoice_sent_at: '2026-12-01T10:00:00Z', invoice_due_date: '2026-12-05',
  items: [{ id: 'SK-SCN-0001', name: 'Scen', price: 1000, qty: 1 }, { id: 'fakturaavgift-49', name: 'Bokningsavgift', price: 49, qty: 1 }] };
let CART, mejl = [], patchar = [];
global.fetch = async (u, o = {}) => {
  u = String(u);
  const svar = (status, j) => ({ ok: status < 300, status, json: async () => j, text: async () => JSON.stringify(j), headers: { get: () => null } });
  if (u.includes('api.resend.com')) { mejl.push(JSON.parse(o.body)); return svar(200, { id: 'x' }); }
  if (u.includes('logo')) return svar(404, {});
  if (u.includes('/carts')) {
    if ((o.method || 'GET') === 'GET') return svar(200, /object/.test(JSON.stringify(o.headers || {})) ? CART : [CART]);
    patchar.push(JSON.parse(o.body)); return svar(200, [CART]);
  }
  return svar(200, []);
};
const kor = async (fn, cart, body) => {
  CART = { ...BAS, ...cart }; mejl = []; patchar = [];
  const { handler } = require(path.join(ROOT, `netlify/functions/${fn}.js`));
  const r = await handler({ httpMethod: 'POST', headers: { authorization: 'Bearer admin-test' }, body: JSON.stringify({ cart_id: 'SK-T', ...body }) });
  return { status: r.statusCode, ...JSON.parse(r.body) };
};
console.error = () => {}; console.warn = () => {};
const log = console.log; const tyst = async (f) => { console.log = () => {}; try { return await f(); } finally { console.log = log; } };

(async () => {
  // cart-update
  let r = await tyst(() => kor('cart-update', {}, { invoice_payments: [{ belopp: '400', datum: '2026-12-08', notering: 'Bankgiro' }] }));
  const sparad = patchar.find(p => p.invoice_payments);
  t('cart-update sparar inbetalningen i öre', [r.status, sparad && sparad.invoice_payments.map(x => [x.belopp_ore, x.datum, x.notering])], [200, [[40000, '2026-12-08', 'Bankgiro']]]);
  r = await tyst(() => kor('cart-update', {}, { invoice_payments: [{ belopp: '0', datum: '2026-12-08' }] }));
  t('cart-update avvisar belopp 0', [r.status, patchar.some(p => p.invoice_payments)], [400, false]);
  r = await tyst(() => kor('cart-update', { invoice_number: null }, { invoice_payments: [{ belopp: '400', datum: '2026-12-08' }] }));
  t('cart-update: ingen faktura, inga inbetalningar', r.status, 400);

  // Påminnelsen
  r = await tyst(() => kor('invoice-reminder-send', {}, { level: 1 }));
  t('utan delbetalning: hela fakturan som förut', [r.status, r.total_incl, /Att betala: 1 311 kr/.test(mejl[0].text)], [200, 1311, true]);

  const del = { invoice_payments: [{ belopp_ore: 40000, datum: '2026-12-08', notering: '' }] };
  r = await tyst(() => kor('invoice-reminder-send', del, { level: 1 }));
  t('delbetald nivå 1: påminner om resten', [r.status, r.kvar_ore, r.inbetalt_ore], [200, 91100, 40000]);
  t('mejlet säger kvar att betala', /Kvar att betala: 911 kr/.test(mejl[0].text), true);
  t('mejlet tackar för inbetalningen', /Tack för din inbetalning på 400 kr/.test(mejl[0].text), true);
  t('mejlet nämner inte hela beloppet som att betala', /Att betala: 1 311/.test(mejl[0].text), false);
  t('historiken får inbetalt och kvar', patchar.some(p => p.invoice_reminder_log && p.invoice_reminder_log.at(-1).kvar_ore === 91100), true);

  r = await tyst(() => kor('invoice-reminder-send', del, { level: 3 }));
  t('delbetald nivå 3: avgiften läggs på resten', [r.status, r.kvar_ore], [200, 97100]);
  t('nivå 3 visar uträkningen', /Fakturabelopp 1 311 kr \+ avgifter 60 kr - inbetalt 400 kr/.test(mejl[0].text), true);

  r = await tyst(() => kor('invoice-reminder-send', { invoice_payments: [{ belopp_ore: 131100, datum: '2026-12-08' }] }, { level: 1 }));
  t('fullt inbetalt: ingen påminnelse', [r.status, mejl.length], [400, 0]);

  console.log(fel ? `❌ ${fel} fel, ${ok} ok` : `✅ ALLA ${ok} KONTROLLER GRÖNA`);
  process.exit(fel ? 1 : 0);
})();
