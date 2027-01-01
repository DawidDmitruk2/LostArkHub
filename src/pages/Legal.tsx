import { CONTACT } from "../lib/contact";
import { linkHandler } from "../lib/router";

const UPDATED = "30 December 2026";

const Mail = () => <a href={`mailto:${CONTACT}`}>{CONTACT}</a>;

export function Privacy() {
  return (
    <section className="page page--narrow legal">
      <header>
        <h1>Privacy policy</h1>
        <p className="muted small">Last updated {UPDATED}</p>
      </header>

      <p>
        Lost Ark Hub is a free fan site run by Dawid Dmitruk, a private individual in Poland, who is responsible for your
        data (the "controller"). Contact: <Mail />.
      </p>

      <h2>What we keep</h2>
      <ul>
        <li>
          <strong>Without an account:</strong> your planner, notes and settings stay in your browser. Character names you look up
          are used to fetch the result and not kept.
        </li>
        <li>
          <strong>Account:</strong> your Google or Discord account ID, name, email address (and whether it's verified) and
          profile picture. We never see your password.
        </li>
        <li>
          <strong>Synced data:</strong> your planner, roster text, builds, raid groups, notepad, friends, saved logs and transfer checklist.
          This can include other players' public character names, classes and item levels.
        </li>
        <li>
          <strong>Live links:</strong> if you share a raid group by link, anyone with the link sees it as it is in your account
          (raids, times and characters), until you stop sharing. Pictures of groups are made in your browser and not sent to us.
        </li>
        <li>
          <strong>Discord bot:</strong> if you use it, your Discord ID, your roster text and which messages it posted for you, to keep them up to
          date. Without an account, saving an empty text with /editroster deletes them.
        </li>
        <li>
          <strong>Abuse limits:</strong> daily counts of sign-ins, saves, friend changes and new links per account.
        </li>
        <li>
          <strong>Visit statistics:</strong> Cloudflare Web Analytics counts page views and visits: the page, the site you came from,
          your country, browser and device type, and loading times. It sets no cookies and doesn't track individual visitors.
        </li>
        <li>
          <strong>Emails you send us:</strong> kept in Gmail until they're no longer needed.
        </li>
      </ul>
      <p>Friends you give your code to can see your planner, but not your account name, email or picture.</p>

      <h2>Cookies</h2>
      <p>We only use the cookies needed to sign you in and keep you signed in. No ads, tracking or analytics cookies.</p>

      <h2>Who handles it</h2>
      <ul>
        <li>Cloudflare hosts the site and stores the data. It processes your IP address to serve pages and block abuse, and gives us visit statistics.</li>
        <li>Google or Discord, if you sign in with them.</li>
        <li>lostark.bible gets the character names and region you look up, and those of the characters in your planner when you open the Armory.</li>
        <li>Some pictures load from other sites (such as playlostark.com, Maxroll and YouTube), which then see your IP address.</li>
      </ul>
      <p>
        Some of these companies are in the United States. Data sent there is protected by safeguards such as the EU's Standard
        Contractual Clauses. We never sell your data.
      </p>

      <h2>Why we may use it</h2>
      <p>
        To provide what you ask for, such as sign-in, syncing and sharing (performing our agreement with you), and to keep the
        site secure, see how much it's used and answer emails (our legitimate interest).
      </p>

      <h2>How long</h2>
      <p>
        Account data: until you delete your account. Sign-ins: 30 days. Live links: until you stop sharing, or delete the group or
        your account. Daily counts: deleted after a day.
      </p>

      <h2>Your rights</h2>
      <p>
        You can delete your account and its data at any time from the account menu (top right). You can also email us to get a
        copy of your data, correct or delete it, or object to or limit how we use it. We reply within 30 days. You can complain to
        your data protection authority; in Poland that's UODO (uodo.gov.pl).
      </p>

      <p>The site isn't meant for children under 16. If this policy changes, so does the date at the top.</p>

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

      <p>By using Lost Ark Hub you agree to these terms. You must be at least 16 to create an account.</p>

      <h2>Not affiliated</h2>
      <p>
        Lost Ark Hub is a free, unofficial fan site. It is not affiliated with, endorsed by or sponsored by Smilegate RPG or
        Amazon Games. Lost Ark and its names, images and other content belong to their owners.
      </p>

      <h2>Acceptable use</h2>
      <ul>
        <li>Don't attack, overload or scrape the site, or get around its limits.</li>
        <li>Don't use it to harass others or share their personal information. Shared links are public to anyone who has them.</li>
        <li>We may remove content or accounts that break these rules.</li>
        <li>
          To report a shared group, use the link on its page or email <Mail /> with its address and what's wrong. A person reads
          every report. You can write in English or Polish.
        </li>
      </ul>

      <h2>No guarantees</h2>
      <p>
        Information comes from third-party and community sources and may be wrong or out of date. The site is provided "as is":
        it may change or stop at any time, and saved data could be lost. As far as the law allows, we aren't liable for any loss
        from using it, or for the sites it links to.
      </p>

      <h2>Changes and contact</h2>
      <p>
        These terms may change; the date at the top shows the latest version. Questions: <Mail />.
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
