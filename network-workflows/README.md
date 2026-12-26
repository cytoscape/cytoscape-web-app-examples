# Network Workflows — Real-World Cytoscape Web App Examples

Higher-level workflow examples that go beyond the per-API demos in
`hello-world`. Useful when you want to see how multiple APIs and host
events combine into a single user-facing feature.

These are examples to read. To build an app of your own, see
[Build an App with a Coding Agent](../guides/build-with-an-agent.md).

| Field | Value |
|---|---|
| Federation name | `networkWorkflows` |
| Dev server port | `7001` (7000 is macOS's AirPlay Receiver) |
| Entry point (local dev) | `networkWorkflows@http://localhost:7001/remoteEntry.js` |

---

## What it demonstrates

1. **Create Example Network** — an apps-menu item that builds a sample
   network in-memory using `networkApi.createNetworkFromEdgeList()`.
2. **Create Network from CX2** — an apps-menu item that fetches a remote
   CX2 file and imports it via `networkApi.createNetworkFromCx2()`.
3. **Jupyter Link** — a right-panel that listens for `postMessage`
   payloads from a sibling Jupyter Lab tab and ingests CX2 documents
   pushed from Python notebooks.

---

## Project structure

```
network-workflows/
├── src/
│   ├── index.ts                          ← exposed as ./AppConfig; re-exports the app config
│   ├── NetworkWorkflowsApp.tsx           ← app config + resource declarations
│   ├── menuActions.ts                    ← apps-menu actions: build a sample network, import remote CX2
│   └── components/
│       └── JupyterConnectorPanel.tsx     ← right-panel: receive CX2 via postMessage
├── vite.config.ts                        ← Module Federation config
├── tsconfig.json
└── package.json
```

---

## Running locally

```bash
# Terminal 1 — start the host with the local app registry
cd ../cytoscape-web
npm install
npm run dev                 # → http://localhost:5500

# Terminal 2 — start this plugin, from the root of this repository
npm install
npm run build:sdk            # once
npm run dev:network-workflows   # → http://localhost:7001
```

Open `http://localhost:5500`. Cytoscape Web 1.1.1 and later turn
**Network Workflow Examples** on by themselves. On 1.1.0, or if you turned it
off earlier in this workspace, enable it under **Apps → Manage Apps...**. The
two menu items appear under the **Apps** dropdown; the **Jupyter Link** tab
appears in the right-side panel.

> The host's dev server serves `src/assets/apps.local.json` as its app catalog,
> and that file already lists this app at `localhost:7001`.

---

## APIs used

| API            | Methods                                                           |
|----------------|-------------------------------------------------------------------|
| **NetworkApi** | `createNetworkFromEdgeList`, `createNetworkFromCx2`              |
| **EventBus**   | `network:created`, `network:switched`                             |
| **Window**     | `window.postMessage` listener for Jupyter integration             |

---

## Jupyter Lab integration

The `JupyterConnectorPanel` listens for `message` events on the
top-level `window`. A Jupyter notebook running in a sibling tab can
post a CX2 payload like:

```python
from IPython.display import Javascript

js = """
window.opener && window.opener.postMessage(
  { type: 'cyweb:create-network', payload: %s },
  'http://localhost:5500'
)
""" % cx2_json
display(Javascript(js))
```

The panel validates the payload shape, then calls
`networkApi.createNetworkFromCx2()` to import it into the workspace.

See `src/components/JupyterConnectorPanel.tsx` for the full handler
contract and origin-allowlist logic.

---

## Further reading

- [hello-world/](../hello-world/) — per-API reference with 13 self-contained examples
- [project-template/](../project-template/) — the app that the scaffolder's templates
  are made from
- [guides/](../guides/) — App Developer Guide
