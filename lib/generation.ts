export const MAX_AUTOMATIC_CONTINUATIONS = 3;
const MIN_OVERLAP = 6;
const MAX_OVERLAP = 180;

export type GenerationEndState = "completed" | "interrupted" | "error";

export function isNormalFinish(reason: string | null | undefined) {
  return reason === "stop" || reason === "end_turn";
}

export function hasNaturalEnding(text: string) {
  return /[。！？…][”’」』）)]?$/.test(text.trim());
}

/** Conservatively removes only an exact beginning/end overlap between two model calls. */
export function appendContinuation(previous: string, continuation: string) {
  if (!previous || !continuation) return previous + continuation;
  const maximum = Math.min(MAX_OVERLAP, previous.length, continuation.length);
  for (let size = maximum; size >= MIN_OVERLAP; size -= 1) {
    if (previous.slice(-size) === continuation.slice(0, size)) return previous + continuation.slice(size);
  }
  return previous + continuation;
}

export function decideGenerationEnd(finishReason: string | null | undefined, content: string): GenerationEndState {
  return isNormalFinish(finishReason) && hasNaturalEnding(content) ? "completed" : "interrupted";
}
