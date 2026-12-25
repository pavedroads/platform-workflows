# Spec Delta

## Purpose

Rule SEC-10, checked in the one job that can sign. No signature for an image on a strange base, or with something in it that its Dockerfile does not name.

## ADDED Requirements

### Requirement: The Dockerfile has one exact shape

For the four types (`platform-golden-paths/component-types`) the whole file SHALL have one shape: one `FROM` with a base of ours, by tag and digest, lines that copy from `build/` to `/app/`, and one `ENTRYPOINT`. Anything else is refused, even a comment. The answer SHALL name the line, the rule and the base to use.

#### Scenario: Owen takes a base from the web

- **WHEN** Owen writes a Java image from the web into the `FROM` of refunds
- **THEN** `app / check` fails and names line 1, SEC-10, and today's `java-25` with its digest

#### Scenario: Twenty-seven ways to cheat

- **WHEN** the check reads the 27 bad Dockerfiles of our trial
- **THEN** all 27 are refused, and both starter files pass

### Requirement: First our signature on the base

The job SHALL first check our signature on exactly this name and digest (`platform-images/copies`), made on `main` of `platform-images` by a workflow that changes only with Security's yes (`security-guardrails/approval`). The name SHALL be on today's list as a base, and not past its end (`platform-images/end-of-life`). An older copy may pass, unless `security-guardrails/blocked.yaml` names it.

#### Scenario: A strange base under our name

- **GIVEN** a thief pushed a strange image as `images/java-25:2026.12.25`
- **WHEN** refunds is built on it
- **THEN** nothing is signed

### Requirement: The base below, the named lines above

The job SHALL read the finished image in the registry, for each kind of machine. At the bottom SHALL lie every layer of the base that the Dockerfile names at this commit, in order, packed and unpacked. Above it there SHALL be exactly one layer for each `COPY` line.

#### Scenario: Twenty-eight strange images

- **WHEN** the 28 strange images of our trial come to the lock as refunds
- **THEN** none is signed

#### Scenario: One layer too many

- **WHEN** the file of refunds has one `COPY` line, and its image two layers above `java-25`
- **THEN** nothing is signed, and the answer gives both numbers

### Requirement: The image starts as its file says

The image SHALL start as user 65532. For the four types it SHALL start with the command in its `ENTRYPOINT` line, and with no setting that its base does not have.

#### Scenario: The same layers, but root

- **WHEN** refunds has the right layers and starts as root
- **THEN** nothing is signed, and the answer names that user

### Requirement: Custom builds from our list only

For type `custom` the file and the number of layers are free. The build SHALL fetch images from our list only, and every image in the builder's own record SHALL be on it. The other checks stay.

#### Scenario: An old program brings a strange tool

- **WHEN** a `custom` Dockerfile copies a program out of an image from the web
- **THEN** the build stops, names that image, and says how to ask for it

### Requirement: No match, no signature

When a check fails or can't be made, the job SHALL sign nothing and ask Pave for nothing. An exception (`security-guardrails/exceptions`) SHALL only add one image, by digest, for one app, until its last day.

#### Scenario: The registry does not answer

- **WHEN** the lock can't read the base
- **THEN** nothing is signed, and the run can be started again
