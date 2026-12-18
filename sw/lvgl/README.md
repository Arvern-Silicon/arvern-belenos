<p align="center">
  <img src="../../doc/img/aRVern_light.png" alt="aRVern" width="180">
</p>

# Belenos LVGL driver

*`lv_belenos.c`, an LVGL v9 display driver for Belenos at 16 bpp, with an optional GPU
draw unit, built on the [driver library](https://arvern-silicon.com/docs/belenos/sw/).*

The guide is [doc/lvgl_guide.md](https://arvern-silicon.com/docs/belenos/lvgl_guide/).

---

## Layout

```
sw/lvgl/
├── lv_belenos.h          the API: lv_belenos_config_t, lv_belenos_create, lv_belenos_flush_cb,
│                         the extensions' options (LV_BELENOS_USE_*) and lv_belenos_drop_images
└── lv_belenos.c          the display (CPU, GPU or DIRECT flush) and the GPU draw unit
```

LVGL itself is not bundled; the host test is `sw/test/test_lvgl.c` with its
`sw/test/lvgl/lv_conf.h`. From the repository root, `make -C sw/test -j8 lvgl` runs it
(it fetches LVGL v9.6.0 on first use).

---

## Using it

- **Set-up**: set Belenos up first with the driver library (`blns_init`, 16 bpp, size,
  frame pointer, the display's bring-up), then call `lv_init` and `lv_belenos_create`
  ([overview](https://arvern-silicon.com/docs/belenos/lvgl_guide/#1-overview)).
- **Build**: `lv_belenos.c` with LVGL v9 and its `lv_conf.h`, LVGL's root directory on the
  include path ([build](https://arvern-silicon.com/docs/belenos/lvgl_guide/#7-build)).
- **Blending**: on a GPU built with blending, opacities and RGB565A8 images are drawn
  exactly as LVGL draws them, and so are labels and ARGB8888 images when the VRAM pool
  (below) is enabled.
- **Extensions**: three build options, off by default: rounded shapes, a VRAM pool
  (staged images, glyphs, layers), and the GPU's gradients and rotated or scaled images,
  which are approximate and also need `cfg.approx` at run time ([extensions](https://arvern-silicon.com/docs/belenos/lvgl_guide/#42-extensions)).
- **Reference**: `lv_belenos.h` documents the driver in full; the reference integration
  is the arvern-soc `lvgl_demo` (Tang Console).
