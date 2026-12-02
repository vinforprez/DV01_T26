const chartStatus = document.querySelector("#chart-status");
const transportChartStatus = document.querySelector("#transport-chart-status");
const remotenessChartStatus = document.querySelector("#remoteness-chart-status");
const ageGroupChartStatus = document.querySelector("#age-group-chart-status");
const ageGroupHeatmapStatus = document.querySelector("#age-group-heatmap-status");
const stateTerritoryChartStatus = document.querySelector("#state-territory-chart-status");
const filterSummary = document.querySelector("#filter-summary");
const filterButtons = document.querySelectorAll(".filter-button");
const filterReset = document.querySelector("#filter-reset");

const hospitalisationStatuses = [
  chartStatus,
  transportChartStatus,
  remotenessChartStatus,
  ageGroupChartStatus,
  ageGroupHeatmapStatus
];

const filterState = { sex: "All", area: "All" };
let trafficRows = [];

function showError(statusElements, message) {
  statusElements.forEach(element => {
    element.classList.add("is-error");
    element.textContent = message;
  });
}

function setFiltersEnabled(enabled) {
  filterButtons.forEach(button => {
    button.disabled = !enabled;
  });
  if (filterReset) {
    filterReset.disabled = !enabled;
  }
}

function describeFilters() {
  const parts = [];
  if (filterState.sex !== "All") {
    parts.push(filterState.sex.toLowerCase());
  }
  if (filterState.area !== "All") {
    parts.push(filterState.area);
  }
  return parts.length ? parts.join(", ") : "all traffic injuries";
}

function updateFilterButtons() {
  filterButtons.forEach(button => {
    const isActive = filterState[button.dataset.filter] === button.dataset.value;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });
  if (filterReset) {
    filterReset.hidden = filterState.sex === "All" && filterState.area === "All";
  }
}

function setFilter(name, value) {
  if (filterState[name] === value) {
    return;
  }
  filterState[name] = value;
  applyFilters();
}

function applyFilters() {
  const matchesSex = row => filterState.sex === "All" || row.sex === filterState.sex;
  const matchesArea = row => filterState.area === "All" || row.remoteness === filterState.area;

  const filteredRows = trafficRows.filter(row => matchesSex(row) && matchesArea(row));
  const remotenessRows = trafficRows.filter(matchesSex);

  const { annual, ageGroups, ageGroupYearCounts, transportModes } = summariseTrafficRows(filteredRows);
  const { remotenessAreas } = summariseTrafficRows(remotenessRows);
  const total = d3.sum(annual, d => d.count);
  const label = describeFilters();

  updateFilterButtons();

  window.renderHospitalisationChart(annual);
  window.renderTransportChart(transportModes);
  window.renderRemotenessChart(remotenessAreas, {
    selectedArea: filterState.area,
    onSelect: area => setFilter("area", area)
  });
  window.renderAgeGroupChart(ageGroups);
  window.renderAgeGroupHeatmap(ageGroupYearCounts);

  chartStatus.textContent = `Showing ${annual.length} annual totals for ${label}.`;
  transportChartStatus.textContent = `Showing the ${transportModes.length} highest-volume road-user types for ${label}.`;
  remotenessChartStatus.textContent = filterState.area === "All"
    ? `Showing ${remotenessAreas.length} remoteness categories. Click a bar to filter the dashboard by area.`
    : `${filterState.area} is selected. Click it again to show all areas.`;
  ageGroupChartStatus.textContent = `Showing ${ageGroups.length} age groups for ${label}.`;
  ageGroupHeatmapStatus.textContent = `Showing yearly counts across ${ageGroups.length} age groups for ${label}; records with missing age groups are excluded.`;

  if (filterSummary) {
    filterSummary.textContent = `${d3.format(",")(total)} hospitalisations, 2011–2021 · ${label}`;
  }
}

if (typeof d3 === "undefined") {
  const message = "D3.js could not be loaded. Check your internet connection and reload the page.";
  showError([...hospitalisationStatuses, stateTerritoryChartStatus], message);
  setFiltersEnabled(false);
} else {
  setFiltersEnabled(false);

  filterButtons.forEach(button => {
    button.addEventListener("click", () => setFilter(button.dataset.filter, button.dataset.value));
  });

  if (filterReset) {
    filterReset.addEventListener("click", () => {
      filterState.sex = "All";
      filterState.area = "All";
      applyFilters();
    });
  }

  loadHospitalisationData()
    .then(({ rows }) => {
      trafficRows = rows;
      setFiltersEnabled(true);
      applyFilters();
    })
    .catch(error => {
      console.error("Unable to load the hospitalisation charts:", error);
      showError(hospitalisationStatuses, "Chart data could not be loaded. Open this page through a local web server and check the data file.");
      if (filterSummary) {
        filterSummary.textContent = "Filters are unavailable because the data could not be loaded.";
      }
    });

  loadStateTerritoryData()
    .then(data => {
      stateTerritoryChartStatus.textContent = `Showing hospitalisation totals for ${data.length} states and territories. Hover a state for details.`;
      return window.renderStateTerritoryMap(data);
    })
    .catch(error => {
      console.error("Unable to load the state and territory map:", error);
      showError([stateTerritoryChartStatus], "Map data could not be loaded. Open this page through a local web server and check the data and map files.");
    });
}
