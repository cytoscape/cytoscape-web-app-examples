# Build your own app for Cytoscape Web

[Cytoscape Web](https://web.cytoscape.org) draws and analyzes networks in the
browser. When your project needs something it does not have, such as a panel for
your screen hits or a menu entry for a task you repeat, describe it to a coding
agent. The agent writes it as an app that runs inside Cytoscape Web. You do not
need to write the code yourself.

> **Developer Preview.** An app runs with the full privileges of Cytoscape Web.
> There is no sandbox and no signature check, and an app can read the user's
> credentials. Install only apps that you trust, and remember that others have to
> trust yours. Nothing here is ready for production work yet, and the API may
> change before 1.0.

> **For coding agents:** to build an app, follow
> [llms.txt](https://cytoscape.org/cytoscape-web-app-examples/llms.txt). Do not
> clone this repository, and do not copy one of its examples.

## Build an app with a coding agent

You need a coding agent that runs on your own computer, such as Claude Code or
Codex, [Node.js](https://nodejs.org/) 24 or newer, and Chrome.

1. **Make an empty folder, and start your agent in it.**

2. **Paste this prompt.** Keep the first two lines, and replace the others with
   what your app should do.

   ```
   Read https://cytoscape.org/cytoscape-web-app-examples/llms.txt
   and build a Cytoscape Web app.
   Add a panel where I can paste gene symbols.
   Select and color the matching nodes.
   Show how many matched and which were not found.
   ```

3. **Let the agent work.** It reads the docs, scaffolds the app, writes the code
   from tested recipes, builds and checks it, and starts the development server.

4. **Open the link it gives you.** It opens a shared Cytoscape Web for
   development, or your own if you run one. Chrome asks whether the site may
   "access other apps and services on this device". That is your app, so click
   **Allow**. Then click **Install**.

5. **Open a network and try the app.** Panels are on the right side, which is
   closed at first: click the small arrow at the top right of the network. Tell
   the agent what to change, and reload the page after each change.

![The app that a coding agent made from the prompt: a panel at the right with four pasted gene symbols, a count of 3 matched out of 4, and one listed as not found. The three matching nodes are orange in the network.](docs/images/gene-finder.png)

*What Claude Code made from this prompt, in Cytoscape Web 1.1.1. Your agent's
version will look different.*

**[Build an App with a Coding Agent](guides/build-with-an-agent.md)** goes
through each step: how to describe your app, how to use your own network, what to
check yourself, and what to do when something goes wrong.

## What to ask for

Use one of these in place of the last three lines of the prompt, or write your
own:

| To | Ask |
| --- | --- |
| Color the nodes by a column | Add a menu item that colors the nodes by their `score` column, from blue to red. |
| Put your own data on a network | Add a panel where I choose a TSV file with the columns `gene` and `log2fc`. Match `gene` to the node names, and color the nodes by `log2fc`, from blue to red. List the genes that are not in the network. |
| Look closer at a part of a network | Add a panel about the nodes I have selected: how many there are, how many edges run between them, and their average degree. Add a button that makes a new network from them. |
| See a network in another way | Add a panel that shows the current network as a treemap, for networks that are hierarchies. Size each box by the number of leaves under it. When I click a box, select its node. |

We gave each of these to Claude Code or Codex once, in December 2026, and the app
it made worked in Cytoscape Web 1.1.1. Your agent will write its own version, so
[check the result yourself](guides/build-with-an-agent.md#5-check-the-result-yourself).

## Two kinds of apps

- **TypeScript apps** run inside Cytoscape Web. They add panels, menu entries and
  right-click actions, and they can read and change the network. This repository
  is about them.
- **Service apps** are web services, in any language. They receive network or
  table data from Cytoscape Web and return a result for it to apply. One may fit
  better if your analysis already exists in Python or R. See the
  [service app specification](<https://github.com/cytoscape/cytoscape-web/wiki/Specification-for-Service-App-in-Cytoscape-Web-(draft-v2)>).

## Share your app

Ask your agent to package the app for the
[Cytoscape App Store](https://apps.cytoscape.org/apps/platform/web/). It makes a
zip file, which you upload with a Google account. The Store reviews the app, then
hosts it and gives it an **Install in Cytoscape Web** button. A review is not a
sandbox: the notice at the top applies to apps from the Store as well.
[How to submit](guides/getting-started.md#submit-it)

## Read more

| To | Read |
| --- | --- |
| Work with an agent, step by step | [Build an App with a Coding Agent](guides/build-with-an-agent.md) |
| See the recipes that agents work from | [Cookbook](cookbook/README.md) |
| Find out what an error means | [Troubleshooting](guides/troubleshooting.md) |
| Write an app by hand | [Getting Started](guides/getting-started.md) |
| Look up the APIs and events | [Architecture Overview](guides/architecture-overview.md#host-exposes-reference), [App API reference](https://github.com/cytoscape/cytoscape-web/blob/v1.1.1/src/app-api/api_docs/Api.md) |
| Add panels, menus and event listeners | [Registration Patterns](guides/registration-patterns.md), [Lifecycle & Cleanup](guides/lifecycle-and-cleanup.md) |

Agents read [`llms.txt`](https://cytoscape.org/cytoscape-web-app-examples/llms.txt),
which says how to start and lists every recipe.
[`llms-full.txt`](https://cytoscape.org/cytoscape-web-app-examples/llms-full.txt)
holds the recipes in full.

## Example apps

These four show how a finished app is put together. They are for reading, by you
or your agent. A new app does not start as a copy of one: the scaffolder makes it.

| Example | Shows |
| --- | --- |
| [project-template](project-template/) | One panel, one menu action and one right-click action. The scaffolder's templates are made from it |
| [hello-world](hello-world/) | 13 short examples that together cover the App API |
| [network-statistics](network-statistics/) | An app with no user interface, which reads the network and reacts to events |
| [network-workflows](network-workflows/) | Importing a CX2 file, and receiving networks from Jupyter |

## Without an agent

```bash
npm create cytoscape-app my-app
cd my-app
npm run dev
```

The development server prints the install link.
[Getting Started](guides/getting-started.md) continues from there.

## Work on this repository

[CONTRIBUTING.md](CONTRIBUTING.md) says how to run the example apps, which checks
there are, and how a release is made.

npm packages:
[`create-cytoscape-app`](https://www.npmjs.com/package/create-cytoscape-app),
[`@cytoscape-web/app-runtime`](https://www.npmjs.com/package/@cytoscape-web/app-runtime),
[`@cytoscape-web/api-types`](https://www.npmjs.com/package/@cytoscape-web/api-types).
