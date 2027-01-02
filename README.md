<p align="center">
  <a href="https://whatmakesittick.github.io/ge9x-turbofan/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset=".github/readme/hero-dark.webp">
      <source media="(prefers-color-scheme: light)" srcset=".github/readme/hero-light.webp">
      <img src=".github/readme/hero-light.webp" alt="A see-through turbofan engine comes apart and goes back together, and each stage turns solid brass in turn">
    </picture>
  </a>
</p>

<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/readme/title-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset=".github/readme/title-light.svg">
    <img src=".github/readme/title-light.svg" width="400" alt="What makes it tick">
  </picture>
</h1>

<p align="center">
  Interactive 3D explainers of how things work, in eight languages.<br>
  Take a machine or a natural phenomenon apart, slow it down and turn it around as you read.
</p>

<p align="center">
  <a href="https://whatmakesittick.github.io/"><b>Open the site</b></a>
  &nbsp;·&nbsp;
  <a href="https://www.youtube.com/channel/UCw0mqT2_sOmD1HWM4qbrapA"><b>Watch the videos</b></a>
</p>

<p align="center">
  <a href="https://whatmakesittick.github.io/mechanical-watch/"><img src="explainers/mechanical-watch/public/cover.webp" width="32%" alt="Mechanical watch"></a>
  <a href="https://whatmakesittick.github.io/heart/"><img src="explainers/heart/public/cover.webp" width="32%" alt="Heart"></a>
  <a href="https://whatmakesittick.github.io/volcano/"><img src="explainers/volcano/public/cover.webp" width="32%" alt="Volcano"></a>
  <a href="https://whatmakesittick.github.io/space-station/"><img src="explainers/space-station/public/cover.webp" width="32%" alt="Space station"></a>
  <a href="https://whatmakesittick.github.io/fusion-reactor/"><img src="explainers/fusion-reactor/public/cover.webp" width="32%" alt="Fusion reactor"></a>
  <a href="https://whatmakesittick.github.io/northern-lights/"><img src="explainers/northern-lights/public/cover.webp" width="32%" alt="Northern lights"></a>
</p>

## Develop

```sh
nvm use
npm ci
npm run dev
```

Then open http://localhost:5173/.

Before a pull request, run `npm run lint`, `npm test` and `npm run build`.

[ARCHITECTURE.md](ARCHITECTURE.md) explains how the site and the explainers are built.
