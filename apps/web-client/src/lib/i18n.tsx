"use client";

import React, { createContext, useContext, useState, useEffect, useMemo, ReactNode } from "react";
import enMessages from "../../messages/en.json";
import teMessages from "../../messages/te.json";
import teEnMessages from "../../messages/te-en.json";

export type Lang = "en" | "te" | "te-en";

type Messages = typeof enMessages;

const MESSAGES_MAP: Record<Lang, Messages> = {
  en: enMessages as Messages,
  te: teMessages as unknown as Messages,
  "te-en": teEnMessages as unknown as Messages,
};

interface I18nContextType {
  lang: Lang;
  setLang: (lang: Lang) => void;
  messages: Messages;
}

const I18nContext = createContext<I18nContextType | undefined>(undefined);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("te");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("pg-lang") as Lang;
      if (saved && (saved === "en" || saved === "te" || saved === "te-en")) {
        setLangState(saved);
      }
    } catch {
      // ignore
    }
  }, []);

  const setLang = (newLang: Lang) => {
    setLangState(newLang);
    try {
      localStorage.setItem("pg-lang", newLang);
    } catch {
      // ignore
    }
  };

  const messages = MESSAGES_MAP[lang] || MESSAGES_MAP.en;

  const value = useMemo(() => ({ lang, setLang, messages }), [lang, messages]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useLocale(): Lang {
  const ctx = useContext(I18nContext);
  return ctx ? ctx.lang : "te";
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used within an I18nProvider");
  }
  return ctx;
}

export type TranslationFn = {
  (key: string, params?: Record<string, string | number>): string;
  rich(
    key: string,
    values?: Record<string, ReactNode | ((chunks: ReactNode) => ReactNode)>
  ): ReactNode;
};

export function useTranslations(namespace?: string): TranslationFn {
  const { messages } = useI18n();

  const resolveScope = (root: any, ns?: string): any => {
    if (!ns) return root;
    let curr = root;
    for (const part of ns.split(".")) {
      curr = curr?.[part];
    }
    return curr ?? {};
  };

  const getRawValue = (key: string): string => {
    let scope: any = resolveScope(messages, namespace);

    const parts = key.split(".");
    let val: any = scope;
    for (const part of parts) {
      val = val?.[part];
    }

    if (val == null || typeof val !== "string") {
      let fallbackScope: any = resolveScope(enMessages, namespace);
      let fallbackVal: any = fallbackScope;
      for (const part of parts) {
        fallbackVal = fallbackVal?.[part];
      }
      val = typeof fallbackVal === "string" ? fallbackVal : key;
    }
    return val;
  };

  const t = (key: string, params?: Record<string, string | number>): string => {
    let val = getRawValue(key);

    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        val = val.replace(new RegExp(`\\{${k}\\}`, "g"), String(v));
      });
    }

    return val;
  };

  t.rich = (
    key: string,
    values?: Record<string, ReactNode | ((chunks: ReactNode) => ReactNode)>
  ): ReactNode => {
    let raw = getRawValue(key);
    if (!values) return raw;

    // Replace plain parameter tokens first, e.g. {error}
    Object.entries(values).forEach(([k, v]) => {
      if (typeof v !== "function") {
        raw = raw.replace(new RegExp(`\\{${k}\\}`, "g"), String(v));
      }
    });

    // Parse tag placeholders like <tag>content</tag>
    const regex = /<(\w+)>(.*?)<\/\1>/g;
    const elements: ReactNode[] = [];
    let lastIdx = 0;
    let match: RegExpExecArray | null;

    let index = 0;
    while ((match = regex.exec(raw)) !== null) {
      if (match.index > lastIdx) {
        elements.push(raw.substring(lastIdx, match.index));
      }
      const tagName = match[1]!;
      const content = match[2]!;
      const formatter = values[tagName];

      if (typeof formatter === "function") {
        elements.push(<React.Fragment key={index++}>{formatter(content)}</React.Fragment>);
      } else {
        elements.push(content);
      }
      lastIdx = regex.lastIndex;
    }

    if (lastIdx < raw.length) {
      elements.push(raw.substring(lastIdx));
    }

    return <>{elements}</>;
  };

  return t as TranslationFn;
}
