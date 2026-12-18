<p align="center">
  <img src="img/aRVern_light.png" alt="aRVern" width="180">
</p>

# Belenos simulation guide

*For verification engineers and contributors: what the simulations need, the repository
layout, the run scripts, the configuration sweep and its tiers, the clock-crossing
stress, coverage runs, the GPU trace and the LVGL benchmark bench. What the bench checks and how the design is
verified is in the [verification guide](verification_guide.md).*

---

## Table of Contents

1. [Prerequisites](#1-prerequisites)
2. [Repository layout](#2-repository-layout)
3. [Running](#3-running)
4. [Configurations and tiers](#4-configurations-and-tiers)
5. [Clock crossings](#5-clock-crossings)
6. [Coverage runs](#6-coverage-runs)
7. [GPU trace](#7-gpu-trace)
8. [Driver host tests](#8-driver-host-tests)
9. [LVGL benchmark bench](#9-lvgl-benchmark-bench)
- [See Also](#see-also)

---

## 1. Prerequisites

The RTL depends on
[arv_primitives](https://github.com/Arvern-Silicon/arvern-ips/tree/main/arv_primitives)
from the arvern-ips repository, checked out next to this one (`rtl/verilog/filelist.f`
includes it by a relative path; with FuseSoC, `belenos.core` depends on it).

Optionally, the arvern-soc repository (the board builds and the application regressions)
is checked out next to this one too: `run_lint` compares the deployed builds with it
(skipped with a note when it is absent). The
[driver host tests](verification_guide.md#3-driver-host-tests) do not need it: the LVGL
host test fetches LVGL v9.6.0 itself.

Tools: Python 3, Icarus Verilog (the default simulator) or Verilator (also used for
lint), a C11 compiler and `curl` for the driver's host tests (the LVGL one fetches LVGL),
Yosys and z3 for the formal proofs and the clock-domain-crossing check; VC Static and
Design Compiler for the sign-off lint and the synthesis ([lint](verification_guide.md#5-lint), [synthesis guide](synthesis_guide.md)).

The [LVGL benchmark bench](#9-lvgl-benchmark-bench) also needs the
[aRVern](https://github.com/Arvern-Silicon/arvern) repository next to this one (for its
CPU core; that bench alone depends on it), Verilator, `riscv-none-elf-gcc`
(xPack 15.2) and `curl` (LVGL is fetched on first use).

---

## 2. Repository layout

```
arvern-belenos/
├── rtl/verilog/            RTL (belenos.v, belenos_core.v, blns_*.v) and filelist.f
├── rtl/constraints/        belenos_dpi.sdc / belenos_dpi_dc.sdc, the crossing constraints of a DPI_PCLK_SEP = 1 build
├── bench/verilog/          testbench, AHB tasks, reference and panel models, GPU trace probe
├── bench/lvgl_bench/       LVGL benchmark bench: aRVern + Belenos, firmware, run script, results
├── sim/rtl_sim/
│   ├── src/                directed tests
│   ├── bin/                run scripts, test_config.py, rtl_configs.py, sim_configs.py, coverage and trace tools
│   └── run/                run, run_all, run_lint, cov_view, run_config.json (working directory)
├── lint/vc_static/         VC Static lint flow
├── lint/cdc/               structural clock-domain-crossing check (cdc_check.py, waivers.txt)
├── formal/                 formal proofs (run_all, one directory per proof)
├── synthesis/synopsys/     synthesis flow and area reporting
├── sw/                     C driver library (register header, API, panel drivers)
│   ├── lvgl/               the LVGL v9 display driver
│   └── test/               the driver's host tests
├── doc/                    this documentation, its drawings (doc/img) and doc/tools/doc_counts.py
└── belenos.core            FuseSoC manifest
```

---

## 3. Running

Run from `sim/rtl_sim/run/` (Icarus Verilog by default, `VERILOG_SIMULATOR=verilator`
for Verilator):

```bash
./run <test> [-seed N] [-nodump]                    # one test, default build
./run <test> -rtl_config <N|label>                  # one test in a sweep configuration
BLNS_DEFINES="BLNS_DIF_TYPE=3" ./run <test>         # ... with single parameters overridden
./run <test> -cov                                   # Verilator coverage of that test
./run -list | -list_configs                         # tests with their requires / configurations
./run_all -fast -j 8                                # T1: the default, tang_hdmi and ultra builds (also: no option)
./run_all -tier T0|T1|T2|T3 -j 8                    # one tier (tier table below)
./run_all -deployed -j 8                            # the deployed board builds only
./run_all -rtl_config <N|label> -j 8                # every test of one configuration
./run_all -rtl_sweep -j 8                           # every configuration (= -tier T3)
./run_all -rtl_sweep --sweep-mode M -j 8            # M: all, personas, shared, sim, deployed, release, smoke, fast
./run_all -cov [--sweep-mode M] [-j N]              # Verilator line/branch/toggle coverage
./run_all -tier T2 -sim verilator -j 8              # any of the above under Verilator, random initial values
./run_all ... -seed S                               # master seed of the per-run seeds (summary.log)
./run_all -list | -list_configs                     # as ./run
```

Every `./run` and `./run_all` builds and simulates in a work directory of its own
(`WORK/<run>/`, removed at the end), so several can run in one run directory at once.
The logs are `log_sweep/<configuration>/<test>.log` and `log_sweep/summary.log`;
`log_sweep` is a link to the newest run's `log_runs/<date>-<time>_<pid>/`, and the ten
newest finished runs are kept (`LOG_KEEP`). `./run` moves its waveform and `slipstream.log`
into the run directory at the end. A run passes only with a PASSED banner and no
`ERROR:` line in its log. `-sim verilator` builds each configuration–test pair with Verilator
(`--x-initial unique`, `+verilator+rand+reset+2` seeded from the run's seed), so a
missing reset shows.

A memory guard kills an Icarus Verilog or Verilator simulation whose resident memory
passes `ARV_SIM_MEM_MB` megabytes (4096 by default), and the run ends with
`ERROR: simulation killed by the memory guard`: a zero-delay loop in the design would
otherwise grow the event queue until the machine runs out of memory. Raise the limit for
a run that needs more, e.g. `ARV_SIM_MEM_MB=8192 ./run <test>`.

A test reports PASSED, FAILED or SKIPPED. `./run` runs a test even when the
configuration does not meet its `requires` (with a note); the test then usually skips
itself.

`./run_lint` lints the default parameters with Verilator, `./run_lint -sweep` every shared
configuration (single dash: `--sweep` lints the default parameters only), and
`./run_lint -cdc` checks the clock-domain crossings ([lint](verification_guide.md#5-lint)).

---

## 4. Configurations and tiers

<!-- doc_counts:begin configs -->

The sweep has 173 configurations (6 899 test runs): the 73 shared configurations and the 100 simulation-only ones below.

<!-- doc_counts:end configs -->

- The shared configurations, `sim/rtl_sim/bin/rtl_configs.py`: the set that lint, VC
  Static and synthesis also use, with the same numbering; every enabled test whose
  `requires` holds runs in each of them (a few one-feature configurations run only the
  tests of their feature). Three are the **deployed builds**, with the exact
  parameters of the boards: `tang_hdmi` (Tang Console 138K, HDMI with audio),
  `tang_panel` (its RGB panel) and `de0` (DE0-Nano-SoC, 8080 panel);
  `bin/check_deployed.py`, run by `run_lint`, compares them with the arvern-soc sources.
  The DPI and HDMI combinations that follow run the display driver with the richer GPUs,
  without the LUT, with one and four frame pointers and at both VRAM extremes, each with
  its own test list. Then come the per-pixel alpha and bilinear builds: bilinear without
  blending (`classic_bil`), blending without the mask plane, bilinear asked for without
  x/y (absent) and bilinear behind a three-cycle VRAM macro. `./run_all -list_configs`
  names them all;
- the simulation-only configurations, `sim_*` in `sim/rtl_sim/bin/sim_configs.py`, each
  with its own test list. They cover the clock gate, both reset styles, every display
  driver, HD line widths (`DIM_W` and `DPI_LB_AW` 11), a 64 K-word VRAM, `DIM_W` 6 and
  the registered VRAM read data, also with the BDI exported, without the LUT at the
  longest read latency (the pixel FIFO filled to its depth), and the pixel-clock crossing
  at four clock ratios with synchroniser jitter ([clock crossings](#5-clock-crossings)).
  The clock gate is combined with the read latencies 2 and 3 and the data register, the
  ultra GPU (run-ahead, blending, triangles), the SPI and dual-PHY drivers and the Tang
  HDMI build (`sim_icg_*`). In `sim_icg_freeclk*` the macros sit on the free-running
  clock (also at latency 3 with the data register and poisoned read data, described
  below, and in the Tang panel build).

The sweep is run in tiers (`./run_all -list_configs` lists the configurations with
their test counts):

<!-- doc_counts:begin tiers -->

| Tier | `./run_all` | Configurations | Runs | Content |
|---|---|---:|---:|---|
| T0 | `-tier T0` | 173 | 397 | the `smoke_*` tests in every configuration |
| T1 | `-fast` (the default) | 3 | 196 | every test of the default build and of the deployed Tang HDMI build; in the ultra build, the blending, per-pixel alpha, triangle, random-stream, discard and bilinear tests |
| T2 | `-tier T2` | 21 | 766 | the personas and the deployed builds, the Tang HDMI build with the clock gate and under jitter, bilinear without blending (`classic_bil`), the GPU's out-of-range stop with run-ahead, a two-cycle macro, the DPI refresh and a small VRAM (`sim_bnd_*`), the random command stream with four seeds in six builds |
| T3 | `-tier T3`, `-rtl_sweep` | 173 | 6 899 | every configuration, and the functional-coverage gate |
| — | `-deployed` | 3 | 263 | the deployed builds alone |

<!-- doc_counts:end tiers -->

`BLNS_DEFINES="BLNS_VRAM_POISON=1"` makes the bench VRAM return random data in every
cycle except a read's data cycle, as the macro contract allows (the data is valid in that
cycle only), to expose a requester that samples the data late. The configurations
`sim_poison`, `sim_rdlat2_poison` and `sim_rdlat3_poison` (read latencies 1, 2 and 3) and
`sim_dif0_poison` (the BDI exported) set it.

---

## 5. Clock crossings

With `DPI_PCLK_SEP = 1` the DPI/HDMI driver's crossings
(`blns_dpi_cdc`, `blns_dpi_regs`, `blns_dpi_bdi`, `blns_dpi_scan`) are timed by synthesis
but checked functionally by simulation only. Two bench-only parameters stress them:

- `PCLK_HALF`: the bench pixel clock's half period in 100 ps units (default 73 = 7.3 ns,
  pclk/hclk 0.68 with HCLK at 10 ns). The DPI tests scale their timeout, their
  frame-long polls, the I2S bit clock and `CLK_DIV` with it; `dpi_wide` and
  `regs_lut_dpi` set their own value, and `dpi_underflow` and `dpi_audio_edge` change it
  for a check and return to it.
- `SYNC_JITTER = 1`: defines `ARV_SYNC_JITTER`, the
  simulation-only metastability model of `arv_synchronizer` (arvern-ips): a bit whose
  input changed is captured one destination edge late at random, never twice in a row, so
  a change crosses in two or three edges and the bits of a bundle may arrive on different
  edges. The draws are seeded from the run's `SEED` and the instance path (reproducible
  with `-seed`); each instance prints `ARV_SYNC_JITTER: <path>: first late capture`.

`sim_dif4_pclk_r03/r1/r22/r45` (the DPI tests), `sim_dif5_audio_r03/r1/r22/r45` (HDMI
with audio, also `dpi_audio` and `dpi_audio_edge`) and the deployed Tang builds
`sim_tang_hdmi_r*` (also `dpi_ddc`) and `sim_tang_panel_r*` (the bilinear scaler, three
banks), both with the synchronous reset, run with jitter at pclk/hclk 0.3, 1,
2.2 and 4.5 (`PCLK_HALF` 167, 49, 23, 11; 49 rather than 50 so that the
two clocks' edges drift instead of coinciding). The DBI
synchronisers (TE, scan line) run with jitter in `sim_dif3_jit` and, with the synchronous
reset, `sim_dif3_srst_jit`. To run one case by hand:
`BLNS_DEFINES="BLNS_PCLK_HALF=23 BLNS_SYNC_JITTER=1" ./run dpi_frame -rtl_config sim_dif4_pclk`.

---

## 6. Coverage runs

`./run_all -cov` and `./run <test> -cov` collect Verilator line, branch and toggle
coverage under `run/cov/`, with an HTML report `coverage.html`. `-j N` sets the number of
parallel builds (the CPU count by default); `COV_DIR=<dir>` writes elsewhere, and a lock
refuses a second run into one directory. `./cov_view` lists the databases and opens one
(`./cov_view -l` lists only). Each configuration–test pair keeps its `COVERAGE HIT:`
lines in `cov/bins/` and, when it does not pass (a FAILED banner, a timeout or an
`ERROR:` line), its log in `cov/fail_logs/`.

---

## 7. GPU trace

`./run` also writes `slipstream.log`, a trace of every command, primitive and VRAM access
of the GPU ([format](slipstream_trace_format.md)); `sim/rtl_sim/bin/slipstream_summary.py`
summarises and checks it.

---

## 8. Driver host tests

`make -C sw/test` runs the driver's host unit test and `make -C sw/test -j8 lvgl` the
LVGL host test; what they check, the target builds and the board-level runs are in the
[verification guide](verification_guide.md#3-driver-host-tests).

---

## 9. LVGL benchmark bench

`bench/lvgl_bench/` runs LVGL v9.6's `lv_demo_benchmark`, unmodified, on an aRVern core
(its `performance` persona) with Belenos, under Verilator, once per Belenos persona; the results
and the conditions are in [performance.md](performance.md#2-lvgl-benchmark).

```
bench/lvgl_bench/
├── verilog/    tb_lvgl_bench.v (core, Belenos, zero-wait memories, counters, console,
│               the DPI panel model), lb_ahb_mem.v, submit.f (the core from ../arvern)
├── sw/         main.c (display, lockstep clock, per-frame measurement), lv_conf.h (the
│               deviations from LVGL's defaults), startup.S, link.ld, Makefile (fetches
│               LVGL 9.6.0, SHA-256 checked, into lvgl_src/), coremark/ (CoreMark port)
├── bin/        lvgl_bench.py (build, run, reduce), lvgl_bench_tables.py (the tables)
├── results/    per-scene results of each persona and resolution (tracked)
└── run/        builds, models and logs (git-ignored)
```

```bash
cd bench/lvgl_bench
python3 bin/lvgl_bench.py run --res 480x272 -j 3        # every persona, 3 simulations at once
python3 bin/lvgl_bench.py run --res 800x480 --persona light,ultra
python3 bin/lvgl_bench.py coremark                       # a CoreMark check of the core (run/coremark/, not published)
python3 bin/lvgl_bench.py tables --update                # the tables of doc/performance.md
```

`run` builds each persona's firmware (its platform header is generated from
`rtl_configs.PERSONAS`), then its Verilator model (`BLNS_<P>` defines, the DPI driver,
`VRAM_WORDS` = W × H), and simulates in `run/<W>x<H>_<persona>/`. That directory holds
`sim.log`, `panel_0.ppm` (the panel's last frame) and, with `--dump n`, `frame_<n>.ppm`
(each scene's n-th frame, read from the VRAM). A run passes with the PASSED banner, no
`ERROR` line and no GPU recovery; its log is then reduced to
`results/<W>x<H>/<persona>.csv`.

Options:

- `--flush cpu`: the CPU flush instead of DIRECT;
- `--tick real`: LVGL's clock in real time at 111 MHz instead of the lockstep clock, with
  LVGL's own summary at the end;
- `--limit-ms`: a simulated-time limit;
- `--tag`: a suffix for the run name;
- `--approx A`: the draw unit's `cfg.approx`. The default, 6 (GRAD \| TRANSFORM), enables
  the gradients and the rotated or scaled images on the personas that can draw them; 0
  keeps only the draws the GPU makes as LVGL does. Blending is exact in every mode, and
  the `LB CFG` line of the log states the mode;
- `--profile`: the model counts the CPU's cycles per code word and dumps them per scene
  (`results/<W>x<H>/<persona>_profile.csv`, cycles per function and scene).

`frames` compares the frames each GPU persona dumped (`--dump`) with `light`'s and
reports, per scene, the pixels that differ and the largest difference per RGB565 field
(`results/<W>x<H>/frames.csv`). A run takes 30 to 35 minutes at 480 × 272 and 55 to 75
minutes at 800 × 480 (1.0 to 1.6 M cycles per second, three at once).

---

## See Also

- [verification_guide.md](verification_guide.md) — the bench, the tests, coverage, formal proofs, lint and documentation checks
- [slipstream_trace_format.md](slipstream_trace_format.md) — the GPU trace format and the CPU + GPU profiler
- [synthesis_guide.md](synthesis_guide.md) — the synthesis flow on the same configurations
- [performance.md](performance.md) — the LVGL benchmark results and the GPU's cycles per pixel
- [lint/vc_static/README.md](../lint/vc_static/README.md) — the VC Static sign-off lint flow
