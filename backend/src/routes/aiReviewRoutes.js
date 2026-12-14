const express = require("express");
const { getPullRequest } = require("../services/githubService");
const { preparePullRequestDiff } = require("../services/diffPreparationService");
const {
  analyzePullRequestDiff,
  formatReviewMarkdown
} = require("../services/aiReviewService");
const {
  saveReview,
  getReview,
  recordSubmission,
  getSubmissions
} = require("../data/inMemoryStore");

const router = express.Router();

/**
 * POST /api/reviews/analyze/:owner/:repo/:number
 * Fetches PR, prepares diff, performs AI or Demo analysis, and stores in-memory.
 */
router.post("/analyze/:owner/:repo/:number", async (req, res, next) => {
  try {
    const { owner, repo, number } = req.params;
    const { forceDemoMode = false } = req.body || {};

    const prNumber = Number(number);
    if (!Number.isSafeInteger(prNumber) || prNumber <= 0) {
      return res.status(400).json({
        success: false,
        message: "Pull request number must be a positive integer."
      });
    }

    if (!/^[A-Za-z0-9-]+$/.test(owner) || !/^[A-Za-z0-9._-]+$/.test(repo)) {
      return res.status(400).json({
        success: false,
        message: "Invalid GitHub owner or repository name."
      });
    }

    // 1. Fetch real PR details and files using existing githubService
    const pullRequest = await getPullRequest(owner, repo, prNumber);

    // 2. Prepare diff using existing diffPreparationService
    const preparedDiff = preparePullRequestDiff(pullRequest);

    // 3. Analyze diff using AI service or deterministic demo mode
    const analysis = await analyzePullRequestDiff(preparedDiff, {
      forceDemoMode: Boolean(forceDemoMode)
    });

    // 4. Generate formatted GitHub markdown review comment
    const reviewMarkdown = formatReviewMarkdown(analysis, pullRequest);

    // 5. Store in memory for the session
    const stored = saveReview(owner, repo, prNumber, {
      owner,
      repo,
      prNumber,
      pullRequest: {
        number: pullRequest.number,
        title: pullRequest.title,
        author: pullRequest.author,
        state: pullRequest.state,
        htmlUrl: pullRequest.htmlUrl,
        baseBranch: pullRequest.baseBranch,
        headBranch: pullRequest.headBranch,
        filesCount: pullRequest.files?.length || 0
      },
      analysis,
      reviewMarkdown
    });

    return res.status(200).json({
      success: true,
      message: "Pull request analyzed successfully.",
      data: stored
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/reviews/analysis/:owner/:repo/:number
 * Retrieve existing analysis from memory
 */
router.get("/analysis/:owner/:repo/:number", (req, res) => {
  const { owner, repo, number } = req.params;
  const prNumber = Number(number);

  const existing = getReview(owner, repo, prNumber);
  const submissions = getSubmissions(owner, repo, prNumber);

  return res.status(200).json({
    success: true,
    data: existing,
    submissions
  });
});

module.exports = router;
