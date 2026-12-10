---
name: Silver.Vy project context
description: The user's stated context for Silver.Vy and future model choices.
---

Silver.Vy is an educational project, not a commercial one. The user asked not to reject model candidates solely because they are non-commercial.

**Why:** the user stated this directly while discussing virtual try-on model options.

**How to apply:** when evaluating models for Silver.Vy, consider non-commercial research models eligible for this educational project, while still respecting their actual access, use, and hosting constraints.

For the educational catalog, the user permits simplifying composition/specification requirements and inventing conditional product details instead of sourcing a fully documented commercial collection.

**Why:** the user clarified that this is a study project, not a real business website, and said that many conditional details can be made up.

**How to apply:** use coherent fictional product specifications when useful, identify them as demonstration data, and do not present them as measured physical accuracy. Use generated or otherwise permitted media rather than assuming educational use removes all third-party rights.

The project is for a diploma, and the user requires rigorous, carefully justified correctness despite allowing conditional catalog details.

**Why:** the user explicitly clarified that this is for their diploma and everything must be carefully measured and correct.

**How to apply:** distinguish designed demo specifications from empirical measurements, document formulas and limitations, and test reproducibility instead of claiming unverified physical accuracy. Treat input ranges as software support limits, not claims about what bodies can be; derive circumference limits from the full chart and keep profile, lab, API, and schematic validation aligned.

The clothing direction is men's oversized apparel in natural tones such as beige, brown, white, and blue, without garment logos. Virtual try-on should cover clothing except shoes, including tops and bottoms.

**Why:** the user stated these as product requirements for the try-on catalog.

**How to apply:** preserve this direction when proposing or creating replacement catalog garments and when deciding which apparel categories to support.

The user has already tried FitVTON and found its resource requirements too high. A separate GPU service cannot be arranged; use free IDM-VTON or another genuinely available free alternative.

**Why:** the user explicitly ruled out a separate GPU service after the FitVTON trial.

**How to apply:** do not repeatedly propose paid GPU hosting as the solution. Investigate free controls and state their limits rather than claiming metric accuracy from an appearance model.

Current laboratory fields must determine generation; profile values are only an initial source of measurements.

**Why:** the user explicitly emphasized that parameters entered in the laboratory must be accounted for in size-based try-on.

**How to apply:** never substitute stored profile measurements for the user's visible edited laboratory values.

Sleeve-control examples must include small people with short arms, not only an average-height reference subject. The user expects XL on someone who normally wears XS to be capable of covering the whole palm.

**Why:** the user explicitly rejected nearly identical sleeve examples and described this real-world oversized-fit scenario.

**How to apply:** check small-body scenarios and shoulder drop when assessing the result. Do not exaggerate the catalog's grading just to manufacture a visible difference, and do not present calculated hand coverage as observed photo accuracy.

The user prefers the earlier detailed, separate left/right cuff instructions that gave a closer sleeve result; improve body-volume guidance independently.

**Why:** the user compared generated photos and said that version's sleeves were closer to real life, while larger sizes still lacked enough volume.

**How to apply:** preserve per-arm cuff targets when tuning the torso silhouette; do not compress both cuffs into one shared instruction.

Larger selected sizes must retain visibly larger garment volume in generated images, not only longer sleeves, in line with the measured ease at chest, waist, and hips.

**Why:** the user reported that the XL output lost the expected increase in volume despite larger garment measurements.

**How to apply:** compare torso silhouette as well as sleeve length across sizes; numeric ease alone does not prove the generated volume is correct.

In the user's November 13 XS/XL comparison, sleeve differences became more visible but still looked too short and unnatural against the calculated hand coverage.

**Why:** the user supplied both generated images and the matching size chart and asked for a reality check.

**How to apply:** treat increased visual difference as partial compliance only; compare each cuff to the target fraction of the hand on both arms.

The temporary forearm-extension conditioning produced glove-like hands in the user's Render outputs and was judged worse than the previous result.

**Why:** the user supplied the generated images after this experiment.

**How to apply:** do not re-enable synthetic forearm conditioning for IDM-VTON without a live, user-reviewed preview; avoid trading natural hands for measured cuff coverage.

In a 140 cm wearer test, trousers appeared in the generated coat image even though they were absent from that test's input photo; treat them as model hallucination, not preserved source clothing.

**Why:** the user explicitly corrected a previous attribution of the trousers.

**How to apply:** compare short-person, long-coat outputs with their exact input photos and classify newly appearing trousers as a generation failure.

GitHub commits for Silver.Vy must be authored by SilverVy.

**Why:** the user explicitly said all commits should come from their GitHub account.

**How to apply:** before pushing, verify the author and committer names on the outgoing commit; if necessary, consolidate unpublished local commits before sending.

The Silver.Vy project did not have an original task board; any board created for the project reports must be labeled as a retrospective reconstruction.

**Why:** the user stated that they had not created the board and asked for a sufficiently detailed reconstructed version for the reports.

**How to apply:** distinguish planned dates from verified completion dates, identify the evidence behind each status, and do not present inferred assignments or dates as an original record.

Generation of the denim jacket, bomber, cotton shirt, and linen shirt must follow the selected-size hem length even when it falls below the wearer's waist or hips; a short reference image must not cap it.

**Why:** the user explicitly reported that these garments stayed too short in generated images despite having no intended length restriction.

**How to apply:** use the selected-size geometry as the hem target and avoid prompts that preserve a cropped source length; explain that IDM-VTON may still ignore the mask.
