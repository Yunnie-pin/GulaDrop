import { createPreference } from "./preference"

export type Theme = "light" | "dark"

const preference = createPreference<Theme>({
  key: "guladrop:theme",
  values: ["light", "dark"],
  fallback: () => (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"),
  apply: (theme) => {
    document.documentElement.dataset.theme = theme
  },
})

export const useTheme = preference.use
export const setTheme = preference.set
