/**
 * Flat JSON file store — replaces SQLite.
 * Data lives in ./data/scans/{id}.json and ./data/checks/{id}.json
 */
const fs = require("fs");
const path = require("path");

const SCANS_DIR = path.join(__dirname, "..", "data", "scans");
const CHECKS_DIR = path.join(__dirname, "..", "data", "checks");

fs.mkdirSync(SCANS_DIR, { recursive: true });
fs.mkdirSync(CHECKS_DIR, { recursive: true });

function readJSON(filepath) {
  try { return JSON.parse(fs.readFileSync(filepath, "utf-8")); } catch { return null; }
}

function writeJSON(filepath, data) {
  fs.writeFileSync(filepath, JSON.stringify(data, null, 2));
}

function listFiles(dir) {
  try { return fs.readdirSync(dir).filter((f) => f.endsWith(".json")); } catch { return []; }
}

// ── Scans ───────────────────────────────────────────────────────

const store = {
  getAllScans() {
    return listFiles(SCANS_DIR)
      .map((f) => readJSON(path.join(SCANS_DIR, f)))
      .filter(Boolean)
      .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
  },

  getScan(id) {
    return readJSON(path.join(SCANS_DIR, `${id}.json`));
  },

  saveScan(scan) {
    writeJSON(path.join(SCANS_DIR, `${scan.id}.json`), scan);
  },

  deleteScan(id) {
    const fp = path.join(SCANS_DIR, `${id}.json`);
    try { fs.unlinkSync(fp); } catch {}
    // Also delete related checks
    for (const f of listFiles(CHECKS_DIR)) {
      const check = readJSON(path.join(CHECKS_DIR, f));
      if (check?.scan_id === id) {
        try { fs.unlinkSync(path.join(CHECKS_DIR, f)); } catch {}
      }
    }
  },

  // ── Checks ──────────────────────────────────────────────────

  getAllChecks(scanId) {
    return listFiles(CHECKS_DIR)
      .map((f) => readJSON(path.join(CHECKS_DIR, f)))
      .filter((c) => c && (!scanId || c.scan_id === scanId))
      .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
  },

  getCheck(id) {
    return readJSON(path.join(CHECKS_DIR, `${id}.json`));
  },

  saveCheck(check) {
    writeJSON(path.join(CHECKS_DIR, `${check.id}.json`), check);
  },
};

module.exports = store;
