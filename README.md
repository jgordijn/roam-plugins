# Pi Roam plugins

Personal plugins for independent Pi Roam servers. Each plugin lives in `plugins/<name>/` with its own `plugin.json`; the root `package.json` registers `plugins/*` with Chord.

- [Receptenboek](plugins/receptenboek/README.md): a Dutch family cookbook app with recipe search, portion scaling and cooking logs.
- [Kia EV6](plugins/kia-trips/README.md): monthly mileage and trip classification in the Coding sidebar.
- [Secure Input](plugins/secure-input/README.md): inline HTTPS authentication with optional Pi Vault storage.

## Install on another server

Follow the setup instructions for the plugins you want to use. The **Roam server**, not just a connected worker, needs access to GitHub. No GitHub token is required for a public repository.

In **Plugins → Add plugin** enter `git:github.com/jgordijn/roam-plugins@main` or run:

```sh
pi-roam plugin install git:github.com/jgordijn/roam-plugins@main
```

Use the Plugins page to check for updates and enable or disable individual plugins. Do not install two copies of the same plugin. Only install on trusted servers: plugin server code runs with the server's privileges.

If the server cannot reach GitHub directly, clone the repository yourself and add the absolute path of the **repository root** as a folder source. Keep that checkout in place; update with `git pull --ff-only` and **Apply**.

## Development

Node 26.15.1 or later, Pi Roam 1.12.0. Run `npm ci --ignore-scripts`, `npm run check` and `npm test` at the repository root. Add new plugins as sibling directories of `plugins/kia-trips`, each with a unique plugin name, manifest, README, facets and tests. Keep hostnames, tokens and machine-specific settings out of Git.

## License

[MIT](LICENSE)
