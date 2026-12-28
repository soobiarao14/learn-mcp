import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

const greetInputSchema = z.object({
	name: z.string().trim().min(1).max(100).describe("The name of the person to greet."),
});

const greetOutputSchema = z.object({
	greeting: z.string().describe("The friendly greeting for the person."),
});

const getTimeInputSchema = z.object({
	timezone: z
		.string()
		.trim()
		.min(1)
		.max(100)
		.optional()
		.describe(
			'Optional IANA time zone name, such as "Asia/Karachi" or "America/New_York". Leave it out to use UTC.',
		),
});

const getTimeOutputSchema = z.object({
	timezone: z.string().describe("The IANA time zone used for the result."),
	iso: z.string().describe("The current date and time in ISO 8601 format with the UTC offset."),
	formatted: z.string().describe("The current date and time written for people."),
});

const readOnlyAnnotations = {
	readOnlyHint: true,
	destructiveHint: false,
	idempotentHint: true,
	openWorldHint: false,
};

function resolveTimeZone(timeZone: string): string {
	return new Intl.DateTimeFormat("en-US", { timeZone }).resolvedOptions().timeZone;
}

function pad(value: number): string {
	return String(value).padStart(2, "0");
}

function formatCurrentTime(timeZone: string) {
	const now = new Date();
	const formatter = new Intl.DateTimeFormat("en-US", {
		timeZone,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit",
		hourCycle: "h23",
	});
	const parts = Object.fromEntries(
		formatter.formatToParts(now).map(({ type, value }) => [type, value]),
	);
	const year = Number(parts.year);
	const month = Number(parts.month);
	const day = Number(parts.day);
	const hour = Number(parts.hour);
	const minute = Number(parts.minute);
	const second = Number(parts.second);
	const localAsUtc = Date.UTC(year, month - 1, day, hour, minute, second);
	// The local clock fields differ from UTC by the zone's current offset.
	const offsetMinutes = Math.round((localAsUtc - Math.floor(now.getTime() / 1000) * 1000) / 60_000);
	const sign = offsetMinutes >= 0 ? "+" : "-";
	const absoluteOffset = Math.abs(offsetMinutes);
	const iso = `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:${pad(second)}${sign}${pad(Math.floor(absoluteOffset / 60))}:${pad(absoluteOffset % 60)}`;
	const formatted = new Intl.DateTimeFormat("en-US", {
		timeZone,
		dateStyle: "full",
		timeStyle: "medium",
	}).format(now);

	return {
		timezone: formatter.resolvedOptions().timeZone,
		iso,
		formatted,
	};
}

function createServer(): McpServer {
	const server = new McpServer({
		name: "learn-mcp-step-01",
		version: "1.0.0",
	});

	server.registerTool(
		"greet",
		{
			title: "Greet someone",
			description:
				"Return a friendly greeting for a named person. Use this when the user asks you to greet or welcome someone.",
			inputSchema: greetInputSchema,
			outputSchema: greetOutputSchema,
			annotations: readOnlyAnnotations,
		},
		({ name }) => {
			const greeting = `Hello, ${name}! Welcome!`;
			return {
				content: [{ type: "text", text: greeting }],
				structuredContent: { greeting },
			};
		},
	);

	server.registerTool(
		"get_time",
		{
			title: "Get current time",
			description:
				'Return the current date and time in UTC or in a named IANA time zone. Use this when the user asks what time or date it is, for example "What time is it in Lahore?"',
			inputSchema: getTimeInputSchema,
			outputSchema: getTimeOutputSchema,
			annotations: readOnlyAnnotations,
		},
		({ timezone }) => {
			const requestedTimeZone = timezone ?? "UTC";
			let resolvedTimeZone: string;
			try {
				resolvedTimeZone = resolveTimeZone(requestedTimeZone);
			} catch {
				return {
					isError: true,
					content: [
						{
							type: "text",
							text: `Unknown time zone "${requestedTimeZone}". Use an IANA time zone name such as "Asia/Karachi", or leave timezone out to use UTC.`,
						},
					],
				};
			}

			const current = formatCurrentTime(resolvedTimeZone);
			return {
				content: [
					{
						type: "text",
						text: `The current date and time in ${current.timezone} is ${current.formatted}.`,
					},
				],
				structuredContent: current,
			};
		},
	);

	return server;
}

const handler = createMcpHandler(createServer, { route: "/mcp" });

export default {
	fetch(request, env, ctx) {
		return handler(request, env, ctx);
	},
} satisfies ExportedHandler;
