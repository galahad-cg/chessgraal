/**
 * Generates `src/data/endgames.json`: fundamental theoretical endgames, each with its best move and its line, computed with
 * the bundled Stockfish (node_modules/stockfish) and checked against the stated goal.
 *
 * Usage: `node scripts/build-endgames.mjs`. Fails if a position is illegal or if the engine contradicts the goal
 * (win: clear advantage; draw: zero evaluation), so that a FEN error never becomes an exercise.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { Chess } = require("chess.js");
const ENGINE = path.resolve("node_modules/stockfish/bin/stockfish-19-lite-single.js");
const OUT = path.resolve("src/data/endgames.json");
const DEPTH = 22;
const PV_PLIES = 12;

/** `goal`: « win » = the side to move wins, « draw » = it holds the draw. `level`: 1 (basic) to 3 (subtle). */
const DRILLS = [
  // Pawn endgames: win (White to move)
  { id: "pions-case-cle-6e", family: "pions", goal: "win", level: 1, fen: "3k4/8/8/3P1K2/8/8/8/8 w - - 0 1", title: "Atteindre la 6e rangée", idea: "Le roi qui atteint la 6e rangée, devant ou à côté de son pion, gagne : il occupe une case clé." },
  { id: "pions-case-cle-e6", family: "pions", goal: "win", level: 1, fen: "4k3/8/5K2/3P4/8/8/8/8 w - - 0 1", title: "Prendre la case clé", idea: "Roi en 6e rangée, devant ou à côté du pion : les cases clés assurent la promotion." },
  { id: "pions-opposition-6e", family: "pions", goal: "win", level: 2, fen: "3k4/8/8/2K1P3/8/8/8/8 w - - 0 1", title: "Roi devant, avec l'opposition", idea: "Le roi se place devant son pion en prenant l'opposition ; le roi adverse doit céder le passage." },
  { id: "pions-preceder", family: "pions", goal: "win", level: 2, fen: "8/8/5k2/8/3KP3/8/8/8 w - - 0 1", title: "Précéder son pion", idea: "Le roi passe devant le pion et gagne l'opposition : le pion suit ensuite sans risque." },
  { id: "pions-6e-pat", family: "pions", goal: "win", level: 3, fen: "3k4/8/4P3/5K2/8/8/8/8 w - - 0 1", title: "Pion en 6e : attention au pat", idea: "Avec le pion en 6e rangée, place le roi sans laisser le roi adverse sans coup légal (pat)." },
  // Pawn endgames: hold the draw (Black to move)
  { id: "pions-defense-opposition", family: "pions", goal: "draw", level: 2, fen: "8/4k3/8/3PK3/8/8/8/8 b - - 0 1", title: "Tenir par l'opposition", idea: "Le roi défenseur prend l'opposition pour barrer la route au roi adverse." },
  { id: "pions-defense-attaquer", family: "pions", goal: "draw", level: 1, fen: "4k3/8/4P3/6K1/8/8/8/8 b - - 0 1", title: "Attaquer le pion", idea: "Le roi défenseur se rapproche du pion et en garde la case devant : la nulle est là." },
  { id: "pions-defense-devant", family: "pions", goal: "draw", level: 2, fen: "3k4/8/3P4/1K6/8/8/8/8 b - - 0 1", title: "Rester devant le pion", idea: "Le roi défenseur reste devant le pion, sur la case qui l'arrête." },
  { id: "pions-defense-en-retard", family: "pions", goal: "draw", level: 3, fen: "8/3k1K2/8/3P4/8/8/8/8 b - - 0 1", title: "Roi en face du pion", idea: "Même en retard, le roi défenseur contre le pion en venant se mettre devant." },
  // Rook endgames
  { id: "tours-lucena", family: "tours", goal: "win", level: 2, fen: "1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1", title: "Position de Lucena : le pont", idea: "Pion en 7e, roi devant sa case de promotion : la tour construit un pont en 4e rangée pour abriter le roi des échecs." },
  { id: "tours-couper-le-roi", family: "tours", goal: "win", level: 2, fen: "8/5k2/8/3P4/3K4/8/r7/7R w - - 0 1", title: "Couper le roi", idea: "La tour coupe le roi adverse sur une colonne : il ne peut plus soutenir son pion ni revenir dans la partie." },
  { id: "tours-philidor-6e", family: "tours", goal: "draw", level: 1, fen: "4k3/7r/8/3PK3/8/8/8/R7 b - - 0 1", title: "Défense Philidor : la 6e rangée", idea: "Défense Philidor : la tour tient la 6e rangée pour empêcher le roi adverse d'avancer." },
  { id: "tours-philidor-6e-b", family: "tours", goal: "draw", level: 1, fen: "4k3/6r1/8/4P3/4K3/8/8/R7 b - - 0 1", title: "Philidor : garder la tour en 6e", idea: "Dès que le pion avance, la tour doit déjà garder la 6e rangée." },
  { id: "pieces-dame-pion-b", family: "pieces", goal: "win", level: 3, fen: "8/1Q6/8/K7/8/8/1p6/k7 w - - 0 1", title: "Dame contre pion en 7e (1)", idea: "Dame contre pion en 7e rangée : le gain n'est pas automatique, un seul coup précis le garde (attention au pat et à la promotion)." },
  { id: "pieces-dame-pion-b2", family: "pieces", goal: "win", level: 3, fen: "8/8/4KQ2/8/8/8/kp6/8 w - - 0 1", title: "Dame contre pion en 7e (2)", idea: "Dame contre pion en 7e rangée : la dame doit gêner le roi adverse sans lui offrir de pat." },
  { id: "pieces-dame-pion-g", family: "pieces", goal: "win", level: 3, fen: "4Q3/8/5K2/8/8/8/6p1/5k2 w - - 0 1", title: "Dame contre pion en 7e (3)", idea: "Dame contre pion en 7e rangée : repérer le coup qui garde le gain pendant que le roi se rapproche." },
  { id: "pieces-dame-pion-b3", family: "pieces", goal: "win", level: 3, fen: "8/Q7/8/2K5/8/8/1p6/2k5 w - - 0 1", title: "Dame contre pion en 7e (4)", idea: "Dame contre pion en 7e rangée : la dame arrête le pion et ramène le roi." },
  { id: "pieces-fou-pion-tour", family: "pieces", goal: "draw", level: 3, fen: "8/6k1/4K3/7P/8/8/8/4B3 b - - 0 1", title: "Fou et pion de tour : tenir la nulle", idea: "Fou et pion de tour contre le roi seul : le roi défenseur reste près de la case de promotion." },
  { id: "pieces-fou-pion-tour-b", family: "pieces", goal: "draw", level: 3, fen: "8/k2K1B2/8/P7/8/8/8/8 b - - 0 1", title: "Fou et pion de tour : le coin", idea: "Fou et pion de tour contre le roi seul : le roi défenseur se réfugie près du coin de promotion." },
  { id: "pions-defense-depart", family: "pions", goal: "draw", level: 2, fen: "8/8/8/8/8/2k5/4P3/4K3 b - - 0 1", title: "Le pion encore sur sa case de départ", idea: "Le roi défenseur vient se placer en face du pion, à la bonne distance, et prend l'opposition." },
  { id: "tours-philidor-echecs", family: "tours", goal: "draw", level: 2, fen: "4k3/8/r2P4/4K3/8/8/8/7R b - - 0 1", title: "Philidor : les échecs par derrière", idea: "Quand le pion passe en 6e rangée, la tour quitte la rangée et donne des échecs par derrière." },

  // Pawns: rule of the square, rook pawn, pawn races
  { id: "pions-carre-gagne", family: "pions", goal: "win", level: 1, fen: "8/8/8/7k/3P4/8/8/K7 w - - 0 1", title: "Règle du carré : le pion file", idea: "Le roi adverse est hors du carré du pion : le pion promeut sans que le roi puisse le rattraper." },
  { id: "pions-carre-nulle", family: "pions", goal: "draw", level: 1, fen: "8/8/8/5k2/3P4/8/8/K7 b - - 0 1", title: "Règle du carré : rester dedans", idea: "Le roi adverse est dans le carré du pion : il le rattrape en route, le pion ne passera pas." },
  { id: "pions-5e-case-cle", family: "pions", goal: "win", level: 2, fen: "4k3/8/8/4PK2/8/8/8/8 w - - 0 1", title: "Pion en 5e : roi sur une case clé", idea: "Le roi atteint la 6e rangée à côté du pion : les cases clés sont prises, la promotion est assurée." },
  { id: "pions-pion-tour-pat", family: "pions", goal: "draw", level: 2, fen: "1k6/P7/K7/8/8/8/8/8 b - - 0 1", title: "Pion de tour : le coin et le pat", idea: "Contre un pion de tour, le roi défenseur se réfugie près du coin : la nulle tient, avec le pat en renfort." },
  { id: "pions-course-roi", family: "pions", goal: "win", level: 2, fen: "8/8/1k6/8/5P1p/4K3/8/8 w - - 0 1", title: "Course de pions : le roi rattrape", idea: "Le roi se place pour arrêter le pion adverse tandis que son propre pion avance seul." },
  { id: "pions-course-h6", family: "pions", goal: "win", level: 3, fen: "8/8/3K4/7P/p7/1k6/8/8 w - - 0 1", title: "Course de pions : le bon rythme", idea: "Deux pions passés avancent en même temps : compte les coups jusqu'à la promotion avant de choisir." },
  { id: "pions-course-c7", family: "pions", goal: "win", level: 3, fen: "8/8/2P3K1/8/3k4/p7/8/8 w - - 0 1", title: "Course de pions : une case d'avance", idea: "Les deux camps promeuvent : l'avance d'un temps décide, et la dame qui arrive la première compte." },

  // Rooks: rook against bishop, against knight, rook and rook pawn against rook
  { id: "tours-contre-fou", family: "tours", goal: "draw", level: 2, fen: "b3R3/8/8/8/5K2/8/8/1k6 b - - 0 1", title: "Tour contre fou : tenir la nulle", idea: "Tour contre fou est nul en théorie : le fou doit éviter d'être pris ou piégé et rester proche de son roi." },
  { id: "tours-contre-fou-b", family: "tours", goal: "draw", level: 2, fen: "8/8/8/8/8/4K3/4b2k/R7 b - - 0 1", title: "Tour contre fou : le coin", idea: "Le roi du camp du fou reste près du bord et garde son fou à l'abri : la tour seule ne gagne rien." },
  { id: "tours-contre-cavalier", family: "tours", goal: "draw", level: 2, fen: "5k2/8/7R/8/8/1K6/1n6/8 b - - 0 1", title: "Tour contre cavalier", idea: "Le cavalier reste près de son roi pour ne pas être attaqué par la tour : il est alors difficile à prendre." },
  { id: "tours-pion-tour-6e", family: "tours", goal: "draw", level: 3, fen: "7k/8/P7/8/8/8/6r1/R6K b - - 0 1", title: "Pion de tour en 6e : la tour sur la 8e rangée", idea: "Contre un pion de tour en 6e, la tour défendante gagne la 8e rangée devant le pion et le roi reste dans le coin : un seul coup garde la nulle." },
  { id: "tours-pion-tour-6e-b", family: "tours", goal: "draw", level: 3, fen: "7k/8/P7/8/8/8/5r2/R6K b - - 0 1", title: "Pion de tour en 6e : même plan, tour plus loin", idea: "Même plan avec la tour sur une autre colonne : elle rejoint la 8e rangée devant le pion et le roi ne quitte pas le coin." },
  { id: "tours-contre-pion-7e", family: "tours", goal: "win", level: 3, fen: "8/8/8/8/8/5k2/6p1/R3K3 w - - 0 1", title: "Tour contre pion en 7e : gagner des temps", idea: "Le roi adverse est tout près du pion : la tour doit gagner des temps par des échecs avant de capturer le pion." },
  { id: "tours-contre-pion-7e-b", family: "tours", goal: "win", level: 3, fen: "8/8/8/8/8/4k3/6p1/R3K3 w - - 0 1", title: "Tour contre pion en 7e : le bon échec", idea: "Un seul échec garde le gain : il éloigne le roi adverse du pion pour que la tour puisse l'attraper." },
  { id: "tours-contre-pion-7e-c", family: "tours", goal: "win", level: 3, fen: "R7/8/8/8/8/6k1/6p1/4K3 w - - 0 1", title: "Tour contre pion en 7e : l'échec sur la colonne", idea: "La tour donne échec sur la colonne du pion pour repousser le roi adverse avant de capturer : un seul coup garde le gain." },
  { id: "tours-pion-tour", family: "tours", goal: "draw", level: 3, fen: "8/K4R2/P7/2k5/8/8/8/7r b - - 0 1", title: "Tour et pion de tour contre tour", idea: "Un pion de tour ne suffit pas pour gagner : la tour du défenseur reste active et son roi proche du pion." },

  // Minor pieces: bishop and knight, opposite-coloured bishops, knight and pawn
  { id: "mineures-fou-cavalier", family: "mineures", goal: "win", level: 3, fen: "1B6/8/8/8/1K6/8/k7/N7 w - - 0 1", title: "Fou et cavalier : mat dans le coin", idea: "Le roi adverse doit être poussé vers un coin de la couleur du fou : seul le coup précis garde le filet." },
  { id: "mineures-cavalier-pion", family: "mineures", goal: "win", level: 2, fen: "8/1Nk5/8/P7/5K2/8/8/8 w - - 0 1", title: "Cavalier et pion : protéger la pièce", idea: "Le cavalier attaqué doit être protégé ou se mettre à l'abri sans perdre le contact avec le pion." },
  { id: "mineures-couleurs-opposees", family: "mineures", goal: "draw", level: 2, fen: "1B6/8/3P4/k1K5/2b5/8/8/8 b - - 0 1", title: "Fous de couleurs opposées : bloquer", idea: "Avec les fous de couleurs opposées, le fou défenseur arrête le pion en contrôlant sa case de promotion ou celle qui le bloque." },
  { id: "mineures-couleurs-opposees-b", family: "mineures", goal: "draw", level: 3, fen: "8/8/1k1P1B2/8/5K2/8/8/3b4 b - - 0 1", title: "Fous de couleurs opposées : le pion en 6e", idea: "Le fou défenseur reste sur des cases que le fou adverse ne contrôle pas : la forteresse tient malgré le pion de plus." },
  { id: "mineures-couleurs-opposees-c", family: "mineures", goal: "draw", level: 3, fen: "8/5k2/3b4/4P3/3K4/3B4/8/8 b - - 0 1", title: "Fous de couleurs opposées : le pion en 5e", idea: "Même un pion de moins, la finale de fous de couleurs opposées reste nulle si le fou défenseur bloque le pion et garde son roi près de lui." },

  // Queen against pawn: stalemate draws
  { id: "pieces-dame-pion-tour-pat", family: "pieces", goal: "draw", level: 3, fen: "8/8/Q7/8/8/8/p7/2k4K b - - 0 1", title: "Dame contre pion de tour : le pat", idea: "Contre un pion de tour en 7e, le pat sauve : le roi se place dans le coin pour que la dame ne puisse pas gagner." },
  { id: "pieces-dame-pion-fou", family: "pieces", goal: "draw", level: 3, fen: "8/1K6/8/Q7/8/4k3/2p5/8 b - - 0 1", title: "Dame contre pion de fou en 7e", idea: "Contre un pion de fou en 7e, le roi défenseur reste près du pion tant que le roi adverse est loin." },
];

const proc = spawn("node", [ENGINE], { stdio: ["pipe", "pipe", "inherit"] });
let buffer = "";
let onLine = null;
proc.stdout.on("data", (chunk) => {
  buffer += chunk;
  let index;
  while ((index = buffer.indexOf("\n")) >= 0) {
    const line = buffer.slice(0, index).trim();
    buffer = buffer.slice(index + 1);
    onLine?.(line);
  }
});
const send = (text) => proc.stdin.write(`${text}\n`);
const waitFor = (test) => new Promise((resolve) => {
  const lines = [];
  onLine = (line) => { lines.push(line); if (test(line)) { onLine = null; resolve(lines); } };
});

async function analyse(fen) {
  send("ucinewgame"); send("isready"); await waitFor((line) => line === "readyok");
  send(`position fen ${fen}`); send(`go depth ${DEPTH}`);
  const lines = await waitFor((line) => line.startsWith("bestmove"));
  let last = null;
  for (const line of lines) {
    const match = line.match(/ depth (\d+) .*score (cp|mate) (-?\d+).* pv (.*)$/);
    if (match && Number(match[1]) === DEPTH) last = { kind: match[2], value: Number(match[3]), pv: match[4].split(" ") };
  }
  return last;
}

send("uci"); await waitFor((line) => line === "uciok");
const output = [];
const problems = [];
for (const drill of DRILLS) {
  try {
    const chess = new Chess(drill.fen);
    if (chess.isGameOver()) throw new Error("position terminée");
    const other = new Chess(drill.fen.replace(/ ([wb]) /, (_, side) => (side === "w" ? " b " : " w ")));
    if (other.inCheck()) throw new Error("position illégale (le camp qui n'a pas le trait est en échec)");
    const result = await analyse(drill.fen);
    if (!result) throw new Error("pas de réponse du moteur");
    const cp = result.kind === "mate" ? Math.sign(result.value) * 10000 : result.value;
    if (drill.goal === "win" && cp < 300) throw new Error(`objectif « gagner » mais évaluation ${cp}`);
    if (drill.goal === "draw" && Math.abs(cp) > 40) throw new Error(`objectif « annuler » mais évaluation ${cp}`);
    const pv = result.pv.slice(0, PV_PLIES);
    const replay = new Chess(drill.fen);
    for (const uci of pv) replay.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    output.push({ id: drill.id, family: drill.family, goal: drill.goal, level: drill.level, title: drill.title, idea: drill.idea, fen: drill.fen, pv, cp: Math.max(-1500, Math.min(1500, cp)) });
  } catch (error) {
    problems.push(`${drill.id} : ${error.message}`);
  }
}
proc.kill();

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
fs.writeFileSync(OUT, `${JSON.stringify(output)}\n`);
console.log(`${output.length} finales écrites dans ${OUT}`);
