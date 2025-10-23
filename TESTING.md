## Testing Instructions

### Current Status
- Backend: Spring Boot running on port 8080
- Client: HTTP server running on port 8000 (serving client files)

### Expected Behavior
1. Open http://localhost:8000/
2. Enter your name in the modal
3. Click "Join Game"
4. You should see:
   - Your name and player ID in the HUD
   - A grid on the canvas
   - Your snake should appear and move
   - Frame messages in the browser console (check with F12)

### Debugging Steps

#### Check Browser Console (F12)
Look for:
- "Received frame:" messages (should appear ~10 times per second)
- "Processing tick" messages
- "Players after tick:" messages
- Any errors

#### Check Server Terminal
Look for:
- "Starting tick scheduler with interval: 100ms"
- "Tick scheduler started successfully"
- "Tick method called, serverTick: X" (should appear continuously)
- "Sending frame message (tick X): ..." (should appear continuously)

### Common Issues

#### If you see no snake:
1. Check browser console - are frame messages arriving?
2. Check server terminal - is tick scheduler running?
3. Check that player ID appears in HUD

#### If tick scheduler isn't running:
- The scheduler should start when RoomManager is created
- Check for "Starting tick scheduler" message in server logs

#### If frame messages aren't arriving:
- Check WebSocket connection status in browser console
- Check for "WebSocket connection established" in server logs

