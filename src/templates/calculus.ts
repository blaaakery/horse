// The calculus formula sheet (AB and BC).
import { doc, eq, formulas, h1, h2, p, table } from "./blocks";
import type { Template } from "./types";

const R = String.raw;

const pair = (of: string, is: string): [string, string] => [`$${of}$`, `$${is}$`];

export const calculus: Template = {
  id: "calculus",
  name: "Calculus formula sheet",
  description: "Limits, derivatives, integrals and series.",
  symbols: [],
  content: doc(
    h1("Calculus formula sheet"),
    h2("Limits"),
    formulas(
      ["Two to know", R`\lim_{x\to0}\frac{\sin x}{x}=1,\quad\lim_{x\to0}\frac{1-\cos x}{x}=0`],
      ["The number e", R`e=\lim_{n\to\infty}\left(1+\frac{1}{n}\right)^n`],
      [R`L'Hôpital, only for $\frac{0}{0}$ or $\frac{\infty}{\infty}$`, R`\lim_{x\to a}\frac{f(x)}{g(x)}=\lim_{x\to a}\frac{f'(x)}{g'(x)}`],
    ),
    h2("Derivatives"),
    formulas(
      ["Definition", R`f'(x)=\lim_{h\to0}\frac{f(x+h)-f(x)}{h}`],
      ["Power", R`\frac{d}{dx}x^n=nx^{n-1}`],
      ["Product", R`\left(fg\right)'=f'g+fg'`],
      ["Quotient", R`\left(\frac{f}{g}\right)'=\frac{f'g-fg'}{g^2}`],
      ["Chain", R`\frac{d}{dx}f(g(x))=f'(g(x))g'(x)`],
      ["Inverse function", R`\left(f^{-1}\right)'(x)=\frac{1}{f'(f^{-1}(x))}`],
    ),
    table(
      ["Function", "Derivative"],
      [
        pair(R`\sin x`, R`\cos x`),
        pair(R`\cos x`, R`-\sin x`),
        pair(R`\tan x`, R`\sec^2x`),
        pair(R`\cot x`, R`-\csc^2x`),
        pair(R`\sec x`, R`\sec x\tan x`),
        pair(R`\csc x`, R`-\csc x\cot x`),
        pair(R`e^x`, R`e^x`),
        pair(R`a^x`, R`a^x\ln a`),
        pair(R`\ln x`, R`\frac{1}{x}`),
        pair(R`\log_ax`, R`\frac{1}{x\ln a}`),
        pair(R`\arcsin x`, R`\frac{1}{\sqrt{1-x^2}}`),
        pair(R`\arccos x`, R`-\frac{1}{\sqrt{1-x^2}}`),
        pair(R`\arctan x`, R`\frac{1}{1+x^2}`),
      ],
      [312, 312],
    ),
    h2("Integrals"),
    table(
      ["Integral", "Result"],
      [
        pair(R`\int x^n\,dx`, R`\frac{x^{n+1}}{n+1}+C,\quad n\ne-1`),
        pair(R`\int\frac{1}{x}\,dx`, R`\ln\left|x\right|+C`),
        pair(R`\int e^x\,dx`, R`e^x+C`),
        pair(R`\int a^x\,dx`, R`\frac{a^x}{\ln a}+C`),
        pair(R`\int\sin x\,dx`, R`-\cos x+C`),
        pair(R`\int\cos x\,dx`, R`\sin x+C`),
        pair(R`\int\tan x\,dx`, R`-\ln\left|\cos x\right|+C`),
        pair(R`\int\sec^2x\,dx`, R`\tan x+C`),
        pair(R`\int\csc^2x\,dx`, R`-\cot x+C`),
        pair(R`\int\sec x\tan x\,dx`, R`\sec x+C`),
        pair(R`\int\csc x\cot x\,dx`, R`-\csc x+C`),
        pair(R`\int\frac{dx}{\sqrt{a^2-x^2}}`, R`\arcsin\frac{x}{a}+C,\quad a>0`),
        pair(R`\int\frac{dx}{a^2+x^2}`, R`\frac{1}{a}\arctan\frac{x}{a}+C`),
      ],
      [312, 312],
    ),
    formulas(
      ["Fundamental theorem", R`\int_a^bf(x)\,dx=F(b)-F(a),\quad F'=f`],
      ["With a changing top limit", R`\frac{d}{dx}\int_a^{g(x)}f(t)\,dt=f(g(x))g'(x)`],
      ["By parts", R`\int u\,dv=uv-\int v\,du`],
    ),
    h2("Using them"),
    formulas(
      ["Mean value theorem", R`f'(c)=\frac{f(b)-f(a)}{b-a}`],
      ["Average value", R`f_{avg}=\frac{1}{b-a}\int_a^bf(x)\,dx`],
      ["Area between curves (f above g)", R`A=\int_a^b\left(f(x)-g(x)\right)dx`],
      ["Washers (disks when r = 0)", R`V=\pi\int_a^b\left(R(x)^2-r(x)^2\right)dx`],
      [R`Shells about the $y$-axis ($0\le a$, $f\ge0$)`, R`V=2\pi\int_a^bxf(x)\,dx`],
      ["Arc length", R`L=\int_a^b\sqrt{1+f'(x)^2}\,dx`],
    ),
    h2("BC: curves and growth"),
    formulas(
      ["Parametric slope", R`\frac{dy}{dx}=\frac{\frac{dy}{dt}}{\frac{dx}{dt}}`],
      ["Polar area", R`A=\frac{1}{2}\int_{\alpha}^{\beta}r^2\,d\theta`],
      [R`Euler's method for $y'=f(x,y)$, step $h$`, R`y_{n+1}=y_n+hf(x_n,y_n)`],
      ["Logistic growth", R`\frac{dP}{dt}=kP\left(1-\frac{P}{M}\right)`],
      ["Its solution", R`P=\frac{M}{1+Ae^{-kt}}`],
    ),
    h2("BC: series"),
    eq(R`f(x)=\sum_{n=0}^{\infty}\frac{f^{(n)}(a)}{n!}\left(x-a\right)^n`),
    formulas(
      ["All x", R`e^x=\sum_{n=0}^{\infty}\frac{x^n}{n!}`],
      ["All x", R`\sin x=\sum_{n=0}^{\infty}\frac{(-1)^nx^{2n+1}}{(2n+1)!}`],
      ["All x", R`\cos x=\sum_{n=0}^{\infty}\frac{(-1)^nx^{2n}}{(2n)!}`],
      [R`Only $\left|x\right|<1$`, R`\frac{1}{1-x}=\sum_{n=0}^{\infty}x^n`],
      [R`Lagrange error, $M$ bounds $\left|f^{(n+1)}\right|$`, R`\left|R_n\right|\le\frac{M\left|x-a\right|^{n+1}}{(n+1)!}`],
    ),
    p(),
  ),
};
