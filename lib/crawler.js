const https = require("https");
const http = require("http");
const { URL } = require("url");
const { parsePage, discoverLinks } = require("./parser");

const httpsAgent = new https.Agent({ rejectUnauthorized: false });

function fetch(url, timeout = 15000, _redirectCount = 0) {
  if (_redirectCount > 5) return Promise.reject(new Error("Too many redirects"));

  return new Promise((resolve, reject) => {
    let parsed;
    try { parsed = new URL(url); } catch { return reject(new Error(`Invalid URL: ${url}`)); }

    const isHttps = parsed.protocol === "https:";
    const mod = isHttps ? https : http;
    const opts = {
      headers: { "User-Agent": "SEO-Scanner/1.0" },
      timeout,
    };
    // Only use custom agent for HTTPS
    if (isHttps) opts.agent = httpsAgent;

    const req = mod.get(url, opts, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        // Consume response body to free socket
        res.resume();
        const next = new URL(res.headers.location, url).href;
        return fetch(next, timeout, _redirectCount + 1).then(resolve).catch(reject);
      }
      if (res.statusCode >= 400) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode}`));
      }
      const ct = res.headers["content-type"] || "";
      if (!ct.includes("text/html")) {
        res.resume();
        return reject(new Error("Not HTML"));
      }
      let body = "";
      res.setEncoding("utf-8");
      res.on("data", (c) => (body += c));
      res.on("end", () => resolve(body));
      res.on("error", reject);
    });

    req.on("error", reject);
    req.on("timeout", () => {
      req.destroy();
      reject(new Error("Timeout"));
    });
  });
}

async function crawl(startUrl, maxPages = 500, delay = 300, onProgress) {
  const parsed = new URL(startUrl);
  const baseDomain = parsed.hostname;
  const queue = [startUrl];
  const visited = new Set();
  const pages = {};

  while (queue.length > 0 && visited.size < maxPages) {
    const url = queue.shift();
    if (visited.has(url)) continue;
    visited.add(url);

    let html;
    try {
      html = await fetch(url);
    } catch (e) {
      onProgress?.({ type: "error", url, message: e.message });
      continue;
    }

    const pageData = parsePage(html, url);
    const pagePath = new URL(url).pathname || "/";
    pages[pagePath] = pageData;

    onProgress?.({
      type: "page", url: pagePath, path: pagePath,
      count: visited.size,
      total: Math.min(maxPages, visited.size + queue.length),
      pageData,
    });

    const newLinks = discoverLinks(html, url, baseDomain);
    for (const link of [...newLinks].sort()) {
      if (!visited.has(link) && !queue.includes(link)) queue.push(link);
    }

    await new Promise((r) => setTimeout(r, delay));
  }

  onProgress?.({ type: "done", count: Object.keys(pages).length });
  return pages;
}

module.exports = { crawl, fetch };
