https://learn-mcp-step-01.soobiarao.workers.dev/mcp

# Step 01 notes

A small remote MCP server on Cloudflare Workers. It serves `/mcp` with two tools: `greet` and `get_time`.

## Run locally

```bash
cd step-01-hello-world
npm install
npm run dev
```

`cf dev` prints the local URL. The MCP endpoint is `http://localhost:5173/mcp`.

To try the tools by hand, open the MCP Inspector in a second terminal:

```bash
npx @modelcontextprotocol/inspector --web --transport http --server-url http://localhost:5173/mcp --protocol-era modern
```

Then open `http://localhost:6274` and call `greet` or `get_time`.

## Test and check

```bash
npm run typecheck   # makes Worker types with cf, then runs tsc
npm test            # runs the Vitest test with Cloudflare's plugin
npm run check       # types plus vp check (lint and format check)
```

The test sends 20 `tools/call` requests to `greet` at the same time and checks that each reply has its own name. It proves that no request state is shared between calls.

## Deploy

```bash
npx cf auth login   # sign in to Cloudflare in the browser, once
npx cf deploy
```

The Worker is named `learn-mcp-step-01`. The MCP URL is:

`https://learn-mcp-step-01.soobiarao.workers.dev/mcp`

## Notes on the code

- `src/index.ts`: the handler is made once at module level. The factory `createServer()` makes a new `McpServer` and registers the tools for each request.
- `test/stateless.test.ts`: sends the 2026-07-28 MCP headers and `_meta` on every request.

## Reflection

- What I learned: A remote MCP server is a normal HTTPS endpoint at `/mcp` that answers JSON-RPC requests. With the 2026-07-28 spec there is no session, so I build the handler once and a fresh server per request.
- What was hard and how I got past it: `cf init` would not scaffold into a folder that already had `README.md`. I scaffolded in a temp folder, copied the files in, and removed what I did not need. I also learned that the Inspector needs `--protocol-era modern` to send the new headers.
- What I will learn next on my own: How to add sign-in (OAuth) to the server, and how to design tool descriptions that make the model pick the right tool.
