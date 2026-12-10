import m from "mithril"
import { Filters, Panel } from "./components.js"
import { panels, getId, Nav} from './navigation.js'

function Layout() {
  return {
    view: ({ attrs: { section } }) => {
      const id = getId(section)
      const panel = panels[id]

      return m("div", { id: "layout" }, [
        m(Nav, { current: id, router: true }),
        m("div", { id: "primary" },
          m("div", { id: "sidebar" }, [
            // The same filters for every chart; a panel opts out with filterable: false
            panel.filterable !== false ? m(Filters, { source: panel }) : null,
            // Optional controls that belong to one chart only
            panel.sidebar ? m(panel.sidebar, { panel }) : null,
          ]),
          m("div", { id: "main" }, m(Panel, { key: id, id, panel })),
        )])
    }
  }
}

m.route(document.body, "/", { "/": Layout, "/:section": Layout })
