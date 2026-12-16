// Vaktar att flerdygnsrabattens SATSER aldrig publiceras kundvänt.
// Regeln: kunden ska se VAD hen sparar (kronor, överstruket ordinariepris),
// aldrig HUR satsen är uppbyggd. Satserna är intern prispolicy.
// Adminpanelen är undantagen — där ska full detalj finnas.
const fs = require('fs');
const D  = require('../netlify/functions/_day-display.js');
const T  = JSON.parse(fs.readFileSync('src/data/tjanster.json', 'utf8'));

let pass = 0, fail = 0;
const t = (n, f, v) => { const ok = JSON.stringify(f) === JSON.stringify(v); ok ? pass++ : fail++;
  console.log((ok ? '  ✓ ' : '  ✗ ') + n.padEnd(56) + String(JSON.stringify(f)).slice(0, 40) + (ok ? '' : ' ← väntade ' + JSON.stringify(v))); };

// Mönster som avslöjar trappan
const SATSER = /(dag\s*[2-9][^.]{0,30}?\d{1,3}\s*%)|(\d{1,3}\s*%\s*(rabatt\s*)?(på|från)\s*dag)|(halva priset dygn)|(dagfaktor)/i;

console.log('KUNDVÄNDA YTOR — inga satser');

// 1) Radnoten i PDF och kundvyer
const rad = { id:'SK-SCN-0002', category:'Scen', qty:1, days:3, unit_price:1499, price:2998 };
const not = D.dayNote(rad);
t('radnot innehåller dygn och dygnspris', /3 hyresdygn/.test(not) && /1 499 kr\/dygn/.test(not), true);
t('radnot nämner rabatten utan procent', not, '3 hyresdygn · 1 499 kr/dygn · flerdygnsrabatt');
t('radnot saknar procenttecken', /%/.test(not), false);

// 2) kundtext i datafilen
const kt = T.hyresdagar.kundtext;
t('kundtext saknar satser', SATSER.test(kt), false);
t('kundtext saknar procenttecken', /%/.test(kt), false);
t('kundtext hänvisar till offert', /offert/i.test(kt), true);

// 3) Hyresvillkoren
const v = fs.readFileSync('netlify/functions/_invoice-villkor.js', 'utf8');
t('villkoren saknar satser', SATSER.test(v), false);
// Fakturans villkor lovade flerdygnsrabatt i fyra månader utan att sajtens
// villkor gjorde det (rättat 2026-12-16). Samma mening ska stå på båda ställena.
t('fakturans villkor lovar ingen rabatt', /rabatt/i.test(v), false);
const langre = 'Längre hyresperioder kan arrangeras mot tillägg och ska bekräftas skriftligen i samband med bokningen.';
t('fakturan (B2C och B2B) har sajtens mening om längre hyra', v.split(langre).length - 1, 2);
for (const sida of ['privatperson', 'foretag']) {
  const html = fs.readFileSync(`src/pages/hyresvillkor/${sida}.astro`, 'utf8').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
  t(`…och den står på /hyresvillkor/${sida}/`, html.includes(langre), true);
}

// 4) Sajten och Sven nämner inte flerdygnsrabatten alls (beslut 2026-12-16).
// Den finns kvar som funktion och syns i offert, orderlänk och faktura när den
// faktiskt lämnats — därför är admin, ordersidan och dokumenten undantagna.
const path = require('path');
const NAMNER = /flerdygnsrabatt|dygnsrabatt|multi-day discount|fördelaktiga för längre|rabatt[^.<]{0,40}(flera|längre) (dygn|dagar|hyr)|(flera|längre) (dygn|dagar|hyr)[^.<]{0,40}rabatt/i;
const UNDANTAG = ['src/pages/admin', 'src/pages/order', 'src/lib/day-pricing.js', 'src/data/quote-catalog.json', 'src/data/order-catalog-flat.json'];
const utanKommentar = (s) => s.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '').replace(/"_comment[^"]*"\s*:\s*"(?:[^"\\]|\\.)*"/g, '');
const filer = [];
(function ga(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.posix.join(d, e.name);
    if (UNDANTAG.some((u) => p.startsWith(u))) continue;
    if (e.isDirectory()) ga(p);
    else if (/\.(astro|json|ts|js|mjs|cjs)$/.test(e.name)) filer.push(p);
  }
})('src');
filer.push('netlify/generate-products.mjs', 'scripts/generate-llms.mjs');
t('sökningen hittar filerna', filer.length > 100 && filer.includes('src/pages/varukorg/index.astro'), true);
t('ingen sida eller datafil nämner flerdygnsrabatt',
  filer.filter((f) => NAMNER.test(utanKommentar(fs.readFileSync(f, 'utf8')))), []);

// 5) Sven räknar inte flerdygnspriser och känner inte till faktorerna
const sven = fs.readFileSync('netlify/functions/sven-chat.mjs', 'utf8');
t('Svens instruktioner nämner inte flerdygnsrabatten', /dygnsrabatt/i.test(sven), false);
t('Sven får inte lova rabatt för längre hyra', /Ta inte upp rabatt för längre hyra/.test(sven), true);
t('Sven har inga dagfaktorer', /2 dygn = 1,5|dagfaktor/i.test(sven), false);
t('Sven hänvisar flerdygnspris till offerten', /ALDRIG själv ut ett totalpris för flera dygn/.test(sven), true);

// 6) Det kunden SKA se finns kvar
console.log('\nDET KUNDEN SKA SE — kvar orört');
const order = fs.readFileSync('src/pages/order/index.astro', 'utf8');
t('ordersidan: sparbeloppet i kronor', /ni sparar \$\{fmt\(_bannerDs\.rabatt\)\} kr/.test(order), true);
t('ordersidan: rabattrad i totalen', /Flerdygnsrabatt<\/span><span>-\$\{fmt\(_ds\.rabatt\)\} kr/.test(order), true);
t('ordinariepris räknas fortfarande', D.lineTotalUndiscounted(rad), 4497);

// 7) Admin behåller full detalj
console.log('\nADMIN — full detalj kvar (internt)');
const admin = fs.readFileSync('src/pages/admin/index.astro', 'utf8');
t('radpanelen visar rabatt per dag', /Rabatt per dag/.test(admin), true);
t('admin visar procent på raden', /dayDiscountPct/.test(admin), true);

console.log('\n' + (fail === 0 ? `✅ ALLA ${pass} KONTROLLER GRÖNA` : `❌ ${fail} FALLERADE`));
process.exit(fail ? 1 : 0);
