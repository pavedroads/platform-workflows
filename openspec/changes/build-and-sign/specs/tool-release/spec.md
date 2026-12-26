# Spec Delta

## Purpose

How the seven tools that others install are built and signed before the yes to a version: platform-cli, platform-archetypes, platform-workflows, platform-clusters, platform-agents, security-guardrails and security-scanning.

## ADDED Requirements

### Requirement: Signed before the yes, from the commit that was asked for

A merge SHALL only refresh the draft (`company-specs/release`). Pave starts the signed build when somebody asks for a version, and the yes comes after it, for exactly what was signed (`platform-cli/releases`). The build SHALL stop when `main` has moved on before it starts, and somebody asks again. It SHALL also stop when the tag of this version exists. It SHALL sign for these seven only, from `main`, and only when Pave, an owner, the tool's team or, for `platform-clusters`, Security started it.

#### Scenario: One more merge

- **GIVEN** Mateo asked for platform-archetypes v2.3.0
- **WHEN** a change by Elin is merged before the build starts
- **THEN** nothing is built, and the next ask has Elin's change in the list

### Requirement: Every file is signed before the version exists

The build SHALL have the same three jobs and the same lock as an app's (`platform-workflows/app-build`, `platform-workflows/base-lock`). It SHALL attach every file to the draft and sign each one, and only then ask Pave to make the version. When one is missing or was exchanged, the draft SHALL stay a draft.

#### Scenario: One file breaks

- **GIVEN** a new `pave` for Linux, macOS and Windows
- **WHEN** the file for Windows can't be built
- **THEN** no version comes out, and `pave release status platform-cli` says why

### Requirement: Without Pave it is signed, and gets no version

While Pave is down, somebody from the tool's team, for `platform-clusters` also from Security, SHALL be able to start the build by hand. It signs what is on `main`, and asks for no version. No cluster takes it without a permit (`security-guardrails/approval`).

#### Scenario: Pave can't start

- **GIVEN** Pave is down, and the change that mends it is on `main`
- **WHEN** Elin starts the build by hand
- **THEN** its image is signed, and `platform-clusters` can name it without a version

### Requirement: Whoever installs a file can check it

The page of each version SHALL show two lines that check a file: a short one, and a strict one for scripts, which SHALL take only what a published version of our build signed, from `main` of that tool.

#### Scenario: Owen installs pave

- **WHEN** Owen types `gh attestation verify pave-linux-x64.gz --owner pavedroads --signer-repo pavedroads/platform-workflows`
- **THEN** the answer says that our build made it, and in which repository

#### Scenario: Signed from a branch

- **GIVEN** a thief with a laptop of Platform signed a file from a branch of `platform-workflows`
- **WHEN** a script checks it with the strict line
- **THEN** it is refused

### Requirement: A bad version is replaced, never mended

What was published stays (`company-specs/release`), so a newer version mends it. Until then the one before SHALL work as it did.

#### Scenario: Back to the one before

- **GIVEN** v1.5.0 of the shared build breaks the checks of payouts
- **WHEN** Chloe writes v1.4.2 into its `ci.yml` again
- **THEN** payouts builds as before

### Requirement: The first version is made by hand

An owner of the organisation SHALL publish each tool's first version by hand, from `main`, built and signed as always. For `platform-workflows` nothing can sign yet, so Security compares it with `main`. Once Pave has brought out the next version of a tool, the rule `versions` goes on there (`company-org/github-settings`).

#### Scenario: The first pave

- **WHEN** an owner has published `platform-cli` v1.0.0 by hand
- **THEN** its files pass the same check as later ones
