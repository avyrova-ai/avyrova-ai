import type { AvaBusinessContext } from "../types";
import type { KnowledgeService } from "./knowledge-service";
import type { KnowledgeConfidence, KnowledgeRetrievalResult } from "./knowledge-types";

const ignoredTerms = new Set(["a", "an", "and", "are", "can", "do", "for", "i", "is", "me", "of", "the", "to", "what", "with", "you", "your"]);

export class KnowledgeRetriever {
  constructor(private readonly service: KnowledgeService, private readonly limit = 4) {}

  async retrieve(question: string, business: AvaBusinessContext): Promise<KnowledgeRetrievalResult> {
    const normalizedQuestion = question.trim();
    const queryTerms = terms(normalizedQuestion).filter(term => !ignoredTerms.has(term));
    if (!queryTerms.length) return fallback(normalizedQuestion);
    const candidates = await this.service.list(business);
    const items = candidates.map(item => ({ ...item, relevanceScore: score(queryTerms, item.title, item.content, item.keywords ?? []) })).filter(item => item.relevanceScore > 0).sort((a, b) => b.relevanceScore - a.relevanceScore).slice(0, this.limit);
    const confidence = confidenceFor(items[0]?.relevanceScore ?? 0);
    return confidence === "low" ? { ...fallback(normalizedQuestion), items } : { question: normalizedQuestion, items, confidence, recommendHumanTakeover: false };
  }
}

const terms = (value: string) => value.toLowerCase().match(/[a-z0-9]+/g) ?? [];
const score = (query: string[], title: string, content: string, keywords: string[]) => {
  const titleTerms = new Set(terms(title)), contentTerms = new Set(terms(content)), keywordTerms = new Set(keywords.map(keyword => keyword.toLowerCase()));
  const titleMatches = query.filter(term => titleTerms.has(term)).length / query.length;
  const contentMatches = query.filter(term => contentTerms.has(term)).length / query.length;
  const keywordMatches = query.filter(term => keywordTerms.has(term)).length / query.length;
  return Number((titleMatches * 0.6 + contentMatches * 0.25 + keywordMatches * 0.15).toFixed(2));
};
const confidenceFor = (score: number): KnowledgeConfidence => score >= 0.7 ? "high" : score >= 0.3 ? "medium" : "low";
const fallback = (question: string): KnowledgeRetrievalResult => ({ question, items: [], confidence: "low", recommendHumanTakeover: true, fallbackMessage: "I don’t have verified information for that yet. I can ask a team member to help." });
