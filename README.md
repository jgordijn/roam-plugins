# Pi Roam plugins

Personal plugins for independent Pi Roam servers. Each plugin lives in `plugins/<name>/` with its own `plugin.json`; the root `package.json` registers `plugins/*` with Chord.

- [Kia EV6](plugins/kia-trips/README.md): monthly mileage and trip classification in the Coding sidebar.
- [Secure Input](plugins/secure-input/README.md): inline HTTPS authentication with optional Pi Vault storage.

## Install on another server

Configure each plugin first (see its README). The **Roam server**, not just a connected worker, must be able to read this private repository. Use a trusted Git credential helper, not a token in the URL.

In **Plugins → Add plugin** enter `git:github.com/jgordijn/roam-plugins@main` or run:

```sh
pi-roam plugin install git:github.com/jgordijn/roam-plugins@main
```

Use the Plugins page to check for updates and enable or disable individual plugins. Do not install two copies of the same plugin. Only install on trusted servers: plugin server code runs with the server's privileges.

If the server does not have Git credentials, clone the repository yourself and add the absolute path of the **repository root** as a folder source. Keep that checkout in place; update with `git pull --ff-only` and **Apply**.

## Development

Node 26.15.1 or later, Pi Roam 1.12.0. Run `npm ci --ignore-scripts`, `npm run check` and `npm test` at the repository root. Add new plugins as sibling directories of `plugins/kia-trips`, each with a unique plugin name, manifest, README, facets and tests. Keep hostnames, tokens and machine-specific settings out of Git.
