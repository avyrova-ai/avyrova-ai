import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getActiveOrganization } from "@/lib/supabase/auth";
import type {
  Appointment,
  Conversation,
  Customer,
  Lead,
  Notification,
  Service,
  ServicePricingType,
} from "@/types";
import {
  canonicalIndustryValue,
  industryLabel,
} from "@/lib/catalog/industries";

const trainingIndustry = (
  industry?: string | null,
  customName?: string | null,
) => {
  const raw = industry?.trim() || "other";
  const canonical = canonicalIndustryValue(raw);
  return canonical
    ? {
        industry: canonical,
        industryCustomName: canonical === "other" ? (customName ?? "") : "",
      }
    : {
        industry: "other",
        industryCustomName: customName?.trim() || industryLabel(raw),
      };
};

export interface WorkspaceMembership {
  organizationId: string;
  name: string;
  slug: string;
  role: string;
}
export interface WorkspacePayload {
  // Stable onboarding contract: onboarding:{currentStep:string;completedSteps:string[];completedAt:string|null}|null
  organizationId: string;
  userId: string;
  userName: string;
  role: string;
  workspaces: WorkspaceMembership[];
  localization: {
    countryCode: string;
    currencyCode: string;
    locale: string;
    timezone: string;
    timeFormat: "12h" | "24h";
  };
  conversations: Conversation[];
  customers: Customer[];
  leads: Lead[];
  appointments: Appointment[];
  services: Service[];
  notifications: Notification[];
  billing: {
    plan: string;
    status: string;
    included: number;
    used: number;
    extraCredits: number;
    extraUsed: number;
    cycleEndsAt: string;
  } | null;
  analytics: Record<string, unknown> | null;
  /** 30-day revenue/business-growth aggregates from get_revenue_analytics. */
  revenue: Record<string, unknown> | null;
  knowledge: Array<{
    id: string;
    title: string;
    content: string;
    category: string;
    active: boolean;
    sortOrder: number;
  }>;
  faqs: Array<{
    id: string;
    question: string;
    answer: string;
    active: boolean;
    sortOrder: number;
  }>;
  members: Array<{
    id: string;
    userId: string;
    name: string;
    email: string;
    role: string;
    status: string;
  }>;
  invitations: Array<{
    id: string;
    email: string;
    role: string;
    status: string;
    expiresAt: string;
  }>;
  whatsappIntegration: {
    id: string;
    provider: string;
    status: "connected" | "disconnected" | "error";
    phoneNumber: string;
    phoneNumberId: string;
    recipientId: string;
    connectedAt: string;
    lastActivity: string;
    verifyTokenConfigured: boolean;
  } | null;
  /** True when the server holds Meta Cloud API credentials. Never carries values. */
  whatsappMetaAvailable: boolean;
  /** First-time setup wizard progress; null before the onboarding row exists. */
  onboarding: {
    currentStep: string;
    completedSteps: string[];
    completedAt: string | null;
  } | null;
  avaSettings: {
    aiName: string;
    tone: "friendly" | "professional" | "casual";
    greetingMessage: string;
    responseLength: "short" | "balanced" | "detailed";
    emergencyKeywords: string[];
  } | null;
  training: {
    profile: {
      name: string;
      description: string;
      industry: string;
      industryCustomName: string;
      location: string;
      phone: string;
      website: string;
      tone: "friendly" | "professional" | "casual";
      countryCode: string;
      currencyCode: string;
      locale: string;
      timezone: string;
    };
    faqs: Array<{
      id: string;
      question: string;
      answer: string;
      category: string;
      active: boolean;
    }>;
    policies: Array<{
      id: string;
      title: string;
      content: string;
      category: string;
      active: boolean;
    }>;
    documents: Array<{
      id: string;
      title: string;
      content: string;
      category: string;
      active: boolean;
      updatedAt: string;
    }>;
    availability: Array<{
      id: string;
      dayOfWeek: number;
      startTime: string;
      endTime: string;
    }>;
  };
}

/**
 * Minimal authenticated shell for operational pages that load their own
 * aggregates. It reuses the membership query already required for auth and
 * avoids serializing the complete CRM workspace into the initial response.
 */
async function loadWorkspaceShellUncached(): Promise<WorkspacePayload | null> {
  const session = await getActiveOrganization();
  if (!session.active) return null;
  const organization = session.active.organizations;
  const activeOrganization = Array.isArray(organization)
    ? organization[0]
    : organization;
  const metadataName =
    typeof session.user.user_metadata?.full_name === "string"
      ? session.user.user_metadata.full_name
      : typeof session.user.user_metadata?.name === "string"
        ? session.user.user_metadata.name
        : "";
  const userName = metadataName || session.user.email?.split("@")[0] || "there";
  const workspaces = session.memberships.map((membership) => {
    const related = Array.isArray(membership.organizations)
      ? membership.organizations[0]
      : membership.organizations;
    return {
      organizationId: membership.organization_id,
      name: related?.name ?? "Workspace",
      slug: related?.slug ?? membership.organization_id,
      role: membership.role,
    };
  });
  return {
    organizationId: session.active.organization_id,
    userId: session.user.id,
    userName,
    role: session.active.role,
    workspaces,
    localization: {
      countryCode: activeOrganization?.country_code ?? "US",
      currencyCode: activeOrganization?.currency_code ?? "USD",
      locale: activeOrganization?.locale ?? "en-US",
      timezone: activeOrganization?.timezone ?? "UTC",
      timeFormat: "12h",
    },
    conversations: [],
    customers: [],
    leads: [],
    appointments: [],
    services: [],
    notifications: [],
    billing: null,
    analytics: null,
    revenue: null,
    knowledge: [],
    faqs: [],
    members: [],
    invitations: [],
    whatsappIntegration: null,
    whatsappMetaAvailable: false,
    onboarding: null,
    avaSettings: null,
    training: {
      profile: {
        name: activeOrganization?.name ?? "Workspace",
        description: "",
        ...trainingIndustry(
          activeOrganization?.industry,
          activeOrganization?.industry_custom_name,
        ),
        location: "",
        phone: "",
        website: "",
        tone: "professional",
        countryCode: activeOrganization?.country_code ?? "US",
        currencyCode: activeOrganization?.currency_code ?? "USD",
        locale: activeOrganization?.locale ?? "en-US",
        timezone: activeOrganization?.timezone ?? "UTC",
      },
      faqs: [],
      policies: [],
      documents: [],
      availability: [],
    },
  };
}

const title = (value: string) =>
  value
    .split("_")
    .map((x) => x[0]?.toUpperCase() + x.slice(1))
    .join(" ");
const when = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat("en", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }).format(new Date(value))
    : "Never";
const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((x) => x[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
const configurationObject = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

async function loadWorkspaceUncached(): Promise<WorkspacePayload | null> {
  // Tenant filter contract: .eq("organization_id",organizationId)
  const session = await getActiveOrganization();
  if (!session.active) return null;
  const supabase = await createClient();
  const organizationId = session.active.organization_id;
  const end = new Date(),
    start = new Date(end.getTime() - 30 * 86400000);
  const [
    orgsResult,
    profilesResult,
    membersResult,
    invitationsResult,
    customersResult,
    servicesResult,
    leadsResult,
    conversationsResult,
    messagesResult,
    appointmentsResult,
    notificationsResult,
    subscriptionResult,
    cycleResult,
    analyticsResult,
    revenueResult,
    knowledgeResult,
    faqsResult,
    integrationResult,
    settingsResult,
    businessFaqsResult,
    policiesResult,
    documentsResult,
    availabilityResult,
    onboardingResult,
  ] = await Promise.all([
    supabase
      .from("organizations")
      .select(
        "id,name,slug,description,industry,industry_custom_name,location,phone,website,country_code,currency_code,locale,timezone",
      )
      .in(
        "id",
        session.memberships.map((x) => x.organization_id),
      ),
    supabase
      .from("profiles")
      .select("id,full_name,display_name,locale,time_format"),
    supabase
      .from("organization_members")
      .select("*")
      .eq("organization_id", organizationId),
    supabase
      .from("team_invitations")
      .select("*")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false }),
    supabase
      .from("customers")
      .select("*")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false }),
    supabase
      .from("services")
      .select("*")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false }),
    supabase
      .from("leads")
      .select("*")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false }),
    supabase
      .from("conversations")
      .select("*")
      .eq("organization_id", organizationId)
      .order("last_message_at", { ascending: false }),
    supabase
      .from("messages")
      .select("*")
      .eq("organization_id", organizationId)
      .order("created_at"),
    supabase
      .from("appointments")
      .select("*")
      .eq("organization_id", organizationId)
      .order("starts_at"),
    supabase
      .from("notifications")
      .select("*")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false }),
    supabase
      .from("subscriptions")
      .select("*")
      .eq("organization_id", organizationId)
      .maybeSingle(),
    supabase
      .from("usage_cycles")
      .select("*")
      .eq("organization_id", organizationId)
      .eq("status", "active")
      .maybeSingle(),
    supabase.rpc("get_organization_analytics", {
      p_organization_id: organizationId,
      p_start: start.toISOString(),
      p_end: end.toISOString(),
    }),
    supabase.rpc("get_revenue_analytics", {
      p_organization_id: organizationId,
      p_start: start.toISOString(),
      p_end: end.toISOString(),
    }),
    supabase
      .from("knowledge_base_entries")
      .select("*")
      .eq("organization_id", organizationId)
      .order("sort_order"),
    supabase
      .from("faqs")
      .select("*")
      .eq("organization_id", organizationId)
      .order("sort_order"),
    supabase
      .from("integrations")
      .select(
        "id,provider,status,configuration,created_at,updated_at,last_synced_at",
      )
      .eq("organization_id", organizationId)
      .in("provider", ["whatsapp", "mock", "meta"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("organization_settings")
      .select(
        "ai_name,tone,greeting_message,response_length,emergency_keywords",
      )
      .eq("organization_id", organizationId)
      .maybeSingle(),
    supabase
      .from("business_faqs")
      .select("*")
      .eq("organization_id", organizationId)
      .order("updated_at", { ascending: false }),
    supabase
      .from("business_policies")
      .select("*")
      .eq("organization_id", organizationId)
      .order("updated_at", { ascending: false }),
    supabase
      .from("knowledge_documents")
      .select("*")
      .eq("organization_id", organizationId)
      .order("updated_at", { ascending: false }),
    supabase
      .from("business_availability")
      .select("*")
      .eq("organization_id", organizationId)
      .order("day_of_week")
      .order("start_time"),
    supabase
      .from("onboarding_status")
      .select("current_step,completed_steps,completed_at")
      .eq("organization_id", organizationId)
      .maybeSingle(),
  ]);
  const failure = [
    orgsResult,
    customersResult,
    servicesResult,
    leadsResult,
    conversationsResult,
    messagesResult,
    appointmentsResult,
    notificationsResult,
    integrationResult,
    businessFaqsResult,
    policiesResult,
    documentsResult,
    availabilityResult,
  ].find((x) => x.error)?.error;
  if (failure) throw new Error(`Unable to load workspace: ${failure.message}`);
  const orgs = orgsResult.data ?? [],
    profileRows = profilesResult.data ?? [],
    profiles = new Map(
      profileRows.map((x) => [x.id, x.full_name || x.display_name]),
    );
  const customerRows = customersResult.data ?? [],
    serviceRows = servicesResult.data ?? [],
    leadRows = leadsResult.data ?? [],
    conversationRows = conversationsResult.data ?? [],
    appointmentRows = appointmentsResult.data ?? [];
  const customerMap = new Map(customerRows.map((x) => [x.id, x])),
    serviceMap = new Map(serviceRows.map((x) => [x.id, x]));
  const conversationCounts = new Map<string, number>(),
    appointmentCounts = new Map<string, number>(),
    serviceAppointmentCounts = new Map<string, number>();
  conversationRows.forEach((x) =>
    conversationCounts.set(
      x.customer_id,
      (conversationCounts.get(x.customer_id) ?? 0) + 1,
    ),
  );
  appointmentRows.forEach((x) => {
    appointmentCounts.set(
      x.customer_id,
      (appointmentCounts.get(x.customer_id) ?? 0) + 1,
    );
    serviceAppointmentCounts.set(
      x.service_id,
      (serviceAppointmentCounts.get(x.service_id) ?? 0) + 1,
    );
  });
  const services: Service[] = serviceRows.map((x) => ({
    id: x.id,
    name: x.name,
    category: x.category,
    description: x.description,
    price: Number(x.starting_price),
    pricingType: x.pricing_type as ServicePricingType,
    customPriceLabel: x.custom_price_label ?? undefined,
    duration: `${x.duration_minutes} min`,
    durationMinutes: x.duration_minutes,
    active: x.active,
    bookingEnabled: x.booking_enabled,
    bookings: serviceAppointmentCounts.get(x.id) ?? 0,
  }));
  const customers: Customer[] = customerRows.map((x) => ({
    id: x.id,
    name: x.full_name,
    email: x.email ?? "",
    phone: x.phone ?? "",
    location: x.location ?? "",
    conversations: conversationCounts.get(x.id) ?? 0,
    appointments: appointmentCounts.get(x.id) ?? 0,
    value: Number(x.lifetime_value),
    lastContact: when(x.last_contact_at),
    status: x.status === "active" ? "Active" : "Inactive",
  }));
  const leads: Lead[] = leadRows.map((x) => {
    const c = customerMap.get(x.customer_id);
    return {
      id: x.id,
      customerId: x.customer_id,
      name: c?.full_name ?? "Unknown customer",
      email: c?.email ?? "",
      phone: c?.phone ?? "",
      service: serviceMap.get(x.service_id ?? "")?.name ?? "General enquiry",
      location: c?.location ?? "",
      source: title(x.source),
      status: title(x.status) as Lead["status"],
      value: Number(x.estimated_value),
      activity: when(x.updated_at),
      assignee: x.assigned_to
        ? (profiles.get(x.assigned_to) ?? "Assigned")
        : "Unassigned",
    };
  });
  const leadByCustomer = new Map<string, (typeof leadRows)[number]>();
  leadRows.forEach((lead) => {
    if (!leadByCustomer.has(lead.customer_id))
      leadByCustomer.set(lead.customer_id, lead);
  });
  const messageRows = messagesResult.data ?? [],
    messagesByConversation = new Map<string, typeof messageRows>();
  messageRows.forEach((message) => {
    const rows = messagesByConversation.get(message.conversation_id) ?? [];
    rows.push(message);
    messagesByConversation.set(message.conversation_id, rows);
  });
  const conversations: Conversation[] = conversationRows.map((x) => {
    const c = customerMap.get(x.customer_id),
      lead = leadByCustomer.get(x.customer_id),
      rows = messagesByConversation.get(x.id) ?? [];
    return {
      id: x.id,
      customerId: x.customer_id,
      name: c?.full_name ?? "Unknown customer",
      initials: initials(c?.full_name ?? "Customer"),
      email: c?.email ?? "",
      phone: c?.phone ?? "",
      location: c?.location ?? "",
      service:
        serviceMap.get(lead?.service_id ?? "")?.name ?? "General enquiry",
      leadStatus: title(lead?.status ?? "new") as Conversation["leadStatus"],
      estimatedValue: Number(lead?.estimated_value ?? 0),
      assignee: x.assigned_to
        ? (profiles.get(x.assigned_to) ?? "Assigned")
        : "Unassigned",
      summary: lead?.notes ?? "No summary yet.",
      tags: c?.tags ?? [],
      preview: rows.at(-1)?.body ?? "No messages yet",
      time: when(x.last_message_at),
      channel: title(x.channel) as Conversation["channel"],
      unread: x.unread_count,
      online: false,
      status: x.status === "open" ? "Open" : "Resolved",
      aiActive: x.ai_handling_enabled,
      messages: rows.map((m) => ({
        id: m.id,
        sender: m.sender_type,
        text: m.body,
        time: when(m.created_at),
      })),
    };
  });
  const appointments: Appointment[] = appointmentRows.map((x) => {
    const start = new Date(x.starts_at),
      end = new Date(x.ends_at),
      c = customerMap.get(x.customer_id),
      s = serviceMap.get(x.service_id),
      minutes = Math.max(
        1,
        Math.round((end.getTime() - start.getTime()) / 60000),
      );
    return {
      id: x.id,
      customerId: x.customer_id,
      serviceId: x.service_id,
      customer: c?.full_name ?? "Unknown customer",
      service: s?.name ?? "Service",
      date: start.toISOString().slice(0, 10),
      time: start.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
      duration: `${minutes} min`,
      durationMinutes: minutes,
      location: x.location ?? c?.location ?? "",
      technician: x.assigned_to
        ? (profiles.get(x.assigned_to) ?? "Assigned")
        : "Unassigned",
      status: title(x.status) as Appointment["status"],
    };
  });
  const subscription = subscriptionResult.data,
    cycle = cycleResult.data;
  const integration = integrationResult.data,
    configuration = configurationObject(integration?.configuration);
  const whatsappIntegration = integration
    ? {
        id: integration.id,
        provider: integration.provider,
        status: integration.status,
        phoneNumber:
          typeof configuration.phone_number === "string"
            ? configuration.phone_number
            : "Not configured",
        phoneNumberId:
          typeof configuration.phone_number_id === "string"
            ? configuration.phone_number_id
            : "",
        recipientId:
          typeof configuration.recipient_id === "string"
            ? configuration.recipient_id
            : "",
        connectedAt:
          typeof configuration.connected_at === "string"
            ? configuration.connected_at
            : integration.created_at,
        lastActivity: integration.last_synced_at ?? integration.updated_at,
        verifyTokenConfigured: configuration.verify_token_configured === true,
      }
    : null;
  const settings = settingsResult.data;
  const activeOrganization = orgs.find((org) => org.id === organizationId);
  const currentProfile = profileRows.find(
    (profile) => profile.id === session.user.id,
  );
  const localization = {
    countryCode: activeOrganization?.country_code ?? "US",
    currencyCode: activeOrganization?.currency_code ?? "USD",
    locale: activeOrganization?.locale ?? "en-US",
    timezone: activeOrganization?.timezone ?? "UTC",
    timeFormat: (currentProfile?.time_format === "24h" ? "24h" : "12h") as
      "12h" | "24h",
  };
  return {
    organizationId,
    userId: session.user.id,
    userName:
      profiles.get(session.user.id) ??
      session.user.user_metadata?.full_name ??
      session.user.user_metadata?.name ??
      session.user.email?.split("@")[0] ??
      "there",
    role: session.active.role,
    workspaces: session.memberships.map((m) => {
      const org = orgs.find((o) => o.id === m.organization_id);
      return {
        organizationId: m.organization_id,
        name: org?.name ?? "Workspace",
        slug: org?.slug ?? m.organization_id,
        role: m.role,
      };
    }),
    localization,
    conversations,
    customers,
    leads,
    appointments,
    services,
    notifications: (notificationsResult.data ?? []).map((x) => ({
      id: x.id,
      title: x.title,
      body: x.body,
      time: when(x.created_at),
      read: Boolean(x.read_at),
    })),
    billing:
      subscription && cycle
        ? {
            plan: title(subscription.plan),
            status: title(subscription.status),
            included: cycle.included_conversations,
            used: cycle.used_conversations,
            extraCredits: subscription.extra_conversation_credits,
            extraUsed: cycle.extra_credits_used,
            cycleEndsAt: cycle.ends_at,
          }
        : null,
    analytics:
      analyticsResult.data &&
      !Array.isArray(analyticsResult.data) &&
      typeof analyticsResult.data === "object"
        ? (analyticsResult.data as Record<string, unknown>)
        : null,
    revenue:
      revenueResult.data &&
      !Array.isArray(revenueResult.data) &&
      typeof revenueResult.data === "object"
        ? (revenueResult.data as Record<string, unknown>)
        : null,
    knowledge: (knowledgeResult.data ?? []).map((x) => ({
      id: x.id,
      title: x.title,
      content: x.content,
      category: x.category,
      active: x.active,
      sortOrder: x.sort_order,
    })),
    faqs: (faqsResult.data ?? []).map((x) => ({
      id: x.id,
      question: x.question,
      answer: x.answer,
      active: x.active,
      sortOrder: x.sort_order,
    })),
    members: (membersResult.data ?? []).map((m) => ({
      id: m.id,
      userId: m.user_id,
      name: profiles.get(m.user_id) ?? "Team member",
      email:
        m.user_id === session.user.id
          ? (session.user.email ?? "")
          : "Available in Auth",
      role: title(m.role),
      status: title(m.status),
    })),
    invitations: (invitationsResult.data ?? []).map((i) => ({
      id: i.id,
      email: i.email,
      role: title(i.role),
      status: title(i.status),
      expiresAt: i.expires_at,
    })),
    whatsappIntegration,
    whatsappMetaAvailable:
      process.env.WHATSAPP_PROVIDER === "meta" &&
      Boolean(process.env.META_WHATSAPP_TOKEN?.trim()) &&
      Boolean(process.env.META_PHONE_NUMBER_ID?.trim()) &&
      Boolean(process.env.META_VERIFY_TOKEN?.trim()),
    onboarding: onboardingResult.data
      ? {
          currentStep: onboardingResult.data.current_step,
          completedSteps: onboardingResult.data.completed_steps,
          completedAt: onboardingResult.data.completed_at,
        }
      : null,
    avaSettings: settings
      ? {
          aiName: settings.ai_name,
          tone: settings.tone as "friendly" | "professional" | "casual",
          greetingMessage: settings.greeting_message,
          responseLength: settings.response_length as
            "short" | "balanced" | "detailed",
          emergencyKeywords: settings.emergency_keywords,
        }
      : null,
    training: {
      profile: {
        name: activeOrganization?.name ?? "Workspace",
        description: activeOrganization?.description ?? "",
        ...trainingIndustry(
          activeOrganization?.industry,
          activeOrganization?.industry_custom_name,
        ),
        location: activeOrganization?.location ?? "",
        phone: activeOrganization?.phone ?? "",
        website: activeOrganization?.website ?? "",
        tone: (settings?.tone ?? "professional") as
          "friendly" | "professional" | "casual",
        countryCode: localization.countryCode,
        currencyCode: localization.currencyCode,
        locale: localization.locale,
        timezone: localization.timezone,
      },
      faqs: (businessFaqsResult.data ?? []).map((x) => ({
        id: x.id,
        question: x.question,
        answer: x.answer,
        category: x.category,
        active: x.active,
      })),
      policies: (policiesResult.data ?? []).map((x) => ({
        id: x.id,
        title: x.title,
        content: x.content,
        category: x.category,
        active: x.active,
      })),
      documents: (documentsResult.data ?? []).map((x) => ({
        id: x.id,
        title: x.title,
        content: x.content,
        category: x.category,
        active: x.active,
        updatedAt: x.updated_at,
      })),
      availability: (availabilityResult.data ?? []).map((x) => ({
        id: x.id,
        dayOfWeek: x.day_of_week,
        startTime: x.start_time.slice(0, 5),
        endTime: x.end_time.slice(0, 5),
      })),
    },
  };
}

export const loadWorkspace = cache(loadWorkspaceUncached);
export const loadWorkspaceShell = cache(loadWorkspaceShellUncached);
// Stable shell export contract: export const loadWorkspaceShell=cache(loadWorkspaceShellUncached)
