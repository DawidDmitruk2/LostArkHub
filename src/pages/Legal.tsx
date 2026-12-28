import { CONTACT } from "../lib/contact";
import { linkHandler } from "../lib/router";

const UPDATED = "28 December 2026";

const Mail = () => <a href={`mailto:${CONTACT}`}>{CONTACT}</a>;

export function Privacy() {
  return (
    <section className="page page--narrow legal">
      <header>
        <h1>Privacy policy</h1>
        <p className="muted small">Last updated {UPDATED}</p>
      </header>

      <p>
        Lost Ark Hub is a free fan site run by Dawid Dmitruk, a private individual in Poland, who is the controller of your personal data (contact: <Mail />). This page explains what data the site keeps about you, why, and how
        to have it removed. If you never sign in and never share a raid group, the site keeps nothing about you on its servers.
      </p>

      <h2>Without an account</h2>
      <p>
        Your planner, builds, raid groups, notes and other settings are saved in your own browser (local and session storage).
        They stay on your device and are never sent to us. Clearing your browser data deletes them.
      </p>
      <p>
        When you look up a character or roster, or the planner refreshes item levels and recent clears, the character names
        and region are sent to our server, which fetches the public data from lostark.bible. We don't keep a record of these
        lookups.
      </p>

      <h2>If you email us</h2>
      <p>
        When you send feedback or a question, we get your email address and whatever you write. We use it only to read and answer
        your message (our legitimate interest in replying and improving the site), and delete it when it's no longer needed. The
        mailbox is on Gmail, so Google stores the message for us. Ask us any time to delete it sooner.
      </p>

      <h2>When you sign in</h2>
      <p>You can sign in with Google or Discord. From that account we receive and keep:</p>
      <ul>
        <li>your account ID (used to tell accounts apart)</li>
        <li>your name (for Discord, your display name or username), email address and profile picture</li>
        <li>whether your email address is verified</li>
      </ul>
      <p>
        We never see your Google or Discord password, and we don't ask for access to anything else in those accounts. While
        you're signed in we also store, so it syncs between your devices: your planner (characters, item levels, raid
        progress), builds, raid groups, notepad, friends and the names you gave them, saved raid logs, and transfer checklist.
      </p>
      <p>
        This data can include other players' in-game character names, classes and item levels, for example in your raid
        groups. This is public game information, and we only use it to show your own planner and groups back to you.
      </p>

      <h2>Friends and sharing</h2>
      <ul>
        <li>
          Signing in gives you a friend code. Anyone you give it to can add you and see a read-only copy of your planner
          (character names, classes, item levels and raid progress). They don't see your Google or Discord name, email or
          picture, or your other data. Names you give your friends are only visible to you.
        </li>
        <li>
          Sharing a raid group doesn't need an account. We save what the shared page shows: the raids, titles and times, each
          player's character name, class, item level and role, and a preview picture. Anyone with the link can view it, and
          link previews (for example in Discord) show the picture. Shared links expire after 180 days. Email us if you want
          one removed sooner.
        </li>
      </ul>

      <h2>Cookies</h2>
      <p>
        We use one cookie, <code>lah_session</code>, to keep you signed in. It lasts up to 30 days, or until you sign out.
        While you're signing in, a second cookie (<code>lah_oauth</code> for Google, <code>lah_dstate</code> for Discord)
        lives for at most 10 minutes to make sign-in safe. These cookies are strictly necessary, so we don't ask for consent.
        We use no advertising, tracking or analytics cookies.
      </p>

      <h2>Who handles the data</h2>
      <ul>
        <li>
          <strong>Cloudflare</strong> hosts the site and stores account data. Like any web host, it processes your IP address
          and request details to serve pages, block abuse and keep short-lived logs.
        </li>
        <li>
          <strong>Google</strong> and <strong>Discord</strong> handle sign-in, under their own privacy policies.
        </li>
        <li>
          <strong>lostark.bible</strong> provides character data. We only send it the character names and region you look up.
        </li>
        <li>
          Some pictures load straight from other sites: news and guide images from playlostark.com, Maxroll and Contentful,
          video thumbnails from YouTube, and profile pictures from Google or Discord. Like any website, those servers see your
          IP address when your browser loads them.
        </li>
      </ul>
      <p>
        Cloudflare, Google and Discord are based in the United States, so your data may be processed outside the EU. They
        protect it with the safeguards the GDPR requires, such as the EU Standard Contractual Clauses.
      </p>
      <p>We don't sell your data, show ads or share it with anyone else.</p>

      <h2>Why we use your data (GDPR)</h2>
      <p>
        We use your data to provide the features you ask for: signing in, syncing, friends and shared links. Keeping sessions
        secure and blocking abuse (for example, rate limiting by IP address) is in our legitimate interest.
      </p>

      <h2>How long we keep it</h2>
      <p>
        Sessions expire after 30 days, and shared links after 180 days. Your account data stays until you delete it: open
        the account menu (your picture, top right) and choose <strong>Delete account</strong>, or email us. Deleting your account
        signs you out on every device and removes your friend code and friends list, so friends can no longer see your planner.
      </p>

      <h2>Your rights</h2>
      <p>
        You can ask for a copy of your data, ask us to correct it, or delete your account and everything stored with it
        (from the account menu, or by asking us). You can also object to or ask us to limit how we use it. Email <Mail /> from the address you signed in with,
        and we'll reply within 30 days. You can also complain to a data protection authority: in Poland, the
        President of the Personal Data Protection Office (UODO, uodo.gov.pl), or the authority in your own EU country.
      </p>
      <p>The site isn't meant for children under 16.</p>

      <h2>Changes</h2>
      <p>If this policy changes, the date at the top changes too.</p>

      <p className="muted small">
        See also the{" "}
        <a href="/terms" onClick={linkHandler("/terms")}>
          terms of use
        </a>
        .
      </p>
    </section>
  );
}

export function Terms() {
  return (
    <section className="page page--narrow legal">
      <header>
        <h1>Terms of use</h1>
        <p className="muted small">Last updated {UPDATED}</p>
      </header>

      <p>
        By using Lost Ark Hub you agree to these terms. If you don't agree, please don't use the site. You must be at least 16
        to create an account.
      </p>

      <h2>Fan site</h2>
      <p>
        Lost Ark Hub is a free, unofficial fan site. It is not affiliated with, endorsed by or sponsored by Smilegate RPG or
        Amazon Games. Lost Ark and its names, images and other content are trademarks and property of their owners.
      </p>

      <h2>No guarantees</h2>
      <p>
        The site is provided "as is". Information such as raid gold, item levels, news, guides and character data comes from
        third-party and community sources and may be wrong or out of date. The site may change, break or go offline at any
        time, and saved data could be lost. Keep your own copy of anything important.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>You're responsible for what you do with your account and what you put in it.</li>
        <li>
          Don't misuse the site: no attacks, scraping that harms the service, getting around rate limits, or using shared
          links and names to harass others.
        </li>
        <li>
          Shared raid group links are public to anyone who has them. Only share what you're happy for others to see, and
          don't put personal information about other people in titles or notes.
        </li>
        <li>We may remove content or accounts that break these terms.</li>
        <li>
          You can stop using the site at any time and ask us to delete your account (see the privacy policy).
        </li>
      </ul>

      <h2>Links to other sites</h2>
      <p>
        The site links to other websites such as playlostark.com, Maxroll, Lost Ark Nexus and lostark.bible. We aren't
        responsible for their content.
      </p>

      <h2>Liability</h2>
      <p>
        As far as the law allows, we aren't liable for any loss that comes from using the site, including lost data or
        decisions you make based on its information. This doesn't limit any rights you have that can't be limited by law.
      </p>

      <h2>Changes and contact</h2>
      <p>
        These terms may change. The date at the top shows the latest version. Questions: <Mail />.
      </p>

      <p className="muted small">
        See also the{" "}
        <a href="/privacy" onClick={linkHandler("/privacy")}>
          privacy policy
        </a>
        .
      </p>
    </section>
  );
}
