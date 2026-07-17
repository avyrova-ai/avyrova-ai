/**
 * Deterministic paragraph-aware chunking for knowledge documents.
 * Chunks are the retrieval unit; when pgvector lands, embeddings are computed
 * per chunk without changing this shape.
 */

export interface DocumentChunk {
  index: number;
  content: string;
}

const MAX_CHUNK_CHARACTERS = 1500;
const MIN_CHUNK_CHARACTERS = 40;

export function chunkDocument(content: string): DocumentChunk[] {
  const paragraphs = content.replace(/\r\n/g, "\n").split(/\n{2,}/).map(paragraph => paragraph.trim()).filter(Boolean);
  const chunks: string[] = [];
  let current = "";
  for (const paragraph of paragraphs) {
    if (paragraph.length > MAX_CHUNK_CHARACTERS) {
      if (current) { chunks.push(current); current = ""; }
      chunks.push(...splitLongParagraph(paragraph));
      continue;
    }
    if (current && current.length + paragraph.length + 2 > MAX_CHUNK_CHARACTERS) { chunks.push(current); current = paragraph; }
    else current = current ? `${current}\n\n${paragraph}` : paragraph;
  }
  if (current) chunks.push(current);
  // Merge a trailing fragment that is too small to stand alone.
  if (chunks.length > 1 && chunks[chunks.length - 1].length < MIN_CHUNK_CHARACTERS) {
    const tail = chunks.pop() as string;
    chunks[chunks.length - 1] = `${chunks[chunks.length - 1]}\n\n${tail}`.slice(0, MAX_CHUNK_CHARACTERS * 2);
  }
  return chunks.map((chunk, index) => ({ index, content: chunk.slice(0, 4000) }));
}

function splitLongParagraph(paragraph: string): string[] {
  const sentences = paragraph.match(/[^.!?]+[.!?]*\s*/g) ?? [paragraph];
  const parts: string[] = [];
  let current = "";
  for (const sentence of sentences) {
    if (current && current.length + sentence.length > MAX_CHUNK_CHARACTERS) { parts.push(current.trim()); current = sentence; }
    else current += sentence;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}
