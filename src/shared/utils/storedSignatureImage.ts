/** Stored local signature evidence only: never permit an arbitrary URL to reach Image/jsPDF. */
const RASTER_DATA = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/i;
const SVG_DATA = /^data:image\/svg\+xml(?:;(base64|utf8|charset=utf-8))?,(.+)$/is;
const MAX_STORED_SIGNATURE_LENGTH = 1_000_000;

function decodeBase64(value: string): string | null {
  if (value.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return null;
  try {
    const decoded = atob(value);
    return btoa(decoded) === value ? decoded : null;
  } catch { return null; }
}

// The historical stored signature SVG contains only path/shape/text drawing.
// No styles, scripts, linked resources, XML entities, or other active SVG features.
const PASSIVE_TAGS = new Set(['svg', 'g', 'path', 'line', 'polyline', 'polygon', 'rect', 'circle', 'ellipse', 'text', 'tspan', 'title', 'desc']);
const PASSIVE_ATTRS = new Set(['xmlns', 'viewBox', 'width', 'height', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'rx', 'ry', 'r', 'd', 'points', 'fill', 'fill-rule', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-dasharray', 'stroke-dashoffset', 'opacity', 'transform', 'preserveAspectRatio', 'font-family', 'font-size', 'font-weight', 'font-style', 'text-anchor', 'dominant-baseline', 'dx', 'dy']);
const TEXT_TAGS = new Set(['text', 'tspan', 'title', 'desc']);
const UNSAFE_XML_REFERENCE = /&(?!(?:amp|lt|gt|quot|apos);)/;

function isPassiveSignatureSvg(raw: string): boolean {
  // Tokenize the restricted XML subset rather than attempting to blacklist active content.
  const xml = raw.trim();
  if (UNSAFE_XML_REFERENCE.test(xml)) return false;
  const tokens = xml.match(/<[^<>]*>|[^<]+/gs);
  if (!tokens || tokens.join('') !== xml) return false;
  const stack: string[] = [];
  let roots = 0;
  for (const token of tokens) {
    if (!token.startsWith('<')) {
      if (token.trim() && !TEXT_TAGS.has(stack.at(-1) ?? '')) return false;
      continue;
    }
    const close = token.match(/^<\/([a-zA-Z][a-zA-Z0-9]*)\s*>$/);
    if (close) {
      if (stack.pop() !== close[1]) return false;
      continue;
    }
    const open = token.match(/^<([a-zA-Z][a-zA-Z0-9]*)([\s\S]*?)(\/?)>$/);
    if (!open || !PASSIVE_TAGS.has(open[1])) return false;
    const [, tag, attrs, selfClosing] = open;
    if (!stack.length && (tag !== 'svg' || ++roots !== 1)) return false;

    const seen = new Set<string>();
    let remainder = attrs;
    while (remainder.trim()) {
      const attr = remainder.match(/^\s+([a-zA-Z][a-zA-Z0-9-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/);
      if (!attr) return false;
      const [, name, double, single] = attr;
      const value = double ?? single;
      if (!PASSIVE_ATTRS.has(name) || seen.has(name)) return false;
      seen.add(name);
      if (name === 'xmlns') {
        if (tag !== 'svg' || value !== 'http://www.w3.org/2000/svg') return false;
      } else if (/url\s*\(|[&\\<>]/i.test(value)) {
        // No indirect URLs (including entity-encoded or CSS-escaped references).
        return false;
      }
      remainder = remainder.slice(attr[0].length);
    }
    if (!selfClosing) stack.push(tag);
  }
  return roots === 1 && stack.length === 0;
}

/** URL/encoding/type allowlist for display and PDF. Decoding/rendering can still fail;
 * callers must surface a missing/unreadable state, never replace actual signatures.
 */
export function signatureImageSource(value?: string | null): string | null {
  if (typeof value !== 'string') return null;
  const source = value.trim();
  if (!source || source.length > MAX_STORED_SIGNATURE_LENGTH) return null;
  const raster = source.match(RASTER_DATA);
  if (raster) {
    const decoded = decodeBase64(raster[2]);
    if (!decoded) return null;
    switch (raster[1].toLowerCase()) {
      case 'png':
        return decoded.length >= 45 && decoded.startsWith('\x89PNG\r\n\x1a\n\0\0\0\rIHDR') &&
          decoded.endsWith('\0\0\0\0IEND\xaeB`\x82') ? source : null;
      case 'jpeg':
        return decoded.length > 12 && decoded.startsWith('\xff\xd8\xff') && decoded.endsWith('\xff\xd9') ? source : null;
      case 'webp': {
        const size = decoded.charCodeAt(4) + decoded.charCodeAt(5) * 256 +
          decoded.charCodeAt(6) * 65536 + decoded.charCodeAt(7) * 16777216;
        return decoded.length >= 20 && decoded.startsWith('RIFF') && size + 8 === decoded.length &&
          decoded.slice(8, 12) === 'WEBP' && /^(?:VP8 |VP8L|VP8X)$/.test(decoded.slice(12, 16)) ? source : null;
      }
    }
  }
  const svg = source.match(SVG_DATA);
  if (svg) {
    try {
      const markup = svg[1]?.toLowerCase() === 'base64'
        ? new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(decodeBase64(svg[2]) ?? '', c => c.charCodeAt(0)))
        : decodeURIComponent(svg[2]);
      if (isPassiveSignatureSvg(markup)) return source;
    } catch { /* malformed SVG encoding */ }
  }
  return null;
}
