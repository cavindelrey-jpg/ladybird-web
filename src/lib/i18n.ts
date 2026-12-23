// Bilingual English/French localization & 3-way Light/Dark/System theme helper.
// Persists per-portal in localStorage and reacts live across all components.

import { useEffect, useState } from "react";
import { BRAND } from "../config/brand";

export type AppLanguage = "system" | "en" | "fr";
export type ThemePreference = "light" | "dark" | "system";

const LANG_KEY = `${BRAND.id}-lang`;

export function getPortalLanguage(): AppLanguage {
  if (typeof window === "undefined") return "system";
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === "en" || saved === "fr" || saved === "system") return saved;
  } catch {
    // ignore storage errors
  }
  return "system";
}

export function resolveIsFrench(lang: AppLanguage): boolean {
  if (lang === "fr") return true;
  if (lang === "en") return false;
  if (typeof navigator !== "undefined") {
    return (navigator.language || "").toLowerCase().startsWith("fr");
  }
  return false;
}

export function setPortalLanguage(lang: AppLanguage): void {
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    // ignore
  }
  if (typeof document !== "undefined") {
    document.documentElement.lang = resolveIsFrench(lang) ? "fr" : "en";
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("portal-lang-change"));
  }
}

export function getThemePreference(): ThemePreference {
  if (typeof window === "undefined") return "light";
  try {
    const saved = localStorage.getItem(BRAND.themeStorageKey);
    if (saved === "dark" || saved === "light" || saved === "system") return saved;
  } catch {
    // ignore
  }
  if (typeof document !== "undefined" && document.documentElement.getAttribute("data-theme") === "dark") {
    return "dark";
  }
  return "light";
}

export function applyThemePreference(pref: ThemePreference): void {
  try {
    localStorage.setItem(BRAND.themeStorageKey, pref);
  } catch {
    // ignore
  }
  const prefersDark =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;
  const resolved = pref === "system" ? (prefersDark ? "dark" : "light") : pref;
  if (typeof document !== "undefined") {
    document.documentElement.setAttribute("data-theme", resolved);
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("portal-theme-change"));
  }
}

export function usePortalLocale() {
  const [language, setLangState] = useState<AppLanguage>(() => getPortalLanguage());

  useEffect(() => {
    const sync = () => setLangState(getPortalLanguage());
    window.addEventListener("portal-lang-change", sync);
    return () => window.removeEventListener("portal-lang-change", sync);
  }, []);

  const isFrench = resolveIsFrench(language);
  const tr = (en: string, fr: string) => (isFrench ? fr : en);
  const setLanguage = (next: AppLanguage) => {
    setLangState(next);
    setPortalLanguage(next);
  };

  return { language, isFrench, tr, setLanguage };
}

const FR_NAV_LABELS: Record<string, string> = {
  Home: "Accueil",
  "Academic Library": "Bibliothèque",
  Library: "Bibliothèque",
  "Past Questions": "Anciens sujets",
  "Past Papers": "Anciens sujets",
  Courses: "Cours",
  "Tests & Quizzes": "Tests & Quiz",
  Tests: "Quiz",
  Magazine: "Magazine",
  Clubs: "Groupes",
  Groups: "Groupes",
  Messages: "Messages",
  Dictionary: "Dictionnaire",
  Bookmarks: "Favoris",
  "Study Plan": "Planning d'étude",
  "School Connect": "Connexion École",
  Announcements: "Annonces",
  Marks: "Notes",
  "My Marks": "Mes Notes",
  "Enter Marks": "Saisir les notes",
  Homework: "Devoirs",
  Timetable: "Emploi du temps",
  Attendance: "Présence",
  Fees: "Frais scolaires",
  "My Children": "Mes enfants",
  "Parent Portal": "Espace Parent",
  Classroom: "Salle de classe",
  "Exam Papers": "Sujets d'examen",
  "Report Cards": "Bulletins",
  "Class Lists": "Listes de classe",
  Admin: "Administration",
  "Admin Console": "Console Admin",
  Settings: "Paramètres",
  Profile: "Profil",
  "Help & Support": "Aide & Support",
  Search: "Rechercher",
  Collapse: "Réduire",
};

export function translateNavLabel(label: string, isFrench: boolean): string {
  if (!isFrench) return label;
  return FR_NAV_LABELS[label] ?? label;
}
