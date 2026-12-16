// test/faktura-mottagare.test.cjs
// Vem får fakturan? Kör den riktiga invoice-send och invoice-credit med stubbad
// databas och stubbad Resend, och kontrollerar varje mejl som skulle gått ut.
'use strict';
const path = require('path');
const ROOT = path.join(__dirname, '..');
Object.assign(process.env, { SUPABASE_URL: 'https://stub.supabase.local', SUPABASE_SERVICE_KEY: 'stub', ADMIN_TOKEN: 'admin-test', RESEND_API_KEY: 'stub' });
const { mottagare, peppolIdAvOrgnr, paminnelseAdresser } = require(path.join(ROOT, 'src/lib/faktura-mottagare.cjs'));
const { byggBesked } = require(path.join(ROOT, 'netlify/functions/_bestallar-besked.js'));

let ok = 0, fel = 0;
function t(namn, fick, vantat) {
  const a = JSON.stringify(fick), b = JSON.stringify(vantat);
  if (a === b) { ok++; console.log(`  ✓ ${namn}`); }
  else { fel++; console.log(`  ✗ ${namn}\n      fick    ${a}\n      väntade ${b}`); }
}
const K = 'anna@kund.se', F = 'faktura@kund.se', X = 'extra@kund.se';
const BAS = { id: 'SK-T', customer_name: 'Anna Ek', customer_company: 'Kund AB', customer_type: 'b2b', customer_email: K, invoice_number: 'K3001',
  status: 'confirmed', created_at: '2026-12-01T10:00:00Z', payment_terms_days: 10,
  items: [{ id: 'SK-SCN-0001', name: 'Scen', price: 1000, qty: 1 }, { id: 'fakturaavgift-49', name: 'Bokningsavgift', price: 49, qty: 1 }] };

// ── 1. Regeln ─────────────────────────────────────────────────
t('vanlig e-post: beställaren, inget extra besked', mottagare(BAS), { peppol: false, to: K, cc: [], bestallare: null });
t('fakturaadress: bara dit', mottagare({ ...BAS, invoice_email: F, use_invoice_email: true }), { peppol: false, to: F, cc: [], bestallare: K });
t('ifylld men avstängd fakturaadress används inte', mottagare({ ...BAS, invoice_email: F }).to, K);
t('admins kopieadress är kvar', mottagare({ ...BAS, invoice_email: F, use_invoice_email: true, cc_email: X }).cc, [X]);
t('Peppol slår allt annat', mottagare({ ...BAS, invoice_email: F, use_invoice_email: true, cc_email: X, wants_peppol: true }), { peppol: true, to: null, cc: [], bestallare: K });
t('Peppol-ID ur org.nr', [peppolIdAvOrgnr('556012-3456'), peppolIdAvOrgnr('123'), peppolIdAvOrgnr(null)], ['0007:5560123456', '', '']);

t('påminnelse: fakturaadress och beställare förvalda', paminnelseAdresser({ ...BAS, invoice_email: F, use_invoice_email: true }).map(a => [a.adress, a.vald]), [[F, true], [K, true]]);
t('påminnelse: avstängd fakturaadress är valbar men inte förvald', paminnelseAdresser({ ...BAS, invoice_email: F }).map(a => [a.adress, a.vald]), [[F, false], [K, true]]);
t('påminnelse: samma adress visas en gång', paminnelseAdresser({ ...BAS, invoice_email: 'Anna@Kund.se', use_invoice_email: true, cc_email: K }).length, 1);

// ── 2. Beskedet kan inte förväxlas med en faktura ─────────────
for (const d of [{ peppol: true, to: null }, { peppol: false, to: F }]) {
  const b = byggBesked({ namn: 'Anna <b>Ek', invoiceNumber: 'K3001', ...d });
  t('beskedet saknar belopp och betaluppgifter', /\d+\s*kr|bankgiro|swish|5132/i.test(b.text + b.html), false);
}
t('beskedet escapar kunddata', byggBesked({ namn: '<b>Anna', invoiceNumber: 'K1', peppol: true }).html.includes('<b>Anna'), false);

// ── 3. Funktionerna på riktigt ────────────────────────────────
let CART, mejl = [], resendSvar = () => 200, patchar = [];
global.setTimeout = ((riktig) => (f, ms, ...a) => riktig(f, ms === 600 ? 0 : ms, ...a))(global.setTimeout);
global.fetch = async (u, o = {}) => {
  u = String(u);
  const svar = (status, j) => ({ ok: status < 300, status, json: async () => j, text: async () => JSON.stringify(j), headers: { get: () => null } });
  if (u.includes('api.resend.com')) { const m = JSON.parse(o.body); mejl.push(m); return svar(resendSvar(m), { id: 'x' }); }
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
const ut = () => mejl.map(m => [...m.to, ...(m.cc || []), m.attachments ? 'PDF' : 'utan bilaga']);
const INFO = ['info@scenkonsult.se', 'PDF'];
console.error = () => {}; console.warn = () => {};
const log = console.log; const tyst = async (f) => { console.log = () => {}; try { return await f(); } finally { console.log = log; } };

(async () => {
  const adr = { invoice_email: F, use_invoice_email: true }, pep = { wants_peppol: true, peppol_id: '0007:5560123456' };
  let r = await tyst(() => kor('invoice-send', {}, {}));
  t('e-post: kund + intern kopia', [r.status, ut()], [200, [[K, 'PDF'], INFO]]);
  r = await tyst(() => kor('invoice-send', adr, { expect_peppol: false }));
  t('fakturaadress: beställaren får ingen kopia', ut(), [[F, 'PDF'], INFO]);
  r = await tyst(() => kor('invoice-send', adr, { notify_contact: true }));
  t('fakturaadress + besked: beställaren får mejl utan bilaga', ut(), [[F, 'PDF'], INFO, [K, 'utan bilaga']]);
  r = await tyst(() => kor('invoice-send', { ...adr, ...pep, cc_email: X }, { expect_peppol: true }));
  t('Peppol: bara info@ får något', [r.ok, ut()], [true, [INFO]]);
  t('Peppol: ordern blir fakturerad', patchar.some(p => p.status === 'fakturerad') && patchar.some(p => p.invoice_sent_at), true);
  t('Peppol: underlaget bär Peppol-ID', mejl[0].html.includes('0007:5560123456') && mejl[0].subject.startsWith('Lägg in i Peppol'), true);
  r = await tyst(() => kor('invoice-send', pep, { notify_contact: true }));
  t('Peppol + besked', ut(), [INFO, [K, 'utan bilaga']]);
  r = await tyst(() => kor('invoice-send', { ...pep, customer_email: null }, {}));
  t('Peppol fungerar utan kundmejl', [r.status, ut()], [200, [INFO]]);
  r = await tyst(() => kor('invoice-send', {}, { expect_peppol: true }));
  t('skickesättet ändrat sedan rutan visades: stopp, inget mejl', [r.status, mejl.length], [409, 0]);
  resendSvar = () => 500;
  r = await tyst(() => kor('invoice-send', pep, {}));
  t('Peppol: misslyckat underlag markeras inte som registrerat', [r.status, patchar.some(p => p.status === 'fakturerad')], [500, false]);
  resendSvar = (m) => (m.attachments ? 200 : 500);
  r = await tyst(() => kor('invoice-send', adr, { notify_contact: true }));
  t('misslyckat besked stoppar inte fakturan men rapporteras', [r.ok, r.notify_failed], [true, true]);
  resendSvar = () => 200;

  const sand = { invoice_sent_at: '2026-12-10T10:00:00Z', credit_invoice_number: 'K3002' };
  r = await tyst(() => kor('invoice-credit', { ...sand, ...adr }, { mode: 'full', resend: true }));
  t('kredit: bara fakturaadressen', [r.status, ut()], [200, [[F, 'PDF'], INFO]]);
  r = await tyst(() => kor('invoice-credit', { ...sand, ...pep }, { mode: 'full', resend: true }));
  t('kredit via Peppol: bara info@', [r.status, ut()], [200, [INFO]]);

  const fakt = { invoice_sent_at: '2026-12-01T10:00:00Z', invoice_due_date: '2026-12-05', ...adr };
  r = await tyst(() => kor('invoice-reminder-send', fakt, { level: 1 }));
  t('påminnelse utan val: som tidigare, fakturaadress + beställare', ut(), [[F, K, 'PDF']]);
  r = await tyst(() => kor('invoice-reminder-send', fakt, { level: 1, to: [K, X, 'ANNA@kund.se'] }));
  t('påminnelse: bara valda mottagare, utan dubbletter', ut(), [[K, X, 'PDF']]);
  t('påminnelse: mottagarna sparas i historiken', patchar.some(p => JSON.stringify(p.invoice_reminder_log?.at(-1)?.to) === JSON.stringify([K, X])), true);
  r = await tyst(() => kor('invoice-reminder-send', { ...fakt, ...pep }, { level: 1, to: [K] }));
  t('påminnelse till Peppol-kund går som mejl', ut(), [[K, 'PDF']]);
  for (const to of [[], ['inte-en-adress'], [''], ['a@b.se,c@d.se']]) {
    r = await tyst(() => kor('invoice-reminder-send', fakt, { level: 1, to }));
    t(`påminnelse: ${JSON.stringify(to)} avvisas, inget mejl`, [r.status, mejl.length], [400, 0]);
  }

  console.log(fel ? `❌ ${fel} fel, ${ok} ok` : `✅ ALLA ${ok} KONTROLLER GRÖNA`);
  process.exit(fel ? 1 : 0);
})();
