# DSDMS — Project Status

_Last updated: 2026-11-27_

## Where things stand

| Phase | State | Location |
|---|---|---|
| Design (all milestones) | ✅ Approved 2026-11-26 | `docs/design/` (start at `docs/design/README.md`) |
| Business questions | ⏳ 17 total; Q-15 answered; Q-01, Q-14 partly answered; rest open | `docs/design/08-business-questions.md` |
| M0 Foundation plan | ✅ Choices confirmed 2026-11-26 | `docs/superpowers/plans/2026-11-26-m0-foundation.md` | `docs/superpowers/plans/2026-11-26-m0-foundation.md` |
| M0 build | ⏸ Paused after Task 6 of 11 (backend done; frontend, Docker, upgrade test remain) | branch `m0-foundation`; progress ledger `.superpowers/sdd/2026-11-26-m0-foundation/progress.md` (local, git-ignored) |
| M1–M4 plans | ⛔ Not written | written one milestone at a time, after the previous one is built |
| Code / git repo | ✅ git repo; `main` = docs, `m0-foundation` = M0 work | — |

## Key decisions so far

- Milestone approach A: M0 Foundation → M1 Taking orders + price + inventory (incl. bare "Mark delivered") → M2 Delivery board → M3 Payments (with cutover date) → M4 Dashboard/reports. See `docs/design/07-milestones.md`.
- Full decision log D1–D19: `docs/design/README.md` §7.
- M0 plan choices confirmed by user 2026-11-26: Java 25, Spring Boot 4.1.x, Angular 22.x, Node 24, PostgreSQL 18 (D23); base package `com.dsdms`; password min 8 + common-password block; 2 h inactivity logout (D24).
- Time zone: Philippines, `Asia/Manila` (D20, user, 2026-11-26). Q-01 otherwise still open (currency, decimals).
- Hosting (D21, user, 2026-11-26): office server, OS Linux or Windows not yet decided (Q-17), so install must work on both; remote access via VPN (Tailscale or similar), mainly Management. M0 plan updated (`.gitattributes`, `.ps1` scripts, in-container dumps).
- Backups (D22, user accepted default, 2026-11-26): nightly 01:00 dump to `./backups`, kept 30 days, business copies off-site.

## Next steps

1. ~~Review the M0 plan~~ done 2026-11-26.
2. **User:** choose how to execute it:
   - *Subagent-driven* (recommended for M0): fresh agent per task + reviewer per task, then whole-branch review. Skill: `superpowers:subagent-driven-development`.
   - *Native*: one session implements all tasks, one review at the end. Skill: `superpowers:executing-plans`.
3. **User → business:** take the question batches in `docs/design/08-business-questions.md` to the business. Answers needed first:
   - Before M0 release: Q-17 (server OS / Docker Desktop licence if Windows)
   - Before M1: Batch A (Q-01, Q-02, Q-03, Q-07, Q-08), Q-11, Q-12
   - Record answers in that file, then update the affected design files and the decision log.
4. **After M0 is built and released (`v0.1.0`):** write the M1 plan with `superpowers:writing-plans`, from `docs/design/` plus any business answers received.

## Notes for an agent picking this up

- Read in this order: this file → `docs/design/README.md` → the design file(s) for the milestone at hand → the milestone's plan.
- Don't block on open business questions. Each has a stated default; build to the default and keep the code easy to change there.
- New questions for the business go into `08-business-questions.md` in the right batch, with a default. Don't scatter them in other files.
- Design changes go into the relevant `docs/design/*.md` file and the decision log in `docs/design/README.md` (next number: D25).
- Update this file whenever a phase changes state.
