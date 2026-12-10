# Silver.Vy figure alignment and markers

Implementation record:

- Garment-local shoulder join is `8 cm + shoulderDropCm` from the high-point datum.
- Figure arms begin at the torso shoulder edge and use a normalized shoulder-to-cuff axis.
- Measurement-line lengths and badge positions are exposed as SVG data attributes for deterministic tests.
- The source changes are in `server/public/fit-schematic-upper.js`; regression coverage is in `tests/fit-schematic-geometry.test.js` and `tests/fit-schematic.test.js`.

Verification completed: `npm test` and `npm run test:browser`.
