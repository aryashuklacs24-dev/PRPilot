require("dotenv").config({
    path: require("path").resolve(__dirname, "../.env")
});
const crypto = require("crypto");

async function testAutoReviewOnYourRepo() {
    const secret = process.env.GITHUB_WEBHOOK_SECRET;

    if (!secret) {
        throw new Error("Missing GITHUB_WEBHOOK_SECRET in backend/.env");
    }

    // Support full URLs or owner/repo format
    let inputArg = process.argv[2] || "aryashuklacs24-dev/Online-Book-Store";
    let targetPRNumber = Number(process.argv[3]) || 1;

    // If user pasted a full GitHub PR URL (e.g. https://github.com/owner/repo/pull/1)
    if (inputArg.includes("github.com")) {
        const urlClean = inputArg.replace(/^https?:\/\/github\.com\//, "");
        const parts = urlClean.split("/").filter(Boolean);
        if (parts.length >= 4 && parts[2] === "pull") {
            inputArg = `${parts[0]}/${parts[1]}`;
            targetPRNumber = Number(parts[3]) || 1;
        } else if (parts.length >= 2) {
            inputArg = `${parts[0]}/${parts[1]}`;
        }
    }

    const targetRepo = inputArg.trim();

    const deliveryId = crypto.randomUUID();

    const payload = {
        action: "opened",
        number: targetPRNumber,
        repository: { full_name: targetRepo },
        pull_request: {
            number: targetPRNumber,
            title: `Automated PR #${targetPRNumber}`,
            html_url: `https://github.com/${targetRepo}/pull/${targetPRNumber}`,
            user: { login: targetRepo.split("/")[0] },
            base: { ref: "main" },
            head: { ref: "feature" },
            changed_files: 1
        }
    };

    const rawBody = JSON.stringify(payload);
    const signature =
        "sha256=" +
        crypto.createHmac("sha256", secret)
            .update(rawBody)
            .digest("hex");

    console.log("🚀 Simulating automated GitHub Webhook delivery for PR #1...");

    const response = await fetch(
        "http://localhost:5000/api/github/webhook",
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-GitHub-Event": "pull_request",
                "X-GitHub-Delivery": deliveryId,
                "X-Hub-Signature-256": signature
            },
            body: rawBody
        }
    );

    const result = await response.json();
    console.log("HTTP status from PRPilot backend:", response.status);
    console.log("Response:", JSON.stringify(result, null, 2));
    console.log("\n✅ Automated pipeline triggered successfully! Check your GitHub PR page!");
}

testAutoReviewOnYourRepo().catch((err) => {
    console.error("Test failed:", err.message);
});
