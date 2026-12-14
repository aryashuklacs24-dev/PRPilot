
const express = require("express");
const router = express.Router();

const {
    listPullRequests,
    getPullRequest,
    getMergedPullRequests,
    listUserRepositories
} = require("../services/githubService");

// GET /api/github/user/repositories
router.get("/user/repositories", async (req, res, next) => {
    try {
        if (!process.env.GITHUB_TOKEN) {
            return res.status(200).json({
                success: true,
                authenticated: false,
                data: []
            });
        }
        const repos = await listUserRepositories();
        return res.status(200).json({
            success: true,
            authenticated: true,
            data: repos
        });
    } catch (error) {
        return res.status(200).json({
            success: true,
            authenticated: false,
            data: [],
            error: error.message
        });
    }
});

router.get("/:owner/:repo/merged-pull-requests", async (req, res, next) => {
    try {
        const { owner, repo } = req.params;
        const { page = "1", per_page = "30" } = req.query;

        if (
            !/^[1-9]\d*$/.test(page) ||
            !Number.isSafeInteger(Number(page)) ||
            Number(page) > 1000000
        ) {
            return res.status(400).json({
                success: false,
                message: "Page must be a positive integer"
            });
        }

        if (
            !/^[1-9]\d*$/.test(per_page) ||
            !Number.isSafeInteger(Number(per_page)) ||
            Number(per_page) > 100
        ) {
            return res.status(400).json({
                success: false,
                message: "per_page must be an integer between 1 and 100"
            });
        }

        const result = await getMergedPullRequests(
            owner,
            repo,
            Number(page),
            Number(per_page)
        );

        return res.status(200).json({
            success: true,
            source: "github",
            count: result.data.length,
            pagination: result.pagination,
            data: result.data
        });
    } catch (error) {
        next(error);
    }
});



// GET /api/github/:owner/:repo/pull-requests
router.get("/:owner/:repo/pull-requests", async (req, res, next) => {
    try {
        const { owner, repo } = req.params;
        const {
            state = "open",
            page = "1",
            per_page = "30"
        } = req.query;

        if (!["open", "closed", "all"].includes(state)) {
            return res.status(400).json({
                success: false,
                message: "State must be open, closed, or all"
            });
        }

        if (!/^[1-9]\d*$/.test(page) ||
            !Number.isSafeInteger(Number(page)) ||
            Number(page) > 1000000) {
            return res.status(400).json({
                success: false,
                message: "Page must be a positive integer"
            });
        }

        if (!/^[1-9]\d*$/.test(per_page) ||
            !Number.isSafeInteger(Number(per_page)) ||
            Number(per_page) > 100) {
            return res.status(400).json({
                success: false,
                message: "per_page must be an integer between 1 and 100"
            });
        }

        const result = await listPullRequests(
            owner,
            repo,
            state,
            Number(page),
            Number(per_page)
        );

        return res.status(200).json({
            success: true,
            source: "github",
            count: result.data.length,
            pagination: result.pagination,
            data: result.data
        });
    } catch (error) {
        next(error);
    }
});

// GET /api/github/:owner/:repo/pull-requests/:number
router.get(
    "/:owner/:repo/pull-requests/:number",
    async (req, res, next) => {
        try {
            const { owner, repo, number } = req.params;

            if (
                !/^[1-9]\d*$/.test(number) ||
                !Number.isSafeInteger(Number(number))
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Pull request number must be a positive integer"
                });
            }

            const data = await getPullRequest(
                owner,
                repo,
                Number(number)
            );

            return res.status(200).json({
                success: true,
                source: "github",
                data
            });
        } catch (error) {
            next(error);
        }
    }
);

module.exports = router;
