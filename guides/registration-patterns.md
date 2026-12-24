# Resource Registration Patterns

This guide covers the three ways to register UI resources (panels, menu items)
and context menu items in a Cytoscape Web app.

---

## Decision Tree

```
What are you registering?
├── Panel or Menu Item
│   ├── Static (always shown) → Declarative `resources` on CyApp
│   └── Dynamic (conditional) → `apis.resource.registerPanel()` in mount()
└── Context Menu Item → `apis.contextMenu.addContextMenuItem()` in mount()
```

---

## 1. Declarative Registration (resources[])

**Best for:** Panels and menu items that are always present.

Declare resources directly on your `CyApp` object. The host registers them
automatically when your app loads — no `mount()` needed.

```typescript
import { lazy } from 'react'
import type { CyAppWithLifecycle } from 'cyweb/ApiTypes'

export const MyApp: CyAppWithLifecycle = {
  id: 'myApp',
  name: 'My App',

  resources: [
    {
      slot: 'right-panel',       // Where the host renders this
      id: 'MainPanel',           // Unique within this app + slot
      title: 'My App',           // Tab label
      component: lazy(() => import('./components/MainPanel')),
      order: 10,                 // Lower = further left (optional)
      requires: {
        network: true,           // Hide tab when no network is loaded
      },
    },
    {
      slot: 'apps-menu',
      id: 'ExportAction',
      label: 'Export via My App',
      tooltip: 'Download the current network as CX2',
      onClick: exportViaMyApp,   // plain function — the host renders the row
      isEnabled: (apis) => apis.workspace.getCurrentNetworkId().success,
    },
  ],
}
```

### ResourceDeclaration Fields

Most apps use two slots, and they take different shapes. A panel is a component
the host mounts; an Apps-menu entry is **plain data** the host renders as a
standard menu row. [Three more slots](#the-other-slots) follow below.

**`slot: 'right-panel'`**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | `string` | Yes | Unique ID within `(appId, slot)` |
| `component` | `React.ComponentType<any>` | Yes | Lazy-loaded component |
| `title` | `string` | No | Tab label (defaults to `id`) |
| `order` | `number` | No | Sort order (ascending, `undefined` = last) |
| `group` | `string` | No | Grouping key (future use) |
| `requires.network` | `boolean` | No | Hide when no network is loaded |
| `requires.selection` | `boolean` | No | Hide when nothing is selected |
| `errorFallback` | `React.ComponentType` | No | Custom error boundary fallback |

**`slot: 'apps-menu'`**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | `string` | Yes | Unique ID within `(appId, slot)` |
| `label` | `string` | Yes | Row text |
| `onClick` | `(apis: AppContextApis) => void \| Promise<void>` | Yes | The action; receives the app's API object |
| `tooltip` | `string` | No | Hover text |
| `icon` | `string` | No | Image URI — http(s), `data:image`, or a root-relative host asset. An SVG is painted in the row's text color; a raster image is shown as-is |
| `isEnabled` | `(apis: AppContextApis) => boolean` | No | Grey the row out when false |
| `order` / `group` / `requires` | as above | No | |

There is no `component`, `title`, `closeOnAction` or `errorFallback` on a menu
entry: the host draws every row itself, so no app can change the shared
dropdown's size, font or colors, and it closes the dropdown after `onClick`.
Passing a `component` fails registration with `APP9`.

### The other slots

| Slot | What it adds | Required fields | In `mount()` |
|------|--------------|-----------------|--------------|
| `layout-algorithm` | A layout in the **Layout** menu | `id`, `displayName`, `run(context)` | `registerLayout()` |
| `search-bar` | A search provider in the network search bar at the top of the **Workspace** tab | `id`, `name`, `onSubmit({ query })` | `registerNetworkSearchProvider()` |
| `modal-launcher` | A dialog that stays closed until your code calls `apis.resource.openModal(id)` | `id`, `component` (receives `requestClose`) | `registerModal()` |

A layout's `run` returns a position for each node it moves; the host applies them
in one step:

```typescript
resources: [
  {
    slot: 'layout-algorithm',
    id: 'row',
    displayName: 'My App: Row',
    run: ({ nodes }) =>
      Object.fromEntries(
        nodes.map((node, i): [string, [number, number]] => [node.id, [i * 80, 0]]),
      ),
  },
]
```

The recipe
[Add a layout of your own to the Layout menu](../cookbook/recipes/layout/register-app-layout.ts)
has settings and a selection-only mode.

> **In a project made by `create-cytoscape-app` 0.4.4 or older,** `npm test`
> fails at `expect(['right-panel', 'apps-menu']).toContain(slot)` when you
> declare one of these three in `resources`. The app is correct, and the test's
> list is too short: add the slot to it in `test/appConfig.test.ts`.

### UI behind a menu item

Open a dialog from the action. The host owns the frame — title bar, Close "X",
dismissal rules, error and Suspense boundaries — and the app renders the body:

```tsx
export const exportViaMyApp = (apis: AppContextApis): void => {
  apis.dialog.open({
    title: 'Export via My App',
    maxWidth: 'sm',
    render: ({ close }) => <ExportForm apis={apis} onDone={close} />,
  })
}
```

Dialogs are closed automatically when the app is disabled.

`ExportForm` gets `apis` as a prop here. If the body uses a `cyweb/*` hook
instead, load it with `lazy`, as a panel is, or
[`npm test` cannot load your app](./troubleshooting.md#cannot-find-package-cyweb-in-npm-test).

### Host Props

**Panel components** receive `PanelHostProps`:

```typescript
interface PanelHostProps {
  // Currently empty — reserved for future host-injected props
}
```

---

## 2. Imperative Registration (mount())

**Best for:** Resources that depend on runtime conditions or APIs.

Use `apis.resource.registerPanel()` / `registerMenuItem()` inside `mount()`:

```typescript
mount(context: AppContext) {
  const { apis } = context

  // Register a panel only if the host supports the slot
  const supported = apis.resource.getSupportedSlots()
  if (supported.success && supported.data.slots.includes('right-panel')) {
    apis.resource.registerPanel({
      id: 'ConditionalPanel',
      title: 'Conditional',
      component: lazy(() => import('./components/ConditionalPanel')),
      requires: { network: true },
    })
  }
}
```

### Upsert Semantics

Re-registering with the same `id` replaces the resource in place (no flicker,
tab selection preserved):

```typescript
// First call: registers the panel
apis.resource.registerPanel({ id: 'Panel', title: 'V1', component: PanelV1 })

// Second call: replaces title and component, keeps same slot position
apis.resource.registerPanel({ id: 'Panel', title: 'V2', component: PanelV2 })
```

### Batch Registration

Register multiple resources in a single call. Partial failures are logged
but do not block other entries:

```typescript
const result = apis.resource.registerAll([
  { slot: 'right-panel', id: 'Panel1', component: Panel1 },
  { slot: 'apps-menu', id: 'Menu1', label: 'Menu 1', onClick: menu1Action },
])

if (result.success && result.data.errors.length > 0) {
  console.warn('Some registrations failed:', result.data.errors)
}
```

### Unregistration

```typescript
apis.resource.unregisterPanel('ConditionalPanel')
apis.resource.unregisterMenuItem('SomeMenu')
apis.resource.unregisterAll()  // remove all resources for this app
```

### Introspection

```typescript
// List all resources registered by this app
const registered = apis.resource.getRegisteredResources()
if (registered.success) {
  console.info(registered.data.resources)
  // → [{ resourceId, slot, id, title?, order?, requires? }, ...]
}

// Check why a specific resource is visible or hidden
const visibility = apis.resource.getResourceVisibility('MainPanel')
if (visibility.success && !visibility.data.visible) {
  console.info(visibility.data.hiddenReason)
  // → 'app-inactive' | 'requires-network' | 'requires-selection' | 'slot-not-rendered'
}
```

---

## 3. Context Menu Items (mount() only)

Context menu items are registered imperatively because their handlers
typically need access to `apis`.

```typescript
mount(context: AppContext) {
  const { apis } = context

  apis.contextMenu.addContextMenuItem({
    label: 'Inspect Node',
    targetTypes: ['node'],         // 'node' | 'edge' | 'canvas'
    handler: (ctx) => {
      // ctx.type — 'node', 'edge', or 'canvas'
      // ctx.id — element ID (undefined for canvas)
      // ctx.networkId — current network
      const result = apis.element.getNode(ctx.networkId, ctx.id!)
      if (result.success) {
        console.info('Node:', result.data)
      }
    },
  })
}
```

### Auto-Cleanup

Items registered via `context.apis.contextMenu` (the per-app factory) are
**automatically removed** when your app is disabled. You do not need to
store item IDs or remove them in `unmount()`.

### Interactive Registration (inside components)

You can also register context menu items from React components using
`useAppContext()`:

```typescript
import { useAppContext } from 'cyweb/AppIdContext'

function MyComponent() {
  const ctx = useAppContext()
  const [itemId, setItemId] = useState<string | null>(null)

  const addItem = () => {
    if (!ctx) return
    const result = ctx.apis.contextMenu.addContextMenuItem({
      label: 'Dynamic Item',
      targetTypes: ['node', 'edge'],
      handler: (menuCtx) => { /* ... */ },
    })
    if (result.success) {
      setItemId(result.data.itemId)
    }
  }

  const removeItem = () => {
    if (ctx && itemId) {
      ctx.apis.contextMenu.removeContextMenuItem(itemId)
      setItemId(null)
    }
  }

  // Clean up on unmount (optional — host auto-cleans on app disable)
  useEffect(() => {
    return () => {
      if (ctx && itemId) {
        ctx.apis.contextMenu.removeContextMenuItem(itemId)
      }
    }
  }, [ctx, itemId])
}
```

---

## Combining Declarative and Imperative

An app can use both patterns. Declarative resources are registered first;
`mount()` can register additional resources or upsert over declarative ones:

```typescript
export const MyApp: CyAppWithLifecycle = {
  id: 'myApp',
  name: 'My App',

  // Static UI — always present
  resources: [
    { slot: 'right-panel', id: 'MainPanel', title: 'Main', component: MainPanel },
  ],

  // Dynamic additions
  mount(context: AppContext) {
    // Add context menu items (need apis)
    context.apis.contextMenu.addContextMenuItem({ ... })

    // Conditionally register a second panel
    if (someCondition) {
      context.apis.resource.registerPanel({
        id: 'OptionalPanel',
        title: 'Extra',
        component: OptionalPanel,
      })
    }

    // Upsert: update the declarative panel's title at runtime
    context.apis.resource.registerPanel({
      id: 'MainPanel',        // same id as declarative
      title: 'Main (Updated)',
      component: MainPanel,
    })
  },
}
```

---

## Summary

| Pattern | Use For | Cleanup |
|---------|---------|---------|
| `resources[]` | Static panels and menu items | Automatic |
| `apis.resource.*` in `mount()` | Dynamic/conditional panels and menu items | Automatic |
| `apis.contextMenu.*` in `mount()` | Context menu items | Automatic |
| `apis.contextMenu.*` in components | Interactive context menu items | Manual on component unmount; automatic on app disable |

---

## Next Steps

- [Getting Started](./getting-started.md) — Scaffold and run a new app
- [Architecture Overview](./architecture-overview.md) — Module Federation, type system, API layers
- [App Lifecycle & Cleanup](./lifecycle-and-cleanup.md) — mount/unmount, event listeners, cleanup
- [Troubleshooting & FAQ](./troubleshooting.md) — Common issues and solutions
