import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./style.css";
import "./auth.css";

ReactDOM.createRoot(document.getElementById("root")).render(<App />);

// Offline support: the service worker keeps the app itself on the phone.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
