import { useId } from 'react';
import Svg, { Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

// Approved tab icons (design/medbuddy-style.md "Icons · 1"): selected = glossy 3D object, otherwise = glass outline.
// Drawn on a 48 grid. react-native-svg has no blur filters, so shine and shadow use soft radial gradients instead.
export type TabIconName = 'heart' | 'pill' | 'shield' | 'calendar';

const HEART = 'M24 41C10 31 5 24 5 16.5 5 10.5 9.6 6 15.2 6c3.8 0 7 2.2 8.8 5.4C25.8 8.2 29 6 32.8 6 38.4 6 43 10.5 43 16.5 43 24 38 31 24 41Z';
const SHIELD = 'M24 4 40 9.5V22c0 10-7 17.5-16 22-9-4.5-16-12-16-22V9.5Z';

/** Gradient stops per object (light top-left → deep bottom-right). */
const FILL: Record<TabIconName, [string, string, string]> = {
  heart: ['#FFA191', '#F2513F', '#C42E27'],
  pill: ['#FFFFFF', '#F1EEEA', '#CFC9C2'],
  shield: ['#6683FF', '#2E46C6', '#19288A'],
  calendar: ['#C9BEB6', '#ADA29A', '#948982'],
};

function Shape({ name, fill, stroke, sw, dy = 0 }: { name: TabIconName; fill: string; stroke?: string; sw?: number; dy?: number }) {
  const t = dy ? `translate(0 ${dy})` : undefined;
  if (name === 'heart') return <Path d={HEART} fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" transform={t} />;
  if (name === 'shield') return <Path d={SHIELD} fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" transform={t} />;
  if (name === 'pill') return <Rect x="7" y={16 + dy} width="34" height="16" rx="8" fill={fill} stroke={stroke} strokeWidth={sw} transform="rotate(-45 24 24)" />;
  return <Rect x="7" y={10 + dy} width="34" height="31" rx="6" fill={fill} stroke={stroke} strokeWidth={sw} />;
}

export function TabIcon({ name, on, size = 30 }: { name: TabIconName; on: boolean; size?: number }) {
  const id = useId().replace(/:/g, '');
  const [a, b, c] = FILL[name];
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Defs>
        <RadialGradient id={`f${id}`} cx="35%" cy="25%" r="85%">
          <Stop offset="0" stopColor={a} /><Stop offset="0.5" stopColor={b} /><Stop offset="1" stopColor={c} />
        </RadialGradient>
        <RadialGradient id={`h${id}`} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={name === 'pill' ? 0.95 : 0.6} /><Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id={`s${id}`} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#2A1D18" stopOpacity="0.28" /><Stop offset="1" stopColor="#2A1D18" stopOpacity="0" />
        </RadialGradient>
        <LinearGradient id={`c${id}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFFFFF" /><Stop offset="0.45" stopColor="#D3D7DC" /><Stop offset="0.8" stopColor="#9AA1A9" /><Stop offset="1" stopColor="#E9ECEF" />
        </LinearGradient>
        <LinearGradient id={`k${id}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#F4F0EB" /><Stop offset="1" stopColor="#DCD5CE" />
        </LinearGradient>
      </Defs>

      {on ? (
        <G>
          <Ellipse cx="24" cy="43" rx="15" ry="3.5" fill={`url(#s${id})`} />
          <Shape name={name} fill={`url(#f${id})`} />
          {name === 'pill' && <Path d="M24 16v16" stroke="#D2CCC5" strokeWidth={1.2} transform="rotate(-45 24 24)" />}
          {name === 'calendar' && (
            <G>
              <Rect x="11" y="19" width="26" height="18" rx="3" fill={`url(#k${id})`} />
              <Rect x="15" y="5.5" width="4.5" height="9" rx="2.25" fill={`url(#f${id})`} stroke="#857A73" strokeWidth={0.6} />
              <Rect x="28.5" y="5.5" width="4.5" height="9" rx="2.25" fill={`url(#f${id})`} stroke="#857A73" strokeWidth={0.6} />
            </G>
          )}
          {name === 'heart' && <Ellipse cx="15.5" cy="14" rx="6" ry="3.6" fill={`url(#h${id})`} transform="rotate(-30 15.5 14)" />}
          {name === 'shield' && <Ellipse cx="17" cy="13" rx="6" ry="3" fill={`url(#h${id})`} transform="rotate(-20 17 13)" />}
          {name === 'pill' && <Ellipse cx="17" cy="23" rx="6.5" ry="2" fill={`url(#h${id})`} transform="rotate(-45 17 23)" />}
          {name === 'calendar' && <Rect x="10" y="12" width="28" height="3" rx="1.5" fill="#FFFFFF" opacity={0.35} />}
        </G>
      ) : (
        <G fill="none">
          {/* Glass outline: faint dark rim for definition, chrome body, thin white top highlight. */}
          <Shape name={name} fill="none" stroke="rgba(40,44,52,0.16)" sw={3.6} />
          <Shape name={name} fill="none" stroke={`url(#c${id})`} sw={2.4} />
          <Shape name={name} fill="none" stroke="#FFFFFF" sw={0.8} dy={-0.5} />
          {name === 'pill' && <Path d="M24 16v16" stroke={`url(#c${id})`} strokeWidth={2} transform="rotate(-45 24 24)" />}
          {name === 'calendar' && (
            <G>
              <Path d="M7 19h34" stroke={`url(#c${id})`} strokeWidth={2} />
              <Rect x="15" y="5.5" width="4.5" height="9" rx="2.25" stroke={`url(#c${id})`} strokeWidth={1.8} />
              <Rect x="28.5" y="5.5" width="4.5" height="9" rx="2.25" stroke={`url(#c${id})`} strokeWidth={1.8} />
            </G>
          )}
        </G>
      )}
    </Svg>
  );
}
