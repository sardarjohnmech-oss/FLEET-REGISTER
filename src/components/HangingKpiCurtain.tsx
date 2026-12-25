import React from 'react';
import { SquarePlus } from 'lucide-react';

export interface HangingTagItem {
  id: string;
  topLeftLabel: string;
  topRightLabel: string;
  value: number;
  unitLabel: string;
  title: string;
  subtitle: string;
  accentHex: string;
  accentHoverHex: string;
  isSelected?: boolean;
  onClick: () => void;
}

interface HangingKpiCurtainProps {
  items: HangingTagItem[];
}

const UNIFORM_CHAIN_HEIGHT = 30;

const SWAY_PROFILES: {
  variantClass: string;
  duration: string;
  delay: string;
}[] = [
  { variantClass: 'hanging-tag-sway-a', duration: '5.8s', delay: '-0.7s' },
  { variantClass: 'hanging-tag-sway-b', duration: '6.3s', delay: '-2.1s' },
  { variantClass: 'hanging-tag-sway-c', duration: '5.9s', delay: '-1.3s' },
  { variantClass: 'hanging-tag-sway-a', duration: '6.6s', delay: '-3.4s' },
  { variantClass: 'hanging-tag-sway-b', duration: '5.5s', delay: '-0.3s' },
  { variantClass: 'hanging-tag-sway-c', duration: '6.1s', delay: '-2.8s' },
];

const FinialSvg: React.FC<{ side: 'left' | 'right' }> = ({ side }) => (
  <svg
    viewBox="0 0 56 28"
    className={`w-12 h-7 shrink-0 ${side === 'right' ? 'scale-x-[-1]' : ''} drop-shadow-[0_2px_2px_rgba(92,58,0,0.32)]`}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id={`gold-finial-${side}`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#8A5E08" />
        <stop offset="22%" stopColor="#FFF0A8" />
        <stop offset="40%" stopColor="#E6B229" />
        <stop offset="68%" stopColor="#A67109" />
        <stop offset="86%" stopColor="#5C3B00" />
        <stop offset="100%" stopColor="#94660B" />
      </linearGradient>
    </defs>
    {/* Tapered spear point */}
    <path
      d="M2 14 C8 12.2, 13 11.4, 17 10.8 L17 17.2 C13 16.6, 8 15.8, 2 14 Z"
      fill={`url(#gold-finial-${side})`}
      stroke="#6B4600"
      strokeWidth="0.5"
      strokeLinejoin="round"
    />
    {/* Turned ornate bulb */}
    <path
      d="M17 10.5 C21 5.5, 31 5.2, 36 9.6 L36 18.4 C31 22.8, 21 22.5, 17 17.5 Z"
      fill={`url(#gold-finial-${side})`}
      stroke="#6B4600"
      strokeWidth="0.55"
      strokeLinejoin="round"
    />
    {/* Specular gold ridge highlight */}
    <path
      d="M19.5 11.3 C23 8.1, 30 8.1, 34 10.9"
      fill="none"
      stroke="#FFF9DB"
      strokeOpacity="0.9"
      strokeWidth="1.35"
      strokeLinecap="round"
    />
    {/* Turned collar rings */}
    <rect
      x="36"
      y="7.5"
      width="4"
      height="13"
      rx="1.5"
      fill={`url(#gold-finial-${side})`}
      stroke="#6B4600"
      strokeWidth="0.45"
    />
    <rect
      x="40.5"
      y="9"
      width="3"
      height="10"
      rx="1"
      fill={`url(#gold-finial-${side})`}
      stroke="#6B4600"
      strokeWidth="0.45"
    />
    {/* Socket sleeve meeting pipe */}
    <rect
      x="43.5"
      y="9.5"
      width="12.5"
      height="9"
      fill={`url(#gold-finial-${side})`}
      stroke="#6B4600"
      strokeWidth="0.45"
    />
  </svg>
);

const CurtainRingSvg: React.FC = () => (
  <svg
    viewBox="0 0 28 36"
    className="w-7 h-9 shrink-0 drop-shadow-[0_2px_2px_rgba(92,58,0,0.3)]"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="gold-ring-metal" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#FFF0A8" />
        <stop offset="30%" stopColor="#E6B229" />
        <stop offset="65%" stopColor="#9C6A08" />
        <stop offset="100%" stopColor="#5C3B00" />
      </linearGradient>
      <linearGradient id="gold-eyelet-metal" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#FFF3BD" />
        <stop offset="45%" stopColor="#D99E1E" />
        <stop offset="100%" stopColor="#6B4600" />
      </linearGradient>
    </defs>
    {/* Subtle outer bronze edge for crispness on light canvas */}
    <circle
      cx="14"
      cy="13"
      r="10"
      fill="none"
      stroke="#5C3B00"
      strokeWidth="5.2"
    />
    {/* Brushed gold main ring */}
    <circle
      cx="14"
      cy="13"
      r="10"
      fill="none"
      stroke="url(#gold-ring-metal)"
      strokeWidth="4.0"
    />
    {/* Top-left metallic glint */}
    <path
      d="M6.4 9.5 A10 10 0 0 1 16.5 3.6"
      fill="none"
      stroke="#FFFBEB"
      strokeOpacity="0.9"
      strokeWidth="1.2"
      strokeLinecap="round"
    />
    {/* Bottom connector collar */}
    <rect
      x="11.8"
      y="21.3"
      width="4.4"
      height="3.8"
      rx="1"
      fill="url(#gold-eyelet-metal)"
      stroke="#5C3B00"
      strokeWidth="0.5"
    />
    {/* Eyelet hook */}
    <circle
      cx="14"
      cy="28.5"
      r="4.2"
      fill="none"
      stroke="#5C3B00"
      strokeWidth="3.2"
    />
    <circle
      cx="14"
      cy="28.5"
      r="4.2"
      fill="none"
      stroke="url(#gold-eyelet-metal)"
      strokeWidth="2.2"
    />
    <path
      d="M11 26.2 A4 4 0 0 1 15 24.5"
      fill="none"
      stroke="#FFFBEB"
      strokeOpacity="0.85"
      strokeWidth="0.85"
      strokeLinecap="round"
    />
  </svg>
);

const GoldChainSvg: React.FC = () => {
  const linkCount = 4;
  const vbH = UNIFORM_CHAIN_HEIGHT + 8;
  const step = (UNIFORM_CHAIN_HEIGHT - 2) / linkCount;
  return (
    <svg
      viewBox={`0 0 20 ${vbH}`}
      style={{ height: `${vbH}px` }}
      className="w-5 shrink-0 block overflow-visible drop-shadow-[0_1px_1px_rgba(92,58,0,0.22)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="chain-gold" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#6B4600" />
          <stop offset="28%" stopColor="#FFF0A8" />
          <stop offset="56%" stopColor="#E6B229" />
          <stop offset="82%" stopColor="#9C6A08" />
          <stop offset="100%" stopColor="#5C3B00" />
        </linearGradient>
      </defs>
      {Array.from({ length: linkCount }).map((_, idx) => {
        const y = idx * step + 1;
        const isFrontOval = idx % 2 === 0;
        if (isFrontOval) {
          return (
            <g key={idx}>
              <ellipse
                cx="10"
                cy={y + step * 0.55}
                rx="3.45"
                ry={step * 0.62}
                fill="none"
                stroke="#5C3B00"
                strokeWidth="2.8"
              />
              <ellipse
                cx="10"
                cy={y + step * 0.55}
                rx="3.45"
                ry={step * 0.62}
                fill="none"
                stroke="url(#chain-gold)"
                strokeWidth="1.95"
              />
            </g>
          );
        }
        return (
          <rect
            key={idx}
            x="8.5"
            y={y + 0.1}
            width="3"
            height={step * 1.18}
            rx="1.5"
            fill="url(#chain-gold)"
            stroke="#5C3B00"
            strokeWidth="0.55"
          />
        );
      })}
      {/* Bottom gold jump ring threading through the punched tag grommet */}
      <ellipse
        cx="10"
        cy={vbH - 3.5}
        rx="4.8"
        ry="5.2"
        fill="none"
        stroke="#5C3B00"
        strokeWidth="2.9"
      />
      <ellipse
        cx="10"
        cy={vbH - 3.5}
        rx="4.8"
        ry="5.2"
        fill="none"
        stroke="url(#chain-gold)"
        strokeWidth="2.0"
      />
    </svg>
  );
};

const GOLD_PIPE_STYLE: React.CSSProperties = {
  background:
    'linear-gradient(180deg, #7A5205 0%, #FFF3B8 22%, #F0BE38 42%, #B8820E 68%, #5E3D00 88%, #9A6C0A 100%)',
  boxShadow:
    '0 3px 6px rgba(92,58,0,0.28), inset 0 0.5px 0 rgba(255,250,220,0.8), inset 0 -0.5px 0 rgba(74,48,0,0.7)',
};

const GOLD_COLLAR_STYLE: React.CSSProperties = {
  background:
    'linear-gradient(180deg, #6B4600 0%, #FFEFA0 24%, #DAA21E 50%, #7A5104 82%, #503400 100%)',
  border: '0.5px solid rgba(92,58,0,0.6)',
};

export const HangingKpiCurtain: React.FC<HangingKpiCurtainProps> = ({ items }) => {
  return (
    <section
      aria-label="Executive KPI Summary"
      className="no-print relative pt-1 pb-2"
    >
      {/* Continuous Brushed-Gold Curtain Pipe with Ornate Finials (Desktop 6-across) */}
      <div className="hidden xl:flex items-center absolute left-[-14px] right-[-14px] top-1 h-[26px] pointer-events-none z-0">
        <FinialSvg side="left" />
        <div className="relative flex-1 flex items-center">
          <div
            className="w-full h-[9px] rounded-full"
            style={GOLD_PIPE_STYLE}
          />
          <div
            className="absolute left-3 w-2.5 h-[13px] rounded-xs"
            style={GOLD_COLLAR_STYLE}
          />
          <div
            className="absolute right-3 w-2.5 h-[13px] rounded-xs"
            style={GOLD_COLLAR_STYLE}
          />
        </div>
        <FinialSvg side="right" />
      </div>

      {/* Hanging Tag Columns (strictly 1 ring per KPI tag, uniform level) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-x-3 gap-y-5 items-stretch relative z-10">
        {items.map((item, idx) => {
          const profile = SWAY_PROFILES[idx % SWAY_PROFILES.length];
          return (
            <div key={item.id} className="flex flex-col items-center min-w-0 h-full">
              {/* Pipe Segment (tablet/mobile wrapped rows) + Active Gold Ring */}
              <div className="relative w-full h-9 flex items-start justify-center pointer-events-none shrink-0">
                <div
                  className={`xl:hidden absolute top-[8.5px] h-[9px] ${
                    idx === 0 ? 'left-0 rounded-l-full' : '-left-1.5'
                  } ${idx === items.length - 1 ? 'right-0 rounded-r-full' : '-right-1.5'}`}
                  style={GOLD_PIPE_STYLE}
                />
                <div className="relative z-10">
                  <CurtainRingSvg />
                </div>
              </div>

              {/* Pendulum Sway Container (pivots directly from the ring eyelet hook) */}
              <div
                className={`w-full flex-1 flex flex-col items-center -mt-[8px] hanging-tag-sway ${profile.variantClass}`}
                style={
                  {
                    '--sway-dur': profile.duration,
                    '--sway-delay': profile.delay,
                  } as React.CSSProperties
                }
              >
                {/* Uniform-height metallic gold link chain */}
                <div className="relative z-20 pointer-events-none shrink-0">
                  <GoldChainSvg />
                </div>

                {/* Punched Hang-Tag KPI Card — Brushed-Chrome Riveted Hardware Bezel */}
                <button
                  type="button"
                  onClick={item.onClick}
                  className={`kpi-chrome-bezel w-full flex-1 -mt-[8px] text-left flex flex-col cursor-pointer group ${
                    item.isSelected ? 'kpi-chrome-bezel-selected' : ''
                  }`}
                  style={
                    {
                      '--tag-accent': item.accentHex,
                      '--tag-accent-glow': `${item.accentHex}88`,
                    } as React.CSSProperties
                  }
                >
                  {/* 4 Corner Brass Mounting Screws / Rivets */}
                  <span className="kpi-screw top-[2.5px] left-[10px]" aria-hidden="true" />
                  <span className="kpi-screw top-[2.5px] right-[10px]" aria-hidden="true" />
                  <span className="kpi-screw bottom-[2.5px] left-[10px]" aria-hidden="true" />
                  <span className="kpi-screw bottom-[2.5px] right-[10px]" aria-hidden="true" />

                  {/* Punched circular hole with realistic brushed-gold grommet eyelet */}
                  <div
                    className="absolute top-[1.5px] left-1/2 -translate-x-1/2 z-30 w-[14px] h-[14px] rounded-full bg-[#EBF0F4] pointer-events-none"
                    style={{
                      border: '2.5px solid #D4A017',
                      boxShadow:
                        'inset 0 1.5px 2.5px rgba(92,58,0,0.42), 0 0 0 1px rgba(107,70,0,0.6), 0 1px 1px rgba(255,244,194,0.85)',
                    }}
                    aria-hidden="true"
                  >
                    <span className="block w-full h-full rounded-full ring-1 ring-[#FFF3BD]/70" />
                  </div>

                  {/* Luminous bottom reflection cast onto the chrome bezel */}
                  <span
                    className="kpi-bottom-glow"
                    style={{ backgroundColor: item.accentHex }}
                    aria-hidden="true"
                  />

                  {/* Inset Metallic + Color-Coded Hardware Plate */}
                  <div className="kpi-inner-plate z-10">
                    {/* Brushed-Silver Readout Surface */}
                    <div className="kpi-readout-panel px-2.5 pt-5 pb-3 flex-1 flex flex-col justify-between">
                      <div className="flex items-center justify-between gap-1.5 text-[10px] text-slate-500">
                        <span className="font-semibold truncate">{item.topLeftLabel}</span>
                        <span className="font-mono-tabular font-medium truncate">
                          {item.topRightLabel}
                        </span>
                      </div>
                      <div className="mt-1.5 text-center">
                        <div className="text-[28px] font-bold text-[#1E293B] font-mono-tabular leading-none tracking-tight drop-shadow-[0_1px_0_rgba(255,255,255,0.9)]">
                          {item.value}
                        </div>
                        <div className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          {item.unitLabel}
                        </div>
                      </div>
                    </div>

                    {/* Vivid Glossy Inset Footer Plate (matches reference chip glow) */}
                    <div
                      className="kpi-accent-plate px-2.5 py-2 text-white flex items-center justify-between gap-1.5 transition-all group-hover:brightness-105"
                      style={{ '--tag-accent': item.accentHex } as React.CSSProperties}
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold leading-tight truncate">
                          {item.title}
                        </div>
                        <div className="text-[10px] text-white/92 leading-tight truncate mt-0.5">
                          {item.subtitle}
                        </div>
                      </div>
                      <SquarePlus
                        className="w-4 h-4 shrink-0 text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.28)]"
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
