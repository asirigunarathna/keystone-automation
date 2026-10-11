# External review shared by the owner (2026-10-11): requirements-to-implementation verification

Tools that validate whether the implementation actually satisfies the requirements, not just tools that scan code for bugs, security issues or code smells: requirements-to-implementation traceability, specification conformance and automated verification. The ideal tool compares each requirement against the code, tests, API contracts and runtime behaviour, then identifies what is implemented, partially implemented, missing or implemented incorrectly.

Named by the review: Mantira, Trace.Space, ReqTracer, RequirementMatrix. Validation by Keystone: Trace.Space and RequirementMatrix exist (marketplace listings); Mantira could not be found; ReqTracer is a 2006–2009 Java tool on SourceForge, the VS Code approach is a university thesis.

Example: for REQ-104 "the API must reject expired tokens" the tool finds the implementation, inspects the expiration check, identifies tests covering expired tokens, runs them, and reports Implemented, Partially implemented, Missing or Unverified with evidence. A code reference alone is not proof of correctness. The stronger capability combines requirements traceability with executable verification and evidence-backed status reporting, with bidirectional traceability and acceptance criteria coverage.
