# Spec Delta

## Purpose

One build for every app, in three jobs, and one check for every repository.

## ADDED Requirements

### Requirement: Thirteen lines call one named version

An app's `ci.yml` SHALL call the build in 13 lines: when, which version, which rights. The build SHALL work for our apps only, on a pull request or a merge into `main`.

#### Scenario: Somebody else calls it

- **WHEN** a stranger's repository calls it
- **THEN** no job starts

### Requirement: Every repository gets the same check

`repository.yml` SHALL check every pull request of every repository, and every commit in a wiki. It SHALL fail on private things (`.github/front-door`), an action of others without its commit, a start that is not allowed (`company-org/github-settings`) and a broken `openspec` folder. A red check holds the merge up (`security-guardrails/approval`), also one of the repository's own in the same run.

#### Scenario: Nothing is built here

- **WHEN** Elin's pull request in `company-handbook` names an action by its version
- **THEN** the check fails, and shows the commit to write

### Requirement: A drawing fits its picture and its repository

`repository.yml` SHALL refuse a picture that was not made from the drawing beside it, a box that leads to a file that is gone, and a drawing that lacks something it promises to show: each component of `app.yaml`, each job of a workflow, each file of a folder. A drawing that lacks something of another repository gets a note, and so does a README without one.

#### Scenario: Somebody changes the drawing and forgets the picture

- **WHEN** Mateo changes a box in `docs/drawings/jobs.drawio`, and leaves `jobs.png` as it was
- **THEN** the check fails, names the picture and the box, and says how to export it again

#### Scenario: A component joins the app

- **WHEN** Leila adds the component `sender` to `app.yaml` of payments, and not to its drawing
- **THEN** the check fails, and says that `sender` is not on it

#### Scenario: Another repository has something new

- **WHEN** payments opens to one more app, and the drawing in the wiki of Checkout does not name it
- **THEN** the next check of that wiki leaves a note with the name, and stays green

### Requirement: The README opens with the jobs and their rights

The README SHALL open with a drawing of `app.yml`: each job on its own machine, what it may do, and what it hands to the next. It SHALL name every job of that file, and show the right to sign at the one job that has it.

#### Scenario: A fifth job

- **WHEN** Elin adds a job to `app.yml`, and the drawing does not name it
- **THEN** the check of that pull request fails, and names the job

### Requirement: Only the first job runs the team's code

The first job, `app / check`, SHALL compile, test, and hold `app.yaml` and the Dockerfile against the rules (`security-guardrails/rules`). For the four types (`platform-archetypes/component-types`) it alone runs the team's code. It MUST hold no secret and no right to write or sign. A pull request from a copy of the repository SHALL get this job only.

#### Scenario: A hacked package looks for keys

- **WHEN** a package in the tests of refunds looks for them
- **THEN** it finds no secret, and no right to push or sign

### Requirement: The second job builds and can't sign

The second job SHALL make the image with our builder, from the files of the first and a build file it writes itself, and list the parts. It MUST have no right to sign. Neither it nor the third SHALL read what an earlier run left.

#### Scenario: A planted file

- **WHEN** a branch left a changed library in GitHub's shared store
- **THEN** a build of refunds from `main` never sees it

### Requirement: The third job trusts neither of them

The third job SHALL run none of the team's code, and read the Dockerfile at this commit and the image in the registry itself. Only after `platform-workflows/base-lock` SHALL it sign the build record, and the parts list with the base in it (`company-specs/evidence`).

#### Scenario: The second job lies

- **WHEN** it hands over a strange image
- **THEN** the third finds layers that no line names, and signs nothing

### Requirement: One merge, one image, one draft

A merge SHALL give one image for all environments, and a run started again SHALL use the one signed for its commit. A run on `main` SHALL refresh the draft and its notes (`company-specs/release`), never back to an older commit. A draft that Pave froze (`platform-cli/releases`) it SHALL leave alone, and begin the next. Each run leaves its request for Pave (`platform-cli/github-link`).

#### Scenario: A broken run

- **WHEN** a run broke after the signature, and Leila restarts it
- **THEN** nothing is built, and the draft names the first image

### Requirement: What GitHub makes has the repository's name

An app keeps one name, and its repository has the type in front (`company-org/repositories`). The image, its signature and the lines on the page of a version SHALL carry the repository's name. The check SHALL ask for the app's own name in `app.yaml`, and refuse it in a repository that `company-org` calls otherwise.

#### Scenario: A new app

- **GIVEN** `company-org` holds `product-api-loyalty: merchants`
- **WHEN** its first change is merged, with `name: loyalty` in `app.yaml`
- **THEN** its image is `ghcr.io/pavedroads/product-api-loyalty`, and the draft's line that checks it names `pavedroads/product-api-loyalty`

#### Scenario: The wrong file

- **WHEN** `product-api-loyalty` calls `tool.yml`
- **THEN** `tool / check` says "Call app.yml here"

### Requirement: A new name of a repository stops nothing

When a repository gets another name, a build that runs, or is started again later, SHALL end as it would have. The change in `company-org` comes first, so the check SHALL know the app under both names. The third job SHALL compare GitHub's number of the repository, which never changes, and no name. A repository with another number MUST count as another one, also when it has the old name.

#### Scenario: A new name in the middle of a build

- **WHEN** the repository gets the name `product-api-payments` before the third job looks at the image
- **THEN** the image stays where it was pushed, and the draft names it there, with the name that its signature holds

#### Scenario: Started again under a new name

- **GIVEN** an image was signed while its repository had another name
- **WHEN** somebody starts that run again
- **THEN** nothing is built, and the draft names the first image

### Requirement: A new version waits for Security

Each version SHALL come from `main`, read by two others (`security-guardrails/approval`). Until Security has added it to `security-guardrails/build-versions.yaml`, a run that calls it SHALL fail, as one that calls a branch always does.

#### Scenario: Dependabot is early

- **WHEN** Dependabot moves refunds to v1.5.0
- **THEN** `app / check` says "v1.5.0 waits for Security"
