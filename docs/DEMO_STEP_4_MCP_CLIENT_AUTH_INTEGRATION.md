# Step 4 - MCP Client Integration with AuthN/AuthZ

## Outcome

A general-purpose MCP client can connect to your MCP server and invoke tools/resources with proper authentication and authorization boundaries.

## User flow

1. Open "MCP Access" page in Admin Panel.
2. Create/select an OAuth client or API key profile.
3. See granted scopes and audience.
4. Use a guided "Connect MCP Client" wizard.
5. Run a sample tool/resource call and view result in UI.

## Integration target

Pick one primary client for the demo (and keep one backup):

- Primary: Cursor MCP client setup
- Backup: Claude Desktop MCP config

## Security model to demonstrate

- Authentication:
  - OAuth bearer for scoped user/machine access
  - optional API key mode for bootstrap/admin only
- Authorization:
  - scope-based enforcement per MCP tool/resource
  - explicit deny result for missing scope
- Auditing:
  - who invoked what
  - when
  - with which scopes

## UI to build

- Filament page: `MCP Access`.
- Sections:
  - token/key issuance
  - scopes preview
  - example calls (`discovery`, `analytics`, selected tools)
  - auth failure diagnostics

## Backend work

- Ensure auth-server clients include required MCP scopes.
- Ensure mcp-server validates issuer/audience/secret consistently.
- Add normalized audit log for MCP requests.
- Provide machine-readable quickstart snippets per client.

## Acceptance criteria

- MCP client can authenticate and run at least one read + one action call.
- Missing scope returns clear forbidden error.
- Admin UI shows request/result/audit entries.
- Entire setup can be completed from docs + UI in under 10 minutes.

## Deliverables

- Filament `MCP Access` page.
- MCP client setup docs for chosen primary client.
- End-to-end auth/authz validation checklist.

Detailed implementation guide:

- `docs/MCP_CLIENT_CONNECTION_GUIDE.md` (includes full tool catalog and usage)
