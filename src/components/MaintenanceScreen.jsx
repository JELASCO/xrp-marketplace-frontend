const MAINTENANCE_CSS = `
  @keyframes xhMaintBuoyBob {
    0%, 100% { transform: translateY(0px) rotate(-1.6deg); }
    50% { transform: translateY(-5.5px) rotate(2deg); }
  }
  @keyframes xhMaintWaveScroll {
    0% { transform: translate3d(0, 0, 0); }
    100% { transform: translate3d(-50%, 0, 0); }
  }
  @keyframes xhMaintSmokeRise {
    0%   { opacity: 0; transform: translate(0px, 2px) scale(0.48); }
    18%  { opacity: 0.94; }
    72%  { opacity: 0.55; }
    100% { opacity: 0; transform: translate(-24px, -24px) scale(1.28); }
  }
  @keyframes xhMaintDashMarch {
    0% { background-position: 0 0; }
    100% { background-position: 22px 0; }
  }
  @keyframes xhMaintGullFloat {
    0%, 100% { transform: translateY(0px); }
    50% { transform: translateY(-4px); }
  }
  @keyframes xhMaintPulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.35; }
  }
  .xh-maint-root {
    min-height: 100vh;
    background-color: #FDF9E2;
    background-image: radial-gradient(rgba(24, 24, 27, 0.085) 1px, transparent 1px);
    background-size: 22px 22px;
    color: #18181B;
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  }
  .xh-maint-display {
    font-family: 'Bricolage Grotesque', 'Syne', system-ui, sans-serif;
  }
  .xh-maint-mono {
    font-family: 'JetBrains Mono', 'DM Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
  }
  .xh-maint-boat {
    animation: xhMaintBuoyBob 3.1s ease-in-out infinite;
    transform-origin: 50% 72%;
  }
  .xh-maint-wave-back {
    width: 200%;
    animation: xhMaintWaveScroll 9.5s linear infinite;
  }
  .xh-maint-wave-front {
    width: 200%;
    animation: xhMaintWaveScroll 6s linear infinite;
  }
  .xh-maint-smoke-1 {
    animation: xhMaintSmokeRise 2.8s ease-out 0s infinite;
    transform-box: fill-box;
    transform-origin: center;
  }
  .xh-maint-smoke-2 {
    animation: xhMaintSmokeRise 2.8s ease-out -0.93s infinite;
    transform-box: fill-box;
    transform-origin: center;
  }
  .xh-maint-smoke-3 {
    animation: xhMaintSmokeRise 2.8s ease-out -1.86s infinite;
    transform-box: fill-box;
    transform-origin: center;
  }
  .xh-maint-gull-1 {
    animation: xhMaintGullFloat 3.4s ease-in-out infinite;
  }
  .xh-maint-gull-2 {
    animation: xhMaintGullFloat 4.2s ease-in-out -1.3s infinite;
  }
  .xh-maint-dash {
    background-image: repeating-linear-gradient(
      90deg,
      #18181B 0px,
      #18181B 12px,
      transparent 12px,
      transparent 22px
    );
    background-size: 22px 5px;
    animation: xhMaintDashMarch 0.85s linear infinite;
  }
  .xh-maint-pulse {
    animation: xhMaintPulse 1.8s ease-in-out infinite;
  }
  @media (prefers-reduced-motion: reduce) {
    .xh-maint-boat,
    .xh-maint-wave-back,
    .xh-maint-wave-front,
    .xh-maint-smoke-1,
    .xh-maint-smoke-2,
    .xh-maint-smoke-3,
    .xh-maint-gull-1,
    .xh-maint-gull-2,
    .xh-maint-dash,
    .xh-maint-pulse {
      animation: none;
    }
  }
`;

export default function MaintenanceScreen() {
  return (
    <div className="xh-maint-root flex flex-col justify-between">
      <style>{MAINTENANCE_CSS}</style>

      {/* Top Deep Navy Status Bar */}
      <header
        className="w-full px-4 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2"
        style={{ background: '#1A1538', color: '#FDF9E2', borderBottom: '2px solid #18181B' }}
      >
        <div className="flex items-center gap-2.5 xh-maint-mono text-xs font-bold tracking-wide">
          <span
            className="w-2.5 h-2.5 rounded-full inline-block xh-maint-pulse"
            style={{ background: '#34D399' }}
            aria-hidden="true"
          />
          <span>XRPHARBOR</span>
          <span style={{ opacity: 0.45 }}>·</span>
          <span style={{ color: '#B8B5FF' }}>HARBOR UPGRADE</span>
        </div>

        <span
          className="xh-maint-mono text-[11px] font-extrabold uppercase px-2.5 py-0.5 tracking-wider"
          style={{
            background: '#FFE169',
            color: '#18181B',
            border: '1.5px solid #18181B',
          }}
        >
          V2 IN PROGRESS
        </span>
      </header>

      {/* Centered Maintenance Postcard */}
      <main className="w-full flex-1 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-12">
        <section
          className="w-full max-w-[780px] overflow-hidden"
          style={{
            background: '#FFFDF0',
            border: '2px solid #18181B',
            boxShadow: '6px 6px 0px #18181B',
          }}
          aria-labelledby="xh-maint-heading"
        >
          {/* Full-Width Animated Harbor Tugboat Scene */}
          <div
            className="relative w-full overflow-hidden"
            style={{
              background: '#FDF9E2',
              borderBottom: '2px solid #18181B',
            }}
          >
            {/* Subtle Harbor Coordinates Pill */}
            <div className="absolute top-3.5 left-4 z-10 hidden sm:flex items-center gap-1.5 xh-maint-mono text-[10px] font-bold uppercase px-2 py-0.5"
              style={{
                background: '#FFFDF0',
                color: '#18181B',
                border: '1.5px solid #18181B',
                boxShadow: '2px 2px 0px #18181B',
              }}
            >
              <span>XRPL HARBOR</span>
              <span style={{ opacity: 0.45 }}>·</span>
              <span>DRY DOCK</span>
            </div>

            {/* Sky + Gulls + Sun + Animated Tugboat */}
            <div className="relative h-[185px] sm:h-[215px] flex items-end justify-center px-4">
              {/* Left Seagull */}
              <svg
                className="xh-maint-gull-1 absolute left-[16%] sm:left-[22%] top-[34px] w-10 h-5"
                viewBox="0 0 36 16"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M2 10 Q10 2 18 9 Q26 2 34 10"
                  stroke="#18181B"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              </svg>

              {/* Right Seagull */}
              <svg
                className="xh-maint-gull-2 absolute right-[24%] sm:right-[28%] top-[24px] w-8 h-4"
                viewBox="0 0 36 16"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M2 10 Q10 2 18 9 Q26 2 34 10"
                  stroke="#18181B"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              </svg>

              {/* Warm Butter-Gold Sun */}
              <svg
                className="absolute right-[8%] sm:right-[12%] top-[20px] w-11 h-11 sm:w-12 sm:h-12"
                viewBox="0 0 40 40"
                aria-hidden="true"
              >
                <circle
                  cx="20"
                  cy="20"
                  r="14.5"
                  fill="#FFE66D"
                  stroke="#18181B"
                  strokeWidth="2.8"
                />
              </svg>

              {/* Exact Right-Facing Animated XRPHarbor Tugboat */}
              <svg
                viewBox="0 0 148 106"
                className="xh-maint-boat w-[195px] sm:w-[228px] h-auto relative z-10 -mb-4 overflow-visible"
                role="img"
                aria-label="Animated XRPHarbor tugboat riding waves"
              >
                {/* Rising Smoke Puffs */}
                <g transform="translate(52, 22)">
                  <g className="xh-maint-smoke-1">
                    <path
                      d="M -6 1 C -8 -2 -5 -6 -1 -6 C 1 -8 6 -7 7 -3 C 9 -1 8 4 4 5 L -4 5 C -7 5 -7 3 -6 1 Z"
                      fill="#FFFDF0"
                      stroke="#18181B"
                      strokeWidth="2.2"
                      strokeLinejoin="round"
                    />
                  </g>
                  <g className="xh-maint-smoke-2">
                    <path
                      d="M -5 1 C -7 -2 -4 -6 0 -5.5 C 2.5 -7.5 6.5 -6 7 -2.5 C 8.5 -0.5 7 4 3.5 4.5 L -3.5 4.5 C -6 4.5 -6.5 2.5 -5 1 Z"
                      fill="#FFFDF0"
                      stroke="#18181B"
                      strokeWidth="2.2"
                      strokeLinejoin="round"
                    />
                  </g>
                  <g className="xh-maint-smoke-3">
                    <path
                      d="M -4.5 1 C -6 -1.5 -3.5 -5 0 -4.8 C 2 -6.4 5.5 -5 6 -2 C 7.2 -0.2 6 3.5 3 4 L -3 4 C -5 4 -5.5 2.2 -4.5 1 Z"
                      fill="#FFFDF0"
                      stroke="#18181B"
                      strokeWidth="2.2"
                      strokeLinejoin="round"
                    />
                  </g>
                </g>

                {/* Mast & Periwinkle Pennant */}
                <line
                  x1="80"
                  y1="23"
                  x2="80"
                  y2="37"
                  stroke="#18181B"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <polygon
                  points="80,25 67,28.5 80,32"
                  fill="#B8B5FF"
                  stroke="#18181B"
                  strokeWidth="1.9"
                  strokeLinejoin="round"
                />
                <circle
                  cx="80"
                  cy="21"
                  r="3.4"
                  fill="#FFE66D"
                  stroke="#18181B"
                  strokeWidth="1.9"
                />

                {/* Smokestack */}
                <rect
                  x="46"
                  y="29"
                  width="13"
                  height="28"
                  rx="1.5"
                  fill="#1A1538"
                  stroke="#18181B"
                  strokeWidth="2.3"
                />
                <rect
                  x="46"
                  y="37"
                  width="13"
                  height="8.5"
                  fill="#FF8A8A"
                  stroke="#18181B"
                  strokeWidth="2"
                />
                <line
                  x1="47.5"
                  y1="49"
                  x2="57.5"
                  y2="49"
                  stroke="#FFFDF0"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                />
                <rect
                  x="44"
                  y="26"
                  width="17"
                  height="4.5"
                  rx="1.8"
                  fill="#1A1538"
                  stroke="#18181B"
                  strokeWidth="2.3"
                />

                {/* Lower Deckhouse */}
                <rect
                  x="38"
                  y="56"
                  width="60"
                  height="18"
                  rx="2.5"
                  fill="#FFFDF0"
                  stroke="#18181B"
                  strokeWidth="2.3"
                />
                <rect
                  x="45"
                  y="61"
                  width="11"
                  height="8"
                  rx="1.5"
                  fill="#B8B5FF"
                  stroke="#18181B"
                  strokeWidth="2"
                />
                <rect
                  x="61"
                  y="60"
                  width="10"
                  height="14"
                  rx="1"
                  fill="#FDF9E2"
                  stroke="#18181B"
                  strokeWidth="1.9"
                />
                <circle cx="68.5" cy="67" r="1.2" fill="#18181B" />
                <circle
                  cx="83"
                  cy="65"
                  r="4"
                  fill="#B8B5FF"
                  stroke="#18181B"
                  strokeWidth="2"
                />

                {/* Pilothouse */}
                <path
                  d="M 64 57 L 64 41 L 94 41 L 100 57 Z"
                  fill="#FFFDF0"
                  stroke="#18181B"
                  strokeWidth="2.3"
                  strokeLinejoin="round"
                />
                <rect
                  x="68"
                  y="45"
                  width="8.5"
                  height="8.5"
                  rx="1.5"
                  fill="#B8B5FF"
                  stroke="#18181B"
                  strokeWidth="2"
                />
                <path
                  d="M 80 45 L 92.5 45 L 95.5 53.5 L 80 53.5 Z"
                  fill="#B8B5FF"
                  stroke="#18181B"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <line
                  x1="83.5"
                  y1="51.5"
                  x2="88.5"
                  y2="46.8"
                  stroke="#FFFDF0"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                />
                <path
                  d="M 60 39.5 C 60 37.5 61.5 36.5 63.5 36.5 L 98.5 36.5 C 101 36.5 102.5 38.5 101.5 41 L 100 42 L 60 42 Z"
                  fill="#FF8A8A"
                  stroke="#18181B"
                  strokeWidth="2.3"
                  strokeLinejoin="round"
                />

                {/* Stern Bollard */}
                <rect
                  x="26"
                  y="67"
                  width="6"
                  height="7"
                  rx="1"
                  fill="#1A1538"
                  stroke="#18181B"
                  strokeWidth="1.9"
                />
                <line
                  x1="24"
                  y1="68.5"
                  x2="34"
                  y2="68.5"
                  stroke="#18181B"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                />

                {/* Coral & Deep Navy Hull */}
                <path
                  d="M 20 73 L 96 73 Q 114 73 128 64 C 127.5 78 122 89 113 96 L 28 96 C 21.5 91.5 19.5 82.5 20 73 Z"
                  fill="#FF8A8A"
                  stroke="#18181B"
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                />
                <path
                  d="M 20.6 83 L 123.5 83 C 120.8 89.2 117.2 93.4 113 96 L 28 96 C 23.6 92.6 21.4 88.2 20.6 83 Z"
                  fill="#1A1538"
                  stroke="#18181B"
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                />
                <line
                  x1="21.8"
                  y1="82.8"
                  x2="122.8"
                  y2="82.8"
                  stroke="#FFFDF0"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                />
                <circle cx="40" cy="89.4" r="3.2" fill="#FFFDF0" stroke="#18181B" strokeWidth="1.5" />
                <circle cx="58" cy="89.4" r="3.2" fill="#FFFDF0" stroke="#18181B" strokeWidth="1.5" />
                <circle cx="76" cy="89.4" r="3.2" fill="#FFFDF0" stroke="#18181B" strokeWidth="1.5" />

                {/* Life-Ring */}
                <g transform="translate(103, 78.2)">
                  <circle cx="0" cy="0" r="5.6" fill="#FFFDF0" stroke="#18181B" strokeWidth="1.8" />
                  <line x1="0" y1="-5.2" x2="0" y2="-2.4" stroke="#FF8A8A" strokeWidth="2.4" />
                  <line x1="0" y1="2.4" x2="0" y2="5.2" stroke="#FF8A8A" strokeWidth="2.4" />
                  <line x1="-5.2" y1="0" x2="-2.4" y2="0" stroke="#FF8A8A" strokeWidth="2.4" />
                  <line x1="2.4" y1="0" x2="5.2" y2="0" stroke="#FF8A8A" strokeWidth="2.4" />
                  <circle cx="0" cy="0" r="2.3" fill="#1A1538" stroke="#18181B" strokeWidth="1.4" />
                </g>

                {/* Bow Fender */}
                <path
                  d="M 127 67.5 C 131 70 130.5 76.5 126 80"
                  fill="none"
                  stroke="#18181B"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                />
              </svg>
            </div>

            {/* Seamless Dual-Layer Scrolling Periwinkle Waves */}
            <div className="relative h-[34px] sm:h-[38px] w-full overflow-hidden">
              <svg
                viewBox="0 0 1200 40"
                preserveAspectRatio="none"
                className="xh-maint-wave-back absolute left-0 bottom-0 h-full"
                aria-hidden="true"
              >
                <path
                  d="M0 16 Q37.5 29 75 16 T150 16 T225 16 T300 16 T375 16 T450 16 T525 16 T600 16 T675 16 T750 16 T825 16 T900 16 T975 16 T1050 16 T1125 16 T1200 16 L1200 40 L0 40 Z"
                  fill="#B8B5FF"
                  fillOpacity="0.78"
                />
                <path
                  d="M0 16 Q37.5 29 75 16 T150 16 T225 16 T300 16 T375 16 T450 16 T525 16 T600 16 T675 16 T750 16 T825 16 T900 16 T975 16 T1050 16 T1125 16 T1200 16"
                  fill="none"
                  stroke="#8C87F5"
                  strokeWidth="2.4"
                />
              </svg>
              <svg
                viewBox="0 0 1200 40"
                preserveAspectRatio="none"
                className="xh-maint-wave-front absolute left-0 bottom-0 h-full"
                aria-hidden="true"
              >
                <path
                  d="M0 22 Q30 10 60 22 T120 22 T180 22 T240 22 T300 22 T360 22 T420 22 T480 22 T540 22 T600 22 T660 22 T720 22 T780 22 T840 22 T900 22 T960 22 T1020 22 T1080 22 T1140 22 T1200 22 L1200 40 L0 40 Z"
                  fill="#FFFDF0"
                />
                <path
                  d="M0 22 Q30 10 60 22 T120 22 T180 22 T240 22 T300 22 T360 22 T420 22 T480 22 T540 22 T600 22 T660 22 T720 22 T780 22 T840 22 T900 22 T960 22 T1020 22 T1080 22 T1140 22 T1200 22"
                  fill="none"
                  stroke="#18181B"
                  strokeWidth="3.2"
                />
              </svg>
            </div>
          </div>

          {/* Upgrade Messaging & Status Section */}
          <div className="p-6 sm:p-8 space-y-5">
            <div className="space-y-3">
              <span
                className="inline-flex items-center gap-1.5 xh-maint-mono text-[11px] font-extrabold uppercase px-2.5 py-1 tracking-wider"
                style={{
                  background: '#B8B5FF',
                  color: '#18181B',
                  border: '1.5px solid #18181B',
                  boxShadow: '2px 2px 0px #18181B',
                }}
              >
                ⚓ DRY-DOCK MAINTENANCE
              </span>

              <h1
                id="xh-maint-heading"
                className="xh-maint-display text-3xl sm:text-4xl font-extrabold tracking-tight leading-[1.1]"
                style={{ color: '#18181B' }}
              >
                We&rsquo;re upgrading the harbor.
              </h1>

              <p
                className="text-sm sm:text-base leading-relaxed max-w-2xl"
                style={{ color: '#52525B' }}
              >
                XRPHarbor is currently docked for our V2 overhaul &mdash; bringing a brand-new
                storefront design, animated Pro creator frames, and faster XRP &amp; RLUSD
                escrow delivery.
              </p>
            </div>

            {/* Animated Marching-Dash Upgrade Track */}
            <div
              className="p-4 space-y-2.5"
              style={{
                background: '#FDF9E2',
                border: '2px solid #18181B',
                boxShadow: '3px 3px 0px #18181B',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 xh-maint-mono text-[11px] font-extrabold uppercase tracking-wide">
                <span style={{ color: '#18181B' }}>DEPLOYING V2 HARBOR INTERFACE</span>
                <span style={{ color: '#065F46' }}>78% · DOCKING SOON</span>
              </div>
              <div className="relative h-3.5 w-full flex items-center">
                <div
                  className="w-full"
                  style={{ borderTop: '2px dashed rgba(24, 24, 27, 0.28)' }}
                />
                <div
                  className="xh-maint-dash absolute left-0 h-[5px]"
                  style={{ width: '78%' }}
                />
                <span
                  className="absolute w-3.5 h-3.5 rounded-full"
                  style={{
                    left: 'calc(78% - 7px)',
                    background: '#FF8A8A',
                    border: '2px solid #18181B',
                  }}
                  aria-hidden="true"
                />
              </div>
            </div>

            {/* 3 Reassurance Status Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div
                className="p-3.5 space-y-1.5"
                style={{
                  background: '#FDF9E2',
                  border: '2px solid #18181B',
                  boxShadow: '2px 2px 0px #18181B',
                }}
              >
                <span
                  className="inline-block xh-maint-mono text-[10px] font-extrabold uppercase px-2 py-0.5"
                  style={{
                    background: '#A7F3D0',
                    color: '#065F46',
                    border: '1.5px solid #18181B',
                  }}
                >
                  ✓ ESCROWS SAFE
                </span>
                <p className="text-xs leading-relaxed" style={{ color: '#3F3F46' }}>
                  All on-chain XRP &amp; RLUSD escrows remain 100% untouched on the XRP Ledger.
                </p>
              </div>

              <div
                className="p-3.5 space-y-1.5"
                style={{
                  background: '#FDF9E2',
                  border: '2px solid #18181B',
                  boxShadow: '2px 2px 0px #18181B',
                }}
              >
                <span
                  className="inline-block xh-maint-mono text-[10px] font-extrabold uppercase px-2 py-0.5"
                  style={{
                    background: '#FFE169',
                    color: '#18181B',
                    border: '1.5px solid #18181B',
                  }}
                >
                  ✦ V2 ARRIVING
                </span>
                <p className="text-xs leading-relaxed" style={{ color: '#3F3F46' }}>
                  Refreshed storefront, verified creator studios, and instant R2 delivery.
                </p>
              </div>

              <div
                className="p-3.5 space-y-1.5"
                style={{
                  background: '#FDF9E2',
                  border: '2px solid #18181B',
                  boxShadow: '2px 2px 0px #18181B',
                }}
              >
                <span
                  className="inline-block xh-maint-mono text-[10px] font-extrabold uppercase px-2 py-0.5"
                  style={{
                    background: '#B8B5FF',
                    color: '#18181B',
                    border: '1.5px solid #18181B',
                  }}
                >
                  ⚓ BACK SHORTLY
                </span>
                <p className="text-xs leading-relaxed" style={{ color: '#3F3F46' }}>
                  Our crew is completing final harbor checks. Please check back soon.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Clean Minimal Footer */}
      <footer
        className="w-full px-4 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-2 xh-maint-mono text-[11px] font-bold"
        style={{
          background: '#1A1538',
          color: '#FDF9E2',
          borderTop: '2px solid #18181B',
        }}
      >
        <span style={{ opacity: 0.85 }}>
          XRPHARBOR · THE CREATOR MARKETPLACE ON THE XRP LEDGER
        </span>
        <span
          className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] font-extrabold uppercase"
          style={{
            background: '#A7F3D0',
            color: '#065F46',
            border: '1.5px solid #18181B',
          }}
        >
          ● XRPL MAINNET SECURE
        </span>
      </footer>
    </div>
  );
}
