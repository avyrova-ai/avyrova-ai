"use server";
import { z } from "zod";
import { repositoryContext } from "@/repositories/context";
import { KnowledgeDocumentService } from "@/ai/knowledge/document-service";

const id = z.string().uuid();

export async function listKnowledgeDocumentsAction() {
  return new KnowledgeDocumentService().list();
}

export async function createKnowledgeDocumentAction(input: unknown) {
  const { user } = await repositoryContext();
  return new KnowledgeDocumentService().create(input, user.id);
}

export async function updateKnowledgeDocumentAction(documentId: string, input: unknown) {
  return new KnowledgeDocumentService().update(id.parse(documentId), input);
}

export async function deleteKnowledgeDocumentAction(documentId: string) {
  await new KnowledgeDocumentService().remove(id.parse(documentId));
}
