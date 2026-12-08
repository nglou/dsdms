# DSDMS

Diesel Sales and Distribution Management System. Angular front end, Spring Boot REST API, PostgreSQL, deployed as Docker images.

**Start here:** `docs/STATUS.md` — current phase, what's next, and how to pick up the work.

- Design (approved): `docs/design/` — index and decision log in `docs/design/README.md`
- Open questions for the business: `docs/design/08-business-questions.md`
- Implementation plans: `docs/superpowers/plans/`

Rules:
- Keep `docs/STATUS.md` current when a phase changes state.
- Open business questions never block work: use the stated default; add new questions to `08-business-questions.md` with a default.
- Record design changes in the relevant design file and in the decision log.
- Models: planning and design (milestone plans, design changes) and the final whole-branch review run on Opus; implementer and per-task reviewer subagents run on Sonnet. Set `model` explicitly on every subagent dispatch, and give subagents clear briefs.
- Every implementer brief carries this shell rule: never run `python`/`python3` with an empty or placeholder heredoc (`python - <<'EOF'` followed directly by `EOF`). On Windows that opens the interactive prompt, which hangs and leaves a stuck background shell. Write the script to a file in the scratchpad and run `python -I <file>`, or use `sed`/Edit for simple edits. Keep temporary logs in the scratchpad, never outside the repo.
- Commit as `nglou <48078676+nglou@users.noreply.github.com>` (repo-local git config); never under the machine's global (work) identity. Push to `origin` (GitHub `nglou/dsdms` via the `github-personal` SSH alias).
