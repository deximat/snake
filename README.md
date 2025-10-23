## Snake.io (Deterministic Lockstep)

### Stack
- Backend: Spring Boot (WebSocket), Java 17+
- Client: Vanilla JavaScript + Canvas

### Deterministic Lockstep Overview
- Server runs a fixed tick scheduler (e.g., 10 ticks/sec), collects player inputs for each tick, and broadcasts the authoritative input frame for that tick.
- Clients simulate the world deterministically using the shared seed and the input frames.
- Clients send inputs a few ticks ahead (input lead) to account for latency.

### Run Backend
1. Prereqs: Java 17+, Maven 3.9+
2. From `backend/`:
   - Build: `mvn clean package`
   - Run: `mvn spring-boot:run`
3. WebSocket endpoint: `ws://localhost:8080/ws`

### Run Client
1. Serve `client/` statically (e.g., from VSCode Live Server or `python3 -m http.server`):
   - From `client/`: `python3 -m http.server 8000`
2. Open `http://localhost:8000` in the browser.
3. The client connects to `ws://localhost:8080/ws` by default.

### Controls
- Arrow keys or WASD to turn your snake.

### Notes
- Determinism depends on using only integer math, fixed timestep, and a shared PRNG seed.
- This demo uses a single room; extend `RoomManager` for multiple rooms.


