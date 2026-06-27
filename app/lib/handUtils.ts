export type NormalizedVec = number[]; // 42 values: [x0,y0, x1,y1, ...]

// Landmark 0 = wrist, 9 = middle finger MCP (root)
const WRIST_IDX = 0;
const MIDDLE_MCP_IDX = 9;

export function normalizeLandmarks(
  landmarks: { x: number; y: number }[]
): NormalizedVec {
  const wrist = landmarks[WRIST_IDX];
  const middleMcp = landmarks[MIDDLE_MCP_IDX];

  const dx = middleMcp.x - wrist.x;
  const dy = middleMcp.y - wrist.y;
  const scale = Math.sqrt(dx * dx + dy * dy);

  if (scale < 1e-6) return new Array(42).fill(0);

  const out: number[] = [];
  for (const lm of landmarks) {
    out.push((lm.x - wrist.x) / scale);
    out.push((lm.y - wrist.y) / scale);
  }
  return out;
}

export function cosineSimilarity(a: NormalizedVec, b: NormalizedVec): number {
  if (a.length === 0 || b.length !== a.length) return 0;

  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA < 1e-10 || normB < 1e-10) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

// Palm polygon indices
export const PALM_INDICES = [0, 1, 5, 9, 13, 17] as const;

// Finger joint chains: [mcp, pip, dip, tip]
export const FINGER_CHAINS = [
  [1, 2, 3, 4],    // thumb
  [5, 6, 7, 8],    // index
  [9, 10, 11, 12], // middle
  [13, 14, 15, 16],// ring
  [17, 18, 19, 20],// pinky
] as const;

export function getLineWidth(landmarks: { x: number; y: number }[], canvasWidth: number): number {
  const wrist = landmarks[WRIST_IDX];
  const middleMcp = landmarks[MIDDLE_MCP_IDX];
  const dx = (middleMcp.x - wrist.x) * canvasWidth;
  const dy = (middleMcp.y - wrist.y) * canvasWidth; // intentionally canvasWidth for aspect-ratio-independent scale
  const dist = Math.sqrt(dx * dx + dy * dy);
  return dist * 0.22;
}
