// Drop into the row component in your own app. Pass already extracted JSON.
// prepare the model before the click so the launch keeps the user's gesture.
import { fromObservations, launch } from "../dist/index.js";

export function attachSimulation({ button, message, download, source, observations, setup, labUrl }) {
  const result = fromObservations(source, observations, setup);
  const available = result.status === "ready";
  button.disabled = !available;
  download.hidden = !available;
  if (!available) {
    message.textContent = result.issues.map((i) => i.path + " · " + i.message).join("\n");
    return () => {};
  }
  message.textContent = [
    "Added for test · " + (result.fixtureRefs.join(", ") || "none"),
    ...result.warnings,
  ].join("\n");
  const project = URL.createObjectURL(new Blob([result.projectJSON], { type: "application/json" }));
  download.href = project;
  download.download = "snippet.circuit.json";
  const open = () => {
    const outcome = launch(result, labUrl);
    if (outcome.status === "blocked")
      message.textContent = outcome.message + " Open the file in Circuit Lab → Projects.";
  };
  button.addEventListener("click", open);
  // Call on unmount or before replacing this row with another revision.
  return () => {
    button.removeEventListener("click", open);
    URL.revokeObjectURL(project);
    download.removeAttribute("href");
    download.hidden = button.disabled = true;
  };
}
