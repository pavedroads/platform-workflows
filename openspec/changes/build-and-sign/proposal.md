# Proposal

## Why

Our clusters start an app only when we built it ourselves, so one place builds and signs. If each team did that on its own, one stolen laptop or one strange base image could bring something bad in under our name. One shared build does it for every app, and a team calls it with 13 lines.

## What Changes

- One shared build for all apps: check, build once, sign. Three jobs, and only the last can sign
- The lock of rule SEC-10 in that last job: no signature on a base that we did not approve
- One check for every repository, also where nothing is built: nothing private, nothing that a stranger could misuse, and no merge while it is red
- A running test copy of a pull request, gone at the merge or after 7 days
- A build for the tools that others install: every file is signed before a version exists
- The draft of the next version is always ready
- Nobody has a key or token here that lasts

## Capabilities

### New Capabilities

- `app-build`: the 13 lines, the three jobs, one image, the draft, the request to Pave, new versions, and the check for every repository
- `base-lock`: rule SEC-10 in the job that signs: which base, what lies above it, which user
- `previews`: a test copy of a pull request, without secrets, partners or a public door
- `tool-release`: a tool built after its yes, its first version, and how to check what you install

### Modified Capabilities

None. This is the first change.

## Impact

- Owner: Platform. A change here, also a robot's, needs two other readers, one from Security.
- Leans on `platform-images/copies` for the bases, `security-guardrails/rules` for accepted versions and blocked images, `company-specs/evidence` and `company-specs/release`.
- Used by every app (`platform-archetypes/starter-code`), by every other repository for its check, by `platform-cli/releases`, `platform-cli/github-link`, and by `platform-clusters/last-check`, which accepts both builds, for apps and tools.
- If this repository is broken, nothing new is built anywhere. What runs goes on.
