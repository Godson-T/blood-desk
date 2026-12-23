// Schematic for the sign-in page. No live routes or facility data.
export default function NetworkScene() {
  return <svg className="network-scene" viewBox="0 0 540 212" aria-hidden="true">
    <g fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M26 160C90 160 100 44 185 44S298 169 370 169 461 58 513 58" opacity=".6"/>
      <path d="M26 160C140 160 140 188 257 139S369 58 513 58" strokeDasharray="4 6"/>
      <path d="M185 44C305 44 263 118 370 169" strokeDasharray="4 6"/>
      <path d="M26 160C116 37 394 212 513 58" strokeWidth="3"/>
    </g>
    {[[26,160],[185,44],[257,139],[370,169],[513,58]].map(([x,y]) =>
      <g key={x} transform={'translate(' + x + ' ' + y + ')'}>
        <circle r="12" fill="var(--brand-soft)" stroke="currentColor" strokeWidth="1.5"/>
        <circle r="4.5" fill="currentColor"/>
      </g>)}
  </svg>;
}
