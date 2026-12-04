// SPDX-License-Identifier: GPL-3.0-only
export const TRIP_MASS_ORACLE={
  id:"classic-2014.trip-mass.1",profile:"classic-2014",profileVersion:1,harnessVersion:1,procedure:"collision.mass-modifier",
  source:{publication:"classic-2014",sha256:"6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f",pdfPages:[19],printedPages:[19]},
  review:{author:"Codex original-page review, 2026-12-04",independentChecker:"Independent motion/oracle source reviewer, 2026-12-04",status:"bounded-source-approved"},
  units:{mass:"whole pounds",modifier:"dimensionless"},geometry:null,randomness:[],
  rules:{schemaVersion:1,profileId:"legacy-alpha",profileVersion:1,conformance:"unverified",equipmentVersion:0},
  initial:{tripId:"departure-one",mass:4001,expectedModifier:1},
  choices:[{owner:"GM",action:"Record confirmed departure mass between encounters",mass:4001},{owner:"GM",action:"Explicitly record a new departure",mass:4000}],
  changedCurrentEstimates:[4000,2000],retainedModifier:1,replacement:{tripId:"departure-two",mass:4000,expectedModifier:2/3},
  limits:"Original selected workflow example derived before implementation, not a printed example. Explicit authority, positive whole-pound admission and replacement boundaries are application policies. No auto load-mass assessment, universal cargo exemption, vault association, complete collision workflow, historical replay or certified runtime profile is established."
};
