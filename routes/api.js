const express = require("express");
const { v4: uuid } = require("uuid");
const { URL } = require("url");
const https = require("https");
const http = require("http");
const archiver = require("archiver");
const store = require("../lib/db");
const { crawl, fetch } = require("../lib/crawler");
const { parsePage } = require("../lib/parser");
const { comparePage, toRelativePath } = require("../lib/comparator");

const router = express.Router();

// ── Scans ───────────────────────────────────────────────────────

router.get("/scans", (req, res) => {
  const scans = store.getAllScans().map(({ pages, sitemap, ...rest }) => rest);
  res.json(scans);
});

router.get("/scans/:id", (req, res) => {
  const scan = store.getScan(req.params.id);
  if (!scan) return res.status(404).json({ error: "Scan not found" });
  res.json(scan);
});

router.delete("/scans/:id", (req, res) => {
  store.deleteScan(req.params.id);
  res.json({ ok: true });
});

// Update excluded pages list
router.patch("/scans/:id/excluded", (req, res) => {
  const scan = store.getScan(req.params.id);
  if (!scan) return res.status(404).json({ error: "Scan not found" });
  const { excluded } = req.body;
  if (!Array.isArray(excluded)) return res.status(400).json({ error: "excluded must be an array" });
  scan.excluded = excluded;
  store.saveScan(scan);
  res.json({ ok: true, excluded: scan.excluded });
});

// SSE endpoint for scan progress
router.get("/scans/:id/progress", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  const scanId = req.params.id;
  if (!global._scanListeners) global._scanListeners = {};
  global._scanListeners[scanId] = (data) => {
    // Strip pageData from SSE — it's only for server-side tracking
    const { pageData, ...sseData } = data;
    res.write(`data: ${JSON.stringify(sseData)}\n\n`);
  };
  req.on("close", () => { delete global._scanListeners[scanId]; });
});

router.post("/scans", (req, res) => {
  const { url, maxPages = 500, delay = 300 } = req.body;
  if (!url) return res.status(400).json({ error: "url is required" });

  let parsed;
  try { parsed = new URL(url); } catch { return res.status(400).json({ error: "Invalid URL" }); }

  const id = uuid();
  const domain = parsed.hostname.replace("www.", "");

  // Save initial scan record
  store.saveScan({
    id, url, domain,
    status: "running",
    pages_found: 0,
    sitemap: [],
    pages: {},
    created_at: new Date().toISOString(),
    completed_at: null,
  });

  // Crawl in background — pass store so pages are saved incrementally
  const scanState = { pages: {}, sitemap: [] };

  crawl(url, maxPages, delay, (data) => {
    if (data.type === "page" && data.pageData) {
      scanState.pages[data.path] = data.pageData;
    }
    global._scanListeners?.[id]?.(data);
  }).then((pages) => {
    const sitemap = Object.values(pages).map((p) => p.url).sort();
    store.saveScan({
      id, url, domain,
      status: "completed",
      pages_found: Object.keys(pages).length,
      sitemap,
      pages,
      created_at: new Date().toISOString(),
      completed_at: new Date().toISOString(),
    });
    // Notify AFTER save is complete
    global._scanListeners?.[id]?.({ type: "saved", count: Object.keys(pages).length });
  }).catch((err) => {
    // Save whatever we have so far
    store.saveScan({
      id, url, domain,
      status: "failed",
      pages_found: Object.keys(scanState.pages).length,
      sitemap: Object.values(scanState.pages).map((p) => p.url).sort(),
      pages: scanState.pages,
      created_at: new Date().toISOString(),
      completed_at: null,
    });
    global._scanListeners?.[id]?.({ type: "error", message: err.message });
  });

  res.json({ id, domain });
});

// ── Sitemap (generated on-the-fly from scan JSON) ───────────────

router.get("/scans/:id/sitemap.xml", (req, res) => {
  const scan = store.getScan(req.params.id);
  if (!scan) return res.status(404).json({ error: "Scan not found" });

  const now = new Date().toISOString().split("T")[0];
  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;
  for (const url of scan.sitemap || []) {
    xml += `  <url>\n    <loc>${url}</loc>\n    <lastmod>${now}</lastmod>\n  </url>\n`;
  }
  xml += `</urlset>`;
  res.type("application/xml").send(xml);
});

// ── Checks ──────────────────────────────────────────────────────

router.post("/checks", async (req, res) => {
  const { scanId, targetUrl, checks = [], paths } = req.body;
  if (!scanId || !targetUrl || !checks.length) {
    return res.status(400).json({ error: "scanId, targetUrl, and checks[] are required" });
  }

  const scan = store.getScan(scanId);
  if (!scan) return res.status(404).json({ error: "Scan not found" });

  const id = uuid();
  const enabled = new Set(checks);

  let savedPages = Object.entries(scan.pages).map(([p, data]) => ({ path: p, data }));

  // Auto-exclude permanently excluded pages unless explicitly included
  const excluded = new Set(scan.excluded || []);
  if (paths && paths.length) {
    savedPages = savedPages.filter((p) => paths.includes(p.path));
  } else {
    savedPages = savedPages.filter((p) => !excluded.has(p.path));
  }

  const targetBase = targetUrl.replace(/\/$/, "");
  const report = { pages: [], summary: {} };
  const counts = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };

  for (const saved of savedPages) {
    const newUrl = targetBase + saved.path;
    try {
      const html = await fetch(newUrl);
      const freshData = parsePage(html, newUrl);
      const findings = comparePage(saved.path, saved.data, freshData, enabled);
      findings.forEach((f) => counts[f.severity]++);
      report.pages.push({ path: saved.path, status: "checked", findings });
    } catch (e) {
      counts.critical++;
      report.pages.push({ path: saved.path, status: "error", reason: e.message, findings: [] });
    }
  }

  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  report.summary = {
    pages_checked: report.pages.filter((p) => p.status === "checked").length,
    total_issues: total,
    ...counts,
    verdict: total === 0 ? "ALL SEO FACTORS PRESERVED" : `${total} SEO ISSUES NEED FIXING`,
  };

  store.saveCheck({
    id, scan_id: scanId, target_url: targetUrl,
    checks_enabled: checks,
    status: "completed",
    report,
    created_at: new Date().toISOString(),
    completed_at: new Date().toISOString(),
  });

  res.json({ id, ...report });
});

router.get("/checks", (req, res) => {
  const checks = store.getAllChecks(req.query.scanId);
  res.json(checks);
});

router.get("/checks/:id", (req, res) => {
  const check = store.getCheck(req.params.id);
  if (!check) return res.status(404).json({ error: "Check not found" });
  res.json(check);
});

router.get("/checks/:id/export", (req, res) => {
  const check = store.getCheck(req.params.id);
  if (!check) return res.status(404).json({ error: "Check not found" });
  const report = { ...check.report };
  report.instruction =
    "This is an SEO migration validation report. Each finding describes an SEO element " +
    "that differs between the original production site and the new site. " +
    "Fix each issue by following the 'action' field. Severity levels: " +
    "critical (must fix), high (should fix), medium (recommended), info (review).";
  res.setHeader("Content-Disposition", `attachment; filename="seo_report_${check.id.slice(0, 8)}.json"`);
  res.json(report);
});

// ── Image Scanner ───────────────────────────────────────────────

router.get("/scans/:id/images", (req, res) => {
  const scan = store.getScan(req.params.id);
  if (!scan) return res.status(404).json({ error: "Scan not found" });

  const images = [];
  const seen = new Set();
  for (const [pagePath, pageData] of Object.entries(scan.pages || {})) {
    // Use allImages (full page) if available, fall back to images (SEO-only)
    const imgList = pageData.allImages || pageData.images || [];
    for (const img of imgList) {
      if (!img.src || img.src.startsWith("data:")) continue;
      // Resolve to absolute URL
      let absUrl;
      try { absUrl = new URL(img.src, scan.url).href; } catch { absUrl = img.src; }
      if (seen.has(absUrl)) continue;
      seen.add(absUrl);
      images.push({ src: img.src, absUrl, relPath: toRelativePath(img.src), alt: img.alt, page: pagePath });
    }
  }
  res.json({ domain: scan.domain, total: images.length, images });
});

function fetchBinary(url, timeout = 15000) {
  return new Promise((resolve, reject) => {
    let parsed;
    try { parsed = new URL(url); } catch { return reject(new Error(`Invalid URL: ${url}`)); }
    const mod = parsed.protocol === "https:" ? https : http;
    const opts = { headers: { "User-Agent": "SEO-Scanner/1.0" }, timeout };
    if (parsed.protocol === "https:") opts.agent = new https.Agent({ rejectUnauthorized: false });
    const req = mod.get(url, opts, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        return fetchBinary(new URL(res.headers.location, url).href, timeout).then(resolve).catch(reject);
      }
      if (res.statusCode >= 400) { res.resume(); return reject(new Error(`HTTP ${res.statusCode}`)); }
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve(Buffer.concat(chunks)));
      res.on("error", reject);
    });
    req.on("error", reject);
    req.on("timeout", () => { req.destroy(); reject(new Error("Timeout")); });
  });
}

router.get("/scans/:id/images/download", async (req, res) => {
  const scan = store.getScan(req.params.id);
  if (!scan) return res.status(404).json({ error: "Scan not found" });

  // Collect unique images
  const images = [];
  const seen = new Set();
  for (const pageData of Object.values(scan.pages || {})) {
    // Use allImages (full page) if available, fall back to images (SEO-only)
    const imgList = pageData.allImages || pageData.images || [];
    for (const img of imgList) {
      if (!img.src || img.src.startsWith("data:")) continue;
      let absUrl;
      try { absUrl = new URL(img.src, scan.url).href; } catch { continue; }
      if (seen.has(absUrl)) continue;
      seen.add(absUrl);
      // Get the path relative to domain for folder structure
      let relPath;
      try { relPath = new URL(absUrl).pathname.replace(/^\//, ""); } catch { relPath = img.src.replace(/^\//, ""); }
      images.push({ absUrl, relPath });
    }
  }

  res.setHeader("Content-Type", "application/zip");
  res.setHeader("Content-Disposition", `attachment; filename="${scan.domain}_images.zip"`);

  const archive = archiver("zip", { zlib: { level: 5 } });
  archive.pipe(res);
  archive.on("error", (err) => res.status(500).end());

  let downloaded = 0;
  for (const img of images) {
    try {
      const buf = await fetchBinary(img.absUrl);
      archive.append(buf, { name: img.relPath });
      downloaded++;
    } catch {}
  }

  archive.finalize();
});

module.exports = router;
