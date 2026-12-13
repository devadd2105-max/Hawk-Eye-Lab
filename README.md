# Hawk-Eye Lab

**Live:** [devadd2105-max.github.io/Hawk-Eye-Lab/](https://devadd2105-max.github.io/Hawk-Eye-Lab/)

A physics simulator for cricket ball tracking, in plain JavaScript with no libraries.
You set the swing, seam, spin and bounce, watch the ball's path in 3D, and make LBW calls the way DRS does,
with "umpire's call" margins included. It is H2 Physics mechanics wrapped in cricket.

**Run it:** open `index.html` in a browser. Nothing to install.

Sister projects: [Wobble Cricket](https://github.com/devadd2105-max/Wobble-Cricket) (3D physics cricket game) and
[CreaseWise](https://github.com/devadd2105-max/Crease-Wise) (IPL analytics).

## What you can do
- **Lab:** every input is a slider. Bowler (speed, release height, release point), where the ball pitches (length
  and line), swing (coefficient, in or away, new or old ball), spin (off-break, leg-break, googly, top-spin,
  back-spin and rpm), the pitch (seam deviation, bounce, grip) and the batter (right or left-handed, how far down
  the pitch they are struck, where their front pad is, shot or no shot). Changes redraw at once; **Play** replays the
  ball at ¼ speed (or ½×, 1×, ⅒×) and then runs the review step by step.
- **Cameras:** Hawk-Eye, behind the bowler, side on, pitch map, batter's end, whole ground, umpire and any fielder. Drag to
  orbit, scroll or pinch to zoom.
- **DRS panel:** Pitching, Impact and Wickets lights in green, red or amber, the final call, whether it was
  overturned, and whether the review is kept.
- **At the stumps:** the ball against the impact zone and the wicket zone, with the exact share of the ball inside each.
- **Error cloud:** 240 possible paths from a set tracking error, showing why umpire's call exists.
- **Path charts:** height, line and speed down the pitch, tracked (solid) and predicted (dashed).
- **Physics readouts:** the forces at release in newtons, movement in the air and off the pitch, speed and kinetic
  energy before and after the bounce.
- **Players on the field:** batter (stride, backlift, shot or padding up), bowler (run-up, arm, follow-through),
  wicketkeeper, a pace or spin field, and both umpires, inside an oval ground with sight screens.
- **Sound trace:** a stump-microphone trace with foot, pad, bat and stump sounds, then a zoomed Ultra-edge view.
  Inside edges onto the pad can be set in the Lab ("Bat contact").
- **Make the call, three stages:** (1) **Umpire's eyes** from the bowler's end, with the sound trace;
  (2) **Keeper / fielder** from any fielder's position; (3) **DRS**, where the replay stops at impact and you predict
  the review. In stages 1 and 2 your call becomes the on-field decision and DRS reviews it. Scores are kept per stage.
- **Match Day:** a 2, 3 or 5-over innings with a scoreboard and ball-by-ball commentary. You umpire every decision:
  LBW (3D, checked by DRS), caught behind (overhead view, keeper cam and Ultra-edge), run outs and stumpings
  (frame-by-frame), front-foot and height no-balls, wides, ball tampering (saliva, seam lifting, scuffing,
  substances, or legal polishing), illegal fielding (cap, helmet), obstructing the field, and boundary catches.
  The third umpire explains each ruling with the Law number, and a report at the end grades you by decision type.
- **Presets** (inswinging yorker, outswinger, nip-backer, off-break, leg-break from round the wicket, top-spinner,
  reverse swing, short ball, angled in from wide) and **Copy link** to share any delivery.

## The physics
Units are SI. The ball is 0.160 kg with radius 3.6 cm. Newton's second law is solved with a fourth-order
Runge–Kutta step every 0.5 ms.

| Force | Model |
|---|---|
| Weight | *mg* down |
| Drag | ½ρC<sub>D</sub>Av², against the velocity, C<sub>D</sub> = 0.36 |
| Swing | ½ρC<sub>S</sub>Av², sideways; an old ball above 35 m/s reverses |
| Magnus | ½ρC<sub>L</sub>Av² along ω × v, C<sub>L</sub> = 0.30·rω/v (max 0.25) |

**Bounce:** restitution *e* for the vertical speed, and a friction impulse against the slip of the contact point,
capped at μ times the normal impulse and at the (2/7)m|u| that makes a solid sphere roll. That is how spin
becomes turn. Seam movement is a set angle on landing.

**Aiming:** Newton's method finds the release angles that land the ball on the length and line you chose, with the
full physics on.

## The LBW review
From the ICC DRS playing conditions:
- **Pitching** is judged on the centre of the ball. Outside leg is not out. No umpire's call.
- **Impact:** at least half the ball in line is in line; some but less than half is umpire's call. Outside leg is not
  out; outside off is not out only when a shot was played.
- **Wickets:** the zone runs from the outer edge of off stump to the outer edge of leg stump, and from the ground to
  the top of the bails. Half the ball or more inside is hitting; less than half but touching is umpire's call.

Umpire's call keeps the on-field decision and the review.

**Error cloud:** the measured impact point gets a tracking error σ (a slider), and the measured direction an error of
about √2·σ/L, where L is how far the ball was tracked after pitching. Short tracking (yorkers, balls that hit the
pad just after pitching) gives a wider cloud. σ is a setting, not a published Hawk-Eye figure.

**Not modelled:** wind, spin decay, the bat, no-balls, a deforming ball. The batter is a simple shape. Real
ball tracking fits paths to camera data; this lab generates the path from forces instead.

## Files
- `js/physics.js` forces, Runge–Kutta integration, bounce, aiming
- `js/drs.js` deliveries, the three LBW checks, the verdict, the error cloud, presets, random balls
- `js/players.js` batter, bowler, field placings, umpires and camera positions
- `js/sound.js` the stump-microphone trace and sounds
- `js/render.js` the 3D view (canvas, own camera and clipping), stadium and players
- `js/panels.js` DRS panel, zones, charts, readouts
- `js/scenes.js` Match Day decision scenes and their rulings
- `js/match.js` Match Day innings, scoreboard, commentary and report
- `js/ui.js` controls, playback, the three call stages, links
- `tests/run.js` 79 unit tests: `node tests/run.js`

Not affiliated with Hawk-Eye Innovations or the ICC.

By Balamurugan **Devadarshan**.
