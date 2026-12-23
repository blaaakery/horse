// The Earth science / Dynamic Planet formula sheet. Only standard formulas.
import { bullets, doc, formulas, h1, h2, p, sym, table } from "./blocks";
import type { Template } from "./types";

const R = String.raw;

export const earthScience: Template = {
  id: "earth",
  name: "Earth science formula sheet",
  description: "Dynamic Planet: maps, quakes, water, waves and dating.",
  symbols: [
    sym("g", "g", "standard gravity", 9.80665, "m/s^2"),
    sym("Omega", R`\Omega`, "Earth's rotation rate", 7.2921e-5, "rad/s"),
  ],
  content: doc(
    h1("Earth science formula sheet"),
    h2("Maps and rates"),
    formulas(
      ["Density", R`\rho=\frac{m}{V}`],
      ["Gradient of a slope or stream", R`\text{gradient}=\frac{\Delta h}{\Delta x}`],
      ["Vertical exaggeration of a profile (scales as fractions)", R`VE=\frac{\text{vertical scale}}{\text{horizontal scale}}`],
      ["Plate speed from a dated marker (1 km/Myr = 1 mm/yr)", R`v=\frac{\text{distance}}{\text{age}}`],
    ),
    h2("Earthquakes"),
    formulas(
      [R`Distance from the S − P delay $\Delta t$ (constant speeds)`, R`d=\frac{\Delta t}{\frac{1}{v_S}-\frac{1}{v_P}}`],
      [R`Seismic moment: rigidity, fault area, slip`, R`M_0=\mu AD`],
      [R`Moment magnitude, $M_0$ in N m`, R`M_w=\frac{2}{3}\left(\log_{10}M_0-9.1\right)`],
      ["Energy ratio between two magnitudes (about 32 times per step)", R`\frac{E_2}{E_1}=10^{1.5\left(M_2-M_1\right)}`],
      ["Amplitude ratio, same distance (10 times per step)", R`\frac{A_2}{A_1}=10^{M_2-M_1}`],
    ),
    h2("Rivers and groundwater"),
    formulas(
      ["Discharge: area times speed", R`Q=Av`],
      ["Porosity", R`n=\frac{V_{void}}{V_{total}}`],
      [R`Darcy's law: flow through a cross-section $A$`, R`Q=KA\frac{\Delta h}{L}`],
      ["Groundwater (seepage) speed", R`v=\frac{K}{n}\frac{\Delta h}{L}`],
      [R`Flood recurrence, $n$ years of record, rank $m$`, R`T=\frac{n+1}{m}`],
      ["Chance of that flood in any one year", R`P=\frac{1}{T}`],
    ),
    h2("Ocean waves"),
    formulas(
      ["Wave speed, any wave", R`c=\frac{L}{T}`],
      [R`Deep water (depth over $L/2$): speed`, R`c=\frac{gT}{2\pi}`],
      ["Deep water: wavelength", R`L=\frac{gT^2}{2\pi}`],
      [R`Shallow water (depth under $L/20$), tsunamis too`, R`c=\sqrt{gd}`],
      [R`A wave breaks when about`, R`\frac{H}{L}>\frac{1}{7}`],
    ),
    h2("Pressure, spin and ice"),
    formulas(
      ["Pressure from depth of water or rock", R`P=\rho gh`],
      [R`Coriolis parameter at latitude $\phi$`, R`f=2\Omega\sin\phi`],
      [R`Airy isostasy: root under a mountain of height $h$`, R`r=\frac{\rho_c}{\rho_m-\rho_c}h`],
      ["Glacier mass balance", R`b=\text{accumulation}-\text{ablation}`],
    ),
    h2("Radiometric dating"),
    formulas(
      ["Parent left after time t", R`N=N_0\left(\frac{1}{2}\right)^{\frac{t}{t_{1/2}}}`],
      [R`Age from daughter $D$ and parent $P$ (no daughter at the start, one decay path)`, R`t=\frac{t_{1/2}}{\ln2}\ln\left(1+\frac{D}{P}\right)`],
    ),
    table(
      ["Parent to daughter", "Half-life"],
      [
        ["Carbon-14 to nitrogen-14", "5730 years"],
        ["Uranium-235 to lead-207", "704 million years"],
        ["Potassium-40 to argon-40 and calcium-40", "1.25 billion years"],
        ["Uranium-238 to lead-206", "4.47 billion years"],
        ["Rubidium-87 to strontium-87", "about 49 billion years"],
      ],
      [360, 264],
    ),
    bullets("Potassium-40 has two decay paths, so the age formula above does not work for K–Ar as written."),
    p(),
  ),
};
