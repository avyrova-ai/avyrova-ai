export type KnowledgeItemType = "faq" | "service" | "business_information" | "policy";
export type KnowledgeConfidence = "high" | "medium" | "low";

export interface KnowledgeItem {
  id: string;
  type: KnowledgeItemType;
  title: string;
  content: string;
  keywords?: string[];
}

export interface RetrievedKnowledgeItem extends KnowledgeItem {
  relevanceScore: number;
}

export interface KnowledgeRetrievalResult {
  question: string;
  items: RetrievedKnowledgeItem[];
  confidence: KnowledgeConfidence;
  recommendHumanTakeover: boolean;
  fallbackMessage?: string;
}
