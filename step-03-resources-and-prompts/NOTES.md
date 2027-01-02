# Step 03 notes

Live URL: https://learn-mcp-step-03.soobiarao.workers.dev/mcp

This step adds two primitives beside the notes tools:

- **Resources:** each note is a resource at `note://{id}`. A person or app picks which notes to attach to a chat. `resources/list` lists notes, `resources/read` returns the note text, and `create_note` / `delete_note` send the list-changed notification to clients that are listening.
- **A prompt:** `summarize_notes`, with an optional `tag` argument. A person picks it, for example from a slash menu. The server does not write the summary. It returns messages that tell the model to use the notes tools (`list_notes`, `get_note`) and the `note://{id}` resources, then write the summary.

## The summarize_notes prompt

- `prompts/list` shows one prompt, `summarize_notes`, with one optional argument, `tag`.
- `prompts/get` returns the messages. The messages ask for a summary and tell the model how to get the notes: `list_notes` first, `get_note` for one note's full text, and `note://{id}` for a note that is attached to the chat.
- Notes have no tag field in this step. So `tag` is a word to match in the note text: the messages say to summarize only notes whose text mentions it, and to say so when no note mentions it.

## Why MCP prompts are rarely used today

- **A person has to pick them.** Tools are chosen by the model, but a prompt runs only when the user opens a menu and picks it. Many users never open that menu, and they ask in their own words instead.
- **Client support is uneven.** Claude and the MCP Inspector show prompts. Other apps, including some versions of ChatGPT, show tools but not prompts. A feature that only some clients show reaches only some users.
- **They are fixed text.** A prompt gives one set of messages for the arguments typed in a form. It cannot carry a longer procedure with files, and it cannot be updated in a way the model loads by itself.
- **Skills do the same job better.** MCP's maintainers say prompts have mostly fallen out of use. They are still in the spec and not deprecated, but the usual answer for a repeated procedure is now a skill.

## How a skill served over MCP (step 10) differs

A skill is packaged know-how: instructions, plus optional files, that teach the model how to do a job well. The Skills over MCP extension lets the server provide skills beside its tools.

- **Who picks it:** the **model** decides to load a skill when the task needs it. The skill's short description tells the model when it is useful. No person has to open a menu. A prompt is picked by the **user**.
- **When it loads:** skills use progressive disclosure. The client lists only short names and descriptions up front. The full instructions load only when the model asks for them, and the client asks the user to approve a skill first. A prompt is fetched only when the user runs it, and then it is in the chat for good.
- **Why it works better across clients:** the skill lives on the server, beside the tools it describes, so every connected client gets the same playbook and the server updates it in one place. The client loads it when the model needs it, so users do not need to know the skill exists. The server also knows who is calling, so it can serve a shared skill plus one built for each company (step 10). A prompt menu depends on the client showing prompts at all.

Both are built on resources: a skill is read from the server with `resources/read`. Client support for skills is still new (Anthropic's public beta started on 24 November 2026; ChatGPT has partial support), so check the MCP client support matrix.

## How ChatGPT shows resources and prompts today

Today (January 2027), ChatGPT (custom MCP server in Plugins) shows the notes tools and can call them, but it does not show the `note://{id}` resources or the `summarize_notes` prompt in its UI. To summarize notes in ChatGPT, ask in plain words, for example "Summarize my notes that mention Karachi". The model then calls `list_notes` and `get_note` itself. The resources and the prompt work on the server; the MCP Inspector confirms them. claude.ai and Claude Desktop show both in their connector menu.

## Tool, resource or prompt?

The rule is simple. The **model** picks tools, the **app or user** picks resources to attach, and the **user** picks prompts. Each feature below is matched to that rule.

### Tools (the model calls them when a question needs data)

- **`list_notes`** - tool. The model calls it to see the stored notes when it needs them for a question. The user does not attach a list; the model asks for one.
- **`get_note`** - tool. The same data is also a resource at `note://{id}`, but the model can only read an attached resource. `get_note` lets the model fetch one note by ID in the middle of a question without the user attaching anything first.
- **`create_note`** - tool. This is a write. Only a tool runs an action with input, and its annotations say it writes.
- **`delete_note`** - tool. This is a destructive write. It must stay a tool so the model can call it only when the user clearly asks, and its annotations mark it destructive.

### Resource (a note as fixed-address data)

- **`note://{id}`** - resource, with a resource template `note://{id}`. A person or app chooses which notes to attach to a chat, and attaches the note's text as context. The model never lists or reads it by itself. This fits a note: it is read-only data at a stable address.
- **List-changed notification** - not a feature by itself. It keeps attached lists current when a note is created or deleted, so it belongs with the resource.

### Prompt (a ready-made message the user picks)

- **`summarize_notes`** - prompt. A person picks it from a menu to start a repeated task, and the server sends ready-made messages. The summary is written by the model in the client, not by the server. It is a prompt and not a tool because the user starts it and gives the tag; it is not something the model should begin by itself.

### What could move

- **Nothing needs to move in this step.** The same note data is reachable all three ways on purpose: the model through tools, the user through the resource, and a repeated task through the prompt.
- **`summarize_notes` could become a skill in step 10.** A prompt needs the user to open a menu and pick it. A skill lets the model load the same procedure when the task needs it, and it works in clients that load skills but do not show prompts. Keep the prompt here as the step teaches; in step 10 this is the usual replacement.
- **`note://{id}` must not move to a tool.** If people ask Claude about a note without attaching it, keep the tools as well as the resource (as here). A resource alone cannot be found by the model.
- **Keep the four tools as tools.** None of them should become a resource. `create_note` and `delete_note` change data, and a resource is read-only. `list_notes` and `get_note` must stay callable by the model, because the user should not have to attach notes for every question.
