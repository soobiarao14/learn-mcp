import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "learn-mcp-step-03",
		compatibilityDate: "2026-12-30",
		entrypoint,
		env: {
			NOTES: bindings.kv({ id: "4013bd8fec1f41c382374b29356f81ee" }),
		},
	},
});
