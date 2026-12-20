import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { LogoMark, Wordmark } from './Logo';
import type { FamilyData, Lang } from './types';
import type { Scene } from './scene';
import { CARD_W } from './scene';
import type { Kin } from './kinship';
import { kinLabel } from './kinship';
import { ageOf, t } from './i18n';
import type { Key } from './i18n';
import { Avatar } from './Avatar';
import { ghostRel, isGhost } from './ghosts';

type Props = {
  data: FamilyData;
  scene: Scene;
  lang: Lang;
  kin: Map<string, Kin>;
  focusId: string;
  selectedId: string | null;
  title: string;
  onSelect: (id: string | null) => void;
  onGhost: (id: string) => void;
};

export type TreeHandle = {
  fit: () => void;
  centerOn: (id: string) => void;
  zoomBy: (f: number) => void;
  ensureVisible: (id: string) => void;
  sheet: () => HTMLDivElement | null;
};

function roundedPath(pts: [number, number][], r = 12): string {
  if (pts.length < 2) return '';
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[i + 1];
    const l1 = Math.hypot(x1 - x0, y1 - y0);
    const l2 = Math.hypot(x2 - x1, y2 - y1);
    const rr = Math.min(r, l1 / 2, l2 / 2);
    const ax = x1 - ((x1 - x0) / (l1 || 1)) * rr;
    const ay = y1 - ((y1 - y0) / (l1 || 1)) * rr;
    const bx = x1 + ((x2 - x1) / (l2 || 1)) * rr;
    const by = y1 + ((y2 - y1) / (l2 || 1)) * rr;
    d += ` L${ax},${ay} Q${x1},${y1} ${bx},${by}`;
  }
  const last = pts[pts.length - 1];
  return d + ` L${last[0]},${last[1]}`;
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return parts.length === 1 ? Array.from(parts[0])[0] : Array.from(parts[0])[0] + Array.from(parts[1])[0];
}

const LEAF = 'M0,0 C5,-7 15,-7 22,0 C15,7 5,7 0,0Z';

const BARK = (
  <linearGradient id="bark" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stopColor="#4a2e17" />
    <stop offset="0.45" stopColor="#7a4d29" />
    <stop offset="1" stopColor="#4a2e17" />
  </linearGradient>
);

const CLOUD = 'M0,30 C0,14 16,4 30,10 C36,-4 62,-6 70,10 C84,4 100,14 98,30 Z';
const BIRD = 'M-12,0 q6,-7 12,0 q6,-7 12,0';

/** Sky, sun, clouds, birds and far hills: behind the tree, never moves with it. */
function TreeBack({ scene }: { scene: Scene }) {
  const { width: W, height: H, trunk } = scene;
  const g = trunk?.groundY ?? H - 160;
  const sunX = W - 130;
  const sunY = 118;
  return (
    <svg className="art back" width={W} height={H} aria-hidden="true" style={{ ['--fly' as string]: `${W + 240}px` }}>
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#bfdbe6" />
          <stop offset="0.45" stopColor="#eaf2ea" />
          <stop offset="0.8" stopColor="#fbeed6" />
          <stop offset="1" stopColor="#f9dfbd" />
        </linearGradient>
        <radialGradient id="sunglow">
          <stop offset="0" stopColor="#fff1c2" stopOpacity="0.95" />
          <stop offset="0.55" stopColor="#fbe3a0" stopOpacity="0.45" />
          <stop offset="1" stopColor="#fbe3a0" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width={W} height={H} fill="url(#sky)" />
      <g className="godrays" style={{ transformOrigin: `${sunX}px ${sunY}px` }}>
        {Array.from({ length: 7 }).map((_, i) => (
          <path key={i} d={`M${sunX},${sunY} L${sunX - 900},${sunY + 260 + i * 170} L${sunX - 900},${sunY + 330 + i * 170} Z`} fill="#fff3cf" opacity={0.16} />
        ))}
      </g>
      <g className="sun" style={{ transformOrigin: `${sunX}px ${sunY}px` }}>
        <circle className="sun-glow" cx={sunX} cy={sunY} r={120} fill="url(#sunglow)" style={{ transformOrigin: `${sunX}px ${sunY}px` }} />
        <g className="sun-rays" style={{ transformOrigin: `${sunX}px ${sunY}px` }}>
          {Array.from({ length: 12 }).map((_, i) => (
            <path key={i} d={`M${sunX},${sunY - 62} l5,-20 l-10,0 Z`} fill="#f6cf62" opacity={0.7} transform={`rotate(${i * 30} ${sunX} ${sunY})`} />
          ))}
        </g>
        <circle cx={sunX} cy={sunY} r={46} fill="#f3c04f" />
        <circle cx={sunX - 12} cy={sunY - 12} r={18} fill="#f9da7f" opacity={0.7} />
      </g>
      {[
        { x: W * 0.12, y: 70, s: 1.3, d: 0 },
        { x: W * 0.55, y: 150, s: 0.9, d: -22 },
        { x: W * 0.8, y: 250, s: 1.1, d: -40 },
      ].map((c, i) => (
        <g key={'cl' + i} className="cloud" style={{ animationDelay: `${c.d}s` }}>
          <path d={CLOUD} fill="#ffffff" opacity={0.85} transform={`translate(${c.x},${c.y}) scale(${c.s * 1.4})`} />
        </g>
      ))}
      {[
        { x: 130, y: 150, s: 1.15, d: 0 },
        { x: 175, y: 128, s: 0.9, d: -0.3 },
        { x: 210, y: 166, s: 1, d: -0.6 },
        { x: 95, y: 182, s: 0.8, d: -0.15 },
      ].map((b, i) => (
        <g key={'bd' + i} className="flock">
          <g transform={`translate(${b.x},${b.y}) scale(${b.s})`}>
            <path className="wing" d={BIRD} fill="none" stroke="#35545a" strokeWidth={2.6} strokeLinecap="round" style={{ animationDelay: `${b.d}s` }} />
          </g>
        </g>
      ))}
      {scene.crown &&
        [0, 1, 2, 3, 4].map((i) => {
          const c = scene.crown!;
          const rx = c.rx * 1.08;
          const ry = c.ry * 0.75;
          const yc = c.cy - c.ry * 0.25;
          const path = `M${c.cx - rx},${yc} a${rx},${ry} 0 1,1 ${rx * 2},0 a${rx},${ry} 0 1,1 ${-rx * 2},0`;
          return (
            <g key={'orb' + i} className="orbit-bird">
              <g>
                <path className="wing" d={BIRD} fill="none" stroke="#35545a" strokeWidth={2.8} strokeLinecap="round" transform={`scale(${1.3 - i * 0.12})`} style={{ animationDelay: `${-i * 0.2}s` }} />
                <animateMotion dur={`${22 + i * 3}s`} begin={`${-i * 4.4}s`} repeatCount="indefinite" path={path} />
              </g>
            </g>
          );
        })}
      <path d={`M0,${g - 40} Q${W * 0.22},${g - 140} ${W * 0.45},${g - 50} T${W},${g - 80} L${W},${H} L0,${H} Z`} fill="#c3dea6" />
      <path d={`M0,${g - 10} Q${W * 0.3},${g - 80} ${W * 0.62},${g - 20} T${W},${g - 30} L${W},${H} L0,${H} Z`} fill="#a8cf86" />
    </svg>
  );
}

/** The tree itself: crown, trunk, branches, leaves. It sways gently with the people on it. */
function TreeBody({ scene }: { scene: Scene }) {
  const { width: W, height: H, trunk } = scene;
  return (
    <svg className="art body" width={W} height={H} aria-hidden="true">
      <defs>
        {BARK}
        {[
          ['#b9e08f', '#6fae52', '#356f2f'],
          ['#a9d886', '#5f9f47', '#2f652b'],
          ['#c4e69a', '#78b45a', '#3c7834'],
        ].map(([hi, mid, lo], i) => (
          <radialGradient key={i} id={'lb' + i} cx="0.38" cy="0.34" r="0.7" fx="0.3" fy="0.26">
            <stop offset="0" stopColor={hi} />
            <stop offset="0.55" stopColor={mid} />
            <stop offset="1" stopColor={lo} />
          </radialGradient>
        ))}
        {[
          ['#d4ec9c', '#8cc25a', '#4d8a34'],
          ['#b6e08e', '#62a955', '#2c6b38'],
          ['#92ca7c', '#3f8a4a', '#1c5230'],
          ['#a8d6a0', '#549c66', '#265f42'],
          ['#d2dc8a', '#8fae4b', '#4d6b2a'],
        ].map(([hi, mid, lo], i) => (
          <radialGradient key={'lv' + i} id={'lv' + i} cx="0.4" cy="0.36" r="0.68" fx="0.32" fy="0.26">
            <stop offset="0" stopColor={hi} />
            <stop offset="0.55" stopColor={mid} />
            <stop offset="1" stopColor={lo} />
          </radialGradient>
        ))}
        {scene.crown && (
          <clipPath id="crownclip">
            {scene.crownBack.map((b, i) => (
              <circle key={i} cx={b.cx} cy={b.cy} r={b.r} />
            ))}
          </clipPath>
        )}
        <linearGradient id="sweep" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff8d8" stopOpacity="0" />
          <stop offset="0.5" stopColor="#fff8d8" stopOpacity="0.32" />
          <stop offset="1" stopColor="#fff8d8" stopOpacity="0" />
        </linearGradient>
        {/* soft sunlit patches on top of the leaves */}
        <radialGradient id="cg2" cx="0.45" cy="0.42" r="0.55">
          <stop offset="0" stopColor="#c9ea9c" stopOpacity="0.95" />
          <stop offset="0.6" stopColor="#9fd27a" stopOpacity="0.45" />
          <stop offset="1" stopColor="#7fbf66" stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* far, hazy leaves behind the crown give it depth */}
      {scene.haze.map((b, i) => (
        <circle key={'hz' + i} cx={b.cx} cy={b.cy} r={b.r} fill="#9cc98a" opacity={0.55} />
      ))}
      {/* aerial roots (vizhuthu) hang from the crown; the thick ones reach the grass */}
      {scene.props.map((r, i) => (
        <g key={'pr' + i} className={r.pillar ? undefined : 'root-sway'} style={r.pillar ? undefined : { transformOrigin: `${r.x}px ${r.y0}px`, animationDelay: `${-(i % 6) * 0.8}s`, animationDuration: `${4.5 + (i % 4) * 0.9}s` }}>
          <path d={r.d} fill="none" stroke={r.pillar ? '#5f3b1e' : '#7a5030'} strokeWidth={r.w} strokeLinecap="round" opacity={r.pillar ? 1 : 0.85} />
          {r.pillar && <path d={r.d} fill="none" stroke="#9a6a3c" strokeWidth={r.w * 0.3} strokeLinecap="round" opacity={0.6} transform={`translate(${-r.w * 0.2},0)`} />}
        </g>
      ))}
      {trunk && <path d={trunk.d} fill="url(#bark)" />}
      {trunk?.grooves?.map((d, i) => <path key={'gv' + i} d={d} fill="none" stroke="#3e2512" strokeWidth={4} strokeLinecap="round" opacity={0.32} />)}
      {/* the big limbs spreading under the crown */}
      {scene.limbs.map((b, i) => (
        <g key={'lm' + i}>
          <path d={b.d} fill="none" stroke="#4f3119" strokeWidth={b.w} strokeLinecap="round" />
          <path d={b.d} fill="none" stroke="#8a5a2e" strokeWidth={b.w * 0.35} strokeLinecap="round" opacity={0.55} transform="translate(0,-3)" />
        </g>
      ))}
      {/* the banyan crown: dark silhouette, middle shade, sunlit tops */}
      {scene.crown && (
        <g className="crown" style={{ transformOrigin: `${scene.crown.cx}px ${scene.crown.cy + scene.crown.ry}px` }}>
          {scene.crownBack.map((b, i) => (
            <circle key={'cs' + i} cx={b.cx + 6} cy={b.cy + 14} r={b.r} fill="#1d4a2a" opacity={0.35} />
          ))}
          {scene.crownBack.map((b, i) => (
            <circle key={'cb' + i} cx={b.cx} cy={b.cy} r={b.r} fill={b.fill} />
          ))}
          {scene.canopy.map((b, i) => (
            <circle key={'cm' + i} cx={b.cx} cy={b.cy} r={b.r} fill={b.fill} />
          ))}
          <g className="crown-lit">
            {scene.crownLight.map((b, i) => (
              <circle key={'cl' + i} className={i % 3 === 0 ? 'shimmer' : undefined} style={i % 3 === 0 ? { animationDelay: `${-(i % 7) * 0.9}s` } : undefined} cx={b.cx} cy={b.cy} r={b.r * 1.25} fill="url(#cg2)" />
            ))}
          </g>
          {/* sunlight slowly drifting across the leaves */}
          <g clipPath="url(#crownclip)">
            <rect
              className="sweep"
              x={scene.crown.cx - scene.crown.rx * 1.6}
              y={scene.crown.cy - scene.crown.ry * 1.4}
              width={scene.crown.rx * 0.9}
              height={scene.crown.ry * 2.8}
              fill="url(#sweep)"
              transform={`rotate(18 ${scene.crown.cx} ${scene.crown.cy})`}
              style={{ ['--sweep' as string]: `${scene.crown.rx * 3.2}px` }}
            />
          </g>
        </g>
      )}
      {scene.branches.map((b, i) =>
        b.ghost ? (
          <path key={'br' + i} className="ghost" d={b.d} fill="none" stroke="#8c5b31" strokeWidth={4} strokeDasharray="2 10" strokeLinecap="round" opacity={0.7} />
        ) : (
          <g key={'br' + i}>
            <path d={b.d} fill="none" stroke="#5b391d" strokeWidth={b.w} strokeLinecap="round" />
            <path d={b.d} fill="none" stroke="#9a6a3c" strokeWidth={Math.max(2, b.w * 0.3)} strokeLinecap="round" opacity={0.7} />
          </g>
        ),
      )}
      {/* each family on its own leafy cushion, swaying gently in the breeze */}
      {scene.pods.map((p, i) => (
        <g key={'pd' + i} className="pod" style={{ transformOrigin: `${p.ox}px ${p.oy}px`, animationDelay: `${-(i % 5) * 1.3}s`, animationDuration: `${5.5 + (i % 3)}s` }}>
          {p.back.map((b, j) => (
            <circle key={'b' + j} cx={b.cx} cy={b.cy} r={b.r} fill={b.fill} opacity={0.28} />
          ))}
          {p.front.map((b, j) => (
            <circle key={'f' + j} cx={b.cx} cy={b.cy} r={b.r} fill={b.fill} opacity={0.94} />
          ))}
        </g>
      ))}
      {scene.glows.map((b, i) => (
        <circle key={'gl' + i} cx={b.cx} cy={b.cy} r={b.r} fill={b.fill} opacity={0.5} />
      ))}
      {scene.couples.map((c, i) => {
        const mx = (c.x1 + c.x2) / 2;
        if (c.ghost) return <path key={'cp' + i} className="ghost" d={`M${c.x1},${c.y} L${c.x2},${c.y}`} stroke="#8c5b31" strokeWidth={4} strokeDasharray="2 10" strokeLinecap="round" opacity={0.7} />;
        return (
          <g key={'cp' + i}>
            <path d={`M${c.x1},${c.y} Q${mx},${c.y + 10} ${c.x2},${c.y}`} fill="none" stroke="#5b391d" strokeWidth={6} strokeLinecap="round" />
            <path
              className="heart"
              style={{ transformOrigin: `${mx}px ${c.y}px` }}
              d={`M${mx},${c.y + 8} c-9,-7 -13,-13 -7,-18 c4,-3 7,0 7,3 c0,-3 3,-6 7,-3 c6,5 2,11 -7,18Z`}
              fill="#c8385c"
              stroke="#fff6e8"
              strokeWidth={2}
            />
          </g>
        );
      })}
      {scene.leaves.map((l, i) => (
        <g key={'l' + i} transform={`translate(${l.x},${l.y}) rotate(${l.rot}) scale(${l.s})`}>
          <path className={i % 4 === 0 ? 'flutter' : undefined} style={i % 4 === 0 ? { animationDelay: `${-(i % 7) * 0.6}s` } : undefined} d={LEAF} fill={l.fill} />
        </g>
      ))}
      {scene.flowers.map((f, i) => (
        <g key={'f' + i}>
          <circle cx={f.x} cy={f.y} r={f.r} fill="#fff6f2" />
          <circle cx={f.x} cy={f.y} r={f.r * 0.45} fill="#f0a72c" />
        </g>
      ))}
    </svg>
  );
}

/** Ground in front of the trunk, and a few leaves drifting down. */
function TreeFront({ scene }: { scene: Scene }) {
  const { width: W, height: H, trunk, crown } = scene;
  const g = trunk?.groundY ?? H - 160;
  const falling = crown
    ? Array.from({ length: 7 }).map((_, i) => ({
        x: crown.cx + Math.cos(i * 2.3) * crown.rx * 0.75,
        y: crown.cy + crown.ry * (0.2 + (i % 3) * 0.15),
        dur: 9 + (i % 4) * 2.2,
        delay: -i * 1.9,
        fill: ['#7cb85d', '#a6cf7a', '#e0b14a', '#91c46c'][i % 4],
      }))
    : [];
  const fall = Math.max(200, g - (crown ? crown.cy : 0) + 40);
  return (
    <svg className="art front" width={W} height={H} aria-hidden="true">
      <defs>
        <linearGradient id="hill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7fb35a" />
          <stop offset="1" stopColor="#4d8a3a" />
        </linearGradient>
      </defs>
      {trunk &&
        trunk.roots.map((d, i) => <path key={'r' + i} d={d} fill="none" stroke="#5b391d" strokeWidth={9} strokeLinecap="round" />)}
      <path d={`M0,${g + 30} Q${W / 2},${g - 50} ${W},${g + 30} L${W},${H} L0,${H} Z`} fill="url(#hill)" />
      <ellipse cx={W / 2} cy={g + 26} rx={Math.min(W * 0.42, (crown?.rx ?? 300) * 0.9)} ry={34} fill="#2d5a24" opacity={0.28} />
      {Array.from({ length: Math.floor(W / 60) }).map((_, i) => {
        const x = 30 + i * 60 + ((i * 37) % 23);
        const y = g + 70 + ((i * 53) % 90);
        return (
          <path key={'gr' + i} className={i % 2 ? 'grass' : 'grass g2'} style={{ transformOrigin: `${x}px ${y}px` }} d={`M${x},${y} l-6,-14 M${x},${y} l0,-18 M${x},${y} l6,-14`} stroke="#3f7431" strokeWidth={2.5} strokeLinecap="round" />
        );
      })}
      {/* where the pillar roots go into the ground */}
      {scene.props
        .filter((r) => r.pillar)
        .map((r, i) => (
          <path key={'pb' + i} d={`M${r.x - r.w * 1.6},${g + 18} Q${r.x - r.w * 0.4},${g + 4} ${r.x - r.w * 0.45},${g - 14} L${r.x + r.w * 0.45},${g - 14} Q${r.x + r.w * 0.4},${g + 4} ${r.x + r.w * 1.6},${g + 18} Z`} fill="#5f3b1e" />
        ))}
      {/* little flowers of many colours in the grass */}
      {scene.meadow.map((f, i) => (
        <g key={'md' + i} className={i % 3 ? 'grass' : 'grass g2'} style={{ transformOrigin: `${f.x}px ${f.y + 14}px` }}>
          <path d={`M${f.x},${f.y + 14} q2,-8 0,-14`} stroke="#3f7431" strokeWidth={2} fill="none" />
          {[0, 72, 144, 216, 288].map((a) => (
            <circle key={a} cx={f.x + Math.cos((a * Math.PI) / 180) * f.r * 0.75} cy={f.y + Math.sin((a * Math.PI) / 180) * f.r * 0.75} r={f.r * 0.62} fill={f.c} />
          ))}
          <circle cx={f.x} cy={f.y} r={f.r * 0.45} fill={f.c === '#f3c04f' ? '#e0762c' : '#f6d04d'} />
        </g>
      ))}
      <g className="falling">
        {falling.map((f, i) => (
          <g key={'fa' + i} transform={`translate(${f.x},${f.y})`}>
            <g className="fall" style={{ animationDuration: `${f.dur}s`, animationDelay: `${f.delay}s`, ['--fall' as string]: `${fall}px` }}>
              <path className="spin" d={LEAF} fill={f.fill} style={{ animationDuration: `${f.dur / 4}s` }} />
            </g>
          </g>
        ))}
      </g>
    </svg>
  );
}

function ChartArt({ scene }: { scene: Scene }) {
  return (
    <svg className="art" width={scene.width} height={scene.height} aria-hidden="true">
      {scene.lines.map((l, i) => (
        <path key={i} className={l.ghost ? 'ghost' : undefined} d={roundedPath(l.pts)} fill="none" stroke="#a9760f" strokeWidth={2} strokeLinejoin="round" strokeDasharray={l.ghost ? '3 7' : undefined} />
      ))}
      {scene.couples.map((c, i) => (
        <g key={'c' + i} className={c.ghost ? 'ghost' : undefined} opacity={c.ghost ? 0.5 : 1}>
          <line x1={c.x1} y1={c.y} x2={c.x2} y2={c.y} stroke="#e0a526" strokeWidth={3} />
          <circle cx={(c.x1 + c.x2) / 2} cy={c.y} r={5} fill="#e0a526" stroke="#fafaf5" strokeWidth={2.5} />
        </g>
      ))}
    </svg>
  );
}

export const TreeView = forwardRef<TreeHandle, Props>(function TreeView({ data, scene, lang, kin, focusId, selectedId, title, onSelect, onGhost }, ref) {
  const vp = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const [tf, setTf] = useState({ x: 0, y: 0, k: 1 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef<{ moved: boolean; lastDist?: number } | null>(null);

  const sheetW = scene.width;
  const sheetH = scene.height;

  const fit = useCallback(() => {
    const el = vp.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const k = Math.min(1.1, Math.max(0.12, Math.min((r.width - 24) / sheetW, (r.height - 24) / sheetH)));
    setTf({ k, x: (r.width - sheetW * k) / 2, y: Math.max(12, (r.height - sheetH * k) / 2) });
  }, [sheetW, sheetH]);

  const centerOn = useCallback(
    (id: string) => {
      const el = vp.current;
      const p = scene.people.find((pp) => pp.id === id);
      if (!el || !p) return fit();
      const r = el.getBoundingClientRect();
      const k = r.width < 700 ? 0.72 : 0.9;
      setTf({ k, x: r.width / 2 - (p.x + CARD_W / 2) * k, y: r.height / 2.4 - (p.y + 60) * k });
    },
    [scene, fit],
  );

  const zoomBy = useCallback((f: number) => {
    const el = vp.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setTf((s) => {
      const k = Math.min(2.5, Math.max(0.1, s.k * f));
      const cx = r.width / 2;
      const cy = r.height / 2;
      return { k, x: cx - ((cx - s.x) / s.k) * k, y: cy - ((cy - s.y) / s.k) * k };
    });
  }, []);

  // keep a tapped person clear of the side panel (desktop) or bottom sheet (phone)
  const ensureVisible = useCallback(
    (id: string) => {
      const el = vp.current;
      const p = scene.people.find((pp) => pp.id === id);
      if (!el || !p) return;
      const r = el.getBoundingClientRect();
      const phone = r.width < 760;
      const right = phone ? r.width : r.width - 372;
      const bottom = phone ? r.height * 0.28 : r.height;
      setTf((s) => {
        const cx = s.x + (p.x + CARD_W / 2) * s.k;
        const cy = s.y + (p.y + 60) * s.k;
        let { x, y } = s;
        if (cx < 40 || cx > right - 40) x += right / 2 - cx;
        if (cy < 60 || cy > bottom - 40) y += bottom / 2 - cy;
        return { ...s, x, y };
      });
    },
    [scene],
  );

  useImperativeHandle(ref, () => ({ fit, centerOn, zoomBy, ensureVisible, sheet: () => sheetRef.current }), [fit, centerOn, zoomBy, ensureVisible]);

  useEffect(() => {
    const el = vp.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const mx = e.clientX - r.left;
      const my = e.clientY - r.top;
      const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
      setTf((s) => {
        const k = Math.min(2.5, Math.max(0.1, s.k * f));
        return { k, x: mx - ((mx - s.x) / s.k) * k, y: my - ((my - s.y) / s.k) * k };
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const onPointerDown = (e: React.PointerEvent) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    drag.current = { moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev || !drag.current) return;
    const cur = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, cur);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const last = drag.current.lastDist;
      drag.current.lastDist = dist;
      drag.current.moved = true;
      if (last) {
        const r = vp.current!.getBoundingClientRect();
        const mx = (a.x + b.x) / 2 - r.left;
        const my = (a.y + b.y) / 2 - r.top;
        const f = dist / last;
        setTf((s) => {
          const k = Math.min(2.5, Math.max(0.1, s.k * f));
          return { k, x: mx - ((mx - s.x) / s.k) * k, y: my - ((my - s.y) / s.k) * k };
        });
      }
      return;
    }
    const dx = cur.x - prev.x;
    const dy = cur.y - prev.y;
    if (Math.abs(dx) + Math.abs(dy) > 2) {
      drag.current.moved = true;
      if (!vp.current!.hasPointerCapture(e.pointerId)) vp.current!.setPointerCapture(e.pointerId);
    }
    if (drag.current.moved) setTf((s) => ({ ...s, x: s.x + dx, y: s.y + dy }));
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2 && drag.current) drag.current.lastDist = undefined;
  };

  const handleClick = (id: string | null) => (e: React.MouseEvent) => {
    e.stopPropagation();
    if (drag.current?.moved) return;
    onSelect(id);
  };

  const meId = data.meId;
  const isTree = scene.style === 'tree';

  return (
    <div
      ref={vp}
      className="viewport"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClick={handleClick(null)}
    >
      <div className="stage" style={{ transform: `translate(${tf.x}px, ${tf.y}px) scale(${tf.k})` }}>
        <div ref={sheetRef} className={'sheet ' + scene.style} style={{ width: sheetW, height: sheetH }}>
          {isTree ? <TreeBack scene={scene} /> : <ChartArt scene={scene} />}
          <header className="sheet-head">
            <h2>{title}</h2>
            <p>{t(lang, 'people', { n: scene.people.filter((p) => !isGhost(p.id)).length })}</p>
          </header>
          <div className={isTree ? 'sway' : 'flat'} style={isTree && scene.trunk ? { transformOrigin: `${scene.width / 2}px ${scene.trunk.groundY}px` } : undefined}>
          {isTree && <TreeBody scene={scene} />}
          {scene.people.map(({ id, x, y }) => {
            const p = data.people[id];
            if (!p) return null;
            if (isGhost(id)) {
              const rel = ghostRel(id);
              const label =
                rel === 'child' ? `${t(lang, 'son')} / ${t(lang, 'daughter')}` : rel === 'spouse' ? t(lang, (p.gender === 'male' ? 'husband' : 'wife') as Key) : t(lang, rel as Key);
              return (
                <button
                  key={id}
                  className="person ghost"
                  style={{ left: x, top: y, width: CARD_W }}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!drag.current?.moved) onGhost(id);
                  }}
                >
                  <span className="medal ghost-medal">
                    <span aria-hidden="true">+</span>
                  </span>
                  <span className="ghost-label">{label}</span>
                </button>
              );
            }
            const k = kin.get(id);
            const age = ageOf(p.dob);
            const dates = p.late || p.dod ? (p.dob || p.dod ? [p.dob?.slice(0, 4) || '?', p.dod?.slice(0, 4) || ''].join(' – ') : '') : age !== null ? t(lang, 'years', { n: age }) : '';
            const cls = ['person', p.gender, p.late || p.dod ? 'late' : '', p.placeholder ? 'placeholder' : '', id === focusId ? 'focus' : '', id === selectedId ? 'selected' : '']
              .filter(Boolean)
              .join(' ');
            return (
              <button key={id} className={cls} style={{ left: x, top: y, width: CARD_W }} onClick={handleClick(id)} type="button">
                <span className="medal">
                  {p.photo ? <img src={p.photo} alt="" draggable={false} /> : p.placeholder ? <span className="initials">+</span> : <Avatar gender={p.gender} />}
                </span>
                <span className="plate">
                  <span className="pname">{p.placeholder ? t(lang, 'addName') : p.name}</span>
                  {dates && <span className="pdate">{dates}</span>}
                </span>
                {id === focusId ? <span className="kin you">{id === meId ? t(lang, 'you') : t(lang, 'focusMark')}</span> : k && <span className="kin">{kinLabel(k, lang)}</span>}
              </button>
            );
          })}
          </div>
          {isTree && <TreeFront scene={scene} />}
          <footer className="sheet-foot">{t(lang, 'madeWith')}</footer>
          {/* Vamshavali branding, only on downloaded and shared pictures */}
          <div className="brand-x brand-top" aria-hidden="true" style={{ transform: `scale(${Math.max(1, sheetW / 1450)})` }}>
            <LogoMark size={58} />
            <span>
              <Wordmark />
              <small>FAMILY TREE</small>
            </span>
          </div>
          <div className="brand-x brand-side" aria-hidden="true" style={{ transform: `translateY(-50%) scale(${Math.max(1, sheetW / 1450)})` }}>
            <span>VAMSHAVALI</span>
            <i />
            <small>FAMILY TREE</small>
          </div>
        </div>
      </div>
    </div>
  );
});
