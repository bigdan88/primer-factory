import { createRoot } from "react-dom/client";
import "../../../packages/kit/src/styles.css";
import "./hub.css";
import { Hub } from "./Hub";

createRoot(document.getElementById("root")!).render(<Hub />);
