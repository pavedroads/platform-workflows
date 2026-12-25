# A tool

`pave`, `golden-paths`, `workflows`, `clusters`, `guardrails`, `porthos` and `agents` are what others install. An app goes live with each merge, and a tool gets a version only after somebody said yes. That yes is for exact bytes, so the signed build comes before it, and nothing comes out until then.

## What a tool needs

`.github/workflows/ci.yml`:

```yaml
name: ci
on:
  pull_request:
  push: {branches: [main]}
  repository_dispatch: {types: [release]}      # Pave starts the signed build
  workflow_dispatch:                           # by hand, for a day without Pave
permissions: {}
jobs:
  tool:
    uses: pavedroads/workflows/.github/workflows/tool.yml@v1.0.0
    permissions:
      contents: write        # the draft release
      packages: write        # the images
      id-token: write        # the signature
      attestations: write    # the proof
      artifact-metadata: write
```

`tool.yaml`, beside it at the top of the repository, says what a version is made of:

```yaml
images: {pave: ., portal: portal}      # the name of each image, and the folder with its Dockerfile
files: [pave.tgz]                      # what `npm run build` leaves in release/
```

- An image gets the same [lock](lock.md) as an app's: the Dockerfile has the one shape, and takes everything from `build/` beside it. `npm run build` fills every `build/`.
- Each file is signed and stands on the page of the version. When one is missing, no version comes out.
- Without a `tool.yaml` the version is one file: the whole repository at this commit, packed. That is right for tools that others read by their tag.

`npm test` has to pass, and `npm run types` when there is one.

## What happens

| When | What |
|---|---|
| a pull request | `tool / check`: the check for every repository, then your tests and your build. `draft`, `build`, `sign` and `sign the files` are grey here, and that is right |
| a merge | the same, and the draft of the next version is refreshed. Nothing is signed. Merges are checked one after the other. When they come fast, only the newest waits and the ones between say "cancelled": its draft holds them all |
| `pave release promote <tool>` | Pave writes its run record into the draft, so a merge from now on begins the next one, and sends `release` with the version and the commit. Every image and file is signed, the files go to the draft, and the run asks for the version. If something was merged before the build starts, nothing is built, and the next ask has it in the list |
| then | Pave looks at every signature itself, Porthos looks at each image, and one approver of the tool's team, who did not ask, reads what comes out and agrees |
| after the yes | Pave looks once more, puts the tag on that commit and publishes that draft. Whoever uses the tool hears of it |
| by hand on `main` | everything is signed and stands at the draft, and nobody asks for a version |

## Without Pave

Somebody from the tool's team opens Actions, `ci`, "Run workflow", on `main`. For `clusters` an owner who belongs to Security may do it too, because a flaw can't wait for a team. The summary of the run shows each image with its digest, and `clusters` can name it without a version.

The first version of a tool is made this way too: an owner of the organisation starts the run, compares the draft with `main`, and publishes it with `gh release edit v1.0.0 --draft=false`.

## Is it ours?

The page of each version shows two ways to look. The short one is for people:

```bash
gh attestation verify pave.tgz --owner pavedroads --signer-repo pavedroads/workflows
```

The strict one is for scripts. It takes only what a published version of this build signed, from `main` of that tool, at exactly that commit.
