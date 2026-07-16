import type { repositoryContext } from "@/repositories/context";

export type TenantDatabaseContext = Pick<Awaited<ReturnType<typeof repositoryContext>>, "supabase" | "organizationId">;
export type TenantDatabaseContextFactory = () => Promise<TenantDatabaseContext>;
