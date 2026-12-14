const express = require("express");
const {
  getAllReviews,
  getAllSubmissions,
  getReviewStatistics
} = require("../data/inMemoryStore");

const router = express.Router();

/**
 * GET /api/history/stats
 * Global statistics across all analyzed reviews and submissions
 */
router.get("/stats", (req, res) => {
  const stats = getReviewStatistics();
  return res.status(200).json({
    success: true,
    data: stats
  });
});

/**
 * GET /api/history/reviews
 * Full list of past reviews persisted in data_store
 */
router.get("/reviews", (req, res) => {
  const reviews = getAllReviews();
  return res.status(200).json({
    success: true,
    count: reviews.length,
    data: reviews
  });
});

/**
 * GET /api/history/submissions
 * Full audit trail of reviews posted to GitHub
 */
router.get("/submissions", (req, res) => {
  const submissions = getAllSubmissions();
  return res.status(200).json({
    success: true,
    count: submissions.length,
    data: submissions
  });
});

module.exports = router;
