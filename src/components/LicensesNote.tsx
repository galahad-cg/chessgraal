import { useEffect, useRef } from "react";
import BackBar from "./BackBar";
import CloseButton from "./CloseButton";
import { L } from "../lib/hints/core";

/** “Licences et crédits” page of the Settings drawer (mandatory: Stockfish is under GPLv3). Board sounds are synthesised (src/lib/boardSound.ts), with no credit to display. Full detail: THIRD_PARTY_LICENSES.md. */
export default function LicensesNote({ onBack, onClose, closeLabel }: { onBack: () => void; onClose: () => void; closeLabel: string }) {
  const credits: Array<{ title: string; text: string }> = [
    { title: L("Moteur d'analyse", "Analysis engine"), text: L("Stockfish 19, adapté au navigateur par Chess.com, LLC (GPL-3.0).", "Stockfish 19, adapted to the browser by Chess.com, LLC (GPL-3.0).") },
    { title: L("Pièces “Table ronde”", "“Round Table” pieces"), text: L("Colin M.L. Burnett (GPL-2.0 ou ultérieure).", "Colin M.L. Burnett (GPL-2.0 or later).") },
    { title: L("Galahad, pièces “Excalibur” et icônes", "Galahad, “Excalibur” pieces and icons"), text: L("Créés pour Chessgraal (GPL-3.0 ou ultérieure).", "Made for Chessgraal (GPL-3.0 or later).") },
    { title: L("Sons et voix", "Sounds and voice"), text: L("Sons de l'échiquier synthétisés par l'application. Voix de Galahad : synthèse vocale d'Android ou du navigateur.", "Board sounds synthesised by the app. Galahad's voice: Android's or the browser's speech synthesis.") },
    { title: L("Ouvertures et problèmes", "Openings and puzzles"), text: L("Base de données ouverte de Lichess (CC0).", "Lichess open database (CC0).") },
    { title: L("Polices", "Fonts"), text: L("Fraunces (© The Fraunces Project Authors) et Inter (© The Inter Project Authors), SIL Open Font License 1.1.", "Fraunces (© The Fraunces Project Authors) and Inter (© The Inter Project Authors), SIL Open Font License 1.1.") },
    { title: L("Bibliothèques", "Libraries"), text: "React, react-chessboard, dnd-kit (MIT) · chess.js (BSD-2) · lucide (ISC) · Capacitor (MIT) · Sentry (MIT) · tslib (0BSD)" },
    { title: L("Rapports d’erreur", "Error reports"), text: L("Sur le site, en cas de plantage, l’erreur, le navigateur et la version sont envoyés à Sentry (serveurs dans l’Union européenne), jamais tes parties.", "After a crash on the website, the error, the browser and the app version are sent to Sentry (servers in the European Union), never your games.") },
    { title: L("Import par pseudo", "Import by username"), text: L("API publiques de Chess.com et de Lichess.", "Public Chess.com and Lichess APIs.") },
    { title: L("Finales à 7 pièces ou moins", "Endgames with 7 pieces or fewer"), text: L("Tablebases Syzygy (Ronald de Man), interrogées sur le serveur de Lichess : la position (FEN) y est envoyée.", "Syzygy tablebases (Ronald de Man), queried on Lichess's server: the position (FEN) is sent there.") },
  ];
  // The drawer is scrolled down to the link that opens this page: start at the top, on the back bar.
  const heading = useRef<HTMLDivElement>(null);
  useEffect(() => { if (heading.current?.parentElement) heading.current.parentElement.scrollTop = 0; }, []);
  return (
    <>
      <div ref={heading} className="settings-licenses-top">
        <BackBar label={L("Réglages", "Settings")} onBack={onBack} />
        <CloseButton label={closeLabel} onClick={onClose} />
      </div>
      <div className="settings-dialog-heading settings-licenses-heading">
        <h2>{L("Licences et crédits", "Licences and credits")}</h2>
      </div>
      <div className="settings-licenses">
        <p>{L(
          "Chessgraal est un logiciel libre, distribué sous licence GNU GPL v3 ou ultérieure. Il n'est affilié ni à Chess.com ni à Lichess, dont les noms ne servent qu'à décrire l'import de parties.",
          "Chessgraal is free software, released under the GNU GPL v3 or later. It is not affiliated with Chess.com or Lichess, whose names are only used to describe game import.",
        )}</p>
        <dl>
          {credits.map(({ title, text }) => <div key={title}><dt>{title}</dt><dd>{text}</dd></div>)}
        </dl>
        <p>{L("Le code source accompagne toute distribution de l'application.", "The source code accompanies every distribution of the app.")}</p>
      </div>
    </>
  );
}
