import { create } from 'zustand';
import type { Building, Floor, NavigationEdge, NavigationNode, PointOfInterest, RoomGeometry } from '../types';

interface BuildingState {
  buildings: Building[];
  selectedBuilding: Building | null;
  floors: Floor[];
  rooms: RoomGeometry[];
  nodes: NavigationNode[];
  edges: NavigationEdge[];
  pois: PointOfInterest[];
  setBuildings: (b: Building[]) => void;
  selectBuilding: (b: Building | null) => void;
  loadMap: (map: {
    floors: Floor[];
    rooms?: RoomGeometry[];
    nodes: NavigationNode[];
    edges: NavigationEdge[];
    pois: PointOfInterest[];
  }) => void;
  clear: () => void;
}

export const useBuildingStore = create<BuildingState>((set) => ({
  buildings: [],
  selectedBuilding: null,
  floors: [],
  rooms: [],
  nodes: [],
  edges: [],
  pois: [],
  setBuildings: (b) => set({ buildings: b }),
  selectBuilding: (b) =>
    set({ selectedBuilding: b, floors: [], rooms: [], nodes: [], edges: [], pois: [] }),
  loadMap: (map) =>
    set({
      floors: map.floors,
      rooms: map.rooms ?? [],
      nodes: map.nodes,
      edges: map.edges,
      pois: map.pois,
    }),
  clear: () => set({ floors: [], rooms: [], nodes: [], edges: [], pois: [] }),
}));
