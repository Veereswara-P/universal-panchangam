"use client";

import React, { Suspense } from "react";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { PrintedLayoutView } from "@/components/panchang/PrintedLayoutView";

export default function PrintedLayoutPage() {
  return (
    <ErrorBoundary fallbackTitle="Printed Layout Page Error">
      <Suspense fallback={<div style={{ padding: "3rem", textAlign: "center" }}>Loading Printed Layout...</div>}>
        <PrintedLayoutView />
      </Suspense>
    </ErrorBoundary>
  );
}
