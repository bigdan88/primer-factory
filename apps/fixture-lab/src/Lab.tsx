import "@primer/kit/src/cad.css"
import { GalleryMark, useGalleryTheme, ThemeButton, HUB_URL } from "@primer/kit";
import { FixtureLab } from "./App";

/** Fixture Lab: one header, one lab. */
export function Lab() {
  const [dark, setDark] = useGalleryTheme();
  return (
    <div className="lab" data-demo="fixture-lab">
      <header className="lab-head">
        <GalleryMark slug="fixture-lab" />
        <div>
          <h1>Fixture Lab</h1>
          <p>An Altium board → a bed-of-nails fixture to CNC</p>
        </div>
        <span className="lab-spacer" />
        <a className="hub-link" href={HUB_URL} title="Every demo in one place">All demos</a>
        <ThemeButton dark={dark} change={setDark} />
      </header>
      <FixtureLab />
    </div>
  );
}
