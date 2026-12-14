


require("dotenv").config({
    path: require("path").resolve(__dirname, "../.env")
});
const crypto = require("crypto");

async function main() {
    const secret = process.env.GITHUB_WEBHOOK_SECRET;

    if (!secret || secret === "your_generated_secret_here") {
        throw new Error(
            "Set your actual GITHUB_WEBHOOK_SECRET in backend/.env"
        );
    }

    const deliveryId = crypto.randomUUID();

    const payload = {
        action: "opened",
        number: 41771,
        repository: { full_name: "octocat/Spoon-Knife" },
        pull_request: {
            number: 41771,
            title: "Webhook integration test",
            html_url: "https://github.com/octocat/Spoon-Knife/pull/41771",
            user: { login: "test-user" },
            base: { ref: "main" },
            head: { ref: "webhook-test" },
            changed_files: 1
        }
    };

    const rawBody = JSON.stringify(payload);
    const signature =
        "sha256=" +
        crypto.createHmac("sha256", secret)
            .update(rawBody)
            .digest("hex");

    async function sendWebhook() {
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
        console.log("HTTP status:", response.status);
        console.log(JSON.stringify(result, null, 2));

        return { status: response.status, result };
    }

    console.log("--- First delivery ---");
    const first = await sendWebhook();

    if (first.status !== 200 || first.result.duplicate !== false) {
        throw new Error("First webhook delivery failed.");
    }

    console.log("\n--- Duplicate delivery ---");
    const second = await sendWebhook();

    if (second.status !== 200 || second.result.duplicate !== true) {
        throw new Error("Duplicate detection failed.");
    }

    console.log("\nPASS: Signature verification and duplicate detection work.");
}

main().catch((error) => {
    console.error("Webhook test failed:", error.message);
    process.exitCode = 1;
});
