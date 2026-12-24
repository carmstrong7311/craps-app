# App Store submission checklist

Craps Lab is a **play-money** craps simulator: no real-money wagering, no purchasable chips, nothing that can be
cashed out. Revenue comes from ads only. Keep that true in every field below.

Work through the sections in order. Items marked **(you)** need your accounts or decisions; everything else is
already in the repository.

---

## 1. Before the first build

- [ ] **(you)** Register a bundle id in your Apple Developer account and set it in both places:
      `appId` in `apps/web/capacitor.config.ts`, and the App target's _Bundle Identifier_ in Xcode
      (placeholder today: `com.crapslab.app`).
- [ ] **(you)** In Xcode, App target → _Signing & Capabilities_: select your team.
- [ ] Set the version: `MARKETING_VERSION` (e.g. 1.0.0) and `CURRENT_PROJECT_VERSION` (build number, increment
      every upload) on the App target. Keep `apps/web/package.json` `version` in step (shown in Settings → About).
- [ ] **(you)** Replace the contact address in `apps/web/public/privacy.html` (`privacy@example.com`).
- [ ] **(you)** Deploy the web app (`apps/web/dist`) so the privacy policy has a public URL, e.g.
      `https://<your-site>/privacy.html`. App Store Connect requires it.

### AdMob

- [ ] **(you)** Create the app in AdMob (platform iOS). Copy the **App ID** into
      `apps/web/ios/App/App/Info.plist` → `GADApplicationIdentifier` (currently Google's sample id).
- [ ] **(you)** Create three ad units: Banner (adaptive), Interstitial, Rewarded. Build with:

  ```bash
  VITE_ADMOB_BANNER_IOS=ca-app-pub-…/… VITE_ADMOB_INTERSTITIAL_IOS=ca-app-pub-…/… VITE_ADMOB_REWARDED_IOS=ca-app-pub-…/… pnpm --filter @craps/web ios:sync
  ```

  Without these the app serves Google's test ads (fine for TestFlight, never for release).

- [ ] **(you)** AdMob → _Blocking controls_ for this app:
  - _Sensitive categories_: block **Gambling & betting** (and any real-money casino, sports betting, lottery,
    sweepstakes or "social casino" categories offered). Confirm gambling ads are not opted in under restricted
    categories.
  - _Max ad content rating_: **PG** (the app also sets `maxAdContentRating: ParentalGuidance` on every request).
  - Consider blocking dating, get-rich-quick and similar categories.
- [ ] **(you)** AdMob → _Privacy & messaging_: publish a **GDPR** (EEA/UK/CH) consent message and an **IDFA explainer**
      message for iOS, linking the privacy policy URL. The app shows them through Google UMP before Apple's ATT prompt.
- [ ] Paste Google's current SKAdNetwork list into `Info.plist` → `SKAdNetworkItems`
      (<https://developers.google.com/admob/ios/3p-skadnetworks>). Only Google's own id is there now.
- [ ] Test on a device: consent form (use a VPN or UMP debug geography for the EEA), ATT prompt, banner on
      Lab/History/Settings and never on the table, interstitial only after ending a 20+ roll session and at most every
      10 minutes, rewarded refill credits chips only after a completed ad.

### Build checks

- [ ] `pnpm install && pnpm lint && pnpm typecheck && pnpm test && pnpm --filter @craps/web e2e` all pass.
- [ ] `pnpm --filter @craps/web ios:sync`, then in Xcode: _Product → Archive_ with a Release build. In _Validate App_
      confirm the privacy manifest report shows `PrivacyInfo.xcprivacy` plus the Google Mobile Ads SDK manifest.
- [ ] Airplane mode: the app opens, plays, runs the Lab and saves history with no network (ads just don't load).
- [ ] iPhone landscape and portrait, iPad (all orientations, Split View), Dynamic Type at the largest sizes, VoiceOver
      on the table (every spot and chip announces itself), Reduce Motion, silent switch mutes dice sounds.

---

## 2. App Store Connect: app information

| Field              | Value                                                                                    |
| ------------------ | ---------------------------------------------------------------------------------------- |
| Name               | Craps Lab                                                                                |
| Subtitle           | Play-money craps & strategy lab                                                          |
| Primary category   | Games → Casino                                                                           |
| Secondary category | Education                                                                                |
| Price              | Free                                                                                     |
| In-app purchases   | None                                                                                     |
| Privacy policy URL | `https://<your-site>/privacy.html`                                                       |
| Support URL        | **(you)** a page or repo with contact details                                            |
| Copyright          | **(you)**                                                                                |
| Content rights     | The app contains no third-party content (strategy names are generic craps betting terms) |

### Description (paste, then edit)

> **For entertainment and education only. No real money. Chips have no cash value.**
>
> Craps Lab is a craps table and a strategy laboratory in one app, played entirely with play-money chips.
>
> LIVE TABLE: Tap the layout to bet the Pass Line, Come, place and buy bets, odds, hardways and one-roll
> propositions, then roll. Long-press any bet to press it, take it down or turn it off. Seat up to seven AI players
> running classic strategies (Iron Cross, 3-Point Molly, Pass Line with odds and many more) and see everyone's
> profit and loss on exactly the same dice, roll by roll.
>
> STRATEGY LAB: Simulate thousands of sessions of up to four strategies side by side. See the spread of results, a
> roll-by-roll trace, fan charts, house edge, risk of ruin and paired comparisons on common dice.
>
> Your table rules, your dice: table minimums from $5 to $100, odds from 1x to 100x, field and commission options,
> seeded dice you can replay, or enter rolls from a real game by hand. Every session is saved on your device and can
> be replayed or exported.
>
> No accounts. No purchases. Play money only. Craps Lab does not offer real-money gambling or any chance to win
> money or prizes, and it doesn't link to casinos. Practice or success here does not imply future success at real
> gambling.

- **Keywords:** craps, dice, simulator, strategy, odds, practice, casino game, play money, probability
- **Promotional text:** "Play-money craps with AI players running classic strategies on the same dice. No real
  money."

### Screenshots

Capture on the simulator (Xcode → _File → Save Screen_ or ⌘S), Release build, test ads hidden (end a session first
so no banner shows on the table; Lab/History shots may show the banner, or set the unit ids to empty and ads
won't load). Required sizes: **iPhone 6.9"** and **iPad 13"**; Apple scales down for smaller devices.

| #   | Device                  | Orientation | Screen                                                         | Caption idea                           |
| --- | ----------------------- | ----------- | -------------------------------------------------------------- | -------------------------------------- |
| 1   | iPhone 6.9" (2868×1320) | Landscape   | Live Table mid-shooter: chips on pass + odds, 6 and 8, puck ON | "A full craps table. Play money only." |
| 2   | iPhone 6.9"             | Landscape   | Live Table with 3 AI players' chips and the roll banner        | "Seat up to 7 AI strategy players"     |
| 3   | iPhone 6.9"             | Landscape   | Bet menu open on a place bet (press / take down / ON-OFF)      | "Press, take down, turn bets off"      |
| 4   | iPhone 6.9"             | Portrait    | Leaderboard and live P/L chart                                 | "Same dice, every strategy, live P/L"  |
| 5   | iPhone 6.9"             | Portrait    | Session summary with "Best on these dice"                      | "See who did best on your dice"        |
| 6   | iPhone 6.9"             | Portrait    | Strategy Lab histogram + stats table                           | "Simulate thousands of sessions"       |
| 7   | iPhone 6.9"             | Portrait    | Fan chart                                                      | "How strategies spread out over time"  |
| 8   | iPhone 6.9"             | Portrait    | History → replay                                               | "Replay any session roll by roll"      |
| 9   | iPad 13" (2752×2064)    | Landscape   | Session analytics (leaderboard, chart, results by bet)         | same as 1–2                            |
| 10  | iPad 13"                | Landscape   | Strategy Lab                                                   | same as 6                              |

Every screenshot with chips should keep the "For entertainment and education only…" footer or the "Play money"
labels visible. Don't show ads in screenshots. An optional 15–30 s app preview: place bets, roll, AI chips resolve,
leaderboard updates.

---

## 3. Age rating questionnaire

Answer for what's in the app; expect the **highest age rating** (18+ under Apple's current tiers).

| Question                                                | Answer                                                                     |
| ------------------------------------------------------- | -------------------------------------------------------------------------- |
| Simulated Gambling                                      | **Frequent / Intense**                                                     |
| Gambling (real money) / contests with real-money prizes | **No**                                                                     |
| Parental controls, age assurance in app                 | No                                                                         |
| Unrestricted web access                                 | No (the only web view content is the bundled app and privacy policy)       |
| User-generated content, messaging, chat                 | No                                                                         |
| Violence, sexual content, nudity, profanity, horror     | None                                                                       |
| Alcohol, tobacco, drug use or references                | None                                                                       |
| Medical / treatment information                         | None                                                                       |
| Mature / suggestive themes                              | None                                                                       |
| Advertising                                             | Yes: third-party ads (AdMob), filtered to PG and with gambling ads blocked |
| Made for Kids                                           | No                                                                         |

---

## 4. App Privacy ("nutrition label")

The app itself collects nothing: no accounts, no analytics, no backend; sessions stay on the device. The Google
Mobile Ads SDK collects the data below **for third-party advertising**. Answer "Yes, we collect data".

**Data used to track you** (only when the user allows tracking in the ATT prompt):

- Identifiers → **Device ID** (IDFA). Purpose: Third-Party Advertising.

**Data not linked to you:**

| Category    | Type                      | Purpose                 |
| ----------- | ------------------------- | ----------------------- |
| Identifiers | Device ID                 | Third-Party Advertising |
| Location    | Coarse Location (from IP) | Third-Party Advertising |
| Usage Data  | Product Interaction       | Third-Party Advertising |
| Usage Data  | Advertising Data          | Third-Party Advertising |
| Diagnostics | Crash Data                | Third-Party Advertising |
| Diagnostics | Performance Data          | Third-Party Advertising |

Check these against Google's current guidance before submitting
(<https://developers.google.com/admob/ios/privacy/data-disclosure>) and keep `PrivacyInfo.xcprivacy` in step with
whatever you answer here.

**Export compliance:** the app uses only Apple's standard HTTPS; `ITSAppUsesNonExemptEncryption` is `false` in
`Info.plist`.

---

## 5. Review notes (paste into "Notes" for App Review)

> Craps Lab is a play-money craps simulator for entertainment and education.
>
> - There is **no real-money gambling**: no deposits, no purchases (no in-app purchases at all), no prizes, no
>   cash-out, and no links to casinos or betting sites. Chips are play money with no value inside or outside the app.
> - Chips are replenished for free once a day (Settings → Chips → Free daily refill). An optional rewarded ad gives an
>   extra refill; nobody has to watch ads to keep playing.
> - Ads (Google AdMob): banners on the Strategy Lab, History and Settings screens only, an occasional interstitial
>   right after a session ends (at most every 10 minutes), and optional rewarded ads. Gambling ads are blocked and ad
>   content is limited to PG. Consent (UMP) and App Tracking Transparency are requested before any personalized ads.
> - No account is needed. Everything works offline except ads.
>
> **How to try it:** open _Live Table_ → _Sit down_ → tap the Pass Line to bet → tap the dice. Use _Analytics_ → _+ Add player_ to seat
> AI players. Long-press (or right-click) any bet for options. _Strategy Lab_ runs simulations; _History_ replays
> finished sessions.
>
> The app is a native iOS app (Capacitor) with haptics, the native share sheet for exports, offline play,
> landscape and iPad layouts, and sounds that follow the silent switch.

---

## 6. Guideline cross-check

- **4.2 Minimum functionality:** native haptics (chips, rolls, wins), share sheet exports, offline play with all
  assets bundled, safe areas, splash and icon, landscape-first iPhone layout, iPad layouts, dice sounds with a mute
  toggle, reduced-motion support.
- **5.3 Gaming, gambling and lotteries:** simulated gambling only; no real-money gaming, no IAP for credits; the
  disclaimer is in the app (first run, table, Settings) and in the description.
- **5.1.1 / 5.1.2 Privacy:** privacy policy linked in the app and in App Store Connect; ATT before tracking; UMP
  consent where required; privacy manifest included.
- **3.1.1 In-app purchase:** none. If chips ever become purchasable, they must stay worthless outside the app and
  can never be redeemed.
- **1.1 / 1.4 / 1.5:** no objectionable content; no gambling ads; support URL provided.
