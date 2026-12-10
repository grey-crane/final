import m from "mithril"
import { partitionTree } from "./filter.js"

m.route.prefix = "#"

export const panels = {
  overview: {
    title: "Respondent Overview",
    link: "NSDUH 2024 Data Explorer",
    chart: "partition",
    url: "data/demographics.json",
    labels: "data/labels.json",
    transform: partitionTree,   // nests the (already filtered) data for the chart
    options: { order: ["age", "education", "income", "employment"], sort: "label" },
  },
  age:   { title: "Age",   chart: "exampleBar", link: "Age", filterable: false, url: "data/fake.json", options: { x: "label", y: "value" } },
  trend: { title: "Trend", chart: "exampleBar", link: "Trend", filterable: false, url: "data/fake.json", options: { x: "label", y: "value", seed: 7 } },
}
const home = "overview"
export const getId = (section) => Object.hasOwn(panels, section) ? section : home

// shared nav bar
//   current  id of the open page: a panel id, or "about"
//   router   true inside the SPA (in-app links); false on static pages (plain links)
//   root    path from current page to site root
export const Nav = {
  view({ attrs: { current, router = false, root = "" } }) {
    const keys = [home, ...Object.keys(panels).filter(k => k !== home)]
    const items = [
      ...keys.map(k => ({ key: k, text: panels[k].link, route: `/${k}`, href: `${root}#/${k}` })),
      { key: "about", text: "About", href: `${root}data/` },
    ]

    return m("div", { id: "nav" }, items.map(({ key, text, route, href }) => {
      const here = key === current
      if (router && route) {
        return m(m.route.Link, { id: key, class: `${key} nav-link`, href: route, ...(here && { disabled: true }) }, text)
      }
      return m("a", { id: key, class: `${key} nav-link`, ...(here ? { "aria-disabled": "true" } : { href }) }, text)
    }))
  },
}
