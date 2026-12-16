"use client";

import { type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/lib/i18n";
import { NAV_CATEGORIES } from "./TopNav";

export interface PageHeaderProps {
  category?: "panchang" | "astronomy" | "tools";
  activeKey?: string;
  titleTe: string;
  titleEn: string;
  subtitleTe?: string;
  subtitleEn?: string;
  badge?: string;
  actions?: ReactNode;
  children?: ReactNode;
}

export function PageHeader({
  category = "panchang",
  activeKey,
  titleTe,
  titleEn,
  subtitleTe,
  subtitleEn,
  badge,
  actions,
  children,
}: PageHeaderProps) {
  const { lang } = useI18n();
  const pathname = usePathname();
  const isTe = lang === "te" || lang === "te-en";

  // Locate current category and its sibling items
  const currentCategory = NAV_CATEGORIES.find((c) => c.key === category) || NAV_CATEGORIES[0];
  const catLabel = isTe ? currentCategory.labelTe : currentCategory.labelEn;

  return (
    <header className="pg-unified-header">
      <div className="pg-unified-header-inner">
        {/* Top Breadcrumb & Category Badge */}
        <div className="pg-unified-header-top">
          <div className="pg-category-badge">
            <span className="pg-badge-icon">{currentCategory.icon}</span>
            <span className="pg-badge-label">{catLabel}</span>
          </div>
          {badge && <span className="pg-status-pill">{badge}</span>}
        </div>

        {/* Main Title & Action Row */}
        <div className="pg-unified-header-main">
          <div className="pg-title-cluster">
            <h1 className="pg-header-title">
              {isTe ? titleTe : titleEn}
              <span className="pg-header-title-sub">
                {isTe ? titleEn : titleTe}
              </span>
            </h1>
            {(subtitleTe || subtitleEn) && (
              <p className="pg-header-subtitle">
                {isTe ? subtitleTe || subtitleEn : subtitleEn || subtitleTe}
              </p>
            )}
          </div>

          {actions && (
            <div className="pg-header-actions">
              {actions}
            </div>
          )}
        </div>

        {/* Horizontal Sister Tabs Switcher (Fitts's Law + Hick's Law) */}
        {currentCategory.items.length > 1 && (
          <nav className="pg-sister-nav" aria-label="Category Sub-Navigation">
            <div className="pg-sister-nav-scroll">
              {currentCategory.items.map((item) => {
                const isSelected = activeKey
                  ? item.key === activeKey
                  : pathname === item.href;
                const itemTitle = isTe ? item.labelTe : item.labelEn;

                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    className={`pg-sister-tab${isSelected ? " pg-sister-tab-active" : ""}`}
                    aria-current={isSelected ? "page" : undefined}
                  >
                    <span className="pg-sister-tab-icon">{item.icon}</span>
                    <span className="pg-sister-tab-label">{itemTitle}</span>
                  </Link>
                );
              })}
            </div>
          </nav>
        )}

        {children}
      </div>
    </header>
  );
}
