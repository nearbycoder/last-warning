# Combat

The player should never stop to change what they are doing. Shooting, striking, picking up, dodging and using the room all cancel into each other, and the scoring asks for variety.

## Flow

`game/combat/flow.blood`. Every deed has a tag, and every tag has a worth.

- **Novelty.** The last six tags are remembered. A tag is worth `1 / (1 + 1.3 × copies already in the window)`. The first finisher is worth full value, the second in a row 43%, the third 28%.
- **Meter.** `worth × novelty` fills a 0 to 100 meter, more slowly near the top. It drains after 2.4 seconds without a deed. Being hit takes a chunk.
- **Rank.** Cold, Sharp (18), Vicious (42), Lethal (66), Last Warning (88). Each adds 0.75 to the score multiplier. A rank holds until the meter falls six to ten points below where it started.
- **Focus.** Deeds also fill focus, which slows time to 36% while you spend it.
- **Chain.** Deeds within 3.4 seconds of each other. It pauses between waves.

The final grade weighs variety 26%, flow 26%, grace 22%, tempo 16% and accuracy 10%. Legendary needs 93% and no more than two hits taken.

## One strike button

`game/combat/strikes.blood` picks the move from the situation.

| You are | Out comes |
|---|---|
| In an enemy's melee warning | Counter |
| Next to someone dazed | Finisher, chosen by weapon and surroundings |
| Sliding | Sweep |
| Dodging or diving | Flying knee |
| Running at someone out of reach | Shoulder charge or flying knee, in turn |
| Holding a gun | Elbow, pistol whip, kicks |
| Holding a blade | A three-swing string |
| Empty-handed | A six-hit string |

Strikes pull Vale toward the target, so a near miss still connects.

## Being fair

Every attack is shown before it can hurt.

| Attack | Warning |
|---|---|
| Pistol | 0.56 s with an aim line; 0.42 s for a Runner, 0.66 s for a shotgun. Matinee adds 30% |
| Melee | A flash on the weapon hand, yellow for light and red for heavy, then the wind-up |
| Boss | The same flash and sound, and a different wind-up for each attack |

Gunmen turn at a limited speed and rounds take time to arrive, so moving works. Two to five enemies can attack at once, depending on difficulty and your rank. Dodging just before a hit is a perfect dodge: brief slow motion and 14 worth.

## Where the numbers are

| To change | Look at |
|---|---|
| Weapons | `ARMS` in `game/weapons/arsenal.blood` |
| Strike damage, stagger, knockback | `blow_of` in `game/combat/strikes.blood` |
| Move timing: when it connects, when it can be cancelled | `game/combat/moves.blood` |
| Enemy health, stagger, preferred distance | `Game.spawn` in `game/enemies/foes.blood` |
| Enemy timing and speed | `Game.brain` in the same file |
| Damage, hit-stop and slow motion | `game/combat/harm.blood` |
| Worth and ranks | the top of `game/combat/flow.blood` |

After tuning, run `tools/sweep.sh` and compare clear times. The expert bot should finish the contract in roughly 50 to 90 seconds. Set `BOT=2` on `tools/sim.mjs` for a player who shoots at whatever is near and dodges on a timer; it should win on Matinee and struggle above it. Neither tells you whether the change *feels* right. Play it.
