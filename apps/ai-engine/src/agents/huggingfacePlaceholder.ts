/**
 * Placeholder for Hugging Face inference (dedicated endpoint, serverless router, etc.).
 * Keep this isolated so you can swap the completion backend without touching HTTP routes.
 */
export async function huggingfaceGenerate(_input: {
  model: string
  inputs: string
}): Promise<string> {
  return '[hf-placeholder] Wire Hugging Face inference (HTTP) here.'
}
