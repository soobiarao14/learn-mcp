https://learn-mcp-step-02.soobiarao.workers.dev/mcp

# Step 02 notes

This step turns the demo server into a notes server. It serves `/mcp` with four tools: `list_notes`, `get_note`, `create_note` and `delete_note`. Notes are stored in Workers KV, bound as `NOTES`. Each tool has a tight Zod input schema, a short text reply, structured content, annotations, and clear errors the model can recover from.

KV keeps notes across requests and across Worker instances. A note saved in Worker memory would vanish when an instance stops and would be missing on other instances. KV is also why the notes survive a deploy.

## Run locally

```bash
cd step-02-tool-design
npm install
npm run dev
```

`cf dev` prints the local URL. The MCP endpoint is `http://localhost:5173/mcp`. The local run uses the KV namespace in `cloudflare.config.ts`, so it needs a Cloudflare login.

To try the tools by hand, open the MCP Inspector in a second terminal:

```bash
npx @modelcontextprotocol/inspector --web --transport http --server-url http://localhost:5173/mcp --protocol-era modern
```

Then open `http://localhost:6274` and call the notes tools.

## Test and check

```bash
npm run typecheck   # makes Worker types with cf, then runs tsc
npm test            # runs the Vitest test with Cloudflare's plugin
npm run check       # types plus vp check (lint and format check)
```

`test/stateless.test.ts` sends 20 `tools/call` requests to `create_note` at the same time and checks that each reply has its own text. It proves that no request state is shared between calls.

## Deploy

```bash
npx cf auth login   # sign in to Cloudflare in the browser, once
npx cf deploy
```

The Worker is named `learn-mcp-step-02`. The live MCP URL is:

`https://learn-mcp-step-02.soobiarao.workers.dev/mcp`

The Worker uses the KV namespace `learn-mcp-step-02-notes` (ID `706949bb3c8447c2a1e058be16b3fe5f`). The binding is in `cloudflare.config.ts`.

## Notes on the code

- `src/index.ts`: the notes tools, with Zod schemas, annotations, structured output and recoverable errors. The tools read the KV binding through `env` from `cloudflare:workers`, because the `createMcpHandler` factory does not receive the Worker env.
- `src/bad-note-tool.ts`: a deliberately bad `get` tool that is not wired into the server.
- `bad-vs-good-tool-design.md`: a short comparison of the bad tool and the good `get_note` tool.

## Reflection

- What I learned: A tool's name, description, schema and annotations are all prompts for the model. A clear name and description help the model pick the right tool, and a tight schema and a recoverable error help it fix a bad call.
- What was hard and how I got past it: The notes binding was not in the factory arguments because `createMcpHandler` passes a request context, not the Worker env. I imported `env` from `cloudflare:workers` instead. I also had to decide how bad input should fail: with a tight schema the SDK rejects it as an error result before the handler runs.
- What I will learn next on my own: How to add resources and prompts in step 3, and how a tool description changes which tool a client picks when the user does not name one.
