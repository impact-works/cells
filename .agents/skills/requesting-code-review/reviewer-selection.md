# Choose a reviewer

When delegation is available and authorised, prefer a fresh reviewer from a
different model provider than the author of the work. For a task, compare
with the implementer's provider. For a branch, first look for a provider
that did not implement any of it. If several providers implemented the
branch and each available provider contributed, prefer a provider different
from the author of the highest-risk changes. Use the actual model provider
when known, since different harnesses can run models from the same provider.

Use a mid-tier model for routine task reviews and a cheaper model for small
scoped re-reviews. For a whole-branch review or a change that requires
substantial judgment, choose the most capable model among suitable
alternatives. For example, if Codex Sol implemented the work, try Claude
Opus for whole-branch review when it is available. If no suitable model
from a different provider is available, use a fresh reviewer from the
same provider at the appropriate tier. When delegation is unavailable,
follow the calling skill's fallback.

In BB, read the author or implementer thread's provider via
`bb thread show <thread-id> --json`. Check available providers and exact model
IDs for the review checkout with `bb provider list --environment <id>` and
`bb provider models <provider-id> --environment <id>`. To switch providers,
use the existing review prompt and evidence when starting a fresh child.

```sh
bb thread spawn --parent-self --project "$review_project_id" \
  --environment "$review_environment_id" --provider "$review_provider_id" \
  --model "$review_model_id" --title "$review_title" --prompt-file "$review_prompt"
```

Use the same checkout as the implementation so the prompt's file paths
resolve. Keep the calling skill's review scope and number of reviewers.
Record the provider and model with the review result, along with any
same-provider fallback.
