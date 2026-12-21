"""Antponette site build. Stdlib only.   python3 -I build.py   → dist/ (+ engine/dist/_worker.js laid in by tools/deploy.py)

  src/pages/*.html   page bodies with a front-matter comment (title, description, path, nav, modules, bodyclass)
  src/docs/*.md      docs pages → /docs/<slug> (index.md → /docs)
  assets/ vendor/ config.js favicon* icons _headers manifest.webmanifest llms.txt → copied
Every local /assets, /vendor and /config.js reference gets ?v=<content hash>; our own ES-module imports of ./x.js too."""
import hashlib, html, json, os, re, shutil

HERE = os.path.dirname(os.path.abspath(__file__))
SRC, DIST = os.path.join(HERE, 'src'), os.path.join(HERE, 'dist')
SITE = 'https://antponette.family'
OG = '/assets/img/og-antponette-1222.jpg'
STATIC = ['assets', 'vendor', 'config.js', 'favicon.svg', 'favicon-32.png', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png',
          '_headers', 'manifest.webmanifest']
esc = lambda s: html.escape(str(s), quote=True)

# ------------------------------------------------------------------ markdown (small subset)
def front(text):
    meta, body = {}, text
    m = re.match(r'^---\n(.*?)\n---\n?', text, re.S) or re.match(r'^<!--\n(.*?)\n-->\n?', text, re.S)
    if m:
        for line in m.group(1).splitlines():
            if ':' in line and not line.startswith(' '):
                k, v = line.split(':', 1)
                meta[k.strip()] = v.strip()
        body = text[m.end():]
    return meta, body


def slugify(s):
    s = re.sub(r'<[^>]+>', '', s).lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-') or 'section'


def inline(s):
    codes = []
    def keep(m):
        codes.append('<code>' + esc(m.group(1)) + '</code>')
        return '\x00%d\x00' % (len(codes) - 1)
    s = re.sub(r'`([^`]+)`', keep, s)
    s = esc(s).replace('&#x27;', "'")
    s = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', s)
    s = re.sub(r'(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])', r'<em>\1</em>', s)
    def link(m):
        text, url = m.group(1), html.unescape(m.group(2))
        if url.startswith('link:'):
            return '<a href="#" data-link="%s">%s</a>' % (esc(url[5:]), text)
        ext = url.startswith('http')
        return '<a href="%s"%s>%s%s</a>' % (esc(url), ' target="_blank" rel="noopener"' if ext else '', text, ' <span class="ext" aria-hidden="true">&#8599;</span>' if ext else '')
    s = re.sub(r'\[([^\]]+)\]\(([^)\s]+)\)', link, s)
    return re.sub(r'\x00(\d+)\x00', lambda m: codes[int(m.group(1))], s)


def md(text):
    lines = text.replace('\r', '').split('\n')
    out, toc, i, used, para = [], [], 0, set(), []
    def flush():
        if para:
            out.append('<p>' + inline(' '.join(x.strip() for x in para)) + '</p>'); para.clear()
    while i < len(lines):
        st = lines[i].strip()
        if st.startswith('```'):
            flush(); lang = st[3:].strip() or 'text'; buf = []; i += 1
            while i < len(lines) and not lines[i].strip().startswith('```'):
                buf.append(lines[i]); i += 1
            i += 1
            code = esc('\n'.join(buf)).replace('&#x27;', "'")
            out.append(f'<div class="code" data-lang="{esc(lang)}"><div class="code__bar"><span>{esc(lang)}</span><button class="copy" type="button" data-copy-code>Copy</button></div><pre><code>{code}</code></pre></div>')
            continue
        m = re.match(r'^(#{2,4})\s+(.*)$', st)
        if m:
            flush(); lvl = len(m.group(1)); title = m.group(2).strip()
            hid = slugify(title); base = hid; n = 2
            while hid in used: hid = f'{base}-{n}'; n += 1
            used.add(hid)
            if lvl == 2: toc.append((hid, re.sub(r'<[^>]+>', '', inline(title))))
            out.append(f'<h{lvl} id="{hid}">{inline(title)}</h{lvl}>'); i += 1; continue
        if st.startswith('|'):
            flush(); rows = []
            while i < len(lines) and lines[i].strip().startswith('|'):
                rows.append(lines[i].strip()); i += 1
            cells = lambda r: [c.strip() for c in r.strip('|').split('|')]
            head = cells(rows[0]); body = [cells(r) for r in rows[1:] if not re.match(r'^\|?\s*:?-{2,}', r)]
            t = ['<div class="tablewrap"><table class="mdt"><thead><tr>' + ''.join(f'<th>{inline(c)}</th>' for c in head) + '</tr></thead><tbody>']
            t += ['<tr>' + ''.join(f'<td>{inline(c)}</td>' for c in r) + '</tr>' for r in body]
            out.append(''.join(t) + '</tbody></table></div>'); continue
        if re.match(r'^([-*]|\d+\.)\s+', st):
            flush(); ordered = bool(re.match(r'^\d+\.', st)); items = []
            while i < len(lines):
                s2 = lines[i].strip(); mm = re.match(r'^([-*]|\d+\.)\s+(.*)$', s2)
                if mm and bool(re.match(r'^\d+\.', s2)) == ordered: items.append(mm.group(2)); i += 1
                elif s2 and lines[i].startswith(('  ', '\t')) and items: items[-1] += ' ' + s2; i += 1
                else: break
            tag = 'ol' if ordered else 'ul'
            out.append(f'<{tag}>' + ''.join(f'<li>{inline(x)}</li>' for x in items) + f'</{tag}>'); continue
        if st.startswith('>'):
            flush(); buf = []
            while i < len(lines) and lines[i].strip().startswith('>'):
                buf.append(lines[i].strip()[1:].strip()); i += 1
            out.append('<div class="callout">' + inline(' '.join(buf)) + '</div>'); continue
        if not st:
            flush(); i += 1; continue
        para.append(st); i += 1
    flush()
    return '\n'.join(out), toc


# ------------------------------------------------------------------ shell
ICON = {
    'x': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.9 2H22l-6.8 7.8L23 22h-6.2l-4.8-6.3L6.4 22H3.3l7.3-8.3L1 2h6.3l4.4 5.8L18.9 2Zm-1.1 18h1.7L6.3 3.9H4.5L17.8 20Z"/></svg>',
    'tg': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21.9 4.3 18.7 19.4c-.2 1-.9 1.3-1.8.8l-4.9-3.6-2.4 2.3c-.3.3-.5.5-1 .5l.4-5 9.1-8.2c.4-.4-.1-.6-.6-.2L6.3 13 1.5 11.5c-1-.3-1-1 .2-1.5l18.8-7.2c.9-.3 1.6.2 1.4 1.5Z"/></svg>',
    'gh': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 .5a11.5 11.5 0 0 0-3.6 22.4c.6.1.8-.3.8-.6v-2c-3.2.7-3.9-1.5-3.9-1.5-.5-1.3-1.3-1.7-1.3-1.7-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.7-1.6-2.6-.3-5.3-1.3-5.3-5.7 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.2 1.2a11 11 0 0 1 5.8 0c2.2-1.5 3.2-1.2 3.2-1.2.6 1.6.2 2.8.1 3.1.8.8 1.2 1.9 1.2 3.1 0 4.4-2.7 5.4-5.3 5.7.4.4.8 1.1.8 2.2v3.2c0 .3.2.7.8.6A11.5 11.5 0 0 0 12 .5Z"/></svg>',
    'arrow': '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 12 12 4M5.5 4H12v6.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    'copy': '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="5" y="5" width="8.5" height="8.5" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M3 10.5V3.6C3 3 3.4 2.6 4 2.6h6.6" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
}
NAV = [('radar', '/radar', 'ANT Radar'), ('vault', '/vault', 'Cat Vault'), ('token', '/token', 'Token'), ('game', '/game', 'Game'),
       ('roadmap', '/roadmap', 'Roadmap'), ('verify', '/verify', 'Verify'), ('docs', '/docs', 'Docs')]


def nav(active):
    links = ''.join(f'<a href="{h}"{" class=on aria-current=page" if k == active else ""}>{t}</a>' for k, h, t in NAV)
    sheet = ''.join(f'<a href="{h}">{t}</a>' for k, h, t in [('app', '/app', 'Dashboard')] + NAV)
    socials = (f'<a class="ico" data-link="x" href="#" aria-label="Antponette on X">{ICON["x"]}</a>'
               f'<a class="ico" data-link="telegram" href="#" aria-label="Antponette on Telegram">{ICON["tg"]}</a>'
               f'<a class="ico" data-link="github" href="#" aria-label="Antponette source code on GitHub">{ICON["gh"]}</a>')
    return f'''<header class="nav" id="top"><div class="wrap nav__bar">
  <a class="brand" href="/" aria-label="Antponette home"><img src="/assets/img/coin-96.png" width="26" height="26" alt="">Antponette <span class="brand__tag">$ANTPONETTE</span></a>
  <nav class="nav__links" aria-label="Main">{links}</nav>
  <div class="nav__r">{socials}<a class="btn btn--ghost btn--sm nav__app{" is-on" if active == "app" else ""}" href="/app">Dashboard</a><a class="btn btn--w btn--sm nav__buy" data-link="pons" href="#">Buy on Pons <span aria-hidden="true">↗</span></a>
    <button class="burger" type="button" aria-label="Menu" aria-expanded="false" data-burger><span></span><span></span></button></div>
</div>
<div class="sheet" data-sheet hidden><div class="wrap">{sheet}<div class="sheet__row">{socials}<a class="btn btn--j btn--sm" data-link="pons" href="#">Buy on Pons ↗</a></div></div></div>
</header>'''


def footer():
    return f'''<footer class="foot"><div class="wrap">
  <div class="foot__top">
    <div class="foot__big">The cat that only holds <em class="s jade">ANT.</em><br><span class="g">Let them hold ANT.</span></div>
    <div class="foot__cols">
      <div><span class="mono lab">Use</span><a href="/app">Dashboard</a><a href="/radar">ANT Radar</a><a href="/game">Catch the ant</a><a href="/docs/mcp">MCP server</a></div>
      <div><span class="mono lab">Token</span><a href="/token">How to buy</a><a href="/vault">Cat Vault</a><a href="/verify">Verify</a><a href="/roadmap">Roadmap</a></div>
      <div><span class="mono lab">Elsewhere</span><a data-link="x" href="#">X</a><a data-link="telegram" href="#">Telegram</a><a data-link="github" href="#">GitHub</a><a data-link="pons" href="#">Pons</a></div>
    </div>
  </div>
  <div class="credit"><span><i>Portrait of Antponette with a Golden Ant</i> · oil on canvas · after the Dutch masters</span><span>Independent meme. Not affiliated with Anthropic, Robinhood or Pons. © 2026</span></div>
</div></footer>'''


DIALOG = '''<dialog class="soon" data-soon aria-labelledby="soonT"><div class="soon__in">
  <span class="mono jade">Coming soon</span><h2 id="soonT" data-soon-title>Not live yet</h2>
  <p data-soon-text>This link isn't live yet. It switches on by itself, no reload needed.</p>
  <button class="btn btn--w btn--sm" type="button" data-soon-close>Close</button>
</div></dialog>
<div class="toast" data-toast role="status" aria-live="polite" hidden></div>'''


def shell(meta, body, active=''):
    title = meta.get('title', 'Antponette')
    full = title if 'Antponette' in title else f'{title} · Antponette'
    desc = meta.get('description', 'The cat that only holds ANT.')
    path = meta.get('path', '/')
    mods = ''.join(f'<script type="module" src="{m.strip()}"></script>' for m in meta.get('modules', '').split(',') if m.strip())
    pre = ''.join(f'<link rel="preload" as="image" href="{p.strip()}" fetchpriority="high"' + (' media="(min-width: 761px)"' if 'hero-1536' in p else ' media="(max-width: 760px)"' if 'hero-m' in p else '') + '>' for p in meta.get('preload', '').split(',') if p.strip())
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{esc(full)}</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="{SITE}{esc(path)}">
<meta name="theme-color" content="#0a0a0b">
<meta property="og:type" content="website"><meta property="og:site_name" content="Antponette">
<meta property="og:title" content="{esc(full)}"><meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{SITE}{esc(path)}"><meta property="og:image" content="{SITE}{OG}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{esc(full)}">
<meta name="twitter:description" content="{esc(desc)}"><meta name="twitter:image" content="{SITE}{OG}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="manifest" href="/manifest.webmanifest">
<link rel="preload" href="/assets/fonts/geist-var.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/geist-mono-var.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/instrument-serif-italic.woff2" as="font" type="font/woff2" crossorigin>
{pre}
<link rel="stylesheet" href="/assets/css/site.css">
<script src="/config.js"></script>
<script src="/vendor/gsap.min.js" defer></script>
<script src="/vendor/ScrollTrigger.min.js" defer></script>
<script type="module" src="/assets/js/core.js"></script>
{mods}
</head>
<body class="{esc(meta.get('bodyclass', ''))}">
<a class="skip" href="#main">Skip to content</a>
<div class="grain" aria-hidden="true"></div>
{nav(active)}
<main id="main">
{body}
</main>
{footer()}
{DIALOG}
</body>
</html>
'''


def page_head(kicker, title, lead, extra=''):
    return f'''<section class="phead"><div class="wrap">
  <div class="mono kick"><i></i>{kicker}</div>
  <h1 class="h1" data-split>{title}</h1>
  <p class="lede">{lead}</p>{extra}
</div></section>'''


# ------------------------------------------------------------------ pages
URLS = []


def build_pages(write):
    d = os.path.join(SRC, 'pages')
    for f in sorted(os.listdir(d)):
        if not f.endswith('.html'): continue
        meta, body = front(open(os.path.join(d, f), encoding='utf-8').read())
        for k, v in ICON.items(): body = body.replace('{{icon:%s}}' % k, v)
        body = re.sub(r'\{\{head:(.*?)\|(.*?)\|(.*?)\}\}', lambda m: page_head(m.group(1), m.group(2), m.group(3)), body, flags=re.S)
        write(f, shell(meta, body, meta.get('nav', '')))
        if f != '404.html': URLS.append(meta.get('path', '/' + f[:-5]))


DOCS_NAV = []


def build_docs(write):
    d = os.path.join(SRC, 'docs')
    docs = []
    for f in sorted(os.listdir(d)):
        if f.endswith('.md'):
            meta, body = front(open(os.path.join(d, f), encoding='utf-8').read())
            meta['slug'] = f[:-3]; meta['_body'] = body; docs.append(meta)
    docs.sort(key=lambda m: float(m.get('order', 99)))
    side = '<nav class="dside" aria-label="Docs">' + ''.join(
        f'<a href="{"/docs" if m["slug"] == "index" else "/docs/" + m["slug"]}" data-slug="{m["slug"]}">{esc(m.get("nav", m["title"]))}</a>' for m in docs) + '</nav>'
    for m in docs:
        h, toc = md(m['_body'])
        url = '/docs' if m['slug'] == 'index' else '/docs/' + m['slug']
        tocx = ('<aside class="dtoc"><span class="mono lab">On this page</span>' + ''.join(f'<a href="#{i}">{t}</a>' for i, t in toc) + '</aside>') if len(toc) > 1 else '<aside class="dtoc"></aside>'
        body = f'''<section class="phead phead--doc"><div class="wrap"><div class="mono kick"><i></i>Docs{(" · " + esc(m.get("nav", ""))) if m["slug"] != "index" else ""}</div>
  <h1 class="h1">{esc(m["title"])}</h1><p class="lede">{inline(m.get("lead", m.get("description", "")))}</p></div></section>
<section class="docs"><div class="wrap docs__grid">{side.replace(f'data-slug="{m["slug"]}"', f'data-slug="{m["slug"]}" class="on" aria-current="page"')}<article class="prose">{h}</article>{tocx}</div></section>'''
        write(('docs.html' if m['slug'] == 'index' else f'docs/{m["slug"]}.html'), shell({'title': m['title'], 'description': m.get('description', ''), 'path': url, 'modules': '/assets/js/docs.js'}, body, 'docs'))
        URLS.append(url); DOCS_NAV.append((m['title'], url, m.get('description', '')))


# ------------------------------------------------------------------ hashing
REF = re.compile(r'''((?:src|href|srcset|data-[a-z]+)=["'])(/(?:assets|vendor)/[A-Za-z0-9_./-]+\.(?:css|js|mjs|svg|png|jpg|webp|woff2)|/config\.js|/favicon\.svg|/favicon-32\.png|/apple-touch-icon\.png)(?:\?v=[0-9a-f]+)?(["'])''')
IMP = re.compile(r'''((?:from|import)\s*\(?\s*['"])(\./[A-Za-z0-9_-]+\.js|/vendor/[A-Za-z0-9_.-]+\.js)(?:\?v=[0-9a-f]+)?(['"])''')


def digest(p):
    f = os.path.join(DIST, p.lstrip('/'))
    return hashlib.sha1(open(f, 'rb').read()).hexdigest()[:10] if os.path.isfile(f) else None


def main():
    if os.path.isdir(DIST): shutil.rmtree(DIST)
    os.makedirs(DIST)
    for s in STATIC:
        p = os.path.join(HERE, s)
        if os.path.isdir(p): shutil.copytree(p, os.path.join(DIST, s), ignore=shutil.ignore_patterns('.DS_Store'))
        elif os.path.isfile(p): shutil.copy2(p, os.path.join(DIST, s))
    written = []
    def write(rel, text):
        fp = os.path.join(DIST, rel); os.makedirs(os.path.dirname(fp), exist_ok=True)
        open(fp, 'w', encoding='utf-8').write(text); written.append(rel)
    build_pages(write); build_docs(write)
    # llms.txt: hand-written head + generated page list
    head = open(os.path.join(HERE, 'llms.txt'), encoding='utf-8').read().rstrip() + '\n'
    head += '\n## Docs\n\n' + ''.join(f'- [{t}]({SITE}{u}){": " + d if d else ""}\n' for t, u, d in DOCS_NAV)
    open(os.path.join(DIST, 'llms.txt'), 'w', encoding='utf-8').write(head)
    # JS: imports between our own modules (leaf first: two passes are enough for our depth)
    jsdir = os.path.join(DIST, 'assets', 'js')
    for _ in range(3):
        for f in sorted(os.listdir(jsdir)):
            if not f.endswith('.js'): continue
            fp = os.path.join(jsdir, f); src = open(fp, encoding='utf-8').read()
            def fix(m):
                tgt = m.group(2)
                p = '/assets/js/' + tgt[2:] if tgt.startswith('./') else tgt
                d = digest(p)
                return m.group(1) + tgt + (f'?v={d}' if d else '') + m.group(3)
            out = IMP.sub(fix, src)
            if out != src: open(fp, 'w', encoding='utf-8').write(out)
    for root, _, files in os.walk(os.path.join(DIST, 'assets')):
        for f in files:
            if f.endswith('.css'):
                fp = os.path.join(root, f); src = open(fp, encoding='utf-8').read()
                out = re.sub(r'url\("?(/assets/[A-Za-z0-9_./-]+)"?\)', lambda m: f'url("{m.group(1)}?v={digest(m.group(1))}")' if digest(m.group(1)) else m.group(0), src)
                if out != src: open(fp, 'w', encoding='utf-8').write(out)
    for rel in written:
        if not rel.endswith('.html'): continue
        fp = os.path.join(DIST, rel); src = open(fp, encoding='utf-8').read()
        out = REF.sub(lambda m: m.group(1) + m.group(2) + (f'?v={digest(m.group(2))}' if digest(m.group(2)) else '') + m.group(3), src)
        if out != src: open(fp, 'w', encoding='utf-8').write(out)
    # data-src images used by JS (e.g. coin textures) keep their own ?v via data attributes
    sm = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'] + [f'<url><loc>{SITE}{u}</loc></url>' for u in URLS] + ['</urlset>']
    open(os.path.join(DIST, 'sitemap.xml'), 'w').write('\n'.join(sm) + '\n')
    open(os.path.join(DIST, 'robots.txt'), 'w').write(f'User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: {SITE}/sitemap.xml\n')
    print(f'build: {len([w for w in written if w.endswith(".html")])} pages → dist/ ({len(URLS)} in sitemap)')


if __name__ == '__main__':
    main()
