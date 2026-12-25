import { Moon, Sun } from "lucide-react"
import { LOCALES, setLocale, useLocale, useMessages } from "../lib/i18n"
import { setTheme, useTheme } from "../lib/theme"

export function Header({ info }: { info?: string }) {
  const t = useMessages()
  const locale = useLocale()
  const dark = useTheme() === "dark"
  const ThemeIcon = dark ? Sun : Moon

  return (
    <header className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <img src="/icon.svg" alt="" className="size-10 md:size-13" />
        <h1 className="text-[22px] font-semibold md:text-[28px]">GulaDrop</h1>
      </div>
      <div className="flex items-center gap-1 md:gap-2.5">
        {info && <span className="mr-3.5 hidden text-lg font-medium md:inline">{info}</span>}
        <fieldset className="flex">
          <legend className="sr-only">{t.language}</legend>
          {LOCALES.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={option === locale}
              onClick={() => setLocale(option)}
              className="size-11 cursor-pointer rounded-2xl font-medium uppercase aria-pressed:bg-ink aria-pressed:text-page"
            >
              {option}
            </button>
          ))}
        </fieldset>
        <button
          type="button"
          aria-label={dark ? t.themeToLight : t.themeToDark}
          onClick={() => setTheme(dark ? "light" : "dark")}
          className="grid size-11 cursor-pointer place-items-center rounded-full"
        >
          <ThemeIcon aria-hidden="true" className="size-5" strokeWidth={2.2} />
        </button>
      </div>
    </header>
  )
}
