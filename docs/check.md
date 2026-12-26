# When the check says no

Every repository gets this check, on each pull request and on each commit in `main`. It reads the files, the commits and what they say. It runs nothing of yours.

It says where the trouble is, and never repeats what it found. Where the check `approval` has to be green, nobody can merge while this one is red. In a team's wiki, where nobody has to ask, it can only tell you afterwards.

## Private

An address of a private network, the name of a machine, a personal e-mail address or a key stands in a file, in a commit, or in the words of a commit.

**Everybody could read it from the moment it was pushed.** Taking it out does not make it secret again. So:

1. A key or a token: change it now, where it came from. Then take it out here.
2. An address or a name of a machine: take it out, and write a name in its place, such as "the machine of the demo".
3. An e-mail address: take it out. In an example write one that ends with `.example`.

The check also looks at each commit of a pull request. When only an old commit holds the private thing, make the branch again without it: `git rebase -i main`, or a new branch with the same files in one commit.

These pass: the networks of the demo (`198.18.0.0/15`, `10.213.7.0/24` and those inside its clusters), whole ranges such as `10.0.0.0/8`, `127.0.0.1`, the invented people at `pavedroads.dev` or `.example`, and GitHub's own addresses.

It finds what has a known shape. It can't see a password that looks like a word, or the short name of a machine, one without a dot. Look for those yourself. If something harmless is refused, open an issue in [`platform-workflows`](https://github.com/pavedroads/platform-workflows/issues): we mend the check, and nobody goes around it.

## Who wrote it

Each commit carries an e-mail address, and everybody can read it. GitHub has one for you that leads to no mailbox:

1. Switch on "Keep my email addresses private" at <https://github.com/settings/emails>. The page shows your address there.
2. `git config --global user.email "<that address>"`
3. Make the commits of this branch again: `git rebase main --exec "git commit --amend --no-edit --reset-author"`, then `git push --force-with-lease`.

## Workflows

A workflow is a program with rights, so a stranger must not be able to start or change it.

| The check says | What to do |
|---|---|
| An action by its version | Write the line that the check shows. It names the commit. |
| A commit that is not this version | Somebody may have given you a commit from their own copy. Take the line that the check shows. |
| An action of strangers | Only actions of GitHub and our own run here. Write the commands yourself. |
| A start that is not allowed | `push`, `pull_request`, `schedule`, `workflow_dispatch`, `repository_dispatch` and `workflow_call` may start something. A comment or an issue may not. |
| Somebody's words inside a script | Hand them over: `env: {NAME: "${{ github.head_ref }}"}`, and in the script `"$NAME"`. |
| The token stays in the folder | `with: {persist-credentials: false}` at `actions/checkout`. |
| Rights that nobody chose, Too many rights | `permissions: {}` at the top, and in each job only what it needs. |
| Something stands beside our check | The job that calls `app.yml`, `tool.yml` or `repository.yml` holds only `uses`, `permissions` and `name`. With an `if` it could be skipped, and GitHub shows a skipped check as passed. |
| A job without an end | `timeout-minutes` in each job. |
| A machine of our own | Take one of GitHub's machines. |

## Our own packages

A package whose name begins with `@pavedroads/` comes from its own repository, at a commit of `main` there: `@pavedroads/specs` from `company-specs`, and `@pavedroads/agents` from `platform-agents`, because a package has neither `company-` nor a team in front of its name. So its line is `"@pavedroads/agents": "github:pavedroads/platform-agents#<commit>"`. The check looks at `package.json` and at the lock file. GitHub also hands out the commits of a stranger's copy under our name, and nobody of ours has read those.

What to do: take a commit from the list that the message names, and run `npm install`, so that the lock file follows.

## Links

A link leads to a file or a part of a page that is not here. Links to other sites are not looked at.

## Drawings

A drawing lies in `docs/drawings/` as two files: `jobs.drawio` is the source, and `jobs.png` is the picture that the README shows. draw.io puts a copy of the source into the picture, so this check compares the two without draw.io. It also looks whether the drawing is still true. How to change one: [Change a drawing](https://pavedroads.github.io/company-handbook/do/change-a-drawing/).

| The check says | What to do |
|---|---|
| The picture is not the one of its drawing | The source changed, and the picture did not. Export it again over the old one. |
| A picture that does not know its drawing | It was exported without the copy inside. Export it again, with "Include a copy of my diagram". |
| A drawing leads nowhere | A box leads to a file or a folder that is gone. Mend the link of that box, or take the box out. |
| A drawing that is not true any more | It promises to name everything on a list, and something is missing. Draw it, and export the picture again. |
| A drawing without words | Say between the brackets of the picture what it shows, for everybody who can't see it. |
| A drawing hides in a picture | Its source is not beside it. Then nobody can search in it, or see in a pull request what changed. |
| A drawing that nobody can read | The source is packed. In draw.io take the tick away at File, Properties, Compressed. |

**What a drawing promises** stands in its boxes and frames. draw.io shows it under Edit, Edit Data:

| Word | What it says | For example |
|---|---|---|
| `covers` | the drawing names everything on this list | `app.yaml`: each component, what it keeps, who calls it and whom it calls, with the arrows |
| | | `.github/workflows/app.yml`: each job |
| | | `contracts/*/`: each folder there. `apps/*/*.yaml`: whatever stands in the place of the last star. `!docs` leaves something out |
| `also` | this box stands for more names than it shows | `pave-api pave-cells` |

A list of another repository has that name in front, such as `product-api-ledger:app.yaml`, or `company-org:repositories.yaml=platform` for all repositories of a team. Nobody there can know of your drawing, so the check only leaves a note and stays green. The same goes for a README that shows no drawing at all.

## Kinds of file

`app.yaml`, the file of a team, the card of an image, a skill: `company-specs` has a [contract](https://github.com/pavedroads/company-specs/tree/main/contracts) for each of our own kinds of file. The check reads yours together with the files of all other repositories as they are on `main`, so it also finds a name that nobody else knows. It says the line, what is wrong and what to write.

It refuses only what your change adds. What was wrong before shows up as a note and holds nothing up.

## The name of an app

An app has one name for good, and its repository says in front whose it is and what it is: `loyalty` lives in `product-api-loyalty`, and `app.yaml` there says `name: loyalty`. [`repositories.yaml` in `company-org`](https://github.com/pavedroads/company-org/blob/main/repositories.yaml) ties the two together. Everybody who names the app, for example under `calls` or `openTo`, writes `loyalty`.

| The check says | What to do |
|---|---|
| `company-org says loyalty lives in product-api-loyalty, and this repository is called …` | Nobody names a repository by hand. `pave app create` makes it, with its line in `company-org`. |
| `the repository of an app has product- and its type in front`, or `… begins with product-` | In `company-org`: write the line that the check shows. |
| `say what it was called before` | In `company-org`: when a repository gets another front, its line says for that one change how GitHub calls it until then, `product-api-payments: {team: checkout, was: the-name-until-now}`. Images and signatures from before still count. |
| `The line of … is gone` | In `company-org`: a line never goes. Write `retired:` and the day, or bring it back. |

While a repository gets its new name, the check knows the app under both. A change that was open before needs nothing.

## Openspec

The folder `openspec/` is not complete. `openspec validate --all --strict` shows the same on your computer, with version 2.4.1 (`npx @fission-ai/openspec@2.4.1`). "Archive would refuse" means that the title of a requirement does not match the one it wants to change.

## Could not be checked

GitHub or the store of packages gave no answer. It is not your mistake. Start the run again: open the run and press "Re-run all jobs". "Re-run failed jobs" is quicker, and works on the same day only, because the files that one job hands to the next are kept for a day.

A red `app / check` or `tool / check` with "Your build or your tests said no" is one of yours, with one exception. When the words above it say 429 or E429, the store of packages (npm's or Maven's) turned our machine away, because many asked at once. Wait ten minutes, then "Re-run all jobs".
