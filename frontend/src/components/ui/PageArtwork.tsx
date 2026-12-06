import React from 'react';

// All drawings share the same 320 × 144 artboard, palette, and line weights.
const drawings = {
  projects: <>
    <g className="art-guide"><path d="m28 107 138-73 128 55-139 68z M40 118l139-72 M75 132l138-72 M74 84l126 55" /></g>
    <g className="art-solid"><path d="m66 79 91-44 98 38-92 47z"/><path d="m66 86 97 41 92-47v8l-92 47-97-41z"/></g>
    <g className="art-float"><path className="art-face" d="m66 63 90-43 98 37-92 47z"/><path d="m82 63 27-13 19 7-28 14z M139 71l65-31 M154 78l43-21"/></g>
  </>,
  overview: <>
    {[0,1,2].map(i => <ellipse key={i} className="art-guide" cx="177" cy="76" rx={75+i*20} ry={27+i*9} transform="rotate(-17 177 76)"/>)}
    <g className="art-float"><g className="art-face" transform="translate(127 42) rotate(-12 40 28)">
      <rect width="74" height="57" rx="15"/><circle cx="21" cy="20" r="5"/><rect x="33" y="15" width="24" height="10" rx="5"/>
      <rect x="15" y="32" width="24" height="10" rx="5"/><circle cx="51" cy="37" r="5"/>
    </g></g><circle className="art-light" cx="262" cy="53" r="4"/>
  </>,
  library: <>
    {[0,1,2,3].map(i => <g key={i} transform={'translate('+i*28+' '+(-i*6)+')'}>
      <path className={i === 3 ? 'art-face art-float' : 'art-solid'} d="m72 56 16-8 24 66-16 8z"/>
      <path className="art-guide" d="m78 66 13-6 m6 48 12-6"/></g>)}
    <path className="art-guide" d="m44 130 216-45"/>
  </>,
  tasks: <>
    {[0,1,2].map(i => <g key={i} transform={'translate('+ (65+i*55)+' '+(34-i*5)+')'}>
      <rect className="art-solid" width="47" height="84" rx="6"/><path d="M9 13h28"/>
      <rect className={i===1?'art-face art-slide':'art-face'} x="7" y={22+i*9} width="33" height="25" rx="4"/>
      <path className="art-guide" d="M10 70h22"/></g>)}
  </>,
  gaps: <>
    <path className="art-guide" d="M35 95h53l36-41h52m24 0h38l32 36h26"/>
    <path className="art-solid" d="m124 37 17 17-17 17-17-17z m114 0 17 17-17 17-17-17z"/>
    <circle className="art-pulse" cx="184" cy="54" r="15" strokeDasharray="4 4"/><circle className="art-light" cx="88" cy="95" r="4"/>
  </>,
  ask: <>
    <path className="art-solid" d="M163 49h69q8 0 8 8v35q0 8-8 8h-10v15l-22-15h-37q-8 0-8-8V57q0-8 8-8z"/>
    <g className="art-float"><path className="art-face" d="M84 30h85q10 0 10 10v35q0 10-10 10h-42l-23 16V85H84q-10 0-10-10V40q0-10 10-10z"/>
    {[104,125,146].map(x=><circle key={x} className="art-light" cx={x} cy="57" r="3"/>)}</g><path d="M190 68h34m-34 11h20"/>
  </>,
  digest: <>
    <g transform="rotate(-8 169 70)"><rect className="art-solid" x="99" y="35" width="123" height="88" rx="5"/>
    <rect className="art-face" x="89" y="24" width="123" height="89" rx="5"/>
    <path d="M102 39h53 M103 53h96"/><rect className="art-solid" x="103" y="63" width="28" height="30" rx="2"/>
    <path className="art-draw" pathLength="1" d="M143 65h55m-55 12h45m-45 12h51"/></g>
  </>,
  search: <>
    <g className="art-guide"><path d="M61 42h173M43 58h188M71 76h154M51 94h158M78 112h148"/></g>
    <g className="art-slide"><circle className="art-face" cx="170" cy="62" r="33"/><circle cx="170" cy="62" r="26"/>
    <path d="m193 86 29 29" strokeWidth="7"/><path d="M151 62h37" strokeDasharray="5 4"/></g>
  </>,
  team: <>
    <path className="art-guide" d="m74 86 84-48 82 47-82 26z M158 38v73 M74 86h166"/>
    {[[74,86],[158,38],[240,85],[158,111]].map(([x,y],i)=><g key={x+'-'+y} transform={'translate('+x+' '+y+')'}>
      <circle className="art-face" r={i===1?20:15}/><circle cy="-3" r="4"/><path d="M-7 7q7-8 14 0"/></g>)}
    <circle className="art-pulse" cx="158" cy="38" r="26"/>
  </>,
  settings: <>
    {[0,1,2].map(i=><g key={i} transform={'translate(0 '+i*27+')'}><rect className="art-solid" x="63" y="39" width="188" height="5" rx="2.5"/>
      <g className={i===1?'art-slide':''}><rect className="art-face" x={[108,181,143][i]} y="32" width="18" height="19" rx="5"/></g></g>)}
  </>,
  analytics: <>
    <path className="art-guide" d="M55 37h203M55 63h203M55 89h203M55 115h203"/>
    {[25,39,32,59,78].map((h,i)=><rect key={i} className="art-solid" x={78+i*34} y={115-h} width="19" height={h} rx="3"/>)}
    <path className="art-draw" pathLength="1" d="m66 80 48-20 38 4 42-31 55-13"/>
  </>,
  recording: <>
    {[20,32,46,30,60,84,58,34,53,74,42,25,43,30,18].map((h,i)=><path key={i} d={'M'+(55+i*15)+' '+(72-h/2)+'v'+h} strokeWidth="4" opacity={.55+i%3*.2}/>)}
    <path className="art-slide" d="M164 19v105" strokeDasharray="3 4"/>
  </>,
  signIn: <>
    <path className="art-guide" d="M35 76h70m112 0h66"/><rect className="art-solid" x="119" y="26" width="82" height="92" rx="12"/>
    <path className="art-face" d="m138 39 44-7v81l-44-7z"/><path className="art-slide" d="M73 76h53m-11-11 11 11-11 11"/>
  </>,
  password: <>
    <path className="art-face" d="m160 20 47 18v31q0 36-47 55-47-19-47-55V38z"/>
    <path className="art-draw" pathLength="1" d="m137 72 15 14 31-33"/><path className="art-guide" d="m160 11 56 22v36q0 43-56 65"/>
  </>,
  share: <>
    <path className="art-guide" d="m88 78 125-43 M88 78l127 30"/><circle className="art-face" cx="88" cy="78" r="17"/>
    <circle className="art-solid" cx="213" cy="35" r="12"/><circle className="art-solid" cx="215" cy="108" r="12"/>
    <path className="art-draw" pathLength="1" d="m108 75 86-33m-86 40 86 22"/>
  </>,
  report: <>
    <path className="art-guide" d="M89 26h135v100H89z"/><path className="art-face" d="M102 15h80l25 23v77H102z"/>
    <path d="M182 15v24h25 M117 52h72m-72 12h51"/><path className="art-solid" d="M118 97V82h9v15zm17 0V74h9v23zm17 0V78h9v19z"/>
  </>,
};

export default function PageArtwork({ variant }: { variant: keyof typeof drawings }) {
  return <div className="page-art" aria-hidden="true" data-art={variant}>
    <svg viewBox="0 0 320 144" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      {drawings[variant]}
    </svg>
  </div>;
}
