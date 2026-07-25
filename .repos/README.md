# Local Reference Repositories

This directory is only for local checkouts of external repositories that are
useful as implementation or architecture references.

Everything under `.repos/` is ignored except this README. Clone source here when
local search, source inspection, or comparison is more useful than browsing the
upstream repository.

Do not use `.repos/` for harness-specific experiments, one-off scripts, generated
reports, package API trials, or disposable applications. Put that work under
`.experiments/` instead. Promote only durable decisions, documentation, tests,
or code into tracked repository paths.

Example:

```bash
git clone https://github.com/vercel/next-forge.git .repos/next-forge
git clone https://github.com/withastro/flue.git .repos/flue
git clone https://github.com/vercel/ai.git .repos/ai-sdk
git clone https://github.com/earendil-works/pi.git .repos/pi
```
