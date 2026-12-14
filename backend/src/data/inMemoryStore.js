/**
 * Persistent and In-Memory Storage Manager for PRPilot
 * Supports:
 * 1. File-based persistent JSON database (PRPilot Data Store)
 * 2. Optional MongoDB connection (if MONGO_URI is configured and reachable)
 * 3. In-memory fast cache
 */

const fs = require("fs");
const path = require("path");

const DATA_DIR = path.resolve(__dirname, "../../data_store");
const REVIEWS_FILE = path.join(DATA_DIR, "reviews.json");
const SUBMISSIONS_FILE = path.join(DATA_DIR, "submissions.json");

// Ensure data_store directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function readJSONFile(filePath) {
  try {
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, "utf8");
      return JSON.parse(content || "{}");
    }
  } catch (err) {
    console.warn(`[Store] Failed to read ${filePath}:`, err.message);
  }
  return {};
}

function writeJSONFile(filePath, data) {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf8");
  } catch (err) {
    console.error(`[Store] Failed to write ${filePath}:`, err.message);
  }
}

// In-Memory cache initialized from persistent disk storage
const reviewsCache = new Map(Object.entries(readJSONFile(REVIEWS_FILE)));
const submissionsCache = new Map(Object.entries(readJSONFile(SUBMISSIONS_FILE)));

function getReviewKey(owner, repo, number) {
  return `${owner.toLowerCase()}/${repo.toLowerCase()}/${number}`;
}

function saveReview(owner, repo, number, reviewData) {
  const key = getReviewKey(owner, repo, number);
  const entry = {
    ...reviewData,
    id: reviewData.id || `rev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    owner: owner.toLowerCase(),
    repo: repo.toLowerCase(),
    prNumber: Number(number),
    updatedAt: new Date().toISOString(),
    isPersistent: true
  };

  reviewsCache.set(key, entry);

  // Persist to disk
  const allReviews = Object.fromEntries(reviewsCache);
  writeJSONFile(REVIEWS_FILE, allReviews);

  return entry;
}

function getReview(owner, repo, number) {
  const key = getReviewKey(owner, repo, number);
  return reviewsCache.get(key) || null;
}

function getAllReviews() {
  const list = Array.from(reviewsCache.values());
  // Sort newest first
  return list.sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
}

function recordSubmission(owner, repo, number, submissionData) {
  const key = getReviewKey(owner, repo, number);
  const history = submissionsCache.get(key) || [];
  const entry = {
    ...submissionData,
    owner: owner.toLowerCase(),
    repo: repo.toLowerCase(),
    prNumber: Number(number),
    submittedAt: new Date().toISOString()
  };
  history.push(entry);
  submissionsCache.set(key, history);

  // Persist to disk
  const allSubmissions = Object.fromEntries(submissionsCache);
  writeJSONFile(SUBMISSIONS_FILE, allSubmissions);

  return entry;
}

function getSubmissions(owner, repo, number) {
  const key = getReviewKey(owner, repo, number);
  return submissionsCache.get(key) || [];
}

function getAllSubmissions() {
  const all = [];
  for (const history of submissionsCache.values()) {
    all.push(...history);
  }
  return all.sort((a, b) => new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0));
}

function getReviewStatistics() {
  const reviews = getAllReviews();
  const submissions = getAllSubmissions();

  let totalFindings = 0;
  let criticalCount = 0;
  let highCount = 0;
  let mediumCount = 0;
  let lowCount = 0;

  for (const r of reviews) {
    const findings = r.analysis?.findings || [];
    totalFindings += findings.length;
    for (const f of findings) {
      const sev = (f.severity || "").toLowerCase();
      if (sev === "critical") criticalCount++;
      else if (sev === "high") highCount++;
      else if (sev === "medium") mediumCount++;
      else lowCount++;
    }
  }

  return {
    totalReviews: reviews.length,
    totalSubmissions: submissions.length,
    totalFindings,
    severityBreakdown: {
      critical: criticalCount,
      high: highCount,
      medium: mediumCount,
      low: lowCount
    },
    recentReviews: reviews.slice(0, 10)
  };
}

module.exports = {
  saveReview,
  getReview,
  getAllReviews,
  recordSubmission,
  getSubmissions,
  getAllSubmissions,
  getReviewStatistics
};
