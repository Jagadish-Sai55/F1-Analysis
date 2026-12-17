import circuitsData from "@/data/circuits.json";

export interface CircuitInfo {
  id: string;
  gpNames: string[];
  circuitName: string;
  location: string;
  country: string;
  countryCode: string;
  lengthKm: string;
  distanceKm: string;
  firstCompeted: number;
  laps: number;
  glb: string | null;
}

const CIRCUITS: CircuitInfo[] = circuitsData as CircuitInfo[];

export function findCircuitForRace(
  gpName: string,
  location: string
): CircuitInfo | null {
  const normGp = gpName.toLowerCase().trim();
  const normLoc = location.toLowerCase().trim();

  // 1. Prefer exact location match (e.g. Madrid vs Barcelona for Spanish Grand Prix)
  if (normLoc) {
    for (const circuit of CIRCUITS) {
      if (normLoc.includes(circuit.location.toLowerCase())) {
        return circuit;
      }
    }
  }

  // 2. Match against gpNames or country
  for (const circuit of CIRCUITS) {
    for (const alias of circuit.gpNames) {
      const normAlias = alias.toLowerCase();
      if (normGp === normAlias || normGp.includes(normAlias)) {
        return circuit;
      }
    }
    if (normLoc && normLoc.includes(circuit.country.toLowerCase())) {
      return circuit;
    }
  }
  return null;
}
