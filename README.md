# DressUp

DressUp builds a catalogue of the clothes you own, then suggests two outfits for each day of the week and shows which pieces would add most to your wardrobe.

## Run it locally

```bash
npm install
npm run dev
```

Open http://localhost:3000 and choose **Try a sample wardrobe**. No accounts or keys are needed: without `DATABASE_URL` the app keeps its data in `.data/`, using an embedded Postgres. To use Gmail or read photos, copy `.env.example` to `.env.local` and fill it in.

## Deploy on Vercel

1. In Vercel, choose **Add New > Project** and import this repository.
2. In the project's **Storage** tab, create a **Neon** Postgres database and connect it. This sets `DATABASE_URL`.
3. In **Settings > Environment Variables**, add:

   | Name | Value |
   | --- | --- |
   | `BETTER_AUTH_SECRET` | A long random string, from `openssl rand -base64 32` |
   | `BETTER_AUTH_URL` | Your production address, for the Production environment only |
   | `ANTHROPIC_API_KEY` | Your Claude API key |
   | `AI_ALLOWED_EMAILS` | The Google addresses allowed to use AI, separated by commas |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | From the next section |

4. Redeploy. The build creates and updates the database tables itself.

Preview deployments run migrations too, so give them their own database branch in the Neon integration's settings.

## Connect Google

1. In the [Google Cloud console](https://console.cloud.google.com/), create a project and enable the **Gmail API** and the **Google Calendar API**.
2. Set up the consent screen as **External**, leave it in **Testing**, and add your own address as a test user.
3. Add the scopes `gmail.readonly` and `calendar.events.readonly`.
4. Create an OAuth client of type **Web application** with these redirect addresses:
   - `http://localhost:3000/api/auth/callback/google`
   - `https://YOUR-DOMAIN/api/auth/callback/google`
5. Copy the client ID and secret into the environment variables.

While the consent screen is in Testing, only listed test users can connect, and Google asks them to reconnect every seven days. Opening Gmail access to the public requires Google's restricted-scope review, which includes a security assessment.

## How it works

- **AI reads, rules decide.** A model turns receipts and photos into structured garments (`lib/extract.ts`). Choosing outfits is ordinary code (`lib/stylist/engine.ts`): fast, free, testable and able to explain itself.
- **Outfits** are scored on warmth against the feels-like temperature, dress level, rain, colour, and how recently you wore each piece. Weekends are more casual, and meeting titles such as "client" or "interview" raise the dress level (`lib/stylist/occasion.ts`). Calendar entries are never sent to the model or stored.
- **Gaps** come from adding each of a list of staples to your wardrobe and measuring how much your outfits improve (`lib/stylist/gaps.ts`). The shop links are searches, not product picks.
- **Imports wait for review**, because receipts include gifts and returns. Return emails are matched to purchases (`lib/receipts.ts`) and flag the item; nothing is removed without you.
- **Privacy.** Google tokens are encrypted in the database. The text of matching order emails is sent to the model, and only the clothing details are stored.

## Checks

```bash
npm test
npm run typecheck
```

After changing `lib/db/schema.ts`, run `npm run db:generate` and commit the new file in `drizzle/`.

## Not built yet

Budgets, sales and real product picks; background syncing; separate photo storage (thumbnails are kept in the database); learning from outfits you reject. Forecasts come from [Open-Meteo](https://open-meteo.com/), whose free service is for non-commercial use.
