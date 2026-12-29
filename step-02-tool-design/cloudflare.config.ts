import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "learn-mcp-step-02",
		compatibilityDate: "2026-12-28",
		entrypoint,
		env: {
			NOTES: bindings.kv({ id: "706949bb3c8447c2a1e058be16b3fe5f" }),
		},
	},
});
