# Build an App with a Coding Agent

You describe the app you need. A coding agent writes it, checks it, and gives
you a link that installs it into Cytoscape Web.

You do not need to know TypeScript or this repository. This page says what to
prepare, how to ask, and what to check yourself. To write an app by hand, see
[Getting Started](./getting-started.md).

---

## 1. What you need

- **A coding agent that runs on your own computer** and can run commands there,
  such as Claude Code or Codex. The install link points at a small server on
  your computer. An agent that runs in the cloud can write the app, but your
  browser cannot load it from there.
- **[Node.js](https://nodejs.org/) 24 or newer.** It builds the app and serves
  it to your browser. If you are not sure that you have it, ask your agent to
  check.
- **Chrome.** Loading an app from your computer into the shared host was tested
  in Chrome. Firefox and Safari have not been tried.

You do not need a copy of this repository. You do not need to run Cytoscape Web
yourself either: there is a shared one for development.

---

## 2. Start with one prompt

Make an empty folder, start your agent in it, and paste this:

```
Read https://cytoscape.org/cytoscape-web-app-examples/llms.txt
and build a Cytoscape Web app.
Add a panel where I can paste gene symbols.
Select and color the matching nodes.
Show how many matched and which were not found.
```

Keep the first two lines. The other three describe the app: replace them with
yours, or start with these to see how it works.

The agent then does five things:

1. **Reads the docs.** `llms.txt` tells it how to start, and lists a recipe for
   each common task.
2. **Scaffolds the app.** `npm create cytoscape-app` makes a new folder with a
   small app that already works.
3. **Writes the code.** It copies the recipes it needs from the
   [cookbook](../cookbook/README.md) and builds your panel around them.
4. **Builds and checks it.** If a check fails, it corrects the code and checks
   again.
5. **Starts the development server** and gives you the install link.

It may ask for your permission on the way, to use the network or to start a
server. It needs both. In our tests with this prompt and others like it, an app
took between one and six minutes.

---

## 3. Describe your own app

The agent learns Cytoscape Web from the docs. It does not know your data, or
what you want to see. Tell it:

| Say | For example |
| --- | --- |
| Where the app appears | "a panel", "an entry in the **Apps** menu", "when I right-click a node" |
| What you do there | "I paste gene symbols, one per line" |
| Which column it uses | "match the `name` column" |
| What changes in the network | "select the matching nodes and color them orange" |
| What it tells you | "show how many matched and which were not found" |
| What it must not change | "do not change the table" |
| How to go back | "add a button that removes the colors" |

Column names are the ones in the table at the bottom of the Cytoscape Web
window. Write them exactly as they are there.

Ask for a way back if the app changes the network. **Edit → Undo** does not cover
everything an app does: colors, for example, stay.

**If the app needs a file,** put the file in the folder and say what is in it:
"`screen.tsv` has the gene symbol in the first column and the log2 fold change
in the second". Say also where the values should come from when the app runs. Are
they part of the app, so that everyone who installs it has them? Or does the
user choose a file, or paste it, each time?

You do not need to name a recipe or an API. Choosing them is the agent's job.

[What to ask for](../README.md#what-to-ask-for) has four more examples, all of
them tried.

---

## 4. Install it and try it

1. **Open the link in Chrome.** It opens the shared development host
   (`https://dev1.ndexbio.org/cytoscape/`), or your own Cytoscape Web if one is
   running on your computer (`http://localhost:5500/`).
2. **Click Allow.** On the shared host, Chrome asks whether dev1.ndexbio.org may
   "access other apps and services on this device". That is your app's server.
3. **Click Install.** Cytoscape Web shows the name of the app and asks "Install
   into this workspace?". On a first visit there is also a welcome message and a
   notice about cookies: close both.
4. **Open a network.** **Data → Open Sample Networks** loads a few to try.
5. **Use the app.** A menu entry is under **Apps**. A panel is a tab in the side
   panel on the right, which is closed at first: click the small arrow at the top
   right of the network ("Open panel"), then the tab with the name of your app.

### Use your own network

The shared host does not search the public NDEx (www.ndexbio.org). It has a
separate one for testing, and your networks are probably not there. Bring a
network as a file:

1. Open it at <https://web.cytoscape.org>, and choose **Data → Download Network
   File (.cx2)**.
2. On the shared host, choose **Data → Import → Network from File...** and pick
   the file.

---

## 5. Check the result yourself

Before it hands the app over, the agent runs four checks: types, tests, build and
verify. They show that the app is put together correctly, but they do not open it
in Cytoscape Web. Some agents do that as well, and others tell you that they did
not. None of them knows what the right answer for your data is. You do, so:

- **Use a network where you know the answer,** such as a small one where you can
  count the matches by eye.
- **Try something that should not match:** a gene that is not in the network, an
  empty line, a name in lower case.
- **Click an empty part of the network before you judge a color.** Selected nodes
  are yellow by default, whatever color the app gave them.
- **Reload the page, then open another network.** The app should still work.

---

## 6. Ask for changes

Say what you see and what you expected. You do not need to name files or code:

> It says that 3 symbols matched, but I pasted 4. TP53 is in the network, and I
> typed it in lower case. Please ignore upper and lower case.

**Reload the Cytoscape Web page after every change.** The new version is not
loaded until you do.

### Come back another day

- **Start your agent in the app's folder,** the one that contains `AGENTS.md`.
  That file tells the agent how a Cytoscape Web app works, so you do not need the
  first prompt again.
- **Ask it to start the development server.** The server stops when you close the
  agent or restart the computer. Until it runs again, Cytoscape Web cannot load
  the app. Start it, then reload the page.
- **Ask it to keep the app in git.** You can then go back to an earlier version
  when a change does not work out.

---

## 7. When something goes wrong

| What you see | What to do |
| --- | --- |
| The link does not open, and starts with `http://localhost:5500` | No Cytoscape Web is running on your computer. Tell the agent: "Use the shared development host, and give me a new link." |
| The app is installed, but its panel is nowhere | The side panel on the right is closed. Click the small arrow at the top right of the network. If the app has no tab there, check that it is on under **Apps → Manage Apps...** |
| "Failed to install app from …: Failed to fetch" | Chrome was not allowed to reach your computer, or the server is not running. Ask the agent whether the server is running. If it is, reset the permission from the icon at the left of the address bar, reload the page, and click **Allow** |
| "its URL is not from an allowed origin" | The link was opened on <https://web.cytoscape.org>, which does not install apps from your computer. Use the link that the agent gave you |
| The app was there yesterday, and now it does not load | The server has stopped. Tell the agent: "Start the development server again." Then reload the page |
| A change does not appear | Reload the page |
| "Port 6001 is already in use", or another number | The server of another app is running. Tell the agent: "Another app uses this port. Give this one a different port, and give me a new link." |
| Anything else | Copy the message, and paste it to the agent. If there is no message, open Chrome's console (**View → Developer → JavaScript Console**) and copy the lines in red |

[Troubleshooting](./troubleshooting.md) explains each error in detail. Give your
agent the link to that page if it is stuck.

---

## 8. Share your app

While you develop, the app is served from your computer, and only you can use it.
To give it to others, publish it in the
[Cytoscape App Store](https://apps.cytoscape.org/apps/platform/web/). Ask your
agent:

> Package this app for the Cytoscape App Store.

It makes a zip file, and asks you for what it cannot know, such as the author and
the license. Uploading the file is your step, because it takes your account: see
[Submit it](./getting-started.md#submit-it). The Store reviews an app before it
publishes it, and then hosts the files itself.

### Before others install it

**An app runs with the full privileges of Cytoscape Web.** It can read and change
whatever the page can, and that includes the user's NDEx credentials. There is no
sandbox, and the Store's review is not one. Whoever installs your app trusts you,
and the code that your agent wrote.

- Ask someone who reads code to look at it.
- Ask a second agent to review it: "Does this app send data anywhere, or read
  anything that it does not need?"

The same care applies to your data. Most agents send what they read to the
company that runs the model, so keep files that you may not share out of the
folder.

---

## 9. When a service app fits better

The apps on this page are written in TypeScript and run inside Cytoscape Web. If
your analysis already exists in Python or R, or needs a server, a *service app*
may fit better. It is a web service, in any language, that receives network or
table data from Cytoscape Web and returns a result for it to apply.

The scaffolder and the cookbook do not cover service apps. See the
[service app specification](<https://github.com/cytoscape/cytoscape-web/wiki/Specification-for-Service-App-in-Cytoscape-Web-(draft-v2)>).

---

## Next Steps

- [Cookbook](../cookbook/README.md): the recipes your agent works from, one per
  task
- [Getting Started](./getting-started.md): the same path by hand, and what each
  part of an app does
- [Troubleshooting & FAQ](./troubleshooting.md): errors, with their causes and
  fixes
