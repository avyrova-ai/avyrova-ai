import type { AvaBusinessContext } from "../types";
import type { KnowledgeItem, KnowledgeItemType } from "./knowledge-types";

/** A future Supabase-backed implementation can satisfy this boundary without changing Ava. */
export interface KnowledgeService {
  list(business: AvaBusinessContext): Promise<KnowledgeItem[]>;
}

/** Maps the existing Knowledge Base context into searchable, typed knowledge records. */
export class ContextKnowledgeService implements KnowledgeService {
  async list(business: AvaBusinessContext): Promise<KnowledgeItem[]> {
    return (business.knowledge ?? []).filter(entry => entry.title.trim() && entry.content.trim()).map((entry, index) => ({
      id: `${business.organizationId}:knowledge:${index}`,
      type: classify(entry.title, entry.content),
      title: entry.title.trim(),
      content: entry.content.trim(),
      keywords: terms(`${entry.title} ${entry.content}`).slice(0, 12),
    }));
  }
}

const classify = (title: string, content: string): KnowledgeItemType => {
  const value = `${title} ${content}`.toLowerCase();
  if (/faq|frequently asked|question/.test(value)) return "faq";
  if (/service|price|pricing|repair|install|cleaning|plumbing/.test(value)) return "service";
  if (/policy|cancellation|refund|terms|emergency/.test(value)) return "policy";
  return "business_information";
};

const terms = (value: string) => value.toLowerCase().match(/[a-z0-9]+/g) ?? [];
