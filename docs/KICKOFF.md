# First prompt to paste into Claude Code

Read CLAUDE.md fully. We're starting phase 1 (data proof of concept).

1. Propose the project layout (backend/, frontend/ later, data/, docs/) and set up the Python FastAPI backend skeleton with a Docker Compose Postgres (pg_trgm enabled), Alembic and pytest. Make it work on Windows.
2. Check data/raw/ddinter/. If the DDInter CSVs are there, inspect their real columns and tell me what they contain before writing the importer. If they're missing, tell me exactly which files to download from https://ddinter.scbdd.com/.
3. Create the schema from CLAUDE.md as migrations.
4. Write the DDInter importer, then a small seed of ~20 ingredients and ~10 Indian brands (including Dolo 650, Crocin, Combiflam, Pan 40, Pan-D) to start.
5. Implement check_interactions() with the three outcomes, and tests for the hard cases listed in CLAUDE.md.

Ask me before adding anything outside phase 1.
