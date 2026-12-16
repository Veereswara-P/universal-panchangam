import { Suspense } from "react";
import { PanchangApp } from "@/components/panchang/PanchangApp";

export default function Page() {
  return (
    <Suspense>
      <PanchangApp />
    </Suspense>
  );
}
