import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

type McpResponse<T> = {
	jsonrpc: string;
	id: number;
	result?: T;
	error?: { code: number; message: string };
};

const BASE_HEADERS = {
	"Content-Type": "application/json",
	Accept: "application/json, text/event-stream",
	"MCP-Protocol-Version": "2026-07-28",
};

// Every 2026-07-28 request carries its method and name in headers as well as
// in the body. Mcp-Name mirrors params.name (tools/call, prompts/get) or
// params.uri (resources/read).
function mcpRequest(
	method: string,
	params: Record<string, unknown>,
	id: number,
	name?: string,
): Request {
	return new Request("http://example.com/mcp", {
		method: "POST",
		headers: {
			...BASE_HEADERS,
			"Mcp-Method": method,
			...(name === undefined ? {} : { "Mcp-Name": name }),
		},
		body: JSON.stringify({
			jsonrpc: "2.0",
			id,
			method,
			params: {
				...params,
				_meta: {
					"io.modelcontextprotocol/protocolVersion": "2026-07-28",
					"io.modelcontextprotocol/clientCapabilities": {},
				},
			},
		}),
	});
}

async function call<T>(request: Request): Promise<McpResponse<T>> {
	const response = await exports.default.fetch(request);
	expect(response.status).toBe(200);
	return response.json<McpResponse<T>>();
}

describe("note resources", () => {
	it("lists each note as note://{id} and reads its text", async () => {
		const text = "Called Ali at Karachi Foods, wants a price list on Friday.";
		const created = await call<{ structuredContent?: { id: string; text: string } }>(
			mcpRequest("tools/call", { name: "create_note", arguments: { text } }, 1, "create_note"),
		);
		expect(created.error).toBeUndefined();
		const id = created.result?.structuredContent?.id;
		expect(id).toBeDefined();
		const uri = `note://${id}`;

		const templates = await call<{ resourceTemplates: Array<{ uriTemplate: string }> }>(
			mcpRequest("resources/templates/list", {}, 2),
		);
		expect(templates.error).toBeUndefined();
		expect(templates.result?.resourceTemplates.map((template) => template.uriTemplate)).toContain(
			"note://{id}",
		);

		const listed = await call<{ resources: Array<{ uri: string; text?: string }> }>(
			mcpRequest("resources/list", {}, 3),
		);
		expect(listed.error).toBeUndefined();
		expect(listed.result?.resources.map((resource) => resource.uri)).toContain(uri);

		const read = await call<{ contents: Array<{ uri: string; mimeType: string; text: string }> }>(
			mcpRequest("resources/read", { uri }, 4, uri),
		);
		expect(read.error).toBeUndefined();
		expect(read.result?.contents).toEqual([{ uri, mimeType: "text/plain", text }]);
	});

	it("returns a clear error for a note that does not exist", async () => {
		const uri = "note://does-not-exist";
		const read = await call<{ contents: unknown }>(mcpRequest("resources/read", { uri }, 5, uri));
		expect(read.result).toBeUndefined();
		expect(read.error?.message).toContain(`No note found at ${uri}`);
	});
});

describe("summarize_notes prompt", () => {
	type PromptList = {
		prompts: Array<{
			name: string;
			arguments?: Array<{ name: string; required?: boolean }>;
		}>;
	};
	type PromptResult = { messages: Array<{ content: { type: string; text: string } }> };

	it("is listed with an optional tag argument", async () => {
		const listed = await call<PromptList>(mcpRequest("prompts/list", {}, 6));
		expect(listed.error).toBeUndefined();
		const prompt = listed.result?.prompts.find((item) => item.name === "summarize_notes");
		expect(prompt).toBeDefined();
		const tag = prompt?.arguments?.find((argument) => argument.name === "tag");
		expect(tag).toBeDefined();
		expect(tag?.required ?? false).toBe(false);
	});

	it("tells the model to use the notes tools, with or without a tag", async () => {
		const all = await call<PromptResult>(
			mcpRequest("prompts/get", { name: "summarize_notes" }, 7, "summarize_notes"),
		);
		expect(all.error).toBeUndefined();
		const allText = all.result?.messages[0]?.content.text ?? "";
		expect(allText).toContain("list_notes");
		expect(allText).toContain("get_note");
		expect(allText).toContain("note://{id}");

		const tagged = await call<PromptResult>(
			mcpRequest(
				"prompts/get",
				{ name: "summarize_notes", arguments: { tag: "Karachi" } },
				8,
				"summarize_notes",
			),
		);
		expect(tagged.error).toBeUndefined();
		expect(tagged.result?.messages[0]?.content.text).toContain("Karachi");
	});
});
