# Working rules for anyone (or any agent) pushing to this repo

## The live site
`index.html` on `main` is the live site at https://tntawym226-cmyk.github.io/tantawe-erp/.
Every push to `main` changes what customers see within a minute.

**Do not push to `main` directly.** Work on a branch, push the branch, and tell the
coordinator (the main agent) the commit hash and one line on what a customer would
notice. They decide when it goes to `main`. Other agents may have unreviewed or
in-flight work; a shared live site means one person owns the decision.

## Before every push: run `./stamp.sh`
GitHub Pages caches files for about ten minutes, so a fix pushed without stamping
looks broken to the first person who opens it, and often gets "fixed" twice.

`./stamp.sh` rewrites every `<script src="js/...">` and `<link href="assets/...">`
in `index.html` with a fresh build id. Run it, commit the result, then push.
New JS or CSS files must be added to `index.html` by hand; the stamp only versions
URLs that are already there.

## Never `git add -A` in this repo
A live session file (`_test_cloud.html`) was once committed that way and carried a
refresh token into a public repository. Add explicit paths. Keep session dumps, test
pages and keys out of the tree; `.gitignore` covers the known patterns but is not a
substitute for looking at `git status` before you commit.

## Secrets
The only key that belongs in the browser is the Supabase publishable key in
`js/app.js`. Anything else (service keys, Gemini keys, tokens, passwords) never goes
into the repo, a screenshot, or a chat message.

## The assistant
`js/guide.js` is the screen map the assistant answers "where do I do X" from.
It matches by tab id and by screen title, so renaming a tab does not break it, but a
new screen needs an entry in `GUIDE_DESC` or the assistant will only say the screen's
name. After adding screens, run the coverage check described in the file header.
