
const DEFAULT_MAX_FILES = 50;
const DEFAULT_MAX_FILE_CHARS = 8000;
const DEFAULT_MAX_TOTAL_CHARS = 30000;

function preparePullRequestDiff(pullRequest, options = {}) {
  if (!pullRequest || !Array.isArray(pullRequest.files)) {
    throw new Error("Pull request must contain a files array.");
  }

  const maxFiles = options.maxFiles ?? DEFAULT_MAX_FILES;
  const maxFileChars = options.maxFileChars ?? DEFAULT_MAX_FILE_CHARS;
  const maxTotalChars = options.maxTotalChars ?? DEFAULT_MAX_TOTAL_CHARS;

  if (
    !Number.isInteger(maxFiles) ||
    maxFiles < 1 ||
    !Number.isInteger(maxFileChars) ||
    maxFileChars < 1 ||
    !Number.isInteger(maxTotalChars) ||
    maxTotalChars < 1
  ) {
    throw new Error("Diff preparation limits must be positive integers.");
  }

  const files = [];
  const skippedFiles = [];

  let totalCharacters = 0;
  let includedAdditions = 0;
  let includedDeletions = 0;
  let truncatedFiles = 0;

  for (const file of pullRequest.files) {
    if (files.length >= maxFiles) {
      skippedFiles.push({
        filename: file.filename || "unknown",
        reason: "Maximum file count reached."
      });
      continue;
    }

    const filename =
      typeof file.filename === "string" ? file.filename : "unknown";

    const status =
      typeof file.status === "string" ? file.status : "unknown";

    const additions = Number.isFinite(file.additions)
      ? file.additions
      : 0;

    const deletions = Number.isFinite(file.deletions)
      ? file.deletions
      : 0;

    const changes = Number.isFinite(file.changes)
      ? file.changes
      : additions + deletions;

    // GitHub may omit patches for binary files or large diffs.
    if (typeof file.patch !== "string") {
      skippedFiles.push({
        filename,
        status,
        reason: "Patch unavailable; file may be binary or too large."
      });
      continue;
    }

    let patch = file.patch;
    let truncated = false;

    // Enforce the per-file character limit.
    if (patch.length > maxFileChars) {
      patch = patch.slice(0, maxFileChars);
      truncated = true;
    }

    // Enforce the overall character limit.
    const remainingCharacters = maxTotalChars - totalCharacters;

    if (remainingCharacters <= 0) {
      skippedFiles.push({
        filename,
        status,
        reason: "Maximum total diff size reached."
      });
      continue;
    }

    if (patch.length > remainingCharacters) {
      patch = patch.slice(0, remainingCharacters);
      truncated = true;
    }

    if (patch.length === 0) {
      skippedFiles.push({
        filename,
        status,
        reason: "No diff characters available within the size limit."
      });
      continue;
    }

    files.push({
      filename,
      status,
      additions,
      deletions,
      changes,
      patch,
      truncated
    });

    totalCharacters += patch.length;
    includedAdditions += additions;
    includedDeletions += deletions;

    if (truncated) {
      truncatedFiles++;
    }
  }

  return {
    pullRequest: {
      number: pullRequest.number,
      title: pullRequest.title,
      author: pullRequest.author,
      repository: pullRequest.repository,
      htmlUrl: pullRequest.htmlUrl,
      state: pullRequest.state,
      baseBranch: pullRequest.baseBranch,
      headBranch: pullRequest.headBranch
    },
    summary: {
      totalFiles: pullRequest.files.length,
      includedFiles: files.length,
      skippedFiles: skippedFiles.length,
      truncatedFiles,
      totalCharacters,
      additions: includedAdditions,
      deletions: includedDeletions
    },
    limits: {
      maxFiles,
      maxFileChars,
      maxTotalChars
    },
    files,
    skippedFiles
  };
}

module.exports = {
  preparePullRequestDiff
};
