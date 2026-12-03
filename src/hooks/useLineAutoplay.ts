import { useEffect, useState } from "react";
import { L } from "../lib/hints/core";
import type { PositionCoachInfo } from "../components/PositionCoach";
import type { CoachAvatarAction } from "../components/training/ExerciseFeedback";

/** What the reading expects from a source of variations: the engine's variations (`useCandidateLines`) or the continuation of the explored move. */
export interface LineSource {
  lines: readonly { pv: readonly string[] }[];
  selected: number | null;
  ply: number;
  /** Starting position of the variations: when it changes, what was opened no longer holds. */
  fen: string;
  pendingIndex: number | null;
  /** True when the variations' starting position is already the board's (explored move): no going back before the first move. */
  rootShown?: boolean;
  showLine: (index: number, ply: number) => unknown;
  returnTo: (index: number | null, plies: number) => void;
}

/**
 * What Galahad says when a variation is worth a look: material gain or loss (« au bout de 2 coups, tu gagnes 2 points de matériel »),
 * mate, or a named combination (sacrifice that draws a piece, intermediate move, overloading, deflection, fork, skewer, discovered check).
 */
const ANNOUNCEMENT = /points? de matériel|peux maintenant gagner|\bmat en \d|force le mat|forcer le mat|sacrifice|coup intermédiaire|surcharge|déviation|élimination du défenseur|fourchette|enfilade|double échec|échec à la découverte|points? of material|can now win|mate in \d|forces? mate|intermediate move|overload|deflection|defender removal|\bfork|skewer|double check|discovered check/i;

/** Does Galahad announce, in what he says about the move, something that happens in the continuation (material, mate)? Otherwise his avatar stays a simple avatar. */
export function announcesLine(info: PositionCoachInfo | null): boolean {
  if (!info) return false;
  // A bad move: the best variation is always still to be discovered.
  if (info.verdict === "mistake" || info.verdict === "blunder") return true;
  return [info.playedText, info.first, info.reply, info.gapText].some((text) => text != null && ANNOUNCEMENT.test(text));
}

/**
 * Click on Galahad: the variation opens on the board (the game move goes back to its square, then the variation's first move is played, as when clicking its card);
 * the rest is browsed by yourself, with the ‹ › arrows (Galahad's text follows each move). A second click (✕) returns to the previous position.
 */
export function useLineAutoplay({ candidates, coachInfo, available }: {
  candidates: LineSource;
  coachInfo: PositionCoachInfo | null;
  /** False: no line to open here (Galahad not clickable). True is not enough: Galahad must also announce something. */
  available: boolean;
}): CoachAvatarAction | undefined {
  // `before`: the state before opening, restored when it is closed.
  const [open, setOpen] = useState<{ line: number; fen: string; before: { selected: number | null; ply: number } } | null>(null);
  // Another move or another position, or the variation left (cross, Resume): what was opened no longer holds.
  // Another variation chosen by hand in the same position: Galahad plugs into it (he explains it, ✕ and arrows follow it).
  useEffect(() => {
    if (!open) return;
    if (open.fen !== candidates.fen || candidates.selected === null) setOpen(null);
    else if (candidates.selected !== open.line) setOpen({ ...open, line: candidates.selected });
  }, [open, candidates.fen, candidates.selected]);

  // Clickable only when Galahad announces something to see; an open variation keeps its cross.
  if (!available || candidates.lines.length === 0 || (open === null && !announcesLine(coachInfo))) return undefined;
  const target = candidates.selected ?? 0;
  const close = () => {
    if (!open) return;
    candidates.returnTo(open.before.selected, open.before.ply);
    setOpen(null);
  };
  const total = open ? candidates.lines[open.line]?.pv.length ?? 0 : 0;
  return {
    active: open !== null,
    step: open ? {
      // At the start, going back does not exit: the avatar's cross (or « Retour à la partie ») closes the variation.
      prev: () => { if (candidates.ply > 0) candidates.showLine(open.line, candidates.ply - 1); },
      next: () => { if (candidates.ply < total) candidates.showLine(open.line, candidates.ply + 1); },
      canNext: candidates.ply < total,
      ply: candidates.ply,
      total,
    } : undefined,
    state: open ? "playing" : "play",
    label: open ? L("Fermer la variante et revenir à la position", "Close the variation and return to the position") : L("Voir la variante : les coups se jouent aux flèches", "See the variation: the moves are played with the arrows"),
    onToggle: () => {
      if (open) { close(); return; }
      // Like a click on the variation's card: the game move goes back to its square and the variation's first move is played right away.
      candidates.showLine(target, 1);
      setOpen({ line: target, fen: candidates.fen, before: { selected: candidates.selected, ply: candidates.ply } });
    },
  };
}
