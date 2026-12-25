# When the lock says no

Our signature on an image says: we built it, on a base that we chose, and nothing else is in it. The lock is what makes that true. It is rule SEC-10, and it runs in the one job that can sign. When it says no, nothing is signed and nothing goes live. What runs already goes on.

## The one shape of a Dockerfile

```dockerfile
FROM ghcr.io/pavedroads/images/node-26:2026.12.25@sha256:1999add58ac3e8267655ac284abb7a518edd4bc39c2d41fa77beb50844421661
COPY build/server.js /app/
COPY build/public /app/public
ENTRYPOINT ["/nodejs/bin/node", "/app/server.js"]
```

- **`FROM`** names one of our bases, with its day and its digest. Today's bases stand on [the list of `platform-images`](https://github.com/pavedroads/platform-images/blob/main/LIST.md). For Java it is `java-25`, with `ENTRYPOINT ["/usr/bin/java", "-jar", "/app/app.jar"]`.
- **`COPY`** takes one file or one folder from `build/` to `/app/`. As many lines as you like. `COPY build/ /app/` names nothing, so it is refused.
- **`ENTRYPOINT`** is the last line, a list of words. A word may hold letters, digits and `. _ / = : + @ , % -`. Anything else belongs into a file of your app.
- Nothing else: no `RUN`, no `USER`, no second `FROM`, no remark, no empty line.

The type `custom`, with a Dockerfile of your own, is not built yet. Until then an app stands on `java-25` or `node-26`.

You need to compile, download or unpack something? Do it in `npm run build` or `mvn verify`, before the image is made, and leave the result in `build/`. The base starts as a user without rights already.

## What it says, and what to do

| The lock says | What to do |
|---|---|
| `Dockerfile line 1: write FROM …` | Take the line from the list of `platform-images`, with day and digest. |
| `line 3: between FROM and ENTRYPOINT only COPY …` | Move the work of this line into your build, and copy the result. |
| `line 4: "…" holds a sign that may not stand in the start command` | Take that sign out, or put the setting into a file of your app. |
| `debian-13 is not on our list` | Take a base from the list. If none fits, [ask for one](https://github.com/pavedroads/platform-images/blob/main/add-an-image.md). |
| `… is on our list, but not to build on` | It is a tool or runs as it is. Take one with `use: base`. |
| `… ended in 2027-09` | Its maker no longer mends it. Take the next one. |
| `Security blocked …` | Take today's day of the same base. |
| `Our signature is missing on the base …`, `Our copy workflow made this image, but not as the base …` | Nobody of ours put this image there as a base. Take the line from the list of `platform-images`, with day and digest. Did yours come from that list? Then tell Security, because somebody may have changed it. |
| `2 layers above java-25, and 1 COPY lines`, `the lowest layers are not those of …`, `the setting … is not the one of …` | You did nothing wrong: the image is not the one that your Dockerfile describes. Start the run again. When it says the same, tell Security, because somebody may have changed it. |
| `can't be read without a sign-in` | An owner of the organisation opens the page in the message once, and makes the image public. |
| `Could not be checked, so nothing is signed` | GitHub or the registry gave no answer, and we asked more than once. It is not your mistake. Start the run again. An image that was signed already is not built twice. |

## The version of the build

`v1.5.0 waits for Security`: the version in your `ci.yml` is new, and Security has not looked at it yet. Keep the version before it. `This is no published version`: a branch or a commit of `platform-workflows` signs nothing for anybody. `Could not be checked`: GitHub did not give us Security's list. Start the run again.
