# Tampa Bay Sundown Rally

[![Build](https://github.com/adrians-ai-workshop/tampa-rally/actions/workflows/build.yml/badge.svg)](https://github.com/adrians-ai-workshop/tampa-rally/actions/workflows/build.yml)

A native C++ arcade racer around the real Tampa Bay interstate loop: I-275 over the Sunshine Skyway and Howard Frankland, I-4
through Ybor and the fairgrounds, I-75 down through Brandon and Riverview, then back to the Skyway tolls. One 25.4 km lap, eight
cars, and the sun sets while you drive.

![Title screen](docs/title.jpg)

| | |
|---|---|
| ![Sunshine Skyway](docs/skyway.jpg) | ![Downtown Tampa at dusk](docs/tampa.jpg) |
| ![Hard Rock and the fairgrounds](docs/hardrock.jpg) | ![Rain over Riverview](docs/rain.jpg) |

## Play

Download the zip from [Releases](https://github.com/adrians-ai-workshop/tampa-rally/releases/latest), extract it anywhere and run
`TampaRally.exe`. Keep the `assets` folder next to it. It needs 64-bit Windows and a graphics driver with OpenGL 4.6.

The program is not code-signed, so Windows SmartScreen may warn the first time you run it.

On a laptop with two GPUs, `TampaRally.exe` asks for the faster one. `TampaRally-Integrated.exe` is the same game without that
request, for playing on battery. Windows has the final say: Settings > System > Display > Graphics.

## Controls

| | Keyboard | Gamepad |
|---|---|---|
| Gas / brake | W / S or Up / Down | RT / LT |
| Steer | A / D or Left / Right | Left stick |
| Nitro | Space | A |
| Camera | C | Y |
| Pause | P or Esc | Start |
| Restart | R | Back |

Also: G graphics quality, F fullscreen, B music, M mute, F3 performance readout, F12 screenshot. Settings, best times and the
time-trial ghost are kept in a `save` folder next to the program.

## What it has

- A race against seven rivals on three levels, and a time trial against your own ghost
- Slipstreaming, nitro, trail-braking slides, and physical barricades on every closed exit
- Full race replay with trackside, crane and on-board cameras
- Time of day driven by race progress, volumetric clouds, a storm over Riverview with wet-road reflections, and lit bridges at night
- Three graphics settings. *Integrated* is designed for laptop GPUs and picked automatically on them. Resolution adapts to hold the
  frame rate
- Every sound, including the V8s and the soundtrack, is synthesised while you play

## Performance

Averaged over a full race on one laptop:

| GPU | Setting | Output | Average | 1% low |
|---|---|---|---|---|
| RTX 4070 Laptop | High | 2560x1440, native | 254 fps | 195 fps |
| Intel UHD (i9-14900HX) | Integrated | 2560x1600, upscaled from about 1024x640 | 53 fps | 35 fps |

The Intel figure was measured through Mesa's Direct3D 12 layer, which also crashed in some runs. Intel's own OpenGL driver has not
been tested yet, so reports are welcome.

If the game crashes, it writes the call stack to `save/log.txt`. Please attach that file to an issue. The symbols zip on each release
contains the matching `.pdb` files.

## Build

You need Visual Studio with the C++ workload, CMake 3.24+, Git, Python 3, and Chrome or Edge.

```
build.bat
```

The first build downloads the libraries and generates `assets/world.bin`. The world generators in `tools/bake` are JavaScript and
run in a headless browser; the game then builds LODs and ray-traces ambient occlusion. To skip that step, copy `world.bin` from a
release into `assets`. Delete it to force a new bake after editing the generators.

| Command | |
|---|---|
| `TampaRally.exe --simulate` | Headless races and course checks. Exits non-zero on failure; CI runs this |
| `TampaRally.exe --bench` | Drives a lap and reports frame times by district |
| `TampaRally.exe --shots DIR --at 1640,11130` | Renders screenshots at positions in metres along the lap |

Results go to `save/log.txt`. Add `--size 1920x1080` or `--tier eco|high|ultra` to either of the last two.

Pushing a tag such as `v1.0.1` makes GitHub Actions build, test and publish a release.

## Real and not real

The route, exits, lane counts, coastline and downtown building footprints come from OpenStreetMap, with exit numbers following
FDOT's tables. Distances are compressed about 5:1, less around the bridges and downtowns. Decks are wider and curves smoother than
reality so that eight cars can race. Landmarks far from the road are pulled closer, and houses, trees and most smaller buildings
are generated.

Drivers, cars and billboards are fictional. Real place and business names appear only as landmarks. This project is not affiliated
with or endorsed by any of them.

## License

The game's own code and content are under the [MIT License](LICENSE). The map data, fonts and bundled libraries keep their own
licences, listed below.

## Credits

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. Built with SDL 3, GLM, meshoptimizer,
NanoVG, glad and stb. Licences are in [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt).
