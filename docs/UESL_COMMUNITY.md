# UESL community pages

The homepage leads with in-person gatherings and visits. Events, announcements,
community photos, locations, and contact options come before the optional
between-events Game Maker. The existing three builders remain at `/play/`.
All additions reuse the UESL shell and OCS components; no CSS or Sass was added.

## Routes and content

| Route | Purpose | Content source |
| --- | --- | --- |
| `/` | Community homepage and between-events activity | `pages/uesl-home.html` and the includes below |
| `/events/` | Calendar, upcoming gatherings, historical editions and inquiries | `/api/events`, with `_data/uesl_events.json` as a static fallback |
| `/events/detail/?event=<id>` | Event occurrence, album, and discussion | `assets/js/uesl-community/event-detail.mjs`, `/api/events/<id>` |
| `/events/photos/manage/` | Staff event, photo and attendance manager | `assets/js/uesl-community/photo-manager.mjs`, authorized event and photo endpoints |
| `/announcements/` | Dated operating notices | `_data/uesl_announcements.json`, `_includes/uesl-announcements.html` |
| `/gallery/` | Event album index and community photos grouped by event or program | `/api/events?albums=true`, `_data/uesl_gallery.json` |
| `/locations/` | Verified addresses and map links | `_data/uesl_locations.json` |
| `/contact/` | Official contact form, contacts, and email drafts | `pages/uesl-contact.html`, `assets/js/uesl-community/inquiry.mjs` |

Main site and app navigation follow the source paths in `minima.nav_pages` in `_config.yml`, in order. Set `nav_title` on a page for a shorter menu label. The shared renderer is
`_includes/uesl-community-links.html`. About, locations, announcements, and the
existing organization/donation links remain in the footer. The old newsletter
button that falsely claimed a successful subscription has been removed.

## Updating information

Sources checked November 12, 2026:

- [UESL homepage](https://www.unifiedesl.com/): gallery photographs, official
  contact form anchor, contact addresses, guides, tours, and operating notices.
- [UESL locations](https://www.unifiedesl.com/locations): seven listed addresses;
  link to the original directory for live hours and enrollment availability.

Community photos remain hosted by UESL’s Squarespace CDN. Their descriptions
appear in captions and alt text. No participant names or unverified event dates are added.
Remote photos and PDF guides require an internet connection.

Staff can publish confirmed gatherings using **Chat → /event** or the photo manager.
**/photo** attaches a captioned photo and credit to an event. The event, album and discussion pages use `/api/events`; the chat and existing gallery fallback use `/api/community` against the same records. The fields below describe the optional static event list.


| Field | Value to supply |
| --- | --- |
| `title` | Organizer-approved title |
| `starts_at` | ISO timestamp with the Pacific UTC offset for that date |
| `ends_on` | Final local calendar date, `YYYY-MM-DD` |
| `when` | Readable date and time, explicitly including the timezone |
| `location` | Confirmed venue |
| `description` | Short practical attendance information |
| `url` | Verified HTTPS event-details or registration link |

Events are ordered by start time. Past entries are hidden using the Pacific
calendar date, including when a tab is revisited. All records survive rendering
so a build server in another timezone cannot permanently omit an ongoing event.
Announcements show their explicit year, dates, source, and verification date;
they are not presented as a live feed. Update or archive them as dates change.

## Contact behavior

`?topic=event`, `party`, `tour`, or `enrollment` preselects the reason for contact.
The form validates required fields and produces a preview plus an encoded
`mailto:` link. Party inquiries go to the published programs contact; other
inquiries go to client services. Editing a field invalidates the previous draft.
Visitors review/send through their own email app or use UESL’s official form.
No message is sent, no reservation is made, and no personal data is stored by
this frontend. The preview also supports selecting/copying text without an email
app. No backend API or email delivery service was added.

## Validation

Run from the Frontend folder with Homebrew Ruby on the path:

```sh
export PATH="/opt/homebrew/opt/ruby/bin:$PATH"
BUNDLE_GEMFILE=Gemfile.local bundle exec jekyll build --config _config.yml,_config.local.yml
bash scripts/test_frontend.sh
BUNDLE_GEMFILE=Gemfile.local bundle exec ruby tests/community_render_test.rb
```

The frontend suite includes community page and calendar regression checks. The additional real Liquid/Jekyll
render check covers the UTC/Pacific boundary, escaped event text, and populated
and empty schedules. Browser checks covered 1366px desktop, 920px navigation,
390px mobile pages/menu, required form fields, query preselection, encoded email
preview, and stale-draft invalidation. No messages were sent. Existing legacy
duplicate-output warnings remain in the build, outside these routes.

The Events page uses the OCS student calendar’s FullCalendar 5.11.0 month, week and day views and imports its existing Sass from `_projects/systems/calendar/sass/main.scss`. The same grid shows staff-published gatherings, dated UESL reports and operating closures.

### Reviewing the events workflow

1. From Home, select **View event calendar**. Use the month arrows to browse earlier gatherings or open [July 2025](https://ueslgame.opencodingsociety.com/events/?month=2025-07) directly. The October 2024, July 2025 and February 2026 entries come from UESL publications linked on each card. These archive records use confirmed dates and have no registration.
2. From Events, open **Staff event manager**. An admin or teacher can save a draft, preview it, edit the venue, then publish when an organizer confirms the gathering. Refresh Events as a visitor to see it. Use a private local database when practicing with sample dates.
3. As a member, RSVP from event details and open **Profile → My events**. Staff can check guests in from the roster. Reload the member profile to see the attendance update. Photos and comments stay with that occurrence.
4. From **Game Maker → Make your first game**, choose the OpenCS Workbench, change the background, run the game and export the workspace JSON.

[Homepage](evidence/community-calendar/uesl-home-1280.jpg) ·
[Historical calendar](evidence/community-calendar/uesl-calendar-july.jpg) ·
[Private test account history](evidence/community-calendar/uesl-member-history-mobile.jpg) ·
[Mobile builder guide](evidence/community-calendar/uesl-workbench-guide-mobile.jpg).

### Shared event and photo components

Pass a verified event to `uesl-event-card.html` as `event`, plus the current ISO calendar date as `today`. The input supplies title, starts_at, ends_on, when, location, description and the registration URL. The list owns ordering and empty states. Pass a photo to `uesl-photo-row.html` as `photo`, with `title`, `collection`, `alt`, `image`, `width` and `height`. Use optional `context` for a date or other caption detail. Keep the venue and original URL in `location` and `source` for reference. Live album cards and the manager use `photoFigure` from `photo-gallery.mjs`: pass the API record with `caption`, `alt`, `credit`, `thumbnail`, `image`, `width` and `height`. The album index uses `photoPreview` for the selected cover. The image, caption and credit stay together if the thumbnail fails. On narrow screens the OCS grid collapses to a single column. On the detail page a keyboard user can open the viewer with Enter, close it with Escape or its Close button, and return to the opening link.

## Event photo and discussion review (#82, #83, #84)

Browser evidence from an isolated database with synthetic photos:
[mobile album](evidence/event-photos-discussion/event-album-mobile.jpg),
[staff manager](evidence/event-photos-discussion/staff-photo-manager.jpg), and
[mobile discussion](evidence/event-photos-discussion/event-discussion-mobile.jpg).
The walkthrough also checked rejected uploads, broken thumbnails, member
access denial, a failed discussion read, and a failed post that kept its draft.

1. Sign in with an existing UESL staff account (Teacher or Admin) and open
   **Staff event manager** from `/events/`. Choose a confirmed event or
   create a draft. Upload two approved JPEG, PNG, or WebP photos. Enter the event or venue for the caption, concise alt text, the public credit, and an internal
   permission reference. Keep participant names out unless approved.
2. Reorder the photos with **Move earlier/later** and use **Set as cover**.
   Publish the event when its logistics and photos are approved. Open its public
   gallery and check the cover, captions, and credits. The Gallery index
   should show the same selected cover. Tab to a photo, press
   Enter to enlarge it, and press Escape to close it and return to the link.
3. Verify that a regular member cannot manage photos. On the public event
   page, post and reply as a member, edit or remove your own text, then verify
   staff can remove someone else’s post but cannot edit it.

Checks:

```sh
BUNDLE_GEMFILE=Gemfile.local bundle exec jekyll build --config _config.yml,_config.local.yml
node --test tests/community-pages.test.cjs tests/community-inquiry.test.mjs tests/rendered-pages.test.cjs
BUNDLE_GEMFILE=Gemfile.local bundle exec ruby tests/community_render_test.rb
(cd ../Backend && .venv/bin/python -m unittest discover -s tests -p test_community_events.py)
```

The frontend and Backend must be deployed together to use live event features.
Keep the issues in review until the relevant PRs and browser evidence have been
reviewed. No unconfirmed UESL dates or new public photos are seeded by this work.
