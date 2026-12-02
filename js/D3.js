(function () {
  "use strict";

  const chart = d3.select("#hospitalisation-chart");
  const formatCount = d3.format(",");
  const formatPercent = d3.format(".1%");
  const formatChange = d3.format("+.1%");
  const height = 320;
  const margin = { top: 16, right: 12, bottom: 38, left: 62 };
  const transportChart = d3.select("#transport-chart");
  const transportLegend = d3.select("#transport-legend");
  const remotenessChart = d3.select("#remoteness-chart");
  const ageGroupChart = d3.select("#age-group-chart");
  const ageGroupHeatmap = d3.select("#age-group-heatmap");
  const stateTerritoryMap = d3.select("#state-territory-map");
  const stateTerritoryLegend = d3.select("#state-territory-legend");
  const transportColors = [
    ...d3.schemeTableau10,
    "#e69f00",
    "#b07aa1"
  ];
  const transportColor = d3.scaleOrdinal().range(transportColors);
  const jurisdictionNames = new Map([
    ["NSW", "New South Wales"],
    ["Vic", "Victoria"],
    ["Qld", "Queensland"],
    ["WA", "Western Australia"],
    ["SA", "South Australia"],
    ["Tas", "Tasmania"],
    ["ACT", "Australian Capital Territory"],
    ["NT", "Northern Territory"]
  ]);
  const jurisdictionPaths = new Map([
    ["NSW", ["#path3041"]],
    ["Vic", ["#path3813"]],
    ["Qld", ["#g3829"]],
    ["WA", ["#path3031"]],
    ["SA", ["#g3839"]],
    ["Tas", ["#g3834"]],
    ["ACT", ["#path3043"]],
    ["NT", ["#g3843"]]
  ]);

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tooltip = window.chartTooltip || { attach() {}, show() {}, move() {}, hide() {} };

  function makeTransition(selection, animate) {
    return selection.transition()
      .duration(animate && !reduceMotion ? 650 : 0)
      .ease(d3.easeCubicInOut);
  }

  function safeMax(data, accessor) {
    return d3.max(data, accessor) || 1;
  }

  function ensureGroup(parent, className) {
    return parent.selectAll(`g.${className.split(" ").join(".")}`)
      .data([null])
      .join("g")
      .attr("class", className);
  }


  const lineState = { data: [] };

  window.renderHospitalisationChart = function (data) {
    const firstRender = lineState.data.length === 0;
    lineState.data = data;
    drawLineChart(!firstRender);

    if (firstRender) {
      d3.select(window).on("resize.hospitalisation-chart", () => drawLineChart(false));
    }
  };

  function drawLineChart(animate) {
    const data = lineState.data;
    const width = Math.max(460, chart.node().getBoundingClientRect().width);
    const innerWidth = width - margin.left - margin.right;
    const x = d3.scalePoint()
      .domain(data.map(d => d.year))
      .range([margin.left, width - margin.right])
      .padding(0.35);
    const y = d3.scaleLinear()
      .domain([0, safeMax(data, d => d.count)])
      .nice()
      .range([height - margin.bottom, margin.top]);
    const t = makeTransition(chart, animate);

    chart.attr("viewBox", `0 0 ${width} ${height}`);

    const content = ensureGroup(chart, "chart-content");
    const grid = ensureGroup(content, "chart-grid");
    const xAxis = ensureGroup(content, "chart-axis x-axis");
    const yAxis = ensureGroup(content, "chart-axis y-axis");

    grid.attr("transform", `translate(${margin.left},0)`)
      .transition(t)
      .call(d3.axisLeft(y).ticks(5).tickSize(-innerWidth).tickFormat(() => ""));

    xAxis.attr("transform", `translate(0,${height - margin.bottom})`)
      .call(d3.axisBottom(x).tickFormat(d3.format("d")).tickSizeOuter(0));

    yAxis.attr("transform", `translate(${margin.left},0)`)
      .transition(t)
      .call(d3.axisLeft(y).ticks(5).tickFormat(d3.format(",d")).tickSizeOuter(0));

    const line = d3.line()
      .x(d => x(d.year))
      .y(d => y(d.count));

    content.selectAll("path.chart-line")
      .data([data])
      .join("path")
      .attr("class", "chart-line")
      .transition(t)
      .attr("d", line);

    const guide = content.selectAll("line.chart-guide")
      .data([null])
      .join("line")
      .attr("class", "chart-guide")
      .attr("y1", margin.top)
      .attr("y2", height - margin.bottom);

    const points = content.selectAll("circle.chart-point")
      .data(data, d => d.year)
      .join(enter => enter.append("circle")
        .attr("class", "chart-point")
        .attr("r", 4)
        .attr("tabindex", 0)
        .attr("cx", d => x(d.year))
        .attr("cy", d => y(d.count)))
      .attr("aria-label", d => `${d.year}: ${formatCount(d.count)} hospitalisations`);

    points.transition(t)
      .attr("cx", d => x(d.year))
      .attr("cy", d => y(d.count));

    function describeYear(d) {
      const index = data.indexOf(d);
      const previous = index > 0 ? data[index - 1] : null;
      const lines = [`${formatCount(d.count)} hospitalisations`];
      if (previous && previous.count > 0) {
        lines.push(`${formatChange((d.count - previous.count) / previous.count)} on ${previous.year}`);
      }
      return { title: String(d.year), lines };
    }

    function highlight(d) {
      guide.classed("is-visible", Boolean(d))
        .attr("x1", d ? x(d.year) : 0)
        .attr("x2", d ? x(d.year) : 0);
      points.classed("is-active", p => p === d);
    }

    tooltip.attach(points, describeYear);
    points
      .on("focus.highlight", (event, d) => highlight(d))
      .on("blur.highlight", () => highlight(null));

    content.selectAll("rect.chart-overlay")
      .data([null])
      .join("rect")
      .attr("class", "chart-overlay")
      .attr("x", margin.left)
      .attr("y", margin.top)
      .attr("width", innerWidth)
      .attr("height", height - margin.top - margin.bottom)
      .on("mousemove", event => {
        const [mouseX] = d3.pointer(event);
        const nearest = d3.least(data, d => Math.abs(x(d.year) - mouseX));
        if (!nearest) {
          return;
        }
        highlight(nearest);
        tooltip.show(describeYear(nearest), event.clientX, event.clientY);
      })
      .on("mouseleave", () => {
        highlight(null);
        tooltip.hide();
      });

    points.raise();
  }


  const transportState = { data: [] };

  window.renderTransportChart = function (data) {
    const firstRender = transportState.data.length === 0;
    transportState.data = data;
    if (transportColor.domain().length === 0) {
      transportColor.domain(data.map(d => d.mode));
    }
    drawTransportLegend();
    drawTransportChart(!firstRender);

    if (firstRender) {
      d3.select(window).on("resize.transport-chart", () => drawTransportChart(false));
    }
  };

  function transportContent(d) {
    const total = d3.sum(transportState.data, item => item.count);
    return {
      title: d.mode,
      lines: [
        `${formatCount(d.count)} hospitalisations`,
        `${formatPercent(total ? d.count / total : 0)} of the top five`
      ]
    };
  }

  function setTransportFocus(mode) {
    transportChart.selectAll("path.pie-slice")
      .classed("is-dimmed", d => mode !== null && d.data.mode !== mode);
    transportLegend.selectAll("li")
      .classed("is-dimmed", d => mode !== null && d.mode !== mode);
  }

  function drawTransportLegend() {
    const items = transportLegend.selectAll("li")
      .data(transportState.data, d => d.mode)
      .join(enter => {
        const item = enter.append("li").attr("class", "pie-legend-item");
        item.append("span").attr("class", "pie-legend-swatch").attr("aria-hidden", "true");
        item.append("span").attr("class", "pie-legend-label");
        item.append("span").attr("class", "pie-legend-count");
        return item;
      })
      .attr("tabindex", 0)
      .each(function (d) {
        const item = d3.select(this);
        item.select(".pie-legend-swatch").style("background-color", transportColor(d.mode));
        item.select(".pie-legend-label").text(d.mode);
        item.select(".pie-legend-count").text(formatCount(d.count));
      });

    items.order();
    tooltip.attach(items, transportContent);
    items
      .on("mouseenter.focus focus.focus", (event, d) => setTransportFocus(d.mode))
      .on("mouseleave.focus blur.focus", () => setTransportFocus(null));
  }

  function drawTransportChart(animate) {
    const data = transportState.data;
    const width = Math.max(260, transportChart.node().getBoundingClientRect().width);
    const pieHeight = 300;
    const radius = Math.min(width, pieHeight) * 0.43;
    const arcs = d3.pie().sort(null).value(d => d.count)(data);
    const arc = d3.arc().innerRadius(0).outerRadius(radius);
    const t = makeTransition(transportChart, animate);
    const content = transportChart
      .attr("viewBox", `0 0 ${width} ${pieHeight}`)
      .selectAll("g.pie-content")
      .data([null])
      .join("g")
      .attr("class", "pie-content")
      .attr("transform", `translate(${width / 2},${pieHeight / 2})`);

    const slices = content.selectAll("path.pie-slice")
      .data(arcs, d => d.data.mode)
      .join(
        enter => enter.append("path")
          .attr("class", "pie-slice")
          .attr("tabindex", 0)
          .each(function (d) {
            this._current = { startAngle: d.startAngle, endAngle: d.startAngle };
          }),
        update => update,
        exit => exit.transition(t)
          .attrTween("d", function () {
            const end = { startAngle: this._current.endAngle, endAngle: this._current.endAngle };
            const interpolate = d3.interpolate(this._current, end);
            return time => arc(interpolate(time));
          })
          .remove()
      )
      .attr("fill", d => transportColor(d.data.mode))
      .attr("aria-label", d => {
        const info = transportContent(d.data);
        return `${info.title}: ${info.lines.join(", ")}`;
      });

    slices.transition(t)
      .attrTween("d", function (d) {
        const target = { startAngle: d.startAngle, endAngle: d.endAngle };
        const interpolate = d3.interpolate(this._current, target);
        this._current = target;
        return time => arc(interpolate(time));
      });

    tooltip.attach(slices, d => transportContent(d.data));
    slices
      .on("mouseenter.focus focus.focus", (event, d) => setTransportFocus(d.data.mode))
      .on("mouseleave.focus blur.focus", () => setTransportFocus(null));
  }


  const remotenessState = { data: [], selectedArea: "All", onSelect: null };

  window.renderRemotenessChart = function (data, options = {}) {
    const firstRender = remotenessState.data.length === 0;
    remotenessState.data = data;
    remotenessState.selectedArea = options.selectedArea || "All";
    remotenessState.onSelect = options.onSelect || null;
    drawRemotenessChart(!firstRender);

    if (firstRender) {
      d3.select(window).on("resize.remoteness-chart", () => drawRemotenessChart(false));
    }
  };

  function drawRemotenessChart(animate) {
    const { data, selectedArea, onSelect } = remotenessState;
    const width = Math.max(460, remotenessChart.node().getBoundingClientRect().width);
    const chartMargin = { top: 16, right: 12, bottom: 38, left: 110 };
    const innerHeight = height - chartMargin.top - chartMargin.bottom;
    const x = d3.scaleLinear()
      .domain([0, safeMax(data, d => d.count)])
      .nice()
      .range([chartMargin.left, width - chartMargin.right]);
    const y = d3.scaleBand()
      .domain(data.map(d => d.area))
      .range([chartMargin.top, height - chartMargin.bottom])
      .padding(0.24);
    const t = makeTransition(remotenessChart, animate);
    const total = d3.sum(data, d => d.count);

    remotenessChart.attr("viewBox", `0 0 ${width} ${height}`);

    const content = ensureGroup(remotenessChart, "remoteness-content");

    ensureGroup(content, "chart-grid")
      .attr("transform", `translate(0,${chartMargin.top})`)
      .transition(t)
      .call(d3.axisTop(x).ticks(5).tickSize(-innerHeight).tickFormat(() => ""));

    ensureGroup(content, "chart-axis x-axis")
      .attr("transform", `translate(0,${height - chartMargin.bottom})`)
      .transition(t)
      .call(d3.axisBottom(x).ticks(5).tickFormat(d3.format(",d")).tickSizeOuter(0));

    ensureGroup(content, "chart-axis y-axis")
      .attr("transform", `translate(${chartMargin.left},0)`)
      .transition(t)
      .call(d3.axisLeft(y).tickSizeOuter(0));

    const bars = ensureGroup(content, "remoteness-bars")
      .selectAll("rect")
      .data(data, d => d.area)
      .join(enter => enter.append("rect")
        .attr("class", "remoteness-bar")
        .attr("rx", 2)
        .attr("tabindex", 0)
        .attr("x", x(0))
        .attr("y", d => y(d.area))
        .attr("height", y.bandwidth())
        .attr("width", 0))
      .classed("is-clickable", Boolean(onSelect))
      .classed("is-selected", d => selectedArea !== "All" && d.area === selectedArea)
      .classed("is-dimmed", d => selectedArea !== "All" && d.area !== selectedArea)
      .attr("role", onSelect ? "button" : null)
      .attr("aria-pressed", onSelect ? d => String(d.area === selectedArea) : null)
      .attr("aria-label", d => `${d.area}: ${formatCount(d.count)} hospitalisations${onSelect ? ". Press Enter to filter by this area." : ""}`);

    bars.transition(t)
      .attr("x", x(0))
      .attr("y", d => y(d.area))
      .attr("height", y.bandwidth())
      .attr("width", d => Math.max(0, x(d.count) - x(0)));

    tooltip.attach(bars, d => ({
      title: d.area,
      lines: [
        `${formatCount(d.count)} hospitalisations`,
        `${formatPercent(total ? d.count / total : 0)} of known remoteness`,
        ...(onSelect ? [d.area === selectedArea ? "Click to clear this filter" : "Click to filter the dashboard"] : [])
      ]
    }));

    bars
      .on("click.select", (event, d) => {
        if (onSelect) {
          onSelect(d.area === selectedArea ? "All" : d.area);
        }
      })
      .on("keydown.select", (event, d) => {
        if (onSelect && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          onSelect(d.area === selectedArea ? "All" : d.area);
        }
      });
  }


  const ageState = { data: [] };

  window.renderAgeGroupChart = function (data) {
    const firstRender = ageState.data.length === 0;
    ageState.data = data;
    drawAgeGroupChart(!firstRender);

    if (firstRender) {
      d3.select(window).on("resize.age-group-chart", () => drawAgeGroupChart(false));
    }
  };

  function drawAgeGroupChart(animate) {
    const data = ageState.data;
    const width = Math.max(440, ageGroupChart.node().getBoundingClientRect().width);
    const chartHeight = 360;
    const chartMargin = { top: 16, right: 12, bottom: 48, left: 58 };
    const x = d3.scaleBand()
      .domain(data.map(d => d.ageGroup))
      .range([chartMargin.left, width - chartMargin.right])
      .padding(0.24);
    const y = d3.scaleLinear()
      .domain([0, safeMax(data, d => d.count)])
      .nice()
      .range([chartHeight - chartMargin.bottom, chartMargin.top]);
    const t = makeTransition(ageGroupChart, animate);
    const total = d3.sum(data, d => d.count);

    ageGroupChart.attr("viewBox", `0 0 ${width} ${chartHeight}`);

    const content = ensureGroup(ageGroupChart, "age-group-content");

    ensureGroup(content, "chart-grid")
      .attr("transform", `translate(${chartMargin.left},0)`)
      .transition(t)
      .call(d3.axisLeft(y).ticks(5).tickSize(-(width - chartMargin.left - chartMargin.right)).tickFormat(() => ""));

    ensureGroup(content, "chart-axis x-axis")
      .attr("transform", `translate(0,${chartHeight - chartMargin.bottom})`)
      .call(d3.axisBottom(x).tickSizeOuter(0));

    ensureGroup(content, "chart-axis y-axis")
      .attr("transform", `translate(${chartMargin.left},0)`)
      .transition(t)
      .call(d3.axisLeft(y).ticks(5).tickFormat(d3.format(",d")).tickSizeOuter(0));

    const bars = ensureGroup(content, "age-group-bars")
      .selectAll("rect")
      .data(data, d => d.ageGroup)
      .join(enter => enter.append("rect")
        .attr("class", "age-group-bar")
        .attr("rx", 2)
        .attr("tabindex", 0)
        .attr("x", d => x(d.ageGroup))
        .attr("width", x.bandwidth())
        .attr("y", y(0))
        .attr("height", 0))
      .attr("aria-label", d => `${d.ageGroup}: ${formatCount(d.count)} hospitalisations`);

    bars.transition(t)
      .attr("x", d => x(d.ageGroup))
      .attr("width", x.bandwidth())
      .attr("y", d => y(d.count))
      .attr("height", d => y(0) - y(d.count));

    tooltip.attach(bars, d => ({
      title: `Age ${d.ageGroup}`,
      lines: [
        `${formatCount(d.count)} hospitalisations`,
        `${formatPercent(total ? d.count / total : 0)} of all age groups`
      ]
    }));
  }


  const heatmapState = { data: [] };

  window.renderAgeGroupHeatmap = function (data) {
    const firstRender = heatmapState.data.length === 0;
    heatmapState.data = data;
    drawAgeGroupHeatmap(!firstRender);

    if (firstRender) {
      d3.select(window).on("resize.age-group-heatmap", () => drawAgeGroupHeatmap(false));
    }
  };

  function drawAgeGroupHeatmap(animate) {
    const data = heatmapState.data;
    const years = Array.from(new Set(data.map(d => d.year))).sort((a, b) => a - b);
    const ageGroupOrder = ["0-7", "8-16", "17-25", "26-39", "40-64", "65-74", "75+"];
    const ageGroups = ageGroupOrder.filter(ageGroup => data.some(d => d.ageGroup === ageGroup));
    const counts = new Map(data.map(d => [`${d.ageGroup}:${d.year}`, d.count]));
    const cells = ageGroups.flatMap(ageGroup =>
      years.map(year => ({ ageGroup, year, count: counts.get(`${ageGroup}:${year}`) || 0 }))
    );
    const color = d3.scaleLinear()
      .domain([0, safeMax(cells, d => d.count)])
      .range(["#d7e8f5", "#315cbb"]);
    const chartHeight = 300;
    const chartMargin = { top: 12, right: 12, bottom: 40, left: 64 };
    const width = Math.max(520, ageGroupHeatmap.node().getBoundingClientRect().width);
    const x = d3.scaleBand()
      .domain(years)
      .range([chartMargin.left, width - chartMargin.right])
      .padding(0.08);
    const y = d3.scaleBand()
      .domain(ageGroups)
      .range([chartMargin.top, chartHeight - chartMargin.bottom])
      .padding(0.12);
    const t = makeTransition(ageGroupHeatmap, animate);

    ageGroupHeatmap.attr("viewBox", `0 0 ${width} ${chartHeight}`);

    const content = ensureGroup(ageGroupHeatmap, "age-group-heatmap-content");

    ensureGroup(content, "chart-axis x-axis")
      .attr("transform", `translate(0,${chartHeight - chartMargin.bottom})`)
      .call(d3.axisBottom(x).tickFormat(d3.format("d")).tickSizeOuter(0));

    ensureGroup(content, "chart-axis y-axis")
      .attr("transform", `translate(${chartMargin.left},0)`)
      .call(d3.axisLeft(y).tickSizeOuter(0));

    const rects = ensureGroup(content, "heatmap-cells")
      .selectAll("rect")
      .data(cells, d => `${d.ageGroup}:${d.year}`)
      .join(enter => enter.append("rect")
        .attr("class", "heatmap-cell")
        .attr("rx", 2)
        .attr("tabindex", 0)
        .attr("fill", d => color(d.count)))
      .attr("x", d => x(d.year))
      .attr("y", d => y(d.ageGroup))
      .attr("width", x.bandwidth())
      .attr("height", y.bandwidth())
      .attr("aria-label", d => `${d.ageGroup}, ${d.year}: ${formatCount(d.count)} hospitalisations`);

    rects.transition(t)
      .attr("fill", d => color(d.count));

    tooltip.attach(rects, d => ({
      title: `Age ${d.ageGroup}, ${d.year}`,
      lines: [`${formatCount(d.count)} hospitalisations`]
    }));
  }


  window.renderStateTerritoryMap = async function (data) {
    const svgDocument = await d3.xml("assets/Australia_states_blank.svg");
    const layer = svgDocument.querySelector("#layer1");

    if (!layer) {
      throw new Error("The supplied SVG does not contain the expected map layer.");
    }

    stateTerritoryMap
      .attr("viewBox", "0 0 1955 1794.5")
      .attr("preserveAspectRatio", "xMidYMid meet");
    stateTerritoryMap.node().appendChild(document.importNode(layer, true));

    const color = d3.scaleLinear()
      .domain(d3.extent(data, d => d.count))
      .range(["#a6d9e8", "#315cbb"]);
    const total = d3.sum(data, d => d.count);
    const mapContent = area => ({
      title: jurisdictionNames.get(area.region),
      lines: [
        `${formatCount(area.count)} hospitalisations`,
        `${formatPercent(total ? area.count / total : 0)} of the national total`
      ]
    });

    function setMapFocus(region) {
      stateTerritoryMap.selectAll(".map-region")
        .classed("is-dimmed", d => region !== null && d.region !== region);
      stateTerritoryLegend.selectAll("li")
        .classed("is-dimmed", d => region !== null && d.region !== region);
    }

    data.forEach(area => {
      const selectors = jurisdictionPaths.get(area.region);
      const regions = stateTerritoryMap.selectAll(selectors.join(","));
      const paths = [];

      regions.each(function () {
        if (this.tagName.toLowerCase() === "path") {
          paths.push(this);
        } else {
          paths.push(...this.querySelectorAll("path"));
        }
      });

      if (paths.length === 0) {
        throw new Error(`The supplied SVG has no map path for ${area.region}.`);
      }

      const label = `${jurisdictionNames.get(area.region)}: ${formatCount(area.count)} hospitalisations`;
      const regionPaths = d3.selectAll(paths)
        .datum(area)
        .classed("map-region", true)
        .style("fill", color(area.count))
        .attr("tabindex", 0)
        .attr("aria-label", label);

      regionPaths.selectAll("title").remove();
      tooltip.attach(regionPaths, mapContent);
      regionPaths
        .on("mouseenter.focus focus.focus", (event, d) => setMapFocus(d.region))
        .on("mouseleave.focus blur.focus", () => setMapFocus(null));
    });

    const legendItems = stateTerritoryLegend.selectAll("li")
      .data(data.slice().sort((a, b) => b.count - a.count), d => d.region)
      .join("li")
      .attr("class", "map-legend-item")
      .attr("tabindex", 0)
      .each(function (area) {
        const item = d3.select(this);
        item.html("");
        item.append("span")
          .attr("class", "map-legend-swatch")
          .attr("aria-hidden", "true")
          .style("background-color", color(area.count));
        item.append("span")
          .attr("class", "map-legend-label")
          .text(jurisdictionNames.get(area.region));
        item.append("span")
          .attr("class", "map-legend-count")
          .text(formatCount(area.count));
      });

    tooltip.attach(legendItems, mapContent);
    legendItems
      .on("mouseenter.focus focus.focus", (event, d) => setMapFocus(d.region))
      .on("mouseleave.focus blur.focus", () => setMapFocus(null));
  };
})();
