const BUILDINGS = [
  { id: "gate", name: "Main Gate" },
  { id: "seecs", name: "SEECS" },
  { id: "nbs", name: "NBS" },
  { id: "library", name: "Central Library" },
  { id: "smme", name: "SMME" },
  { id: "sada", name: "SADA" },
  { id: "cafe", name: "Concordia Café" },
  { id: "hostels", name: "Hostels" },
  { id: "sports", name: "Sports Complex" }
];

const ISSUE_TYPES = {
  "no-signal": { label: "No signal", weight: 50 },
  drops: { label: "Keeps disconnecting", weight: 35 },
  slow: { label: "Very slow", weight: 25 },
  login: { label: "Login portal fails", weight: 20 }
};

const DEVICES = {
  laptop: "Laptop",
  phone: "Phone",
  tablet: "Tablet",
  other: "Other"
};

// Sample records now live on the server: see api/bootstrap.php (seed) and schema.sql.
