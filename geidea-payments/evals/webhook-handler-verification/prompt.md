---
tags: [geidea]
max_turns: 30
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

Geidea is sending callbacks to my Node/Express app at POST /webhooks/geidea after payments. Write the handler that marks the order as paid in our database (assume an Orders model with findById(id) and update methods; our order id is what we sent as merchantReferenceId). Make it production-safe.
