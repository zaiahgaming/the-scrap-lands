# The Scrap Lands (Beta 1, early demo)

A first-person survival game in the browser. Scavenge a crashed rocket, build bases, grow food, survive robot raids, drive, sail, and fly to a second planet. No install, no build step.

## Play alone

Open the GitHub Pages address if Pages is switched on (Settings → Pages → Deploy from a branch → `main`, `/root`). On your own computer:

    npx serve .        # or: python3 -m http.server

You need a keyboard, a mouse and a desktop browser with WebGL. Worlds save in that browser.

## Play with friends

Needs [Node.js](https://nodejs.org) 20 or newer on the computer that hosts:

    npm install
    npm start -- --name "Our world" --size medium

It prints the address for this computer and for others on the same network. For the internet, forward the port or use a tunnel. `npm start -- --help` lists the options (`--pvp`, `--hard`, `--seed`, `--players` and more). Worlds are saved in `saves/`.

Each player's password finds their saved progress. The host stores only a salted scrypt hash, but plain `http` does not encrypt what you type, so use a password you use nowhere else, or put the host behind HTTPS. Two people who pick the same password would share one character.

Players can share frame rate, ping and error messages with the host. The join screen says so, and it can be turned off there or in Esc settings.

## The Sandbox empire

A finished world to mess about in, with an empire on both planets and everything unlocked. Alone: **Add the Sandbox empire** on the title screen, then **Play**. Each click adds a fresh copy and touches none of your other worlds. With friends:

    npm start -- --save sandbox

The first start makes a copy in `saves/sandbox.json` and carries on from that copy afterwards. Delete the file to start over.

You wake up in a walled capital. The Supply Hall beside you is full and free to take. There is a 22-storey tower, a factory that turns scrap in the ground into wire, circuits, alloy and rounds, gardens, an arena, a treehouse village, a harbour, and a cosmodrome outside the west gate. The Imperial Ferry there flies to Cinder and back by itself, about five times an hour by day, and waits for charge at night. Cinder has an airtight colony with its own mine. Watchtowers stand all over both planets. It was all put up under the same rules as your own hammer, so you can change or tear down any of it.

Night raids are off here, so nobody wrecks it. Alone you can switch them on in the Esc settings. In multiplayer nobody can yet. Nothing in the factory uses stone, so its overflow bins fill up with it after a few hours of play and the lines slow down until someone empties them.

`node worlds/make-sandbox.mjs` builds the world again from its plan.

## Playtesting

What helps most: play for half an hour without reading further than this, and note where you got stuck, bored or confused. **Esc → Report a problem** makes a report with the details needed (world seed, position, graphics card, browser, errors). Copy it, or open it as an issue on GitHub. Nothing is sent by itself.

Tips for the first steps show in the top left. **H** hides them. Controls are on the title screen and under **Esc**. Graphics start on automatic, which drops from medium to low if the frame rate stays under 28.

Good to know: worlds save in your browser, up to 20 of them, and a new one never replaces an old one. Clearing site data deletes them all, so use **Save to file** on the title screen for one you care about. **Open a world file** brings it back, also in another browser.

## First ten minutes

1. Press **E** on loose sticks, stones, ferns and scrap.
2. **Tab**: craft a Hatchet, Pickaxe and Shovel. The shovel really lowers the ground (right-click fills it in again) and gives dirt, or sand on beaches and dry ground; melt sand in a Furnace for glass. Giant trees cannot be cut down: walk into one and hold W to climb, and start a treehouse with the Tree Platform. Caves run under the hills on both planets, with coal and ore inside. They are dark, so bring a Hand Lamp or build a Campfire; a few have a sentry robot at the far end.
3. Hold the hammer, **right-click** to open the building menu, pick Foundation, left-click to place it.
4. Build a Campfire (cooks, boils water) and a Workbench.
5. Build a Furnace to turn scrap into metal bars, then a Tech Station to unlock metal walls, power, engines, robots and rockets.
6. Plant seeds in a Garden Planter when you can defend it. Robots come at night.

A car is a Vehicle Foundation or two, four Wheels and a Seat. A boat is a Boat Hull, a Propeller and a Seat. A rocket is a Rocket Foundation closed in with metal or alloy, an engine, a Fuel Tank and a Seat. For Cinder, the second planet, add an Air Tank and wear an Air Suit: there is no air. **G** is the autopilot, which goes back to where the rocket last stood on that planet; then hold **C** to land. A rocket floats if you come down at sea.

## What is not done

- **No public server list.** Friends need the host's address.
- **It does not look realistic yet.** Everything you see is a model made in code, with wood, metal, paint and stone surfaces. It is detailed, but it is not photographic. Digging stops at solid rock about 3 metres down, so you can dig pits and trenches but not your own tunnels. The caves are part of the world and cannot be dug wider.
- **Balance is only partly tested.** `node test/raids.mjs` fights the night raid at ten typical bases with a stand-in player, and raid sizes are set from that. A script has played the opening (gather, craft, chop) with real keys. `node test/journey.mjs` plays from an empty backpack to Cinder and home again without graphics: about an hour to an hour and a half of game time, almost half of it waiting for its one furnace. It knows every recipe and never gets lost, so expect people to take much longer. No person has done it yet, as far as we know. If you go down on Cinder you wake up on Harrow and your rocket stays there.
- **30 players** passed an automated load test on one machine (steady updates, about 50 KB/s each). It has not been tried with 30 people.
- Robots steer around things simply and can get stuck.
- No touch or gamepad controls.
- The fifteen beta milestones do not exist yet. This is the first.

## Code

| Folder | What it holds |
| --- | --- |
| `shared/` | The whole simulation. Runs in the browser for single-player and in Node for multiplayer |
| `client/` | Drawing, input, panels, sound |
| `server/` | Hosts a shared world |
| `worlds/` | The Sandbox empire, and the script that builds it |
| `test/` | `npm test` for the rules; `test/sandbox.mjs` walks through every door of the Sandbox; `test/first.mjs`, `test/opening.mjs`, `test/dig.mjs`, `test/pit.mjs`, `test/giant.mjs`, `test/caves.mjs`, `test/worlds.mjs`, `test/anim.mjs`, `test/look.mjs`, `test/sound.mjs`, `test/browser.mjs` and `test/scenes.mjs` play it in Chromium (need Playwright); `npm run test:load` (`node test/load.mjs 30 sandbox` for the empire); `test/raids.mjs` measures how hard raids are; `test/journey.mjs [seed] [size]` plays from nothing to Cinder and back |

Uses [three.js](https://threejs.org) (MIT, in `vendor/`) and [ws](https://github.com/websockets/ws).
