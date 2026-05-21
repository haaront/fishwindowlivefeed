# FishWindow Real Nearby PWA

This version fixes the biggest issue from the previous prototype: it now searches for real nearby water bodies using your browser GPS.

## What is actually live now

- Your phone/browser GPS
- Real nearby ponds, lakes, reservoirs, rivers, streams, and named water bodies from OpenStreetMap via Overpass API
- Live weather and hourly forecast from the National Weather Service
- Bite scores adjusted by current weather, temperature, wind, forecast, water type, distance, and target species
- Links from each waterbody to its OpenStreetMap object when available
- Local catch log

## What is still heuristic

The exact within-water fishing pins are generated based on waterbody type. For example:

- Pond/lake: wind-blown shoreline, shaded structure, deeper middle edge, evening shallows
- River: current seam, eddy, outside bend

To make those exact pins truly real, the next step is adding map tiles/contours/access data from Mapbox, Google Maps, Navionics-style datasets, state GIS, or user-saved waypoints.

## Deploy to Vercel

This app needs Vercel because it uses serverless API routes.

1. Unzip this folder.
2. Create a GitHub repo, e.g. `fishwindow-real-nearby-pwa`.
3. Upload all files.
4. Import the repo into Vercel.
5. Use:
   - Framework preset: Vite
   - Build command: `npm run build`
   - Output directory: `dist`
6. Deploy.
7. Open the Vercel URL on your phone.
8. Tap **Use my location**.
9. On iPhone Safari, tap Share → Add to Home Screen.

## Run locally with API routes

```bash
npm install
npm install -g vercel
vercel dev
```

Then open the local URL from Vercel CLI.

## Notes

- Overpass is a public OpenStreetMap query service and can rate-limit heavy traffic. This private prototype uses small radius queries and caching.
- National Weather Service works for U.S. locations.
- This app does not guarantee public access or legal fishing permission for every listed waterbody. Always check local rules, access, and regulations.
