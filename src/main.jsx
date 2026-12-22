import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import { LangProvider } from "./i18n.jsx";
import "./styles.css";
import { warmUpDemos } from "./warmup.js";
import { startTracking } from "./track.js";

createRoot(document.getElementById("root")).render(<LangProvider><App /></LangProvider>);
warmUpDemos();
startTracking();
