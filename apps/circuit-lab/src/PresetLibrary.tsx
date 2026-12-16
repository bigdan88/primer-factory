import { labStorage, Icon } from "@primer/kit";
import { useState } from "react";
import { loadSaved, makeSaved, savedList, type SavedModel } from "./savedModels";
import { caption, devices, type Part } from "./model";
import { Modal } from "./ModelModal";

export function SavedModels({
  p,
  keep,
  use,
  close,
}: {
  p: Part;
  keep: boolean;
  use: (p: Part) => void;
  close: () => void;
}) {
  const storage = "circuit-lab:models:1:" + p.k;
  const [data, list] = useState<SavedModel[] | null>(() => {
    try {
      return savedList(labStorage.getItem(storage), p.k);
    } catch {
      return null;
    }
  });
  const [name, write] = useState(p.advanced?.nickname ?? "");
  const [message, tell] = useState("");
  const [removing, confirm] = useState("");
  const found = data?.find((q) => q.advanced.nickname.toLowerCase() === name.trim().toLowerCase());
  const [overwriting, allow] = useState(false);
  function store(next: SavedModel[]) {
    labStorage.setItem(storage, JSON.stringify(next));
    list(next);
    confirm("");
    allow(false);
  }
  function save() {
    if (!data || !name.trim()) return;
    if (found && !overwriting) {
      allow(true);
      return;
    }
    try {
      const model = makeSaved(p, name);
      store([model, ...data.filter((q) => q !== found)]);
      use({ ...p, advanced: model.advanced });
    } catch {
      tell("Could not save. Check the name and available browser storage.");
    }
  }
  return (
    <Modal label="My presets" close={close} extra="mc-saved">
      <header className="mc-header">
        <div className="mc-list-icon">
          <Icon name="copy" size={22} />
        </div>
        <div>
          <span className="mc-kicker">{devices[p.k][0]}</span>
          <h2>My presets</h2>
        </div>
        <button type="button" className="mc-close" aria-label="Close presets" onClick={close}>
          <Icon name="close" />
        </button>
      </header>
      <div className="mc-store">
        <p>
          Save this preview in this browser for another {devices[p.k][0].toLowerCase()}. Each part gets an independent
          copy. The circuit changes only when you apply the model.
        </p>
        <div className="mc-save">
          <input
            className="mc-find"
            aria-label="Preset name"
            placeholder="Name this preset…"
            maxLength={40}
            value={name}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                save();
              }
            }}
            onChange={(e) => {
              write(e.target.value);
              allow(false);
              confirm("");
              tell("");
            }}
          />
          <button type="button" className="mc-primary" onClick={save} disabled={!data || !name.trim()}>
            {found ? (overwriting ? "Confirm replace" : "Replace…") : "Save preset"}
          </button>
        </div>
        {(!data || message) && (
          <p role="alert">{message || "Stored presets could not be opened. The original data is preserved."}</p>
        )}
        {!!data?.length && <h3>Saved for this component</h3>}
        {data?.map((item) => {
          const key = item.advanced.nickname;
          return (
            <div className="mc-saved-row" key={key}>
              <button type="button" onClick={() => use(loadSaved(p, item, keep))}>
                <span>
                  <b>{key}</b>
                  <span>
                    {item.advanced.preset ?? "Custom"} · {caption({ ...p, v: item.v })}
                  </span>
                </span>
                <Icon name="chevron" size={15} />
              </button>
              <button
                type="button"
                aria-label={(removing === key ? "Confirm remove " : "Remove ") + key}
                onClick={() => {
                  if (removing !== key) {
                    confirm(key);
                    allow(false);
                    return;
                  }
                  try {
                    store(data.filter((q) => q !== item));
                  } catch {
                    tell("Could not remove this preset.");
                  }
                }}
              >
                {removing === key ? "Remove?" : <Icon name="close" size={14} />}
              </button>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}
