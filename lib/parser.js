const cheerio = require("cheerio");
const { URL } = require("url");

const STOP_WORDS = new Set([
  "the","a","an","and","or","but","in","on","at","to","for","of","with","by",
  "is","are","was","were","be","been","being","have","has","had","do","does",
  "did","will","would","could","should","may","might","shall","can","need",
  "it","its","this","that","these","those","you","he","she","we","they","me",
  "him","her","us","them","my","your","his","our","their","what","which","who",
  "how","not","no","nor","as","if","then","than","too","very","just","about",
  "above","after","again","all","also","am","any","because","before","between",
  "both","each","few","from","further","get","got","here","into","more","most",
  "new","now","only","other","over","own","same","so","some","such","there",
  "through","under","up","out","when","where","while","why",
]);

const JUNK_PATTERN = /^(https?|www|com|org|net|jpg|jpeg|png|gif|svg|webp|css|scss|less|html|xml|json|pdf|ico|woff|ttf|eot|mp[34]|wav|avi|mov|zip|tar|gz|min|src|href|div|span|img|var|const|let|function|return|null|undefined|true|false|class|module|import|export|require|window|document|config|data|node|webpack|chunk|static|assets|uploads|dist|build|public|next|prev|btn|nav|col|row|flex|grid|width|height|margin|padding|display|color|font|background|border|position|content|index|default|type|value|key|props|state|ref|callback|handler|error|params|query|path|url|uri|api|get|post|put|delete|push|pop|map|filter|reduce|foreach|length|array|object|string|number|boolean|script|style|noscript|xmlns|viewport|charset|utf|lang|rel|alt|title|meta|link|head|body|footer|header|main|section|article|aside|form|input|button|label|select|option|textarea|table|thead|tbody|tfoot|caption|figure|figcaption|video|audio|source|canvas|rect|circle|ellipse|line|polyline|polygon|text|tspan|defs|use|symbol|desc|clippath|mask|pattern|image|switch|animate|set|animatemotion|animatetransform)$/;

function isJunkWord(w) {
  return STOP_WORDS.has(w) || JUNK_PATTERN.test(w) || w.length > 25;
}

function tokenize(text) {
  return (text || "").toLowerCase().match(/[a-z]{3,}/g) || [];
}

function scoreNgrams(text, weight, singleScores, phraseScores) {
  const words = tokenize(text);

  for (const w of words) {
    if (!isJunkWord(w)) singleScores[w] = (singleScores[w] || 0) + weight;
  }

  for (let n = 2; n <= 6; n++) {
    for (let i = 0; i <= words.length - n; i++) {
      const chunk = words.slice(i, i + n);
      const meaningful = chunk.filter((w) => !isJunkWord(w)).length;
      if (meaningful < Math.ceil(n / 2)) continue;
      if (STOP_WORDS.has(chunk[0]) && STOP_WORDS.has(chunk[chunk.length - 1])) continue;
      const phrase = chunk.join(" ");
      phraseScores[phrase] = (phraseScores[phrase] || 0) + weight;
    }
  }
}

function extractKeywords($, topSingle = 15, topPhrases = 15) {
  const $clean = cheerio.load($.html());
  $clean("script, style, noscript, code, pre, svg, [hidden]").remove();
  $clean("header, footer, nav").remove();

  const singleScores = {};
  const phraseScores = {};

  function add(text, weight) {
    scoreNgrams(text, weight, singleScores, phraseScores);
  }

  add($("title").first().text(), 10);
  add($("meta[name='description']").attr("content"), 8);
  add($("meta[name='keywords']").attr("content"), 8);
  $("h1").each((_, el) => add($(el).text(), 6));
  $("h2").each((_, el) => add($(el).text(), 4));
  $("h3").each((_, el) => add($(el).text(), 3));
  add($clean("body").text(), 1);

  const single = Object.entries(singleScores)
    .sort((a, b) => b[1] - a[1])
    .slice(0, topSingle)
    .map(([w]) => w);

  const phrases = Object.entries(phraseScores)
    .filter(([, score]) => score >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, topPhrases)
    .map(([p]) => p);

  return { single, phrases };
}

// Resolve the real image src from an <img> element, handling lazy-load patterns
function resolveImgSrc(el, $) {
  const lazySrc = $(el).attr("data-lazy-src") || $(el).attr("data-src") || "";
  const src = $(el).attr("src") || "";
  if (lazySrc && !lazySrc.startsWith("data:")) return lazySrc;
  if (src && !src.startsWith("data:")) return src;
  return "";
}

// Extract all srcset URLs from an element (handles data-lazy-srcset, data-srcset, srcset)
function extractSrcsetUrls(el, $) {
  const raw = $(el).attr("data-lazy-srcset") || $(el).attr("data-srcset") || $(el).attr("srcset") || "";
  const urls = [];
  for (const entry of raw.split(",")) {
    const s = entry.trim().split(/\s+/)[0];
    if (s && !s.startsWith("data:")) urls.push(s);
  }
  return urls;
}

function parsePage(html, pageUrl) {
  const $ = cheerio.load(html);

  const title = $("title").first().text().trim();

  const SEO_META_TAGS = new Set([
    "description", "keywords", "og:description", "og:site_name",
    "og:title", "og:url", "twitter:card", "twitter:description", "twitter:title",
  ]);

  const meta = {};
  $("meta").each((_, el) => {
    const name = ($(el).attr("name") || $(el).attr("property") || "").toLowerCase();
    const content = $(el).attr("content") || "";
    if (name && content && SEO_META_TAGS.has(name)) meta[name] = content;
  });

  const canonicalTag = $("link[rel='canonical']").first();
  const canonical = canonicalTag.attr("href") || "";

  const headings = {};
  for (const level of ["h1", "h2", "h3"]) {
    headings[level] = [];
    $(level).each((_, el) => headings[level].push($(el).text().trim()));
  }

  const keywords = extractKeywords($);

  // ── All images from full page (for Image Scanner) ──────────
  // Only collect the canonical/primary src per <img> — skip srcset variants
  // Google indexes the main src (or data-lazy-src), not responsive sizes
  const allImages = [];
  $("img").each((_, el) => {
    const src = resolveImgSrc(el, $);
    const alt = $(el).attr("alt") || "";
    if (src) allImages.push({ src, alt });
  });
  const ogImage = $("meta[property='og:image']").attr("content") || "";
  if (ogImage && !ogImage.startsWith("data:")) allImages.push({ src: ogImage, alt: "og:image" });

  // ── SEO images (excluding header/footer/nav) ───────────────
  const $clean = cheerio.load(html);
  $clean("header, footer, nav").remove();

  const images = [];
  $clean("img").each((_, el) => {
    const src = resolveImgSrc(el, $clean);
    const alt = $clean(el).attr("alt") || "";
    if (src) images.push({ src, alt });
  });

  const links = [];
  $clean("a[href]").each((_, el) => {
    const href = $clean(el).attr("href") || "";
    const text = $clean(el).text().trim();
    if (href && !href.startsWith("#") && !href.startsWith("javascript:") &&
        !href.startsWith("mailto:") && !href.startsWith("tel:")) {
      links.push({ text, url: href });
    }
  });

  return { url: pageUrl, title, meta, canonical, headings, keywords, images, allImages, links };
}

function discoverLinks(html, pageUrl, baseDomain) {
  const $ = cheerio.load(html);
  const found = new Set();
  $("a[href]").each((_, el) => {
    let href = ($(el).attr("href") || "").split("#")[0].split("?")[0];
    if (!href || href.startsWith("javascript:") || href.startsWith("mailto:") || href.startsWith("tel:")) return;
    try {
      const abs = new URL(href, pageUrl);
      if (abs.hostname === baseDomain && (abs.protocol === "http:" || abs.protocol === "https:")) {
        abs.hash = "";
        found.add(abs.href);
      }
    } catch {}
  });
  return found;
}

module.exports = { parsePage, discoverLinks, extractKeywords };
