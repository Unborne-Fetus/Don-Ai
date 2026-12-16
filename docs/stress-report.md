# Don AI stress pass

The same-site Pages release was the baseline. Testing used synthetic prompts and documents with fresh Chromium profiles at phone and desktop widths.

| Area | Baseline observation | Change |
| --- | --- | --- |
| Same-site delivery | Both profiles completed with every off-site browser request blocked. Forcing one failed model-part request produced one retry. Reloading the page fetched zero additional weight parts for the already cached profile. | Retained the verified, resumable asset path. Older cached entry modules in the Pages artifact now point to that path too. |
| Math | All 1,024 seeded arithmetic and single-variable algebra cases passed, but natural-language percentages, multiplication, discounts, bill splits, roots, unit conversions, and conversational equations were routed to the language model. | Added strict local routes for those requests and for expressions such as 2x + ln(4). Unsupported or ambiguous expressions are not assigned invented values. |
| Writing content | Neither browser model met both requested content checks for any of the three open-ended stress prompts (bridge loads, a supplied-facts rewrite, and a thank-you text). The larger model was sometimes closer; the compact model invented details in several replies. | Added exact no-new-facts rewrites, a constrained thank-you route, and additional grounded factual subjects including bridges, autumn leaves, seasons, evaporation, and rust. Free-form generation still has limitations. |
| Cutoffs and corrupted text | A user’s Windows screenshot showed mixed-language garbage while output was streaming. Earlier screenshots showed output cut mid-sentence. The tested CPU runs did not reproduce the graphics-path failure. | Hosted inference uses the tested CPU/WASM path; output is buffered, screened, and only then shown. Paragraphs stop at a complete sentence or ask for a rephrase instead of displaying an unfinished fragment. |
| Model choice | Compact was the default on phones; desktop used the larger model. | Contact settings make both profiles selectable. Selecting a profile does not download it until a request actually needs generation; already saved model parts remain cached. An interrupted larger-model load falls back to compact on the next open. |

These changes do not turn the small local models into a general-purpose fact checker. The calculator and source-preserving paths should be preferred where accuracy is important.
