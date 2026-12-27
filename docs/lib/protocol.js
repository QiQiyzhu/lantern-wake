// Frozen before evaluating the holdout. Coverage is the finite chart and policy set,
// uncertainty comes from re-sampling complete seed blocks, not from online users.
export const PROTOCOL=Object.freeze({
  name:'LW-01',version:'1.0',calibrationStart:500,calibrationN:128,
  offset:20261228,blocks:512,roles:3,boards:12,resamples:2000,bootSeed:82147,
  changed:[5,6,9,10,11,12],
  primary:'win share, equal weight for each chart and each of the three fixed scripts',
  guardrails:['sunk share','turns per run','perfect route for every real chart','unchanged outcomes for six controls'],
  limitations:['synthetic play only','paired parameter evaluation, not a live randomized test','holdout seeds, not holdout maps or unseen behavior policies']
});
export const layout=['outcome','turns','hull','last_cell','lanterns','first_pickup_turn','all_pickup_turn','first_damage_turn','damage_exposure','surges','blocked_hits','damage_dealt','hex_steps','repeat_landings','pearls','chest'];
export const calibration='tune-500-627';
export const caution='The same twelve charts are evaluated by three scripted agents. Scripts are not players.';
