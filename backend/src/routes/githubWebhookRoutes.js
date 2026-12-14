
const express = require("express");
const crypto = require("crypto");

const {
  getPullRequest,
  submitPullRequestReview,
  addLabelsToIssue
} = require("../services/githubService");
const { preparePullRequestDiff } = require("../services/diffPreparationService");
const {
  analyzePullRequestDiff,
  formatReviewMarkdown
} = require("../services/aiReviewService");
const { saveReview, recordSubmission } = require("../data/inMemoryStore");

const router = express.Router();

const processedDeliveries = new Set();
const MAX_DELIVERIES = 10000;

const SUPPORTED_ACTIONS = new Set([
  "opened",
  "reopened",
  "synchronize",
  "ready_for_review",
  "closed"
]);

function verifySignature(rawBody, signature, secret) {
  if (
    !Buffer.isBuffer(rawBody) ||
    typeof signature !== "string" ||
    !signature.startsWith("sha256=") ||
    !secret
  ) {
    return false;
  }

  const expected =
    "sha256=" +
    crypto
      .createHmac("sha256", secret)
      .update(rawBody)
      .digest("hex");

  const receivedBuffer = Buffer.from(signature, "utf8");
  const expectedBuffer = Buffer.from(expected, "utf8");

  return (
    receivedBuffer.length === expectedBuffer.length &&
    crypto.timingSafeEqual(receivedBuffer, expectedBuffer)
  );
}

router.post("/", async (req, res) => {
  const secret = process.env.GITHUB_WEBHOOK_SECRET;

  if (!secret) {
    return res.status(503).json({
      success: false,
      message: "Webhook secret is not configured."
    });
  }

  const rawBody = req.body;
  const signature = req.get("X-Hub-Signature-256");

  if (!verifySignature(rawBody, signature, secret)) {
    return res.status(401).json({
      success: false,
      message: "Invalid webhook signature."
    });
  }

  let payload;

  try {
    payload = JSON.parse(rawBody.toString("utf8"));
  } catch {
    return res.status(400).json({
      success: false,
      message: "Invalid JSON payload."
    });
  }

  const deliveryId = req.get("X-GitHub-Delivery");
  const eventName = req.get("X-GitHub-Event");

  if (!deliveryId || !eventName) {
    return res.status(400).json({
      success: false,
      message: "Missing GitHub delivery or event header."
    });
  }

  if (processedDeliveries.has(deliveryId)) {
    return res.status(200).json({
      success: true,
      duplicate: true,
      message: "Webhook delivery was already processed."
    });
  }

  // Ignore unrelated event types.
  if (eventName !== "pull_request") {
    rememberDelivery(deliveryId);

    return res.status(202).json({
      success: true,
      ignored: true,
      message: `Event '${eventName}' is not handled.`
    });
  }

  const action = payload.action;

  if (!SUPPORTED_ACTIONS.has(action)) {
    rememberDelivery(deliveryId);

    return res.status(202).json({
      success: true,
      ignored: true,
      message: `Pull request action '${action}' is not handled.`
    });
  }

  const pullRequest = payload.pull_request;
  const repository = payload.repository;

  if (
    !pullRequest ||
    !Number.isInteger(pullRequest.number) ||
    pullRequest.number < 1 ||
    !repository ||
    typeof repository.full_name !== "string"
  ) {
    return res.status(400).json({
      success: false,
      message: "Payload is missing valid pull request or repository details."
    });
  }

  const repositoryParts = repository.full_name.split("/");

  if (
    repositoryParts.length !== 2 ||
    !repositoryParts[0] ||
    !repositoryParts[1]
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid repository name in webhook payload."
    });
  }

  const [owner, repo] = repositoryParts;

  try {
    console.log(
      `[PRPilot] Fetching ${repository.full_name} PR #${pullRequest.number}`
    );

    // Retrieve current PR metadata and changed files from GitHub.
    const fullPullRequest = await getPullRequest(
      owner,
      repo,
      pullRequest.number
    );

    const result = {
      event: eventName,
      action,
      deliveryId,
      repository: repository.full_name,
      pullRequest: fullPullRequest
    };

    console.log("[PRPilot] Full pull request retrieved:", {
      repository: result.repository,
      number: fullPullRequest.number,
      title: fullPullRequest.title,
      changedFiles: fullPullRequest.files?.length ?? 0
    });

    // Automated end-to-end review pipeline on PR open/sync
    if (["opened", "synchronize", "reopened"].includes(action)) {
      try {
        console.log(`[PRPilot Auto-Agent] Running automatic code review for PR #${pullRequest.number}...`);
        const preparedDiff = preparePullRequestDiff(fullPullRequest);
        const analysis = await analyzePullRequestDiff(preparedDiff);
        const reviewMarkdown = formatReviewMarkdown(analysis, fullPullRequest);

        // Auto-save to persistent database
        saveReview(owner, repo, pullRequest.number, {
          owner,
          repo,
          prNumber: pullRequest.number,
          pullRequest: {
            number: fullPullRequest.number,
            title: fullPullRequest.title,
            author: fullPullRequest.author,
            state: fullPullRequest.state
          },
          analysis,
          reviewMarkdown
        });

        // Collect inline comments
        const inlineComments = (analysis.findings || [])
          .filter((f) => f.file && f.line)
          .map((f) => ({
            file: f.file,
            line: f.line,
            body: `**💬 PRPilot Review [${f.severity}]**: ${f.title}\n\n${f.explanation}${f.suggestedFix ? `\n\n\`\`\`\n${f.suggestedFix}\n\`\`\`` : ""}`
          }));

        // Determine labels
        const suggestedLabels = [];
        if (analysis.checklist?.hasCodeChanges) suggestedLabels.push("backend");
        if (analysis.checklist?.hasDocChanges) suggestedLabels.push("documentation");
        if (analysis.checklist?.hasTestChanges) suggestedLabels.push("tests");
        const hasCritical = analysis.findings?.some((f) => f.severity === "Critical");
        const hasHigh = analysis.findings?.some((f) => f.severity === "High");
        if (hasCritical || hasHigh) {
          suggestedLabels.push("needs-revision", "bug");
        } else {
          suggestedLabels.push("ai-approved", "feature");
        }

        // Post review and apply labels directly to GitHub!
        const review = await submitPullRequestReview(
          owner,
          repo,
          pullRequest.number,
          reviewMarkdown,
          analysis.verdict || "COMMENT",
          inlineComments
        );

        if (suggestedLabels.length > 0) {
          try {
            await addLabelsToIssue(owner, repo, pullRequest.number, suggestedLabels);
          } catch (lErr) {
            console.warn("[PRPilot Auto-Agent] Auto-label failed:", lErr.message);
          }
        }

        recordSubmission(owner, repo, pullRequest.number, {
          ...review,
          event: analysis.verdict || "COMMENT",
          labels: suggestedLabels,
          automated: true
        });

        console.log(`[PRPilot Auto-Agent] ✅ Successfully posted automated review to PR #${pullRequest.number} on GitHub!`);
      } catch (agentErr) {
        console.error("[PRPilot Auto-Agent] Failed to post automated review:", agentErr.message);
      }
    }

    // Mark as processed only after the GitHub fetch succeeds.
    // If fetching fails, GitHub can retry the delivery.
    rememberDelivery(deliveryId);

    return res.status(200).json({
      success: true,
      duplicate: false,
      message: "Pull request event processed and data retrieved.",
      data: result
    });
  } catch (error) {
    console.error(
      "[PRPilot] Failed to retrieve pull request:",
      error.message
    );

    // Do not mark failed retrievals as processed.
    return res.status(502).json({
      success: false,
      message: "Webhook received, but GitHub pull request retrieval failed.",
      retryable: true
    });
  }
});

function rememberDelivery(deliveryId) {
  processedDeliveries.add(deliveryId);

  if (processedDeliveries.size > MAX_DELIVERIES) {
    const oldestDelivery = processedDeliveries.values().next().value;
    processedDeliveries.delete(oldestDelivery);
  }
}

module.exports = router;
