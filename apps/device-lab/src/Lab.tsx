import "@primer/kit/src/cad.css"
import { GalleryMark, useGalleryTheme, ThemeButton, HUB_URL } from "@primer/kit";
import { DeviceLab } from "./DeviceLab";

/** Device Lab: one header, one lab. */
export function Lab() {
  const [dark, setDark] = useGalleryTheme();
  return (
    <div className="lab" data-demo="device-lab">
      <header className="lab-head">
        <GalleryMark slug="device-lab" />
        <div>
          <h1>Device Lab</h1>
          <p>Open a STEP assembly · take it apart · cut it open</p>
        </div>
        <span className="lab-spacer" />
        <a className="hub-link" href={HUB_URL} title="Every demo in one place">All demos</a>
        <ThemeButton dark={dark} change={setDark} />
      </header>
      <DeviceLab />
    </div>
  );
}
