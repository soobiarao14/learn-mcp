# Bad vs. good tool design

This step keeps one deliberately bad tool in `src/bad-note-tool.ts` (registered as `get`) beside the good one (`get_note` in `src/index.ts`). The bad tool is not wired into the server.

## The bad version (`get`)

- Name: `get`. No word a user would say, so a client that loads tools on demand by searching the user's words rarely finds it.
- Description: none. The model cannot tell when to call it or what it returns.
- Schema: `z.object({}).passthrough()`. It accepts anything, so a missing or wrong `id` reaches the handler and fails deep inside it with an opaque error.
- Annotations: none. The host treats it like any other tool and cannot skip a confirmation for a safe read.
- Output: one prose string. No structured data for a widget or for the model to reuse, and no recovery hint on failure.

## The good version (`get_note`)

- Name: `get_note`. Uses the words a user says ("get my note"), so on-demand tool search matches it.
- Description: states when to use it ("Fetch one note by its ID... If the ID is unknown, call list_notes first."), which steers the model.
- Schema: `z.object({ id: z.string().trim().min(1).max(64) })`. A bad value fails before the handler runs, with a clear message.
- Annotations: `readOnlyHint: true`, so hosts can run it without a confirmation prompt.
- Output: a short text summary plus `structuredContent` matching an output schema, and a recoverable `isError` result with a next step when the note is missing.

## Why the good version gets called correctly more often

1. The model picks tools from names and descriptions. A vague name and no description give it nothing to match against the user's request.
2. A tight schema stops bad calls early and returns a message the model can act on, instead of an opaque failure deep in the handler.
3. Annotations let the host treat a safe read as safe, so the tool feels instant and is not blocked by an unnecessary confirmation.
4. Structured output plus a short summary gives both the model and any widget reliable data, instead of forcing a fragile parse of prose.