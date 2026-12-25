# workflows

One shared build: checks, builds once, signs, and leaves the release to Pave.

Three files that every other repository calls by its version. Nobody has a key or a token here that lasts. Our clusters start only what these files signed, and the copies that [`images`](https://github.com/pavedroads/images) signed.

| File | For whom | What it does |
|---|---|---|
| `app.yml` | every app | checks and tests a change, makes one image from the merge, signs it, and keeps the draft of the next version ready |
| `tool.yml` | our seven tools | the same for programs that others install, but signed only when somebody asks for a version. See [a tool](docs/tool.md) |
| `repository.yml` | everything else | nothing private in public, no workflow that a stranger could misuse, links that lead somewhere. The other two call it first |

## An app in 13 lines

`.github/workflows/ci.yml` of an app. Everything else is ours:

```yaml
name: ci
on:
  pull_request:
  push: {branches: [main]}
jobs:
  app:
    uses: pavedroads/workflows/.github/workflows/app.yml@v1.0.1
    permissions:
      contents: write        # the draft release
      packages: write        # the image
      id-token: write        # the signature
      attestations: write    # the proof
      artifact-metadata: write
```

The app needs a `package.json` with `test` and `build`, or a `pom.xml`. What goes into the image lies in `build/` afterwards, and the Dockerfile has [one exact shape](docs/lock.md).

| When | What |
|---|---|
| a pull request | `app / repository / check` looks for private things and broken files, `app / check` runs your tests and your build, `app / build` makes an image, and `app / sign` signs it. Pave starts it as a test copy of this change |
| a merge | the same four. The image is signed as one from `main`, goes to development and then to staging, and the draft of the next version stands on the page "Releases" |
| the way to production | nothing is built again. Somebody asks with `pave release promote`, somebody else says yes, and that same image goes live |

It takes about three minutes, and longer when all our machines at GitHub are busy. Something is red? Open the job with the red cross, and read its last lines. `app / check` is the one that counts: it is red too when the first one said no.

Three jobs on three machines do not trust each other. The first runs the team's code and may do nothing. The second makes the image from a build file that we write ourselves, and can't sign. The third runs nothing of the team, looks at the finished image in the registry, and only then signs.

## Try it in five minutes

With Node 26:

```bash
git clone https://github.com/pavedroads/workflows && cd workflows && npm ci --ignore-scripts
npm test                          # images that are not ours come to the lock in every way we know, and none passes
node check/check.ts ../refunds    # what the check says about a repository on your computer
```

Is an image really ours? This says that our build made it, from `main` of that app. `gh` has to be signed in, with any account:

```bash
gh attestation verify oci://ghcr.io/pavedroads/refunds@sha256:<digest> --repo pavedroads/refunds --signer-repo pavedroads/workflows --source-ref refs/heads/main
```

Never leave `main` out: the test copy of a pull request carries our signature too, and maybe nobody has read that change yet. The page of each version has the line ready to copy, with its image and its commit. For a file of a tool: [Is it ours?](docs/tool.md#is-it-ours)

With `--format json --jq '.[].verificationResult.signature.certificate.sourceRepositoryDigest'` behind it, the same line prints the commit it was built from.

## When it says no

[The check](docs/check.md), for every repository. [The lock](docs/lock.md), for an image. Each no says where, why and what to do now.

## How it is released

A change needs two other readers, one of them from Security: whoever changes this repository changes what "built by us" means. A new version counts once Security has added it to [build-versions.yaml](https://github.com/pavedroads/guardrails/blob/main/build-versions.yaml), and Dependabot opens a pull request with it in every repository that has a `.github/dependabot.yml`. Pave puts that file there, from [`org`](https://github.com/pavedroads/org/blob/main/settings/dependabot.yml). Nobody has to wait for it: whoever looks after a repository may write the new version into `ci.yml` at once. A version is never moved, so going back means writing the one before into `ci.yml`.

## Where the rest is written

[Why and what](openspec/changes/build-and-sign/proposal.md), [how](openspec/changes/build-and-sign/design.md), [what is done and what is not](openspec/changes/build-and-sign/tasks.md). The spec was written first, and it is what we build against.

This repository belongs to Platform. It is one of several that make up [Paved Roads](https://github.com/pavedroads), a small and complete example of a developer platform. Licence: [MIT](LICENSE).
