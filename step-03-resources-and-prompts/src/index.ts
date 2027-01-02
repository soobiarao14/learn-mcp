import { McpServer, ResourceNotFoundError, ResourceTemplate } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { env } from "cloudflare:workers";
import { z } from "zod";

// Why not keep notes in the Worker's memory:
// Cloudflare may run many copies of this Worker. A note saved in one copy's
// memory is invisible to the next request if it lands on a different copy, and
// memory is wiped whenever a copy stops. Workers KV is shared by every copy, so
// notes survive across requests and copies. KV is eventually consistent: a write
// can take up to a minute to show up everywhere, which is fine for notes.

const noteSchema = z.object({
	id: z.string().describe("The note's unique ID."),
	text: z.string().describe("The note text."),
	createdAt: z.string().describe("When the note was created, in ISO 8601 format."),
});

const listNotesInputSchema = z.object({
	limit: z
		.number()
		.int()
		.min(1)
		.max(100)
		.default(50)
		.describe("Maximum number of notes to return. Defaults to 50."),
});

const listNotesOutputSchema = z.object({
	notes: z.array(noteSchema).describe("The notes, newest first."),
	count: z.number().int().describe("How many notes were returned."),
});

const getNoteInputSchema = z.object({
	id: z.string().trim().min(1).max(64).describe("The ID of the note to fetch."),
});

const createNoteInputSchema = z.object({
	text: z.string().trim().min(1).max(1000).describe("The text of the note to create."),
});

const deleteNoteInputSchema = z.object({
	id: z.string().trim().min(1).max(64).describe("The ID of the note to delete."),
});

const deleteNoteOutputSchema = z.object({
	id: z.string().describe("The ID of the note that was deleted."),
	deleted: z.boolean().describe("True when the note was deleted."),
});

const readOnlyAnnotations = {
	readOnlyHint: true,
	destructiveHint: false,
	idempotentHint: true,
	openWorldHint: false,
};

const writeAnnotations = {
	readOnlyHint: false,
	destructiveHint: false,
	idempotentHint: false,
	openWorldHint: false,
};

const destructiveAnnotations = {
	readOnlyHint: false,
	destructiveHint: true,
	idempotentHint: false,
	openWorldHint: false,
};

type Note = z.infer<typeof noteSchema>;

const NOTES_PREFIX = "note:";

function noteKey(id: string): string {
	return `${NOTES_PREFIX}${id}`;
}

type ReadNoteResult = { note: Note | null; corrupted: boolean };

async function readNote(id: string): Promise<ReadNoteResult> {
	let raw: string | null;
	try {
		raw = await env.NOTES.get(noteKey(id));
	} catch {
		throw new Error("Could not read from storage. Please try again.");
	}
	if (raw === null) {
		return { note: null, corrupted: false };
	}
	try {
		return { note: JSON.parse(raw) as Note, corrupted: false };
	} catch {
		return { note: null, corrupted: true };
	}
}

function toolError(text: string) {
	return {
		isError: true as const,
		content: [{ type: "text" as const, text }],
	};
}

async function loadNotes(limit: number): Promise<Note[]> {
	let listed;
	try {
		listed = await env.NOTES.list({ prefix: NOTES_PREFIX, limit });
	} catch {
		throw new Error("Could not list notes from storage. Please try again.");
	}
	const notes: Note[] = [];
	await Promise.all(
		listed.keys.map(async (key) => {
			let raw: string | null;
			try {
				raw = await env.NOTES.get(key.name);
			} catch {
				return;
			}
			if (raw === null) {
				return;
			}
			try {
				notes.push(JSON.parse(raw) as Note);
			} catch {
				// Skip a value that is not valid JSON.
			}
		}),
	);
	notes.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
	return notes.slice(0, limit);
}

// One line of the note text, cut short, used as the resource's display title.
function noteLabel(text: string): string {
	const oneLine = text.replace(/\s+/g, " ").trim();
	return oneLine.length > 60 ? `${oneLine.slice(0, 57)}...` : oneLine;
}

// Why a placeholder: the handler is built from createServer, and createServer
// needs the handler's notify controls. The real function is attached below,
// once the handler exists.
const notifications = {
	resourcesChanged: () => {},
};

function createServer(): McpServer {
	const server = new McpServer({
		name: "learn-mcp-step-03",
		version: "1.0.0",
	});

	server.registerTool(
		"list_notes",
		{
			title: "List notes",
			description:
				"List the stored notes, newest first, up to a limit. Use this when the user asks to see, list or review their notes. Does not return full text beyond what is stored; use get_note for one note's full text.",
			inputSchema: listNotesInputSchema,
			outputSchema: listNotesOutputSchema,
			annotations: readOnlyAnnotations,
		},
		async ({ limit }) => {
			let notes: Note[];
			try {
				notes = await loadNotes(limit);
			} catch (error) {
				return toolError(
					error instanceof Error
						? error.message
						: "Could not list notes from storage. Please try again.",
				);
			}
			const result = { notes, count: notes.length };
			return {
				content: [{ type: "text", text: `Found ${result.count} note(s).` }],
				structuredContent: result,
			};
		},
	);

	server.registerTool(
		"get_note",
		{
			title: "Get a note",
			description:
				"Fetch one note by its ID, including its full text. Use this when the user asks for a specific note's contents. If the ID is unknown, call list_notes first.",
			inputSchema: getNoteInputSchema,
			outputSchema: noteSchema,
			annotations: readOnlyAnnotations,
		},
		async ({ id }) => {
			let result: ReadNoteResult;
			try {
				result = await readNote(id);
			} catch (error) {
				return toolError(
					error instanceof Error ? error.message : "Could not read the note. Please try again.",
				);
			}
			if (result.corrupted) {
				return toolError(
					`Note "${id}" exists but its stored data is invalid and cannot be read. Delete it and create a new note.`,
				);
			}
			if (result.note === null) {
				return toolError(`No note found with ID "${id}". Use list_notes to find valid IDs.`);
			}
			return {
				content: [{ type: "text", text: result.note.text }],
				structuredContent: result.note,
			};
		},
	);

	server.registerTool(
		"create_note",
		{
			title: "Create a note",
			description:
				"Create a new note with the given text and return it with its ID. Use this when the user asks to save, add or remember something.",
			inputSchema: createNoteInputSchema,
			outputSchema: noteSchema,
			annotations: writeAnnotations,
		},
		async ({ text }) => {
			const note: Note = {
				id: crypto.randomUUID(),
				text,
				createdAt: new Date().toISOString(),
			};
			try {
				await env.NOTES.put(noteKey(note.id), JSON.stringify(note));
			} catch {
				return toolError("Could not save the note. Please try again.");
			}
			// The list of note resources changed, so tell clients that are listening.
			notifications.resourcesChanged();
			return {
				content: [{ type: "text", text: `Created note ${note.id}.` }],
				structuredContent: note,
			};
		},
	);

	server.registerTool(
		"delete_note",
		{
			title: "Delete a note",
			description:
				"Delete a note by its ID. Use this only when the user clearly asks to remove or delete a note. This cannot be undone.",
			inputSchema: deleteNoteInputSchema,
			outputSchema: deleteNoteOutputSchema,
			annotations: destructiveAnnotations,
		},
		async ({ id }) => {
			let result: ReadNoteResult;
			try {
				result = await readNote(id);
			} catch (error) {
				return toolError(
					error instanceof Error ? error.message : "Could not read the note. Please try again.",
				);
			}
			if (result.note === null && !result.corrupted) {
				return toolError(
					`No note found with ID "${id}", so nothing was deleted. Use list_notes to find valid IDs.`,
				);
			}
			try {
				await env.NOTES.delete(noteKey(id));
			} catch {
				return toolError("Could not delete the note. Please try again.");
			}
			// The list of note resources changed, so tell clients that are listening.
			notifications.resourcesChanged();
			return {
				content: [{ type: "text", text: `Deleted note ${id}.` }],
				structuredContent: { id, deleted: true },
			};
		},
	);

	// Each note is also a resource at note://{id}. A person or app chooses which
	// resources to attach to a chat; the model does not call them.
	const noteResourceTemplate = new ResourceTemplate("note://{id}", {
		list: async () => {
			let notes: Note[];
			try {
				notes = await loadNotes(100);
			} catch {
				throw new Error("Could not list notes from storage. Please try again.");
			}
			return {
				resources: notes.map((note) => ({
					uri: `note://${note.id}`,
					name: `Note ${note.id}`,
					title: noteLabel(note.text),
					description: "A note saved in Stockroom's notes server. Read it for the note's text.",
					mimeType: "text/plain",
					annotations: {
						audience: ["user", "assistant"] as Array<"user" | "assistant">,
						priority: 0.5,
						lastModified: note.createdAt,
					},
				})),
			};
		},
	});

	server.registerResource(
		"note",
		noteResourceTemplate,
		{
			title: "Stockroom note",
			description:
				"A note from Stockroom's notes server. Read one at note://{id}, where id is a note ID from list_notes.",
			mimeType: "text/plain",
		},
		async (uri, variables) => {
			const id = typeof variables.id === "string" ? variables.id.trim() : "";
			if (id.length === 0 || id.length > 64) {
				throw new ResourceNotFoundError(
					uri.href,
					`No note found at ${uri.href}. Use list_notes to find valid note IDs.`,
				);
			}
			let result: ReadNoteResult;
			try {
				result = await readNote(id);
			} catch (error) {
				throw new Error(
					error instanceof Error ? error.message : "Could not read the note. Please try again.",
				);
			}
			if (result.corrupted) {
				throw new ResourceNotFoundError(
					uri.href,
					`The note at ${uri.href} has stored data that is invalid and cannot be read. Delete it and create a new note.`,
				);
			}
			if (result.note === null) {
				throw new ResourceNotFoundError(
					uri.href,
					`No note found at ${uri.href}. Use list_notes to find valid note IDs.`,
				);
			}
			return {
				contents: [{ uri: uri.href, mimeType: "text/plain", text: result.note.text }],
			};
		},
	);

	// summarize_notes is a prompt: a ready-made message template that a person
	// picks, for example from a slash menu. The server does not write the
	// summary. The messages tell the model in the client to fetch the notes and
	// write the summary itself.
	server.registerPrompt(
		"summarize_notes",
		{
			title: "Summarize notes",
			description:
				"Ask for a short summary of the saved notes, or of the notes that mention one tag word.",
			argsSchema: z.object({
				tag: z
					.string()
					.trim()
					.min(1)
					.max(64)
					.optional()
					.describe(
						"Optional word to filter by. Only notes whose text mentions this word are summarized.",
					),
			}),
		},
		({ tag }) => {
			const cleanTag = tag?.trim();
			const scope = cleanTag
				? `Only summarize notes whose text mentions "${cleanTag}". Notes have no tag field, so match the word in the note text. If no note mentions it, say so and do not invent notes.`
				: "Summarize all saved notes.";
			return {
				description: cleanTag
					? `Summarize notes that mention ${cleanTag}`
					: "Summarize all saved notes",
				messages: [
					{
						role: "user" as const,
						content: {
							type: "text" as const,
							text: [
								"Summarize my saved notes.",
								"",
								"Use the notes tools to get the notes. Call `list_notes` to see the stored notes, newest first. Call `get_note` with a note ID when you need a note's full text. Each note is also a resource at `note://{id}` if it is attached to this chat.",
								scope,
								"Write a short summary in plain words. Group related notes. Name the people, dates and amounts that matter. List any next steps. Do not invent facts that are not in the notes.",
							].join("\n"),
						},
					},
				],
			};
		},
	);

	return server;
}

const handler = createMcpHandler(createServer, { route: "/mcp" });
// Publish notifications/resources/list_changed to clients that hold an open
// subscriptions/listen stream on this handler.
notifications.resourcesChanged = () => handler.notify.resourcesChanged();

export default {
	fetch(request, env, ctx) {
		return handler(request, env, ctx);
	},
} satisfies ExportedHandler;
