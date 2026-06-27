import { Suspense } from "react";
import PageClient from "./PageClient";

export default function Page() {
  return (
    <Suspense
      fallback={
        <p style={{ fontFamily: "monospace", padding: 12 }}>Loading…</p>
      }
    >
      <PageClient />
    </Suspense>
  );
}
