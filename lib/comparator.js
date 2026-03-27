const { URL } = require("url");

// Convert absolute image URL to relative path at comparison time
// "https://www.avikarma.com/wp-content/uploads/img.jpg" → "/wp-content/uploads/img.jpg"
// "/uploads/img.jpg" → "/uploads/img.jpg" (already relative)
function toRelativePath(src) {
  if (!src || src.startsWith("data:")) return src;
  try {
    const parsed = new URL(src);
    return parsed.pathname + parsed.search;
  } catch {
    return src; // already relative
  }
}

function normalizeImg(img) {
  return { src: toRelativePath(img.src), alt: img.alt || "" };
}

function comparePage(path, old, fresh, enabled) {
  const findings = [];

  function issue(severity, field, expected, actual, action) {
    findings.push({ page: path, severity, field, expected, actual, action });
  }

  if (enabled.has("title") && old.title && old.title !== fresh.title) {
    issue("critical", "title", old.title, fresh.title, `Set the <title> tag to: "${old.title}"`);
  }

  if (enabled.has("meta")) {
    const SEO_META_TAGS = new Set([
      "description", "keywords", "og:description", "og:site_name",
      "og:title", "og:url", "twitter:card", "twitter:description", "twitter:title",
    ]);
    const allKeys = new Set([...Object.keys(old.meta || {}), ...Object.keys(fresh.meta || {})].filter((k) => SEO_META_TAGS.has(k)));
    const critical = new Set(["description", "og:title", "og:description"]);
    for (const key of [...allKeys].sort()) {
      const ov = (old.meta || {})[key] || "";
      const nv = (fresh.meta || {})[key] || "";
      if (!ov) continue;
      if (!nv) {
        issue(critical.has(key) ? "critical" : "high", `meta[${key}]`, ov, "(missing)",
          `Add <meta name="${key}" content="${ov}">`);
      } else if (ov !== nv) {
        issue(critical.has(key) ? "critical" : "high", `meta[${key}]`, ov, nv,
          `Change <meta name="${key}" content="..."> to: "${ov}"`);
      }
    }

    const oldCanonical = old.canonical || "";
    const newCanonical = fresh.canonical || "";
    if (oldCanonical && !newCanonical) {
      issue("critical", "canonical", oldCanonical, "(missing)",
        `Add <link rel="canonical" href="${oldCanonical}">`);
    } else if (oldCanonical && newCanonical && oldCanonical !== newCanonical) {
      issue("critical", "canonical", oldCanonical, newCanonical,
        `Change <link rel="canonical" href="..."> to: "${oldCanonical}"`);
    }
  }

  if (enabled.has("headings")) {
    for (const level of ["h1", "h2", "h3"]) {
      const oldH = (old.headings || {})[level] || [];
      const newH = (fresh.headings || {})[level] || [];
      const sev = level === "h1" ? "critical" : level === "h2" ? "high" : "medium";
      for (const h of oldH.filter((h) => !newH.includes(h))) {
        issue(sev, level, h, "(missing)", `Add a <${level}> tag with text: "${h}"`);
      }
      for (const h of newH.filter((h) => !oldH.includes(h))) {
        issue("info", `${level} (new)`, "(not present)", h, `New <${level}> detected: "${h}" — verify intentional`);
      }
    }
  }

  if (enabled.has("keywords")) {
    const oldKw = old.keywords || {};
    const newKw = fresh.keywords || {};
    const oldSingle = new Set(Array.isArray(oldKw) ? oldKw : (oldKw.single || []));
    const newSingle = new Set(Array.isArray(newKw) ? newKw : (newKw.single || []));
    const lostSingle = [...oldSingle].filter((k) => !newSingle.has(k)).sort();
    if (lostSingle.length) {
      issue("high", "keywords (single)", lostSingle, [...newSingle].sort(),
        `Single keywords lost: ${lostSingle.join(", ")}. Ensure page body still contains them.`);
    }

    const oldPhrases = new Set(Array.isArray(oldKw) ? [] : (oldKw.phrases || []));
    const newPhrases = new Set(Array.isArray(newKw) ? [] : (newKw.phrases || []));
    const lostPhrases = [...oldPhrases].filter((k) => !newPhrases.has(k)).sort();
    if (lostPhrases.length) {
      issue("high", "keywords (phrases)", lostPhrases, [...newPhrases].sort(),
        `Key phrases lost: ${lostPhrases.join("; ")}. Ensure these multi-word terms still appear in page content.`);
    }
  }

  if (enabled.has("images")) {
    const isLinkedImage = (i) => i.src && !i.src.startsWith("data:");
    const oldImgs = (old.images || []).filter(isLinkedImage).map(normalizeImg);
    const newImgs = (fresh.images || []).filter(isLinkedImage).map(normalizeImg);

    const newBySrc = {};
    const newByAlt = {};
    for (const i of newImgs) {
      newBySrc[i.src] = i;
      if (i.alt) newByAlt[i.alt] = i;
    }

    for (const oi of oldImgs) {
      const ni = newBySrc[oi.src];
      if (ni) {
        if (oi.alt !== ni.alt) {
          issue("high", "image alt changed", { src: oi.src, alt: oi.alt }, { src: ni.src, alt: ni.alt },
            `Image src="${oi.src}" alt changed from "${oi.alt}" to "${ni.alt}". Restore alt to: "${oi.alt}"`);
        }
      } else if (oi.alt && newByAlt[oi.alt]) {
        const ni2 = newByAlt[oi.alt];
        issue("medium", "image src changed", { src: oi.src, alt: oi.alt }, { src: ni2.src, alt: ni2.alt },
          `Image with alt="${oi.alt}" src changed from "${oi.src}" to "${ni2.src}". Verify this is intentional.`);
      } else {
        issue("high", "image", { src: oi.src, alt: oi.alt }, "(missing)",
          `Add <img src="${oi.src}" alt="${oi.alt}"> to page body (outside header/footer).`);
      }
    }
  }

  if (enabled.has("links")) {
    const key = (l) => `${l.text}|||${l.url}`;
    const oldSet = new Set((old.links || []).map(key));
    const newSet = new Set((fresh.links || []).map(key));
    for (const k of [...oldSet].filter((k) => !newSet.has(k)).sort()) {
      const [text, url] = k.split("|||");
      issue("medium", "link", { text, url }, "(missing)",
        `Add <a href="${url}">${text}</a> to page body (outside header/footer).`);
    }
  }

  return findings;
}

module.exports = { comparePage, toRelativePath };
