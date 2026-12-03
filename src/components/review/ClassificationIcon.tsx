/** Pictogram drawn in SVG (centred to the pixel, unlike a font glyph); the coloured badge is provided by the parent. */
const QUESTION_PATH = "M7.6 7.7C7.6 6.3 8.7 5.4 10 5.4s2.4.9 2.4 2.3c0 1.9-2.4 2-2.4 4";

function Question({ x = 10, scale = 1 }: { x?: number; scale?: number }) {
  return (
    <g transform={`translate(${x} 10) scale(${scale}) translate(-10 -10)`}>
      <path d={QUESTION_PATH} />
      <circle cx="10" cy="14.9" r="1.2" fill="currentColor" stroke="none" />
    </g>
  );
}

function Exclaim({ x = 10, scale = 1 }: { x?: number; scale?: number }) {
  return (
    <g transform={`translate(${x} 10) scale(${scale}) translate(-10 -10)`}>
      <path d="M10 5.2V11.4" />
      <circle cx="10" cy="14.9" r="1.2" fill="currentColor" stroke="none" />
    </g>
  );
}

function Glyph({ classification }: { classification: string }) {
  switch (classification) {
    case "brilliant": return <><Exclaim x={6.8} scale={0.9} /><Exclaim x={13.2} scale={0.9} /></>;
    case "great": return <Exclaim />;
    case "best": return <polygon points="10,4.6 11.9,8.3 16,8.9 13,11.8 13.7,15.9 10,14 6.3,15.9 7,11.8 4,8.9 8.1,8.3" fill="currentColor" strokeWidth="1" />;
    case "excellent": return <polyline points="5.2,10.4 8.6,13.8 14.8,6.6" />;
    case "good": return <path d="M10 5.6V14.4M5.6 10H14.4" />;
    case "book": return <path d="M10 6.2C8.6 5.2 6.6 5 4.6 5.4V14.6C6.6 14.2 8.6 14.4 10 15.4C11.4 14.4 13.4 14.2 15.4 14.6V5.4C13.4 5 11.4 5.2 10 6.2ZM10 6.2V15.4" />;
    case "inaccuracy": return <><Question x={7.4} scale={0.9} /><Exclaim x={13.6} scale={0.9} /></>;
    case "checkmate": return <path d="M8 4.8L7 15.2M13 4.8L12 15.2M4.8 8.2H15.2M4.4 11.8H14.8" />;
    // White flag of resignation: pole and floating flag, solid.
    case "resignation": return <><path d="M6 16V4.2" /><path d="M6 4.8C8.2 3.6 10.4 6.2 14.6 5V10.6C10.4 11.8 8.2 9.2 6 10.4Z" fill="currentColor" strokeWidth="1.4" /></>;
    case "miss": return <path d="M6.2 6.2L13.8 13.8M13.8 6.2L6.2 13.8" />;
    case "mistake": return <Question />;
    case "blunder": return <><Question x={6.8} scale={0.9} /><Question x={13.2} scale={0.9} /></>;
    default: return <circle cx="10" cy="10" r="1.6" fill="currentColor" stroke="none" />;
  }
}

export default function ClassificationIcon({ classification }: { classification: string }) {
  return (
    <svg viewBox="0 0 20 20" width="100%" height="100%" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: "block", padding: "12%" }}>
      <Glyph classification={classification} />
    </svg>
  );
}
