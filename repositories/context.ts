import "server-only";
import { getActiveOrganization } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { forbidden } from "@/lib/errors";

export async function repositoryContext(){const session=await getActiveOrganization();if(!session.active)throw forbidden();return {supabase:await createClient(),user:session.user,organizationId:session.active.organization_id,role:session.active.role,memberships:session.memberships}}
