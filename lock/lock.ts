// The lock of the shared build (rule SEC-10), one word for each question. The jobs of app.yml and tool.yml call it.
//   node lock/lock.ts read    <Dockerfile>                          name, day, digest and base of the FROM line, for $GITHUB_OUTPUT
//   node lock/lock.ts write   <Dockerfile>                          our own build file, made from the values read
//   node lock/lock.ts list    <Dockerfile> <base file> <blocked>    may an app stand on this base today?
//   node lock/lock.ts today   <name>                                the FROM line for this base that is right today
//   node lock/lock.ts compare <Dockerfile> <image> <digest>         the finished image in the registry against its base
//   node lock/lock.ts parts   <Dockerfile> <image> <digest> <list>  the parts list with the base in it
//   node lock/lock.ts find    <image> <tag>                         the digest behind a tag, or nothing
//   node lock/lock.ts public  <image> <digest>                      can everybody read it, as our clusters do?
// Ends with 1 when the answer is no, and with 2 when it could not be checked. Either way nothing is signed.
import { readFileSync } from "node:fs";
import { compare, HOME, mayStandOn, newestDay, readDockerfile, Refused, writeDockerfile } from "./base-lock.ts";
import { withBase } from "./parts.ts";
import { Missing, Registry, isDigest } from "./registry.ts";

const HOST = "ghcr.io";
const text = (path: string | undefined): string => readFileSync(path ?? "", "utf8");
const repo = (image = ""): string => {
  if (!/^ghcr\.io\/pavedroads\/[a-z0-9][a-z0-9/._-]*$/.test(image)) throw new Refused(`"${image}" is not an image of ours`);
  return image.slice(HOST.length + 1);
};
const { REGISTRY_USER: user, REGISTRY_TOKEN: password } = process.env;
const everybody = new Registry(`https://${HOST}`), us = new Registry(`https://${HOST}`, user && password ? { user, password } : undefined);

/** The registry answered, and there is nothing, or nothing for us. Anything else is no answer. */
const notForUs = (error: unknown): boolean => error instanceof Missing && [401, 403, 404].includes(error.status);

const words: Record<string, (...rest: string[]) => string | Promise<string>> = {
  read(file) {
    const { name, day, digest, base } = readDockerfile(text(file));
    return `name=${name}\nday=${day}\ndigest=${digest}\nbase=${base}\n`;
  },
  write: file => writeDockerfile(readDockerfile(text(file))),
  list(file, card, blocked) {
    const recipe = readDockerfile(text(file));
    mayStandOn(recipe, text(card), text(blocked), new Date().toISOString().slice(0, 7));
    return `${recipe.base} is on our list\n`;
  },
  async today(name) {
    const home = repo(`${HOME}${name}`), day = newestDay(await everybody.tags(home));
    return day ? `FROM ${HOME}${name}:${day}@${(await everybody.document(home, day)).digest}\n` : "";
  },
  async compare(file, image, digest) {
    const recipe = readDockerfile(text(file));
    const machines = await compare(us, { repo: repo(image), digest: digest! }, everybody, recipe);
    return `${image}@${digest} stands on ${recipe.base}, with ${recipe.copies.length} layers of its own, for ${machines.join(" and ")}\n`;
  },
  parts: (file, image, digest, list) => withBase(text(list), { name: `${HOST}/${repo(image)}`, digest: digest! }, readDockerfile(text(file))),
  async find(image, tag) {
    try {
      return (await us.document(repo(image), tag!)).digest;
    } catch (error) {
      if (!notForUs(error)) throw error;
      console.error(`nothing there yet: ${(error as Error).message}`);
      return "";
    }
  },
  async public(image, digest) {
    if (!isDigest(digest)) throw new Refused(`"${digest}" is not a digest`);
    try {
      await everybody.document(repo(image), digest);
    } catch (error) {
      if (!notForUs(error)) throw error;
      const [, organisation, name] = image!.split("/");
      throw new Refused(`${image} can't be read without a sign-in, so no cluster gets it. An owner opens https://github.com/orgs/${organisation}/packages/container/${name}/settings once and makes it public. (${(error as Error).message})`);
    }
    return `everybody can read ${image}@${digest}\n`;
  },
};

const [word = "", ...rest] = process.argv.slice(2);
try {
  const answer = words[word];
  if (!answer) throw new Error(`nobody knows the word "${word}"`);
  process.stdout.write(await answer(...rest));
} catch (error) {
  const no = error instanceof Refused, said = (error as Error).message.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
  console.error(`::error title=${no ? "Nothing is signed" : "Could not be checked, so nothing is signed. Start the run again"}::${said}`);
  process.exitCode = no ? 1 : 2;
}
