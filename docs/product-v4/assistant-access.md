# Assistant integration (MCP)

An outside AI client connects to `/mcp` and works with one person's records. This describes what stands between it and
those records. Built **2026-11-27** (D-072), on the server inherited from upstream (`packages/mcp`).

## Layers, in order

| Layer          | What it does                                                                                                    |
| -------------- | --------------------------------------------------------------------------------------------------------------- |
| Authentication | API key or OAuth bearer token only. Cookies are removed before the request is read. Foreign origins are refused |
| Rate limits    | 600 requests a minute per client address and per account                                                        |
| Scopes         | `read`, `write`, `delete` from the key or the consented OAuth scopes, checked again by the API procedure        |
| Ownership      | Every procedure filters by the account behind the credential                                                    |
| Owner's limits | Per kind of action and per tool (below). Can only narrow what the credential allows                             |
| Redaction      | Contact details replaced in tool, resource and prompt results, unless the owner turns it off                    |
| Audit          | One line per call: name, kind, result, credential type, time. No arguments or results. 90 days                  |

## The owner's limits

Settings → Developer → Assistant access. Defaults for every account:

| Setting                           | Default | Covers                                                       |
| --------------------------------- | ------- | ------------------------------------------------------------ |
| Add records                       | On      | Tools not marked read-only                                   |
| Change or delete existing records | Off     | Tools marked destructive                                     |
| Act outside this account          | Off     | Tools marked open-world: publishing, AI providers, web calls |
| Hide contact details              | On      | Replaces addresses and phone fields; refuses PDF links       |

A single tool can be approved or blocked; blocking wins. A refused call tells the assistant to tell the user, and shows
in the log with an Allow action. Changes are accepted only from a signed-in browser: a key or token gets `403`, and the
settings routes are not tools. A saved policy that can't be read grants nothing beyond reading.

Approval is **per tool, not per call**: once a tool is allowed, the assistant uses it without asking again.

## What changes for existing connections

Before this, a full-access key could edit, delete and publish. It now cannot until the owner switches the kind on.
Resume edits (`apply_resume_patch`, `update_resume`) are marked destructive and open-world, because a public resume
changes for its visitors, so they need both switches or a per-tool approval. A few list tools are marked destructive
by upstream because they also clean up expired items (for example `api_documents_list`).

## Limits

- Redaction matches email addresses in any text, and phone numbers only in fields named `phone`, `mobile` or similar. A
  number written inside prose, a name, a postal address or a profile link is passed through.
- It protects against over-sharing, not against a hostile client that also has write access, which could move a value
  into another field.
- Files an assistant is given a link to are not redacted. The three PDF link tools are refused while hiding is on.
- The REST API is not covered by these limits. A client given an API key can call it directly: use a read-only key if
  that matters.
- Tested with protocol requests (`guard.test.ts`, `assistant-access.spec.ts`). No third-party assistant product has
  been connected.
