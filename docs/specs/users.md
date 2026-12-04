# Sign-in and users

Signing in and out, each person's name, the menu under your initials, and who added each record. The summary and the index of area files are in `docs/spec.md`.

See also `light-and-dark-mode.md` for the theme choice in the menu, `deployment.md` for setting up Supabase and adding people, `architecture.md` for local mode, and `data-and-api.md` for the `users` table and the routes.

## Requirements

### Signing in (AUTH)

- **AUTH-1** Signed out, every address shows the sign-in screen in place of its page, and the address stays as it was. After signing in, the person sees the page at that address. The sign-in screen has an Email field, a Password field and a "Sign in" button, and no other way in: no sign-up, no "Forgot password" and no other sign-in service.
- **AUTH-2** A wrong email or password shows "That email and password don't match. Try again." at the top of the form, keeps the email and clears the password. An empty field shows "Enter your email" or "Enter your password" under it (UI-5). If Supabase can't be reached, the message is "Accountable can't reach its sign-in service. Check your internet connection, then try again."
- **AUTH-3** A sign-in lasts until the person signs out. It survives a refresh, a new tab and closing the browser, in that browser only.
- **AUTH-4** Every API route except `GET /api/health` and `GET /api/config` refuses a request without a valid sign-in with a 401, and changes nothing. The backend checks the sign-in token on every request and takes the person from it, never from anything else the request sends.
- **AUTH-5** If the API refuses a request because the sign-in has ended, for example because the person was removed in Supabase, the app shows the sign-in screen with "Your sign-in has ended. Sign in again." After signing in, it shows the same page again.
- **AUTH-6** "Sign out" in the menu (USER-5) ends the sign-in in this browser and shows the sign-in screen at once, without "Your sign-in has ended", even if a request sent before it comes back refused. The data the browser had loaded is cleared, so whoever signs in next on that browser sees none of it.
- **AUTH-7** In local mode (RUN-7), the sign-in screen has a single "Sign in as local user" button in place of the email and password, and signs in as a built-in local user with no password. Everything else, signing out included, works as it does with Supabase.
- **AUTH-8** The local sign-in never works in the built app: its sign-in screen has no local button, and its backend refuses a local sign-in token like any other invalid one.

### Users and names (USER)

- **USER-1** The first time a person signs in, before any page, Accountable asks "What's your name?", with a Name field (required, up to 100 characters) and a "Continue" button. Once it's saved, Accountable never asks again, in any browser. The local user starts with the name "Local user", so local mode doesn't ask.
- **USER-2** Accountable names a person by the name they gave, never by their email. The email appears only in their own menu.
- **USER-3** Each organization, contact, deal and activity records who added it and who last changed it. "Added by" is set once, from the sign-in on the request that adds the record. "Last changed by" changes whenever the record's last-changed time does, to the person whose request changed it. That includes a contact who becomes a customer through someone's deal (STAGE-6).
- **USER-4** Every record shows who added it, by their name as it is now:
  - The pages of an organization, a contact and a deal show "Added by Ana Ruiz on 14 Nov 2026" among the header's key facts.
  - Each activity in a timeline shows who logged it on its first line, after the date and time.
- **USER-5** The right end of the top bar has a round button with the signed-in person's initials. It opens a menu holding, in order: their name and email, "Change name", the theme (Light, Dark or System, MODE-1) and "Sign out".
- **USER-6** "Change name" opens a dialog with the Name field filled in, and Save and Cancel. After saving, a message says "Name changed to Ana Ruiz", and the initials, the menu and every record they added show the new name.
- **USER-7** Someone removed in Supabase can't sign in again, and their name stays on the records they added.

## Design

### How signing in works

- **With Supabase** (the built app): the browser signs in through Supabase Auth's email and password sign-in, holding only the publishable key. Supabase keeps the session in the browser's `localStorage` and renews its access token before it expires. Any refusal other than a wrong email or password, or no connection (AUTH-2), shows "Supabase refused the sign-in:" followed by Supabase's own message. The API client sends the access token as `Authorization: Bearer <token>` on every request.
- **The backend's check**: `CurrentUser` in `backend/auth.py` is a dependency of the API router as a whole, so no route can leave it out. It verifies the token's signature against the Supabase project's public signing keys, fetched from `SUPABASE_URL` and kept, and checks that the token hasn't expired and was issued by that project to a signed-in user, not to an anonymous sign-in (decision 26). It then finds the person's row in `users` by their Supabase user id, the token's `sub`, adding the row at their first sign-in with their email and no name. A failed check is a 401 with "Sign in to continue".
- **Local mode**: `GET /api/config` tells the browser which sign-in to show. In local mode, the button keeps a local session in the browser, and the API client sends a fixed local token that only a backend in local mode accepts, for the local user's row. The built app is never in local mode (decision 30), so it has no local token to accept.
- **Who did it**: every route that adds or changes a record takes the person from `CurrentUser` and writes their id into `created_by` and `updated_by`. Nothing in a request body can set them.
- **The first frame**: while the app reads the stored session and asks `GET /api/me` for the person, it shows only the page background. Someone already signed in never sees the sign-in screen flash, and someone signed out never sees the top bar.
- **Initials**: the first letter of the first and last words of the name, in capitals, such as "AR" for Ana Ruiz, or one letter for a one-word name.
- **No name yet**: the name screen comes before any page, so people name themselves before they add anything. If a record's person has no name all the same, for example because they added it through the API alone, the record shows "No name yet" in place of a name.

### The screens

- **Sign-in screen**: no top bar. One `--panel` panel, 400 pixels wide, centered on the `--page` background, with 32 pixels of padding and no outline. From the top: the wordmark with its dot; the tagline "Your team's customers and deals, in one place" in Instrument Serif; the heading "Sign in"; the Email and Password fields, with their labels above; and a full-width primary "Sign in" button. Under the panel, in muted text: "No account? Ask whoever runs Accountable for your team to add you." While it's signing in, the button reads "Signing in…" and can't be pressed again. The tab's title is "Sign in · Accountable".
- **Local sign-in**: the same panel, with "This copy of Accountable runs on this computer, with its own data and no password." in place of the fields, and one primary "Sign in as local user" button.
- **Name screen** (USER-1): the same panel, with the heading "What's your name?", the line "Your team sees it on the records you add.", the Name field and a full-width primary "Continue" button. The tab's title is "Your name · Accountable".
- **Initials button**: 32 pixels round, Marigold with Midnight initials (7.5:1) in Instrument Sans 13px, 600, in both modes, so it stands apart from the Sea Green "New deal" beside it. Its name for screen readers is "AR, menu for Ana Ruiz", starting with the initials it shows so that speech input can name it (WCAG 2.5.3), and its tooltip shows the name when the pointer rests on it or Tab reaches it, but not when the menu or the Change name dialog closes and gives focus back to it (A11Y-4).
- **The menu**: a `--raised` panel, 240 pixels wide, with 12-pixel corners and a soft shadow, 6 pixels below the button and lined up with its right edge. From the top:
  - The name in bold `--ink`, with the email under it in `--ink-muted`. These are text, not menu items. The local user has no email, so its menu shows only the name.
  - A divider, then "Change name" with a pencil icon.
  - A divider, then "Theme" in muted text and three radio items: Light (sun icon), Dark (moon icon) and System (monitor icon), the chosen one ticked.
  - A divider, then "Sign out" with Lucide's `LogOut` icon.

  It's a Radix dropdown menu, not modal, as the pipeline's card menu is: the arrow keys move between items, Enter or Space chooses one, and Escape closes it and returns focus to the button. The highlighted item shows the focus ring, as in the card menu.
- **Change name dialog**: the usual form dialog (`records.md`), titled "Change your name", with the one field. It opens once the menu has closed and given focus back to the initials button, so closing the dialog returns focus there too.
- **Who added it**: on record pages, the last of the header's key facts is labelled "Added by", with "Ana Ruiz on 14 Nov 2026" as its value. In a timeline, an activity's first line reads "14 Nov 2026, 15:30 · Ana Ruiz", in muted ink.

## Decisions and limits

24. **Names live in Accountable, not in Supabase.** People are added in Supabase's dashboard with an email and a password and nothing else. The name is asked for at the first sign-in and kept in Accountable's own `users` table, beside the records that show it. Records point to the person rather than copying the name, so a new name shows everywhere at once.
25. **The backend checks tokens itself.** It verifies each token against Supabase's public signing keys instead of asking Supabase about every request, so requests don't wait on Supabase. It fetches the keys again every five minutes, so a key Supabase revokes stops working within five minutes. If Supabase can't be reached then, it goes on with the keys it has, so a short outage doesn't sign everyone out. A token signed with a key it doesn't know fetches them again too, at most every 30 seconds, in case they've been rotated. The cost: someone removed in Supabase can't sign in again or renew their sign-in, but the access token they already hold keeps working until it expires, within an hour.
26. **Sign-ups are switched off in Supabase.** With sign-ups on, anyone holding the publishable key, which every browser that opens Accountable has, could make an account through Supabase's own API and see the team's data, whether or not Accountable has a sign-up page. So the built app reads Supabase's sign-in settings as it starts and won't start while sign-ups are on (DEPLOY-5). Supabase's anonymous sign-ins are a sign-up too, and their tokens have the same `authenticated` role as a person's, so the backend also refuses any token marked `is_anonymous`, whatever the project's settings.
27. **Local sign-in is a button, in local mode only.** `npm run dev`, the tests and ui-check sign in without anyone's password and without Supabase, and the signed-out screen and Sign out can still be tested there. The built app has no local mode to switch off.
