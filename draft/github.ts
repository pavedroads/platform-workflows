// GitHub's API for one repository, with the token of this run.
export class GitHub {
  readonly repository: string;
  readonly token: string;
  readonly at: string;
  readonly uploads: string;
  constructor(repository: string, token: string, at = "https://api.github.com", uploads = "https://uploads.github.com") {
    this.repository = repository; this.token = token; this.at = at; this.uploads = uploads;
  }

  async ask(method: string, path: string, body?: object | Buffer): Promise<Response> {
    const address = new URL(path.startsWith("/") ? `${this.at}/repos/${this.repository}${path}` : path);
    if (![this.at, this.uploads].some(at => new URL(at).origin === address.origin)) throw new Error(`our token does not go to ${address.host}`);
    const file = Buffer.isBuffer(body);
    const answer = await fetch(address, {
      method, signal: AbortSignal.timeout(120_000),
      headers: { accept: "application/vnd.github+json", authorization: `Bearer ${this.token}`, "x-github-api-version": "2022-11-28", "user-agent": "pavedroads", ...(body ? { "content-type": file ? "application/octet-stream" : "application/json" } : {}) },
      ...(body ? { body: file ? new Uint8Array(body) : JSON.stringify(body) } : {}),
    });
    if (!answer.ok) throw new Refusal(`${method} ${address.pathname}: GitHub answers ${answer.status}, ${(await answer.text()).slice(0, 200)}`, answer.status);
    return answer;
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
