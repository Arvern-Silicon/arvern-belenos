<p align="center">
  <img src="doc/img/aRVern_light.png" alt="aRVern" width="180">
</p>

# Belenos

*The graphics controller of the aRVern ecosystem.*

---

## What is Belenos?

Belenos is a 32-bit frame-buffer graphics controller for
[aRVern](https://github.com/Arvern-Silicon/arvern)-based systems, built around AHB-Lite
and derived from the openGFX430 controller. It has two AHB-Lite ports (a 4 KB register
port and a VRAM window), keeps its frame buffers in a single-port video memory, draws
through the window or with an optional 2D GPU, and drives the display with a built-in
driver (MIPI-DBI over 8080 or SPI, MIPI-DPI with scaling, HDMI with audio) or through an
exported interface for any other display.

Companion repositories: [`arvern-ips`](https://github.com/Arvern-Silicon/arvern-ips)
(the `arv_primitives` cells the RTL is built from) and
[`arvern-soc`](https://github.com/Arvern-Silicon/arvern-soc) (the board builds and the
application regressions).

<p align="center">
  <img src="doc/img/belenos_block.drawio.svg" alt="Belenos block diagram" width="900">
</p>

## What it supports

- 1, 2, 4, 8 and 16 bits per pixel, hardware palettes and a programmable RGB888 LUT;
- one, two or four frame pointers, eight scan orientations, timer or manual refresh;
- drawing through a direct AHB window, or with a 2D GPU: fill, copy, transparent copy,
  sixteen raster operations, text expansion, textured spans and command lists; optionally
  x/y coordinates with clipping, affine blits, gradient fills, alpha blending, triangles,
  palette remap, a mask plane on copies, an immediate source of CPU pixels, lines and
  bilinear texture sampling;
- a 32 × 32 hardware cursor, laid over the frame on its way to the display;
- five personas, from a display controller to a GPU for games ([cost by persona](#cost-by-persona));
- a built-in MIPI-DBI driver for ILI9341-class panels (8080-16 bus or SPI), a built-in
  MIPI-DPI driver for parallel RGB panels (programmable timing, nearest-neighbour or
  bilinear scaling, optional separate pixel clock), the same driver with a TMDS encoder for
  HDMI (InfoFrames, stereo audio from I2S, DDC lines for the EDID), or an exported
  pixel-stream interface for any other display;
- clock-gating request, debug freeze of refresh and GPU, optional user-mode check;
- a bare-metal C driver library with panel drivers, and an LVGL v9 display driver with a
  GPU draw unit.

## Maturity

From 1.0.0, the register map, the command encoding, the parameters and the ports are frozen
within a major version ([versions](doc/register_map.md#3-versions)).

- **Directed regression**: directed tests in six groups (registers, GPU, backend, DBI, DPI
  and HDMI, smoke), run across a sweep of configurations in four tiers, with always-on AHB-Lite contract, macro-port and output monitors and
  reference models of the GPU, the backend and the panels
  ([tests](https://arvern-silicon.com/docs/belenos/verification_guide/#12-tests),
  [configurations and tiers](https://arvern-silicon.com/docs/belenos/simulation_guide/#4-configurations-and-tiers)).
- **Random command stream**: a seeded constrained-random GPU command stream with error,
  abort and freeze injections, checked against the reference model
  ([random command stream](https://arvern-silicon.com/docs/belenos/verification_guide/#13-random-command-stream)).
- **Coverage**: functional-coverage bins (the full sweep fails if a mandatory bin is never hit), and Verilator line,
  branch and toggle coverage at 100 % after waivers, each waiver justified in
  [`sim/rtl_sim/run/waivers_cov.md`](sim/rtl_sim/run/waivers_cov.md)
  ([coverage and waivers](https://arvern-silicon.com/docs/belenos/verification_guide/#2-coverage-and-waivers)).
- **Formal proofs** with open-source tools: the VRAM arbiter, the FIFOs, the VRAM window
  (read-ahead buffer, posted writes, registered response), the register port, the DPI
  clock-domain crossings, the GPU's bilinear tap cache and its out-of-range stop ([formal proofs](https://arvern-silicon.com/docs/belenos/verification_guide/#4-formal-proofs)).
- **Lint**: Verilator lint and VC Static sign-off lint on every shared configuration, and
  a structural clock-domain-crossing check ([lint](https://arvern-silicon.com/docs/belenos/verification_guide/#5-lint)).
- **Synthesis**: Design Compiler sweep with scan insertion, the clock period of the library set-up met in every
  configuration ([synthesis guide](https://arvern-silicon.com/docs/belenos/synthesis_guide/#11-sweep-conditions)).
- **Performance**: LVGL v9.6's own benchmark, unmodified, run in simulation on an aRVern
  core for every persona, reported per scene in cycles per frame; and the
  GPU's cycles per pixel, checked by a test ([performance](https://arvern-silicon.com/docs/belenos/performance/)).
- **Software**: driver host tests against a model of the hardware, under AddressSanitizer
  and UBSan, and an LVGL host test compared pixel for pixel with LVGL's software renderer
  (within a stated bound for the draw unit's opt-in approximate draws);
  board-level regressions of the applications in arvern-soc
  ([driver host tests](https://arvern-silicon.com/docs/belenos/verification_guide/#3-driver-host-tests)).

## Release notes

Latest release: **1.0.0**.

What changed in each release: [`CHANGELOG.md`](CHANGELOG.md).

## Cost by persona

Five ready-made feature sets, each a step in what the hardware can draw for the CPU; the
full parameter vectors are in the
[integration guide](https://arvern-silicon.com/docs/belenos/integration_guide/#21-personas). Area in NAND2-equivalent
kGates, excluding the VRAM, LUT and line-buffer macros and the display driver
([area results](https://arvern-silicon.com/docs/belenos/synthesis_guide/#1-area-results)); a built-in driver adds 4 to 28
kGates ([display drivers](https://arvern-silicon.com/docs/belenos/synthesis_guide/#14-display-drivers)).

| Persona | **light** | **essential** | **classic** | **performance** | **ultra** |
|---|---|---|---|---|---|
| Hardware | display controller, no GPU | 2D GPU core (fills, copies, text, textured spans, command lists) | + x/y and clipping, affine blits, gradients, lines, palette remap, mask plane, immediate source, hardware cursor | + alpha blending at 16 bpp, run-ahead, bilinear sampling, 16-word command FIFO | + triangles, 32-word command FIFO |
| Uses | small panels driven by an MCU | simple user interfaces, text consoles | 8-bit-per-pixel user interfaces, 2D games — **the parameter defaults** | 16-bit user interfaces | games and 3D effects |
| Area, kGates ↓ | 14.0 | 38.6 | 67.3 | 94.5 | 122.8 |

> **Any other configuration** is equally supported: every feature is one parameter, and
> the cost of each is in the [feature cost](https://arvern-silicon.com/docs/belenos/synthesis_guide/#13-feature-cost) table.

## Try it in ten minutes

The RTL uses the `arv_primitives` cells of `arvern-ips`, checked out **next to** this
repository. Prerequisites are Python 3, Icarus Verilog (the default simulator) and, for
the lint line, Verilator ([`doc/simulation_guide.md` §1](https://arvern-silicon.com/docs/belenos/simulation_guide/#1-prerequisites)).

```bash
git clone https://github.com/Arvern-Silicon/arvern-belenos.git
git clone https://github.com/Arvern-Silicon/arvern-ips.git
cd arvern-belenos/sim/rtl_sim/run
./run smoke_gpu            # one test
./run_all -fast -j 8       # the fast tier: three builds
./run_lint                 # Verilator lint of the default parameters
```

`./run_all -rtl_sweep -j 8` runs every configuration; it takes long.

A test passes with a PASSED banner and no `ERROR:` line in its log. The commands are
described in the [simulation guide](https://arvern-silicon.com/docs/belenos/simulation_guide/#3-running); a first program
with the C driver is in the driver guide's [quick start](https://arvern-silicon.com/docs/belenos/driver_guide/#31-quick-start).

## Where to go next

| Reader | Documents |
|---|---|
| **SoC integrator** — putting Belenos in a chip or an FPGA | [`doc/integration_guide.md`](https://arvern-silicon.com/docs/belenos/integration_guide/) — overview and [personas](https://arvern-silicon.com/docs/belenos/integration_guide/#21-personas) to choose a build, with [`doc/performance.md`](https://arvern-silicon.com/docs/belenos/performance/) for what each one draws faster, [the short version](https://arvern-silicon.com/docs/belenos/integration_guide/#4-integrating-belenos--the-short-version) of the integration steps, ports and tie-offs, clocks, timing constraints, reset, interrupt, debug, privilege · [`doc/memory_and_ahb.md`](https://arvern-silicon.com/docs/belenos/memory_and_ahb/) — the register port, the VRAM window, the VRAM, LUT and line-buffer macros, bandwidth · [`doc/synthesis_guide.md`](https://arvern-silicon.com/docs/belenos/synthesis_guide/) — area per persona, block and feature, the Design Compiler flow · [`doc/display_interface.md`](https://arvern-silicon.com/docs/belenos/display_interface/) — the BDI contract, for a display driver of your own (`DIF_TYPE = 0`) · then check the build with the [simulation guide](https://arvern-silicon.com/docs/belenos/simulation_guide/#3-running) |
| **Firmware / driver developer** — bare-metal code on Belenos | [`doc/driver_guide.md`](https://arvern-silicon.com/docs/belenos/driver_guide/) — the C driver: [build](https://arvern-silicon.com/docs/belenos/driver_guide/#1-build), [porting](https://arvern-silicon.com/docs/belenos/driver_guide/#2-porting), [quick start](https://arvern-silicon.com/docs/belenos/driver_guide/#31-quick-start), the [bring-up](https://arvern-silicon.com/docs/belenos/driver_guide/#8-bring-up) of each display, [conventions](https://arvern-silicon.com/docs/belenos/driver_guide/#4-conventions), [concurrency](https://arvern-silicon.com/docs/belenos/driver_guide/#5-concurrency) and [recovery](https://arvern-silicon.com/docs/belenos/driver_guide/#6-recovery) before using the GPU from more than one context · [`doc/programming_model.md`](https://arvern-silicon.com/docs/belenos/programming_model/) — identification, pixels and frame buffers, refresh, colour, interrupts, debug freeze, the DBI, DPI and HDMI drivers · [`doc/register_map.md`](https://arvern-silicon.com/docs/belenos/register_map/) — address windows, access rules, versions, global registers · [`doc/gpu_commands.md`](https://arvern-silicon.com/docs/belenos/gpu_commands/) — the GPU: [command stream](https://arvern-silicon.com/docs/belenos/gpu_commands/#3-command-stream), [quick reference](https://arvern-silicon.com/docs/belenos/gpu_commands/#32-command-quick-reference), [errors, abort and flush](https://arvern-silicon.com/docs/belenos/gpu_commands/#6-errors-abort-and-flush), every command and feature, performance · [`sw/README.md`](https://arvern-silicon.com/docs/belenos/sw/) — the driver's files |
| **LVGL user** — an LVGL v9 user interface on Belenos | [`doc/lvgl_guide.md`](https://arvern-silicon.com/docs/belenos/lvgl_guide/) — the display driver, its flush modes, the GPU draw unit, faults, build · [`doc/performance.md`](https://arvern-silicon.com/docs/belenos/performance/) — what each persona gains on LVGL's benchmark · [`doc/driver_guide.md`](https://arvern-silicon.com/docs/belenos/driver_guide/) — setting Belenos up first ([bring-up](https://arvern-silicon.com/docs/belenos/driver_guide/#8-bring-up)) · [`sw/lvgl/README.md`](https://arvern-silicon.com/docs/belenos/sw_lvgl/) — the driver's files |
| **Verification contributor** — writing or running tests | [`doc/simulation_guide.md`](https://arvern-silicon.com/docs/belenos/simulation_guide/) — prerequisites, repository layout, the run scripts, configurations and tiers, coverage runs · [`doc/verification_guide.md`](https://arvern-silicon.com/docs/belenos/verification_guide/) — the bench, tests, the random command stream, coverage and waivers, driver host tests, formal proofs, lint, and the [documentation checks](https://arvern-silicon.com/docs/belenos/verification_guide/#6-documentation-checks) after a documentation change · [`doc/slipstream_trace_format.md`](https://arvern-silicon.com/docs/belenos/slipstream_trace_format/) — the GPU trace of a simulation and the CPU + GPU profiler · [`lint/vc_static/README.md`](lint/vc_static/README.md) — the VC Static sign-off lint flow · [`formal/README.md`](https://arvern-silicon.com/docs/belenos/formal/) — the formal proofs |
| **Designer / reviewer** — changing or auditing the RTL | [`doc/integration_guide.md`](https://arvern-silicon.com/docs/belenos/integration_guide/) — [block structure](https://arvern-silicon.com/docs/belenos/integration_guide/#12-block-structure) and VRAM arbitration, [module hierarchy](https://arvern-silicon.com/docs/belenos/integration_guide/#3-module-hierarchy), [separate pixel clock](https://arvern-silicon.com/docs/belenos/integration_guide/#62-separate-pixel-clock) crossings · [`doc/gpu_commands.md`](https://arvern-silicon.com/docs/belenos/gpu_commands/) — the specification the GPU and its reference model follow, [performance](https://arvern-silicon.com/docs/belenos/gpu_commands/#24-performance) · [`doc/verification_guide.md`](https://arvern-silicon.com/docs/belenos/verification_guide/) — what each change must keep passing · [`doc/synthesis_guide.md`](https://arvern-silicon.com/docs/belenos/synthesis_guide/) — the area of each block and feature |

## Licence

BSD 3-Clause — see [`LICENSE`](LICENSE).
