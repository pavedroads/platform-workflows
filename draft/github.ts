// GitHub's API for one repository, with the token of this run.
import { setTimeout as sleep } from "node:timers/promises";

const BUSY = [429, 500, 502, 503, 504];

export class GitHub {
  readonly repository: string;
  readonly token: string;
  readonly at: string;
  readonly uploads: string;
  readonly pauses: number[];
  constructor(repository: string, token: string, at = "https://api.github.com", uploads = "https://uploads.github.com", pauses = [2_000, 10_000]) {
    this.repository = repository; this.token = token; this.at = at; this.uploads = uploads; this.pauses = pauses;
  }

  /** One wish. GitHub stumbles now and then, so when it is busy or the line is cut, it hears the wish up to three times. */
  async ask(method: string, path: string, body?: object | Buffer): Promise<Response> {
    for (const pause of this.pauses) {
      try { return await this.once(method, path, body); } catch (error) {
        if (error instanceof Refusal && !BUSY.includes(error.status)) throw error;
      }
      await sleep(pause);
    }
    return this.once(method, path, body);
  }

  async once(method: string, path: string, body?: object | Buffer, led = false): Promise<Response> {
    const address = new URL(path.startsWith("/") ? `${this.at}/repos/${this.repository}${path}` : path);
    if (![this.at, this.uploads].some(at => new URL(at).origin === address.origin)) throw new Error(`our token does not go to ${address.host}`);
    const file = Buffer.isBuffer(body);
    const answer = await fetch(address, {
      method, signal: AbortSignal.timeout(120_000), redirect: method === "GET" ? "follow" : "manual",
      headers: { accept: "application/vnd.github+json", authorization: `Bearer ${this.token}`, "x-github-api-version": "2022-11-28", "user-agent": "pavedroads", ...(body ? { "content-type": file ? "application/octet-stream" : "application/json" } : {}) },
      ...(body ? { body: file ? new Uint8Array(body) : JSON.stringify(body) } : {}),
    });
    // The repository got another name, and GitHub says where it is now. `fetch` would only look there, and change nothing.
    const there = method !== "GET" && !led && answer.status >= 301 && answer.status <= 308 ? answer.headers.get("location") : null;
    if (there) { await answer.body?.cancel(); return this.once(method, new URL(there, address).href, body, true); }
    if (!answer.ok) throw new Refusal(`${method} ${address.pathname}: GitHub answers ${answer.status}, ${(await answer.text()).slice(0, 200)}`, answer.status);
    return answer;
  }

  /** One question about many things, in GraphQL. */
  async query<T>(query: string): Promise<T> {
    const { data, errors } = await (await this.ask("POST", `${this.at}/graphql`, { query })).json() as { data: T; errors?: { message: string }[] };
    if (errors) throw new Error(`GitHub did not answer everything: ${errors[0]?.message}`);
    return data;
  }

  async get<T>(path: string): Promise<T> { return await (await this.ask("GET", path)).json() as T; }
  async write<T>(method: "POST" | "PATCH", path: string, body: object | Buffer): Promise<T> { return await (await this.ask(method, path, body)).json() as T; }

  /** Like get, but "not there" is an answer. */
  async find<T>(path: string): Promise<T | undefined> {
    try { return await this.get<T>(path); } catch (error) { if (error instanceof Refusal && error.status === 404) return undefined; throw error; }
  }

  /** Every page of a list. `inside` names the field, when the list is only a part of the answer. */
  async all<T>(path: string, inside?: string): Promise<T[]> {
    const all: T[] = [];
    for (let next: string | undefined = path, page = 0; next && page < 20; page++) {
      const answer: Response = await this.ask("GET", next), body = await answer.json() as T[] & Record<string, T[]>;
      all.push(...(inside ? body[inside] ?? [] : body));
      next = answer.headers.get("link")?.match(/<([^>]+)>;\s*rel="next"/)?.[1];
    }
    return all;
  }
}

export class Refusal extends Error {
  readonly status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}
