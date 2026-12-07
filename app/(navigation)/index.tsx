import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import VoiceButton from '../../components/VoiceButton';
import { useVoiceInput } from '../../lib/speech/voiceInput';
import { parseIntent } from '../../lib/speech/intentParser';
import { tts } from '../../lib/speech/tts';
import { useNavigationStore } from '../../store/navigationStore';
import { useBuildingStore } from '../../store/buildingStore';
import { matchPoi } from '../../lib/navigation/poiMatcher';
import { getBuildingMap, getBuildings } from '../../lib/api/buildings';
import { cacheBuildingMap, getCachedBuildingMap } from '../../lib/storage/localDb';
import type { Building } from '../../types';

const demoBuildings = [
  { id: 'demo-mall', name: 'Room 101', address: 'Block A', city: 'Demo Building' },
  { id: 'demo-hospital', name: 'Room 102', address: 'Block A', city: 'Demo Building' },
];

function normalizeBuildings(rows: Building[]): Building[] {
  return rows.map((row) => demoBuildings.find((demo) => demo.id === row.id) ?? row);
}

function demoMap(buildingId: string) {
  return {
    floors: [{ building_id: buildingId, floor_number: 1, label: 'Room Floor', width_meters: 6, height_meters: 4 }],
    rooms: [
      {
        id: `${buildingId}-room`,
        building_id: buildingId,
        floor: 1,
        name: buildingId === 'demo-hospital' ? 'Room 102' : 'Room 101',
        points: [
          { x: -1, y: -1.2 },
          { x: 5, y: -1.2 },
          { x: 5, y: 3.2 },
          { x: -1, y: 3.2 },
        ],
        doors: [{ x: -1, y: 0, angle: Math.PI / 2, width: 1.2 }],
        walls: [],
      },
    ],
    nodes: [
      { id: 'n1', building_id: buildingId, floor: 1, x: 0, y: 0, label: 'Door', type: 'entrance' as const, accessible: true },
      { id: 'n2', building_id: buildingId, floor: 1, x: 2, y: 0, label: 'Room Center', type: 'corridor_junction' as const, accessible: true },
      { id: 'n3', building_id: buildingId, floor: 1, x: 4, y: 0, label: 'Study Table', type: 'poi' as const, accessible: true },
      { id: 'n4', building_id: buildingId, floor: 1, x: 3, y: 2, label: 'Cupboard', type: 'poi' as const, accessible: true },
    ],
    edges: [
      { id: 'e1', building_id: buildingId, from_node: 'n1', to_node: 'n2', distance_meters: 2, type: 'walk' as const, heading_degrees: 0 },
      { id: 'e2', building_id: buildingId, from_node: 'n2', to_node: 'n3', distance_meters: 2, type: 'walk' as const, heading_degrees: 0 },
      { id: 'e3', building_id: buildingId, from_node: 'n2', to_node: 'n4', distance_meters: 2.24, type: 'walk' as const, heading_degrees: 63.4 },
    ],
    pois: [
      { id: 'p1', building_id: buildingId, floor: 1, x: 4, y: 0, nearest_node: 'n3', name: 'Study Table', category: 'furniture', aliases: ['table', 'desk', 'study'], accessible: true },
      { id: 'p2', building_id: buildingId, floor: 1, x: 3, y: 2, nearest_node: 'n4', name: 'Cupboard', category: 'furniture', aliases: ['cupboard', 'wardrobe', 'closet'], accessible: true },
    ],
  };
}

export default function HomeScreen() {
  const router = useRouter();
  const nav = useNavigationStore();
  const building = useBuildingStore();
  const [buildingName, setBuildingName] = useState('Select a building');

  const selectBuildingById = async (b: any) => {
    try {
      if (b.id.startsWith('demo-')) {
        building.selectBuilding(b);
        nav.setBuilding(b.id);
        building.loadMap(demoMap(b.id) as any);
        tts.speak(`Using demo room map for ${b.name}.`, 'normal');
        return;
      }

      const cached = await getCachedBuildingMap(b.id).catch(() => null);
      if (cached && Array.isArray(cached.nodes) && cached.nodes.length > 0) {
        building.selectBuilding(b);
        nav.setBuilding(b.id);
        building.loadMap({
          floors: Array.isArray(cached.floors) ? cached.floors : [],
          rooms: Array.isArray(cached.rooms) ? cached.rooms : [],
          nodes: cached.nodes,
          edges: Array.isArray(cached.edges) ? cached.edges : [],
          pois: Array.isArray(cached.pois) ? cached.pois : [],
        } as any);
        tts.speak(`Loaded cached map for ${b.name}.`, 'normal');
        return;
      }

      const map = await getBuildingMap(b.id);
      if (map && map.nodes.length > 0) {
        try { await cacheBuildingMap(b.id, map); } catch {}
        building.selectBuilding(b);
        nav.setBuilding(b.id);
        building.loadMap(map as any);
        tts.speak(`Loaded ${b.name}. You can now navigate.`, 'normal');
        return;
      }
      tts.speak(`No map is available for ${b.name} yet.`, 'high');
    } catch {
      tts.speak(`Could not open ${b.name}. Please try again.`, 'high');
    }
  };

  const onVoiceResult = (text: string) => {
    const intent = parseIntent(text);

    if (intent.type === 'open_surveyor') {
      tts.speak('Opening surveyor mode.', 'normal');
      router.push('/(surveyor)');
      return;
    }

    if (intent.type === 'open_building') {
      const query = intent.building.toLowerCase().trim();
      const normalizedQuery = query.replace(/\s+/g, '');
      const numberMatch = query.match(/\d+/);
      const ordinalMap: Record<string, number> = { first: 1, second: 2, third: 3, one: 1, two: 2, three: 3 };
      const ordinalNum = ordinalMap[query] || ordinalMap[normalizedQuery];

      let match = building.buildings.find((b) => {
        const name = b.name.toLowerCase();
        const id = b.id.toLowerCase();
        return name === query || id === query || name.replace(/\s+/g, '') === normalizedQuery;
      });

      if (!match && numberMatch) {
        const n = parseInt(numberMatch[0], 10);
        match = building.buildings.find((b) => b.name.toLowerCase().includes(String(n)) || b.id.toLowerCase().includes(String(n)))
          || building.buildings[n - 1];
      }

      if (!match && ordinalNum) {
        match = building.buildings[ordinalNum - 1];
      }

      if (!match) {
        match = building.buildings.find((b) => {
          const name = b.name.toLowerCase();
          const id = b.id.toLowerCase();
          return name.includes(query) || query.includes(name) || id.includes(query) || query.includes(id);
        });
      }

      if (match) {
        tts.speak(`Opening ${match.name}.`, 'normal');
        selectBuildingById(match);
        return;
      }
      tts.speak(`Building ${intent.building} not found. Showing building list.`, 'normal');
      router.push('/(navigation)/buildings');
      return;
    }

    if (
      !building.selectedBuilding &&
      (intent.type === 'navigate' || intent.type === 'whats_around')
    ) {
      tts.speak('Please select a building first.', 'high');
      router.push('/(navigation)/buildings');
      return;
    }
    if (intent.type === 'navigate') {
      const poi = matchPoi(intent.destination, building.pois);
      if (poi) {
        nav.startNavigation(poi);
        tts.speak(`Starting navigation to ${poi.name}`, 'high');
        router.push('/(navigation)/navigate');
      } else {
        tts.speak(`I couldn't find ${intent.destination} in this building. Showing destination list.`, 'normal');
        router.push('/(navigation)/destination');
      }
    } else if (intent.type === 'where_am_i') {
      if (nav.position) {
        tts.speak(`You are at floor ${nav.position.floor} near x ${Math.round(nav.position.x)}, y ${Math.round(nav.position.y)}`, 'normal');
      } else {
        tts.speak('I am still figuring out your location. Please wait.', 'normal');
      }
    } else if (intent.type === 'help') {
      tts.speak('You can say Navigate to a place, Where am I, Open building, Surveyor mode, or What is around me.', 'normal');
    } else if (intent.type === 'whats_around') {
      tts.speak('Showing nearby places.', 'normal');
      router.push({ pathname: '/(navigation)/destination', params: { nearby: '1' } });
    } else {
      tts.speak('I did not understand. Try saying Navigate to pharmacy, Open building 1, or Surveyor mode.', 'normal');
    }
  };

  const voice = useVoiceInput(onVoiceResult);

  useEffect(() => {
    let active = true;
    (async () => {
      if (building.buildings.length === 0) {
        building.setBuildings(demoBuildings as any);
        const remote = await getBuildings();
        if (active && remote.length > 0) {
          building.setBuildings(normalizeBuildings(remote) as any);
        }
      }
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (building.selectedBuilding) {
      setBuildingName(building.selectedBuilding.name);
      tts.speak(`You are at ${building.selectedBuilding.name}. Say Navigate To, or tap the mic button.`, 'normal');
    } else {
      setBuildingName('Select a building');
      tts.speak('Select a building to start navigation.', 'normal');
    }
  }, [building.selectedBuilding?.id]);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.buildingName} numberOfLines={1}>
          {buildingName}
        </Text>
        <Pressable onPress={() => router.push('/(navigation)/buildings')} accessible accessibilityRole="button" accessibilityLabel="Change building">
          <Text style={styles.change}>Change Building</Text>
        </Pressable>
      </View>
      <View style={styles.center}>
        <VoiceButton isListening={voice.isListening} onPress={() => (voice.isListening ? voice.stop() : voice.start('en-IN'))} />
        <Text style={styles.prompt}>Say where you want to go</Text>
      </View>
      <View style={styles.footer}>
        <Pressable style={styles.destButton} onPress={() => router.push('/(navigation)/destination')} accessible accessibilityRole="button" accessibilityLabel="Browse destinations">
          <Text style={styles.destText}>Browse Destinations</Text>
        </Pressable>
        <Pressable style={styles.settingsButton} onPress={() => router.push('/(navigation)/settings')} accessible accessibilityRole="button" accessibilityLabel="Settings">
          <Text style={styles.settingsText}>Settings</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f0f0f',
    padding: 24,
  },
  header: {
    marginTop: 48,
    alignItems: 'center',
  },
  buildingName: {
    color: '#fff',
    fontSize: 24,
    fontWeight: '700',
  },
  change: {
    color: '#4a9eff',
    fontSize: 16,
    marginTop: 4,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prompt: {
    color: '#ccc',
    fontSize: 20,
    marginTop: 24,
  },
  footer: {
    marginBottom: 32,
  },
  destButton: {
    backgroundColor: '#1a73e8',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 12,
  },
  destText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
  },
  settingsButton: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  settingsText: {
    color: '#aaa',
    fontSize: 16,
  },
});
