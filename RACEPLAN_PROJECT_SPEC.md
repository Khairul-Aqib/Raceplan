# RACEPLAN
## Product, Functional Requirements, Technical Architecture and Delivery Roadmap

**Document version:** 1.0  
**Date:** 20 December 2026  
**Current prototype baseline:** 0.9.32, Overview Dual Theme  
**Project status:** Product direction defined. Existing web prototype available. SQLite schema drafted and validated independently. SQLite runtime and migration are not yet integrated.

---

## 1. Project overview

RACEPLAN is a race-planning and endurance-performance application. It helps runners prepare for trail races, ultramarathons and, later, road marathons. It uses an athlete's training history, race course, terrain, weather and nutrition preferences to create a practical race execution plan.

The first target users are trail and ultra runners. Marathon runners are the next target segment.

The product should answer five practical questions:

1. What is my current fitness and training status?
2. What should I expect from this course and race?
3. What is a realistic finish-time estimate?
4. What should I eat and drink, and when?
5. How should I execute the plan during the event?

RACEPLAN is intended to become a mobile application for iOS and Android. The current prototype is a browser-based web application hosted as a static site on Vercel. The first engineering priority is reliable on-device data storage. Cloud services are deliberately deferred.

## 2. Product principles

- Athlete-first: recommendations should use the athlete's own training history and profile where sufficient data exists.
- Course-aware: strategy should follow terrain, elevation, distance, checkpoints and race format, not distance alone.
- Weather-aware: heat, humidity and forecast conditions should influence pacing and hydration guidance where reliable data is available.
- Practical execution: instructions should be clear enough to follow during a race.
- Whole-pack fuelling: instructions should use complete product units, for example, “TAKE 1 GEL”, rather than fractional packets.
- Transparent estimates: show assumptions, data quality and uncertainty. Do not present estimates as guarantees.
- Offline resilience: essential race information and the saved plan should remain accessible without a network connection once stored locally.
- Data ownership: the athlete should be able to export and restore their own data.
- Controlled development: retain one stable baseline. Do not create a new release for every minor visual adjustment.

## 3. Target platforms and users

### Initial target

- Trail runners
- Ultra runners
- Runners preparing for long-distance endurance events

### Later target

- Road marathon runners
- Other endurance disciplines only after the running experience is validated

### Platforms

- Current prototype: responsive web application.
- Initial test environment: Android Chrome over HTTPS.
- Compatibility validation: iOS Safari and other supported mobile browsers.
- Longer-term product: packaged iOS and Android applications, subject to the chosen native runtime and storage approach.

## 4. User experience and navigation

The main navigation has five tabs. Settings is separate and opens from a profile or settings icon.

### 4.1 Overview

Purpose: the runner's daily home screen.

Expected content:
- Next upcoming race, when one exists.
- Current training block.
- Latest training sessions and recent updates.
- Current fitness and anticipated finish-time estimate.
- Finish estimate must be labelled as an estimate and show the relevant race context.
- The estimate should update when new valid training data changes the athlete assessment.

Sub-tabs: Dashboard, Activities.

### 4.2 Athlete

Purpose: the runner's profile and training intelligence.

Expected content:
- Athlete profile and experience.
- Body and training inputs relevant to the calculations.
- Training history and activity-derived metrics.
- Fitness assessment and trends.
- Training block and training load context.
- Nutrition and gut-fuelling experience/preferences.
- Clear indication when there is insufficient activity data for a reliable assessment.

Sub-tabs: Profile, Fitness, Training, Nutrition.

### 4.3 Course

Purpose: understand the event course and its demands.

Expected content:
- Race and course overview.
- GPX import and course map.
- Distance and elevation profile.
- Terrain-aware course segmentation.
- Checkpoints, aid stations, water points and planned stops.
- Weather forecast and route conditions.
- Loop course support. Checkpoint positions on repeated loops should be derived from the master loop and repeated consistently for each loop.

Sub-tabs: Overview, Map, Elevation, Checkpoints, Weather.

### 4.4 Race Strategy

Purpose: turn athlete and course information into an actionable execution plan.

Expected content:
- Estimated finish time and finish window.
- Pacing and effort guidance by terrain segment.
- Fuelling schedule.
- Hydration guidance.
- Checkpoint and aid-station plan.
- Race timeline and key actions.
- Race format and cutoff awareness.
- Whole-pack consumption instructions.
- Clear display of assumptions and missing inputs.

Sub-tabs: Summary, Fuelling, Hydration, Timeline.

### 4.5 History

Purpose: review prior training and race outcomes.

Expected content:
- Imported activities.
- Previous races and race reports.
- Historical strategy plans where retained.
- Trends and comparisons over time.
- Activity detail and source-file information when available.

Sub-tabs: Activities, Races, Reports.

### 4.6 Settings

Settings is separate from the five main tabs.

Expected settings:
- Athlete account/profile settings when accounts are introduced.
- Theme selection.
- Data export and restore.
- Local storage status and storage recovery guidance.
- Wearable connections in a later integration phase.
- Suunto and Strava should be one-time setup connections, with persistent connection status and reconnection only when required. Do not place connection setup in the main navigation.

## 5. Visual design direction

RACEPLAN uses one shared design system with two themes.

### Journal Edition, default light theme
- Natural paper/stone background.
- Earthy olive and restrained terracotta/orange accents.
- Strong contrast and clear data hierarchy.
- Premium athletic/editorial character.
- Avoid a soft wellness or lifestyle appearance.

### Field Edition, dark theme
- Deep forest/charcoal surfaces.
- Muted olive and burnt orange accents.
- Strong contrast for outdoor use.

Both themes share the same logo, typography, information architecture, navigation, calculations, charts and interactions. Theme selection belongs in Settings. The visual direction should remain spacious, athletic, premium and technical. Avoid excessive neon effects, crowded cards and decorative textures.

## 6. Functional requirements (FR)

Status labels:
- **Existing prototype:** present in some form in 0.9.32. This does not imply full production validation.
- **Required:** product requirement not yet confirmed as complete.
- **Later phase:** intentionally deferred.

### FR-01: Athlete profile
- Capture athlete identity and relevant running/training inputs.
- Inputs identified in the current prototype include runner name, age, weight, weekly volume, longest run, experience, resting heart rate, maximum heart rate, lactate-threshold heart rate and gut-fuelling experience.
- Save and restore the profile locally.
- Validate input ranges and identify missing values.
- Do not silently infer unknown physiological values.
- Status: profile inputs exist in the prototype, but persistent save/load is not confirmed in 0.9.32.

### FR-02: Activity import and history
- Import supported FIT, TCX and GPX activity files where parsers are available.
- Parse timestamps and activity metrics.
- Detect duplicate imports using a stable identity/fingerprint.
- Retain activity IDs and source identity where possible.
- Display activity history and activity detail.
- Persist imported activity data across reloads.
- Provide export and restore.
- Preserve raw source files for new imports once file-blob storage is implemented.
- Status: activity parsing and IndexedDB/localStorage history exist. Original source-file bytes are not retained in 0.9.32.

### FR-03: Athlete intelligence
- Assess athlete fitness using available historical activities and profile data.
- Use a minimum useful activity history before producing confident assessments. The product direction has discussed three to five historical activities as an initial data threshold, subject to validation.
- Reassess when new activities arrive.
- Explain when the available data is insufficient.
- Status: assessment logic exists in the prototype but needs systematic validation with reliable retained data.

### FR-04: Training context
- Store training phase/block and optional notes.
- Show the current training block on Overview and Athlete.
- Retain settings after restart.
- Status: a training context preference is stored locally in 0.9.32. Full training-plan intelligence is a future enhancement.

### FR-05: Race setup
- Create and edit a race.
- Capture race name, date, start time, cutoff, distance, race format, ambition/target, target finish time and relevant heart-rate/fuelling inputs.
- Support loop count and loop time limit.
- Keep a new race name blank until the user enters one.
- Persist race details and restore them after reload.
- Status: parts of the UI and calculations exist. Complete persistent save/load is not confirmed in 0.9.32.

### FR-06: Course import and analysis
- Import a GPX course.
- Retain source GPX file for new imports.
- Parse route points, distance and elevation where source data supports them.
- Display map and elevation profile.
- Divide the course by terrain and effort demands, not by fixed kilometre intervals alone.
- Persist parsed course and segments.
- Status: GPX parsing is present in the prototype, but course data is currently held in memory and is lost on reload.

### FR-07: Course features and checkpoints
- Add, edit and remove manual course features and planned stops.
- Support aid stations, water points and user-defined course markers.
- Associate features with course distance/position.
- Support loop courses by repeating master-loop checkpoint positions consistently.
- Persist all changes.
- Status: in-memory interactions exist. Persistent save/load is not confirmed.

### FR-08: Weather intelligence
- Display weather information relevant to a course and race time.
- Retain weather snapshots for later review.
- Use forecast conditions as an input to hydration and race strategy when the data is available and sufficiently current.
- Show forecast timestamp/source and avoid treating stale forecasts as live conditions.
- Status: weather module and a limited snapshot history exist. Detailed active route forecast arrays are not fully persisted.

### FR-09: Finish-time estimation
- Estimate finish time from athlete fitness and course/race demands.
- Reflect elevation, terrain, distance, race format and available weather inputs where validated.
- Show anticipated finish date/time when race start details support it.
- Display assumptions and confidence/uncertainty.
- Update estimates when relevant training or race data changes.
- Status: prototype UI and estimate logic exist. Accuracy validation remains required.

### FR-10: Nutrition and hydration strategy
- Generate a practical fuelling and hydration plan.
- Use athlete preferences and gut-fuelling experience.
- Account for race duration, terrain, checkpoints and weather where supported.
- Display whole-pack instructions, not fractional pack quantities.
- Show timing, quantity and action clearly.
- Status: fuelling profile and some strategy UI/logic exist. Persistence and field validation remain required.

### FR-11: Race strategy and simulation
- Generate a race execution plan from athlete, race, course and weather inputs.
- Present segment-level effort, estimated timing, fuelling and hydration actions.
- Support cutoff and loop constraints.
- Save each generated strategy and associate it with its race/course inputs.
- Restore the saved strategy after reload.
- Status: strategy/simulation is generated in memory and is not restored after reload in 0.9.32.

### FR-12: History and race reports
- Review activities, races and reports.
- Compare prior events and plans when data exists.
- Retain race outcomes for future athlete assessment.
- Status: activity history exists. A complete race-report workflow remains required.

### FR-13: Local data backup and restore
- Export user data in a documented backup format.
- Restore from backup with validation and duplicate protection.
- Show clear success/failure messages.
- Never silently overwrite the only copy of existing data.
- Status: activity JSON backup/restore exists in the current prototype. Full export of all app data is required.

### FR-14: Local-first SQLite storage
- Use a persistent SQLite database on the device/browser origin.
- Migrate current IndexedDB and localStorage data without deleting legacy records before verification.
- Store athlete profile, preferences, activities, races, courses, course segments, features, checkpoints, weather snapshots and strategies.
- Support offline read/write after database initialization.
- Status: schema v1 is drafted and validated with SQLite. Runtime integration and migration are not yet implemented.

### FR-15: Wearable/platform integrations
- Future connections include Suunto, Strava, Garmin, Coros and Amazfit, subject to API access and platform approval.
- Connections should be configured once in Settings and retain status.
- Support activity history import and, where technically permitted, race-plan export to supported devices.
- Status: future phase. Do not advertise live integrations as available until implemented and tested.

### FR-16: Cloud backup and multi-device sync
- Future phase only.
- Cloud account, remote backup and multi-device synchronisation are explicitly out of scope for the current SQLite milestone.
- Future cloud service should use authenticated per-user access and row-level data isolation.

## 7. Non-functional requirements (NFR)

### NFR-01: Data durability
- Saved data must survive normal page reloads and browser restarts.
- The app must distinguish persistent storage from temporary/in-memory storage.
- Never display “saved” if the database write failed.

### NFR-02: Data integrity
- Use stable IDs and duplicate detection.
- Use database transactions for multi-record operations and migrations.
- Enforce foreign-key relationships where appropriate.
- Validate imported data before committing it.

### NFR-03: Migration safety
- Migration must be repeatable and idempotent.
- Keep IndexedDB/localStorage legacy data until SQLite contents and counts are verified.
- Record migration status and schema version.
- Recover safely from interrupted migration.

### NFR-04: Offline operation
- Core saved athlete, race, course and strategy data should be readable offline.
- Local edits should persist offline.
- External weather and wearable refreshes require connectivity and should show last-updated timestamps.

### NFR-05: Performance
- Activity history should remain responsive as records grow.
- Use indexed columns for common lookups such as activity date, sport, race and course.
- Avoid loading large time-series payloads unnecessarily.
- Profile performance on representative mobile devices.

### NFR-06: Compatibility
- Validate on Android Chrome first.
- Validate on iOS Safari before declaring broad mobile-browser support.
- Detect OPFS and worker support at runtime.
- Provide a tested fallback or block writes with a clear explanation. Never silently fall back to volatile in-memory storage.

### NFR-07: Security and privacy
- Keep local data within the browser/device origin.
- Do not expose sensitive data through public URLs or logs.
- Use HTTPS in deployed environments.
- Cloud authentication and access policies are future work and must be completed before cloud data is enabled.

### NFR-08: Backup and recoverability
- Provide a full-data export format.
- Validate backup version and payload before restore.
- Keep original FIT/TCX/GPX files separately until the new import and backup workflow is proven.

### NFR-09: Usability
- Race-day instructions must be short, legible and action-oriented.
- Critical information should not depend on color alone.
- Theme contrast must remain accessible in bright outdoor and low-light conditions.
- Navigation and key actions should work on small mobile screens.

### NFR-10: Observability and diagnostics
- Provide a storage status view with database mode, last successful write, migration status and backup status.
- Record actionable error details without exposing private athlete data.
- Provide a way to export diagnostic information for troubleshooting.

### NFR-11: Maintainability
- Separate storage, parsing, calculations, UI and external integrations.
- Keep a versioned schema and migration scripts.
- Use a controlled release baseline and documented test results.

## 8. Technology stack

### 8.1 Current baseline, confirmed

| Layer | Current technology/state |
|---|---|
| Frontend | HTML, CSS and JavaScript in a largely single-file web prototype |
| Hosting | Vercel static hosting configuration |
| Activity persistence | IndexedDB with localStorage fallback |
| Preferences | localStorage |
| Cloud database | None |
| Authentication | None |
| Cloud file storage | None |
| SQLite | Schema draft only. Not integrated into the app |
| Wearable integrations | Not implemented as production connections |

### 8.2 Planned local-first stack

| Layer | Planned technology | Purpose |
|---|---|---|
| Frontend | Existing web UI, progressively modularised | Preserve approved user experience while improving maintainability |
| Hosting | Vercel static hosting | Deliver the web application |
| Database engine | SQLite WASM | Structured local database in the browser |
| Persistent browser storage | SQLite OPFS backend, subject to browser support | Keep SQLite database files persistent in supported browsers |
| Database execution | Web Worker | Run SQLite away from the main UI thread |
| Fallback | Tested persistent alternative, likely IndexedDB-backed SQLite or a supported native adapter | Handle browsers without required OPFS capabilities |
| Data interchange | Versioned JSON backup; original FIT/TCX/GPX files retained for new imports | Portability and recovery |

OPFS is not available in every browser context. SQLite WASM OPFS use requires worker support and suitable cross-origin isolation headers for the standard worker setup. Vercel configuration must be tested for the selected SQLite worker implementation. If OPFS is unavailable, RACEPLAN must not pretend an in-memory database is persistent.

### 8.3 Future native and cloud stack, deferred

| Layer | Candidate technology | Status |
|---|---|---|
| Mobile packaging | Capacitor or another maintained native wrapper | Evaluate after web storage validation |
| Native database | SQLite through a supported native plugin/adapter | Future mobile phase |
| Cloud database | Supabase PostgreSQL | Deferred by product decision |
| Authentication | Supabase Auth or equivalent | Deferred |
| Cloud file storage | Supabase Storage or equivalent | Deferred |
| Multi-device sync | Application-level sync queue, conflict rules and per-user access control | Deferred |
| Wearables | Official provider APIs/SDKs where access is granted | Deferred and subject to provider terms |

Do not implement Supabase or cloud synchronisation in the current milestone. Keep stable IDs and timestamps so a future sync layer remains possible.

## 9. Local SQLite data model

Schema v1 currently defines 13 tables:

1. `app_meta`: database and migration metadata.
2. `app_preferences`: versioned JSON preferences.
3. `athlete_profile`: athlete profile payload.
4. `activities`: activity metadata and full parsed payload.
5. `activity_files`: source file metadata and optional binary content.
6. `races`: race setup and event details.
7. `courses`: course metadata and parsed course payload.
8. `course_segments`: ordered terrain/course segments.
9. `course_features`: manual course features.
10. `checkpoints`: aid stations, water points and planned stops.
11. `weather_snapshots`: saved weather inputs.
12. `race_strategies`: generated strategy/simulation payloads.
13. `sync_metadata`: reserved metadata for future synchronisation. This does not implement cloud sync.

Complex payloads are retained as JSON within SQLite in the first schema so the migration preserves fields not yet fully normalised. Frequently queried fields are separate columns and indexed. The schema file delivered with this package is `raceplan_local_schema_v1.sql`.

## 10. Existing data migration map

Confirmed current storage in 0.9.32:

- IndexedDB database `raceplan_local_data`, object store `activity_history`, current activity snapshot.
- localStorage key `raceplan_activity_history_v094`, activity fallback/recovery snapshot.
- localStorage key `raceplanFuelProfile`, preferred fuel product and carbohydrate value.
- localStorage key `raceplan_training_context_v1`, training phase and note.
- localStorage key `raceplan_theme`, `journal` or `field`.
- localStorage key `raceplan_race_format_v1`, format, loop count and loop time limit.
- localStorage key `raceplan_weather_snapshots_v1`, up to ten weather snapshots.

Migration rules:
- Copy all parsed activities and preserve IDs and identity/fingerprint evidence where available.
- Preserve each preference payload without changing its meaning.
- Generate stable IDs only where legacy records do not have IDs.
- Verify counts and representative payloads before marking migration complete.
- Keep the legacy stores until the user has verified the SQLite copy and a backup has been created.
- Existing activity records do not contain the original uploaded FIT/TCX/GPX bytes. Those source files cannot be reconstructed from parsed records. Preserve the original files separately until the new upload workflow stores them.
- Athlete profile, full race setup, course state, manual course features, planned stops, active route forecast details and generated strategy are not fully persisted in the current source. There is no complete legacy data set to migrate for these items. The SQLite implementation must add persistence for future entries.

## 11. Limitations and workarounds

### 11.1 Browser storage is device- and origin-specific
Limitation: local SQLite in a browser is tied to that browser profile and website origin. Clearing site data, using private browsing or changing browser/device can remove access to the local database.

Workaround: keep JSON export/restore. Do not clear browser data during testing. Keep original activity files. Cloud backup is a later phase, not part of the current milestone.

### 11.2 OPFS support varies
Limitation: browser versions, private mode, worker restrictions and security context affect OPFS availability.

Workaround: run a startup capability check. Test Android Chrome and iOS Safari. Use a persistent fallback only after it passes the same durability tests. If no persistent backend is available, show a clear blocking message before accepting data.

### 11.3 Vercel is static hosting
Limitation: Vercel static hosting is not the local database and does not provide a persistent SQLite file for each user.

Workaround: SQLite runs in the user's browser/device. Vercel serves the application and required worker/WASM assets. Configure and test required response headers and asset paths. Do not store user database files on the static deployment.

### 11.4 Existing raw activity files are missing
Limitation: current activity history stores parsed data and fingerprints, not the original uploaded file bytes.

Workaround: retain original FIT/TCX/GPX files outside RACEPLAN until migration is complete. Store original file bytes for new imports in SQLite or an app-managed file store.

### 11.5 Current app has incomplete persistence
Limitation: profile, race, course, checkpoints and generated strategy are not fully saved across reloads in 0.9.32.

Workaround: add explicit SQLite save/load operations for each entity. Add restart tests for every screen before declaring the milestone complete.

### 11.6 Wearable integrations depend on providers
Limitation: APIs, permissions, partner access, rate limits and export capabilities differ by provider. A user interface alone does not establish a working integration.

Workaround: implement one provider at a time after API access is confirmed. Begin with activity file import/export and then add authorised API connections. Clearly label unsupported functions.

### 11.7 Weather is external and time-sensitive
Limitation: forecasts require connectivity and become stale.

Workaround: store timestamped snapshots and show last updated time. Keep the last saved plan available offline but label weather data as stale when appropriate.

### 11.8 Finish-time and nutrition outputs are estimates
Limitation: estimates depend on input quality, training data, course accuracy, weather and individual response. They are not guaranteed outcomes or medical advice.

Workaround: expose assumptions, uncertainty and data sufficiency. Allow user adjustments. Validate against completed races before making strong claims.

### 11.9 Prototype is not a production mobile app
Limitation: 0.9.32 is a web prototype. It is not a fully packaged iOS/Android application and does not provide cloud accounts or cross-device sync.

Workaround: validate product logic and local data first. Evaluate native packaging and native SQLite only after the browser prototype passes storage and recovery tests.

## 12. Delivery phases and exit criteria

### Phase 0: Product definition and visual baseline
Scope:
- Confirm target users, navigation, core workflows and visual design.
- Preserve Overview dual-theme baseline.
- Freeze 0.9.32 as the current reference build.

Exit criteria:
- Five-tab navigation and separate Settings agreed.
- Journal Edition and Field Edition design direction agreed.
- No unresolved product-level navigation decisions blocking storage work.

Status: product direction agreed. Current baseline: 0.9.32.

### Phase 1: Data audit and SQLite design
Scope:
- Audit every current localStorage key and IndexedDB store.
- Define schema and migration mapping.
- Validate schema with a real SQLite engine.

Exit criteria:
- Current storage inventory documented.
- Schema executes and constraints are checked.
- Migration gaps are documented.

Status: audit completed and schema v1 validated independently. SQLite is not yet integrated.

### Phase 2: SQLite runtime and safe migration
Scope:
- Integrate SQLite WASM in a worker.
- Implement persistent OPFS storage and capability detection.
- Configure Vercel headers and worker assets.
- Migrate IndexedDB activity data and localStorage preferences.
- Keep legacy copies until verified.
- Add migration state and rollback/recovery handling.

Exit criteria:
- App reports actual storage mode.
- Migration is repeatable and idempotent.
- Counts and payloads match the legacy data.
- Reload and browser restart retain migrated records.
- No legacy data is deleted before explicit verification.

Status: not started in the deployable app.

### Phase 3: Complete app persistence
Scope:
- Persist athlete profile.
- Persist race setup.
- Persist GPX courses and segments.
- Persist manual course features and checkpoints.
- Persist active weather snapshots.
- Persist generated strategies and simulation results.

Exit criteria:
- Each screen restores saved state after reload.
- Edit/delete operations update SQLite correctly.
- Foreign-key and cascade behaviour is tested.

Status: not started in the deployable app.

### Phase 4: Reliability and device testing
Scope:
- Test offline use, interrupted writes, duplicate imports and backup restore.
- Test database quota and unavailable storage scenarios.
- Test Android Chrome and iOS Safari.
- Test large activity histories and course files.

Exit criteria:
- No silent data loss in test scenarios.
- Backup restore is verified.
- Storage failures are visible and actionable.
- Performance is acceptable on target devices.

Status: pending.

### Phase 5: Athlete and course intelligence validation
Scope:
- Validate athlete assessment against representative activity histories.
- Validate terrain segmentation and course calculations.
- Validate finish-time estimates against known race outcomes.
- Validate fuelling/hydration instructions and whole-pack quantities.

Exit criteria:
- Test datasets and expected outputs documented.
- Known calculation failures resolved.
- Uncertainty and data sufficiency communicated.

Status: pending. Use synthetic and consented test data. Do not assume previous prototype calculations are validated.

### Phase 6: Mobile packaging and wearable integrations
Scope:
- Evaluate Capacitor or a native application approach.
- Evaluate native SQLite adapter.
- Integrate wearable providers individually after access is confirmed.
- Test watch file export/import and supported race-day capabilities.

Exit criteria:
- Supported platforms and features documented.
- Each provider connection tested end-to-end.
- Store policies and permission requirements met.

Status: future phase.

### Phase 7: Cloud backup and multi-device sync
Scope:
- Add authentication and cloud database.
- Add secure per-user data access.
- Add cloud file storage for original activity/course files.
- Add sync queue, conflict resolution and delete propagation.

Exit criteria:
- Security policies and isolation tests pass.
- Offline edits sync safely.
- Duplicate and conflict scenarios pass.
- User can restore data on a second device.

Status: explicitly deferred. No cloud implementation now.

### Phase 8: Launch readiness
Scope:
- Product analytics with privacy controls.
- Support and recovery processes.
- Terms, privacy policy and data export/deletion workflows.
- Pricing and freemium/subscription implementation.
- Store submissions and operational monitoring.

Status: future phase.

## 13. Test plan for the SQLite milestone

Minimum acceptance tests:

1. Import five representative FIT/TCX/GPX activities.
2. Confirm imported records appear in History.
3. Close and reopen the app. Confirm all five remain.
4. Restart the browser. Confirm all five remain.
5. Confirm duplicate imports do not create duplicate activity records.
6. Disable network access. Confirm saved history and saved plans remain accessible.
7. Change fuel preferences and theme. Restart and confirm both settings remain.
8. Create an athlete profile. Restart and confirm values remain.
9. Create a race. Restart and confirm race details remain.
10. Import a GPX course and add checkpoints. Restart and confirm the course and checkpoints remain.
11. Generate a race strategy. Restart and confirm the strategy remains.
12. Export a full backup and restore it into a clean test database.
13. Interrupt a migration and restart. Confirm migration resumes safely without duplicates or data loss.
14. Simulate unavailable OPFS and quota/write errors. Confirm the app reports the real status and does not claim data was saved.
15. Verify legacy IndexedDB/localStorage records remain until migration verification is complete.

The initial user test dataset previously included five paddle activities and three Suunto running FIT files supplied by a friend. Keep test athlete identity and consent clear. Do not mix test athlete data with the owner's personal profile.

## 14. Development and release controls

- Keep 0.9.32 as the reference baseline until a meaningful milestone passes.
- Do not issue a new version for minor copy or visual tweaks.
- Use controlled internal builds during engineering.
- A new deployable version is issued only after the SQLite milestone has passed its defined acceptance tests.
- Keep source, schema, migration scripts, README and test evidence together in each milestone package.
- Preserve the old prototype archive and user backups.
- Do not label the prototype production-ready until data integrity, compatibility, security and recovery have been tested.

## 15. Current known status summary

| Area | Status as of 20 Dec 2026 |
|---|---|
| Product direction and five-tab UX | Agreed |
| Dual-theme design direction | Agreed |
| Current web prototype | 0.9.32 available |
| Existing activity persistence | IndexedDB/localStorage |
| Existing preferences | localStorage |
| Full persistence of profile/race/course/strategy | Incomplete |
| SQLite schema v1 | Drafted and independently validated |
| SQLite runtime | Not integrated |
| Legacy data migration | Not implemented |
| OPFS and Vercel worker setup | Not implemented or device-tested |
| Full backup/restore | Not implemented for all app data |
| Cloud sync | Deferred by decision |
| Wearable API connections | Deferred |
| Native iOS/Android packaging | Deferred |

## 16. Key technical references

- SQLite WASM persistence: https://sqlite.org/wasm/doc/trunk/persistence.md
- SQLite WASM project and worker examples: https://github.com/sqlite/sqlite-wasm
- Vercel deployment platform: https://vercel.com/docs

These references should be checked again during implementation because browser support, package versions and deployment requirements change.

---

**Project decision:** Build and validate reliable local SQLite storage first. Cloud backup and multi-device synchronisation come later. Preserve the approved RACEPLAN experience while the data foundation is rebuilt.
