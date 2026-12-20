import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { FamilyData, Lang } from './types';
import type { Scene } from './scene';
import { CARD_W } from './scene';
import type { Kin } from './kinship';
import { kinLabel } from './kinship';
import { fmtDate, t } from './i18n';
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

function TreeArt({ scene }: { scene: Scene }) {
  const { width: W, height: H, trunk } = scene;
  const g = trunk?.groundY ?? H - 160;
  return (
    <svg className="art" width={W} height={H} aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d7ecef" />
          <stop offset="0.55" stopColor="#f3f6ea" />
          <stop offset="1" stopColor="#fbf4df" />
        </linearGradient>
        <linearGradient id="bark" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#4a2e17" />
          <stop offset="0.45" stopColor="#7a4d29" />
          <stop offset="1" stopColor="#4a2e17" />
        </linearGradient>
        <linearGradient id="hill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7fb35a" />
          <stop offset="1" stopColor="#4d8a3a" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width={W} height={H} fill="url(#sky)" />
      {/* sun and birds */}
      <circle cx={W - 120} cy={110} r={70} fill="#fbe3a0" opacity={0.55} />
      <circle cx={W - 120} cy={110} r={44} fill="#f3c04f" />
      {[0, 1, 2].map((i) => (
        <path
          key={i}
          d={`M${110 + i * 46},${120 + (i % 2) * 22} q10,-10 20,0 q10,-10 20,0`}
          fill="none"
          stroke="#3c5a5e"
          strokeWidth={2.5}
          strokeLinecap="round"
        />
      ))}
      {/* far hills */}
      <path d={`M0,${g - 40} Q${W * 0.22},${g - 130} ${W * 0.45},${g - 50} T${W},${g - 70} L${W},${H} L0,${H} Z`} fill="#b9d89a" />
      {/* soft back leaves */}
      {scene.canopy.map((b, i) => (
        <circle key={'b' + i} cx={b.cx} cy={b.cy} r={b.r * 1.12} fill="#a9d08a" opacity={0.55} />
      ))}
      {scene.canopy.map((b, i) => (
        <circle key={'c' + i} cx={b.cx} cy={b.cy} r={b.r} fill={b.fill} opacity={0.42} />
      ))}
      {/* trunk, roots, branches */}
      {trunk && (
        <>
          {trunk.roots.map((d, i) => (
            <path key={'r' + i} d={d} fill="none" stroke="#5b391d" strokeWidth={9} strokeLinecap="round" />
          ))}
          <path d={trunk.d} fill="url(#bark)" />
        </>
      )}
      {scene.branches.map((b, i) =>
        b.ghost ? (
          <path key={'br' + i} className="ghost" d={b.d} fill="none" stroke="#8c5b31" strokeWidth={4} strokeDasharray="2 10" strokeLinecap="round" opacity={0.7} />
        ) : (
          <g key={'br' + i}>
            <path d={b.d} fill="none" stroke="#5b391d" strokeWidth={b.w} strokeLinecap="round" />
            <path d={b.d} fill="none" stroke="#8c5b31" strokeWidth={Math.max(2, b.w * 0.35)} strokeLinecap="round" opacity={0.8} />
          </g>
        ),
      )}
      {scene.couples.map((c, i) => {
        const mx = (c.x1 + c.x2) / 2;
        if (c.ghost) return <path key={'cp' + i} className="ghost" d={`M${c.x1},${c.y} L${c.x2},${c.y}`} stroke="#8c5b31" strokeWidth={4} strokeDasharray="2 10" strokeLinecap="round" opacity={0.7} />;
        return (
          <g key={'cp' + i}>
            <path d={`M${c.x1},${c.y} Q${mx},${c.y + 10} ${c.x2},${c.y}`} fill="none" stroke="#5b391d" strokeWidth={6} strokeLinecap="round" />
            <path
              d={`M${mx},${c.y + 8} c-9,-7 -13,-13 -7,-18 c4,-3 7,0 7,3 c0,-3 3,-6 7,-3 c6,5 2,11 -7,18Z`}
              fill="#c8385c"
              stroke="#fff6e8"
              strokeWidth={2}
            />
          </g>
        );
      })}
      {/* front leaves and flowers */}
      {scene.leaves.map((l, i) => (
        <path key={'l' + i} d={LEAF} transform={`translate(${l.x},${l.y}) rotate(${l.rot}) scale(${l.s})`} fill={l.fill} />
      ))}
      {scene.flowers.map((f, i) => (
        <g key={'f' + i}>
          <circle cx={f.x} cy={f.y} r={f.r} fill="#fff4f6" />
          <circle cx={f.x} cy={f.y} r={f.r * 0.45} fill="#f0a72c" />
        </g>
      ))}
      {/* ground */}
      <path d={`M0,${g + 30} Q${W / 2},${g - 50} ${W},${g + 30} L${W},${H} L0,${H} Z`} fill="url(#hill)" />
      {Array.from({ length: Math.floor(W / 60) }).map((_, i) => {
        const x = 30 + i * 60 + ((i * 37) % 23);
        const y = g + 70 + ((i * 53) % 90);
        return <path key={'gr' + i} d={`M${x},${y} l-6,-14 M${x},${y} l0,-18 M${x},${y} l6,-14`} stroke="#3f7431" strokeWidth={2.5} strokeLinecap="round" />;
      })}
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
          {isTree ? <TreeArt scene={scene} /> : <ChartArt scene={scene} />}
          <header className="sheet-head">
            <h2>{title}</h2>
            <p>{t(lang, 'people', { n: scene.people.filter((p) => !isGhost(p.id)).length })}</p>
          </header>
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
            const dates = p.late || p.dod ? [p.dob?.slice(0, 4) || '?', p.dod?.slice(0, 4) || ''].join(' – ') : fmtDate(lang, p.dob);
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
          <footer className="sheet-foot">{t(lang, 'madeWith')}</footer>
        </div>
      </div>
    </div>
  );
});
