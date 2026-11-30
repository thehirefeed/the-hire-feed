# The Hire Feed

A static public jobs board with a password-protected admin page. Job records are stored in `data/jobs.json` in your GitHub repository. Vercel serverless API updates that file using a GitHub token. No database is used.

## Before deployment
1. Create a **private or public** GitHub repository and upload all project files.
2. Create a GitHub fine-grained personal access token. Give it access to this repository only, with **Contents: Read and write** permission.
3. Import the repository into Vercel.
4. In Vercel → Project → Settings → Environment Variables, add:
   - `GITHUB_TOKEN` = your GitHub token
   - `GITHUB_OWNER` = your GitHub username or organization
   - `GITHUB_REPO` = repository name
   - `GITHUB_BRANCH` = `main` (or your actual branch)
   - `JOBS_FILE_PATH` = `data/jobs.json`
   - `ADMIN_KEY` = a long, private password you create
5. Redeploy after adding environment variables.
6. Open `https://YOUR-PROJECT.vercel.app/admin` and enter your `ADMIN_KEY`.

## Important security notes
- Never put the GitHub token or admin key in `app.js`, `admin.js`, HTML, or any public file.
- Do not share the GitHub token. Use a fine-grained token limited to this repository.
- If the token is exposed, revoke it and create a new one.
- Use a strong, unique admin key. Anyone with it can publish, edit and delete jobs.
- The admin key is kept in browser session storage only until that tab/session ends.
- Free hosting and GitHub token limits/terms can change; this setup is intended to use free tiers but is not a guarantee of unlimited free service.

## Local preview
The public page and admin API need a Vercel-compatible serverless runtime. Easiest test is to deploy to Vercel after configuring the environment variables. Static files can be previewed locally, but admin save operations will not work without the API and GitHub configuration.
