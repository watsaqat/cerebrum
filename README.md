# CEREBRUM — Interactive Multi-Scale 3D Human Brain Atlas

An educational, MRI-derived 3D human brain atlas built with React, TypeScript, Vite, and Three.js. Explore four seamless spatial scales — from the whole brain (**18 cm**) down to a molecular tripartite chemical synapse (**500 nm**).

**Live Demo:** https://watsaqat.github.io/cerebrum/

## Four Interactive Scales

1. **Whole Brain (`18 cm`)** — Real FreeSurfer `fsaverage`/`fsaverage6` cortical surfaces (Desikan–Killiany 34 regions per hemisphere) and 19 Taubin-smoothed `aseg.mgz` subcortical structures, cerebellar folia, CSF ventricles, fornix/hypothalamus/pituitary/pineal landmarks, ~900 DTI white matter tract streamlines, and Circle of Willis vasculature.
   - Render modes: *Bioluminescent Glass*, *Realistic In Vivo*, *Desikan–Killiany Parcellation*, *Connectome Glow*
   - Overlays: *Homunculus*, *Myelin Density*, *Metabolic FDG-PET*
   - Tools: Cortical unfolding (`Pial ↔ Inflated`), hemisphere explode, 3-axis dissection clipping, 7 pathway simulations with live 4-channel EEG
2. **Cortical Column (`2.4 mm`)** — Six-layer neocortical minicolumn with ~180 instanced pyramidal cells, spiny stellates, GABAergic interneurons, astrocytes, micro-capillary red blood cells, oligodendrocytes, and live laminar microcircuit flow.
3. **Single Pyramidal Neuron (`200 µm`)** — Layer V pyramidal cell with translucent glass soma (nucleus, nucleolus, Nissl ER ribbons, mitochondria), 280+ clickable dendritic spines, oligodendrocyte-wrapped myelin sheaths, Nodes of Ranvier, real-time RK2 **Hodgkin–Huxley ODE simulation**, saltatory conduction (`80 m/s`), and demyelination/MS mode (`4 m/s`).
4. **Molecular Tripartite Synapse (`500 nm`)** — Presynaptic bouton with docked vesicles, SNARE complexes, voltage-gated Ca²⁺ channels, 320 neurotransmitter spheres, astrocyte reuptake endfoot, AMPA/NMDA/GABAₐ receptor rosettes, 6-stage cascade, and **Hebbian LTP** (NMDA Mg²⁺ block ejection + reserve AMPA insertion).

## Controls & Shortcuts

- **`1`–`4`** — Jump between scales
- **Scroll deep inward/outward** — Dive smoothly into or out of the next scale
- **`Cmd/Ctrl+K`** — Search 91 anatomical structures
- **`Space`** — Fire EPSP / synapse pulse at Neuron or Synapse scale
- **`R`** — Reset camera view
- **`H`** — Toggle Cinema Mode

## Local Development

```bash
npm install
npm run dev
```

To build and preview the production bundle:

```bash
npm run build
npm run preview
```

## MRI Data Pipeline

Pre-built binary mesh assets live in `public/assets/brain/` (`manifest.json`, `cortex_lh.bin`, `cortex_rh.bin`, `subcortical.bin`) and were generated from FreeSurfer `fsaverage`/`fsaverage6` templates via `scripts/build_brain_assets.py`.
