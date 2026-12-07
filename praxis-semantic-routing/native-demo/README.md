# Native semantic routing replay dashboard

This static dashboard replays the four receipt-verified native classifier cases from a completed Kubernetes qualification. It reads the saved, content-minimized evidence file and performs no inference requests. The generation responses are simulated by vLLM VCR.

## Start the dashboard

Prerequisite: Python 3.8 or later.

From this directory, run:

```sh
./serve.sh
```

Open <http://127.0.0.1:4184/>. The server binds only to loopback. Set `PORT` to use another free local port. Stop it with Ctrl-C.

Select a scene, click **Replay request**, and inspect the ranked cosine similarities, highlighted backend, independent receipt, and request ledger. Use **Reset requests** to clear the local ledger. Replay and reset are browser-only actions; neither sends inference traffic.

The four scene names are **Factual question · full history**, **Math proof · full history**, **Math proof · final message only**, and **Streaming response**. The first three show the same final user message with different supplied context. The dashboard identifies earlier context separately from the exact final message.

## Evidence and scope

`public/evidence.json` is checked against the raw Kind receipts, source revisions, lockfiles, classifier artifacts, and running Pod image IDs before it is copied here. It contains no message bodies or credentials. Do not replace it with the historical llm-d replay or hand-edit receipt values.

The native run used Praxis AI `c4b2b351a2a99b71a9e9a655513cd36cbf471ac1`, Praxis Core `54aa640de5bb9ac9401e73d2981a197a83f41e00`, and the standalone classifier `350b5e07223dd9c2a77276909ccf340258959da6`. The native Kubernetes inventory had no llm-d components. Synthetic Basic Auth and simulated generation qualify the tested integration and transport only; they do not qualify production authorization or generation-model quality. Native listener rollback and deployed HTTP/2 sibling-stream cancellation were not tested.

See the task evidence report and source lock for the complete matrix, image identities, and reproduction commands.
