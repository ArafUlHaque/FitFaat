# FitFaat - Design Language

FitFaat uses a **playful** visual style: bright colours, rounded
shapes, heavy dark outlines, and buttons and cards that look like
they can be pressed.

The style borrows the look of a game, not its mechanics.
Do not add XP, levels, streaks, badges, leaderboards, or friend
challenges. They are not in `docs/requirements/requirements.md`.

The Figma file is the source of truth for components.
This document explains how to use them.

## Figma

File: [FitFaat](https://www.figma.com/design/Hdg7b2cFmstlGmipSqjqB8/FitFaat)

| What | Where |
| --- | --- |
| Foundations: colour, type, shape, spacing, do and don't | [Style Guide → Foundations](https://www.figma.com/design/Hdg7b2cFmstlGmipSqjqB8/FitFaat?node-id=7-71) |
| Playful kit: colours, type, components, icons | [Style Guide → Playful kit](https://www.figma.com/design/Hdg7b2cFmstlGmipSqjqB8/FitFaat?node-id=29-103) |
| Reference screens: landing, login, sign-up | [Landing & Auth → Playful redesign](https://www.figma.com/design/Hdg7b2cFmstlGmipSqjqB8/FitFaat?node-id=30-523) |
| App shell kit: hub tiles, top bar, feature header, premium | [Style Guide → App shell kit](https://www.figma.com/design/Hdg7b2cFmstlGmipSqjqB8/FitFaat?node-id=55-181) |
| App shell screens: home hub (populated, empty), feature page template | [Member Features → App shell (shared)](https://www.figma.com/design/Hdg7b2cFmstlGmipSqjqB8/FitFaat?node-id=56-594) |
| Feature screens | Member Features page, one section per member |
| Exercise library kit and screens (Member 1) | [Style Guide → Exercise library kit](https://www.figma.com/design/Hdg7b2cFmstlGmipSqjqB8/FitFaat?node-id=62-220), [Member Features → Exercise library](https://www.figma.com/design/Hdg7b2cFmstlGmipSqjqB8/FitFaat?node-id=63-1003) |
| Programme generator kit and screens (Member 1) | [Style Guide → Programme generator kit](https://www.figma.com/design/Hdg7b2cFmstlGmipSqjqB8/FitFaat?node-id=83-180), [Member Features → Programme generator](https://www.figma.com/design/Hdg7b2cFmstlGmipSqjqB8/FitFaat?node-id=84-798) |
| Workout sessions kit and screens (Member 1) | [Style Guide → Workout sessions kit](https://www.figma.com/design/Hdg7b2cFmstlGmipSqjqB8/FitFaat?node-id=226-207), [Member Features → Workout sessions](https://www.figma.com/design/Hdg7b2cFmstlGmipSqjqB8/FitFaat?node-id=227-2227) |
| Programme adjustment kit and screens (Member 1) | [Style Guide → Programme adjustment kit](https://www.figma.com/design/Hdg7b2cFmstlGmipSqjqB8/FitFaat?node-id=257-225), [Member Features → Programme adjustment](https://www.figma.com/design/Hdg7b2cFmstlGmipSqjqB8/FitFaat?node-id=258-3327) |
| Recipes and Habits kit (Member 2) | [Style Guide → Member 2 kit](https://www.figma.com/design/Hdg7b2cFmstlGmipSqjqB8/FitFaat?node-id=138-181) |
| Recipes screens (Member 2) | [Member Features → Recipes](https://www.figma.com/design/Hdg7b2cFmstlGmipSqjqB8/FitFaat?node-id=140-1564) |
| Habits screens (Member 2) | [Member Features → Habits](https://www.figma.com/design/Hdg7b2cFmstlGmipSqjqB8/FitFaat?node-id=141-1892) |

Rules for working in Figma:

- Design feature screens in this file, on the Member Features page.
  Copies in other files lose their link to the kit and will not
  receive updates.
- Use component instances and the `playful/*`, `brand/*`, `ink/*`,
  `text/*`, and `surface/*` variables. Do not type hex values or
  detach components.
- Use only the `Playful/*` text styles. The older Barlow Condensed
  and Inter styles belong to the first draft and are superseded.
- If a component is missing, add it to the Playful kit as a
  component and tell the team. Do not draw a one-off copy.
- Name frames `Feature — Device / State`, for example
  `Food diary — Desktop / Empty`.
- When several screens are states of one page, make the shared part
  a component inside the main screen and place instances on the
  others. Edit the main screen; changes made on an instance stay on
  that screen and stop later updates for that part. Current main
  screens and their shared parts:
  - Library Results: Page top (title and tabs) and Filters.
  - Proposed programme: the whole page content. The Swap exercise
    screen uses it.
  - Quiz 1 Goal: the question header (progress, step label,
    question).
  - Home hub Populated: the tile groups.
  - Recipes Editor: the whole page content ("Recipe editor /
    Content"). Seven screens use it: Servings error, New recipe
    (ingredient rows hidden, empty-table message, Delete hidden,
    Save at 45% opacity, per-serving values shown as "–"), Cooked
    weight (toggle on Cooked weight, "g cooked" stepper, "Per 100 g
    cooked" card), and the Add ingredient, Log a serving and Delete
    recipe screens, which place a scrim and a dialog over it.
  - Habits Today: the whole page content. The New habit screen
    uses it under a scrim.
  - Workouts Live session: the whole page content ("Workout session
    / Content"). The Invalid set values screen uses it, with set 3
    switched to the Error state, the error banner shown and the Rest
    Timer Card set to Idle.

## Colour

### Base

| Token | Hex | Use |
| --- | --- | --- |
| `playful/cream` | `#FBFDF6` | Page background |
| `surface/canvas` | `#FFFFFF` | Cards, fields, alternate sections |
| `playful/track` | `#EAF0E0` | Progress-bar tracks, quiet fills |
| `ink/900` | `#0E0F0C` | Outlines, headings, primary text |
| `text/body` | `#4A4D45` | Body copy |
| `text/muted` | `#7C8076` | Helper text and captions only |
| `playful/field-border` | `#CBD5BE` | Unselected input and chip borders |
| `brand/lime` | `#A3E957` | Primary buttons, selected chips |
| `brand/lime-pale` | `#E8F9D6` | Lime tiles, auth side panel |

### Feature colours

Each feature area has one colour. Use it for that area's tiles,
pills, icons, and empty-state illustrations, so users can tell
the areas apart.

| Feature area | Colour | Main | Ink (text and icons) | Pale (fills) |
| --- | --- | --- | --- | --- |
| Exercise library | Lime | `#A3E957` | `#3F7A0E` | `#E8F9D6` |
| Workout log | Orange | `#FF8A3D` | `#C2520F` | `#FFF1E6` |
| Workout plans, profile | Purple | `#8B6CF0` | `#5B3FC8` | `#F1ECFF` |
| Food diary, food photos | Blue | `#3AA0D8` | `#1A6A9E` | `#E3F3FC` |
| Recipes, meal planning | Yellow | `#FFC93C` | `#8A6400` | `#FFF6D6` |
| Measurements, progress | Pink | `#F06292` | `#B02A55` | `#FFE9EF` |
| Premium | Teal | `#5DD3B6` | `#0F6E56` | `#E1F7F0` |

The dashboard combines all of them, with each card in the colour
of the feature it links to.

Teal (`playful/teal`, `playful/teal-ink`, `playful/teal-pale`) is
reserved for premium: the Go premium button, the premium home tile,
and premium-only labels. Premium uses the Tabler `diamond` icon.
Do not use black or a crown for premium.

Purple is also the shared colour for focus and selection
(focused input border, selected goal option).

### Data and status

| Token | Hex | Use |
| --- | --- | --- |
| `data/protein` | `#38BDF8` | Protein in charts and macro bars |
| `data/carbs` | `#FFB547` | Carbohydrates |
| `data/fat` | `#F47CAB` | Fat |
| `status/success` | `#2EAD4B` | Saved, completed |
| `status/warning` | `#FFC21A` | Warnings |
| `status/error` | `#D93036` | Errors, destructive actions |
| `status/error-bg` | `#FDECEC` | Error banner background |

### Colour rules

- Put dark text (`ink/900`) on lime and the other bright colours.
  White text on lime has a 1.5:1 contrast ratio and is unreadable.
- Put coloured text only on its own pale fill, using the ink
  shade (for example, purple ink on purple pale).
- Never use colour as the only signal. Pair it with text or an icon.

## Typography

The only font is **Nunito** (Google Fonts), in the weights Medium 500,
Bold 700, ExtraBold 800, and Black 900.

| Style | Weight / size | Line height | Use |
| --- | --- | --- | --- |
| `Playful/Display L` | Black 64 | 105%, −1.5% tracking | Desktop landing hero |
| `Playful/Display M` | Black 48 | 108%, −1.5% | Mobile hero, big numbers |
| `Playful/Heading H1` | Black 36 | 115%, −1.5% | Page titles |
| `Playful/Heading H2` | Black 28 | 120% | Section titles |
| `Playful/Heading H3` | ExtraBold 20 | 125% | Card titles |
| `Playful/Title` | ExtraBold 16 | 130% | List items, small headings |
| `Playful/Body L` | Medium 18 | 155% | Intro paragraphs |
| `Playful/Body M` | Medium 16 | 150% | Default body text |
| `Playful/Body S` | Medium 14 | 145% | Secondary text |
| `Playful/Label` | ExtraBold 14 | 130% | Input labels |
| `Playful/Caption` | Bold 12 | 135% | Helper text, pills, units |
| `Playful/Button M` | ExtraBold 16 | 125% | Medium buttons |
| `Playful/Button S` | ExtraBold 14 | 125% | Small buttons |

Use sentence case everywhere. Do not set text in all capitals.

## Shape and Spacing

**The chunky border** is the signature of the style. Buttons, tiles,
cards, and goal options have an `ink/900` outline that is
**2px on the top and sides and 4px on the bottom**. Chips and day
toggles use 2px and 3px.

| Element | Corner radius |
| --- | --- |
| Buttons, input fields | 14 |
| Goal options | 18 |
| Feature tiles, cards | 20 |
| Chips, pills, day toggles | Fully rounded (999) |

Spacing uses a 4px scale: 4, 8, 12, 16, 24, 32, 48, 64, 96.

| Layout | Desktop (1440) | Mobile (390) |
| --- | --- | --- |
| Page side padding | 80 | 20 |
| Section top and bottom padding | 96 | 48 |
| Gap between section title and content | 48 | 24 |
| Gap between cards in a grid | 24 | 16 |

Avoid drop shadows on playful components. The thick bottom border
already gives depth.

## Components

| Component | Variants | Notes |
| --- | --- | --- |
| Playful Button | Primary (lime), Secondary (white), Dark; sizes M (56px) and S (44px) | Use one Primary button per view. Dark is for use on lime or pale panels. |
| Playful Input | Default, Focus, Error | Label above, 54px field, optional helper text below. Focus uses a purple border; Error uses a red border with red helper text. |
| Feature Tile | Lime, Orange, Purple, Blue, Yellow, Pink | Icon, title, and description. Pick the colour for its feature area. |
| Goal Option | Selected, not selected | Large icon card for single-choice questions. |
| Choice Chip | Selected, not selected | Rounded pill for one or several short options. |
| Day Toggle | Selected, not selected | 44px circle for each day of the week. |
| Step Header | Steps 1–3 | Progress bar and "Step X of 3" for multi-step forms. |
| Pill | Purple, Orange, Lime | Small tag for labels such as "Example" or a status. |
| Playful Logo | Light, Dark | Light on cream or white, Dark on ink. |
| Auth Side Panel | — | Left half of the desktop login and sign-up screens. |
| Top Bar | — | Top of the home hub: logo, Premium Button, Avatar. |
| Feature Header | — | Top of every feature page: Back Button, breadcrumb, Nav Pills, Avatar. |
| Hub Tile | Lime, Orange, Purple, Blue, Yellow, Pink, Neutral | Home hub tile with icon, title, and a one-line summary. Neutral is for features without a colour. |
| Premium Tile | — | Wide teal tile on the home hub. |
| Premium Button | — | Teal button with the diamond icon. |
| Back Button | — | White button with an arrow, labelled "Home". |
| Nav Pill | Default, Selected | Links the pages in one group on the feature header. |
| Avatar | — | Profile button showing initials. No photos. |
| Tab | Selected, not selected | Switches views inside one page, such as All exercises and Favourites. |
| Filter Chip | — | An active filter on a lime chip with an × that removes it. |
| Alert Banner | — | Page-level error with a red border and icon; the text stays dark. |
| Heart Toggle | Saved, not saved | 44px favourite button. Its label says "Add to favourites" or "Saved to favourites". |
| Exercise Card | Saved, not saved | Exercise library result: media, name, muscle pill, equipment. |
| Quiz Progress | Steps 1–5 | Back arrow, five purple segments, and "X of 5" for the programme quiz. |
| Template Card | Best match, other | A programme template. Five segments show how many of the 5 quiz answers it matches; unmatched segments use `playful/track`. |
| Reason Box | — | Yellow "Why this fits you" note that explains the match (Figma: purple "Why this programme"). |
| Day Cell | Workout, Selected, Rest | One day of the programme week. Rest days use a dashed border. |
| Week Dot | Current, Upcoming | One week of the programme in the progress row. |
| Programme Exercise Row | — | Muscle pill, exercise name, sets × reps · weight, and a Swap Chip. |
| Swap Chip | — | Small white button that opens the swap pop-up. |
| Swap Option | Selected, not selected | An alternative exercise in the swap pop-up. |
| Ingredient Row | — | Recipe ingredient: name, raw amount in g, energy in kcal, and a remove button. |
| Macro Line | Protein, Carbs, Fat | Coloured dot, macro name and grams, using the `data/*` colours. |
| Segmented Toggle | Servings, Cooked weight | Chooses how a recipe is split. |
| Stepper | — | Minus and plus buttons around a number, such as servings. |
| Recipe Card | — | A saved recipe on the Recipes list: name, servings, kcal and macros per serving. |
| Habit Tile | To do, In progress, Selected, Complete | A habit for today: progress ring, name, amount and an action. Selected marks the habit whose history is open. |
| Reminder Banner | — | Purple in-app reminder for a habit that is due, with Dismiss. |
| History Cell | Met, Partly, Missed, Today | One day in a habit's history grid. |
| Stat Box | — | A small labelled number, such as days met in the last 4 weeks. |
| Set Row | To do, Done, Error, Saved, Editing | One set in a workout: set number, last time, kg, reps, effort (Easy, Good or Hard) and an action. To do, Done and Error are for the live session; Error blocks ticking the set. Saved and Editing are for a past session, with Last time hidden. |
| Session Exercise Item | Current, Default, Done | An exercise in the live session's list with its sets done, such as "2 of 3 sets". |
| Rest Timer Card | Resting, Idle | Ring countdown beside the live session's set table. Resting: the orange ring shows rest left, the next set, and −15 s, +15 s and Skip rest. Idle: the planned rest before a set is ticked. Idle's text isn't linked to the Time and Next properties, so edit it directly. |
| Session History Header, Session History Row | — | The Past sessions table on the Workouts page: date, workout, exercises, time, volume and View. Turn on Edited when sets were changed after finishing. |
| Comparison Header, Comparison Row | Up, Down, New | One exercise on the finish summary compared with the last session of the same workout. |

Icons are [Tabler Icons](https://tabler.io/icons), outline style,
2px stroke, in the `Icon/*` components. In code, use the same icon
names from the Tabler set.

## App Shell

Signed-in pages use a **home hub** layout. There is no sidebar.

**Home hub** (route `/`). This page is also the dashboard.

- Top bar: Playful Logo on the left; the Go premium button and the
  profile avatar on the right.
- A greeting and today's date.
- A "Today" row: the scheduled workout with a Start workout button,
  calories against the daily target, and the weight trend.
- Feature tiles in three groups. Each tile has the feature's colour,
  icon and name, plus one line of live summary, such as
  "12 favourites".
  - Training: Exercise library, Workouts, Programmes, Activity.
  - Nutrition: Food diary, Recipes, Meal plans, Habits.
  - Progress: Measurements, Weekly review, and a wide premium tile.

**Feature pages.** Every other signed-in page starts with a feature
header:

- A ← Home button and a breadcrumb, such as
  "Training › Exercise library".
- On the right, pills linking the other pages in the same group,
  with the current page selected in its feature colour.
- Below the header: the page title (`Playful/Heading H1`), a
  one-line subtitle, and at most one Primary button.

Summaries on the hub must use the user's real records. Show missing
data as empty, not invented.

**Account menu.** Selecting the avatar opens a small menu with the
user's name and email and a Sign out item. It isn't in Figma yet; add
it to the App shell kit.

### Where the code differs from Figma

These were agreed for the first client release. Update Figma to match.

- **Sign-up is one step.** Only name, email and password. The goal,
  experience, equipment and training-day questions (Figma sign-up
  steps 2 and 3) are asked by the programme generator instead. Step 1
  has no Step Header, its subtitle is "Free to use. Takes less than a
  minute.", and its button says "Create account".
- **Landing "How it works"**: step 1 is "Create your account", and
  step 2 describes the generator's questions. The landing nav links
  are Features and How it works, and the CTA subtitle is "Create a
  free account and build your first workout plan."
- **Left out until they exist**: "Forgot password?" on login, and the
  Privacy, Terms and Contact links in the landing footer.
- **Hub calories** shows no daily target ("/ 2,200 kcal") yet. Meal
  plans now saves one (`GET /api/v1/meal-plans/targets`), so the hub
  can show it once the hub's owner wires it in.
- **Hub on phones**: one column of Today cards and tiles (two columns of
  tiles on tablets). There is no mobile hub in Figma yet.
- **Exercise library** (`/exercises`, `/exercises/:id`):
  - A loading state shows grey placeholder cards. It isn't in Figma yet.
  - More than 20 results get Previous and Next buttons with "Page 2 of
    10" below the grid.
  - Clear filters removes the muscle and equipment chips. The No results
    button clears the search as well ("Clear search and filters").
  - The Heart Toggle's label stays "Save {exercise} to favourites", and
    `aria-pressed` says whether it is saved.
  - On the detail page, the save button reads "Add to favourites" until
    the exercise is saved. The "Example data" pill is left out because the
    data is real, and the wger credit line is shown because the CC BY-SA
    licence requires it.
  - On phones the cards are one column, the filters stack and the
    detail page puts the media above the text.
- **Workouts** (`/workouts`, `/workouts/:id`, `/workouts/:id/summary`):
  - Added because a session can't work without them, but not designed
    in Figma yet: an Add exercise dialog (search the library, then
    Add), a Remove exercise link under the set table, an × at the end
    of each set row to remove that set, and loading placeholders.
    Discard, Remove exercise and removing a ticked set ask for
    confirmation with the browser's own confirm box.
  - A new exercise starts with one set, not the plan's number of sets.
  - The live header has no elapsed-time chip; the time is still
    recorded when the workout is finished.
  - The idle Rest Timer Card has a "Rest between sets" picker
    (30 s to 5 min) under the ring. The pick is remembered for that
    exercise.
  - The workout name in the live header can be edited in place, and
    the date chip opens the browser's date picker.
  - With no unfinished workout and no programme day today, the orange
    card offers "Start empty workout". An unfinished workout shows a
    "Resume" card instead of today's programme day.
  - Past session: Edit sets shows the pencils and a "Workout details"
    form (name, date, time in minutes); not-done sets read "Not done".
  - The finish summary says "This is your first {name}" and "First
    time" when there's no earlier session of the same name.
  - On phones the three live-session columns stack, and the set and
    comparison tables scroll sideways.
- **Programmes** (`/programmes`, `/programmes/new`, `/programmes/custom`, `/programmes/:id`):
  - Not in Figma yet: the Programmes home (saved programmes as cards,
    the newest marked "Current", a New programme button, an empty
    state, and a purple banner to continue or discard an unsaved
    programme) and the saved programme page (Delete, Start today's
    day, and the week, with today marked). The current programme has a
    "Current" pill; the others have a "Use in Workouts" button that
    makes them current. A new programme is current once saved. Its Edit programme button opens the same
    editor as a new programme (with Cancel and Save changes, and no
    "Why this fits you"); saved edits don't change workouts already
    logged.
  - The quiz has the 5 Figma steps. The equipment chips are the items
    the generator knows (Barbell, Dumbbells, Bench, Pull-up bar, Cable
    machine, Kettlebell, Resistance band) plus Full gym (all of them)
    and Bodyweight only. Step 3 asks "Which best describes you?"
    (Figma: "How much have you trained before?") and each card shows
    a short hint ("New, or under 6 months"). Step 5 offers 20, 30, 40,
    50, 60, 75, 90 and 120 min (Figma: 30, 45, 60, 90).
  - Template Card: there is no "weeks" length (programmes have none
    yet), the tag is "Best match" or "Also fits", and the segments
    show the match score (one per 20 points, with "92% match" under
    them) rather than "Matches 4 of 5 answers". The card shows the
    template's description.
  - Proposed programme: no "Week 1 of 8" row or week dots. The Reason
    Box is a yellow note (yellow-pale, chunky ink border, a yellow
    speech-bubble icon) headed "Why this fits you" instead of Figma's
    purple "Why this programme", so it stands apart from the purple
    selected day; it lists the generator's reasons as bullets. Exercise rows
    show sets × reps · rest instead of a weight, and every row has an
    Edit button (sets, reps, rest, Remove from day) next to Swap; Swap
    only shows when the movement has alternatives for the user's
    equipment. The day header has a "Move to" dropdown for the user's
    free training days, and warns in red when the day is longer than
    the chosen session length. The name has a Rename button.
  - The Swap dialog lists names only (no equipment label) and the
    muscle pill shows the movement group ("Legs", "Chest"); exercises
    the user added show "Added". Add exercise uses the same search
    dialog as Workouts.
  - "No template fits" lists the reasons and the suggested changes as
    sentences, and shows the answers as pills.
  - Going back to Other templates after editing asks for confirmation
    with the browser's own confirm box, and so do Delete and
    cancelling an edit with changes.
  - Workouts has a "Your programme" section under the top cards (not
    in Figma): the current programme's week, a Programme dropdown to
    switch when there is more than one, and the chosen day's exercises
    with a Start button. Any day can be started; a day that isn't
    today is logged as today's workout, and a line under the list
    says so. Only one workout can be open: starting a programme day
    replaces an open workout that is still empty, and if the open one
    has exercises, a red banner explains and offers Resume.
  - The answers and the edited programme are kept for the browser tab
    (sessionStorage) until saved, so a refresh doesn't lose them.
  - Build your own (`/programmes/custom`, not in Figma): a programme
    made without the quiz. The Programmes home has a "Build your own"
    button next to New programme (also in the empty state and on the
    "No template fits" screen). Step 1 is a card with the name and Day
    Toggles for the training days; then the same editor opens with
    empty days called Day A, Day B, ... Rest days show "+ Add day",
    and each day has Rename day and Remove day (Remove asks first when
    the day has exercises). Saving names the first empty day in a red
    banner. Custom programmes show a "Built by you" pill instead of
    the goal and answer pills, have no session length (minutes are
    the estimate from the exercises), and their Edit programme allows
    the same day changes. Rename day is also offered on generated
    programmes. The draft is kept in sessionStorage like the quiz's.
  - Adjust and History (`/programmes/:id/adjust`, `/programmes/:id/history`,
    requirement 4.8; approved as an inline mockup on 2026-12-16, added
    to Figma the same day as the Programme adjustment kit and 7 screens:
    Choose, Less time proposal, Equipment proposal, Missed session
    proposal, Proposal out of date, History, and Workouts with the
    missed banner). Still only in code: the saved programme page with
    its pill and buttons, Restore's confirm box, and the icons on
    buttons (the Figma Playful Button has no icon slot). The Figma
    Workouts banner screen is a copy of Workouts Home, so edits to Home
    don't carry over. The saved programme page has a "Version N" pill and
    History and Adjust buttons. Adjust shows three reason cards
    (Equipment missing, Less time, Missed a session; the chosen one is
    purple-pale), one question as Choice Chips, and See proposal. The
    proposal card has a purple-pale header, yellow-pale notes, and the
    changes grouped by day; every change starts ticked, an unticked one
    is struck through with "Kept as it is", and Less time shows each
    day's minutes (red when still too long). Save as version N
    returns to the programme with a green notice. History lists the
    versions newest first (the current one purple-pale), each with View
    (what changed and that version's week) and Restore (browser confirm
    box). Workouts' "Your programme" shows a purple banner for a
    session missed in the last 7 days, with Not now and Adjust
    programme.
- **Meal plans** (`/meal-plans`, `/meal-plans/shopping-lists/:id`): not
  in Figma. Built from the Recipes kit, in the Recipes yellow:
  - Two tabs, Week plan and Shopping lists. The week plan shows 7 days
    from today (‹ › move a week; "Back to today" returns). Meals can
    be planned up to 4 weeks ahead: › stops at that week with "You can
    plan up to 4 weeks ahead, until Thu 14 Jan", and days outside the
    window have no Add meal ("Nothing was planned." in the past, "Too
    far ahead to plan yet." after it). Days are shown as day
    cards in two columns on desktop and one on phones. Today's card is
    yellow-pale. Each day groups its meals under Breakfast, Lunch,
    Dinner and Snack. Each meal row has a − / + portion stepper (½
    serving or 25 g steps), Log, Edit and Remove.
  - Add meal and Edit open a dialog in the Recipes dialog style: date,
    meal chips, "Saved recipe" or "Other food", the portion, and a
    "You'll plan" line with the kcal and macros. Editing can move the
    meal or replace it with another recipe or food.
  - A targets card at the top shows the daily targets, with Set or Edit
    targets (kcal required, macros optional) and the average planned
    day against the kcal target. Each day's footer has a Target meter
    per nutrient: a bar plus words ("320 kcal under", "On target",
    "12 g over"). The bar is yellow under, green on target and red
    over; the words carry the meaning, not the colour.
  - Log copies the meal to the food diary and shows a lime "Logged"
    pill and a success banner with View food diary. A meal whose
    recipe was deleted shows a pink "Recipe deleted" pill.
  - Make shopping list turns the rows into checkboxes (unlogged meals
    ticked) with a bar at the bottom: "3 meals selected", Cancel, Make
    list. The list page has the list name, "1 of 7 bought", and rows
    of checkbox, name, grams and ×, with "For Chicken curry" under
    items from recipes, then an Add an item row. Ticking saves at
    once; other edits use Save changes. Remove and Delete list ask
    first with the browser's confirm box.

## Screen Rules

These come from `docs/requirements/requirements.md` and apply to every
feature screen.

- **Design four states** for every data screen: loading, empty,
  error, and populated. Empty states explain what to do next and
  show a button that does it ("Log your first workout").
- **Design desktop (1440) and mobile (390)** versions of every screen.
- **Use realistic example data** in Figma that follows the shared data
  rules: kg, cm, g, and kcal, shown beside each value.
  Mark preview content as example data, as the landing page does.
- **Show only features in the requirements.** No social feeds, sharing,
  wearables, or chatbots.
- **No personal photos.** The only photo upload is the optional food
  photo on a food-diary entry, and its upload area must say it is for
  a food photo.
- **Show photo-based nutrition estimates as suggestions** that the
  user reviews and confirms before saving.
- **Forms** label every field, explain errors in plain words beside
  the field, and keep the main action as a Primary button.
- **Touch targets** are at least 44 × 44px.

## In Code

- Load Nunito from Google Fonts with weights 500, 700, 800, and 900.
- Define the colours above as CSS custom properties in
  `client/src/styles/`, using the Figma token names
  (`--playful-cream`, `--brand-lime`, `--ink-900`, and so on).
- Build the components above once in `client/src/components/` and
  reuse them in every feature.
- Give every interactive element a visible focus style. Use the
  purple ink colour (`#5B3FC8`) to match the Focus input.
- Press effect (optional): on `:active`, move the button 2px down
  and reduce the bottom border to 2px. Skip this movement when the
  user prefers reduced motion.

## Known Issues

These are open problems in the current kit. Fix them in Figma
before building the matching code.

- `text/muted` on cream is 3.9:1, below the 4.5:1 WCAG AA minimum
  for small text. Use `text/body` for anything the user must read.
- Orange ink on orange pale is 4.2:1, slightly below AA for
  12px pill text.
- The `playful/field-border` colour is 1.5:1 against white, below
  the 3:1 that WCAG asks for input borders.
- Playful Input shows its Value in the muted placeholder colour in
  the Default state. When a field holds a real value, set the
  value text to `text/primary`; the Exercise library screens do this.
- Activity, Habits, and Weekly review have no feature colour yet.
  They use plain white tiles until the team assigns colours. The
  Habits nav pill uses the default lime Selected state for now.
- The selected Nav Pill is lime on every page except Recipes, which
  overrides it to yellow and Workouts, which overrides it to orange.
  Programmes still shows lime instead of purple. Make the Nav Pill
  follow the feature colour everywhere.
- Recipes has no loading state. The "Log a serving" dialog is not
  linked to a food diary screen, because that screen is not
  designed yet; its Log button returns to the editor. The Recipes
  dialogs reuse the Habits dialog frame (`New habit dialog`) and the
  Playful Input and Choice Chip components; the "You'll add" card
  in Log a serving is built from a frame and Macro Line instances,
  not a component.
- Habits (`/habits`) is built from the Today, New habit and Empty
  screens. Not in Figma yet:
  - the loading state (pale Skeleton tiles);
  - Edit habit (the New habit dialog filled in, titled "Edit habit");
    the New habit dialog also has a "Start from an idea" row of
    Choice Chips and, for measured habits, an "Amount per tap" field;
  - the Delete habit confirmation (a small dialog with Cancel and a
    Dark "Delete habit" button);
  - a "Not scheduled today" group under the tiles: those tiles have
    a dashed Field Border, a cream fill and a "Log anyway" text button;
  - the day editor in the history panel: the grid's days are buttons,
    the picked day gets a thick ink outline, and under the stats a
    Playful Input ("Total for Tue 15 Dec") and Save total, or Mark
    done / Clear for a tick habit;
  - a third Stat Box, Streak, with "Best 14" under the number;
  - the Undo message: a dark ink bar at the bottom centre with a lime
    Undo link and a close button, shown after each change;
  - Undo next to Complete on a finished tick tile, and "+ 250 ml"
    as a text button next to Complete on a finished measured tile.
  The history grid starts each week on Monday with empty slots
  before the first day, adds a "Not scheduled" cell (dashed outline)
  and a "Before start" cell (pale track outline).
- Workout sessions has no loading state, Add exercise pop-up,
  Discard confirmation or rest-finished state in Figma yet. The
  Activity pill and Add exercise are not linked in the prototype.
