<p align="center">
  <img src="../doc/img/aRVern_light.png" alt="aRVern" width="180">
</p>

# Belenos driver library

*Bare-metal C driver for the Belenos graphics controller: register definitions, a small
API for the controller, the GPU and the built-in display drivers, and panel
drivers.*

The guide to the library is [doc/driver_guide.md](https://arvern-silicon.com/docs/belenos/driver_guide/); the
registers behind each call are in [doc/programming_model.md](https://arvern-silicon.com/docs/belenos/programming_model/),
[doc/register_map.md](https://arvern-silicon.com/docs/belenos/register_map/) and [doc/gpu_commands.md](https://arvern-silicon.com/docs/belenos/gpu_commands/).

---

## Layout

```
sw/
├── include/
│   ├── belenos_regs.h    register map: BLNS_TypeDef overlay, BLNS_<REG>_<FIELD>_Pos/_Msk
│   ├── belenos_hw.h      compile-time platform features (BLNS_HW_*, BLNS_HAS)
│   ├── belenos.h         the API
│   └── persona/          platform headers of the personas (blns_<persona>.h)
├── src/
│   ├── belenos.c         init and build detection, mode, size, orientation, frame
│   │                     pointers, refresh, page flip, LUT, interrupts, debug freeze
│   ├── blns_gpu.c        GPU: drawing, x/y and effects, lists, fences, errors
│   ├── blns_dbi.c        built-in MIPI-DBI transport: bus, power and reset pins,
│   │                     commands, full-screen fill, scanline / TE sync
│   ├── blns_dpi.c        built-in MIPI-DPI driver: panel timing presets, image
│   │                     size, position and scaling, picture policy, border, test
│   │                     bars, detect, HDMI mode (InfoFrames, audio, packets)
│   ├── blns_ddc.c        HDMI DDC: the I2C controller in software, the EDID read and
│   │                     parser
│   ├── blns_hotplug.c    HDMI hot-plug machine (blns_dpi_hotplug_init / _poll)
│   └── blns_priv.h       internals shared by the files above (not the API)
├── panel/
│   └── ili9341.c / .h    ILI9341 panel driver (e.g. the Terasic LT24)
├── lvgl/
│   └── lv_belenos.c / .h LVGL v9 display driver at 16 bpp: CPU, GPU or DIRECT
│                         flush, and a GPU draw unit (LVGL itself is not bundled)
└── test/
    ├── test_driver.c     host unit test against a register / VRAM / GPU model
    ├── test_lvgl.c       host test of lv_belenos.c with LVGL v9.6 (make lvgl)
    ├── blns_model_impl.h the model (one copy per test program)
    ├── blns_model.h      routes the GPU_CMD stores to the model
    ├── check_mix5.c      host check of the GPU's MIX5 blend rule against LVGL's
    ├── check_bilinear.c  host check of the bounds of the GPU's bilinear kernel
    ├── plat_all.h        platform header of the test_driver_all build (every feature)
    ├── plat_essential.h  platform header of the test_driver_essential build
    ├── lvgl/lv_conf.h    LVGL's configuration of test_lvgl.c
    └── Makefile          make -C sw/test
```

| Layer | Files | Use it for |
|---|---|---|
| Registers | `belenos_regs.h` | direct register access; every other layer is built on it |
| Controller | `belenos.h`, `src/*.c` | everything Belenos does, independent of the panel |
| Panel | `panel/*.c` | the start-up sequence and window commands of one panel type, on top of the DBI transport (a DPI panel needs none: its timing is a `blns_dpi_timing_t`) |
| LVGL | `lvgl/lv_belenos.c` | an LVGL v9 display on Belenos at 16 bpp: see [lvgl/README.md](https://arvern-silicon.com/docs/belenos/sw_lvgl/) |

---

## Using it

- **Build**: add `src/belenos.c` and `src/blns_gpu.c`, the files of the build's display
  driver and the two include directories `include/` and `panel/` to the application
  ([build](https://arvern-silicon.com/docs/belenos/driver_guide/#1-build)). A board with a fixed configuration can
  state it in a [platform header](https://arvern-silicon.com/docs/belenos/driver_guide/#21-platform-header-optional).
- **Start**: `blns_init`, the depth, the size and the frame pointer, then the display's
  bring-up ([quick start](https://arvern-silicon.com/docs/belenos/driver_guide/#31-quick-start),
  [bring-up](https://arvern-silicon.com/docs/belenos/driver_guide/#8-bring-up)).
- **Reference**: `include/belenos.h` documents each function; the
  [API summary](https://arvern-silicon.com/docs/belenos/driver_guide/#7-api-summary) lists them by area.
- **Tests**: `make -C sw/test` (host unit test) and `make -C sw/test -j8 lvgl` (LVGL host
  test) ([driver host tests](https://arvern-silicon.com/docs/belenos/verification_guide/#3-driver-host-tests)).
