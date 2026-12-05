# Voltage_v1
A multi-device WhatsApp bot (Node.js, Express, Baileys) with a pairing dashboard, Gemini/Claude AI and a support assistant.

## Setup
1. `cp .env.example .env` and fill it in (never commit `.env`). Set `VOLTAGE_PAIRING_SECRET` and your `VOLTAGE_OWNER_NUMBER`.
2. `npm install && npm start`, open the dashboard, enter the secret and your number, then link the pairing code in WhatsApp > Linked devices.

## Commands (default prefix `.`)
| command | who | what |
|---|---|---|
| menu, ping, status, about, owner, whoami | everyone (public mode) | info |
| ai / gemini / claude `<question>` | everyone (public mode) | AI answer |
| setprefix `<symbol>`, mode `private\|public` | owner | change settings (saved to `database/settings.json`) |
| vault add/list/del/clear | owner | private notes (`database/vault.json`) |

Private mode (default): only the owner is answered. The owner is the linked account itself or `VOLTAGE_OWNER_NUMBER`.
On Render the free disk is wiped on restart, so the WhatsApp session (`auth/`) and saved settings need a Render Disk to persist.
