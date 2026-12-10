// used d3 reference docs + claude for debugging

import * as d3 from "d3";

const C = {grid: "grey", accent: "orange"};

function setup(id, width, height) {
    const host = d3.select("#" + id).style("position", "relative")
    const svg = host.append("svg").attr("width", width).attr("height", height).attr("fill", "currentColor")
    const tip = host.append("div").style("position", "absolute").style("pointer-events", "none").style("display", "none").style(
        "background", "#ffffff").style("color", "#000000").style("padding", "4px 8px").style("border-radius", "4px").style(
            "font-size", "12px").style("white-space", "nowrap").style("z-index", 10)
    const show = (event, text) => {
        const [px, py] = d3.pointer(event, host.node())
        tip.text(text).style("display", "block")
        const w = tip.node().offsetWidth
        tip.style("left", Math.max(0, px + 14 + w > width ? px - 14 - w : px + 14) + "px").style("top", py + 14 + "px")
    }
    return { svg, show, hide: () => tip.style("display", "none") }
}

const txt = (sel) => sel.style("font-size", "12px");
function addLegend(svg, items, x, y, itemGap = 150) {
    const legend = svg.append("g").attr("class", "legend").attr("transform", `translate(${x}, ${y})`);
    
    items.forEach((item, i) => {const entry = legend.append("g").attr("transform", `translate(${i * itemGap}, 0)`);
      if (item.type === "line") {entry.append("line").attr("x1", 0).attr("x2", 20).attr("y1", 0).attr("y2", 0)
        .attr("stroke", item.color).attr("stroke-dasharray", "4 3").attr("stroke-width", 1.5);
      } else {
        entry.append("circle").attr("cx", 5).attr("cy", 0).attr("r", 5).attr("fill", item.color);
      }
      entry.append("text").attr("x", item.type === "line" ? 27 : 15).attr("y", 4).style("font-size", "12px").text(item.label);
    });
  }

// Chart 1: rates by demographic
export function q2dem(id, data, { width, height }) {
    const { svg, show, hide } = setup(id, width, height);
    const dimensions = [{name: "Age", field: "age", categories: [
        { code: 1, label: "12-17" },
        { code: 2, label: "18-25" },
        { code: 3, label: "26-34" },
        { code: 4, label: "35-49" },
        { code: 5, label: "50-64" },
        { code: 6, label: "65+" }
    ]},
    {name: "Sex", field: "IRSEX", categories: [
        { code: 1, label: "Male" },
        { code: 2, label: "Female" }
    ]},
    {name: "Race and ethnicity", field: "NEWRACE2", categories: [
        { code: 1, label: "Non-Hispanic White" },
        { code: 2, label: "Non-Hispanic Black" },
        { code: 3, label: "Non-Hispanic Native American" },
        { code: 4, label: "Non-Hispanic NHPI" },
        { code: 5, label: "Non-Hispanic Asian" },
        { code: 6, label: "Non-Hispanic Multiracial" },
        { code: 7, label: "Hispanic" }
    ]}];

    // Calculate overall prevalence
    const validRows = data.rows.filter(r => r.UD5ILALANY === 0 || r.UD5ILALANY === 1);
    const totalCount = d3.sum(validRows, r => r.count);
    const totalCases = d3.sum(validRows.filter(r => r.UD5ILALANY === 1), r => r.count);
    const overall = totalCount > 0 ? (totalCases / totalCount) * 100: 0;

    // Calculate prevalence by demographic category
    const rows = [];
    dimensions.forEach(dim => {
        rows.push({ header: dim.name });
        const values = dim.categories.map(category => {
            const matchingRows = validRows.filter(r => r[dim.field] === category.code);
            const denominator = d3.sum(matchingRows, r => r.count);
            const cases = d3.sum(matchingRows.filter(r => r.UD5ILALANY === 1),r => r.count);
            return {
                name: category.label,
                value: denominator > 0 ? (cases / denominator) * 100 : 0,
                count: denominator,
                cases
            };
        });
        values.sort((a, b) => b.value - a.value);
        values.forEach(value => rows.push(value));
    });

    // Chart dimensions
    const m = { l: 175, r: 55, t: 65, b: 45 };
    const rh = (height - m.t - m.b) / rows.length;
    const maxValue = d3.max(rows.filter(r => !r.header),r => r.value) || 5;

    const x = d3.scaleLinear().domain([0, Math.max(5, Math.ceil(maxValue / 5) * 5)]).nice().range([m.l, width - m.r]);
    addLegend(svg, [{ label: "Demographic group", color: C.accent}, { label: "Overall sample", color: "grey", type: "line"}], m.l, 40, 165);
    const ticks = x.ticks(6);
    svg.append("g").selectAll("line").data(ticks).join("line").attr("stroke", C.grid).attr("opacity", 0.5)
        .attr("x1", x).attr("x2", x).attr("y1", m.t).attr("y2", height - m.b);
    svg.append("g").selectAll("text").data(ticks).join("text").attr("x", x).attr("y", height - 25).attr("text-anchor", "middle")
        .style("font-size", "12px").attr("opacity", 0.65).text(d => d + "%");

    // Overall prevalence reference line
    svg.append("line").attr("x1", x(overall)).attr("x2", x(overall)).attr("y1", m.t).attr("y2", height - m.b)
        .attr("stroke", "grey").attr("stroke-dasharray", "4 3").attr("stroke-width", 1.5);

    // Demographic groups and data points
    rows.forEach((r, i) => {
        const y = m.t + i * rh + rh / 2;
        if (r.header) {
            svg.append("text").attr("x", 5).attr("y", y).attr("dy", ".32em").style("font-size", "12px")
                .style("font-weight", 600).text(r.header);
            return;
        }

        // Category label
        svg.append("text").attr("x", m.l - 10).attr("y", y).attr("dy", ".32em").attr("text-anchor", "end")
            .style("font-size", "12px").text(r.name);

        // Line from zero to prevalence
        svg.append("line").attr("x1", x(0)).attr("x2", x(r.value)).attr("y1", y).attr("y2", y)
            .attr("stroke", C.accent).attr("stroke-width", 2).attr("opacity", 0.45);

        // Prevalence dot
        svg.append("circle").attr("cx", x(r.value)).attr("cy", y).attr("r", 5.5).attr("fill", C.accent)
            .on("mousemove", e => {
                show(e,`${r.name}: ${r.value.toFixed(1)}% (${r.cases.toLocaleString()} of ${r.count.toLocaleString()})`);
            }).on("mouseleave", hide);

        // Percentage label
        svg.append("text").attr("x", x(r.value) + 9).attr("y", y).attr("dy", ".32em").style("font-size", "12px").text(r.value.toFixed(1) + "%");
    });

    // Overall prevalence label
    svg.append("text").attr("x", x(overall) + 4).attr("y", height - m.b - 2).attr("fill", "grey").style("font-size", "12px").text(`Overall: ${overall.toFixed(1)}%`);
    txt(svg.append("text")).attr("x", (m.l + width - m.r) / 2).attr("y", height - 5).attr("text-anchor", "middle").style("font-weight", 600).text("Respondents (%)");
}