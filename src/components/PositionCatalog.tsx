import { Copy, Save } from "lucide-react";
import { useState } from "react";
import CloseButton from "./CloseButton";
import type { PieceRenderObject } from "react-chessboard";
import { parseFenParts } from "../lib/fenEditor";
import { useI18n } from "../hooks/useI18n";
import { defaultSubtitle, type SavedPosition } from "../lib/positionCatalog";

/** Static thumbnail of a position (squares and pieces of the active theme). */
export function FenThumbnail({ fen, pieces, flipped = false }: { fen: string; pieces: PieceRenderObject; /** Black's view (board flipped). */ flipped?: boolean }) {
  const { t } = useI18n();
  const parts = parseFenParts(fen);
  if (!parts) return null;
  const cells = parts.board.flatMap((row, r) =>
    row.map((piece, c) => {
      const key = piece ? `${piece === piece.toUpperCase() ? "w" : "b"}${piece.toUpperCase()}` : null;
      return (
        <span key={`${r}-${c}`} className={(r + c) % 2 === 0 ? "light" : "dark"}>
          {key && pieces[key]?.()}
        </span>
      );
    }),
  );
  return (
    <div className="fen-thumb" role="img" aria-label={t("catalog.thumbnail")}>
      {flipped ? cells.reverse() : cells}
    </div>
  );
}

type PositionCatalogProps = {
  positions: SavedPosition[];
  /** FEN of the position being edited, or null if it is invalid. */
  currentFen: string | null;
  pieces: PieceRenderObject;
  onSave: (title: string, subtitle: string, tag: string) => void;
  /** Replaces the open position (board and texts). */
  onUpdate: (id: string, title: string, subtitle: string, tag: string) => void;
  onLoad: (position: SavedPosition) => void;
  /** Catalogue position currently open in the editor. */
  activeId: string | null;
  onDelete: (id: string) => void;
};

export default function PositionCatalog({ positions, currentFen, pieces, onSave, onLoad, onDelete, activeId, onUpdate }: PositionCatalogProps) {
  const { t } = useI18n();
  // An open position pre-fills the form: it updates it or creates a copy.
  const active = positions.find((item) => item.id === activeId);
  const [title, setTitle] = useState(active?.title ?? "");
  const [subtitle, setSubtitle] = useState(active?.subtitle ?? "");
  const [tag, setTag] = useState(active?.tag ?? "");
  const [filter, setFilter] = useState("");
  // Labels already in use by the saved positions.
  const knownTags = [...new Set(positions.map((item) => item.tag).filter(Boolean))];
  const shown = filter ? positions.filter((item) => item.tag === filter) : positions;

  const save = () => {
    onSave(title, subtitle, tag);
    setTitle("");
    setSubtitle("");
    setTag("");
  };

  return (
    <div className="position-catalog">
      <form
        className="position-save"
        onSubmit={(event) => {
          event.preventDefault();
          if (!currentFen) return;
          if (active) onUpdate(active.id, title, subtitle, tag);
          else save();
        }}
      >
        {currentFen && <FenThumbnail fen={currentFen} pieces={pieces} />}
        <div className="position-save-fields">
          <label className="position-field floating">
            <span>{t("catalog.title")}</span>
            <input type="text" value={title} placeholder={t("catalog.optional")} maxLength={80} onChange={(event) => setTitle(event.target.value)} />
          </label>
          <label className="position-field floating">
            <span>{t("catalog.subtitle")}</span>
            <input type="text" value={subtitle} placeholder={currentFen ? t("catalog.byDefault", { value: defaultSubtitle(currentFen) }) : t("catalog.optional")} maxLength={120} onChange={(event) => setSubtitle(event.target.value)} />
          </label>
          <div className="position-field" role="group" aria-label={t("catalog.tag")}>
            {knownTags.length > 0 && <div className="position-tags">
              {knownTags.map((name) => (
                <button key={name} type="button" className="position-tag" aria-pressed={tag === name} onClick={() => setTag(tag === name ? "" : name)}>{name}</button>
              ))}
            </div>}
            <label className="position-field floating">
              <span>{t("catalog.tag")}</span>
              <input type="text" value={tag} placeholder={t(knownTags.length ? "catalog.tagPlaceholder" : "catalog.optional")} aria-label={t("catalog.tagCustom")} maxLength={40} onChange={(event) => setTag(event.target.value)} />
            </label>
          </div>
          <button type="submit" className="primary-button" disabled={!currentFen}><Save size={15} aria-hidden="true" />{active ? t("catalog.update") : t("catalog.save")}</button>
          {active && <button type="button" className="secondary-button" title={t("catalog.saveNewTitle")} disabled={!currentFen} onClick={save}><Copy size={15} aria-hidden="true" />{t("catalog.saveNew")}</button>}
        </div>
      </form>
      <h3 className="position-list-title">{t("catalog.saved")} <span>{positions.length}</span></h3>
      {knownTags.length > 0 && (
        <div className="position-tags" role="group" aria-label={t("catalog.filterTag")}>
          <button type="button" className="position-tag" aria-pressed={filter === ""} onClick={() => setFilter("")}>{t("catalog.all")}</button>
          {knownTags.map((name) => (
            <button key={name} type="button" className="position-tag" aria-pressed={filter === name} onClick={() => setFilter(filter === name ? "" : name)}>{name}</button>
          ))}
        </div>
      )}
      {shown.length === 0
        ? <div className="training-empty"><p>{positions.length === 0 ? t("catalog.none") : t("catalog.noneTag")}</p></div>
        : (
          <ul className="position-list">
            {shown.map((item) => (
              <li key={item.id}>
                <button type="button" className={`position-card${item.id === activeId ? " active" : ""}`} aria-current={item.id === activeId} onClick={() => onLoad(item)} title={t("catalog.load")}>
                  <FenThumbnail fen={item.fen} pieces={pieces} />
                  <span className="position-card-text">
                    <strong>{item.id === activeId && <span className="position-open">{t("catalog.open")} · </span>}{item.title || t("position.untitled")}</strong>
                    {item.subtitle && <small>{item.subtitle}</small>}
                    {item.tag && <span className="position-tag-badge">{item.tag}</span>}
                  </span>
                </button>
                <CloseButton className="position-delete" label={t("catalog.deleteNamed", { title: item.title || t("catalog.thePosition") })} title={t("catalog.delete")} onClick={() => onDelete(item.id)} />
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
