<script lang="ts">
  interface Props {
    number?: string | number | null;
  }

  let { number = null }: Props = $props();
</script>

<svg width="120.00000000000001" height="160" xmlns="http://www.w3.org/2000/svg">
 <title>Drawing</title>
 <defs>
  <filter id="shadow" x="-10%" y="-10%" width="120%" height="120%"/>
  <linearGradient id="tanGrad" x1="0" y1="0" x2="0" y2="1">
   <stop offset="0%" stop-color="#e2c98a"/>
   <stop offset="100%" stop-color="#b1a47a"/>
  </linearGradient>
  <linearGradient id="grayGrad" x1="0" y1="0" x2="1" y2="1">
   <stop offset="0%" stop-color="#4a4d51"/>
   <stop offset="100%" stop-color="#23272a"/>
  </linearGradient>
  <linearGradient id="edgeHL" x1="0" y1="0" x2="0" y2="1">
   <stop offset="0%" stop-color="#fff" stop-opacity="0.2"/>
   <stop offset="100%" stop-color="#fff" stop-opacity="0"/>
  </linearGradient>
 </defs>
 <clipPath id="stripeArea">
  <polygon points="10,32 110,32 110,120 10,140" id="svg_1"/>
 </clipPath>
 <g>
  <title>Layer 1</title>
  <rect x="10" y="10" width="100" height="140" rx="8" fill="url(#grayGrad)" stroke="#333" stroke-width="3" filter="url(#shadow)" id="svg_2"/>
  <rect x="10" y="10" width="100" height="22" rx="6" fill="url(#tanGrad)" stroke="#b1a47a" stroke-width="2" id="svg_3"/>
  <rect x="10" y="10" width="100" height="8" rx="4" fill="url(#edgeHL)" id="svg_4"/>
  <polygon points="28,22 32,16 36,22" fill="#b33" id="svg_5"/>
  <polygon points="38,22 42,16 46,22" fill="#b33" id="svg_6"/>
  <text x="12" y="28" font-size="4" font-family="IBM Plex Mono" fill="#b33" letter-spacing="1.2" id="svg_7">INSERT THIS WAY UP</text>
  <rect x="18" y="5" width="10" height="8" rx="2" fill="#6b6652" stroke="#333" id="svg_8"/>
  <rect x="52" y="5" width="10" height="8" rx="2" fill="#6b6652" stroke="#333" id="svg_9"/>
  <rect x="92" y="5" width="10" height="8" rx="2" fill="#6b6652" stroke="#333" id="svg_10"/>
  <g clip-path="url(#stripeArea)" id="svg_11">
   <rect x="9.85781" y="32.03102" width="100" height="108" fill="url(#grayGrad)" id="svg_12"/>
   <!-- 5 simple diagonal stripes -->
   <rect transform="rotate(45 104.127 38.7513)" x="44.12669" y="30.75127" width="120" height="16" fill="#6a1818" id="svg_13"/>
   <rect transform="rotate(45 82.4375 65.5255)" stroke="null" x="15.4495" y="57.52553" width="133.976" height="16" fill="#6a1818" id="svg_14"/>
   <rect transform="rotate(45 51.4939 85.0449)" stroke="null" x="-11.52248" y="77.04494" width="126.0328" height="16" fill="#6a1818" id="svg_15"/>
   <rect transform="rotate(45 31.0998 108.903)" x="-28.90017" y="100.90274" width="120" height="16" fill="#6a1818" id="svg_16"/>
   <rect transform="rotate(45 5.47468 127.215)" x="-54.52529" y="119.21496" width="120" height="16" fill="#6a1818" id="svg_17"/>
  </g>
  <rect x="32" y="54" width="56" height="30" rx="3" fill="#111" stroke="#ff9900" stroke-width="2" id="svg_18"/>
  <circle cx="34" cy="56" r="1.5" fill="#888" stroke="#222" stroke-width="0.5" id="svg_19"/>
  <circle cx="86" cy="56" r="1.5" fill="#888" stroke="#222" stroke-width="0.5" id="svg_20"/>
  <circle cx="34" cy="82" r="1.5" fill="#888" stroke="#222" stroke-width="0.5" id="svg_21"/>
  <circle cx="86" cy="82" r="1.5" fill="#888" stroke="#222" stroke-width="0.5" id="svg_22"/>
  <path id="svg_23" d="m22,64c0,-1.08676 0.91324,-2 2,-2l6,0c1.08676,0 2,0.91324 2,2l0,4c0,1.08676 -0.91324,2 -2,2l-6,0c-1.08676,0 -2,-0.91324 -2,-2l0,-4z" opacity="undefined" stroke="#222" fill="#4cff4c"/>
  <polyline points="10,140 110,120" fill="none" stroke="#857b5a" stroke-width="1.2" opacity="0.7" id="svg_24"/>
  <rect x="18" y="120" width="12" height="6" rx="1" fill="#23272a" opacity="0.2" id="svg_25"/>
  <rect x="90" y="110" width="8" height="4" rx="1" fill="#23272a" opacity="0.2" id="svg_26"/>
  <polygon points="10,140 110,120 110,150 10,150" fill="url(#tanGrad)" opacity="0.95" id="svg_27"/>
  <rect x="10" y="145" width="100" height="5" fill="#b1a47a" opacity="0.7" id="svg_28"/>
  <rect x="30" y="142" width="60" height="2" fill="#fff" opacity="0.08" id="svg_29"/>
  <path d="m30,150q30,20 60,0" stroke="#7c6c4a" stroke-width="4" fill="none" filter="url(#shadow)" id="svg_30"/>
  <path fill="url(#edgeHL)" opacity="undefined" d="m10.4819,17.01012c0,-4.34703 3.65297,-8 8,-8l84,0c4.34703,0 8,3.65297 8,8l0,124c0,4.34703 -3.65297,8 -8,8l-84,0c-4.34703,0 -8,-3.65297 -8,-8l0,-124z" id="svg_31"/>
  {#if number !== null && number !== undefined && number !== ''}
    <text x="60" y="75" font-size="18" font-family="IBM Plex Mono" fill="#ff9900" text-anchor="middle" font-weight="bold">{number}</text>
  {/if}
 </g>
</svg> 