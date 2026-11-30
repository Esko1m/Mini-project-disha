-- Room/floor geometry used by the navigation map canvas.
CREATE TABLE IF NOT EXISTS floor_rooms (
  id          TEXT PRIMARY KEY,
  building_id TEXT REFERENCES buildings(id) ON DELETE CASCADE,
  floor       INTEGER NOT NULL,
  name        TEXT NOT NULL,
  points      JSONB NOT NULL,
  doors       JSONB,
  walls       JSONB
);

CREATE INDEX IF NOT EXISTS idx_floor_rooms_building_floor
  ON floor_rooms (building_id, floor);

ALTER TABLE floor_rooms ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read floor rooms" ON floor_rooms;
CREATE POLICY "Public read floor rooms" ON floor_rooms
  FOR SELECT TO anon, authenticated USING (true);

GRANT SELECT ON floor_rooms TO anon, authenticated;

INSERT INTO floor_rooms (id, building_id, floor, name, points, doors, walls) VALUES
  (
    'room-101-floor-1',
    'demo-mall',
    1,
    'Room 101',
    '[{"x":-1,"y":-1.2},{"x":5,"y":-1.2},{"x":5,"y":3.2},{"x":-1,"y":3.2}]'::jsonb,
    '[{"x":-1,"y":0,"angle":1.5708,"width":1.2}]'::jsonb,
    '[]'::jsonb
  ),
  (
    'room-102-floor-1',
    'demo-hospital',
    1,
    'Room 102',
    '[{"x":-1,"y":-1.2},{"x":5,"y":-1.2},{"x":5,"y":3.2},{"x":-1,"y":3.2}]'::jsonb,
    '[{"x":-1,"y":0,"angle":1.5708,"width":1.2}]'::jsonb,
    '[]'::jsonb
  )
ON CONFLICT (id) DO UPDATE
SET name = EXCLUDED.name,
    points = EXCLUDED.points,
    doors = EXCLUDED.doors,
    walls = EXCLUDED.walls;

NOTIFY pgrst, 'reload schema';
