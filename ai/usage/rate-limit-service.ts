import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { databaseFailure, forbidden, validationFailed } from "@/lib/errors";
import { repositoryContext } from "@/repositories/context";
import type { TenantDatabaseContextFactory } from "@/src/conversations/database-context";

const inputSchema = z.object({ organizationId: z.string().uuid(), scope: z.string().regex(/^[a-z0-9_:-]{1,64}$/), key: z.string().min(1).max(512), limit: z.number().int().positive().max(100000), windowSeconds: z.number().int().positive().max(86400) });

export class RateLimitExceeded extends Error {
  constructor(public readonly retryAfterSeconds: number, public readonly scope: string) { super("Too many requests. Please try again shortly."); this.name = "RateLimitExceeded"; }
}

export class AIRateLimitService {
  constructor(private readonly context: TenantDatabaseContextFactory = repositoryContext) {}
  async consume(raw: unknown): Promise<{ remaining: number }> {
    const input = inputSchema.safeParse(raw);
    if (!input.success) throw validationFailed(input.error.issues[0]?.message);
    const { supabase, organizationId } = await this.context();
    if (organizationId !== input.data.organizationId) throw forbidden();
    const keyHash = createHash("sha256").update(`${organizationId}:${input.data.scope}:${input.data.key}`).digest("hex");
    const { data, error } = await supabase.rpc("consume_ai_request_rate_limit", { p_organization_id: organizationId, p_scope: input.data.scope, p_key_hash: keyHash, p_limit: input.data.limit, p_window_seconds: input.data.windowSeconds });
    if (error) throw databaseFailure(error);
    const result = data?.[0];
    if (!result) throw databaseFailure();
    if (!result.allowed) throw new RateLimitExceeded(result.retry_after_seconds, input.data.scope);
    return { remaining: result.remaining };
  }
}
