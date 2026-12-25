# Aera Air

A concept site by Perigee for a fictional airline.

- `index.html`: one scroll film seen by a traveller on AE 17, Seoul to Los Angeles: the concourse at sunset, the jet bridge, down the aisle to a window seat, the take-off and climb above the clouds, out through the window to the aircraft over the clouds, the night in a suite, the dawn, and the approach into Los Angeles. A split-flap board flips as the flight moves on, the altitude and the local time count with the scroll, and the route is inked across the Pacific (`flight.js`). The film player is the shared `film.js`.
- The end of the page is the seat picker (`deck.js`, `site.js`, `aircraft.js`, `venue/`, `seats.css`): after the last film frame the page flies through a cloud, the photographed aircraft becomes the live 3D one in the same pose (the film's camera is solved in `deck.js`), the camera swings round and the roof opens. On the whole aircraft the wheel scrolls the page; inside a cabin it zooms.
- `seats.html` only forwards to `./#seats`.

Sky: a Gemini panorama (`assets/sky.webp`).

Pictures: Google Flow Nano Banana 3 (the ✦ mark stays). Clips: Google Flow Veo 3.1 Lite with first and last frames, 720p (`src-assets/clips`), frames sharpened to 1920x1080 with Real-ESRGAN, frames picked evenly by change with `../upscaled/retime.py --width 1280`, previews by `../upscaled/make_lo.py`.
