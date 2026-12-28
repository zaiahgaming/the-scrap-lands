# The Scrap Lands

## Simple Game Design Document

This document describes the intended game and the ideas behind it. Some of
these features are still planned or being tested; they are not all finished or
available in the current game.

## 1. The game

**The Scrap Lands** is a first-person survival game about exploring, finding
scrap, building, crafting and making useful things. Players can survive alone
or play together with friends.

The game starts on a natural planet covered with scattered pieces from a huge
crashed rocket. Players use what they find to make tools, build bases, create
vehicles, grow food, defend themselves and eventually travel to another planet.

There is no required story or forced quest line. Players choose what they want
to work on and how they want to build.

## 2. The look and feel

- The world should feel gritty and realistic, with nature and scattered debris.
- The scenery, tools and player actions should look polished and believable.
- The first-person hammer, hands and movements should look good and feel
  natural, not rough or unfinished.
- Movement and interactions should have a physical feel.
- The screen and menus should be clear and easy to use without covering too
  much of the game.
- Playing with friends should be fun, not filled with punishing busywork.

## 3. The worlds

There are two round, generated planets. Their sizes can be chosen, and players
can use an optional world seed—a code used to choose the world layout.

### Starting planet

- Has breathable air.
- Has continents, islands and oceans.
- Has nature and individually scattered debris from the crashed rocket.
- Players can explore the land, swim, dive for salvage and travel between
  islands.

### Second planet

- Is a basic rocky planet.
- Does not have breathable air, so players need to bring a way to breathe.
- Can be reached by a rocket built by players.

Both planets continue to exist as part of the same game. While players are
online on one planet, the other planet, its machines and its attacks continue.

### What should not be in the world

- No premade buildings, railway tracks or industrial structures.
- No towns or human characters controlled by the game.
- No animals.
- No toolboxes.
- No scrap arranged in piles or stacked on crates.

Players can still make their own buildings and other constructions.

## 4. Exploring and collecting

Players explore to find materials for survival, crafting and building.

Scrap should be varied, recognizable and scattered as individual pieces. It can
include things like panels, gears, springs and pieces of the crashed rocket.
There should be plenty of different pieces, but finding and collecting them
should still take some effort.

Players can also gather natural materials and look for food. Exploring islands,
water and the wider planet is part of finding what they need.

## 5. Surviving and crafting

Players need to look after themselves, including their health, food and water.
They gather materials and craft useful items, tools, equipment and weapons.

Food can be found and grown. Players can make things that help them survive,
build, fight, travel and explore places without breathable air.

Progress comes from collecting and using materials, rather than being forced
through a story. Players start with a backpack and a hammer for basic building.

## 6. Building bases

Players build their own structures instead of moving into premade buildings.
They can make and expand bases using pieces such as foundations, walls, windows,
sliding doors, roofs and ladders. They can also build treehouses.

Building is done with the mouse:

1. Equip the hammer from the backpack.
2. Left-click to open the building menu.
3. Choose a piece and left-click to place it.

There is no separate B key needed to equip or enter building mode. Players can
rotate pieces, connect them together and reclaim materials from pieces they
remove.

The building interface should make it easy to understand the cost, whether a
piece fits, what materials are missing and what the player can do next.

## 7. Gardens and attacks

Players can plant and grow food. Planting a garden also brings danger:

- While plants remain, hostile robots attack at night.
- The size of a night raid depends on how many plants there are and how many
  players are online.
- Players get a warning before the attack. The final warning period is intended
  to last about ten real-world minutes.
- After the first planting, random attacks on player buildings can happen at
  any time.
- Those random building attacks can continue even if every plant is removed.

Players can work together to build defenses and use crafted ranged weapons.
Gardens can also be placed on moving bases; a raid follows the garden's current
location.

## 8. Robots

The game has hostile robots as well as robots that can help players. Friendly
trading robots and hostile sentry robots are also part of the idea.

Players can own more than one **Scrap Bot**:

- Scrap Bots follow their owner and defend by default.
- They do not gather materials automatically by default.
- Players can give them a program that tells them to gather.
- The program can set priorities for their jobs.
- The owner chooses who is allowed to edit their bots' programs.

## 9. Technology, power and automation

Players can work toward shared technology by spending materials they have
gathered. The group can use this to make more advanced things.

The game includes:

- Power and wires.
- Pipes and conveyors.
- Sensors and simple logic.
- Machines that can work automatically.

## 10. Optional block programming

Players can use one simple, Scratch-like system of blocks to give instructions
to Scrap Bots, cars, boats, rockets and automated machines.

Programming is optional. The bots, vehicles and machines should have basic
functions without the player having to write a program. For example, a Scrap
Bot follows and defends without one, while gathering requires a player-made
program. Players can also take manual control of a vehicle over its program.

## 11. Cars and moving bases

Players can assemble blocky, driveable cars using vehicle foundations, wheels
and seats. The first seat is for the driver; additional seats can carry friends.

Players can build a moving base on a vehicle foundation, including walls, a
roof and a garden. Vehicles should feel influenced by movement and physics.
Players can jump out of a moving vehicle and keep its momentum.

Vehicles can be used more than once. Weapons can also be used from vehicles,
including by passengers.

## 12. Boats and water

Players can build and customize their own boats to travel across the oceans and
between islands. Boats are allowed as part of the game, alongside swimming and
diving.

Like other vehicles, boats can be used more than once and can be operated
without programming.

## 13. Rockets and space travel

Players can build reusable rockets and fly them continuously between the two
planets. Rockets can use electric or gas engines.

Rockets need to be sealed and supplied with air. The rocket is checked as a
whole for a seal, and openings let air leak out.

Easier flight has helpful assists. Hard difficulty applies to the whole game,
and its flight puts more emphasis on thrust, gravity and momentum.

## 14. Air, suits and rescue

- The starting planet has breathable air; the second planet does not.
- Players can build bases with separate rooms filled with breathable air.
- A sealed rocket can be supplied with air.
- Suits carry a limited amount of oxygen and can be refilled at stations.
- A player who runs out of oxygen becomes unconscious and needs to be rescued.

## 15. Playing together

The full game is intended to support both single-player and multiplayer.
Friends can explore, build, fight and travel together.

- Players have their own inventories and survival needs.
- Players can drop and pick up supplies to help each other.
- Players can see a teammate's direction, distance and health and tell when
  they need help.
- Players can revive a downed teammate using food.
- Players can choose whether player-versus-player fighting is enabled.
- Technology is shared, and friends can build defenses together.

The aim is to support **30 players at the same time** in a world, with progress
saved for more than 30 different people over time. This is a goal, not a claim
that the current game has been tested at that size.

Players should be able to host games themselves or join a dedicated world, over
a local network or the internet. A public server list should help players find
games.

## 16. Preview, settings and testing

The separate website preview is intended for multiplayer only. A computer
hosts its world, and everyone joins as a player. For this preview, each player
uses a personal password to return to their saved progress, without a username
for now. Passwords must stay private.

The game should have player settings, an FPS counter and a way to see more
detail when testing. Players should be told if the preview shares
game-specific troubleshooting information and be able to turn it off.

There are fifteen planned beta milestones, kept separately so earlier and
later versions can be compared. Beta 15 is the intended ready release once it
has actually been finished and tested.
