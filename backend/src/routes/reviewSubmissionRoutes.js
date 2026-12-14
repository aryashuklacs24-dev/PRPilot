
const express = require("express");
const {
    submitPullRequestReview,
    addLabelsToIssue
} = require("../services/githubService");
const { recordSubmission } = require("../data/inMemoryStore");

const router = express.Router();

router.post("/:owner/:repo/:number", async (req, res, next) => {
    try {
        const { owner, repo, number } = req.params;
        const { body, event = "COMMENT", labels = [], inlineComments = [] } = req.body ?? {};

        const prNumber = Number(number);

        if (
            !Number.isSafeInteger(prNumber) ||
            prNumber <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Pull request number must be a positive integer."
            });
        }

        if (
            typeof body !== "string" ||
            body.trim().length === 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Review comment cannot be empty."
            });
        }

        const review = await submitPullRequestReview(
            owner,
            repo,
            prNumber,
            body,
            event,
            inlineComments
        );

        let appliedLabels = [];
        if (Array.isArray(labels) && labels.length > 0) {
            try {
                appliedLabels = await addLabelsToIssue(owner, repo, prNumber, labels);
            } catch (err) {
                console.warn("[ReviewSubmission] Warning: Label application failed:", err.message);
            }
        }

        recordSubmission(owner, repo, prNumber, {
            ...review,
            event,
            labels: appliedLabels
        });

        return res.status(201).json({
            success: true,
            message: "Pull request review submitted successfully.",
            data: review,
            labels: appliedLabels
        });
    } catch (error) {
        next(error);
    }
});

module.exports = router;
