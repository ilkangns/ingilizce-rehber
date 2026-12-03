// Açık / koyu / sistem teması
import { state } from "./store.js";
export function applyTheme() {
  const t = state().settings.theme;
  const root = document.documentElement;
  if (t === "light" || t === "dark") root.dataset.theme = t; else delete root.dataset.theme;
  const dark = t === "dark" || (t === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  const btn = document.getElementById("themeBtn");
  if (btn) { btn.setAttribute("aria-label", dark ? "Açık temaya geç" : "Koyu temaya geç"); btn.dataset.mode = dark ? "dark" : "light"; }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = dark ? "#141114" : "#ffffff";
}
export function toggleTheme() {
  const s = state().settings;
  const dark = s.theme === "dark" || (s.theme === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  s.theme = dark ? "light" : "dark";
}
