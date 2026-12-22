import type { DayKey } from '@countable/shared';
import { Button, font, Txt, useColors } from '@countable/ui';
import { useState } from 'react';
import { View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { shortDate } from '../domain/days';

export interface ChartPoint { day: DayKey; value?: number }

const HEIGHT = 220;
const PAD = { top: 16, right: 12, bottom: 26, left: 44 };

function niceStep(range: number, count: number): number {
  const raw = range / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const lead = raw / power;
  return (lead <= 1 ? 1 : lead <= 2 ? 2 : lead <= 5 ? 5 : 10) * power;
}

/** One value per day, as bars from zero or as a line, with an optional target line. */
export function DayChart({ kind, points, target, format, name }: {
  kind: 'bar' | 'line';
  points: ChartPoint[];
  target?: { label: string; value: number };
  format: (value: number) => string;
  name: string;
}) {
  const c = useColors();
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const [table, setTable] = useState(false);

  const known = points.flatMap((p, i) => (p.value === undefined ? [] : [{ i, day: p.day, value: p.value }]));
  const values = [...known.map((p) => p.value), ...(target ? [target.value] : [])];
  let lo = kind === 'bar' ? 0 : Math.min(...values);
  let hi = Math.max(...values, kind === 'bar' ? 1 : -Infinity);
  if (kind === 'line') { const pad = Math.max((hi - lo) * 0.15, 1); lo -= pad; hi += pad; }
  const step = niceStep(hi - lo, 4);
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;
  const ticks = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step);

  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const band = plotW / points.length;
  const x = (i: number) => PAD.left + band * (i + 0.5);
  const y = (v: number) => PAD.top + plotH * (1 - (v - lo) / (hi - lo));
  const barW = Math.min(24, Math.max(2, band - 2));
  const dateTicks = [0, Math.floor((points.length - 1) / 2), points.length - 1];

  const focus = active === null ? undefined : known.find((p) => p.i === active);
  function pick(locationX: number) {
    if (!band || !known.length) return;
    const i = (locationX - PAD.left) / band - 0.5;
    setActive(known.reduce((best, p) => (Math.abs(p.i - i) < Math.abs(best.i - i) ? p : best)).i);
  }
  const touch = (e: GestureResponderEvent) => pick(e.nativeEvent.locationX);

  if (!known.length) return null;
  const last = known[known.length - 1]!;
  const shown = focus ?? last;

  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <Txt variant="small" muted>
          <Txt variant="small" bold>{format(shown.value)}</Txt>{`  ${shortDate(shown.day)}`}
        </Txt>
        <Button label={table ? 'Show chart' : 'Show table'} kind="quiet" onPress={() => setTable(!table)} />
      </View>
      {table ? (
        <View>
          {[...known].reverse().map((p) => (
            <View key={p.day} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderTopWidth: 1, borderColor: c.border }}>
              <Txt variant="small">{shortDate(p.day)}</Txt>
              <Txt variant="small">{format(p.value)}</Txt>
            </View>
          ))}
        </View>
      ) : (
        <View
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          accessible
          accessibilityRole="image"
          accessibilityLabel={`${name}. Latest ${format(last.value)} on ${shortDate(last.day)}.${target ? ` ${target.label} ${format(target.value)}.` : ''}`}
          onStartShouldSetResponder={() => true}
          onResponderGrant={touch}
          onResponderMove={touch}
          onPointerMove={(e) => pick(e.nativeEvent.offsetX)}
          onPointerLeave={() => setActive(null)}
          style={{ height: HEIGHT }}
        >
          {width > 0 ? (
            <Svg width={width} height={HEIGHT} style={{ pointerEvents: 'none' }}>
              {ticks.map((t) => (
                <Line key={t} x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke={c.border} strokeWidth={1} />
              ))}
              {ticks.map((t) => (
                <SvgText key={`l${t}`} x={PAD.left - 8} y={y(t) + 4} fontSize={12} fontFamily={font.regular} textAnchor="end" fill={c.textMuted}>
                  {Math.round(t * 10) / 10 >= 1000 ? Math.round(t).toLocaleString() : String(Math.round(t * 10) / 10)}
                </SvgText>
              ))}
              {[...new Set(dateTicks)].map((i, n, all) => (
                <SvgText key={i} x={n === 0 ? PAD.left : n === all.length - 1 ? width - PAD.right : x(i)} y={HEIGHT - 6} fontSize={12} fontFamily={font.regular}
                  textAnchor={n === 0 ? 'start' : n === all.length - 1 ? 'end' : 'middle'} fill={c.textMuted}>
                  {shortDate(points[i]!.day)}
                </SvgText>
              ))}
              {kind === 'bar'
                ? known.map((p) => {
                    const h = y(lo) - y(p.value);
                    const r = Math.min(4, h, barW / 2);
                    const l = x(p.i) - barW / 2;
                    return (
                      <Path key={p.day} fill={c.accent} opacity={focus && focus.i !== p.i ? 0.45 : 1}
                        d={`M${l} ${y(lo)}V${y(p.value) + r}q0 ${-r} ${r} ${-r}h${barW - 2 * r}q${r} 0 ${r} ${r}V${y(lo)}Z`} />
                    );
                  })
                : (
                  <Path d={known.map((p, n) => `${n ? 'L' : 'M'}${x(p.i)} ${y(p.value)}`).join('')} fill="none"
                    stroke={c.accent} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                )}
              {target ? (
                <>
                  <Line x1={PAD.left} x2={width - PAD.right} y1={y(target.value)} y2={y(target.value)} stroke={c.textMuted} strokeWidth={1.5} strokeDasharray="6 4" />
                  <Rect x={PAD.left + 2} y={y(target.value) - 19} rx={3} width={(target.label.length + format(target.value).length + 1) * 6.6 + 6} height={16} fill={c.surface} />
                  <SvgText x={PAD.left + 5} y={y(target.value) - 7} fontSize={12} fontFamily={font.regular} fill={c.text}>{`${target.label} ${format(target.value)}`}</SvgText>
                </>
              ) : null}
              {kind === 'line' ? (
                <>
                  {focus ? <Line x1={x(focus.i)} x2={x(focus.i)} y1={PAD.top} y2={HEIGHT - PAD.bottom} stroke={c.textMuted} strokeWidth={1} /> : null}
                  <Circle cx={x(shown.i)} cy={y(shown.value)} r={5} fill={c.accent} stroke={c.surface} strokeWidth={2} />
                </>
              ) : null}
            </Svg>
          ) : null}
        </View>
      )}
    </View>
  );
}
