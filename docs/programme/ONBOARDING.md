# Onboarding plan: interns and college teams

This plan onboards two groups to the Cognium AI-Native Engineering Programme:

- **Interns** work on the Cognium open-source projects themselves.
- **College users** are teams of 3 to 4 students who build one app spec-first
  over 2 to 3 weeks, using the Cognium Autonomous Loop.

Both groups use the same tools and the same rule: a task is done only when a
passing test names each spec id it covers.

> **Status: draft.** The session dates below are placeholders. Fill them in once
> the college confirms its start date, faculty coordinator and IT contact.

## 1. Repositories

### What every participant uses

| Repository | What it is | Who uses it |
| --- | --- | --- |
| [cogniumhq/loop-demos](https://github.com/cogniumhq/loop-demos) | The Specathon starter (`specathon/starter`), `new-team.sh`, organiser scripts, demo 08 (a whole team, recorded) | Every team; organisers |
| [cogniumhq/specifica](https://github.com/cogniumhq/specifica) | The `.specifica/` format and `@specifica/format` | Everyone reads the format; interns contribute |
| [playground.specifica.org](https://playground.specifica.org) ([cogniumhq/specifica-app](https://github.com/cogniumhq/specifica-app)) | Write and shape the spec, then export `.specifica/` | Spec owners |
| [specifica.org](https://specifica.org) ([cogniumhq/specifica-web](https://github.com/cogniumhq/specifica-web)) | The format reference site | Reading |
| [cogniumhq/sharedcontext](https://github.com/cogniumhq/sharedcontext) | The team server: claims, ownership, signed records | Builders (through `tools/sc.mjs`); IT runs the server |
| [cogniumhq/skillsregistry](https://github.com/cogniumhq/skillsregistry) | Reusable skills for coding agents, MCP at `https://api.skillsregistry.net/mcp` | Each builder's agent |
| [cogniumhq/cognium-dev](https://github.com/cogniumhq/cognium-dev) | The Cognium Engine: `cognium scan`, the GitHub Action, Discussions | Gate owner; CI |
| [cogniumhq/cognium-mcp](https://github.com/cogniumhq/cognium-mcp) | The Cognium MCP server | Optional |

### Where to report a defect

Report in the repository where the problem lives, using the **Specathon report**
form where it exists (otherwise start the title with `[specathon]`):

| Problem | Repository |
| --- | --- |
| Spec format, `@specifica/format` | specifica |
| The playground | specifica-app |
| Team server, claims, signing | sharedcontext |
| Skill search and answers | skillsregistry |
| `cognium scan`, false positives, the Action | cognium-dev |
| The starter, `sc.mjs`, scripts and docs | loop-demos |

Security problems never go in a public issue: email dev@cognium.net.

## 2. Before day 1

### College (faculty coordinator and IT contact)

- [ ] Register teams of 3 to 4 and name a spec owner, builders and a gate owner in each.
- [ ] Every student has a GitHub account, a laptop or lab machine, Node 22.5 or newer and git.
- [ ] Every student has a coding agent that can read files and run commands.
- [ ] A model for the agents and the playground: college GPU endpoint (over https,
      with CORS allowing `https://playground.specifica.org`) or a free OpenRouter
      model. No paid Cognium account is needed.
- [ ] One campus machine for the team servers, with `cargo install --locked sharedcontext`,
      curl, openssl and python3. IT starts one server per team with
      `specathon/organizer/team-server.sh` and confirms the address students will use.
- [ ] Network: GitHub, npm, `api.skillsregistry.net` and the model endpoint reachable from the lab.

### Interns

- [ ] GitHub account added to the cogniumhq repositories they will work in.
- [ ] Read CONTRIBUTING.md in specifica and the Specathon README in loop-demos.
- [ ] Run `specathon/run-team-sample.sh /tmp/team-sample` (about 30 seconds) and read
      the transcript it writes.

## 3. Onboarding steps

### College teams

| Step | Who | What to run or do |
| --- | --- | --- |
| 1. Make the team repository | One student | `git clone https://github.com/cogniumhq/loop-demos`, then `loop-demos/specathon/new-team.sh <team-app>` |
| 2. Check the tools | Everyone | `npm i -g cognium@5 && cognium doctor`: every line says ok |
| 3. Make keys | Everyone | `node tools/sc.mjs keygen student-<role>` and `keygen agent-<role>`; send only the public keys to the organiser |
| 4. Join the team server | Organiser, then everyone | Organiser runs `register-team.sh`; students `export SC_URL=<address>` |
| 5. Brief the agent | Everyone | Give the agent `SKILL.md` before it writes any code |
| 6. Approve the spec | Spec owner | Write it at playground.specifica.org, export `.specifica/`, run `npm run trace` |
| 7. Turn tasks into issues | Spec owner | `node tools/sc.mjs import .specifica/mvp/tasks.md --as student-spec` |
| 8. Claim and build | Builders | `node tools/sc.mjs claim-next --as agent-<role>`; one commit per task; tests named by spec id; `sc.mjs note` |
| 9. Check the change | CI, gate owner | `npm test`, `npm run trace` (100%), `cognium scan . --severity high` |
| 10. Show the work | Everyone | Fill `team.json`, run `npm run -s showcase` |

Never commit `keys/` or a `.env` file.

### Interns

1. Pick one repository from section 1 and read its CLAUDE.md or CONTRIBUTING.md.
2. Run its build and tests locally and note what fails.
3. Take a `good first issue` or a `[specathon]` report, or reproduce one yourself.
4. One small pull request per change, linked to its issue, with the commands you
   ran and their output under Verification.
5. Shadow one college session as a mentor once your first pull request merges.

## 4. Training material

| Material | Where | When |
| --- | --- | --- |
| Programme overview (stages, evaluation) | The college proposal | Before kickoff |
| Specathon README: loop steps, roles, give back | `loop-demos/specathon/README.md` | Session 1 |
| The Specifica format | [specifica.org](https://specifica.org) and `.specifica/` in this repo | Session 2 |
| Agent brief | `starter/SKILL.md` | Session 2 |
| A whole team, recorded | `loop-demos/demos/08-team-labloan` | Session 3 |
| Loop demos 01 to 07: one change through the loop | `loop-demos/demos/` | Session 3 |
| Self-hosted models: https and CORS | specifica-app README | IT, before kickoff |
| Engine and scan results, exceptions | [cognium.dev](https://cognium.dev) | Session 5 |
| Student guide (full) | Handed out by the organiser | Kickoff |

## 5. Session dates

A 3-week plan. Dates are placeholders until the college confirms the start date
(`D` = day 1, a Monday).

| # | Date | Session | Length | Outcome |
| --- | --- | --- | --- | --- |
| 0 | D − 7 (TBC) | IT and faculty setup check | 1 h | Team servers up, model endpoint tested, accounts ready |
| 1 | D (TBC) | Kickoff: the loop, roles, team repos | 2 h | Every team repo made, `cognium doctor` all ok, keys registered |
| 2 | D + 1 (TBC) | Ideation and spec writing in the playground | 3 h | Draft spec with requirements and edge cases |
| 3 | D + 3 (TBC) | Spec review, tasks, agents and skills | 2 h | Spec approved, tasks imported as issues |
| — | D + 4 (TBC) | Weekly check-in 1 | 30 min per team | First tasks claimed |
| 4 | D + 7 (TBC) | Build clinic: claims, tests by spec id, CI | 2 h | First tasks closed on CI evidence |
| — | D + 11 (TBC) | Weekly check-in 2 | 30 min per team | Trace above 60% |
| 5 | D + 14 (TBC) | Testing, security scan and exceptions | 2 h | Trace 100%, scan clean or justified |
| 6 | D + 16 (TBC) | Peer smoke testing and showcase | 2 h | `SHOWCASE.md` and demo ready |
| 7 | D + 18 (TBC) | Final demos and judging | Half day | Submissions in, results announced |

For a 2-week run, merge sessions 2 and 3 and sessions 5 and 6.

## 6. Done means

Each team submits its repository with:

- `.specifica/` with an approved spec, design and tasks
- 100% spec trace and passing requirement-linked tests in CI
- a clean `cognium scan . --severity high`, or each exception justified
- every task closed on CI evidence
- `SHOWCASE.md`, the demo, and any issues or pull requests opened upstream listed under `contributions` in `team.json`

## Contact

Organisers and colleges: dev@cognium.net.
