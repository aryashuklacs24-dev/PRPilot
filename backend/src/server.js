
// Load environment from backend/.env or project root .env
require("dotenv").config({
  path: require("path").resolve(__dirname, "../.env")
});
require("dotenv").config({
  path: require("path").resolve(__dirname, "../../.env")
});

// console.log(
//   "[PRPilot] Webhook secret loaded:",
//   Boolean(process.env.GITHUB_WEBHOOK_SECRET)
// );


// // Central error handler.
// const { errorHandler } = require("./middleware/errorHandler");
const express = require("express");
const reviewSubmissionRoutes = require("./routes/reviewSubmissionRoutes");
const pullRequestRoutes = require("./routes/pullRequestRoutes");
const githubRoutes = require("./routes/githubRoutes");
const githubWebhookRoutes = require("./routes/githubWebhookRoutes");
const diffPreparationRoutes = require("./routes/diffPreparationRoutes");
const aiReviewRoutes = require("./routes/aiReviewRoutes");
const changelogRoutes = require("./routes/changelogRoutes");
const historyRoutes = require("./routes/historyRoutes");
const app = express();
const PORT = process.env.PORT || 5000;

// Enable CORS for frontend dashboard
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS, PUT, PATCH, DELETE");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }
  next();
});


const {
  notFoundHandler,
  errorHandler
} = require("./middleware/errorHandler");
// IMPORTANT:
// Mount the webhook before express.json() so its signature can
// be verified against the original request bytes.
app.use(
  "/api/github/webhook",
  express.raw({
    type: "application/json",
    limit: "1mb"
  }),
  githubWebhookRoutes
);

// Normal JSON parsing for the rest of the API.
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "PRPilot backend is running",
    status: "healthy"
  });
});

// Existing mock API.
app.use("/api/pull-requests", pullRequestRoutes);

// Existing real GitHub REST API.
app.use("/api/github", githubRoutes);

app.use("/api/reviews", diffPreparationRoutes);
app.use("/api/reviews", aiReviewRoutes);

/* Submit a GitHub pull-request review. */
app.use("/api/reviews/submit", reviewSubmissionRoutes);

/* Release changelog generation */
app.use("/api/changelog", changelogRoutes);

/* Persistent Review History and Analytics */
app.use("/api/history", historyRoutes);

// Handle requests to unknown routes.
app.use(notFoundHandler);

// Handle errors that reach Express error middleware.
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`PRPilot backend running at http://localhost:${PORT}`);
});
