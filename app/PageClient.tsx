"use client";

import { useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";

// Load the heavy component (MediaPipe WASM) only on the client
const HandGestureDemo = dynamic(
  () => import("./components/HandGestureDemo"),
  { ssr: false, loading: () => <p style={{ fontFamily: "monospace", padding: 12 }}>初始化中…</p> }
);

export default function PageClient() {
  const params = useSearchParams();
  const debugMode = params.has("debug");

  return <HandGestureDemo debugMode={debugMode} />;
}
