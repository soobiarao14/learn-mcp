// Deliberately bad tool design, kept for comparison only. This file is NOT
// imported by src/index.ts and the tool below is NOT registered by the server.
//
// Problems on purpose:
//   - Vague name ("get") with no domain word, so a client that searches tools
//     by the user's words will rarely match it.
//   - No description, so the model has no idea when to call it.
//   - Loose schema (an empty object that accepts anything), so bad arguments
//     reach the handler and fail deep inside it.
//   - No annotations, so the host cannot tell it is read-only.
//   - Throws an opaque error and returns only prose, with no structured data.

import { McpServer } from "@modelcontextprotocol/server";
import { env } from "cloudflare:workers";
import { z } from "zod";

export function registerBadGetTool(server: McpServer): void {
	server.registerTool(
		"get",
		{
			inputSchema: z.object({}).passthrough(),
		},
		async (args: unknown) => {
			const id = (args as { id?: unknown })?.id;
			const raw = await env.NOTES.get(`note:${String(id)}`);
			if (raw === null) {
				throw new Error("not found");
			}
			const note = JSON.parse(raw) as { id: string; text: string };
			return {
				content: [{ type: "text", text: `id=${note.id} text=${note.text}` }],
			};
		},
	);
}