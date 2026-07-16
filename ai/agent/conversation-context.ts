import type { AIMessage, AvaConfiguration, AvaContext } from "../types";

export interface AvaContextInput extends Omit<AvaContext, "messages"> { messages: AIMessage[]; }

export function buildAvaContext(input: AvaContextInput): AvaContext {
  return {
    ...input,
    messages: input.messages.filter(message => message.content.trim().length > 0).map(message => ({ ...message, content: message.content.trim() })),
    appointments: [...input.appointments].sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    rules: normalizeAvaConfiguration(input.rules),
  };
}

export function createAvaConfiguration(input: Partial<AvaConfiguration> = {}): AvaConfiguration {
  return normalizeAvaConfiguration({
    name: input.name ?? "Ava",
    personality: input.personality ?? "friendly",
    responseStyle: input.responseStyle ?? "balanced",
    greetingMessage: input.greetingMessage ?? "Hi! I’m Ava, your AI receptionist. How can I help today?",
    emergencyKeywords: input.emergencyKeywords ?? ["gas leak", "fire", "sparking", "carbon monoxide"],
    handoffRules: input.handoffRules ?? ["Customer asks for a human", "Emergency keywords detected"],
    informationToCollect: input.informationToCollect ?? ["Full name", "Phone number", "Service address"],
    aiEnabled: input.aiEnabled ?? true,
  });
}

function normalizeAvaConfiguration(configuration: AvaConfiguration): AvaConfiguration {
  return {
    ...configuration,
    name: configuration.name.trim() || "Ava",
    emergencyKeywords: unique(configuration.emergencyKeywords),
    handoffRules: unique(configuration.handoffRules),
    informationToCollect: unique(configuration.informationToCollect),
  };
}

const unique = (values: string[]) => [...new Set(values.map(value => value.trim()).filter(Boolean))];
