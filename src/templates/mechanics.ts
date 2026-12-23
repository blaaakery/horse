// The mechanics formula sheet.
import { doc, formulas, h1, h2, p, sym, table } from "./blocks";
import type { Template } from "./types";

const R = String.raw;

export const mechanics: Template = {
  id: "mechanics",
  name: "Mechanics formula sheet",
  description: "Motion, forces, energy, momentum, rotation, oscillation.",
  symbols: [
    sym("g", "g", "standard gravity", 9.80665, "m/s^2"),
    sym("G", "G", "gravitational constant", 6.6743e-11, "N m^2/kg^2"),
  ],
  content: doc(
    h1("Mechanics formula sheet"),
    h2("Motion with constant acceleration"),
    formulas(
      ["Velocity", R`v=v_0+at`],
      ["Position", R`x=x_0+v_0t+\frac{1}{2}at^2`],
      ["No time", R`v^2=v_0^2+2a\left(x-x_0\right)`],
      ["Average velocity", R`x-x_0=\frac{v_0+v}{2}t`],
      ["Projectile, across", R`x=v_0\cos\theta\,t`],
      [R`Projectile, up ($g$ points down)`, R`y=v_0\sin\theta\,t-\frac{1}{2}gt^2`],
      ["Range on level ground, no air", R`R=\frac{v_0^2\sin2\theta}{g}`],
    ),
    h2("Forces and circles"),
    formulas(
      ["Newton's second law", R`\sum F=ma`],
      ["Kinetic and static friction", R`f_k=\mu_kN,\quad f_s\le\mu_sN`],
      ["Spring", R`F=-kx`],
      ["Gravity", R`F=\frac{Gm_1m_2}{r^2}`],
      ["Centripetal acceleration", R`a_c=\frac{v^2}{r}=\omega^2r`],
      ["Speed on a circle", R`v=\omega r`],
    ),
    h2("Work and energy"),
    formulas(
      ["Work by a constant force", R`W=Fd\cos\theta`],
      ["Work by a changing force", R`W=\int_{x_1}^{x_2}F\,dx`],
      ["Kinetic energy and the work theorem", R`K=\frac{1}{2}mv^2,\quad W_{net}=\Delta K`],
      ["Gravity near the ground", R`U=mgh`],
      ["Gravity, far from the ground", R`U=-\frac{Gm_1m_2}{r}`],
      ["Spring", R`U=\frac{1}{2}kx^2`],
      ["Power", R`P=\frac{dW}{dt}=Fv\cos\theta`],
    ),
    h2("Momentum"),
    formulas(
      ["Momentum", R`p=mv`],
      ["Impulse", R`J=\int F\,dt=\Delta p`],
      ["Collision with no outside force", R`m_1v_1+m_2v_2=m_1v_1'+m_2v_2'`],
      ["Center of mass", R`x_{cm}=\frac{m_1x_1+m_2x_2}{m_1+m_2}`],
    ),
    h2("Rotation"),
    formulas(
      ["Angular motion, constant angular acceleration", R`\omega=\omega_0+\alpha t`],
      ["Angle", R`\theta=\theta_0+\omega_0t+\frac{1}{2}\alpha t^2`],
      ["No time", R`\omega^2=\omega_0^2+2\alpha\left(\theta-\theta_0\right)`],
      ["Torque", R`\tau=rF\sin\theta`],
      ["Second law for rotation", R`\sum\tau=I\alpha`],
      ["Kinetic energy of rotation", R`K=\frac{1}{2}I\omega^2`],
      ["Angular momentum", R`L=I\omega,\quad L=mvr\sin\theta`],
      ["Torque changes it", R`\tau=\frac{dL}{dt}`],
      ["Parallel axis", R`I=I_{cm}+Md^2`],
    ),
    table(
      ["Shape (axis through the center unless said)", "Moment of inertia"],
      [
        ["Point mass at radius r", "$mr^2$"],
        ["Thin hoop", "$MR^2$"],
        ["Solid disk or cylinder", R`$\frac{1}{2}MR^2$`],
        ["Solid sphere", R`$\frac{2}{5}MR^2$`],
        ["Thin hollow sphere", R`$\frac{2}{3}MR^2$`],
        ["Thin rod, about its center", R`$\frac{1}{12}ML^2$`],
        ["Thin rod, about one end", R`$\frac{1}{3}ML^2$`],
      ],
      [390, 234],
    ),
    h2("Oscillation"),
    formulas(
      ["Simple harmonic motion", R`x=A\cos\left(\omega t+\phi\right)`],
      ["Mass on a spring", R`T=2\pi\sqrt{\frac{m}{k}}`],
      ["Pendulum, small swings", R`T=2\pi\sqrt{\frac{L}{g}}`],
      ["Frequency", R`f=\frac{1}{T}=\frac{\omega}{2\pi}`],
    ),
    p(),
  ),
};
