# TransEuropa 3D 

A React-based truck driving simulation game set on European highways.

## How to Run

Simply open the `index.html` file in any modern web browser. The game loads React via CDN, so no build step is required.

## Controls

| Key | Action |
|-----|--------|
| W / ↑ | Accelerate (Gas) |
| S / ↓ | Brake |
| A / ← | Change lane left |
| D / → | Change lane right |

## Features

- **4-Lane Highway** - Drive on highways with FAST, LANE 2, LANE 3, and TRUCKS lanes
- **AI Traffic** - Adaptive AI vehicles including cars, trucks, and emergency vehicles
- **Weather Effects** - Clear, Rain, Snow, Fog, and Storm weather conditions
- **Day/Night Cycle** - Dynamic time progression with dawn, day, dusk, and night
- **Job System** - Accept cargo delivery contracts between European cities
- **Fleet Management** - Purchase and manage multiple trucks
- **Economy** - Fuel costs, maintenance, wages, and insurance
- **Statistics** - Track deliveries, balance, rating, and performance

## Cities

Berlin, Paris, Amsterdam, Warsaw, Vienna, Milan, Madrid, Prague, Budapest, Bucharest

## Bugs Fixed

1. **Braking UI Bug** - Fixed the braking indicator to use the correct reference (`brakingRef.current`) instead of a local AI variable
2. **Collision Detection** - Fixed wrapping logic to properly detect vehicles ahead of the player
3. **EuropeMap Null Safety** - Added safety checks for undefined player position and route data

## Technical Details

Built with React 18, using:
- `useRAF` custom hook for smooth 60fps game loop
- Canvas API for road rendering
- SVG for European map
- Redux-style state management with refs for performance

## Files

- `TransEuropa3D.jsx` - Main React component (source)
- `index.html` - Standalone HTML file (runnable in browser)
- `README.md` - This file
