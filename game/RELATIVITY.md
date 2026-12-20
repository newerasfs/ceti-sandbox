# Ceti Sandbox · Black holes and supernovae

Оба типа чёрных дыр встречаются в случайных системах. Для ручного добавления откройте **Создать → Звезда** и выберите **Чёрная дыра** или **Стабильная чёрная дыра**. The mass slider is logarithmic in solar masses. The primary button adds a body. **Заменить выбранное тело** applies the configured mass to the selection. The body card also has two quick presets under **Заменить**.

## 1. Diagnosis of 386283.jpg and the remnant artifacts

**White disc.** The original atmospheric pass took the most massive star's radius as its apparent photosphere. A black hole's zero temperature fell through to the 5,800 K default. AF2 then added a solar disc after the lens had already written the shadow. Its derivative-based minimum width could keep a disc visible even with a zero radius. The new pass chooses the dominant source by local flux, leaves the photosphere to the depth-tested stellar mesh, and attenuates the forward scattering lobe over a resolved shadow. Glare switches off as the lens resolves.

**Light through foreground objects.** Glare previously bypassed depth testing and kept fading after an eclipse began. Project each ghost at the source depth. Use analytic overlap for planets and trace the direction to the source against local terrain heights on the ground. Apply decreases in transmission immediately. The terrain trace uses discrete samples, so very narrow ridges can still be missed.

**Surface distortion.** The original bent ray sampled a copy of the framebuffer. Pixels from projected local objects could therefore appear in the gas and sky. The new lens can address only galactic radiance and the star catalogue. It depth-tests against foreground geometry. The native atmospheric and terrain projections stay unchanged. No stencil buffer or scene-color readback is needed.

**Reproduction.** A synthetic Mars ground view uses a fixed camera, a 12-solar-mass hole at eleven visual shadow radii, and the same terrain seed on both builds. At pixel (320, 170) in the 640 × 360 capture, RGB changed from (211, 210, 204) to (14, 16, 21). This fixture approximates the reported view. The original save and exact camera pose were unavailable.

**Flicker and pause.** The original event advanced by capped wall seconds while the shell shader used the global elapsed clock. The retained shell kept animating after the event. Collapse also changed colors by a fixed fraction per frame, and the event and camera both controlled bloom. The old limb calculation admitted a negative base for a fractional power when the normal dot product rounded above one. Jet projection also had a division by eye depth. Those numerical risks are visible in source. No failing GPU trace establishes which one caused the reported strobe. The previous shell already disabled frustum culling. A culling loop was never established.

## 2. Relativistic rendering

The renderer keeps the original planar Schwarzschild orbit solver in js/stars.js. It integrates u″ = 1.5u² − u for u = Rs/r, with separate sampling on either side of the critical impact parameter 3√3/2. Integration steps, angular interpolation, radial coordinates and sweep have explicit bounds. The table stores the annulus entry and exit, reciprocal radius and escape deflection. The three quality settings use up to 2,048 impact parameters and 160 radial samples per curve.

The new single-pass transport in js/star-shaders.js reconstructs the observer ray in camera space. It corrects the apparent impact parameter for observer distance and approximates the inbound phase with the viewing angle. It clips the inbound and outbound branches to a finite disk slab from 3 to 14.5 Schwarzschild radii. Each branch accumulates emission against remaining transmission using bounded optical depths. Shearing noise varies through the disk thickness. Circular-orbit redshift and Doppler beaming affect hue and intensity. Only escaped rays see the sky and far branch. Captured rays still collect the near disk. Masking the entire captured ray used to erase the equatorial foreground band. The ring is attenuated by the transmission of that band. Reduced wide-angle bloom keeps the rest of the shadow dark. Eight directions on two disk radii approximate spatially extended diffuse lighting for nearby terrain and planet surfaces. The total thermal flux is unchanged. The lens adds a pixel-filtered critical curve, soft-limits HDR radiance, and lets the existing bloom and film curve finish the image. This is a real-time Schwarzschild approximation with approximate disk transport. It omits Kerr frame dragging and spectral radiation transport.

The Stable presets use gameplay scales. The displayed shadow is exaggerated independently of the physical Schwarzschild radius listed in the card.

| Parameter | Default rule |
|---|---|
| Random occurrence | Вес stable равен 2 из 100. Для hole вес также 2 из 100. |
| Mass and temperate reference | 12 solar masses by default. Reference distance D = 0.16 × (M/12)^(1/3) AU |
| Thermal irradiance | Luminosity D² in solar units. At r AU the normalized flux is D²/r². Base equilibrium is 255 × flux^(1/4) K plus the existing atmosphere model. |
| Visual and dynamical clearance | Shadow radius D/11. Periapsis clears 1.24 times the outer disk, 1.55 times the stellar Roche radius and the body clearance floor. Adjacent planets have at least nine mutual Hill radii between apsides. |
| Wet worlds | Общий алгоритм отбора умеренных орбит и магнитной защиты. |
| Moon bounds | Periapsis exceeds three giant radii and 1.16 times the fluid Roche limit. Apoapsis stays within 40% of the giant's Hill radius at periapsis. |
| Radiation | Stable sources use 0.16 times thermal flux in the dose model, ordinary holes 1.8 times. Column density attenuates radiation. An intrinsic field and a host field fading between 2.5 and 8 planet radii reduce charged-particle exposure. Dose over 0.015 drives erosion. |

Результаты проверки случайных систем приведены в README.txt.

## 3. Supernova timeline and synchronization contract

The former 126-day sequence took 18 seconds at seven days per second. The revised sequence spans 42 days at that rate. At launch one phase unit is the minimum of 7/3 days, one third of the selected years per second converted to the same units, and twelve solver step limits. This shortens the simulated duration in slow and dense scenes. In the table, elapsed seconds assume the default rate and enough solver capacity. Higher rates can skip phases. Close encounters or a limited frame budget can prolong a sequence.

| Seconds | Action |
|---|---|
| 0–0.53 | Contract and heat the progenitor. |
| 0.53 | Hide the photosphere, turn off its illumination, and launch the breakout flash, forward and reverse shocks, filamentary gas, polar jets and seeded ballistic streaks. Apply each body's shock response once. |
| 1.10 | Retire the progenitor. White dwarfs and stars below 8 solar masses disperse. Stars from 8 to below 25 leave a pulsar. At 25 or more the result is a standard black hole. These thresholds are sandbox presets. |
| 1.10–2.50 | Fade in the remnant and restore the pulsar beat while the plasma cools. |
| 2.50–6.00 | Fade the ejecta and release their GPU resources. The remnant remains in the simulation. |

The solver calls novaStep after each accepted kick–drift–kick step, with a maximum step of one eighth of a phase unit. Each shock ends its integration block before indices change. Analytic ray bounds and a fixed count of volume samples keep the same geometry visible inside and outside the blast. Event age controls noise, streaks, opacity, bloom, and the camera pullback. Zooming or changing the followed body cancels automatic framing. A zero rate advances neither the event nor the exposure history.

The previous remnant kept a constant pulse amplitude and the general pulsar clock followed orbital warp. Normal playback now uses an active-time clock with a 13.2 rad/s pulse and 4.4 rad/s spin. During the event that clock advances exclusively from completed simulation time. Pause freezes both clocks. Changing the view during pause still changes the image.

The visual shock and debris are stylized. The remnant inherits position and velocity at collapse. Mass loss can unbind satellites. The dissipating nebula has no permanent luminous shell.

## 4. Insertion and replacement checklist

1. **Resolve the descriptor.** js/actions.js keeps the standard stellar radius controls separate from the two compact presets. The runtime entry points are compactPreset, addCompanion, make and replaceBody.
2. **Prepare the new body.** Build its mass, luminosity, materials, disk and flare before removing the old object. Exit a surface view or flight tied to the retired body. End an interrupted supernova.
3. **Transfer the family.** js/systems.js scales bound stellar orbits and relative speeds together. A promoted planet in an existing stellar system moves onto a wide companion orbit with its children. The previous planet location can be unsafe for a stellar mass. Obsolete shepherd rails are removed. A physical collapse skips the editor's orbit rescaling.
4. **Retire and register.** Remove the old scene group, trails, ring resources, collision references and gravity membership. Add the new body in the original list slot. Rebuild star membership and shadow inputs, shift packet velocities with the reference frame and invalidate thumbnails.
5. **Restore controls.** Restore focus, follow state and map selection where applicable. Refresh the mass control, disable supernova on compact remnants and close the replacement tray.

### Reproduce the checks

Use Node with Playwright available and set CHROMIUM to the local Chromium executable. Run these commands from the game directory.

```sh
DESKTOP=1 CAPTURES=out node tests/relativity.cjs
MOBILE=1 node tests/relativity.cjs
LENS=edge TYPES=Mars LAT=27.63 LON=86.93 LIGHTS=day VIEWS=ground TIER=high CAPTURES=out/edge node tests/surface.cjs
LENS=standard TYPES=Mars LAT=27.63 LON=86.93 LIGHTS=day VIEWS=ground TIER=high CAPTURES=out node tests/surface.cjs
TYPES=Mars LAT=27.63 LON=86.93 LIGHTS=day,night VIEWS=ground TIER=high node tests/surface.cjs
node tests/check.cjs
node tests/impacts.cjs
```

Tests used headless Chromium with SwiftShader and Playwright's emulated mobile viewport. They compare repeated paused canvas frames, check all remnant routes and cleanup, sample the shadow, and exercise insertion, replacement of a ringed parent, shielded systems and clock budgeting. Actual phone hardware, battery use, sustained frame rates and WebGL 1 drivers were not measured.
