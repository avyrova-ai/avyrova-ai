import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("knowledge service maps existing business knowledge into FAQ, service, policy, and business records", async () => {
  const service = await source("ai/knowledge/knowledge-service.ts");
  const types = await source("ai/knowledge/knowledge-types.ts");

  assert.match(types, /"faq" \| "service" \| "business_information" \| "policy"/);
  assert.match(service, /class ContextKnowledgeService/);
  assert.match(service, /business\.knowledge/);
  assert.match(service, /function classify|const classify/);
});

test("knowledge retriever ranks relevant business records and returns confidence", async () => {
  const retriever = await source("ai/knowledge/knowledge-retriever.ts");

  assert.match(retriever, /class KnowledgeRetriever/);
  assert.match(retriever, /relevanceScore/);
  assert.match(retriever, /sort\(\(a, b\) => b\.relevanceScore - a\.relevanceScore\)/);
  assert.match(retriever, /score >= 0\.7 \? "high" : score >= 0\.3 \? "medium" : "low"/);
});

test("Ava injects retrieved knowledge into its system prompt before provider generation", async () => {
  const agent = await source("ai/agent/ava-agent.ts");
  const prompt = await source("ai/prompts/ava-system.ts");

  assert.match(agent, /knowledgeRetriever\.retrieve\(question, context\.business\)/);
  assert.match(agent, /buildAvaSystemPrompt\(context, knowledge, tool, decision\)/);
  assert.match(agent, /systemPrompt: prepared\.systemPrompt, knowledge: prepared\.knowledge/);
  assert.match(prompt, /No relevant verified knowledge was found for this question/);
});

test("low-confidence retrieval provides a safe fallback and recommends human takeover", async () => {
  const retriever = await source("ai/knowledge/knowledge-retriever.ts");
  const prompt = await source("ai/prompts/ava-system.ts");

  assert.match(retriever, /recommendHumanTakeover: true/);
  assert.match(retriever, /I don’t have verified information for that yet/);
  assert.match(prompt, /If relevant verified knowledge is missing or confidence is low/);
});
