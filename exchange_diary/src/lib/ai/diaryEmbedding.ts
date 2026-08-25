import "server-only";

const EMBEDDING_DIMENSIONS = 384;
const DEFAULT_EMBEDDING_MODEL = "intfloat/multilingual-e5-small";

function embeddingModel() {
  return process.env.HUGGINGFACE_EMBEDDING_MODEL || DEFAULT_EMBEDDING_MODEL;
}

function readEmbedding(payload: unknown): number[] | null {
  if (!Array.isArray(payload)) {
    return null;
  }

  const values = Array.isArray(payload[0]) ? payload[0] : payload;
  if (
    values.length !== EMBEDDING_DIMENSIONS ||
    !values.every((value) => typeof value === "number" && Number.isFinite(value))
  ) {
    return null;
  }

  return values as number[];
}

export async function generateDiaryEmbedding(text: string) {
  const token = process.env.HUGGINGFACE_API_KEY;
  if (!token) {
    return null;
  }

  try {
    const response = await fetch(
      `https://router.huggingface.co/hf-inference/models/${embeddingModel()}/pipeline/feature-extraction`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          inputs: `passage: ${text}`,
          normalize: true,
          truncate: true,
        }),
        cache: "no-store",
      },
    );

    if (!response.ok) {
      return null;
    }

    return readEmbedding(await response.json());
  } catch {
    return null;
  }
}

