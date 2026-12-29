import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const texts = Array.from({ length: 20 }, (_, index) => `Note number ${index + 1}`);

type CreateNoteResponse = {
	jsonrpc: string;
	id: number;
	result?: {
		content: Array<{ type: string; text?: string }>;
		structuredContent?: { id?: string; text?: string };
		isError?: boolean;
	};
	error?: { code: number; message: string };
};

function createCreateNoteRequest(text: string, id: number): Request {
	return new Request("http://example.com/mcp", {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Accept: "application/json, text/event-stream",
			"MCP-Protocol-Version": "2026-07-28",
			"Mcp-Method": "tools/call",
			"Mcp-Name": "create_note",
		},
		body: JSON.stringify({
			jsonrpc: "2.0",
			id,
			method: "tools/call",
			params: {
				name: "create_note",
				arguments: { text },
				_meta: {
					"io.modelcontextprotocol/protocolVersion": "2026-07-28",
					"io.modelcontextprotocol/clientCapabilities": {},
				},
			},
		}),
	});
}

describe("stateless MCP handler", () => {
	it("keeps 20 concurrent create_note responses separate", async () => {
		const responses = await Promise.all(
			texts.map(async (text, index) => {
				const id = index + 1;
				const response = await exports.default.fetch(createCreateNoteRequest(text, id));
				expect(response.status).toBe(200);
				const body = await response.json<CreateNoteResponse>();
				return { text, id, body };
			}),
		);

		for (const { text, id, body } of responses) {
			expect(body.error).toBeUndefined();
			expect(body.id).toBe(id);
			expect(body.result?.isError).not.toBe(true);
			expect(body.result?.structuredContent?.text).toBe(text);
		}
	}, 20_000);
});