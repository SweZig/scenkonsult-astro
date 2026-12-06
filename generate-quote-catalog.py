#!/usr/bin/env python3
"""
Genererar src/data/quote-catalog.json och src/data/order-catalog-flat.json
Primärnyckel: artno (t.ex. SK-SCN-0002) — stabilt, mänskligt läsbart
Fallback: slug för bakåtkompatibilitet med äldre ordrar

Kategoristruktur:
  Scen | Scentillbehör | Ljud | Ljudtillbehör | Ljus | Ljustillbehör | DJ | Bild | Tjänster

Datadriven från JSON (2026-04-27 v3):
  • Inga hårdkodade artno eller priser — allt läses från src/data/*.json
  • Tjänster strukturerade i undergrupper: Personal | Foto/Video | DJ-spel |
    Leverans | Montering | Bokningsavgift
  • DJ-spel (SK-DJ-0009..0017) flyttat till Tjänster (matchar Excel-katalogen)
  • Tillägg-alias borttaget — Tjänster är ENDA tjänstekategorin
"""
import json, os

BASE = os.path.dirname(os.path.abspath(__file__))
def load(p): return json.load(open(os.path.join(BASE, 'src/data', p), encoding='utf-8'))

scenes = load('scenes.json')
ljud   = load('ljud.json')
ljus   = load('ljus.json')
bild   = load('bild.json')
dj     = load('dj.json')
karaoke = load('karaoke.json')
frakt  = load('tjanster.json')
el     = load('el.json')

# El-tillbehör (konsoliderat i el.json 2026):
#   ingen 'categories'-flagga = visas på BÅDA (ljud + ljus)
#   categories=['ljud']       = endast Ljudtillbehör
#   categories=['ljus']       = endast Ljustillbehör
def _el_for(category):
    out = []
    for p in el.get('products', []):
        cats = p.get('categories')
        if not cats or category in cats:
            out.append(p)
    return out

# ── Generiska helpers ────────────────────────────────────────────────────────
def prod(p, item_type='product'):
    """Hyresprodukt-format (bil/scen/ljud-paket m.fl.)."""
    artno = (p.get('artno') or '').strip()
    slug  = p.get('slug') or p.get('id','')
    out = {
        'id':    artno or slug,
        'artno': artno,
        'slug':  slug,
        'name':  p['name'],
        'price': p['price'],
        'image': p.get('image',''),
        'desc':  p.get('description') or p.get('desc') or '',
        'type':  p.get('type', item_type),
    }
    # Extra-fält för modal-visning — passas igenom bara om de finns
    #   Scen:  tagline, size, dimensions, capacity, useCase, transport
    #   Ljud/ljus/dj/bild: persons, specs, monteringMin, manualUrl, bulky
    #   Ljus-effekter: volumePricing (volymrabatt)
    for k in ('tagline','size','dimensions','capacity','useCase','transport',
              'persons','specs','features',
              'monteringMin','monteringBemanning','monteringSkalning','monteringManuell',
              'manualUrl','bulky','volumePricing',
              'priceNote','section','linkedServices','cartSplit'):
        v = p.get(k)
        if v is not None and v != '' and v != [] and v != {}:
            out[k] = v
    return out

def svc_from_service(s):
    """Konvertera ett services-array-objekt (ljud/ljus/bild) till tjänsterad."""
    a = (s.get('artno') or '').strip()
    return {
        'id': a or s.get('slug',''), 'artno': a, 'slug': s.get('slug') or a,
        'name': s.get('name') or s.get('label') or '',
        'price': s.get('price') or s.get('pris') or 0,
        'image': s.get('image',''),
        'desc':  s.get('description') or s.get('desc') or s.get('note','') or '',
        'type':  'service',
    }

def svc_from_dict(d, label_key='label', price_key='pris'):
    """Konvertera ett dict-objekt (leverans/montering/avgift) till tjänsterad."""
    a = (d.get('artno') or '').strip()
    return {
        'id': a or d.get('id',''), 'artno': a, 'slug': d.get('id', a),
        'name': d.get(label_key,'') or d.get('name',''),
        'price': d.get(price_key, d.get('price', 0)),
        'image': '',
        'desc':  d.get('description','') or d.get('note',''),
        'type':  'service',
    }

catalog = {}

# ── Scen ──────────────────────────────────────────────────────────────────────
catalog['Scen'] = {'sub': {
    'Färdiga paket':        [prod(p) for p in scenes.get('products', [])],
    'Plattformsmoduler':    [prod(p) for p in scenes.get('modules', [])],
}}
catalog['Scentillbehör'] = {'products': [prod(p) for p in scenes.get('tillbehor', [])]}
catalog['Pipe & Drape'] = {'products': [prod(p) for p in scenes.get('pipeDrape', [])]}

# ── Ljud (paket + mixers) ─────────────────────────────────────────────────────
catalog['Ljud'] = {'sub': {
    'Portable': [prod(p) for p in ljud.get('portable',{}).get('products',[])],
    'Kolumnhögtalare (utan mik)': [prod(p) for p in ljud.get('kolumnNoMic',[])],
    'Event':    [prod(p) for p in ljud.get('event',{}).get('products',[])],
    'Music':    [prod(p) for p in ljud.get('music',{}).get('products',[])],
    'Live':     [prod(p) for p in ljud.get('live',{}).get('products',[])],
    'Line Array': [prod(p) for p in ljud.get('live',{}).get('lineArray',[])],
    'Mixers':   [prod(p) for p in ljud.get('mixers',[])],
}}

# ── Ljudtillbehör (mikrofoner + kabel/tillbehör + el) ─────────────────────────
catalog['Ljudtillbehör'] = {'sub': {
    'Mikrofoner':       [prod(p) for p in ljud.get('mikrofoner',[])],
    'Kabel & tillbehör':[prod(p) for p in ljud.get('tillbehor_mikrofon',[])
                         if p.get('artno') or p.get('slug')],
    'Övriga tillbehör': [prod(p) for p in ljud.get('tillbehor_ljud',[])
                         if p.get('artno') or p.get('slug')],
    'El-tillbehör':     [prod(p) for p in _el_for('ljud')
                         if p.get('artno') or p.get('slug')],
}}

# ── Ljus (paket + effekter) ───────────────────────────────────────────────────
catalog['Ljus'] = {'sub': {
    'Färdiga paket':  [prod(p) for p in ljus.get('paket',{}).get('products',[])],
    'Lösa effekter':  [prod(p) for p in ljus.get('effekter',{}).get('products',[])],
    'Rök & pyro':     [prod(p) for p in ljus.get('rok',{}).get('products',[])],
    'Stativ & tross': [prod(p) for p in ljus.get('stativ',{}).get('products',[])],
}}

# ── Ljustillbehör (DMX + stativ-tillbehör + rök-förbrukning + el) ─────────────
catalog['Ljustillbehör'] = {'sub': {
    'DMX-styrning':    [prod(p) for p in ljus.get('dmx',{}).get('tillbehor',[])
                        if p.get('artno') or p.get('slug')],
    'Stativ & fästen': [prod(p) for p in ljus.get('stativ',{}).get('tillbehor',[])
                        if p.get('artno') or p.get('slug')],
    'Rök förbrukning': [prod(p) for p in ljus.get('rok',{}).get('tillbehor',[])
                        if p.get('artno') or p.get('slug')],
    'El-tillbehör':    [prod(p) for p in _el_for('ljus')
                        if p.get('artno') or p.get('slug')],
}}

# ── DJ — utrustning + paket (DJ-spel klassas som Tjänster, läggs nedan) ───────
DJ_SVC_ARTNOS = {f'SK-DJ-{i:04d}' for i in range(9, 18)}  # SK-DJ-0009..0017
eq = dj.get('equipment', [])
if isinstance(eq, dict): eq = list(eq.values())
dj_utr = [p for p in eq if p.get('type') != 'service' and p.get('artno','') not in DJ_SVC_ARTNOS]
dj_svc_eq = [p for p in eq if p.get('type') == 'service' or p.get('artno','') in DJ_SVC_ARTNOS]
catalog['DJ'] = {'sub': {
    'DJ-utrustning':   [prod(p) for p in dj_utr],
    'DJ-paket':        [prod(p) for p in dj.get('packages', [])],
}}

# ── Karaoke (paket) ───────────────────────────────────────────────────────────
catalog['Karaoke'] = {'sub': {
    'Karaokepaket':    [prod(p) for p in karaoke.get('packages', [])],
}}

# ── Bild (produkter + dukar + tillbehör; services hamnar under Tjänster) ─────
def split_entries(products):
    """Emittera cartSplit-rader som egna katalog-entries (parent-länkade).
    Används så admin känner igen artno:na när orders med split-rader kommer in
    från sajten, och kan plocka samma rader manuellt för att replikera offerten."""
    out = []
    for p in products:
        splits = p.get('cartSplit') or []
        if not splits: continue
        parent_artno = (p.get('artno') or '').strip()
        parent_name = p.get('name','')
        for sp in splits:
            artno = (sp.get('artno') or '').strip()
            if not artno: continue
            out.append({
                'id': artno, 'artno': artno,
                'name': sp.get('name',''),
                'price': sp.get('price',0),
                'qty': sp.get('qty',1),
                'image': sp.get('image') or p.get('image',''),
                'desc': f'Komponent i {parent_name} ({parent_artno}). '
                        f'Lägg in tillsammans med övriga komponentrader + leverans + montering '
                        f'för att replikera kundvarukorgen.',
                'type': 'product',
                'parent': parent_artno,
                'priceNote': '/dygn',
            })
    return out

catalog['Bild'] = {'sub': {
    'Projektorer & skärmar': [prod(p) for p in bild.get('products',[])],
    'Paketkomponenter':      split_entries(bild.get('products',[])),
    'Projektordukar':        [prod(p) for p in bild.get('dukar',[])
                              if p.get('artno') or p.get('slug')],
    'Tillbehör':             [prod(p) for p in bild.get('tillbehor',[])
                              if p.get('artno') or p.get('slug')],
}}

# ── Tjänster (DATADRIVEN, strukturerad i undergrupper) ────────────────────────
seen_svc = set()
def take(rows):
    """Filtrera bort dubbletter på artno när vi bygger tjänstegrupperna."""
    out = []
    for r in rows:
        a = r['artno']
        if a and a not in seen_svc:
            seen_svc.add(a)
            out.append(r)
    return out

# Personal — services från tjanster.json.services (centraliserat efter konsolidering)
# Filtrera på 'ljud', 'ljus' eller 'karaoke' (karaokevärd SK-TJN-0004) i categories[]
personal = []
for s in frakt.get('services', []):
    cats = s.get('categories', [])
    if 'ljud' in cats or 'ljus' in cats or 'karaoke' in cats:
        personal.append(svc_from_service(s))
# Lägg också till tillagg (legacy fallback — tjanster.json.tillagg används av varukorgens
# checkbox-UI, har egen struktur). SK-TJN-0002 finns redan i services ovan men tillagg
# kan ha andra poster i framtiden.
for t in frakt.get('tillagg', []):
    artno = t.get('artno','').strip()
    if artno and artno not in {p.get('artno','') for p in personal}:
        personal.append({
            'id': artno, 'artno': artno,
            'slug': t.get('id', artno),
            'name': t.get('label',''),
            'price': t.get('pris', 0), 'image': '',
            'desc': t.get('description',''),
            'type': 'service',
        })
personal = take(personal)

# Foto/Video — services med 'bild' i categories[]
foto_video = take([svc_from_service(s) for s in frakt.get('services', []) if 'bild' in s.get('categories', [])])

# DJ-spel — equipment-rader markerade som tjänster
dj_spel = take([svc_from_service(p) for p in dj_svc_eq])

# Leverans — alla huvudalternativ + enkelresor från tjanster.leverans
leverans = []
for key, item in frakt.get('leverans', {}).items():
    if not isinstance(item, dict) or not item.get('artno'):
        continue
    leverans.append(svc_from_dict(item))
    enkel = item.get('enkel')
    if isinstance(enkel, dict) and enkel.get('artno'):
        leverans.append(svc_from_dict(enkel))
leverans = take(leverans)

# Montering
montering = []
mon = frakt.get('montering', {})
if mon.get('artno'):
    montering.append({
        'id': mon['artno'], 'artno': mon['artno'].strip(), 'slug': mon['artno'],
        'name': f"{mon.get('label','Montering')} (per tim)",
        'price': mon.get('prisPerTimme', 0), 'image': '',
        'desc': mon.get('note',''), 'type': 'service',
    })
montering = take(montering)

# Bokningsavgift — alla options
bokningsavgift = []
fa = frakt.get('fakturaavgift', {})
for opt in fa.get('options', []):
    if not opt.get('artno'):
        continue
    bokningsavgift.append({
        'id': opt['artno'], 'artno': opt['artno'].strip(),
        'slug': opt.get('id', opt['artno']),
        'name': opt.get('label',''),
        'price': opt.get('pris', 0), 'image': '',
        'desc': fa.get('description',''),
        'type': 'service',
    })
bokningsavgift = take(bokningsavgift)

catalog['Tjänster'] = {'sub': {
    'Personal':       personal,
    'Foto/Video':     foto_video,
    'DJ-spel':        dj_spel,
    'Leverans':       leverans,
    'Montering':      montering,
    'Bokningsavgift': bokningsavgift,
}}

# ── Egen rad (custom-row för admin-quote) ─────────────────────────────────────
catalog['Egen rad'] = {'products': [
    {'id':'custom','artno':'','slug':'custom','name':'Ange benämning och pris →',
     'price':0,'image':'','desc':'','type':'product','custom':True}
]}

# ── Spara quote-catalog.json ──────────────────────────────────────────────────
# Väljaren i admin (och den publika Excel-katalogen) ska bara visa det som går
# att hyra. Utgångna produkter (active:false) tas bort ur filen som skrivs här —
# men `catalog` behåller dem, eftersom order-catalog-flat.json nedan byggs ur den
# och gamla ordrar måste kunna slå upp sina rader, och sortimentskontrollen
# räknar på den fullständiga listan. (2026-10-17: tolv utgångna låg i väljaren.)
def _inaktiva(data):
    ut = set()
    if isinstance(data, dict):
        if data.get('active') is False:
            for k in ('artno', 'slug'):
                v = (data.get(k) or '').strip()
                if v: ut.add(v)
        for v in data.values(): ut |= _inaktiva(v)
    elif isinstance(data, list):
        for v in data: ut |= _inaktiva(v)
    return ut

INAKTIVA = set()
for _d in (scenes, ljud, ljus, dj, bild, karaoke, el, frakt):
    INAKTIVA |= _inaktiva(_d)

def _aktiv(p):
    if not isinstance(p, dict): return True
    a = (p.get('artno') or '').strip()
    # Artikelnumret avgör när det finns; sluggen bara för rader utan artno.
    return (a not in INAKTIVA) if a else ((p.get('slug') or '') not in INAKTIVA)

picker = {}
for _cn, _d in catalog.items():
    _ny = dict(_d)
    if 'products' in _d: _ny['products'] = [p for p in _d['products'] if _aktiv(p)]
    if 'sub' in _d: _ny['sub'] = {k: [p for p in v if _aktiv(p)] for k, v in _d['sub'].items()}
    picker[_cn] = _ny

out_path = os.path.join(BASE, 'src/data/quote-catalog.json')
with open(out_path, 'w', encoding='utf-8') as f:
    json.dump(picker, f, ensure_ascii=False, indent=2)

# ── Bygg flat order-catalog ───────────────────────────────────────────────────
order_catalog = {}

def add_flat(prods, cat_name):
    for p in (prods or []):
        artno = (p.get('artno') or '').strip()
        slug  = p.get('slug','')
        if not artno and not slug: continue
        entry = {
            'desc':    p.get('desc',''),
            'image':   p.get('image',''),
            'artno':   artno,
            'slug':    slug,
            'name':    p.get('name',''),
            'catName': cat_name,
            'type':    p.get('type','product'),
        }
        # Passa igenom extra-fält för modal-visning på ordersidan
        for k in ('tagline','size','dimensions','capacity','useCase','transport',
                  'persons','specs','features',
                  'monteringMin','monteringBemanning','monteringSkalning','monteringManuell',
                  'manualUrl','bulky','volumePricing',
                  'priceNote','section'):
            v = p.get(k)
            if v is not None and v != '' and v != [] and v != {}:
                entry[k] = v
        if artno:
            order_catalog[artno] = entry
        if slug and slug != artno:
            order_catalog[slug] = entry

for cn, d in catalog.items():
    if cn == 'Egen rad': continue
    if 'products' in d:
        add_flat(d['products'], cn)
    if 'sub' in d:
        for sn, sp in d['sub'].items():
            add_flat(sp, sn)

flat_path = os.path.join(BASE, 'src/data/order-catalog-flat.json')
with open(flat_path, 'w', encoding='utf-8') as f:
    json.dump(order_catalog, f, ensure_ascii=False, indent=2)

# ── Statistik ─────────────────────────────────────────────────────────────────
total = sum(
    len(v.get('products',[])) + sum(len(s) for s in v.get('sub',{}).values())
    for k,v in catalog.items() if k != 'Egen rad'
)
artno_keys = [k for k in order_catalog if k.startswith('SK-')]
slug_aliases = [k for k in order_catalog if not k.startswith('SK-')]

print(f"✅ quote-catalog.json: {total} poster")
print(f"✅ order-catalog-flat.json: {len(artno_keys)} artno-nycklar + {len(slug_aliases)} slug-alias")
print()
print("Kategoristruktur:")
for cn, d in catalog.items():
    if cn == 'Egen rad': continue
    if 'products' in d:
        print(f"  {cn}: {len(d['products'])} produkter")
    if 'sub' in d:
        print(f"  {cn}:")
        for sn, sp in d['sub'].items():
            print(f"    └─ {sn}: {len(sp)}")

# Verifiera tidigare saknade artno
print("\n🔎 Verifiering — tidigare saknade artno i admin:")
for check in ['SK-LJD-TJN-0001','SK-TJN-0002','SK-BLD-TJN-0001','SK-BLD-TJN-0002',
              'SK-BLD-TJN-0003','SK-BLD-TJN-0004','SK-LEV-0005','SK-LEV-0005-E',
              'SK-LEV-0006','SK-LEV-0006-E','SK-TJN-0003-49','SK-DJ-0010']:
    e = order_catalog.get(check, {})
    print(f"   {check:18}  {e.get('name','SAKNAS'):50}  cat={e.get('catName','?')}")

# ── Self-check: katalogen MÅSTE spegla hela sortimentet ──────────────────────
# Stående regel (begärd 2026-06): varje artno i datafilerna ska finnas i
# quote-catalog. Fångar "ny array/sektion glömd i scriptet" och "ny artikel i
# ej-konsumerad array". Failar bygget (exit 1) → stoppar Netlify-deployen via
# &&-kedjan i netlify.toml, så ett ofullständigt sortiment aldrig går live.
#
# EXCLUDE_ARTNOS: artno som MEDVETET hålls utanför offertkatalogen. Lägg bara
# till här med kommentar om varför — annars ska luckan åtgärdas i scriptet, inte
# tystas här.
EXCLUDE_ARTNOS: set[str] = {
    # Scentak — tillval som bara existerar nästlat i scenpaketens config.tak.
    # Säljs inte som fristående rad utan följer med valt scenpaket via
    # konfiguratorn; priset adderas där. Ingen egen katalograd avsedd.
    'SK-SCN-TAK-0001', 'SK-SCN-TAK-0002',
}

import sys

# Nycklar som bär KOMPONENTER inuti en enskild produkt (config-tillval,
# split-rader m.m.) — artno här hör till sin parent-produkt och ska inte
# räknas som egen toppnivå-sektion. Skannern går inte ner i dessa.
_NESTED_COMPONENT_KEYS = {'config', 'cartSplit', 'tak', 'components', 'enkel'}

_SOURCE_FILES = {
    'scenes.json': scenes, 'ljud.json': ljud, 'ljus.json': ljus,
    'bild.json': bild, 'dj.json': dj, 'karaoke.json': karaoke,
    'tjanster.json': frakt, 'el.json': el,
}

def _all_source_artnos(data, path=''):
    """Plocka alla (artno, källväg) ur en nästlad JSON-struktur, men hoppa
    över komponent-nycklar (config/cartSplit/tak…) vars artno hör till en
    parent-produkt snarare än utgör en egen säljbar katalograd."""
    found = []
    if isinstance(data, dict):
        a = (data.get('artno') or '').strip()
        if a:
            found.append((a, path))
        for k, v in data.items():
            if k in _NESTED_COMPONENT_KEYS:
                continue
            found += _all_source_artnos(v, f'{path}.{k}' if path else k)
    elif isinstance(data, list):
        for v in data:
            found += _all_source_artnos(v, f'{path}[]')
    return found

# Bygg sanningstabell: artno → källväg (första förekomst)
source_artnos = {}
for fn, data in _SOURCE_FILES.items():
    for a, p in _all_source_artnos(data):
        source_artnos.setdefault(a, f'{fn}:{p}')

# Vad katalogen faktiskt fångade (quote-catalog + flat)
caught = set()
for d in catalog.values():
    for p in d.get('products', []):
        if isinstance(p, dict) and (p.get('artno') or '').strip():
            caught.add(p['artno'].strip())
    for arr in d.get('sub', {}).values():
        for p in arr:
            if isinstance(p, dict) and (p.get('artno') or '').strip():
                caught.add(p['artno'].strip())
caught |= {k for k in order_catalog if k.startswith('SK-')}

# Saknade = i datafil men inte i katalog, exkl. medvetna undantag
missing = {a: src for a, src in source_artnos.items()
           if a not in caught and a not in EXCLUDE_ARTNOS}

print(f"\n🛡️  Sortiment-check: {len(source_artnos)} artno i datafiler, "
      f"{len(caught)} i katalog, {len(EXCLUDE_ARTNOS)} medvetna undantag.")
if missing:
    print(f"\n❌ KATALOGEN SPEGLAR INTE SORTIMENTET — {len(missing)} artno saknas:")
    # Gruppera per källarray så det syns vilken sektion som glömts
    by_src = {}
    for a, src in sorted(missing.items()):
        by_src.setdefault(src, []).append(a)
    for src, arts in by_src.items():
        print(f"   {src}")
        for a in arts:
            print(f"      • {a}  ({source_artnos[a]})")
    print("\n   Åtgärd: lägg in arrayen i quote-catalog-byggandet ovan, eller —")
    print("   om artikeln MEDVETET ska stå utanför offertkatalogen — addera")
    print("   artno till EXCLUDE_ARTNOS med kommentar om varför.")
    sys.exit(1)

print("✅ Sortiment-check OK — alla artiklar finns i offertkatalogen.")

# ── Monteringskatalog (src/data/montering-catalog.json) ──────────────────────
# Kompakt uppslagstabell för src/lib/montering.cjs. Läses av Layout.astro
# (window.skMontering på alla sidor), admin och serverfunktionerna. Genereras
# vid varje bygge — committas ej.
#   items[artno] = { t: monteringMin, b?: bemanning, s?: skalning, m?: 1 (manuell),
#                    x?: [[artno, antal], …] (scenpaket = sina moduler + tak) }
#   alias[slug]  = artno
MON_MODULE_BY_SURFACE = {
    '1x1-halkfri': ('SK-SCN-MOD-0001', 1),
    '1x2-slat':    ('SK-SCN-MOD-0002', 2),
    '1x2-halkfri': ('SK-SCN-MOD-0003', 2),
}
mon_items, mon_alias = {}, {}

def _mon_entry(d):
    e = {'t': d['monteringMin']}
    if isinstance(d.get('monteringBemanning'), (int, float)) and d['monteringBemanning'] != 1:
        e['b'] = d['monteringBemanning']
    if d.get('monteringSkalning') and d['monteringSkalning'] != 'styck':
        e['s'] = d['monteringSkalning']
    if d.get('monteringManuell'):
        e['m'] = 1
    return e

def _mon_walk(x, in_service_file=False):
    if isinstance(x, dict):
        a = (x.get('artno') or '').strip()
        if a:
            if isinstance(x.get('monteringMin'), (int, float)):
                mon_items[a] = _mon_entry(x)
            elif in_service_file or x.get('type') == 'service':
                mon_items.setdefault(a, {'t': 0})
            for sk in ('slug', 'id'):
                s = x.get(sk)
                if isinstance(s, str) and s and s != a and not s.startswith('SK-'):
                    mon_alias.setdefault(s, a)
        for k, v in x.items():
            _mon_walk(v, in_service_file)
    elif isinstance(x, list):
        for v in x:
            _mon_walk(v, in_service_file)

for fn, data in _SOURCE_FILES.items():
    _mon_walk(data, in_service_file=(fn == 'tjanster.json'))
# DJ-spel är tjänster även om type saknas på raden
for a in DJ_SVC_ARTNOS:
    mon_items.setdefault(a, {'t': 0})

# Scenpaket → moduler (standardyta) + ev. tak
for p in scenes.get('products', []):
    a = (p.get('artno') or '').strip()
    c = p.get('config') or {}
    mod = MON_MODULE_BY_SURFACE.get(c.get('defaultSurface'))
    if not a or not mod or not c.get('width') or not c.get('depth'):
        continue
    parts = [[mod[0], -(-(c['width'] * c['depth']) // mod[1])]]
    tak = c.get('tak') or {}
    if tak.get('artno'):
        parts.append([tak['artno'].strip(), 1])
    mon_items[a] = {'x': parts}

mon = frakt.get('montering', {})
mon_params = {k: mon[k] for k in ('prisPerTimme', 'minDebiteringMin', 'avrundaTillMin', 'bemanning') if k in mon}
mon_params['modell'] = {k: v for k, v in (mon.get('modell') or {}).items() if not k.startswith('_')}
mon_path = os.path.join(BASE, 'src/data/montering-catalog.json')
with open(mon_path, 'w', encoding='utf-8') as f:
    json.dump({'params': mon_params, 'items': mon_items, 'alias': mon_alias},
              f, ensure_ascii=False, separators=(',', ':'))
print(f"\n✅ montering-catalog.json: {len(mon_items)} artiklar, {len(mon_alias)} alias")

# ── Monteringskontroll (varning) ──────────────────────────────────────────────
# Varje aktiv hyrprodukt ska ha monteringMin (0 = ingen montering). Varnar i dag;
# kan göras till stopp (sys.exit(1)) när sortimentet är ifyllt.
MON_EXEMPT = {
    'SK-BLD-0013',  # LED-vägg på tross — bundle med monteringFast på split-raderna
}
mon_missing = []
def _mon_check(x, fn):
    if isinstance(x, dict):
        a = (x.get('artno') or '').strip()
        if (a and x.get('active', True) is not False and x.get('type') != 'service'
                and a not in mon_items and a not in MON_EXEMPT and a not in EXCLUDE_ARTNOS):
            mon_missing.append((a, fn, x.get('name', '')))
        for k, v in x.items():
            if k in _NESTED_COMPONENT_KEYS or k == 'linkedServices':
                continue
            _mon_check(v, fn)
    elif isinstance(x, list):
        for v in x:
            _mon_check(v, fn)
for fn, data in _SOURCE_FILES.items():
    if fn != 'tjanster.json':
        _mon_check(data, fn)
if mon_missing:
    print(f"⚠️  Monteringskontroll: {len(mon_missing)} aktiva artiklar saknar monteringMin:")
    for a, fn, n in mon_missing:
        print(f"      • {a}  {n}  ({fn})")
else:
    print("✅ Monteringskontroll OK — alla aktiva artiklar har monteringstid.")

# ── Engångsprissatta artiklar (2026-12-06) ───────────────────────────────────
# Artiklar med "engangspris": true i datafilerna (förbrukning som rökvätska och
# granulat, DJ-spelningar och DJ-paket) prissätts en gång per order — aldrig
# per hyresdygn. src/lib/day-pricing.js, netlify/functions/_day-display.js och
# ordersidan läser listan. Flaggan i datan är källan, aldrig artikelnumret.
def _engangs(node, out):
    if isinstance(node, dict):
        if node.get('engangspris') is True and node.get('artno'):
            out.add(node['artno'])
            # Äldre varukorgsrader kan sakna artno och bära sluggen som id.
            if node.get('slug'):
                out.add(node['slug'])
        for v in node.values():
            _engangs(v, out)
    elif isinstance(node, list):
        for v in node:
            _engangs(v, out)

_eng = set()
for _f in sorted(os.listdir(os.path.join(BASE, 'src/data'))):
    if _f.endswith('.json') and _f not in ('quote-catalog.json', 'order-catalog-flat.json',
                                           'montering-catalog.json', 'engangs-artiklar.json'):
        _engangs(load(_f), _eng)
eng_path = os.path.join(BASE, 'src/data/engangs-artiklar.json')
with open(eng_path, 'w', encoding='utf-8') as f:
    json.dump(sorted(_eng), f, ensure_ascii=False)
print(f"✅ engangs-artiklar.json: {len(_eng)} artnos och sluggar prissätts en gång per order")
