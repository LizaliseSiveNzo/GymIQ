// Precomputed filaments. Only the highlights animate, without a JS clock.
const strands = Array.from({length: 11}, (_, i) => (
  <path key={i} pathLength="100" d={`M-8 ${30+i*1.6} C55 ${-5+i*4} 93 ${72-i*5} 158 35 S244 ${12+i*4} 290 33 S369 ${73-i*6} 410 25`} />
));

export default function CanopyLight() {
  return (
    <svg className="canopy-light" viewBox="0 0 400 72" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      {strands}
    </svg>
  );
}
