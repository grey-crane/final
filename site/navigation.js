import m from "mithril"
import { partitionTree } from "./filter.js"

m.route.prefix = "#"

export const panels = {
  overview: {
    title: "Respondent Overview",
    link: "NSDUH Data Explorer",
    chart: "partition",
    url: "data/demographics.json",
    labels: "data/labels.json",
    transform: partitionTree,   // nests the (already filtered) data for the chart
    options: { order: ["age", "education", "income", "employment"], sort: "label" },
  },
  // Q1 Charts
  gap: { title: "Gap by Substance", chart: "q1gap", url: "data/q1.json", link: "Gap by Substance", options: {} },
  age: { title: "Gap by Age", chart: "q1age", url: "data/q1.json", link: "Gap by Age",   options: { substances:
    ["Marijuana", "Alcohol", "Any tobacco", "Nicotine vaping", "Any illicit drug", "Any prescription drug misuse",
    "Hallucinogens", "Cocaine", "Methamphetamine", "Heroin"] } },
  severity: { title: "Use by Severity", chart: "q1sev", url: "data/q1.json", link: "Use by Severity", options: {} },
  // Q2 Chart
  groups: { title: "Rates by Group", chart: "q2dem", url: "data/q2.json", link: "Rates by Group", options: {} },
  q3: {
    title: "Treatments in the past year for those with Drug and/or Alcohol Use Disorders",
    link: "Treatments for those with disorders",
    chart: "q3Bar",
    url: "data/q3.json",
    labels: "data/q3.json",
  },
  q4: {
    title: "Barriers to treatments",
    link: "Barriers to treatments",
    chart: "q4Bar",
    url: "data/q4.json",
    labels: "data/q4.json",
  },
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
