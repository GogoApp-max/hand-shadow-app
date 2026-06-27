"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import {
  FilesetResolver,
  HandLandmarker,
  type NormalizedLandmark,
} from "@mediapipe/tasks-vision";
import {
  normalizeLandmarks,
  cosineSimilarity,
  PALM_INDICES,
  FINGER_CHAINS,
  getLineWidth,
} from "@/app/lib/handUtils";
import { GESTURES } from "@/app/lib/gestures";

const MATCH_THRESHOLD = 0.92;
const MATCH_FRAMES_REQUIRED = 15;
const SILHOUETTE_COLOR = "#1a1a2e";

interface StatusState {
  similarity: number;
  gestureIdx: number;
  successMsg: string | null;
  matchFrames: number;
}

function drawSilhouette(
  ctx: CanvasRenderingContext2D,
  landmarks: NormalizedLandmark[],
  canvasWidth: number,
  canvasHeight: number
) {
  // Convert normalized [0,1] coords to canvas pixels
  const pt = (idx: number): [number, number] => [
    landmarks[idx].x * canvasWidth,
    landmarks[idx].y * canvasHeight,
  ];

  const lw = getLineWidth(
    landmarks.map((l) => ({ x: l.x, y: l.y })),
    canvasWidth
  );

  ctx.save();
  ctx.fillStyle = SILHOUETTE_COLOR;
  ctx.strokeStyle = SILHOUETTE_COLOR;
  ctx.lineWidth = lw;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Palm polygon
  ctx.beginPath();
  const [px0, py0] = pt(PALM_INDICES[0]);
  ctx.moveTo(px0, py0);
  for (let i = 1; i < PALM_INDICES.length; i++) {
    const [px, py] = pt(PALM_INDICES[i]);
    ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  // Finger chains
  for (const chain of FINGER_CHAINS) {
    ctx.beginPath();
    const [sx, sy] = pt(chain[0]);
    ctx.moveTo(sx, sy);
    for (let i = 1; i < chain.length; i++) {
      const [ex, ey] = pt(chain[i]);
      ctx.lineTo(ex, ey);
    }
    ctx.stroke();
  }

  ctx.restore();
}

export default function HandGestureDemo({ debugMode }: { debugMode: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const animFrameRef = useRef<number>(0);
  const matchFramesRef = useRef(0);
  const gestureIdxRef = useRef(0);

  const [status, setStatus] = useState<StatusState>({
    similarity: 0,
    gestureIdx: 0,
    successMsg: null,
    matchFrames: 0,
  });
  const [initError, setInitError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Keep gestureIdxRef in sync so the rAF loop can read it without stale closure
  const updateGestureIdx = useCallback((idx: number) => {
    gestureIdxRef.current = idx;
    setStatus((s) => ({ ...s, gestureIdx: idx, successMsg: null }));
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
        );
        const landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          numHands: 1,
        });

        if (cancelled) {
          landmarker.close();
          return;
        }
        landmarkerRef.current = landmarker;

        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user" },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play();

        setLoading(false);
        startLoop();
      } catch (e) {
        if (!cancelled) setInitError(String(e));
      }
    }

    function startLoop() {
      let lastTs = -1;
      let lastHand: NormalizedLandmark[] | null = null;

      function loop() {
        animFrameRef.current = requestAnimationFrame(loop);

        const video = videoRef.current;
        const canvas = canvasRef.current;
        const landmarker = landmarkerRef.current;
        if (!video || !canvas || !landmarker) return;
        if (video.readyState < 2) return;

        // Sync canvas size to actual video resolution
        if (
          canvas.width !== video.videoWidth ||
          canvas.height !== video.videoHeight
        ) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
        }

        const ctx = canvas.getContext("2d")!;

        // Only run detection when there is a new video frame
        const ts = video.currentTime * 1000;
        if (ts !== lastTs) {
          lastTs = ts;

          const result = landmarker.detectForVideo(video, performance.now());
          const hand = result.landmarks?.[0];

          if (hand && hand.length >= 21) {
            lastHand = hand;
          } else {
            // Keep lastHand so we can keep drawing the last known pose;
            // reset match streak only when detection truly drops
            matchFramesRef.current = 0;
            setStatus((s) => ({ ...s, similarity: 0, matchFrames: 0 }));
          }
        }

        // Always redraw from lastHand so the silhouette never disappears between frames
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        if (!lastHand) return;
        const hand = lastHand;

        // Draw silhouette using raw (un-mirrored) coordinates
        drawSilhouette(ctx, hand, canvas.width, canvas.height);

        // Normalize and compute similarity
        const normalized = normalizeLandmarks(
          hand.map((l) => ({ x: l.x, y: l.y }))
        );

        if (debugMode) {
          console.log(
            "[debug] normalized landmarks:",
            JSON.stringify(normalized)
          );
        }

        const gIdx = gestureIdxRef.current;
        const template = GESTURES[gIdx];
        let sim = 0;
        if (template.normalizedLandmarks.length === normalized.length) {
          sim = cosineSimilarity(normalized, template.normalizedLandmarks);
          // Clamp to [0,1] — cosine can return slightly negative for completely opposite poses
          sim = Math.max(0, sim);
        }

        // 15-frame consecutive match check
        if (sim >= MATCH_THRESHOLD) {
          matchFramesRef.current += 1;
        } else {
          matchFramesRef.current = 0;
        }

        const frames = matchFramesRef.current;
        let successMsg: string | null = null;

        if (frames >= MATCH_FRAMES_REQUIRED) {
          matchFramesRef.current = 0;
          successMsg = template.successMessage;
          const nextIdx = (gIdx + 1) % GESTURES.length;
          gestureIdxRef.current = nextIdx;
          setStatus({
            similarity: sim,
            gestureIdx: nextIdx,
            successMsg,
            matchFrames: 0,
          });
        } else {
          setStatus((s) => ({
            ...s,
            similarity: sim,
            gestureIdx: gIdx,
            matchFrames: frames,
          }));
        }
      }

      animFrameRef.current = requestAnimationFrame(loop);
    }

    init();

    return () => {
      cancelled = true;
      cancelAnimationFrame(animFrameRef.current);
      landmarkerRef.current?.close();
      const video = videoRef.current;
      if (video?.srcObject) {
        (video.srcObject as MediaStream).getTracks().forEach((t) => t.stop());
        video.srcObject = null;
      }
    };
  }, [debugMode]);

  const currentGesture = GESTURES[status.gestureIdx];
  const templateReady = currentGesture.normalizedLandmarks.length > 0;

  return (
    <div style={{ fontFamily: "monospace", padding: 12 }}>
      <h2 style={{ margin: "0 0 8px" }}>手影教学 — 可行性验证</h2>

      {initError && (
        <p style={{ color: "red" }}>初始化失败: {initError}</p>
      )}
      {loading && !initError && <p>正在加载 MediaPipe 和摄像头…</p>}

      <div style={{ position: "relative", display: "inline-block" }}>
        {/* Video: mirrored for natural UX */}
        <video
          ref={videoRef}
          playsInline
          muted
          style={{
            display: "block",
            transform: "scaleX(-1)",
            maxWidth: "100vw",
          }}
        />
        {/* Canvas: also mirrored to align with video display */}
        <canvas
          ref={canvasRef}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: "100%",
            height: "100%",
            transform: "scaleX(-1)",
            pointerEvents: "none",
          }}
        />
      </div>

      {/* HUD */}
      <div
        style={{
          marginTop: 8,
          background: "rgba(0,0,0,0.75)",
          color: "#0f0",
          padding: "8px 12px",
          borderRadius: 4,
          lineHeight: 1.8,
          maxWidth: 480,
        }}
      >
        <div>
          目标手势 [{status.gestureIdx + 1}/{GESTURES.length}]:{" "}
          <strong>{currentGesture.name}</strong>
          {!templateReady && (
            <span style={{ color: "#fa0" }}> ⚠️ 模板未填（相似度无效）</span>
          )}
        </div>
        <div style={{ fontSize: "0.85em", color: "#aaa" }}>
          {currentGesture.displayLabel}
        </div>
        <div>
          相似度: <strong>{(status.similarity * 100).toFixed(1)}%</strong>
          <span style={{ color: "#555" }}>
            {" "}
            (阈值 {(MATCH_THRESHOLD * 100).toFixed(0)}%)
          </span>
        </div>
        <div>
          连续帧: {status.matchFrames} / {MATCH_FRAMES_REQUIRED}
          <span
            style={{
              display: "inline-block",
              marginLeft: 8,
              width: 120,
              height: 8,
              background: "#333",
              borderRadius: 4,
              verticalAlign: "middle",
              position: "relative",
              overflow: "hidden",
            }}
          >
            <span
              style={{
                display: "block",
                height: "100%",
                width: `${(status.matchFrames / MATCH_FRAMES_REQUIRED) * 100}%`,
                background:
                  status.matchFrames >= MATCH_FRAMES_REQUIRED ? "#0f0" : "#0af",
                transition: "width 0.05s",
              }}
            />
          </span>
        </div>
        {status.successMsg && (
          <div
            style={{
              marginTop: 6,
              fontSize: "1.4em",
              color: "#ff0",
              fontWeight: "bold",
            }}
          >
            {status.successMsg}
          </div>
        )}
        {debugMode && (
          <div style={{ color: "#f80", fontSize: "0.8em", marginTop: 4 }}>
            DEBUG 模式开启 — 归一化坐标打印到 console
          </div>
        )}
      </div>
    </div>
  );
}
