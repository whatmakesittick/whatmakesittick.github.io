<a href="https://whatmakesittick.github.io/ge9x-turbofan/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/readme/hero-dark.webp">
    <source media="(prefers-color-scheme: light)" srcset=".github/readme/hero-light.webp">
    <img src=".github/readme/hero-light.webp" alt="A see-through turbofan engine comes apart and goes back together, and each stage turns solid brass in turn">
  </picture>
</a>

# What makes it tick

Interactive 3D explainers of how things work. Each one takes a machine or a natural
phenomenon apart, slows it down and lets you turn it around while the text walks
through how it works. In eight languages.

- Site: https://whatmakesittick.github.io/
- Videos: https://www.youtube.com/channel/UCw0mqT2_sOmD1HWM4qbrapA

## Develop

```sh
nvm use
npm ci
npm run dev
```

Then open http://localhost:5173/. Before a pull request, run `npm run lint`,
`npm test` and `npm run build`.

[ARCHITECTURE.md](ARCHITECTURE.md) explains how the site and the explainers are built.
