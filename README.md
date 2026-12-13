# 🚀 GDG OnCampus BPPIMT

**GDG OnCampus BPPIMT** is a student-led community that is part of the Google Developer Groups (GDG) initiative, aimed at fostering learning, collaboration, and innovation among students interested in technology and development. 💡

## 🎯 Mission

Our mission is to empower students by providing them with opportunities to learn, grow, and connect with like-minded individuals. We focus on nurturing talent in various fields such as web development 🌐, mobile development 📱, cloud computing ☁️, artificial intelligence 🤖, and more.

## 🎪 Activities

We organize a variety of events, including:

* 🛠️ **Workshops**: Hands-on sessions on trending technologies and tools.
* 🎤 **Tech Talks**: Guest lectures from industry experts and experienced developers.
* 💻 **Hackathons**: Collaborative coding events that encourage creativity and problem-solving.
* 📚 **Study Groups**: Peer learning sessions for collaborative study and project work.

## 🤝 Community

Our community is open to all students, irrespective of their technical background. We believe in the power of collective learning and support, fostering an inclusive environment where everyone can contribute and thrive. 🌟

## 🔗 Join Us

Become a part of GDG OnCampus BPPIMT to enhance your skills, network with professionals, and take part in exciting tech events. Let's innovate and grow together! 🚀

For more information, visit our website or follow us on [social media](https://gdgbppimt.vercel.app/social). 📲

## Event registration

- In the admin console, set **Registration Starts** and click **Save**. Registration opens automatically at that time, unless you pause it. Without a start time, registration is controlled manually.
- Use **Registration Ends** to set the deadline. **Pause registration** closes sign-ups immediately; **Resume registration** returns to the saved schedule and does not extend a deadline. Admin inputs use the device's time zone; public dates use India Standard Time.
- The homepage, events list, and event details show the saved registration status. Open pages check for changes when you return to the tab and roughly every 30 seconds. The **Upcoming** tab describes the event date, not whether registration is open.
- For Run Dev, **Phase A** accepts sign-ups until its own deadline and gives a registration receipt. Publish squads and switch to **Phase B** to let registered students retrieve their squad and QR ticket until the Phase B deadline, even if Phase A filled up. The relay start is configured separately.

Run the registration rule tests with Node.js 22.6 or newer: `node --experimental-strip-types --test src/lib/rundev-competition.test.mjs`.

## Run Dev tickets

- All members of a squad see the same **Team ID** (`RUN-...`) on their tickets. Use it to join the relay.
- Each participant has a separate **Ticket ID** (`GDG-RSVP-...`). The organizer scans its QR for individual check-in, or enters that ID manually.
- **Generate Squads** groups only unassigned registrations and keeps existing Team IDs. If you saved an older ticket image, download a fresh copy for the updated QR.

## Run Dev relay start

- **Start now:** Leave **Session Starts** blank (or clear it), then click **Start Competition**.
- **Schedule a start:** Set **Session Starts** in the organizer's device time zone, click **Save**, then click **Enable Scheduled Start**. The countdown is visible on the event page and in the relay portal. Saving a time without enabling the start does not open the relay.
- Each squad runs its own clock. The relay is timed **per round** — 20 + 20 + 10 + 10 minutes by default, editable in the relay setup — not one 60-minute block. Finishing a round early carries nothing over: the next round starts its own fresh window. Re-entering the Team Code resumes the same timers.
- **Official time** (shown to squads and to the judge in `/sm.admin`) is the sum of the round windows actually used, each capped at its own limit, plus any judge penalty. Idle gaps between rounds are not counted.

## Relay test console (`/sm.testrelay`)

- Open `https://gdgbppimt.vercel.app/sm.testrelay` and sign in with name **`sayimgdg.tech`** and password **`sayimgdg.tech`**.
- The console runs the exact same 4-round relay as the student portal using the fixed Team Code **`SM07S`**, so every round, validation, and MongoDB write can be rehearsed end to end.
- It skips the competition countdown and venue check-in so it works any time. Test tools let you jump to any round or reset the session and replay it.
- Data is written to the same `rundev_squads` and `rundev_sessions` collections under the `gdg-run-dev-2026` event, so a test run is visible in `/sm.admin`. Use **Reset** before the real event to clear the `SM07S` squad and session.

## 📌 Links

* 🌐 **Website**: [https://gdgbppimt.vercel.app/](https://gdgbppimt.vercel.app/)
