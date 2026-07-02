import { createRoot } from "react-dom/client";
import { registerSW } from 'virtual:pwa-register';
import App from "./App.tsx";
import "./index.css";
import "./styles/maker-fonts";
import { initializeMasterData } from "./utils/initializeData";

// Initialize default master data
initializeMasterData();

// Register service worker for PWA
registerSW({ immediate: true });

createRoot(document.getElementById("root")!).render(<App />);
