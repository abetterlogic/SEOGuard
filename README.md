<div align="center">

# 🛡️ SEOGuard

### Protect Your SEO During Website Migration

**Scan → Compare → Validate → Migrate with confidence**

[![Node.js](https://img.shields.io/badge/Node.js-16%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
[![Zero Config](https://img.shields.io/badge/Database-None%20Required-orange)]()

<br/>

*Migrating your website to a new framework, CMS, or platform?*
*SEOGuard ensures nothing gets lost — titles, meta tags, headings, keywords, images, links, canonical URLs — all validated automatically.*

<br/>

[**Quick Start**](#-quick-start) · [**Features**](#-features) · [**How It Works**](#-how-it-works) · [**API Reference**](#-api-reference) · [**Contributing**](#-contributing)

<br/>

![SEOGuard Dashboard](screenshot_1.png)

</div>

---

## 🤔 The Problem

Website migrations are terrifying for SEO. Moving from WordPress to Next.js? Drupal to Astro? A simple redesign?

Every migration risks:
- 📉 **Lost meta descriptions** that tank your click-through rates
- 🔗 **Broken internal links** that destroy link equity
- 🏷️ **Missing Open Graph tags** that kill social sharing
- 📸 **Changed image alt text** that drops image search traffic
- 🔑 **Lost keywords** from rewritten content
- 🔗 **Missing canonical URLs** that cause duplicate content issues

**SEOGuard snapshots your entire site's SEO before migration, then validates every page on the new site — flagging exactly what changed, what's missing, and how to fix it.**

![SEOGuard SEO Check Results](screenshot_2.png)

---

## ✨ Features

### 🕷️ Website Spider & Scanner
- Crawls your entire production site (HTTP & HTTPS)
- Respects same-domain boundaries
- Configurable max pages and crawl delay
- Real-time progress via Server-Sent Events
- Generates XML sitemaps on-the-fly

### 🔍 SEO Data Extraction
| Factor | What's Captured |
|---|---|
| **Title** | `<title>` tag content |
| **Meta Tags** | `description`, `keywords`, `og:title`, `og:description`, `og:site_name`, `og:url`, `twitter:card`, `twitter:title`, `twitter:description` |
| **Canonical** | `<link rel="canonical">` URL |
| **Headings** | All H1, H2, H3 tags |
| **Keywords** | Single words + multi-word phrases (2-6 words), weighted by SEO importance |
| **Images** | URL + alt text (excludes header/footer/nav, skips inline `data:` URIs) |
| **Links** | Anchor text + URL (excludes header/footer/nav) |

### ✅ SEO Comparison Engine
- **Side-by-side diff** of old vs new site
- **Smart severity levels**: Critical → High → Medium → Info
- **Handles lazy-loaded images** (`data-lazy-src`, `data-src`, WordPress patterns)
- **Ignores improvements** — new meta tags on the new site aren't flagged as errors
- **Image-aware comparison**: detects alt text changes, src changes, and missing images separately
- **AI-friendly JSON export** with actionable fix instructions per issue

### 🖼️ Image Scanner
- Discovers all linked images across the entire site
- Resolves lazy-loaded sources (`data-lazy-src`, `data-src`)
- Collects only Google-indexable canonical images (not `srcset` variants)
- Includes `og:image` meta tags
- **Download all images as ZIP** with original folder structure preserved

### 🎯 Smart Features
- **Exclude pages permanently** — skip `/privacy-policy`, `/terms`, etc. from all future checks
- **Cherry-pick pages** per check — filter and select exactly which pages to validate
- **Weighted keyword extraction** — title (10x) > meta description (8x) > H1 (6x) > H2 (4x) > H3 (3x) > body (1x)
- **N-gram phrases** — detects "online yoga classes" not just "yoga", "online", "classes"
- **Junk word filtering** — strips CSS properties, JS variables, HTML tags from keywords

### 🏗️ Architecture
- **Zero database** — flat JSON files, portable, git-friendly
- **Zero config** — `npm install && npm start`, that's it
- **No native dependencies** — pure JavaScript, runs everywhere Node.js runs
- **Beautiful dark-theme GUI** — no CLI needed
- **REST API** — integrate with CI/CD pipelines

---

## 🚀 Quick Start

```bash
# Clone the repository
git clone https://github.com/YOUR_USERNAME/seoguard.git
cd seoguard

# Install dependencies (no native compilation needed)
npm install

# Start the server
npm start
```

Open **http://localhost:3456** and you're ready to go.

### Development Mode (auto-restart on changes)

```bash
npm run dev
```

---

## 📖 How It Works

### Step 1: Scan Your Production Site

Before migration, scan your live site to capture all SEO data:

1. Go to **🕷️ New Scan**
2. Enter your production URL (e.g., `https://www.example.com`)
3. Set max pages and click **Start Scan**
4. Watch real-time progress as pages are crawled

The scan saves everything to a single JSON file in `data/scans/`.

### Step 2: Exclude Irrelevant Pages (Optional)

In the scan detail view, click **Exclude** on pages you don't care about:
- `/wp-admin/`, `/feed/`, `/author/`
- `/privacy-policy/`, `/terms/`
- Any page that doesn't matter for SEO

Exclusions are saved permanently — no need to re-exclude every time.

### Step 3: Run SEO Check After Migration

1. Go to **✅ SEO Check**
2. Select your saved scan
3. Enter the new site URL (e.g., `https://new-site.com`)
4. Choose which SEO factors to validate
5. Select/deselect specific pages
6. Click **Run Check**

### Step 4: Fix Issues

The report shows every difference with severity and actionable fix:

```
🔴 [CRITICAL] title
   Expected: "About Us | Avikarma"
   Actual:   "About"
   Action:   Set the <title> tag to: "About Us | Avikarma"

🟠 [HIGH] meta[description]
   Expected: "Experience spiritual growth..."
   Actual:   "(missing)"
   Action:   Add <meta name="description" content="Experience spiritual growth...">

🟡 [MEDIUM] image src changed
   Expected: "/uploads/hero.jpg"
   Actual:   "/images/hero-new.jpg"
   Action:   Verify this is intentional.
```

### Step 5: Export for AI-Assisted Fixing

Click **📥 Export AI Report (JSON)** to get a structured report you can feed directly to an AI assistant (like Amazon Q, ChatGPT, or Copilot) to auto-fix the issues in your codebase.

---

## 🖼️ Image Scanner

The Image Scanner is a standalone tool for auditing all images on your site:

1. Go to **🖼️ Image Scanner**
2. Select a completed scan
3. View all images with preview, URL, alt text, and source page
4. Filter by URL or alt text
5. Click **📥 Download All as ZIP**

The ZIP maintains the original folder structure:

```
example.com_images.zip
├── wp-content/
│   └── uploads/
│       ├── 2025/
│       │   └── 02/
│       │       └── hero.jpg
│       └── 2026/
│           └── 01/
│               └── banner.png
└── images/
    └── team.webp
```

---

## 🔌 API Reference

All endpoints are available at `http://localhost:3456/api/`.

### Scans

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/scans` | List all scans (without page data) |
| `POST` | `/api/scans` | Start a new scan `{ url, maxPages?, delay? }` |
| `GET` | `/api/scans/:id` | Get full scan with all page data |
| `DELETE` | `/api/scans/:id` | Delete a scan and related checks |
| `PATCH` | `/api/scans/:id/excluded` | Update excluded pages `{ excluded: ["/path1", "/path2"] }` |
| `GET` | `/api/scans/:id/progress` | SSE stream for scan progress |
| `GET` | `/api/scans/:id/sitemap.xml` | Generate sitemap XML on-the-fly |

### SEO Checks

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/checks` | Run a check `{ scanId, targetUrl, checks[], paths[]? }` |
| `GET` | `/api/checks` | List all checks (optionally filter by `?scanId=`) |
| `GET` | `/api/checks/:id` | Get check with full report |
| `GET` | `/api/checks/:id/export` | Download AI-friendly JSON report |

### Images

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/scans/:id/images` | List all unique images from a scan |
| `GET` | `/api/scans/:id/images/download` | Download all images as ZIP |

### Example: CI/CD Integration

```bash
# Scan production site
curl -X POST http://localhost:3456/api/scans \
  -H "Content-Type: application/json" \
  -d '{"url": "https://www.example.com", "maxPages": 100}'

# Run check against staging
curl -X POST http://localhost:3456/api/checks \
  -H "Content-Type: application/json" \
  -d '{"scanId": "SCAN_ID", "targetUrl": "https://staging.example.com", "checks": ["title", "meta", "headings", "keywords", "images", "links"]}'
```

---

## 📁 Project Structure

```
seoguard/
├── server.js              # Express server entry point
├── package.json
├── lib/
│   ├── parser.js          # HTML → SEO data extraction
│   ├── crawler.js         # HTTP/HTTPS website spider
│   ├── comparator.js      # Old vs new SEO diff engine
│   └── db.js              # Flat JSON file store
├── routes/
│   └── api.js             # REST API + SSE + image download
├── public/
│   ├── index.html         # Single-page app
│   ├── css/style.css      # Dark theme UI
│   └── js/app.js          # Frontend logic
└── data/                  # Created at runtime
    ├── scans/             # One JSON per scan
    └── checks/            # One JSON per check
```

---

## 🧠 Keyword Extraction

SEOGuard uses a weighted n-gram extraction algorithm — not just dumb word frequency:

| Source | Weight |
|---|---|
| `<title>` | 10x |
| `<meta name="description">` | 8x |
| `<meta name="keywords">` | 8x |
| `<h1>` | 6x |
| `<h2>` | 4x |
| `<h3>` | 3x |
| Body text | 1x |

- Strips `<script>`, `<style>`, `<noscript>`, `<header>`, `<footer>`, `<nav>` before extraction
- Filters out HTML tags, CSS properties, JS variables, file extensions
- Generates 1-word, 2-word, 3-word, 4-word, 5-word, and 6-word phrases
- Phrases must score ≥ 2 to qualify (prevents noise)

---

## 🔧 Configuration

SEOGuard works out of the box with zero configuration. But you can customize:

| Environment Variable | Default | Description |
|---|---|---|
| `PORT` | `3456` | Server port (hardcoded in `server.js`, edit to change) |

### Crawl Settings (per scan)

| Parameter | Default | Description |
|---|---|---|
| `maxPages` | `500` | Maximum pages to crawl |
| `delay` | `300` | Delay between requests in milliseconds |

---

## 🤝 Contributing

Contributions are welcome! Here are some ideas:

- [ ] **PDF report export** — generate a branded PDF report
- [ ] **Scheduled re-checks** — cron-based automated validation
- [ ] **Slack/Discord notifications** — alert when SEO issues are detected
- [ ] **robots.txt parsing** — respect crawl rules
- [ ] **JavaScript rendering** — use Puppeteer for SPA sites
- [ ] **Lighthouse integration** — combine with performance scores
- [ ] **Multi-language support** — i18n for the GUI
- [ ] **Docker image** — one-command deployment

### How to Contribute

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

---

## 📊 Comparison with Other Tools

| Feature | SEOGuard | Screaming Frog | Ahrefs | SEMrush |
|---|---|---|---|---|
| **Free & Open Source** | ✅ | ❌ (500 URL limit) | ❌ | ❌ |
| **Migration Comparison** | ✅ Built-in | ❌ Manual | ❌ | ❌ |
| **AI-Friendly Export** | ✅ JSON | ❌ | ❌ | ❌ |
| **Image Download + ZIP** | ✅ | ❌ | ❌ | ❌ |
| **Web GUI** | ✅ | Desktop only | Cloud | Cloud |
| **No Database** | ✅ JSON files | N/A | Cloud | Cloud |
| **Self-Hosted** | ✅ | Desktop | ❌ | ❌ |
| **Keyword Phrases** | ✅ N-gram | ❌ | ✅ | ✅ |
| **Lazy-Load Support** | ✅ | ❌ | ❌ | ❌ |
| **Page Exclusion** | ✅ Permanent | ❌ | ❌ | ❌ |
| **CI/CD API** | ✅ REST | ❌ | ✅ | ✅ |

---

## 🛡️ Use Cases

- **WordPress → Next.js/React** migration
- **Drupal → Astro/Hugo** migration
- **Website redesign** with new templates
- **Domain change** SEO preservation
- **CMS switch** (Contentful, Sanity, Strapi)
- **E-commerce platform migration** (Shopify, WooCommerce)
- **Pre-launch SEO audit** for staging sites
- **Ongoing SEO monitoring** after migration
- **Image asset migration** with folder structure preservation

---

## ❓ FAQ

**Q: Does it execute JavaScript?**
A: No, SEOGuard parses the raw HTML response. For SPAs that require JS rendering, you'd need to pre-render or use a tool like Puppeteer upstream. However, it handles common lazy-loading patterns (`data-lazy-src`, `data-src`, `data-lazy-srcset`) used by WordPress and similar platforms.

**Q: Can I scan sites behind authentication?**
A: Not currently. The crawler uses a simple HTTP client. Authentication support is on the roadmap.

**Q: How large a site can it handle?**
A: Tested with 1000+ pages. The JSON file store works well for this scale. For very large sites (10k+ pages), you may want to increase the `maxPages` parameter and ensure sufficient disk space.

**Q: Does it respect robots.txt?**
A: Not yet — this is a planned feature. Currently it crawls all discoverable same-domain links.

**Q: Can I use it in CI/CD?**
A: Yes! Start the server, use the REST API to trigger scans and checks, and parse the JSON response. Exit code from the check endpoint indicates pass/fail.

---

## 📄 License

[MIT](LICENSE) — use it freely for personal and commercial projects.

---

<div align="center">

**Built with ❤️ for developers who care about SEO**

If SEOGuard saved your migration, give it a ⭐ on GitHub!

</div>
