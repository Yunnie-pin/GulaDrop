import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { App } from "./App"
import "./index.css"
import { startSession } from "./transfer/session"

const root = document.getElementById("root")
if (!root) throw new Error("Missing #root")

window.addEventListener("hashchange", () => location.reload())

createRoot(root).render(
  <StrictMode>
    <App session={startSession(location.hash)} />
  </StrictMode>,
)
