# PRPilot

PRPilot is a GitHub pull request review project. The current project includes a
Node.js backend API; a frontend is not implemented yet.

## Run from a project ZIP

1. Download and extract the **full project ZIP**. Open the extracted project
   folder in VS Code (or open a terminal in that folder).
2. Make sure the folder contains `package.json`, `package-lock.json`, and the
   `backend/` directory. Do not use `backend.zip` by itself: it contains only
   backend source files and is not a complete runnable project.
3. Install [Node.js 18 or later](https://nodejs.org/), if it is not already
   installed.
4. In a terminal opened at the extracted project folder, install dependencies:

   ```sh
   npm install
   ```

5. Start the backend:

   ```sh
   npm run dev
   ```

   To start it without the development watcher, use `npm start`.

6. Open <http://localhost:5000/api/health>. A healthy server responds with
   `"status": "healthy"`.

The server uses port `5000` by default. Set `PORT` in the environment to use a
different port.

## Optional GitHub configuration

The server can run without GitHub credentials. To create your local
configuration, copy the example file:

```powershell
Copy-Item backend/.env.example backend/.env
```

Then edit `backend/.env`:

- `PORT` defaults to `5000`.
- `GITHUB_TOKEN` is optional; set your GitHub personal access token to
  authenticate GitHub API requests and raise API rate limits.
- `GITHUB_WEBHOOK_SECRET` is needed only for webhook signature verification and
  `node scripts/testWebhook.js`. Use the same secret when configuring the
  webhook in GitHub. For a random local secret, run
  `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
  from the project root and copy its output into `backend/.env`.

Keep real credentials private: never commit them or include `.env` files in a
ZIP shared with others. The `.env.example` file contains no real credentials;
each person should create their own local `backend/.env` from it.

## Notes

- Run `npm install` from the project root, not from `backend/`.
- `node_modules/` is not included in the ZIP; npm recreates it during
  installation.
- The backend provides a health check, mock pull request endpoints, and GitHub
  API and webhook routes. There is no frontend yet.
