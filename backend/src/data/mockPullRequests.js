const pullRequests = [
  {
    id: 101,
    number: 12,
    title: "Add user login validation",
    state: "open",
    author: "demo-user",
    repository: "demo-org/demo-app",
    createdAt: "2026-10-15T10:00:00Z",
    updatedAt: "2026-10-16T08:00:00Z",
    changedFiles: 2,
    additions: 25,
    deletions: 5,
    files: [
      {
        filename: "src/auth.js",
        status: "modified",
        additions: 20,
        deletions: 3
      },
      {
        filename: "tests/auth.test.js",
        status: "added",
        additions: 5,
        deletions: 2
      }
    ]
  },
  {
    id: 102,
    number: 13,
    title: "Update dashboard styles",
    state: "open",
    author: "demo-contributor",
    repository: "demo-org/demo-app",
    createdAt: "2026-10-16T07:00:00Z",
    updatedAt: "2026-10-16T09:00:00Z",
    changedFiles: 1,
    additions: 12,
    deletions: 4,
    files: [
      {
        filename: "src/styles.css",
        status: "modified",
        additions: 12,
        deletions: 4
      }
    ]
  }
];

module.exports = pullRequests;