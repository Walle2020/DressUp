# DressUp

DressUp builds a catalogue of the clothes you own, suggests two outfits each day, and finds real products for the pieces that would add most to your wardrobe.

## Run it locally

```bash
npm install
npm run dev
```

Open http://localhost:3000 and choose **See an example**. No accounts or keys are needed: without `DATABASE_URL` the app keeps its data in `.data/`, using an embedded Postgres. To use Gmail or read photos, copy `.env.example` to `.env.local` and fill it in.

## Deploy on Vercel

1. In Vercel, choose **Add New > Project** and import this repository.
2. In the project's **Storage** tab, create a **Neon** Postgres database and connect it. This sets `DATABASE_URL`.
3. In **Settings > Environment Variables**, add:

   | Name | Value |
   | --- | --- |
   | `BETTER_AUTH_SECRET` | A long random string, from `openssl rand -base64 32` |
   | `BETTER_AUTH_URL` | Your production address, for the Production environment only |
   | `ANTHROPIC_API_KEY` | Your Claude API key |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | From **Connect Google** |

   Anyone who signs in can use AI, which is billed to your key. Guests cannot. Each person can have 1,000 emails and 1,000 photos read per calendar month (`lib/quota.ts`). Set a monthly spend limit in the Claude Console too, since the number of people is not limited.

   To earn from the Shop page, also add the `SHOPIFY_` values described under **Earn from the Shop page**.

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

Signing in asks for Gmail in the same step, and the scan starts as soon as the person is back. Calendar is optional, under You.

While the consent screen is in Testing, only listed test users can connect, and Google asks them to reconnect every seven days. Opening Gmail access to the public requires Google's restricted-scope review, which includes a security assessment.

## Connect Hotmail and Outlook

Off until these two settings exist. It covers personal addresses such as hotmail.com, outlook.com, live.com and msn.com, not work or school accounts.

1. You need a Microsoft Entra directory. If you have none, a free [Azure account](https://azure.microsoft.com/free) creates one; nothing in it has to be paid for.
2. In the [Entra admin center](https://entra.microsoft.com), open **Entra ID > App registrations > New registration**. Call it DressUp and, under **Supported account types**, choose **Personal accounts only**.
3. Under **Redirect URI**, choose **Web** and enter `https://YOUR-DOMAIN/api/auth/callback/microsoft`. Add `http://localhost:3000/api/auth/callback/microsoft` later for local use.
4. Copy the **Application (client) ID** into `MICROSOFT_CLIENT_ID`.
5. Under **Certificates & secrets**, create a client secret and copy its **Value**, not its ID, into `MICROSOFT_CLIENT_SECRET`. It is shown once and expires after at most two years, so note the date.
6. Under **API permissions**, add **Microsoft Graph > Delegated > Mail.Read**, then redeploy.

Signing in asks to read mail in the same step. Mail is read through Microsoft Graph (`lib/outlook.ts`): subjects first, then only orders and returns. A Microsoft account can be made with any address, so only addresses Microsoft hands out are accepted (`lib/microsoft-account.ts`).

## Sign in without Google

People with iCloud, Outlook or any other address can sign in with a six-digit code sent by email. "Another email" appears beside Gmail and iCloud Mail once this is set up.

1. Create a [Resend](https://resend.com) account and verify a domain you own there. A `vercel.app` address cannot send email.
2. Create an API key that can only send, and add it to Vercel as `RESEND_API_KEY`.
3. Set `EMAIL_FROM` to an address at that domain, such as `DressUp <hello@yourdomain.com>`, then redeploy.

Each address can ask for 5 codes an hour, and each network for 15 (`lib/sign-in-code.ts`). A code works for 10 minutes and 3 tries. These accounts start with photos and the tick list, and can still connect a Gmail address, which may differ from the one they signed in with.

## Receipts in iCloud Mail

Nothing to set up. Apple has no approval page an app like this can use, so someone creates an [app-specific password](https://support.apple.com/en-us/102654) and pastes it under **Your order emails**. DressUp scans three years of orders once over IMAP (`lib/icloud.ts`), using the password for each request and never saving or logging it. Six wrong passwords in an hour block further tries.

"iCloud Mail" also lets people in without Google (`/icloud`). Apple accepting the password proves the address is theirs, so it signs them in and starts the scan. Sign-ins last 90 days, renewed by use.

## Connect Gmail through Composio

This is off by default, because Composio needs its own approval after signing in, so the scan cannot start with one tap. With `USE_COMPOSIO` set to `true` and `COMPOSIO_API_KEY` set, Google sign-in asks only for a name and email address, and people connect Gmail and Calendar through [Composio](https://docs.composio.dev/docs/authentication/managed-auth-for-custom-tools). Google's restricted-scope review then applies to Composio's app rather than yours.

1. Create a project in the [Composio dashboard](https://dashboard.composio.dev/settings) and create a project API key. It starts with `ak_`; other kinds, such as `ck_` and `uak_`, are refused. The full key is shown only once.
2. Add it to Vercel as `COMPOSIO_API_KEY`, set `USE_COMPOSIO` to `true`, and redeploy. Anyone who had connected Gmail directly needs to connect it again.
3. In Google Cloud, remove the Gmail and Calendar scopes from the consent screen and publish the app, so that anyone can sign in.

By default Composio asks for full access to the mailbox and calendar, though DressUp only reads. To ask for less, create a Gmail auth config with the scope `gmail.readonly` and a Calendar one with `calendar.readonly`, and set their IDs as `COMPOSIO_GMAIL_AUTH_CONFIG_ID` and `COMPOSIO_CALENDAR_AUTH_CONFIG_ID`. Check with Composio support first that its Google app is approved for those scopes, or Google may block the connection.

Composio's plans limit calls per month, and every email read is a request to Composio. A first import can take a few hundred, so watch usage in its dashboard.

Google's page shows Composio's name. A connected account must have the same address as the one signed in (`lib/connections.ts`), because an approval link works for anyone who opens it.

## Earn from the Shop page

The Shop page searches [Shopify's Global Catalog](https://shopify.dev/docs/agents/catalog), which needs no key but limits how often it can be called. Until you do the following, its links earn nothing.

1. In Shopify's Dev Dashboard, create catalog credentials and set `SHOPIFY_CLIENT_ID` and `SHOPIFY_CLIENT_SECRET`. This raises the limit.
2. Apply for promoted placements, which are invitation-only. Once accepted, save a catalog with commission turned on and set its ID as `SHOPIFY_CATALOG_ID`. The page then shows a commission notice and marks promoted products.

Commission never affects which pieces are suggested. Shop links must be used exactly as Shopify returns them, or purchases are not credited.

## How it works

A new person goes through four steps, in order: the landing page (`app/welcome`), building the wardrobe from Gmail and photos (`app/wardrobe/add`), looking over what was found (`app/wardrobe/review`), then two outfits for today (`app/today`). Shop suggests what to add. There is no questionnaire: Today asks for a city, Shop asks whose clothes to show, and the rest is optional under You.

The garment drawings are flat outlines with folds and weave laid over them. After changing an outline in `components/garment-art.tsx`, run `python3 scripts/cloth.py`. Clothes on the figure, and the figure itself, come from `scripts/worn.py`, which writes `lib/worn.json` and `public/worn`.

- **Rules propose, AI checks.** A model turns receipts and photos into structured garments (`lib/extract.ts`). Ordinary code scores every outfit for the weather, the occasion and recent wear (`lib/stylist/engine.ts`), then a small model rejects what no one would wear and picks two (`lib/stylist/choose.ts`). That is one request per person per day, kept until the day changes. Without AI, the rules decide alone.
- **Pictures.** An outfit is drawn as worn from the garments' own shades (`components/figure.tsx`). Those are measured on the server from the shop's product picture, without an AI service (`lib/shade.ts`).
- **Tapping an outfit** wears it. That shows one fact about the outfit, how much of the wardrobe has been worn, and adds the day to a diary (`lib/stylist/payoff.ts`). There are no streaks on purpose: missing a day costs nothing.
- **How did it feel?** The next time someone opens Today, one tap rates the last outfit. "Great" brings those pieces together more often, "Not right" less (`lib/stylist/learn.ts`).
- **About you fills itself in.** Department, style, spend and dress level for work are guessed from the clothes, with the reason shown, and redone as the wardrobe grows (`lib/profile-guess.ts`). An answer someone gives always wins. Age and feeling hot or cold are asked, because clothes don't show them and nothing is read from what people look like.
- **Shopping for something in particular.** Shop starts with the wardrobe's figure (`components/stage.tsx`): tap a part, then a kind of garment, for products in stores. The suggestions under it change with every refresh (`dealGaps` in `lib/stylist/gaps.ts`), and so does the outfit on the figure, here and in the wardrobe (`lib/stylist/ideas.ts`). `lib/turn.ts` keeps count in a cookie.
- **Shop shows the right department.** When the clothes someone owns don't show it, it is asked for before any product is shown. Rules drop anything labelled for the other department, and a model rejects what still makes no sense (`lib/shop-check.ts`). Its answers are shared for a week, so most visits cost nothing.
- **Hue, the chameleon** (`components/mascot.tsx`), gives the day's tip at the top of Today, such as taking a hat and gloves, and wears it. Its color follows the weather. Its portrait is the logo (`app/icon.svg`; `app/apple-icon.png` is the same picture for phones).
- **Surprise me** on Today spins the wardrobe and lands on another outfit that suits the day (`components/spin.tsx`). It costs nothing to run.
- **Share my outfit** (`components/share.tsx`) appears once an outfit is chosen. The browser draws a card with the outfit or the wearer's own photo, and Hue, then opens the phone's share sheet. The photo never leaves the device.
- **Hue** (`components/hue.tsx`) is on every page. What he says about someone's clothes comes from their wardrobe and diary (`lib/stylist/remarks.ts`), and he turns the color of the piece he is talking about.
- **One thing to buy** sits beside the chosen outfit: a piece that would finish it, or stand in for one it has (`extrasFor` in `lib/stylist/gaps.ts`).
- **Garments cut out of photos.** The browser lifts each garment out of the owner's photo (`components/cutouts.tsx`, `lib/cutout.ts`) with [MediaPipe](https://ai.google.dev/edge/mediapipe/solutions/vision/image_segmenter), so no photo leaves the device for it. The first run downloads about 20 MB. Cloth hidden by a hand is painted back in, and the result is kept only if it looks like a whole garment: nothing cut off, lopsided, ragged or joined to the next one. Anything else is shown as a drawing in the garment's own color. What does not come out well, such as shoes, stays a drawing.
- **Accessories** are drawn as what they are, such as glasses, a cap or a scarf, going by their name (`lib/accessories.ts`).
- **Pictures of clothes that have none.** A garment with no shop picture that still loads, and no clean cut-out, gets one realistic product picture made by AI (`lib/studio.ts`, `components/studio.tsx`), about $0.01 each through [Vercel AI Gateway](https://vercel.com/docs/ai-gateway). It is made once, when the garment is saved to the wardrobe, and again only if its name, type, color or pattern is changed. At most 150 a person a month. Claude puts the owner's photo into words for this, so the photo itself is never sent to the picture maker. On Vercel this needs no key, only paid credit in AI Gateway. `/api/studio` says whether there is credit and what stops pictures being made. Until it is made, without credit, or for guests, a drawing is shown (`components/photo.tsx`).
- **Realistic pictures of outfits, off by default.** With `REALISTIC_PICTURES=true`, signed-in people also get each outfit on an invented person (`lib/look.ts`), about $0.034 each through [Vercel AI Gateway](https://vercel.com/docs/ai-gateway). On Vercel this needs no key, only credit in AI Gateway. Each combination is made once and kept, with at most 62 new ones per person a month. Shops' product pictures are sent as references, but never someone's own photos. Without credit, the drawings stay.
- **Outfits** are scored on warmth against the feels-like temperature, dress level, rain, snow, colour, pattern, and how recently you wore each piece. Weekends are more casual, and meeting titles such as "client" or "interview" raise the dress level (`lib/stylist/occasion.ts`). Calendar entries are never sent to the model or stored.
- **It learns** from what is worn and how that felt, by small, capped amounts (`lib/stylist/learn.ts`). Outfits turned down before that button was removed still count for as long as they always did.
- **Photos** are chosen, or dropped on the page as files or a folder, and the newest 100 are read. They are shrunk in the browser and read four at a time, three batches side by side (`lib/photo-run.ts`, `app/api/photos/route.ts`). Repeats and photos already read are skipped before anything is sent. More can be added while others are read. If a phone pauses the page, reading carries on when its owner comes back. On a phone, the camera takes as many closet pictures as someone likes, in any order, and they are read in groups of four. On a computer, a code opens the same step on the phone (`app/phone`), and what it finds shows up on the computer. In group photos the owner taps their own outline, and only that cut-out is read. No faces are recognised, and only a small crop of each garment is kept.
- **Doubles.** Photos are read with the list of what is already owned, so a clear match is joined to its receipt. Anything less certain, in either order, becomes a question with pictures (`lib/doubles.ts`, `app/wardrobe/doubles`). Nothing is joined on a guess.
- **Gender, age and style** (`lib/person.ts`). Department decides which clothes are suggested. A stated style counts for a lot. Age only sets a starting price range and settles near ties.
- **The wardrobe** is a person wearing your clothes (`components/dresser.tsx`). Choosing a part of them shows what you own for it. Shirts, sweaters and coats share the chest, so choosing one takes off whatever covers it (`lib/zones.ts`).
- **Gaps** come from adding each of a list of staples to your wardrobe and measuring how much your outfits improve (`lib/stylist/gaps.ts`). Products come from `lib/shop.ts`, which keeps only the right garment from shops with good ratings.
- **Gmail is read automatically** once connected (`components/mail.tsx`, `app/api/mail/route.ts`): three years the first time, then only new mail, at most every six hours while someone is on the site. It can be stopped, or turned off under You.
- **Imports wait for review**, because receipts include gifts and returns. Return emails are matched to purchases (`lib/receipts.ts`) and flag the item; nothing is removed without you.
- **Privacy.** Google tokens are encrypted in the database. With Composio turned on, it holds them instead and passes on each request. The text of matching order emails and the photos you pick are sent to the model. Only clothing details and garment crops are stored. Product searches carry the garment, department, country and price range, never who is asking.

- **Leaving.** Deleting an account under You removes its Composio connections and all its data. `app/privacy/page.tsx` tells people what is read, kept and shared, so update it when that changes.

## Checks

```bash
npm test
npm run typecheck
```

After changing `lib/db/schema.ts`, run `npm run db:generate` and commit the new file in `drizzle/`.

## Not built yet

Checking mail while nobody is on the site; receipt forwarding by email; separate photo storage (crops are kept in the database); sizes. Forecasts come from [Open-Meteo](https://open-meteo.com/), whose free service is for non-commercial use, so move to its paid plan before the Shop page earns money.
