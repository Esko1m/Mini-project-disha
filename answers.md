# Disha / WiFi-Nav — Project Answers

## How the Complete Project Works (End-to-End)

1. **Onboarding / Permissions** (`app/(onboarding)/*`)
   - Requests microphone, location, and nearby-WiFi permissions.
   - Stores onboarding state in local SQLite (`app_state`).

2. **Building / Map Load** (`app/(navigation)/buildings.tsx`, `lib/api/buildings.ts`)
   - Loads building list/map from Supabase (`buildings`, `floors`, `nodes`, `edges`, `pois`, `rooms`), with fallback to local API/cache/demo map.
   - Selected building and map are stored in Zustand (`buildingStore`, `navigationStore`) and cached in SQLite.

3. **Fingerprint Survey (Data Collection)** (`app/(surveyor)/floorplan.tsx`)
   - Surveyor selects building/floor and taps a grid point.
   - App scans nearby WiFi APs (`BSSID, SSID, RSSI, frequency`) using `react-native-wifi-reborn`.
   - Saves draft fingerprint in SQLite (`survey_drafts`) with `x, y, floor, label, readings`.

4. **Upload / Training** (`app/(surveyor)/review.tsx`, `lib/api/buildings.ts`)
   - Review screen uploads drafts to Supabase `fingerprint_readings` (`recordFingerprint()`).
   - Uploaded drafts are deleted locally; fingerprint cache is cleared.
   - `trainBuilding()` returns on-device mode (matching uses uploaded fingerprints). `ml_service/` exists for KNN model training/inference.

5. **Live Positioning** (`lib/api/locate.ts`, `lib/wifi/fingerprint.ts`)
   - App scans current WiFi and converts it to `{bssid: rssi}`.
   - `locatePosition()` loads/caches building fingerprints, builds RSSI vectors over known BSSIDs (`-100` for missing AP), computes Euclidean distance, and returns nearest `x, y, floor, confidence`.

6. **Navigation & Voice Guidance** (`app/(navigation)/index.tsx`, `app/(navigation)/navigate.tsx`, `lib/speech/*`)
   - User speaks/taps destination; speech is parsed into intents.
   - POI is matched and route is followed using building nodes/edges.
   - App gives TTS instructions and location/status updates.

## Major Functions / Modules

- `scanWifi()` / `scanWifiWithTimeout()` (`lib/wifi/scanner.ts`): Scans WiFi APs with timeout/fallback.
- `buildVector()` / `buildFromMap()` (`lib/wifi/fingerprint.ts`): Converts scan data to fixed-length RSSI vectors.
- `recordPoint()` (`app/(surveyor)/floorplan.tsx`): Captures WiFi scan and saves fingerprint draft.
- `saveSurveyDraft()` / `getSurveyDrafts()` / `deleteSurveyDraft()` (`lib/storage/localDb.ts`): Local SQLite draft/cache operations.
- `recordFingerprint()` / `getBuildings()` / `getBuildingMap()` (`lib/api/buildings.ts`): Supabase/local API fetch/upload operations.
- `nearestFingerprint()` / `locatePosition()` (`lib/api/locate.ts`): Nearest-neighbor location estimation.
- `useVoiceInput()` (`lib/speech/voiceInput.ts`): Microphone speech recognition handling.
- `parseIntent()` (`lib/speech/intentParser.ts`): Maps voice text to actions (navigate, open building, surveyor mode, etc.).
- `matchPoi()` (`lib/navigation/poiMatcher.ts`): Matches spoken destination to POI.
- Stores (`store/*`): `surveyStore` (survey points), `buildingStore` (building/map), `navigationStore` (position/route state).

## Expected Viva Questions and Answers

**1. Q: What is the project?**  
**A:** A voice-guided indoor navigation app that estimates user position from nearby WiFi RSSI fingerprints and guides them to indoor destinations.

**2. Q: Why not GPS indoors?**  
**A:** GPS signals are weak/inaccurate inside buildings. WiFi access points already exist indoors and their RSSI pattern can identify location.

**3. Q: What is RSSI?**  
**A:** Received Signal Strength Indicator (dBm) from a WiFi access point. It represents signal strength and is used as a fingerprint feature.

**4. Q: What is WiFi fingerprinting?**  
**A:** Offline survey: record RSSI vectors at known `(x, y, floor)` points. Online: scan current RSSIs and match against stored fingerprints to estimate position.

**5. Q: How do you record fingerprints in this app?**  
**A:** In Surveyor mode (`app/(surveyor)/floorplan.tsx`), the user taps a grid point. The app scans APs via `react-native-wifi-reborn` (`lib/wifi/scanner.ts`), saves a draft in SQLite (`survey_drafts`), then uploads to Supabase `fingerprint_readings`.

**6. Q: What data is stored per fingerprint?**  
**A:** `building_id, floor, x, y, label, readings[{bssid, ssid, rssi, frequency}], surveyed_at`.

**7. Q: How is location estimated?**  
**A:** `lib/api/locate.ts` fetches/caches building fingerprints, builds vectors over known BSSIDs (`buildFromMap`, missing RSSI = `-100`), computes Euclidean distance to the current scan, picks the nearest match, and returns `x, y, floor + confidence`.

**8. Q: Why use `-100` for missing AP?**  
**A:** It represents an unseen/very weak AP and keeps all vectors the same dimension for distance calculation.

**9. Q: Which algorithm is used for matching?**  
**A:** On-device nearest-neighbor matching (KNN-style, closest fingerprint by Euclidean distance). An `ml_service/` (Python/scikit-learn) also exists for KNN model training.

**10. Q: How is navigation route calculated?**  
**A:** The building map provides nodes/edges (graph). The app finds nearest/destination nodes and computes the shortest path using graph shortest-path logic (`graphology-shortest-path`), then gives step instructions.

**11. Q: How do voice commands work?**  
**A:** `expo-speech-recognition` captures speech (`useVoiceInput`), `intentParser.ts` maps text to intents (navigate, where am I, open building, surveyor mode, etc.), and the UI routes/actions accordingly; `expo-speech` gives TTS feedback.

**12. Q: What is the tech stack?**  
**A:** React Native + Expo Router + TypeScript, Zustand (state), expo-sqlite (local cache/drafts), Supabase (DB/API), react-native-wifi-reborn (WiFi scan), expo-speech/expo-speech-recognition (voice).

**13. Q: What are main database entities?**  
**A:** Supabase: `buildings`, `floors`, `navigation_nodes`, `navigation_edges`, `points_of_interest`, `fingerprint_readings`. Local SQLite: `survey_drafts`, `building_cache`, `pois_cache`, `app_state`.

**14. Q: How do you handle no-scan / permission issues?**  
**A:** Scan has timeout/fallback (`scanWifiWithTimeout`); if no APs are found, the app shows a permission/move-to-better-area message. Android needs location/nearby WiFi permissions for scanning.

**15. Q: Limitations and future scope?**  
**A:** Limitations: RSSI fluctuates (people/devices/interference), survey effort, device/OS scan constraints. Future: weighted KNN/k>1, sensor fusion (PDR/compass), better filtering/calibration, richer map/POI management.
