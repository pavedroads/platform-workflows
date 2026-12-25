# Spec Delta

## Purpose

A running test copy of a pull request, so that whoever reads the change can also try it. It holds code that nobody has read yet, so it gets nothing that could do harm.

## ADDED Requirements

### Requirement: A pull request gets a preview of its own

When the checks of a pull request pass, Pave SHALL start its image as a preview: the whole app, one copy of each component, beside development, with an address of its own that stands in the pull request. A new commit replaces it. When there is no room for one more, the pull request says so, and nothing else waits for it. A pull request from a copy of the repository SHALL get none, whoever sent it: GitHub lets such a run push no image.

#### Scenario: Owen's first change

- **GIVEN** Owen opened a pull request in refunds, and its checks passed
- **WHEN** Leila opens the address that stands in it
- **THEN** Leila tries the change before saying yes to it

#### Scenario: A change from another team

- **GIVEN** Chloe from Settlement can't write in refunds, and sends a pull request from a copy of it
- **WHEN** it has passed `app / check`
- **THEN** there is no image of it and no preview, and nothing of it is left for a later run

### Requirement: Its signature is good for a preview only

The image of a preview SHALL pass the same lock (`platform-workflows/base-lock`) and be signed with the number of its pull request, never as `main`. Whatever its run asks Pave for, it SHALL get this preview and nothing else (`platform-pave/github-link`).

#### Scenario: A branch asks for more

- **WHEN** somebody changes their branch so that its run asks Pave for staging
- **THEN** Pave does nothing in staging, and no cluster starts this image outside its preview

### Requirement: No secret, no partner

A preview SHALL have no secret, no way to a partner and no way to the internet. Its database, topic and files are its own and start empty. It may call the development copy of another app when both files agree.

#### Scenario: The sender wants to pay

- **WHEN** `sender` in a preview of refunds calls the card processor
- **THEN** the call is refused, and no money moves

### Requirement: Only our own people see it

A preview SHALL have no public door. Its address asks for the company sign-in, also when the app itself is public. The preview learns who is there, and never gets hold of their sign-in.

#### Scenario: No line in a team file

- **GIVEN** somebody signs in with a GitHub account that stands in no team file
- **WHEN** they open the address of a preview of merchant-app
- **THEN** they are turned away, and see nothing of the app

### Requirement: Gone at the merge or after 7 days

Pave SHALL take a preview away, with its data, when its pull request is merged or closed, and at the latest 7 days after its last commit. The next commit brings a new one. After a break Pave SHALL first compare the previews that run with the open pull requests.

#### Scenario: A change that waits

- **GIVEN** the last commit of Owen's pull request is eight days old
- **WHEN** Leila opens the address
- **THEN** the preview is gone, and the pull request says how to get a new one
