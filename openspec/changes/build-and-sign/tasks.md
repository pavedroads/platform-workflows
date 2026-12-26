# Tasks

A task gets its tick when its whole test has passed. Each open one says what is missing, and often what was seen already.

## 1. Try what nobody has tried

- [x] 1.1 In one of our own repositories, call three small jobs with the 13 lines. See that the first two are refused when they ask for a signature, and that the signature of the third names `app.yml` and its version. Write down whether everybody can read the first image of a new repository at once, or an owner has to open it by hand.
- [x] 1.2 Let Dependabot send an update. See whether its run may push and sign a preview. If not, let that run end after the first job, still green, because a red one holds the merge up, and write down that updates are tested without a preview.
- [x] 1.3 Refresh a draft with the automatic token while the rule `versions` is on. See that the draft changes, and that making the version is refused.
- [ ] 1.4 Build one image for two kinds of machine with our builder, on the first copy from `platform-images`. Compare its layers by hand: the base below, one layer for each `COPY` line.
  - Open: We build for `linux/amd64` only. Its layers were compared: the base below, one layer for each `COPY` line.
- [ ] 1.5 Build a `custom` Dockerfile that fetches a strange image in every way we know. See that the builder's policy refuses each one, and that its record names the image when the policy is off.
  - Open: Not built. The shared build refuses every such Dockerfile, and its answer and docs/lock.md say why.
- [ ] 1.6 Make a copy of the repository from 1.1, and send a pull request from there. An account of our own will do, because GitHub looks at the copy and not at the person. See that only the first job starts, that it can write nothing, and that the run ends green. If our 13 lines stop it, change them before we ask anybody for a change. That a stranger's run also waits for our yes is tried in `.github` (its task 1.1).
  - Open: Only played, with the number of another organisation in the file: no job started. A real copy from outside was not tried.

## 2. The check for every repository

- [x] 2.1 Write `repository.yml`. The test gives it a key, an address of a private network, a personal e-mail address in a file and one behind a commit, an action by its version, a start by a comment, by an issue and by `pull_request_target`, a broken `openspec` folder, and one that `openspec` lets through with the remark "Archive would refuse". It fails on each, names the line or the commit, repeats no private thing in its log, and lets GitHub's own addresses and the invented ones in our examples through.
- [ ] 2.2 By hand, by an owner: make the first version of `platform-workflows`, because every repository calls it by version. Nothing can sign it yet, so compare it with its commit on `main`, and add it to `security-guardrails/build-versions.yaml`. See that this version checks the next pull request in `company-handbook`, and a commit straight to `main` in a team's wiki. Until the rule `versions` is on, an owner makes the next ones too.
  - Open: The first version is out, and it counts in `security-guardrails`. `company-handbook` and the wikis of all five teams call it. Their pull requests are checked, and so is each commit on `main` of a wiki. So far each of those came through a pull request, and none went straight to `main`.

- [ ] 2.3 Compare each drawing with its picture, its boxes with the files they lead to, and the lists that it promises to show. The test changes a box, moves it, turns an arrow round, packs the source, and exports without the copy. It adds a component, a job, a folder and an app of another repository. Each one is named, and a picture that draw.io itself made is read.
  - Open: Seen in the tests, and by hand over all our repositories. It counts there once they call the version that has it.

## 3. The lock

- [ ] 3.1 Write the check of the Dockerfile's shape once, for the build and for `pave app check`. The test with the 27 bad files passes: each is refused with line, rule and base, and the two starter files go through.
  - Open: Here all of it is seen. But `pave app check` has a check of its own, and it says yes to files that the build refuses. `lock/dockerfiles.json` holds the files for both: done when `platform-cli` runs them too.
- [x] 3.2 Write the check of the base: our signature, the list, its end. The test shows each of these refused: an image pushed by hand under our name, the digest of `debian-13` or of a tool under the name `java-25`, a base that left the list, one past its end, one day that stands in `security-guardrails/blocked.yaml`.
- [x] 3.3 Write the comparison of the layers. The test with the 28 strange images passes: none is signed. The same for two bases that start as root, for ten made-up images, and for one with another start command, while a good one is signed.
  - Seen: 36 images from public stores, the 28 of our trial among them, held against both bases with 1 to 12 `COPY` lines each. None passed. In `npm test` made-up ones stand in for them, so that it needs no network.
- [ ] 3.4 Write the lock for `custom`. A strange image that only helped during the build is refused, and the answer names it.
  - Open: Not built, see 1.5.
- [ ] 3.5 Read exceptions. The test shows payouts signed on the extra image, refunds refused on the same one, and payouts refused on the day after the end.
  - Open: Not built. Every base that is not on our list is refused, with no exception.
- [x] 3.6 Switch the registry off, and let it give one wrong answer. See that nothing is signed both times.
- [ ] 3.7 Write the page behind each answer. Test it later with a person who does not know the lock: they mend their Dockerfile without a question.
  - Open: The page is there. No person who does not know the lock has read it.

## 4. The shared build

- [x] 4.1 Write `app.yml`: the check of `repository.yml`, then its three jobs. The test package that looks for secrets, for a way to push and for a way to sign finds none of them. A pull request with an invented key turns `app / check` red, and not skipped. One with a new package that has a known flaw gets a warning and passes.
- [ ] 4.2 Call it from a team's wiki and with other events, and later, by hand, from outside the organisation: no job starts. Leave a changed library in GitHub's shared store from a branch, and see that it is not in the image from `main`.
  - Open: A changed library in the shared store did not reach any job. A wiki and a call from outside were not tried.
- [x] 4.3 Let the second job hand over a strange image: the third refuses it. With the right one, compare the base in the signed parts list with the one in the Dockerfile.
- [x] 4.4 Break a run after the signature and start it again. See the same digest, and that nothing was built.
- [ ] 4.5 Merge a `patch` and a `minor`. See one draft with the right number, and notes in the form of `company-specs/release`. Start the older run again, and see that the draft does not go back. Then write the number of a run record into it, as Pave does when it freezes one, and merge once more. See the frozen draft as it was, and beside it a new one with the next number. Take the number out, as Pave does after a no, and merge again: see one draft that holds everything. Mark a version as gone back, and see its changes first in the next notes, with time and number.
  - Open: Seen but for the last sentence: a version that went back is covered by a test, not by a real one.
- [ ] 4.6 Move a test app to a version that is not in `security-guardrails/build-versions.yaml`. `app / check` says so, and passes once it is added.
  - Open: Not tried on GitHub. By hand: a version that is not on the list waits for Security.
- [ ] 4.7 Run both starter apps, Java and Node, twenty times. See that `app / check` answers within 10 minutes each time, as the path "Ship a change" promises.
  - Open: Not tried twenty times. Four runs took 2 to 6 minutes from the first job to the last, half of it or more waiting for a machine. `app / check` itself worked for 15 to 25 seconds.
- [x] 4.8 Give an app's image the name of its repository, and let a new name stop nothing. The test plays `app.yml` from a merge to the draft, for `product-api-loyalty`, for a repository that gets the name `product-api-payments` before the last job, and for a run that is started again after it: the draft names the image where it lies, and its line that checks it says yes. An image that another repository signed is refused, also one that has the old name now.
  - Seen: played with every pair of names that GitHub could give, and the question for the number asked of the real image of refunds. While GitHub itself gives a repository a new name, nobody has watched it.

## 5. Releasing a tool

- [ ] 5.1 Write `tool.yml` and build a practice tool with three files, which stands beside the seven for this test only. See that it asks for a version only when all three are signed, and that a file which is broken or was exchanged leaves only the draft. Call it from a wiki, from an app and from a branch of the tool, start it with the account of another team, and see that nothing is signed. Then block one more image in `security-guardrails` and measure: the package that `platform-clusters` builds from it is signed within two minutes, so that `platform-clusters/delivery` can keep its five.
  - Open: Seen: two images and three files, all signed before the version was asked for. A branch of the tool signs nothing. Another team, a wiki and the clock are not tried.
- [ ] 5.2 By hand, by an owner: make the first version of each of the other six tools as soon as its build passes. Compare each with its commit on `main`. Once Pave has brought out the next version of a tool, the rule `versions` goes on there, and the next try by hand is refused.
  - Seen on 26 December: the first versions of the other six are out, built and signed from `main`, and each was compared with its commit. Open: the rule. It waits until Pave has brought out a version, and that needs the yes of a real person (`company-org/settings/rules/where.yaml`).
- [ ] 5.3 Merge a change after Pave asked, then start a build for a version that exists. See that it stops both times and says why. Switch Pave off and start one by hand, `platform-clusters` also as somebody from Security: see a signed image, and no version, also once Pave is back.
  - Open: Seen: a change merged after Pave asked stops the build. By hand it signs, and asks for no version. That a version exists already is covered by a test.
- [ ] 5.4 Check a file with both lines on its page, on GitHub's machines with Linux, macOS and Windows. Change one letter in it: both refuse it. Sign a file from a branch of `platform-workflows`, and see that the strict line refuses it.
  - Open: Seen on one Linux computer: both files pass, a changed one is refused, and so is one from a branch of the build. macOS and Windows are not tried.

## 6. Together with Pave and the yes

- [ ] 6.1 Leave `pave-request.json` in the run. With `platform-cli/github-link`, see that the image reaches development, and that nothing happens when the lock said no. With `security-guardrails/approval`, see that no merge goes past these: a red `repository.yml` in `company-handbook`, one that a change took out of its run, a red check of `platform-images`' own in the same run, a check that only carries the right name, an app's change that calls `repository.yml` in place of `app.yml`, and one that calls a branch of `platform-workflows`.
  - Open: Seen on 25 December: Pave reads `pave-request.json` out of the run and the proofs of the image, and what an app merges reaches development. A run whose lock said no, and the merges that have to wait: only tests in `platform-cli` and `security-guardrails` play them.
- [ ] 6.2 Start a preview of refunds from a pull request. See that its address stands there, that it opens after our sign-in, and that an account without a line in a team file sees nothing.
  - Open: Seen on 25 December: the address stood in the first pull request of refunds, and in those of three more apps. It asks for the sign-in, and opens after it. An account without a line in a team file is refused in a test of `platform-clusters`, and nobody tried it at a real test copy.
- [ ] 6.3 Start its image in staging, and in the preview of another pull request: both are refused. Look for a secret in it and call the card processor from it: there is no secret, and the call is refused.
  - Open: Seen on 25 December with a real image: staging and production refuse one that was built for a pull request. In the test copy of another pull request only a test of `platform-cli` refuses it. Nobody has looked for a secret in a test copy, or called the card processor from one.
- [ ] 6.4 Merge one, close one, and leave one alone while the clock of the test moves on 7 days. Close another one while Pave is off. See that all four are gone, with their data, the last one once Pave is back.
  - Open: Seen on 25 December: a test copy went within a minute after its merge, and one whose last day was over went too. A pull request that is closed without a merge, and one that is closed while Pave is off, are not tried.
