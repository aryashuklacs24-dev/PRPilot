const express = require("express");
const { getMergedPullRequests } = require("../services/githubService");

const router = express.Router();

/**
 * GET /api/changelog/:owner/:repo
 * Generates an automated release changelog categorized from merged pull requests
 */
router.get("/:owner/:repo", async (req, res, next) => {
  try {
    const { owner, repo } = req.params;
    const { version = "v1.0.0" } = req.query;

    const result = await getMergedPullRequests(owner, repo, 1, 50);
    const mergedPRs = result.data || [];

    const features = [];
    const bugFixes = [];
    const documentation = [];
    const maintenance = [];

    for (const pr of mergedPRs) {
      const titleLower = pr.title.toLowerCase();
      const item = {
        number: pr.number,
        title: pr.title,
        author: pr.author,
        htmlUrl: pr.htmlUrl,
        mergedAt: pr.mergedAt
      };

      if (titleLower.startsWith("feat") || titleLower.includes("feature")) {
        features.push(item);
      } else if (titleLower.startsWith("fix") || titleLower.includes("bug")) {
        bugFixes.push(item);
      } else if (titleLower.startsWith("doc") || titleLower.includes("readme")) {
        documentation.push(item);
      } else {
        maintenance.push(item);
      }
    }

    let markdown = `# Release ${version} (${new Date().toISOString().split("T")[0]})\n\n`;

    if (features.length > 0) {
      markdown += `### 🚀 New Features\n`;
      features.forEach((f) => {
        markdown += `- ${f.title} ([#${f.number}](${f.htmlUrl})) by @${f.author}\n`;
      });
      markdown += `\n`;
    }

    if (bugFixes.length > 0) {
      markdown += `### 🐛 Bug Fixes\n`;
      bugFixes.forEach((f) => {
        markdown += `- ${f.title} ([#${f.number}](${f.htmlUrl})) by @${f.author}\n`;
      });
      markdown += `\n`;
    }

    if (documentation.length > 0) {
      markdown += `### 📚 Documentation\n`;
      documentation.forEach((f) => {
        markdown += `- ${f.title} ([#${f.number}](${f.htmlUrl})) by @${f.author}\n`;
      });
      markdown += `\n`;
    }

    if (maintenance.length > 0) {
      markdown += `### 🔧 Maintenance & Refactoring\n`;
      maintenance.forEach((f) => {
        markdown += `- ${f.title} ([#${f.number}](${f.htmlUrl})) by @${f.author}\n`;
      });
      markdown += `\n`;
    }

    markdown += `---\n*Generated automatically by PRPilot Release Changelog Engine*`;

    return res.status(200).json({
      success: true,
      data: {
        version,
        totalMerged: mergedPRs.length,
        categories: {
          features: features.length,
          bugFixes: bugFixes.length,
          documentation: documentation.length,
          maintenance: maintenance.length
        },
        items: {
          features,
          bugFixes,
          documentation,
          maintenance
        },
        markdown
      }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
