# KIRO app source

The live app is one page (`dist/index.html`). It is now built from small parts in `src/`.

- `src/manifest.json` lists the parts in order.
- `src/js/` holds the app code, one file per area (billing rules, printing, staff, reports...).
- `src/css/` holds the styles. `@@ROOT275@@` stands for a long `:root:root...` chain and is expanded by the build.
- `src/html/` holds the page shell.

Build: `python3 build.py` → `dist/index.html`.
Tests: `python3 tests/test_core.py $PWD/dist/index.html` (core flows) and
`python3 tests/sweep.py OLD.html NEW.html` (every main screen must look the same after a clean-up).
Tools: `tools/deadcode.js` finds code nothing can reach; `tools/resplit.py` writes an edited app script back into parts.

15 Dec 2026 clean-up: removed the old PC owner dashboard, the old live Tables/Delivery cards, the old hero/wave
charts and 70 other functions and button handlers that nothing could reach (about 720 lines). No screen changed.
