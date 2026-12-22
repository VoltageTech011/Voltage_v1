# Voltage_v1
A multi device WhatsApp bot. Send `.menu` for commands.

## Render setup
1. Web Service: build `npm install`, start `npm start`, Node 22 or newer.
2. Environment: copy the names in `.env.example`. Use a new pairing secret.
3. `DATABASE_URL`: a Postgres connection string. Without it the session is lost on restart.
   Render's free Postgres expires after 30 days.
4. Free services sleep after 15 minutes without incoming traffic. Point an uptime
   monitor at `/api/health` every 10 minutes.
5. Open the site and pair with your number and secret.

`VOLTAGE_MODE=private` lets only you run commands; others can still use `.menu`, `.shop`
and `.order` in direct chat. Edit prices in `data/shop.json`.

`.ai`, `.claude` and `.web` send text to a third-party gateway. Don't send private data.
