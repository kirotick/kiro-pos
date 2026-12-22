# KIRO build step (owner 21 Dec 2026): the layout follows the DEVICE, not the window size.
#
# The stylesheets were written with screen-width rules such as "@media (min-width: 900px)". A browser applies
# those to the window width, so turning an iPad, opening split screen or narrowing a computer window changed
# the whole layout. This step rewrites every width rule into a class rule:
#     @media (min-width: 900px) { .x { ... } }   ->   :where(html.mn900) .x { ... }
#     @media (max-width: 640px) { .x { ... } }   ->   :where(html.mx640) .x { ... }
# Other conditions in the same rule (dark mode, hover, print, motion) stay real media conditions.
# The app then sets those classes on <html> from a "layout width" chosen by the device type:
#     phone -> phone layout, tablet -> tablet layout, computer -> computer layout, whatever the window does.
# :where() adds no strength, so every rule keeps exactly the strength (specificity) it had before.
import re

WIDTH = re.compile(r'\(\s*(min|max)-width\s*:\s*(\d+(?:\.\d+)?)px\s*\)', re.I)


def _skip_string(css, i):
    q = css[i]
    i += 1
    while i < len(css):
        c = css[i]
        if c == '\\':
            i += 2
            continue
        if c == q:
            return i + 1
        i += 1
    return i


def _block_end(css, i):
    """css[i] == '{'; return index just after the matching '}' (strings and comments skipped)."""
    depth = 0
    n = len(css)
    while i < n:
        c = css[i]
        if c in '"\'':
            i = _skip_string(css, i)
            continue
        if c == '/' and css.startswith('/*', i):
            j = css.find('*/', i + 2)
            i = n if j < 0 else j + 2
            continue
        if c == '{':
            depth += 1
        elif c == '}':
            depth -= 1
            if depth == 0:
                return i + 1
        i += 1
    raise ValueError('unbalanced braces')


def _statements(css):
    """Split a stylesheet body into top-level statements: ('comment'|'at'|'rule'|'text', prelude, body)."""
    out = []
    i, n = 0, len(css)
    start = 0
    while i < n:
        c = css[i]
        if c in '"\'':
            i = _skip_string(css, i)
            continue
        if c == '/' and css.startswith('/*', i):
            j = css.find('*/', i + 2)
            j = n if j < 0 else j + 2
            if css[start:i].strip() == '':
                out.append(('text', css[start:i], None))
                out.append(('comment', css[i:j], None))
                start = j
            i = j
            continue
        if c == ';' and css[start:i].lstrip().startswith('@'):
            out.append(('text', css[start:i + 1], None))  # @import / @charset
            i += 1
            start = i
            continue
        if c == '{':
            end = _block_end(css, i)
            prelude = css[start:i]
            body = css[i + 1:end - 1]
            out.append(('at' if prelude.strip().startswith('@') else 'rule', prelude, body))
            i = end
            start = i
            continue
        i += 1
    if start < n:
        out.append(('text', css[start:], None))
    return out


def _split_top(s, sep=','):
    parts, depth, cur, i = [], 0, '', 0
    while i < len(s):
        c = s[i]
        if c in '"\'':
            j = _skip_string(s, i)
            cur += s[i:j]
            i = j
            continue
        if c in '([':
            depth += 1
        elif c in ')]':
            depth -= 1
        if c == sep and depth == 0:
            parts.append(cur)
            cur = ''
        else:
            cur += c
        i += 1
    parts.append(cur)
    return parts


def _prefix_selector(sel, cls):
    s = sel.strip()
    if not s:
        return s
    w = ':where(.' + '.'.join(cls) + ')'
    m = re.match(r'html(?![\w-])', s)
    if m:
        return 'html' + w + s[4:]
    if s.startswith(':root'):
        return ':root' + w + s[5:]
    a = ':where(html.' + '.'.join(cls) + ') ' + s
    # A selector that may point at <html> itself ([data-theme=dark] …, ._ …) also gets a same-element form.
    if s[0] in '[.:#' and not s.startswith('::'):
        return a + ', :where(html.' + '.'.join(cls) + ')' + s
    return a


TH = set()


def _clean(rest):
    r = rest.strip()
    r = re.sub(r'\s+', ' ', r)
    for _ in range(4):
        r = re.sub(r'^\s*and\s+', '', r)
        r = re.sub(r'\s+and\s*$', '', r)
        r = re.sub(r'\band\s+and\b', 'and', r)
    r = r.strip()
    if r.lower() in ('', 'all', 'screen', 'only screen'):
        return ''
    return r


def process(css, outer=()):
    res = []
    for kind, prelude, body in _statements(css):
        if kind == 'rule':
            res.append((', '.join(_prefix_selector(x, outer) for x in _split_top(prelude)) + ' {' + body + '}') if outer else prelude + '{' + body + '}')
        elif kind == 'at':
            p = prelude.strip()
            if p.startswith('@media'):
                queries = _split_top(p[len('@media'):])
                if not any(WIDTH.search(q) for q in queries):
                    res.append(prelude + '{' + process(body, outer) + '}')
                    continue
                for q in queries:
                    cls = list(outer)
                    for k, num in WIDTH.findall(q):
                        c = ('mn' if k.lower() == 'min' else 'mx') + str(int(float(num)))
                        cls.append(c); TH.add(c)
                    rest = _clean(WIDTH.sub('', q))
                    inner = process(body, tuple(cls))
                    res.append(('@media ' + rest + ' {' + inner + '}') if rest else inner)
            elif p.startswith('@supports') or p.startswith('@layer') or p.startswith('@container'):
                res.append(prelude + '{' + process(body, outer) + '}')
            else:
                res.append(prelude + '{' + body + '}')
        else:
            res.append(prelude)
    return ''.join(res)


VP = re.compile(r'(?<![\w.#-])(-?\d*\.?\d+)((?:d|s|l)?(?:vh|vw|vmin|vmax))\b')


def _viewport_units(css):
    # When a narrow window draws the layout smaller (CSS zoom on <html>), "100vh" would be drawn smaller too and
    # leave an empty band. Dividing every viewport length by the zoom (--kz, 1 when not zoomed) keeps them full size.
    return VP.sub(lambda m: 'calc(' + m.group(1) + m.group(2) + ' / var(--kz, 1))', css)


def transform_css(css):
    return _viewport_units(process(css)), TH
