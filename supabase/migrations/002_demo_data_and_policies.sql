-- Demo rooms. IDs are TEXT so the mobile app demo IDs keep working.
INSERT INTO buildings (id, name, address, city) VALUES
  ('demo-mall', 'Room 101', 'Block A', 'Demo Building'),
  ('demo-hospital', 'Room 102', 'Block A', 'Demo Building')
ON CONFLICT (id) DO UPDATE
SET name = EXCLUDED.name,
    address = EXCLUDED.address,
    city = EXCLUDED.city;

INSERT INTO floors (id, building_id, floor_number, label, width_meters, height_meters) VALUES
  ('f0000000-0000-4000-8000-000000000001', 'demo-mall', 1, 'Room Floor', 6, 4),
  ('f0000000-0000-4000-8000-000000000002', 'demo-hospital', 1, 'Room Floor', 6, 4)
ON CONFLICT (id) DO UPDATE
SET label = EXCLUDED.label,
    width_meters = EXCLUDED.width_meters,
    height_meters = EXCLUDED.height_meters;

-- Navigation nodes
INSERT INTO navigation_nodes (id, building_id, floor, x, y, label, type, accessible) VALUES
  ('room1-door', 'demo-mall', 1, 0, 0, 'Door', 'entrance', true),
  ('room1-center', 'demo-mall', 1, 2, 0, 'Room Center', 'corridor_junction', true),
  ('room1-table', 'demo-mall', 1, 4, 0, 'Study Table', 'poi', true),
  ('room1-cupboard', 'demo-mall', 1, 3, 2, 'Cupboard', 'poi', true),
  ('room2-door', 'demo-hospital', 1, 0, 0, 'Door', 'entrance', true),
  ('room2-center', 'demo-hospital', 1, 2, 0, 'Room Center', 'corridor_junction', true),
  ('room2-bed', 'demo-hospital', 1, 4, 0, 'Bed', 'poi', true),
  ('room2-desk', 'demo-hospital', 1, 3, 2, 'Desk', 'poi', true)
ON CONFLICT (id) DO UPDATE
SET label = EXCLUDED.label,
    x = EXCLUDED.x,
    y = EXCLUDED.y,
    type = EXCLUDED.type;

-- Navigation edges
INSERT INTO navigation_edges (id, building_id, from_node, to_node, distance_meters, type, heading_degrees) VALUES
  ('e0000000-0000-4000-8000-000000000001', 'demo-mall', 'room1-door', 'room1-center', 2, 'walk', 0),
  ('e0000000-0000-4000-8000-000000000002', 'demo-mall', 'room1-center', 'room1-table', 2, 'walk', 0),
  ('e0000000-0000-4000-8000-000000000003', 'demo-hospital', 'room2-door', 'room2-center', 2, 'walk', 0),
  ('e0000000-0000-4000-8000-000000000004', 'demo-hospital', 'room2-center', 'room2-bed', 2, 'walk', 0),
  ('e0000000-0000-4000-8000-000000000005', 'demo-mall', 'room1-center', 'room1-cupboard', 2.24, 'walk', 63.4),
  ('e0000000-0000-4000-8000-000000000006', 'demo-hospital', 'room2-center', 'room2-desk', 2.24, 'walk', 63.4)
ON CONFLICT (id) DO UPDATE
SET from_node = EXCLUDED.from_node,
    to_node = EXCLUDED.to_node,
    distance_meters = EXCLUDED.distance_meters,
    heading_degrees = EXCLUDED.heading_degrees;

-- Points of interest
INSERT INTO points_of_interest (id, building_id, floor, x, y, nearest_node, name, category, aliases, accessible) VALUES
  ('b0000000-0000-4000-8000-000000000001', 'demo-mall', 1, 4, 0, 'room1-table', 'Study Table', 'furniture', ARRAY['table', 'desk', 'study'], true),
  ('b0000000-0000-4000-8000-000000000002', 'demo-mall', 1, 3, 2, 'room1-cupboard', 'Cupboard', 'furniture', ARRAY['cupboard', 'wardrobe', 'closet'], true),
  ('b0000000-0000-4000-8000-000000000003', 'demo-hospital', 1, 4, 0, 'room2-bed', 'Bed', 'furniture', ARRAY['bed', 'cot'], true),
  ('b0000000-0000-4000-8000-000000000004', 'demo-hospital', 1, 3, 2, 'room2-desk', 'Desk', 'furniture', ARRAY['desk', 'table', 'study'], true)
ON CONFLICT (id) DO UPDATE
SET name = EXCLUDED.name,
    x = EXCLUDED.x,
    y = EXCLUDED.y,
    nearest_node = EXCLUDED.nearest_node,
    category = EXCLUDED.category,
    aliases = EXCLUDED.aliases;

-- Row level security: the mobile app uses the publishable (anon) key.
ALTER TABLE buildings ENABLE ROW LEVEL SECURITY;
ALTER TABLE floors ENABLE ROW LEVEL SECURITY;
ALTER TABLE navigation_nodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE navigation_edges ENABLE ROW LEVEL SECURITY;
ALTER TABLE points_of_interest ENABLE ROW LEVEL SECURITY;
ALTER TABLE fingerprint_readings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read buildings" ON buildings;
CREATE POLICY "Public read buildings" ON buildings
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public read floors" ON floors;
CREATE POLICY "Public read floors" ON floors
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public read navigation nodes" ON navigation_nodes;
CREATE POLICY "Public read navigation nodes" ON navigation_nodes
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public read navigation edges" ON navigation_edges;
CREATE POLICY "Public read navigation edges" ON navigation_edges
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public read points of interest" ON points_of_interest;
CREATE POLICY "Public read points of interest" ON points_of_interest
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public read fingerprints" ON fingerprint_readings;
CREATE POLICY "Public read fingerprints" ON fingerprint_readings
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public insert fingerprints" ON fingerprint_readings;
CREATE POLICY "Public insert fingerprints" ON fingerprint_readings
  FOR INSERT TO anon, authenticated WITH CHECK (true);

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON buildings, floors, navigation_nodes, navigation_edges, points_of_interest TO anon, authenticated;
GRANT SELECT, INSERT ON fingerprint_readings TO anon, authenticated;

-- Ask PostgREST to refresh its schema cache after creating the tables.
NOTIFY pgrst, 'reload schema';
