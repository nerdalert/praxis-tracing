# Praxis semantic routing demo

The dashboard adapts the header, status strip, component cards, decision table,
and request ledger pattern from the Dynamo and weighted demos. Its four views
show recorded requests from a single Kind qualification. Choose a
conversation and click **Start request** to animate the recorded phases,
reveal the classifier ranking and receipt, and populate the ledger. **Reset
requests** clears presentation state. Controls send no live traffic. VCR backends simulate generation. The classifier was real.

Run the static preview with `./scripts/serve.sh` and open
`http://127.0.0.1:4183`. The dashboard has no build step or runtime package
dependencies. `PORT` overrides the loopback port.

## Evidence and refresh

The supplied evidence is from run `20261206T-trusted-pilot-final-27992ee4` at AI
`27992ee4` and core `54aa640d`. The run includes the history-validation timeout and remote-status fallback fixes. Export replays with:

```bash
python3 scripts/export-evidence.py /path/to/passing/kind-run public/evidence.json
```

The exporter reads only the reviewed synthetic fixture cases and projects
ranked labels, timings, the selected model, and redacted receipt fields.
Raw histories, auth headers, and base64 request bodies stay in the task
evidence directory. The standalone streaming proof is a distinct request.

For a new qualification use `scripts/refresh-from-kind.sh --run-kind` from
this checkout, or point `SEMANTIC_ROUTER_TASK_ROOT` to the original task.
Review the exact run and its source locks before refreshing the replay.
The separately cloned Traffic Theater project holds the seven-slide deck,
narration, and browser rehearsal under `examples/praxis-semantic-routing/`.
