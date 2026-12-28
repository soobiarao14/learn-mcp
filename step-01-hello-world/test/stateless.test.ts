import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const names = Array.from({ length: 20 }, (_, index) => `User ${index + 1}`);

type GreetResponse = {
	jsonrpc: string;
	id: number;
	result?: {
		content: Array<{ type: string; text?: string }>;
		structuredContent?: { greeting?: string };
		isError?: boolean;
	};
	error?: { code: number; message: string };
};

function createGreetRequest(name: string, id: number): Request {
	return new Request("http://example.com/mcp", {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Accept: "application/json, text/event-stream",
			"MCP-Protocol-Version": "2026-07-28",
			"Mcp-Method": "tools/call",
			"Mcp-Name": "greet",
		},
		body: JSON.stringify({
			jsonrpc: "2.0",
			id,
			method: "tools/call",
			params: {
				name: "greet",
				arguments: { name },
				_meta: {
					"io.modelcontextprotocol/protocolVersion": "2026-07-28",
					"io.modelcontextprotocol/clientCapabilities": {},
				},
			},
		}),
	});
}

describe("stateless MCP handler", () => {
	it("keeps 20 concurrent greet responses separate", async () => {
		const responses = await Promise.all(
			names.map(async (name, index) => {
				const id = index + 1;
				const response = await exports.default.fetch(createGreetRequest(name, id));
				expect(response.status).toBe(200);
				const body = await response.json<GreetResponse>();
				return { name, id, body };
			}),
		);

		for (const { name, id, body } of responses) {
			expect(body.error).toBeUndefined();
			expect(body.id).toBe(id);
			expect(body.result?.isError).not.toBe(true);
			expect(body.result?.structuredContent?.greeting).toBe(`Hello, ${name}! Welcome!`);
			expect(body.result?.content).toEqual([{ type: "text", text: `Hello, ${name}! Welcome!` }]);
		}
	}, 20_000);
});
