import type { AIMessage } from "../types";

export type MemoryScope = "short_term" | "conversation" | "customer";

export interface MemoryRecord {
  scope: MemoryScope;
  key: string;
  messages: AIMessage[];
  updatedAt: string;
}

/** Persistence boundary for future database-backed memory. */
export interface MemoryManager {
  read(scope: MemoryScope, key: string): Promise<MemoryRecord | null>;
  append(scope: MemoryScope, key: string, message: AIMessage): Promise<void>;
  clear(scope: MemoryScope, key: string): Promise<void>;
}

export class InMemoryMemoryManager implements MemoryManager {
  private readonly records = new Map<string, MemoryRecord>();
  async read(scope: MemoryScope, key: string): Promise<MemoryRecord | null> { return this.records.get(this.id(scope, key)) ?? null; }
  async append(scope: MemoryScope, key: string, message: AIMessage): Promise<void> {
    const id = this.id(scope, key); const existing = this.records.get(id);
    this.records.set(id, { scope, key, messages: [...(existing?.messages ?? []), message], updatedAt: new Date().toISOString() });
  }
  async clear(scope: MemoryScope, key: string): Promise<void> { this.records.delete(this.id(scope, key)); }
  private id(scope: MemoryScope, key: string) { return `${scope}:${key}`; }
}
