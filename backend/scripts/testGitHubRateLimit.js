
const assert = require("node:assert/strict");
const { getPullRequest } = require("../src/services/githubService");

async function checkRateLimit(name, status, headers, body, expectedRetry) {
  global.fetch = async () =>
    new Response(JSON.stringify(body), {
      status,
      headers
    });

  try {
    await getPullRequest("octocat", "Spoon-Knife", 1);
    throw new Error(`${name}: expected a rate-limit error`);
  } catch (error) {
    assert.equal(error.statusCode, 429, `${name}: status code`);
    assert.equal(
      error.retryAfterSeconds,
      expectedRetry,
      `${name}: retry delay`
    );
    console.log(`PASS: ${name}`);
  }
}

async function main() {
  await checkRateLimit(
    "Primary rate limit",
    403,
    {
      "content-type": "application/json",
      "x-ratelimit-remaining": "0",
      "x-ratelimit-reset": String(Math.floor(Date.now() / 1000) + 60)
    },
    { message: "API rate limit exceeded" },
    60
  );

  await checkRateLimit(
    "Secondary rate limit",
    403,
    {
      "content-type": "application/json",
      "retry-after": "30"
    },
    { message: "You have exceeded a secondary rate limit." },
    30
  );

  console.log("\nAll GitHub rate-limit tests passed.");
}

main().catch((error) => {
  console.error("FAIL:", error.message);
  process.exitCode = 1;
});
