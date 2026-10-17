"""Draws the product book diagrams (docs/product/diagrams/*.svg) except srs-status.svg, which
scripts/product-book.mjs redraws from the SRS.

    python3 docs/product/diagrams/diagrams.py docs/product/diagrams
"""
import math, os, sys
from xml.sax.saxutils import escape as e

OUT = sys.argv[1]
NAVY, TEAL, AMBER, GREY, LIGHT, INK, GREEN, RED = '#1e3a5f', '#0f766e', '#b45309', '#64748b', '#f1f5f9', '#0f172a', '#15803d', '#b91c1c'
FONT = "font-family='Helvetica Neue, Helvetica, Arial, sans-serif'"


def svg(name, w, h, body):
    with open(os.path.join(OUT, name), 'w') as f:
        f.write(f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 {w} {h}' width='{w}' height='{h}' {FONT}>\n"
                f"<rect width='{w}' height='{h}' fill='#ffffff'/>\n{body}\n</svg>\n")


def text(x, y, s, size=12, fill=INK, weight='normal', anchor='middle', italic=False):
    st = " font-style='italic'" if italic else ''
    return f"<text x='{x:.1f}' y='{y:.1f}' font-size='{size}' fill='{fill}' font-weight='{weight}' text-anchor='{anchor}'{st}>{e(s)}</text>"


def box(x, y, w, h, fill, stroke='none', r=10, sw=1.5):
    return f"<rect x='{x:.1f}' y='{y:.1f}' width='{w:.1f}' height='{h:.1f}' rx='{r}' fill='{fill}' stroke='{stroke}' stroke-width='{sw}'/>"


ARROW = (f"<defs><marker id='a' viewBox='0 0 10 10' refX='9' refY='5' markerWidth='7' markerHeight='7' orient='auto-start-reverse'>"
         f"<path d='M0,0 L10,5 L0,10 z' fill='{GREY}'/></marker></defs>")


def line(x1, y1, x2, y2, color=GREY, dash=False, w=1.6):
    d = " stroke-dasharray='5 4'" if dash else ''
    return f"<line x1='{x1:.1f}' y1='{y1:.1f}' x2='{x2:.1f}' y2='{y2:.1f}' stroke='{color}' stroke-width='{w}' marker-end='url(#a)'{d}/>"


# 1 · octopus ---------------------------------------------------------------
tentacles = [
    ('Web UI', 'Playwright · Cypress · Selenium', 'WebdriverIO · Tosca · testRigor'),
    ('API and contracts', 'Postman · REST Assured · Karate', 'Bruno · Pact · ReadyAPI'),
    ('Mobile and devices', 'Appium · Maestro · Espresso', 'XCUITest · BrowserStack'),
    ('Performance', 'k6 · JMeter · Gatling · Locust', 'NeoLoad · LoadRunner'),
    ('Security', 'ZAP · Nuclei · Trivy · Semgrep', 'Burp · Snyk · Checkmarx'),
    ('Accessibility, visual', 'axe · Pa11y · Lighthouse', 'Applitools · Percy · Deque'),
    ('Data and BI', 'Great Expectations · Soda · dbt', 'QuerySurge · Power BI · Wiiisdom'),
    ('AI and agents', 'promptfoo · DeepEval · Ragas', 'Playwright agents · mabl · Tosca'),
    ('Resilience and chaos', 'Toxiproxy · Chaos Mesh', 'Gremlin · AWS FIS'),
    ('Dev tests, BDD', 'JUnit · pytest · Jest', 'Cucumber · Stryker · PIT'),
    ('Virtual services, data', 'WireMock · Microcks', 'Testcontainers · Tonic'),
    ('Observability', 'OpenTelemetry · Grafana', 'Datadog · Dynatrace'),
    ('Ecosystem', 'CI · trackers · test mgmt', 'secrets · chat · cloud'),
]
W, H = 960, 660
cx, cy = W / 2, H / 2 + 6
b = [ARROW]
n = len(tentacles)
nodes = []
for i, t in enumerate(tentacles):
    ang = -math.pi / 2 + i * 2 * math.pi / n
    nx, ny = cx + 382 * math.cos(ang), cy + 262 * math.sin(ang)
    nodes.append((nx, ny, ang, t))
for nx, ny, ang, t in nodes:
    mx = cx + 200 * math.cos(ang + 0.35)
    my = cy + 140 * math.sin(ang + 0.35)
    b.append(f"<path d='M{cx:.1f},{cy:.1f} Q{mx:.1f},{my:.1f} {nx:.1f},{ny:.1f}' fill='none' stroke='{TEAL}' stroke-opacity='0.55' stroke-width='9' stroke-linecap='round'/>")
for nx, ny, ang, (name, l1, l2) in nodes:
    b.append(box(nx - 87, ny - 30, 174, 60, '#ffffff', TEAL, 10, 1.6))
    b.append(text(nx, ny - 11, name, 13, NAVY, 'bold'))
    b.append(text(nx, ny + 6, l1, 10, GREY))
    b.append(text(nx, ny + 20, l2, 10, GREY))
b.append(f"<circle cx='{cx}' cy='{cy}' r='118' fill='{NAVY}'/>")
b.append(text(cx, cy - 46, 'KEYSTONE', 22, '#ffffff', 'bold'))
b.append(text(cx, cy - 26, 'the brain (protected library)', 11, '#cbd5e1', italic=True))
for k, s in enumerate(['rules from books and standards', 'KPIs · design check · release gate', 'traceability · evidence', 'carved engine services', 'generator · guided CLI · assess']):
    b.append(text(cx, cy - 4 + k * 16, s, 11, '#ffffff'))
svg('octopus.svg', W, H, '\n'.join(b))

# 2 · architecture -----------------------------------------------------------
W, H = 960, 470
b = [ARROW]
# client framework
b.append(box(30, 50, 640, 96, '#ecfdf5', TEAL))
b.append(text(350, 74, 'keystone-<client> — the client-owned framework (generated)', 14, TEAL, 'bold'))
b.append(text(350, 96, 'domains · cases · packs · CI and deploy triggers · configuration · evidence', 12))
b.append(text(350, 118, "the client's own suites, any tool: Playwright · Cypress · Selenium · WebdriverIO · Appium · k6 · JMeter · NeoLoad …", 11, GREY))
# library
b.append(box(30, 172, 640, 150, '#eff6ff', NAVY))
b.append(text(350, 194, 'Keystone library — licensed, locked build (@keystone/runtime)', 14, NAVY, 'bold'))
cols = [('Engine', ['rules · KPIs', 'design check · gate', 'traceability', 'carved services']),
        ('Modules', ['web · api · layers', 'mobile · perf', 'security · a11y', 'visual · data · mail']),
        ('Tool bridges', ['parity P0–P4', 'native plugins', 'results import', 'commercial CLI/API']),
        ('Adapters', ['CI · trackers', 'test management', 'secrets · chat', 'devices · agents'])]
for i, (h, items) in enumerate(cols):
    x = 46 + i * 156
    b.append(box(x, 206, 144, 104, '#ffffff', NAVY, 8, 1))
    b.append(text(x + 72, 226, h, 12, NAVY, 'bold'))
    for k, it in enumerate(items):
        b.append(text(x + 72, 244 + k * 16, it, 10.5))
# generator
b.append(box(30, 348, 640, 96, LIGHT, GREY))
b.append(text(350, 372, 'Generator and CLI — owner side', 14, INK, 'bold'))
steps = ['assess', 'configure', 'generate', 'licence', 'deliver', 'upgrade']
for i, s in enumerate(steps):
    x = 52 + i * 102
    b.append(box(x, 388, 90, 34, '#ffffff', GREY, 17, 1))
    b.append(text(x + 45, 410, s, 12))
# ecosystem
b.append(box(710, 50, 220, 394, '#fff7ed', AMBER))
b.append(text(820, 76, "Client's ecosystem", 14, AMBER, 'bold'))
for k, s in enumerate(['tickets: epics, stories, bugs', 'code: products and tests', 'CI/CD and GitOps', 'cloud and infrastructure', 'test management', 'chat and notifications', 'secrets vaults', 'devices and browsers', 'observability']):
    b.append(text(820, 106 + k * 34, s, 12))
b.append(line(350, 172, 350, 148))
b.append(text(400, 164, 'runs on', 11, GREY, anchor='start'))
b.append(line(350, 348, 350, 324))
b.append(text(400, 340, 'builds and ships', 11, GREY, anchor='start'))
b.append(line(670, 236, 708, 236))
b.append(line(708, 296, 672, 296))
b.append(text(820, 424, 'read by assess · fed by reports', 11, AMBER, italic=True))
svg('architecture.svg', W, H, '\n'.join(b))

# 3 · parity ladder ----------------------------------------------------------
W, H = 960, 330
b = []
levels = [('P0', 'Catalogued', ['named in the landscape', 'found by assess', 'offered by the CLI']),
          ('P1', 'Imported', ['results, failures,', 'durations in the model', 'summaries and gate']),
          ('P2', 'Native', ['plugin inside the tool', 'steps expected/actual', 'tags · run policy']),
          ('P3', 'Engine', ['carved services: waits,', 'healing, network, data,', 'evidence, SLA profiles']),
          ('P4', 'Generated', ['cases generated and', "kept in the tool's", 'idiom from one model'])]
shades = ['#cbd5e1', '#94a3b8', '#5eead4', TEAL, NAVY]
for i, (p, n_, d) in enumerate(levels):
    x = 40 + i * 180
    hgt = 92 + i * 52
    y = 316 - hgt
    b.append(box(x, y, 168, hgt, shades[i], 'none', 6))
    fill = '#ffffff' if i >= 3 else INK
    b.append(text(x + 84, y + 22, f'{p} · {n_}', 14, fill, 'bold'))
    for k, line_ in enumerate(d):
        b.append(text(x + 84, y + 42 + k * 15, line_, 11, fill))
svg('parity.svg', W, H, '\n'.join(b))

# 4 · journey ---------------------------------------------------------------
W, H = 960, 220
b = [ARROW]
stages = ['Discover', 'Assess', 'Configure', 'Generate', 'Licence', 'Adopt', 'Operate', 'Evolve', 'Renew']
cw = 100
for i, s in enumerate(stages):
    x = 26 + i * (cw + 3)
    y = 60
    col = [GREY, AMBER, TEAL, TEAL, NAVY, NAVY, NAVY, AMBER, GREY][i]
    pts = f"{x},{y} {x + cw - 14},{y} {x + cw},{y + 30} {x + cw - 14},{y + 60} {x},{y + 60} {x + 14},{y + 30}"
    b.append(f"<polygon points='{pts}' fill='{col}'/>")
    b.append(text(x + cw / 2 + 3, y + 28, f'{i + 1}', 11, '#ffffff'))
    b.append(text(x + cw / 2 + 3, y + 44, s, 12.5, '#ffffff', 'bold'))
b.append(f"<path d='M{26 + 7 * 103 + 50},{124} C{26 + 7 * 103 + 50},{190} {26 + 103 + 50},{190} {26 + 103 + 50},{126}' fill='none' stroke='{AMBER}' stroke-width='1.8' stroke-dasharray='6 4' marker-end='url(#a)'/>")
b.append(text(480, 206, 're-assess quarterly: progress from as-is to to-be', 12, AMBER))
svg('journey.svg', W, H, '\n'.join(b))

# 5 · roadmap ---------------------------------------------------------------
W, H = 960, 330
b = []
rel = [('0.8.x', 'released', ['product portfolio', 'API layers, Swagger 2', 'Acme 1.3.0'], GREEN),
       ('0.9.0', 'foundations', ['SonarQube clean', 'engine contract', 'conformance suites', 'trackers · tracing', 'mobile · guided CLI'], NAVY),
       ('0.10.0', 'assess · data', ['assessment roadmap', 'spec regeneration', 'risk and impact', 'data quality · BI', 'Cypress · Selenium', 'JMeter · Gatling'], TEAL),
       ('0.11.0', 'differentiators', ['quality intelligence', 'supervised agents', 'AI assurance', 'Pact · l10n'], TEAL),
       ('0.12.0', 'breadth', ['tool parity by demand', 'commercial perf', 'shift-right'], GREY),
       ('1.0.0', 'launch', ['protection choice', 'editions · licences', 'SBOM · signatures', 'first paying client'], AMBER)]
b.append(f"<line x1='30' y1='92' x2='930' y2='92' stroke='{GREY}' stroke-width='3'/>")
for i, (v, m, items, col) in enumerate(rel):
    x = 30 + i * 152
    b.append(f"<circle cx='{x + 70}' cy='92' r='12' fill='{col}'/>")
    b.append(text(x + 70, 66, v, 15, col, 'bold'))
    b.append(text(x + 70, 124, m, 11, GREY))
    b.append(box(x, 136, 142, 22 + 20 * len(items), LIGHT, 'none', 8))
    for k, it in enumerate(items):
        b.append(text(x + 8, 156 + k * 20, '• ' + it, 10.5, INK, anchor='start'))
svg('roadmap.svg', W, H, '\n'.join(b))

# 6 · market ----------------------------------------------------------------
W, H = 960, 360
b = [text(30, 30, 'USD billion', 13, NAVY, 'bold', 'start')]
years = [2026, 2027, 2028, 2029, 2030]
auto = [32 * 1.155 ** i for i in range(5)]
svc = [56 * 1.12 ** i for i in range(5)]
x0, y0, ph = 80, 300, 230
scale = ph / 100
for g in range(0, 101, 20):
    y = y0 - g * scale
    b.append(f"<line x1='{x0}' y1='{y:.1f}' x2='900' y2='{y:.1f}' stroke='#e2e8f0'/>")
    b.append(text(x0 - 10, y + 4, str(g), 10, GREY, anchor='end'))
for i, yr in enumerate(years):
    gx = x0 + 30 + i * 160
    for j, (vals, col) in enumerate([(auto, TEAL), (svc, NAVY)]):
        v = vals[i]
        bx = gx + j * 52
        b.append(f"<rect x='{bx}' y='{y0 - v * scale:.1f}' width='46' height='{v * scale:.1f}' fill='{col}' rx='3'/>")
        label = ('24–40' if j == 0 else '50–62') if i == 0 else f'{v:.0f}'
        b.append(text(bx + 23, y0 - v * scale - 6, label, 10.5, AMBER if i == 0 else col, 'bold'))
    b.append(text(gx + 49, y0 + 18, str(yr), 12))
lx = 600
b.append(box(lx, 48, 14, 14, TEAL, r=2) + text(lx + 22, 60, 'Automation testing (14–17% CAGR, midpoint 15.5%)', 11, anchor='start'))
b.append(box(lx, 68, 14, 14, NAVY, r=2) + text(lx + 22, 80, 'Testing and QA services (11–13%, midpoint 12%)', 11, anchor='start'))
b.append(text(lx, 100, '2026: range across publishers (amber)', 11, AMBER, anchor='start'))
b.append(text(480, 345, 'Projection is a planning view from the 2026 midpoints, not a publisher figure.', 10.5, GREY, italic=True))
svg('market.svg', W, H, '\n'.join(b))

# 7 · battleground ----------------------------------------------------------
W, H = 960, 320
b = [ARROW]
b.append(box(30, 110, 170, 70, NAVY))
b.append(text(115, 140, 'Keystone', 15, '#ffffff', 'bold'))
b.append(text(115, 160, 'library + generator', 11, '#cbd5e1'))
b.append(box(250, 110, 190, 70, TEAL))
b.append(text(345, 140, 'keystone-acme', 15, '#ffffff', 'bold'))
b.append(text(345, 160, "Acme's framework", 11, '#ccfbf1'))
b.append(line(200, 145, 248, 145))
b.append(text(224, 136, 'generates', 10, GREY))
b.append(box(490, 50, 440, 220, '#fff7ed', AMBER))
b.append(text(710, 74, 'acme-forge — Acme’s product portfolio', 14, AMBER, 'bold'))
prods = [('forge-shop-web', 'web shop'), ('forge-orders-api', 'orders API'), ('forge-web', 'code hosting UI'),
         ('forge-api', 'code hosting API'), ('forge-mobile', 'mobile (held)'), ('forge-shop-mobile', 'shop app (planned)'),
         ('forge-data', 'pipeline (proposed)'), ('forge-warehouse', 'warehouse (proposed)'), ('forge-insights', 'dashboard (proposed)')]
for i, (p, d) in enumerate(prods):
    x = 506 + (i % 3) * 140
    y = 88 + (i // 3) * 60
    b.append(box(x, y, 130, 52, '#ffffff', AMBER, 8, 1))
    b.append(text(x + 65, y + 22, p, 12, INK, 'bold'))
    b.append(text(x + 65, y + 39, d, 10.5, GREY))
b.append(line(440, 145, 488, 145))
b.append(text(464, 136, 'tests', 10, GREY))
b.append(f"<path d='M710,272 C710,300 115,290 115,184' fill='none' stroke='{RED}' stroke-width='1.8' stroke-dasharray='6 4' marker-end='url(#a)'/>")
b.append(text(420, 310, 'real defects with evidence → tracker → backlog: every capability proven here first', 12, RED))
svg('battleground.svg', W, H, '\n'.join(b))
print('ok')

# 8 · QAOps loop -------------------------------------------------------------
W, H = 960, 400
b = [ARROW]
stages = [('Trigger', AMBER, ['commit · PR · deploy · schedule', 'run policy per trigger', 'impacted tests only', 'systems up from compose']),
          ('Execute', TEAL, ["the client's tools, every branch", 'parallel · devices · data', 'flaky quarantine', 'virtual services, faults']),
          ('Report', NAVY, ['summary · triage · known fixes', 'defects to tracker, both ways', 'chat · test management', 'release gate with reasons']),
          ('Learn', GREEN, ['evidence center · trends', 'before and after Keystone', 'forecasts · market bands', 'knowledge intake → rules'])]
pos = [(250, 90), (710, 90), (710, 290), (250, 290)]
for (name, col, items), (x, y) in zip(stages, pos):
    b.append(box(x - 175, y - 70, 350, 140, '#ffffff', col, 12, 2))
    b.append(box(x - 175, y - 70, 350, 30, col, 'none', 12))
    b.append(text(x, y - 49, name, 15, '#ffffff', 'bold'))
    for k, it in enumerate(items):
        b.append(text(x, y - 15 + k * 22, it, 12))
b.append(line(426, 90, 532, 90, GREY, w=2.5))
b.append(line(710, 162, 710, 218, GREY, w=2.5))
b.append(line(532, 290, 426, 290, GREY, w=2.5))
b.append(line(250, 218, 250, 162, GREY, w=2.5))
b.append(f"<circle cx='480' cy='190' r='52' fill='{LIGHT}' stroke='{GREY}'/>")
b.append(text(480, 186, 'QA · Dev · Ops', 12, INK, 'bold'))
b.append(text(480, 204, 'shared metrics', 11, GREY))
svg('qaops.svg', W, H, '\n'.join(b))

# 9 · evidence center --------------------------------------------------------
W, H = 960, 380
b = [ARROW]
b.append(box(20, 20, 700, 340, '#ecfdf5', TEAL, 14, 2))
b.append(text(370, 46, "The client's house — their framework, their machines, their data", 13, TEAL, 'bold'))
srcs = ['runs of every tool', 'evidence files', 'deployments (DORA)', 'defects and tickets', 'assessment baseline']
for i, s_ in enumerate(srcs):
    b.append(box(40, 66 + i * 54, 170, 40, '#ffffff', GREY, 8, 1))
    b.append(text(125, 91 + i * 54, s_, 12))
    b.append(line(210, 86 + i * 54, 268, 190, GREY))
b.append(box(270, 110, 220, 160, NAVY, 'none', 12))
b.append(text(380, 140, 'Evidence center', 16, '#ffffff', 'bold'))
for k, s_ in enumerate(['history and KPIs', 'before and after Keystone', 'forecasts with intervals', 'market reference bands']):
    b.append(text(380, 168 + k * 22, s_, 12, '#e2e8f0'))
outs = ['report in the repo', "dataset → client's BI", 'auditor evidence pack']
for i, s_ in enumerate(outs):
    b.append(box(530, 110 + i * 56, 170, 40, '#ffffff', GREY, 8, 1))
    b.append(text(615, 135 + i * 56, s_, 12))
    b.append(line(490, 190, 528, 130 + i * 56, GREY))
b.append(box(760, 60, 180, 90, '#fff7ed', AMBER, 10, 1.5))
b.append(text(850, 88, 'Public market data', 12, AMBER, 'bold'))
b.append(text(850, 108, 'DORA bands, surveys', 11))
b.append(text(850, 126, 'via knowledge intake', 11))
b.append(line(760, 80, 492, 116, AMBER, dash=True))
b.append(box(760, 230, 180, 100, LIGHT, GREY, 10, 1.5))
b.append(text(850, 256, 'Keystone benchmark', 12, INK, 'bold'))
b.append(text(850, 276, 'opt-in only: anonymised,', 11))
b.append(text(850, 294, 'aggregate, reviewed by', 11))
b.append(text(850, 312, 'the client before sending', 11))
b.append(line(700, 300, 758, 290, GREY, dash=True))
svg('evidence-center.svg', W, H, '\n'.join(b))

# 10 · learning to client framework -----------------------------------------
W, H = 1440, 980
b = [ARROW]
b.append(text(720, 30, 'FROM EVIDENCE TO A CLIENT-OWNED FRAMEWORK', 22, NAVY, 'bold'))
b.append(text(720, 52, 'Owner-reviewed process; EVC-6 intake is Partial, and client-generation maturity varies by requirement.', 12, GREY))

pipeline = [
    (24, 74, 230, 126, 'Signals', AMBER, [
        'Owner and client needs',
        'Official docs · standards · repos',
        'Keystone tests and Acme battleground',
    ]),
    (274, 74, 240, 126, 'Capture and extract', AMBER, [
        'Source identity and provenance',
        'Claims, citations, capture status',
        'Untrusted until reviewed',
    ]),
    (534, 74, 270, 126, 'Research and compare', AMBER, [
        'Verify claims against authoritative sources',
        'Check freshness, duplicates and conflicts',
        'Map to strategy, SRS, maturity and plan',
    ]),
    (824, 74, 230, 126, 'Owner disposition', AMBER, [
        'Accept · reject · defer · duplicate',
        'Accepted changes get a linked card',
        'No automatic promotion',
    ]),
    (1074, 74, 342, 126, 'Product direction controls scope', NAVY, [
        'Vision · objectives · approved ADRs',
        'SRS says what is built and proven',
        'Release plan orders work; owner decides changes',
    ]),
]
for x, y, w, h, title, color, items in pipeline:
    b.append(box(x, y, w, h, '#ffffff', color, 12, 1.8))
    b.append(text(x + w / 2, y + 26, title, 14, color, 'bold'))
    for i, item in enumerate(items):
        b.append(text(x + w / 2, y + 52 + i * 19, item, 10.5, INK))
for x1, x2 in [(254, 274), (514, 534), (804, 824), (1054, 1074)]:
    b.append(line(x1, 137, x2, 137))

b.append(text(720, 232, 'THE FOUR KNOWLEDGE HOMES — DISTINCT SOURCES, LINKED BY EXPLICIT REFERENCES', 15, NAVY, 'bold'))
homes = [
    (24, '#eff6ff', NAVY, '1 · RULES', [
        'Sourced, broad QA/QE principles',
        'Normative; deterministic enforcement',
        'Feeds the licensed rule engine',
    ]),
    (380, '#f0fdfa', TEAL, '2 · BEST PRACTICES', [
        'Reviewed, context-specific guidance',
        'Playwright + k6 / Tracetest / ZAP',
        'Maestro stays mobile-specific',
    ]),
    (736, '#f8fafc', GREY, '3 · SKILLS', [
        'Reusable procedures for people or agents',
        'Author cases · supervise agents · triage',
        'Guides work; does not replace the engine',
    ]),
    (1092, '#ecfdf5', GREEN, '4 · CATALOGUE', [
        'Structured facts and mappings — not prose',
        'Playwright · Maestro · Bruno/SuperTest',
        'k6/Artillery · Tracetest · ZAP · status varies',
    ]),
]
for x, fill, color, title, items in homes:
    b.append(box(x, 252, 324, 158, fill, color, 12, 2.2 if title.startswith('4') else 1.5))
    b.append(text(x + 162, 282, title, 14, color, 'bold'))
    for i, item in enumerate(items):
        b.append(text(x + 162, 314 + i * 22, item, 10.5, INK))
    footer = {
        '1 · RULES': 'Feeds deterministic checks and gates',
        '2 · BEST PRACTICES': 'Context-specific advice, not universal rule',
        '3 · SKILLS': 'Workflow guidance, not runtime capability',
        '4 · CATALOGUE': 'Feeds assessment and guided CLI choices',
    }[title]
    b.append(text(x + 162, 390, footer, 9.5, color, 'bold'))

b.append(box(24, 430, 440, 76, '#fff7ed', AMBER, 10, 1.4))
b.append(text(244, 456, 'Knowledge review record', 13, AMBER, 'bold'))
b.append(text(244, 478, 'Source · claim · evidence · disposition · owner · date', 10.5))
b.append(box(480, 430, 460, 76, '#f8fafc', GREY, 10, 1.4))
b.append(text(710, 456, 'Delivery board', 13, GREY, 'bold'))
b.append(text(710, 478, 'SRS-linked cards · acceptance · dependencies · status', 10.5))
b.append(box(956, 430, 460, 76, '#eff6ff', NAVY, 10, 1.4))
b.append(text(1186, 456, 'Explicit trace links', 13, NAVY, 'bold'))
b.append(text(1186, 478, 'Source ↔ home ↔ SRS ↔ card ↔ implementation ↔ tests', 10.5))
b.append(text(720, 532, 'ASSESSMENT AND THE GUIDED CLI READ THE CATALOGUE; ONLY APPROVED RULES BECOME ENGINE POLICY', 13, NAVY, 'bold'))

delivery = [
    (24, 'Client needs and wants', TEAL, [
        'Products · systems · risks',
        'Existing tools · suites · CI',
        'Client remains data owner',
    ]),
    (262, 'Assess the current state', AMBER, [
        'Read-only discovery',
        'As-is → to-be → route',
        'ASM-1 Partial; ASM-2..6 Built',
    ]),
    (500, 'Guided CLI profile', TEAL, [
        'Choose QA branches and tools',
        'Validate needs, constraints, plan',
        'GEN-2 Missing',
    ]),
    (738, 'Generate the framework', TEAL, [
        'Build from approved profile',
        'Domains · packs · adapters · CI',
        'GEN-1 Built; GEN-4 Partial',
    ]),
    (976, 'Licensed Keystone runtime', NAVY, [
        'Deterministic engine + modules',
        'Tool bridges and client adapters',
        'Versioned rules; no source copied',
    ]),
    (1214, 'Operate in client house', NAVY, [
        'Client-owned repo and test suites',
        'Playwright · Maestro · k6 · others',
        'Run evidence and gate decisions',
    ]),
]
for x, title, color, items in delivery:
    b.append(box(x, 560, 202, 158, '#ffffff', color, 12, 1.7))
    b.append(text(x + 101, 589, title, 12.5, color, 'bold'))
    for i, item in enumerate(items):
        b.append(text(x + 101, 622 + i * 22, item, 9.5, INK))
for x1, x2 in [(226, 262), (464, 500), (702, 738), (940, 976), (1178, 1214)]:
    b.append(line(x1, 638, x2, 638))

b.append(box(24, 754, 650, 140, '#ecfdf5', TEAL, 12, 1.6))
b.append(text(349, 782, 'CLIENT FEEDBACK LOOP — STAYS WITH THE CLIENT', 13, TEAL, 'bold'))
b.append(text(349, 812, 'Runs · defects · traces · deployments · evidence center · trends', 11))
b.append(text(349, 836, 'Feeds the client’s next assessment and improvement plan.', 11))
b.append(text(349, 866, 'Raw client data does not flow back into Keystone.', 10, TEAL, 'bold'))
b.append(box(704, 754, 712, 140, '#fff7ed', AMBER, 12, 1.6))
b.append(text(1060, 782, 'KEYSTONE LEARNING LOOP — REVIEWED INPUTS ONLY', 13, AMBER, 'bold'))
b.append(text(1060, 812, 'Public tool/market signals + Keystone’s own tests and Acme battleground findings', 10.5))
b.append(text(1060, 836, 'Optional client aggregates only after anonymisation, review and explicit opt-in.', 10.5))
b.append(text(1060, 866, 'Evidence informs a proposal; an owner decision and card govern any change.', 10.5, AMBER, 'bold'))
b.append(f"<path d='M1400,754 C1432,700 1432,64 138,64 L138,72' fill='none' stroke='{AMBER}' stroke-width='1.8' stroke-dasharray='6 4' marker-end='url(#a)'/>")
b.append(text(1110, 738, 'public + Keystone-owned signals feed the next research cycle', 10, AMBER, anchor='start'))
b.append(line(1315, 720, 349, 754, TEAL, dash=True))
b.append(text(720, 928, 'Not neural-network learning: links are cited, reviewable records. AI is not called by the deterministic core.', 11, GREY))
b.append(text(720, 951, 'Built / Partial / Missing and tool parity come from the SRS and catalogue—not from this conceptual map.', 10, GREY))
svg('learning-to-framework.svg', W, H, '\n'.join(b))
