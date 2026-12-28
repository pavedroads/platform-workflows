# A tool

`platform-agents`, `platform-archetypes`, `platform-cli`, `platform-clusters`, `platform-workflows`, `security-guardrails` and `security-scanning` are what others install. Each merge into an app makes a new version, and a tool gets one only when somebody asks for it and somebody else says yes. That yes is for exact bytes, so the signed build comes before it, and nothing comes out until then.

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
    uses: pavedroads/platform-workflows/.github/workflows/tool.yml@v1.4.1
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
files: [pave-linux-x64.gz]             # what `npm run build` leaves in release/
```

- An image gets the same [lock](lock.md) as an app's: the Dockerfile has the one shape, and takes everything from `build/` beside it. `npm run build` fills every `build/`.
- The name of an image does not begin with `product-`. So begins the repository of an app, and an app's image has that name.
- Each file is signed and stands on the page of the version. When one is missing, no version comes out.
- Without a `tool.yaml` the version is one file: the whole repository at this commit, packed. That is right for tools that others read by their tag.

`npm test` has to pass, and `npm run types` when there is one.

## What happens

So far no version of a tool has come out through Pave. This is how it goes:

| When | What |
|---|---|
| a pull request | `tool / check`: the check for every repository, then your tests and your build. `draft`, `build`, `sign` and `sign the files` are grey here, and that is right |
| a merge | the same, and the draft of the next version is refreshed. Nothing is signed. Merges are checked one after the other. When they come fast, only the newest waits and the ones between say "cancelled": its draft holds them all |
| `pave release promote <tool>` | Pave writes its run record into the draft, so a merge from now on begins the next one, and sends `release` with the version and the commit. Every image and file is signed, the files go to the draft, and the run asks for the version. If something was merged before the build starts, nothing is built, and the next ask has it in the list |
| then | Pave looks at every signature itself, our scanner looks at each image, and one approver of the tool's team, who did not ask, reads what comes out and agrees |
| after the yes | Pave looks once more, puts the tag on that commit and publishes that draft. Whoever uses the tool hears of it |
| by hand on `main` | everything is signed and stands at the draft, and nobody asks for a version |

## A version is bad

What came out stays: a tag never moves, and nobody can take a version away from whoever uses it. So:

1. Whoever uses it names the version before again, for example v1.0.0 in `.github/workflows/ci.yml`. It works as it did.
2. The team mends it on `main` and asks for the next version. Dependabot tells everybody.

`pave release rollback` is for apps. For a tool it says these two things.

## Without Pave

Somebody from the tool's team opens Actions, `ci`, "Run workflow", on `main`. For `platform-clusters` an owner who belongs to Security may do it too, because a flaw can't wait for a team. The summary of the run shows each image with its digest, and `platform-clusters` can name it without a version.

An owner of the organisation made the first version of each tool this way, and makes the next ones too until Pave has brought out a version of that tool. The draft and its files have to come from the same commit, so:

1. Start the run on the newest `main`, and merge nothing until the version is out. A merge in between makes a new draft without the files. The files of `platform-cli` carry their version, and "Run workflow" does not know it. So start that one like this, with the version that the draft has:

   ```bash
   gh api repos/pavedroads/platform-cli/dispatches -f event_type=release -f 'client_payload[version]=v1.0.1'
   ```

2. Open the draft. It has to show "Is it ours?" with two lines, and its last line names the newest commit of `main`. Download the file, and run both lines. Both have to say yes.
3. `gh release edit <version> --draft=false`

Is one of the two lines missing, or does one say no? Then start the run again.

## Is it ours?

The page of each version shows two ways to look. The short one is for people:

```bash
gh attestation verify pave-linux-x64.gz --owner pavedroads --signer-repo pavedroads/platform-workflows
```

It answers that our build made this file, and in which repository. `gh` has to be signed in, with any account. The strict one is for scripts. It takes only what a published version of this build signed, from `main` of that tool, at exactly that commit.
