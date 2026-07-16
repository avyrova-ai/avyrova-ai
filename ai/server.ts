/**
 * Server-only entrypoint for real providers. Do not import this module from a Client Component.
 * It reads non-public environment variables and returns the configured provider on demand.
 */
import { AvaAgent } from "./agent/ava-agent";
import type { MemoryManager } from "./memory/memory-manager";
import { getAIFallbackProvider, getAIProvider, readAIProviderConfiguration } from "./providers/provider-registry";
import { ResilientAIProvider } from "./providers/resilient-provider";
import { ToolRunner } from "./tools/tool-runner";
import { createDatabaseToolRegistry } from "./tools/server-tool-registry";
import { persistAvaToolAudit } from "@/actions/ava/audit-actions";
import type { AvaDatabaseContextFactory } from "@/actions/ava/context";
import { repositoryContext } from "@/repositories/context";

export { getAIProvider, readAIProviderConfiguration } from "./providers/provider-registry";
export { AuthenticationFailed, ProviderTimeout, ProviderUnavailable, RateLimited } from "./providers/provider-errors";

export const createConfiguredAvaAgent = (memory?: MemoryManager, databaseContext: AvaDatabaseContextFactory = repositoryContext) => {
  const configuration = readAIProviderConfiguration();
  const provider = new ResilientAIProvider(getAIProvider(configuration), getAIFallbackProvider(configuration));
  return new AvaAgent(provider, memory, undefined, new ToolRunner(createDatabaseToolRegistry(databaseContext), entry => persistAvaToolAudit(entry,databaseContext)));
};
