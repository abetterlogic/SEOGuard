const API = "/api";
let currentScanId = null;
let currentCheckId = null;

const CHECKS = [
  { key: "title", label: "SEO Title", icon: "📝" },
  { key: "meta", label: "Meta Tags", icon: "🏷️" },
  { key: "headings", label: "Headings (H1–H3)", icon: "📑" },
  { key: "keywords", label: "Keywords", icon: "🔑" },
  { key: "images", label: "Images & Alt Text", icon: "🖼️" },
  { key: "links", label: "Links & Anchors", icon: "🔗" },
];

// ── Navigation ──────────────────────────────────────────────────

function navigate(view, data) {
  document.querySelectorAll(".main > div").forEach((el) => el.classList.add("hidden"));
  document.querySelectorAll(".nav-item").forEach((el) => el.classList.remove("active"));
  const target = document.getElementById(`view-${view}`);
  if (target) target.classList.remove("hidden");
  const nav = document.querySelector(`.nav-item[data-view="${view}"]`);
  if (nav) nav.classList.add("active");

  if (view === "dashboard") loadDashboard();
  if (view === "scan-detail" && data) loadScanDetail(data);
  if (view === "check") loadCheckForm();
  if (view === "images") loadImageForm();
}

// ── Dashboard ───────────────────────────────────────────────────

async function loadDashboard() {
  const scans = await api("GET", "/scans");
  const statsEl = document.getElementById("dashboard-stats");
  const total = scans.length;
  const completed = scans.filter((s) => s.status === "completed").length;
  const totalPages = scans.reduce((a, s) => a + (s.pages_found || 0), 0);

  statsEl.innerHTML = `
    <div class="stat-card"><div class="value" style="color:var(--accent2)">${total}</div><div class="label">Total Scans</div></div>
    <div class="stat-card"><div class="value" style="color:var(--green)">${completed}</div><div class="label">Completed</div></div>
    <div class="stat-card"><div class="value" style="color:var(--cyan)">${totalPages}</div><div class="label">Pages Scanned</div></div>
  `;

  const listEl = document.getElementById("scans-list");
  if (!scans.length) {
    listEl.innerHTML = `<div class="empty"><div class="icon">🕷️</div><p>No scans yet. Start your first scan!</p></div>`;
    return;
  }

  listEl.innerHTML = `
    <table>
      <thead><tr><th>Domain</th><th>URL</th><th>Pages</th><th>Status</th><th>Date</th><th></th></tr></thead>
      <tbody>${scans.map((s) => `
        <tr>
          <td><strong>${s.domain}</strong></td>
          <td><span class="truncate">${s.url}</span></td>
          <td>${s.pages_found || 0}</td>
          <td>${statusBadge(s.status)}</td>
          <td style="color:var(--text2);font-size:13px">${timeAgo(s.created_at)}</td>
          <td class="flex gap-8">
            <button class="btn btn-secondary btn-sm" onclick="navigate('scan-detail','${s.id}')">View</button>
            <button class="btn btn-danger btn-sm" onclick="deleteScan('${s.id}')">✕</button>
          </td>
        </tr>
      `).join("")}</tbody>
    </table>
  `;
}

async function deleteScan(id) {
  if (!confirm("Delete this scan and all its data?")) return;
  await api("DELETE", `/scans/${id}`);
  loadDashboard();
}

// ── New Scan ────────────────────────────────────────────────────

async function startScan() {
  const url = document.getElementById("scan-url").value.trim();
  const maxPages = parseInt(document.getElementById("scan-max").value) || 500;
  if (!url) return alert("Enter a URL");

  document.getElementById("btn-scan").disabled = true;
  const progressCard = document.getElementById("scan-progress-card");
  progressCard.classList.remove("hidden");

  const { id } = await api("POST", "/scans", { url, maxPages });
  currentScanId = id;

  const es = new EventSource(`${API}/scans/${id}/progress`);
  const log = document.getElementById("scan-log");

  es.onmessage = (e) => {
    const data = JSON.parse(e.data);
    if (data.type === "page") {
      const pct = Math.round((data.count / data.total) * 100);
      document.getElementById("scan-progress-fill").style.width = `${pct}%`;
      document.getElementById("scan-progress-text").textContent = `${data.count} pages scanned — ${data.url}`;
      log.innerHTML += `<div>✓ ${data.url}</div>`;
      log.scrollTop = log.scrollHeight;
    } else if (data.type === "error") {
      log.innerHTML += `<div style="color:var(--red)">✗ ${data.url || ""} — ${data.message}</div>`;
    } else if (data.type === "done") {
      document.getElementById("scan-progress-fill").style.width = "95%";
      document.getElementById("scan-progress-text").textContent = `${data.count} pages scanned. Saving...`;
    } else if (data.type === "saved") {
      document.getElementById("scan-progress-fill").style.width = "100%";
      document.getElementById("scan-progress-text").textContent = `Done! ${data.count} pages saved.`;
      document.getElementById("btn-scan").disabled = false;
      es.close();
      setTimeout(() => navigate("scan-detail", id), 500);
    }
  };

  es.onerror = () => {
    es.close();
    document.getElementById("btn-scan").disabled = false;
    document.getElementById("scan-progress-text").textContent = "Scan may still be running. Check dashboard.";
  };
}

// ── Scan Detail ─────────────────────────────────────────────────

async function loadScanDetail(id) {
  currentScanId = id;
  const scan = await api("GET", `/scans/${id}`);

  // If scan is still running or pages are empty, retry after a delay
  if (!scan.pages || Object.keys(scan.pages).length === 0) {
    if (scan.status === "running") {
      document.getElementById("detail-title").textContent = scan.domain;
      document.getElementById("detail-subtitle").textContent = `Scan still in progress... (${scan.pages_found} pages so far)`;
      document.getElementById("detail-stats").innerHTML = "";
      document.getElementById("detail-tab-pages").innerHTML = `<div class="empty"><div class="icon">⏳</div><p>Scan is still running. This page will refresh automatically.</p></div>`;
      setTimeout(() => loadScanDetail(id), 3000);
      return;
    }
  }

  document.getElementById("detail-title").textContent = scan.domain;
  document.getElementById("detail-subtitle").textContent = `${scan.url} — ${scan.pages_found} pages — ${scan.status}`;

  // pages is an object keyed by path
  const pageEntries = Object.entries(scan.pages || {}).map(([p, data]) => ({ path: p, data }));

  const allH1 = new Set(), allMeta = new Set(), allKeywords = new Set(), allPhrases = new Set();
  let imgCount = 0, linkCount = 0;
  for (const p of pageEntries) {
    (p.data.headings?.h1 || []).forEach((h) => allH1.add(h));
    Object.keys(p.data.meta || {}).forEach((k) => allMeta.add(k));
    const kw = p.data.keywords || {};
    (kw.single || kw || []).forEach?.((k) => allKeywords.add(k));
    (kw.phrases || []).forEach?.((k) => allPhrases.add(k));
    imgCount += (p.data.images || []).length;
    linkCount += (p.data.links || []).length;
  }

  document.getElementById("detail-stats").innerHTML = `
    <div class="stat-card"><div class="value" style="color:var(--accent2)">${scan.pages_found}</div><div class="label">Pages</div></div>
    <div class="stat-card"><div class="value" style="color:var(--green)">${allH1.size}</div><div class="label">Unique H1s</div></div>
    <div class="stat-card"><div class="value" style="color:var(--cyan)">${imgCount}</div><div class="label">Images</div></div>
    <div class="stat-card"><div class="value" style="color:var(--yellow)">${linkCount}</div><div class="label">Links</div></div>
    <div class="stat-card"><div class="value" style="color:var(--accent2)">${allKeywords.size}</div><div class="label">Keywords</div></div>
  `;

  // Pages tab
  const excluded = new Set(scan.excluded || []);
  const pagesEl = document.getElementById("detail-tab-pages");
  pagesEl.innerHTML = `
    <div class="flex gap-8 items-center mb-16">
      <input type="text" id="detail-page-filter" placeholder="Filter pages..." oninput="filterDetailPages()" style="max-width:300px">
      <span id="excluded-count" style="color:var(--text2);font-size:13px">${excluded.size} page${excluded.size !== 1 ? 's' : ''} excluded</span>
    </div>
  ` + pageEntries.map((p) => {
    const isExcl = excluded.has(p.path);
    return `
    <div class="page-section detail-page-item" data-path="${esc(p.path)}" style="${isExcl ? 'opacity:0.45' : ''}">
      <div class="page-header" onclick="this.parentElement.classList.toggle('open')">
        <span class="flex gap-8 items-center">
          ${isExcl ? '<span class="badge badge-yellow">excluded</span>' : ''}
          ${esc(p.path)}
        </span>
        <span class="flex gap-8 items-center">
          <button class="btn btn-sm ${isExcl ? 'btn-primary' : 'btn-danger'}" onclick="event.stopPropagation();toggleExclude('${esc(p.path)}',${!isExcl})">
            ${isExcl ? 'Include' : 'Exclude'}
          </button>
          <span class="badge badge-blue">${(p.data.images||[]).length} imgs</span>
          <span class="badge badge-purple">${(p.data.links||[]).length} links</span>
          <span class="arrow">▶</span>
        </span>
      </div>
      <div class="page-body" onclick="event.stopPropagation()">
        <div style="margin-bottom:12px"><strong>Title:</strong> ${esc(p.data.title)}</div>
        <div style="margin-bottom:12px"><strong>Canonical:</strong> ${esc(p.data.canonical) || "<em style='color:var(--red)'>missing</em>"}</div>
        <div style="margin-bottom:12px"><strong>Meta:</strong> ${Object.entries(p.data.meta||{}).map(([k,v])=>`<span class="tag">${esc(k)}: ${esc(v.slice(0,80))}</span>`).join(" ") || "—"}</div>
        <div style="margin-bottom:12px"><strong>H1:</strong> ${(p.data.headings?.h1||[]).map(h=>`<span class="tag">${esc(h)}</span>`).join(" ") || "—"}</div>
        <div style="margin-bottom:12px"><strong>H2:</strong> ${(p.data.headings?.h2||[]).map(h=>`<span class="tag">${esc(h)}</span>`).join(" ") || "—"}</div>
        <div style="margin-bottom:12px"><strong>H3:</strong> ${(p.data.headings?.h3||[]).map(h=>`<span class="tag">${esc(h)}</span>`).join(" ") || "—"}</div>
        <div style="margin-bottom:12px"><strong>Keywords:</strong> ${((p.data.keywords?.single||p.data.keywords||[])).map(k=>`<span class="tag">${esc(k)}</span>`).join(" ") || "—"}</div>
        <div style="margin-bottom:12px"><strong>Key Phrases:</strong> ${(p.data.keywords?.phrases||[]).map(k=>`<span class="tag">${esc(k)}</span>`).join(" ") || "—"}</div>
        <div style="margin-bottom:12px"><strong>Images:</strong>
          <table style="margin-top:6px"><thead><tr><th>Src</th><th>Alt</th></tr></thead>
          <tbody>${(p.data.images||[]).map(i=>`<tr><td><span class="truncate">${esc(i.src)}</span></td><td>${esc(i.alt)||"<em style='color:var(--red)'>missing</em>"}</td></tr>`).join("")}</tbody></table>
        </div>
        <div><strong>Links:</strong>
          <table style="margin-top:6px"><thead><tr><th>Text</th><th>URL</th></tr></thead>
          <tbody>${(p.data.links||[]).slice(0,50).map(l=>`<tr><td>${esc(l.text)||"—"}</td><td><span class="truncate">${esc(l.url)}</span></td></tr>`).join("")}
          ${(p.data.links||[]).length>50?`<tr><td colspan="2" style="color:var(--text2)">...and ${p.data.links.length-50} more</td></tr>`:""}</tbody></table>
        </div>
      </div>
    </div>
  `;
  }).join("");

  // Overview tab
  document.getElementById("detail-tab-overview").innerHTML = `
    <h3>Top Keywords Across Site</h3>
    <div style="margin-bottom:16px">${[...allKeywords].slice(0,30).map(k=>`<span class="tag">${esc(k)}</span>`).join(" ")}</div>
    <h3>Top Key Phrases Across Site</h3>
    <div style="margin-bottom:16px">${[...allPhrases].slice(0,30).map(k=>`<span class="tag">${esc(k)}</span>`).join(" ") || "—"}</div>
    <h3>All Meta Tags Used</h3>
    <div>${[...allMeta].sort().map(k=>`<span class="tag">${esc(k)}</span>`).join(" ")}</div>
  `;
}

function switchDetailTab(tab, el) {
  document.querySelectorAll("#view-scan-detail .tab").forEach((t) => t.classList.remove("active"));
  el.classList.add("active");
  document.getElementById("detail-tab-pages").classList.toggle("hidden", tab !== "pages");
  document.getElementById("detail-tab-overview").classList.toggle("hidden", tab !== "overview");
}

function downloadSitemap() {
  if (currentScanId) window.open(`${API}/scans/${currentScanId}/sitemap.xml`);
}

async function toggleExclude(path, exclude) {
  const scan = await api("GET", `/scans/${currentScanId}`);
  let excluded = scan.excluded || [];
  if (exclude) {
    if (!excluded.includes(path)) excluded.push(path);
  } else {
    excluded = excluded.filter((p) => p !== path);
  }
  await api("PATCH", `/scans/${currentScanId}/excluded`, { excluded });
  loadScanDetail(currentScanId);
}

function filterDetailPages() {
  const q = document.getElementById("detail-page-filter").value.toLowerCase();
  document.querySelectorAll(".detail-page-item").forEach((el) => {
    el.style.display = el.dataset.path.toLowerCase().includes(q) ? "" : "none";
  });
}

function startCheckFromScan() {
  navigate("check");
  setTimeout(() => {
    document.getElementById("check-scan-select").value = currentScanId;
  }, 200);
}

// ── SEO Check ───────────────────────────────────────────────────

async function loadCheckForm() {
  const scans = await api("GET", "/scans");
  const sel = document.getElementById("check-scan-select");
  sel.innerHTML = scans.filter((s) => s.status === "completed")
    .map((s) => `<option value="${s.id}">${s.domain} — ${s.pages_found} pages (${timeAgo(s.created_at)})</option>`)
    .join("");

  if (currentScanId) sel.value = currentScanId;

  // Load pages when scan changes
  sel.onchange = () => loadCheckPages(sel.value);
  loadCheckPages(sel.value);

  const grid = document.getElementById("check-options");
  grid.innerHTML = CHECKS.map((c) => `
    <label class="check-item selected" onclick="this.classList.toggle('selected')">
      <input type="checkbox" value="${c.key}" checked> ${c.icon} ${c.label}
    </label>
  `).join("");
}

async function loadCheckPages(scanId) {
  const container = document.getElementById("check-pages");
  const countEl = document.getElementById("page-count");
  if (!scanId) {
    container.innerHTML = '<p style="color:var(--text2);padding:12px">Select a scan first</p>';
    countEl.textContent = "";
    return;
  }
  container.innerHTML = '<p style="color:var(--text2);padding:12px">Loading pages...</p>';
  const scan = await api("GET", `/scans/${scanId}`);
  const paths = Object.keys(scan.pages || {}).sort();
  const excluded = new Set(scan.excluded || []);
  container.innerHTML = paths.map((p) => {
    const isExcl = excluded.has(p);
    return `
    <label class="page-select-item" data-path="${esc(p)}" style="display:flex;align-items:center;gap:8px;padding:6px 12px;cursor:pointer;font-size:13px;border-bottom:1px solid var(--border);${isExcl ? 'opacity:0.45' : ''}">
      <input type="checkbox" ${isExcl ? '' : 'checked'} value="${esc(p)}" style="accent-color:var(--accent);flex-shrink:0">
      <span>${esc(p)}</span>
      ${isExcl ? '<span class="badge badge-yellow" style="margin-left:auto">excluded</span>' : ''}
    </label>
  `;
  }).join("");
  updatePageCount();
}

function filterPages() {
  const q = document.getElementById("page-filter").value.toLowerCase();
  document.querySelectorAll(".page-select-item").forEach((el) => {
    el.style.display = el.dataset.path.toLowerCase().includes(q) ? "flex" : "none";
  });
}

function toggleAllPages(state) {
  document.querySelectorAll(".page-select-item").forEach((el) => {
    if (el.style.display !== "none") {
      el.querySelector("input").checked = state;
    }
  });
  updatePageCount();
}

function updatePageCount() {
  const total = document.querySelectorAll(".page-select-item").length;
  const selected = document.querySelectorAll(".page-select-item input:checked").length;
  document.getElementById("page-count").textContent = `${selected} / ${total} pages selected`;
}

// Update count on any checkbox click
document.addEventListener("change", (e) => {
  if (e.target.closest(".page-select-item")) updatePageCount();
});

function selectAllChecks() {
  document.querySelectorAll(".check-item").forEach((el) => {
    el.classList.add("selected");
    el.querySelector("input").checked = true;
  });
}

async function runCheck() {
  const scanId = document.getElementById("check-scan-select").value;
  const targetUrl = document.getElementById("check-url").value.trim();
  const checks = [...document.querySelectorAll(".check-item.selected input:checked")].map((i) => i.value);
  const selectedPaths = [...document.querySelectorAll(".page-select-item input:checked")].map((i) => i.value);

  if (!scanId) return alert("Select a scan");
  if (!targetUrl) return alert("Enter the new site URL");
  if (!checks.length) return alert("Select at least one check");
  if (!selectedPaths.length) return alert("Select at least one page to check");

  document.getElementById("check-progress-card").classList.remove("hidden");
  document.getElementById("check-results").classList.add("hidden");
  document.getElementById("check-progress-text").textContent = `Checking ${selectedPaths.length} pages...`;
  document.getElementById("check-progress-fill").style.width = "30%";

  const result = await api("POST", "/checks", { scanId, targetUrl, checks, paths: selectedPaths });
  currentCheckId = result.id;

  document.getElementById("check-progress-fill").style.width = "100%";
  document.getElementById("check-progress-text").textContent = "Done!";

  setTimeout(() => {
    document.getElementById("check-progress-card").classList.add("hidden");
    renderCheckResults(result);
  }, 500);
}

function renderCheckResults(result) {
  const el = document.getElementById("check-results");
  el.classList.remove("hidden");

  const s = result.summary;
  document.getElementById("check-stats").innerHTML = `
    <div class="stat-card"><div class="value" style="color:var(--accent2)">${s.pages_checked}</div><div class="label">Pages Checked</div></div>
    <div class="stat-card"><div class="value" style="color:${s.total_issues?'var(--red)':'var(--green)'}">${s.total_issues}</div><div class="label">Total Issues</div></div>
    <div class="stat-card"><div class="value" style="color:var(--red)">${s.critical}</div><div class="label">Critical</div></div>
    <div class="stat-card"><div class="value" style="color:var(--red)">${s.high}</div><div class="label">High</div></div>
    <div class="stat-card"><div class="value" style="color:var(--yellow)">${s.medium}</div><div class="label">Medium</div></div>
    <div class="stat-card"><div class="value" style="color:var(--cyan)">${s.info}</div><div class="label">Info</div></div>
  `;

  const findingsEl = document.getElementById("check-findings");
  findingsEl.innerHTML = result.pages.map((p) => `
    <div class="page-section${p.findings.length ? '' : ' open'}" onclick="this.classList.toggle('open')">
      <div class="page-header">
        <span>${esc(p.path)} ${p.status === 'error' ? `<span class="badge badge-red">ERROR: ${esc(p.reason)}</span>` : ''}</span>
        <span class="flex gap-8 items-center">
          ${p.findings.length === 0
            ? '<span class="badge badge-green">✓ All Good</span>'
            : `<span class="badge badge-red">${p.findings.length} issues</span>`}
          <span class="arrow">▶</span>
        </span>
      </div>
      <div class="page-body" onclick="event.stopPropagation()">
        ${p.findings.length === 0
          ? '<p style="color:var(--green)">All SEO factors match the original! ✓</p>'
          : p.findings.map((f) => `
            <div class="finding ${f.severity}">
              <div class="field">${sevIcon(f.severity)} [${f.severity.toUpperCase()}] ${esc(f.field)}</div>
              <div class="detail"><strong>Expected:</strong> ${esc(JSON.stringify(f.expected))}</div>
              <div class="detail"><strong>Actual:</strong> ${esc(JSON.stringify(f.actual))}</div>
              <div class="action">💡 ${esc(f.action)}</div>
            </div>
          `).join("")}
      </div>
    </div>
  `).join("");
}

function exportReport() {
  if (currentCheckId) window.open(`${API}/checks/${currentCheckId}/export`);
}

// ── Image Scanner ───────────────────────────────────────────────

let currentImgScanId = null;

async function loadImageForm() {
  const scans = await api("GET", "/scans");
  const sel = document.getElementById("img-scan-select");
  sel.innerHTML = scans.filter((s) => s.status === "completed")
    .map((s) => `<option value="${s.id}">${s.domain} — ${s.pages_found} pages (${timeAgo(s.created_at)})</option>`)
    .join("");
  if (currentScanId) sel.value = currentScanId;
}

async function loadImages() {
  const scanId = document.getElementById("img-scan-select").value;
  if (!scanId) return alert("Select a scan");
  currentImgScanId = scanId;

  document.getElementById("img-results").classList.remove("hidden");
  document.getElementById("img-list").innerHTML = '<p style="color:var(--text2)">Loading images...</p>';

  const data = await api("GET", `/scans/${scanId}/images`);

  // Stats
  const extensions = {};
  data.images.forEach((img) => {
    const ext = (img.absUrl.split("?")[0].split(".").pop() || "unknown").toLowerCase();
    extensions[ext] = (extensions[ext] || 0) + 1;
  });

  document.getElementById("img-stats").innerHTML = `
    <div class="stat-card"><div class="value" style="color:var(--accent2)">${data.total}</div><div class="label">Unique Images</div></div>
    ${Object.entries(extensions).sort((a,b) => b[1]-a[1]).slice(0,5).map(([ext, count]) => `
      <div class="stat-card"><div class="value" style="color:var(--cyan)">${count}</div><div class="label">.${ext}</div></div>
    `).join("")}
  `;

  // Image list
  renderImageList(data.images);
}

function renderImageList(images) {
  const listEl = document.getElementById("img-list");
  listEl.innerHTML = `
    <table>
      <thead><tr><th style="width:50px">Preview</th><th>Image URL</th><th>Alt</th><th>Found On</th></tr></thead>
      <tbody>${images.map((img) => `
        <tr class="img-row" data-search="${esc(img.absUrl.toLowerCase())} ${esc((img.alt||'').toLowerCase())} ${esc(img.page.toLowerCase())}">
          <td><img src="${esc(img.absUrl)}" style="width:40px;height:40px;object-fit:cover;border-radius:4px;background:var(--surface2)" onerror="this.style.display='none'"></td>
          <td><a href="${esc(img.absUrl)}" target="_blank" style="word-break:break-all;font-size:13px">${esc(img.absUrl)}</a></td>
          <td style="font-size:13px;color:${img.alt ? 'var(--text)' : 'var(--red)'}">${esc(img.alt) || '<em>missing</em>'}</td>
          <td style="font-size:13px;color:var(--text2)">${esc(img.page)}</td>
        </tr>
      `).join("")}</tbody>
    </table>
  `;
}

function filterImageList() {
  const q = document.getElementById("img-filter").value.toLowerCase();
  document.querySelectorAll(".img-row").forEach((row) => {
    row.style.display = row.dataset.search.includes(q) ? "" : "none";
  });
}

function downloadImagesZip() {
  if (!currentImgScanId) return;
  const btn = document.getElementById("btn-download-zip");
  btn.textContent = "⏳ Downloading...";
  btn.disabled = true;
  // Open in new tab / trigger download
  const link = document.createElement("a");
  link.href = `${API}/scans/${currentImgScanId}/images/download`;
  link.download = "";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => {
    btn.textContent = "📥 Download All as ZIP";
    btn.disabled = false;
  }, 3000);
}

// ── Helpers ─────────────────────────────────────────────────────

async function api(method, path, body) {
  const opts = { method, headers: { "Content-Type": "application/json" } };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(`${API}${path}`, opts);
  return res.json();
}

function statusBadge(s) {
  const map = { completed: "badge-green", running: "badge-blue", failed: "badge-red" };
  return `<span class="badge ${map[s] || 'badge-yellow'}">${s}</span>`;
}

function sevIcon(s) {
  return { critical: "🔴", high: "🟠", medium: "🟡", low: "🔵", info: "ℹ️" }[s] || "";
}

function timeAgo(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr + "Z");
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function esc(s) {
  if (s === null || s === undefined) return "";
  const str = typeof s === "string" ? s : String(s);
  const d = document.createElement("div");
  d.textContent = str;
  return d.innerHTML;
}

// Init
navigate("dashboard");
