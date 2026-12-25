# Last One Up

The game and its online server in one. When this is running, the website IS the game.

## Put it online (same way as Knuckle Yard)

1. On GitHub, make a new repo called `last-one-up`.
2. Unzip this and upload everything inside the folder to the repo. `server.js` and `package.json` have to be at the top, not inside another folder.
3. On Render: New, then Web Service, then pick the repo.
4. Runtime: Node. Build command: `npm install`. Start command: `npm start`. Plan: Free. Then Deploy.
5. Open the address Render gives you, like `https://last-one-up.onrender.com`. That link is the game. It is VR only: use the Quest app, or open the link in the Quest browser.

## Mods

Everyone has a player ID on the NAME page of the computer in the station's back room.

1. On Render, open last-one-up, then Environment, then Add Environment Variable.
2. Key: `MODS`. Value: the IDs of whoever should be a mod, with commas between them, like `K7Q2XM4P, 9FHT3WAC`
3. Save. It restarts by itself, and those people are mods. Whoever is first in the list is the owner.

Bans are kept in memory and in a small file. Render's free plan wipes files when it sleeps or updates, so bans reset then.

Send a friend straight into your room by adding the code: `https://YOUR-ADDRESS/?room=ABCD`

The free plan goes to sleep when nobody plays. The first person to open it then waits about a minute.

## Try it on your own computer

`npm install`, then `npm start`, then open http://localhost:3000
VR and voice chat need https, so use the Render address for those.

## If the page lives somewhere else

Put your server's address in `public/config.js`.

Monkey: "Player model for your gtag fangame" by DeltaGT, CC BY 4.0, https://sketchfab.com/3d-models/player-model-for-your-gtag-fangame-ed476879a88d4351ab53b5e1d1e403e4 (rigged and recolored)

Lettering: Barlow Condensed and Saira Stencil One, SIL Open Font License.

Pistol: "HandGun-Low Poly" by cyberdevz, CC BY 4.0, https://sketchfab.com/3d-models/handgun-low-poly-57dbcccd1c2d4e7f81662316dfe11e6b (slide cut free, new materials)
Coco (rot.json): made from "Monster_ Rot", posted by Gilla AssetRipper, CC BY 4.0, https://sketchfab.com/3d-models/monster--rot-974ecf9c07e74ad3afad42cae1168025 (legs added, new skeleton, smaller and recolored texture)
