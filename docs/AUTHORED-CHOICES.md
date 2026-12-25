# Authored choice preview

The GM viewer can preview an optional, proposed field on a frozen GM artifact payload.

```json
{
  "gmChoices": {
    "version": 1,
    "choices": [
      { "id": "open", "label": "Open the gate", "deliveryText": "The gate opens." }
    ]
  }
}
```

The artifact supplies the checkpoint ID and title. Choice IDs must be unique within it. Unknown versions, incomplete choices and broken shortcuts are ignored. Text is rendered as plain text.

This is a proposed producer contract. The current AMBA runtime accepts PF2e degree IDs only. General choices remain read-only until AMBA publishes the field, pins and validates the choice catalog, and supports recording and correcting its IDs. The viewer never reads draft content or writes authored data.
