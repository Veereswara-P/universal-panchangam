import { Suspense } from "react";
import { TopNav } from "@/components/panchang/TopNav";
import { FestivalCatalogView } from "@/components/panchang/FestivalCatalogView";

export default function FestivalCatalogPage() {
  return (
    <Suspense>
      <div style={{ minHeight: "100vh", background: "var(--pg-bg)", color: "var(--pg-ink)" }}>
        <TopNav hideLocation />
        <main>
          <FestivalCatalogView />
        </main>
      </div>
    </Suspense>
  );
}
