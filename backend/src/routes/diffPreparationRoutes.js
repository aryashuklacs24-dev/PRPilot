
const express = require("express");

const { getPullRequest } = require("../services/githubService");
const {
  preparePullRequestDiff
} = require("../services/diffPreparationService");

const router = express.Router();

router.get("/prepare/:owner/:repo/:number", async (req, res) => {
  const { owner, repo, number } = req.params;
  const pullRequestNumber = Number(number);

  if (
    !/^[A-Za-z0-9-]+$/.test(owner) ||
    !/^[A-Za-z0-9._-]+$/.test(repo)
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid GitHub owner or repository name."
    });
  }

  if (
    !/^[1-9]\d*$/.test(number) ||
    !Number.isSafeInteger(pullRequestNumber)
  ) {
    return res.status(400).json({
      success: false,
      message: "Pull request number must be a positive integer."
    });
  }

  try {
    const pullRequest = await getPullRequest(
      owner,
      repo,
      pullRequestNumber
    );

    const preparedDiff = preparePullRequestDiff(pullRequest);

    return res.status(200).json({
      success: true,
      source: "github",
      message: "Pull request diff prepared successfully.",
      data: preparedDiff
    });
  } catch (error) {
    console.error("[PRPilot] Diff preparation failed:", error.message);

    const errorStatus = error.statusCode ?? error.status;

    const status =
      errorStatus === 404 ? 404 :
        errorStatus === 403 || errorStatus === 429 ? errorStatus :
          502;

    return res.status(status).json({
      success: false,
      message:
        status === 404
          ? "Pull request or repository not found."
          : "Unable to retrieve and prepare the pull request diff."
    });
  }
});

module.exports = router;
