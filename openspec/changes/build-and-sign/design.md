# Design

## Context

Every app calls one shared build, and our tools have a sister of it. Both run on GitHub's machines, never on ours, because a stranger's code could end up there. Their signature is the first of two locks in front of production. What ran on GitHub stands further down, and so does what nobody has tried. A digest is the fingerprint of an image.

![The ci.yml of an app calls a build whose jobs each run on a new machine of GitHub. The job that runs the code of the team may only read. The last job runs none of that code, checks the image itself and signs it, and then Pave starts it.](../../../docs/drawings/jobs.png)

## Goals / Non-Goals

**Goals:** nobody gets our signature on something we did not build, not even with a stolen laptop. A team keeps 13 lines. A no says what to do next.

**Non-Goals:** whether an app is safe (`security-scanning/look`), and what the clusters accept (`platform-clusters/last-check`). We claim SLSA build level 2, not 3.

## Decisions

**Three jobs, on three machines.** In the attack on TanStack, code inside the build stole the right to sign. So the first job reads, the second pushes an image, the third signs. Looked at: two jobs. Then the program that lists the parts would read the team's files beside the right to sign.

**Three files.** `app.yml` is for apps and `tool.yml` for tools, with the same jobs and lock. Both call `repository.yml` first, and the other repositories call it themselves. Looked at: one file with a switch. GitHub's record does not show how it stood, so `app.yml` takes no setting.

**A red check holds the merge up,** because `approval` waits for the whole run that calls ours (`security-guardrails/approval`). So a repository's own checks count too. Which of the three files it calls follows from its kind (`company-org/repositories`). When `repository.yml` says no, `app / check` has to be red, not skipped: GitHub counts skipped as passed.

**Ours by version, the actions of others by commit.** Their versions can move, ours can't, and a commit from a stranger's fork can carry our name.

**One exact shape, and a build file of our own.** A check that hunts for bad lines let 13 of 27 bad files through: the builder understands marks that the check does not see. The second job writes its own file from the values it read, so a trick in the team's file reaches nothing.

**The lock looks at layers, not at papers.** An image is a stack of layers, with those of its base at the bottom. GitHub's record does not name the base, and the builder's is only as good as the job that wrote it. A first version looked at the bottom only: 19 of 28 strange images would have passed.

**`custom` leans on the builder.** The team's own lines run inside it, so counting can't help. It works under a policy of ours and records every image it used. That record also holds e-mail addresses, so only its list of images leaves the job.

**A drawing is two files.** The source is plain text, so a search finds an old name in it, the look for private things reads it, and a pull request shows what changed. The picture carries a copy of it that draw.io put there, so the check compares the two and needs no draw.io. Looked at: one file that is both, which hides its words. Making the picture in our run, which would bring a big program of others into the build. And only a rule in the handbook, which nobody remembers on the right day.

**The builder is BuildKit, by digest, from our own list.** GitHub's machines bring an old one, which can be fooled about layers. What lists the parts (SPDX 2.3) is there too.

**We sign with GitHub's artifact attestations.** No key to steal, a public log, free for public repositories.

**An image has the name of its repository, and the number says whose it is.** GitHub's store and its record know a repository, and not our app. A repository can get another name, also while it is built, and the signature keeps the one it was made under. Its number stays, and stands in the signature too. Looked at: both names, from `company-org`. Then the job that signs would lean on one more file, and a new repository under the old name would pass.

**The front of a name says whose a repository is:** `company-` for what belongs to all of us, `platform-` for the team Platform, `security-` for the team Security, `product-` for an app, `team-` for the wiki of a team. Only `.github` has nothing in front. A signature holds the name that this repository had on that day, so from this version on another builder stands in it. Until nothing from before runs any more, the last check in the clusters takes both (`platform-clusters/last-check`), and `company-specs` says which version signed under which name. The shared build itself knows today's names only.

**The run asks, Pave acts.** A workflow has no token for another repository, so it leaves `pave-request.json` in its run (`company-specs/pave-api`). Pave writes the run record's number into a draft that it froze, so the build leaves that one alone. After a no Pave takes it out, and the next run makes one draft of the two.

**The run writes the notes** from what GitHub shows: each pull request since the version that is Latest, or one on its way, and what `approval` said about it. The changes of a version that went back come first, with time and number from its page, where Pave wrote them. Looked at: GitHub's own notes, which can't say who read a change.

**A tool is built from the newest commit.** Pave starts it with `repository_dispatch`, which knows no other. When something is merged before the build starts, nothing is built, and somebody asks again. While Pave is down, its team starts it by hand, for `platform-clusters` also the owner from Security: GitHub takes that from whoever may write.

## Risks / Trade-offs

- [A hacked package inside a genuine build] → It gets our signature. New packages wait 7 days, an app reaches only what its file names, a release starts with 10%.
- [Whoever may push can fake a check] → `approval` asks GitHub which shared file and version really ran. The lock is in the third job.
- [The lock counts the app's own layers and does not read them] → For the four types nothing of the team runs in the second job.
- [An old version of the build has a hole, and an image it signed still runs] → Security takes that version out once the app was built again.

## Seen on GitHub, 25 December 2026

- The three jobs and the lock, in Java and in Node. The first two jobs get no way to ask for a signature, and GitHub answers 403 to everything they may not do.
- An update by Dependabot may push and sign its preview, like a change of ours.
- The automatic token writes a draft while the rule `versions` is on. Making the version is refused, for an owner too.
- A new app's first image can be read by everybody at once.
- The strict line refuses what a branch of this repository signed.

## Not tried yet

- Whether a pull request from a copy of a repository runs with fewer rights, or stops at our 13 lines.
- A repository that gets its new name while GitHub builds it. Which name GitHub then gives to a job, and which to a signature, nobody has seen. `npm test` plays `app.yml` with every pair of the two.
- The builder's policy, still experimental, and its record for `custom`.
- That a preview of one pull request does not start in the place of another one. Staging and production refused it on 25 December 2026, and it opens only after our sign-in.
