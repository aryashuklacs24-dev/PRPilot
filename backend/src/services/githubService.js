
const GITHUB_API = "https://api.github.com";
const API_VERSION = "2022-11-28";

function createGitHubError(message, statusCode, extra = {}) {
    const error = new Error(message);
    error.statusCode = statusCode;
    Object.assign(error, extra);
    return error;
}

function getRetryAfterSeconds(headers) {
    const retryAfter = headers.get("retry-after");

    if (retryAfter && /^\d+$/.test(retryAfter)) {
        return Number(retryAfter);
    }

    const resetTime = Number(headers.get("x-ratelimit-reset"));

    if (Number.isFinite(resetTime) && resetTime > 0) {
        return Math.max(
            0,
            Math.ceil(resetTime - Date.now() / 1000)
        );
    }

    return null;
}

function getGitHubAuthHeader() {
    if (!process.env.GITHUB_TOKEN) return {};
    const cleanToken = process.env.GITHUB_TOKEN.trim().replace(/^["']|["']$/g, "");
    if (!cleanToken) return {};
    return { Authorization: `Bearer ${cleanToken}` };
}

async function githubRequest(url, includeHeaders = false) {
    let response;

    const authHeaders = getGitHubAuthHeader();

    try {
        response = await fetch(url, {
            method: "GET",
            headers: {
                Accept: "application/vnd.github+json",
                "X-GitHub-Api-Version": API_VERSION,
                "User-Agent": "PRPilot-Local-Development",
                ...authHeaders
            },
            signal: AbortSignal.timeout(15000)
        });

        // Graceful fallback for public repositories if token is expired or invalid (401)
        if (response.status === 401 && authHeaders.Authorization) {
            console.warn("[GitHubService] Token returned 401 Bad credentials, retrying unauthenticated for public repo...");
            response = await fetch(url, {
                method: "GET",
                headers: {
                    Accept: "application/vnd.github+json",
                    "X-GitHub-Api-Version": API_VERSION,
                    "User-Agent": "PRPilot-Local-Development"
                },
                signal: AbortSignal.timeout(15000)
            });
        }
    } catch (error) {
        if (
            error.name === "TimeoutError" ||
            error.name === "AbortError"
        ) {
            throw createGitHubError(
                "GitHub request timed out",
                504
            );
        }

        throw createGitHubError(
            "Could not connect to GitHub",
            502
        );
    }

    if (!response.ok) {
        const responseBody = await response.json().catch(() => ({}));

        const githubMessage =
            typeof responseBody.message === "string"
                ? responseBody.message.toLowerCase()
                : "";

        const remaining = response.headers.get(
            "x-ratelimit-remaining"
        );

        const retryAfterSeconds = getRetryAfterSeconds(
            response.headers
        );

        const primaryRateLimit =
            response.status === 403 && remaining === "0";

        const secondaryRateLimit =
            (response.status === 403 || response.status === 429) &&
            (
                response.status === 429 ||
                response.headers.has("retry-after") ||
                githubMessage.includes("secondary rate limit") ||
                githubMessage.includes("abuse detection")
            );

        if (primaryRateLimit || secondaryRateLimit) {
            throw createGitHubError(
                "GitHub API rate limit exceeded",
                429,
                { retryAfterSeconds }
            );
        }

        if (response.status === 404) {
            throw createGitHubError(
                "GitHub repository or pull request not found",
                404
            );
        }

        if (response.status === 403) {
            throw createGitHubError(
                "GitHub API request was forbidden",
                403
            );
        }

        if (response.status === 422) {
            throw createGitHubError(
                "GitHub rejected the request parameters",
                422
            );
        }

        throw createGitHubError(
            "GitHub API request failed",
            502
        );
    }

    const data = await response.json();

    if (includeHeaders) {
        return {
            data,
            headers: response.headers
        };
    }

    return data;
}


async function githubWriteRequest(url, method, body) {
    let response;

    try {
        response = await fetch(url, {
            method,
            headers: {
                Accept: "application/vnd.github+json",
                "X-GitHub-Api-Version": API_VERSION,
                "User-Agent": "PRPilot-Local-Development",
                "Content-Type": "application/json",
                ...getGitHubAuthHeader()
            },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(15000)
        });
    } catch (error) {
        if (
            error.name === "TimeoutError" ||
            error.name === "AbortError"
        ) {
            throw createGitHubError("GitHub request timed out", 504);
        }

        throw createGitHubError("Could not connect to GitHub", 502);
    }

    if (!response.ok) {
        const responseBody = await response.json().catch(() => ({}));
        const message =
            typeof responseBody.message === "string"
                ? responseBody.message.toLowerCase()
                : "";

        const remaining = response.headers.get("x-ratelimit-remaining");
        const retryAfterSeconds = getRetryAfterSeconds(response.headers);

        if (
            (response.status === 403 && remaining === "0") ||
            response.status === 429 ||
            response.headers.has("retry-after") ||
            message.includes("secondary rate limit") ||
            message.includes("abuse detection")
        ) {
            throw createGitHubError(
                "GitHub API rate limit exceeded",
                429,
                { retryAfterSeconds }
            );
        }

        if (response.status === 404) {
            throw createGitHubError(
                "GitHub repository or pull request not found",
                404
            );
        }

        if (response.status === 403) {
            throw createGitHubError(
                "GitHub API request was forbidden",
                403
            );
        }

        if (response.status === 422) {
            throw createGitHubError(
                "GitHub rejected the request parameters",
                422
            );
        }

        throw createGitHubError("GitHub API request failed", 502);
    }

    return response.json();
}


function validateRepository(owner, repo) {
    const validOwner =
        /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;

    const validRepo = /^[a-zA-Z0-9._-]+$/;

    if (
        typeof owner !== "string" ||
        typeof repo !== "string" ||
        !validOwner.test(owner) ||
        !validRepo.test(repo) ||
        repo === "." ||
        repo === ".."
    ) {
        throw createGitHubError(
            "Invalid GitHub owner or repository name",
            400
        );
    }
}

function validatePullRequestNumber(number) {
    const prNumber = Number(number);

    if (
        !Number.isSafeInteger(prNumber) ||
        prNumber <= 0
    ) {
        throw createGitHubError(
            "Pull request number must be a positive integer",
            400
        );
    }
}

function mapPullRequest(pr) {
    return {
        id: pr.id,
        number: pr.number,
        title: pr.title,
        body: pr.body,
        state: pr.state,
        draft: pr.draft,
        author: pr.user?.login ?? null,
        repository: `${pr.base.repo.owner.login}/${pr.base.repo.name}`,
        htmlUrl: pr.html_url,
        createdAt: pr.created_at,
        updatedAt: pr.updated_at,
        mergedAt: pr.merged_at,
        baseBranch: pr.base.ref,
        headBranch: pr.head.ref,
        changedFiles: pr.changed_files,
        additions: pr.additions,
        deletions: pr.deletions
    };
}

async function listPullRequests(
    owner,
    repo,
    state = "open",
    page = 1,
    perPage = 30
) {
    validateRepository(owner, repo);

    if (!["open", "closed", "all"].includes(state)) {
        throw createGitHubError(
            "State must be open, closed, or all",
            400
        );
    }

    if (
        !Number.isSafeInteger(page) ||
        page < 1 ||
        page > 1000000
    ) {
        throw createGitHubError(
            "Page must be a positive integer",
            400
        );
    }

    if (
        !Number.isSafeInteger(perPage) ||
        perPage < 1 ||
        perPage > 100
    ) {
        throw createGitHubError(
            "per_page must be an integer between 1 and 100",
            400
        );
    }

    const url = new URL(
        `${GITHUB_API}/repos/${owner}/${repo}/pulls`
    );

    url.searchParams.set("state", state);
    url.searchParams.set("per_page", String(perPage));
    url.searchParams.set("page", String(page));

    const response = await githubRequest(url.toString(), true);
    const linkHeader = response.headers.get("link") || "";

    const hasNextPage =
        /<[^>]+>;\s*rel="next"/.test(linkHeader);

    const hasPreviousPage =
        /<[^>]+>;\s*rel="prev"/.test(linkHeader);

    const data = response.data.map(mapPullRequest);

    return {
        data,
        pagination: {
            page,
            perPage,
            count: data.length,
            hasNextPage,
            hasPreviousPage
        }
    };
}

async function getMergedPullRequests(
    owner,
    repo,
    page = 1,
    perPage = 30
) {
    validateRepository(owner, repo);

    if (
        !Number.isSafeInteger(page) ||
        page < 1 ||
        page > 1000000
    ) {
        throw createGitHubError(
            "Page must be a positive integer",
            400
        );
    }

    if (
        !Number.isSafeInteger(perPage) ||
        perPage < 1 ||
        perPage > 100
    ) {
        throw createGitHubError(
            "per_page must be an integer between 1 and 100",
            400
        );
    }

    const url = new URL(
        `${GITHUB_API}/repos/${owner}/${repo}/pulls`
    );

    url.searchParams.set("state", "closed");
    url.searchParams.set("per_page", String(perPage));
    url.searchParams.set("page", String(page));

    const response = await githubRequest(url.toString(), true);

    const data = response.data
        .filter((pr) => pr.merged_at !== null)
        .map(mapPullRequest);

    const linkHeader = response.headers.get("link") || "";

    const hasNextPage =
        /<[^>]+>;\s*rel="next"/.test(linkHeader);

    const hasPreviousPage =
        /<[^>]+>;\s*rel="prev"/.test(linkHeader);

    return {
        data,
        pagination: {
            page,
            perPage,
            count: data.length,
            hasNextPage,
            hasPreviousPage
        }
    };
}

async function getPullRequest(owner, repo, number) {
    validateRepository(owner, repo);
    validatePullRequestNumber(number);

    const baseUrl =
        `${GITHUB_API}/repos/${owner}/${repo}/pulls/${Number(number)}`;

    const pr = await githubRequest(baseUrl);
    const files = [];

    for (let page = 1; page <= 30; page++) {
        const url = new URL(`${baseUrl}/files`);

        url.searchParams.set("per_page", "100");
        url.searchParams.set("page", String(page));

        const pageFiles = await githubRequest(url.toString());

        files.push(
            ...pageFiles.map((file) => ({
                filename: file.filename,
                status: file.status,
                additions: file.additions,
                deletions: file.deletions,
                changes: file.changes,
                patch: file.patch ?? null,
                blobUrl: file.blob_url
            }))
        );

        if (pageFiles.length < 100) {
            break;
        }
    }

    return {
        ...mapPullRequest(pr),
        files
    };
}


async function submitPullRequestReview(owner, repo, number, body, event = "COMMENT", inlineComments = []) {
    validateRepository(owner, repo);
    validatePullRequestNumber(number);

    if (typeof body !== "string" || body.trim().length === 0) {
        throw createGitHubError(
            "Review comment cannot be empty",
            400
        );
    }

    if (body.length > 65536) {
        throw createGitHubError(
            "Review comment is too long",
            400
        );
    }

    const url =
        `${GITHUB_API}/repos/${owner}/${repo}/pulls/${Number(number)}/reviews`;

    // Filter valid inline comments that have path, line, and body
    const validComments = Array.isArray(inlineComments)
        ? inlineComments
            .filter((c) => c && c.file && c.line && c.body)
            .map((c) => ({
                path: c.file,
                line: Number(c.line),
                body: c.body
            }))
        : [];

    const payload = {
        body: body.trim(),
        event: ["APPROVE", "REQUEST_CHANGES", "COMMENT"].includes(event) ? event : "COMMENT"
    };

    if (validComments.length > 0) {
        payload.comments = validComments;
    }

    let review;
    try {
        review = await githubWriteRequest(url, "POST", payload);
    } catch (err) {
        // If GitHub rejects because you cannot APPROVE or REQUEST_CHANGES on your own PR, or inline lines mismatch:
        console.warn("[GitHubService] Review submission with event '" + payload.event + "' or inline comments failed (" + err.message + "), falling back to COMMENT...");
        try {
            review = await githubWriteRequest(url, "POST", {
                body: body.trim(),
                event: "COMMENT"
            });
        } catch (fallbackErr) {
            throw fallbackErr;
        }
    }

    return {
        id: review.id,
        state: review.state,
        body: review.body,
        htmlUrl: review.html_url,
        submittedAt: review.submitted_at,
        inlineCommentsCount: validComments.length
    };
}

async function addLabelsToIssue(owner, repo, number, labels) {
    validateRepository(owner, repo);
    validatePullRequestNumber(number);

    if (!Array.isArray(labels) || labels.length === 0) {
        return [];
    }

    const url = `${GITHUB_API}/repos/${owner}/${repo}/issues/${Number(number)}/labels`;
    const res = await githubWriteRequest(url, "POST", { labels });
    return res;
}

async function listUserRepositories() {
    const url = `${GITHUB_API}/user/repos?per_page=100&sort=updated&affiliation=owner,collaborator`;
    const repos = await githubRequest(url);
    if (!Array.isArray(repos)) return [];
    return repos.map((r) => ({
        name: r.name,
        fullName: r.full_name,
        owner: r.owner.login,
        private: r.private,
        htmlUrl: r.html_url,
        description: r.description
    }));
}

module.exports = {
    listPullRequests,
    getPullRequest,
    getMergedPullRequests,
    submitPullRequestReview,
    addLabelsToIssue,
    listUserRepositories
};
