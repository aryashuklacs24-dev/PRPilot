const express = require("express");
const router = express.Router();

const pullRequests = require("../data/mockPullRequests");

// GET /api/pull-requests
// Return all mock pull requests.
router.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    count: pullRequests.length,
    data: pullRequests.map(({ files, ...pullRequest }) => pullRequest)
  });
});

// GET /api/pull-requests/:number
// Return one pull request with its changed files.
router.get("/:number", (req, res) => {
  const number = Number(req.params.number);

  if (!Number.isInteger(number) || number <= 0) {
    return res.status(400).json({
      success: false,
      message: "Pull request number must be a positive integer"
    });
  }

  const pullRequest = pullRequests.find(
    (pr) => pr.number === number
  );

  if (!pullRequest) {
    return res.status(404).json({
      success: false,
      message: `Pull request #${number} was not found`
    });
  }

  return res.status(200).json({
    success: true,
    data: pullRequest
  });
});

module.exports = router;