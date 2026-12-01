import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, {
  Circle,
  G,
  Line,
  Polygon,
  Polyline,
  Text as SvgText,
} from 'react-native-svg';
import type { NavigationEdge, NavigationNode, RoomGeometry } from '../types';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const MIN_FIX_CONFIDENCE = 0.3;
const EMPTY_ROOMS: RoomGeometry[] = [];

interface Point {
  x: number;
  y: number;
}

interface ViewBox {
  minX: number;
  minY: number;
  width: number;
  height: number;
}

interface LabelCandidate {
  key: string;
  text: string;
  x: number;
  y: number;
  fill: string;
  bold: boolean;
  priority: number;
}

interface PlacedLabel extends LabelCandidate {
  labelX: number;
  labelY: number;
  textAnchor: 'middle' | 'start' | 'end';
}

interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface FloorMapProps {
  nodes: NavigationNode[];
  edges: NavigationEdge[];
  path: string[];
  floor: number;
  position: { x: number; y: number; floor: number } | null;
  confidence?: number;
  currentNodeId?: string | null;
  destination: { x: number; y: number; floor: number; name: string } | null;
  rooms?: RoomGeometry[];
  floorSize?: { width: number; height: number };
}

function overlaps(a: Rect, b: Rect) {
  return !(
    a.right < b.left ||
    a.left > b.right ||
    a.bottom < b.top ||
    a.top > b.bottom
  );
}

function placeLabels(
  candidates: LabelCandidate[],
  viewBox: ViewBox,
  occupied: Rect[],
  fontSize: number,
  markerRadius: number
): PlacedLabel[] {
  const placed: PlacedLabel[] = [];
  const boxes = [...occupied];
  const gap = markerRadius + fontSize * 0.45;

  for (const candidate of candidates) {
    const textWidth = Math.max(fontSize, candidate.text.length * fontSize * 0.52);
    const textHeight = fontSize * 1.25;
    const offsets: { dx: number; dy: number; textAnchor: PlacedLabel['textAnchor'] }[] = [
      { dx: 0, dy: -gap, textAnchor: 'middle' },
      { dx: 0, dy: gap + textHeight * 0.8, textAnchor: 'middle' },
      { dx: gap + textWidth / 2, dy: fontSize * 0.3, textAnchor: 'start' },
      { dx: -(gap + textWidth / 2), dy: fontSize * 0.3, textAnchor: 'end' },
      { dx: gap + textWidth / 2, dy: -gap, textAnchor: 'start' },
      { dx: -(gap + textWidth / 2), dy: -gap, textAnchor: 'end' },
    ];

    let chosen: PlacedLabel | null = null;
    let chosenBox: Rect | null = null;

    for (const offset of offsets) {
      const labelX = candidate.x + offset.dx;
      const labelY = candidate.y + offset.dy;
      const left =
        offset.textAnchor === 'middle'
          ? labelX - textWidth / 2
          : offset.textAnchor === 'start'
            ? labelX
            : labelX - textWidth;
      const box: Rect = {
        left,
        top: labelY - textHeight * 0.8,
        right: left + textWidth,
        bottom: labelY + textHeight * 0.25,
      };
      const inside =
        box.left >= viewBox.minX + fontSize * 0.5 &&
        box.right <= viewBox.minX + viewBox.width - fontSize * 0.5 &&
        box.top >= viewBox.minY + fontSize * 0.5 &&
        box.bottom <= viewBox.minY + viewBox.height - fontSize * 0.5;

      if (inside && !boxes.some((other) => overlaps(box, other))) {
        chosen = { ...candidate, labelX, labelY, textAnchor: offset.textAnchor };
        chosenBox = box;
        break;
      }
    }

    if (!chosen) {
      if (candidate.priority > 0) continue;
      const offset = offsets[0];
      chosen = {
        ...candidate,
        labelX: candidate.x + offset.dx,
        labelY: candidate.y + offset.dy,
        textAnchor: offset.textAnchor,
      };
    }

    placed.push(chosen);
    if (chosenBox) {
      boxes.push(chosenBox);
    } else {
      boxes.push({
        left: chosen.labelX - textWidth / 2,
        top: chosen.labelY - textHeight * 0.8,
        right: chosen.labelX + textWidth / 2,
        bottom: chosen.labelY + textHeight * 0.25,
      });
    }
  }

  return placed;
}

export default function FloorMap({
  nodes,
  edges,
  path,
  floor,
  position,
  confidence = 0,
  currentNodeId,
  destination,
  rooms = EMPTY_ROOMS,
  floorSize,
}: FloorMapProps) {
  const pulse = useRef(new Animated.Value(1)).current;
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const hasPosition =
    !!position && position.floor === floor && confidence >= MIN_FIX_CONFIDENCE;
  const hasDestination = !!destination && destination.floor === floor;

  useEffect(() => {
    let active = true;
    let loop: Animated.CompositeAnimation | null = null;

    AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (!active) return;

      loop?.stop();
      if (!reduced && hasPosition) {
        pulse.setValue(0.75);
        loop = Animated.loop(
          Animated.timing(pulse, {
            toValue: 1.45,
            duration: 1400,
            easing: Easing.out(Easing.quad),
            useNativeDriver: false,
          })
        );
        loop.start();
      } else {
        pulse.setValue(1);
      }
    });

    return () => {
      active = false;
      loop?.stop();
    };
  }, [hasPosition, pulse]);

  const floorRooms = useMemo(
    () => rooms.filter((room) => room.floor === floor),
    [rooms, floor]
  );
  const floorNodes = useMemo(
    () => nodes.filter((node) => node.floor === floor),
    [nodes, floor]
  );
  const nodeById = useMemo(
    () => new Map(floorNodes.map((node) => [node.id, node])),
    [floorNodes]
  );
  const floorEdges = useMemo(
    () =>
      edges.filter(
        (edge) => nodeById.has(edge.from_node) && nodeById.has(edge.to_node)
      ),
    [edges, nodeById]
  );

  if (floorNodes.length === 0 && floorRooms.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>No floor plan is available for this floor.</Text>
      </View>
    );
  }

  const bounds: Point[] = [];
  for (const room of floorRooms) {
    for (const point of room.points) bounds.push(point);
    for (const door of room.doors ?? []) bounds.push(door);
    for (const wall of room.walls ?? []) {
      bounds.push(wall.from, wall.to);
    }
  }
  for (const node of floorNodes) bounds.push(node);
  if (hasPosition && position) bounds.push(position);
  if (hasDestination && destination) bounds.push(destination);

  let minX = Math.min(...bounds.map((point) => point.x));
  let maxX = Math.max(...bounds.map((point) => point.x));
  let minY = Math.min(...bounds.map((point) => point.y));
  let maxY = Math.max(...bounds.map((point) => point.y));

  if (maxX - minX < 0.01) {
    const half = (floorSize?.width ?? 8) / 2;
    minX -= half;
    maxX += half;
  }
  if (maxY - minY < 0.01) {
    const half = (floorSize?.height ?? 8) / 2;
    minY -= half;
    maxY += half;
  }

  const contentWidth = maxX - minX;
  const contentHeight = maxY - minY;
  const span = Math.max(contentWidth, contentHeight);
  const padding = span * 0.12;
  const paddedWidth = contentWidth + padding * 2;
  const paddedHeight = contentHeight + padding * 2;
  const viewportAspect =
    viewport.width > 0 && viewport.height > 0
      ? viewport.width / viewport.height
      : paddedWidth / paddedHeight;
  const paddedAspect = paddedWidth / paddedHeight;

  let viewWidth = paddedWidth;
  let viewHeight = paddedHeight;
  if (viewportAspect > paddedAspect) {
    viewWidth = paddedHeight * viewportAspect;
  } else if (viewportAspect < paddedAspect) {
    viewHeight = paddedWidth / viewportAspect;
  }

  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  const viewBox: ViewBox = {
    minX: centerX - viewWidth / 2,
    minY: centerY - viewHeight / 2,
    width: viewWidth,
    height: viewHeight,
  };
  const unitsPerPixel =
    viewport.width > 0 ? viewWidth / viewport.width : span / 360;
  const stroke = Math.max(0.02, unitsPerPixel * 2);
  const nodeRadius = Math.max(0.05, unitsPerPixel * 4);
  const markerRadius = Math.max(0.12, unitsPerPixel * 8);
  const fontSize = Math.max(0.3, unitsPerPixel * 12);

  const segments: NavigationNode[][] = [];
  let segment: NavigationNode[] = [];
  for (const id of path) {
    const node = nodeById.get(id);
    if (node) {
      segment.push(node);
    } else if (segment.length > 0) {
      segments.push(segment);
      segment = [];
    }
  }
  if (segment.length > 0) segments.push(segment);

  const isDestinationNode = (node: NavigationNode) =>
    hasDestination &&
    !!destination &&
    (Math.hypot(node.x - destination.x, node.y - destination.y) < 0.05 ||
      node.label.toLowerCase() === destination.name.toLowerCase());

  const labelCandidates: LabelCandidate[] = [];
  if (hasDestination && destination) {
    labelCandidates.push({
      key: 'destination',
      text: destination.name,
      x: destination.x,
      y: destination.y,
      fill: '#30D158',
      bold: true,
      priority: 0,
    });
  }

  const currentIndex = currentNodeId ? path.indexOf(currentNodeId) : -1;
  const nextIndex = currentIndex >= 0 ? currentIndex + 1 : 0;
  for (let i = nextIndex; i < path.length; i += 1) {
    const node = nodeById.get(path[i]);
    if (!node || isDestinationNode(node)) continue;
    if (
      labelCandidates.some(
        (candidate) => candidate.text.toLowerCase() === node.label.toLowerCase()
      )
    ) {
      continue;
    }
    labelCandidates.push({
      key: `waypoint-${node.id}`,
      text: node.label,
      x: node.x,
      y: node.y,
      fill: '#AEAEB2',
      bold: false,
      priority: 1,
    });
    if (labelCandidates.filter((candidate) => candidate.priority === 1).length >= 2) {
      break;
    }
  }

  if (hasPosition && position) {
    const nearby = floorNodes
      .filter(
        (node) =>
          node.type === 'poi' &&
          !isDestinationNode(node) &&
          !labelCandidates.some(
            (candidate) => candidate.text.toLowerCase() === node.label.toLowerCase()
          ) &&
          Math.hypot(node.x - position.x, node.y - position.y) <=
            Math.max(2, span * 0.15)
      )
      .sort(
        (a, b) =>
          Math.hypot(a.x - position.x, a.y - position.y) -
          Math.hypot(b.x - position.x, b.y - position.y)
      )
      .slice(0, 2);

    for (const node of nearby) {
      labelCandidates.push({
        key: `nearby-${node.id}`,
        text: node.label,
        x: node.x,
        y: node.y,
        fill: '#64D2FF',
        bold: false,
        priority: 2,
      });
    }
  }

  const occupied: Rect[] = floorNodes.map((node) => ({
    left: node.x - nodeRadius,
    top: node.y - nodeRadius,
    right: node.x + nodeRadius,
    bottom: node.y + nodeRadius,
  }));
  if (hasDestination && destination) {
    occupied.push({
      left: destination.x - markerRadius,
      top: destination.y - markerRadius,
      right: destination.x + markerRadius,
      bottom: destination.y + markerRadius,
    });
  }
  if (hasPosition && position) {
    occupied.push({
      left: position.x - markerRadius * 1.45,
      top: position.y - markerRadius * 1.45,
      right: position.x + markerRadius * 1.45,
      bottom: position.y + markerRadius * 1.45,
    });
  }
  const labels = placeLabels(labelCandidates, viewBox, occupied, fontSize, markerRadius);

  return (
    <View
      style={styles.container}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setViewport((current) =>
          current.width === width && current.height === height
            ? current
            : { width, height }
        );
      }}
      accessible
      accessibilityLabel={`Floor plan with route${
        hasPosition ? ' and current position' : '. Location unknown'
      }`}
    >
      <Svg
        width="100%"
        height="100%"
        viewBox={`${viewBox.minX} ${viewBox.minY} ${viewBox.width} ${viewBox.height}`}
        preserveAspectRatio="xMidYMid meet"
      >
        <G pointerEvents="none">
          {floorRooms.map((room) =>
            room.points.length >= 3 ? (
              <G key={room.id}>
                <Polygon
                  points={room.points.map((point) => `${point.x},${point.y}`).join(' ')}
                  fill="rgba(72,72,74,0.24)"
                  stroke="rgba(255,255,255,0.34)"
                  strokeWidth={stroke}
                  strokeLinejoin="round"
                />
                {(room.walls ?? []).map((wall, index) => (
                  <Line
                    key={`${room.id}-wall-${index}`}
                    x1={wall.from.x}
                    y1={wall.from.y}
                    x2={wall.to.x}
                    y2={wall.to.y}
                    stroke="rgba(255,255,255,0.5)"
                    strokeWidth={stroke * 1.4}
                    strokeLinecap="round"
                  />
                ))}
                {(room.doors ?? []).map((door, index) => {
                  const halfWidth = (door.width ?? 1) / 2;
                  const angle = door.angle ?? 0;
                  return (
                    <Line
                      key={`${room.id}-door-${index}`}
                      x1={door.x - Math.cos(angle) * halfWidth}
                      y1={door.y - Math.sin(angle) * halfWidth}
                      x2={door.x + Math.cos(angle) * halfWidth}
                      y2={door.y + Math.sin(angle) * halfWidth}
                      stroke="#1C1C1E"
                      strokeWidth={stroke * 4}
                      strokeLinecap="butt"
                    />
                  );
                })}
              </G>
            ) : null
          )}
        </G>

        <G pointerEvents="none">
          {floorEdges.map((edge) => {
            const from = nodeById.get(edge.from_node)!;
            const to = nodeById.get(edge.to_node)!;
            return (
              <Line
                key={edge.id}
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke="rgba(255,255,255,0.14)"
                strokeWidth={stroke}
                strokeLinecap="round"
              />
            );
          })}
        </G>

        <G pointerEvents="none">
          {segments.map((nodesOnFloor, index) =>
            nodesOnFloor.length > 1 ? (
              <Polyline
                key={`path-${index}`}
                points={nodesOnFloor.map((node) => `${node.x},${node.y}`).join(' ')}
                fill="none"
                stroke="#0A84FF"
                strokeWidth={stroke * 2.4}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : null
          )}
        </G>

        <G pointerEvents="none">
          {floorNodes.map((node) => (
            <Circle
              key={node.id}
              cx={node.x}
              cy={node.y}
              r={nodeRadius}
              fill={node.type === 'poi' ? '#64D2FF' : '#48484A'}
              stroke="rgba(0,0,0,0.35)"
              strokeWidth={stroke * 0.6}
            />
          ))}
        </G>

        {hasDestination && destination ? (
          <G pointerEvents="none">
            <Circle
              cx={destination.x}
              cy={destination.y}
              r={markerRadius}
              fill="#30D158"
              stroke="#ffffff"
              strokeWidth={stroke}
            />
          </G>
        ) : null}

        {hasPosition && position ? (
          <G pointerEvents="none">
            <AnimatedCircle
              cx={position.x}
              cy={position.y}
              r={Animated.multiply(markerRadius, pulse)}
              fill="#0A84FF"
              fillOpacity={0.18}
            />
            <Circle
              cx={position.x}
              cy={position.y}
              r={markerRadius * 1.1}
              fill="#FF453A"
              stroke="#ffffff"
              strokeWidth={stroke}
            />
            <Circle
              cx={position.x}
              cy={position.y}
              r={markerRadius * 0.38}
              fill="#ffffff"
            />
          </G>
        ) : null}

        <G pointerEvents="none">
          {labels.map((label) => (
            <SvgText
              key={label.key}
              x={label.labelX}
              y={label.labelY}
              fill={label.fill}
              stroke="none"
              strokeWidth={0}
              fontSize={fontSize}
              fontWeight={label.bold ? '700' : '500'}
              textAnchor={label.textAnchor}
              letterSpacing="0"
              textScaleX="1"
            >
              {label.text}
            </SvgText>
          ))}
        </G>
      </Svg>

      {!hasPosition ? (
        <View style={styles.unknownBadge} pointerEvents="none">
          <Text style={styles.unknownText}>Location unknown</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1C1C1E',
    borderRadius: 12,
    overflow: 'hidden',
  },
  unknownBadge: {
    position: 'absolute',
    top: 12,
    alignSelf: 'center',
    backgroundColor: 'rgba(28,28,30,0.86)',
    borderColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  unknownText: {
    color: '#AEAEB2',
    fontSize: 12,
    fontWeight: '600',
  },
  empty: {
    flex: 1,
    backgroundColor: '#1C1C1E',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  emptyText: {
    color: '#AEAEB2',
    fontSize: 16,
    textAlign: 'center',
  },
});
